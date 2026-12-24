from __future__ import annotations

import frappe
from frappe import _
from frappe.exceptions import ValidationError
from frappe.model.document import Document
from frappe.utils import flt

from xiii_retail.stock import create_ledger_entry, reverse_ledger_entry
from xiii_retail.validators import (
	calculate_rows,
	validate_party,
	validate_product_company,
	validate_scope,
	validate_warehouse,
)

LEDGER = "XIII Stock Ledger Entry"


class XIIIPurchaseReceipt(Document):
	def validate(self):
		validate_scope(self)
		validate_warehouse(self.company, self.branch, self.warehouse)
		validate_party(self.company, self.supplier, "Supplier")
		self.total_qty, self.total_amount = calculate_rows(self.items)
		for row in self.items:
			validate_product_company(self.company, row.product)
		if self.purchase_order:
			self._validate_against_order()

	def _validate_against_order(self):
		order = frappe.get_doc("XIII Purchase Order", self.purchase_order)
		if (order.company, order.branch, order.supplier) != (self.company, self.branch, self.supplier):
			raise ValidationError(_("Purchase order does not match company, branch, and supplier"))
		if order.docstatus == 2:
			raise ValidationError(_("Purchase order is cancelled"))
		for row in self.items:
			match = next((item for item in order.items if item.product == row.product), None)
			if not match:
				raise ValidationError(_("Product {0} is not on the purchase order").format(row.product))
			already = flt(
				frappe.db.sql(
					"""select coalesce(sum(chi.qty), 0)
					from `tabXIII Purchase Receipt Item` chi
					inner join `tabXIII Purchase Receipt` parent on parent.name = chi.parent
					where chi.po_item = %s and parent.docstatus = 1 and parent.name != %s""",
					[match.name, self.name or ""],
				)[0][0]
			)
			if already + flt(row.qty) > flt(match.qty) + 1e-6:
				raise ValidationError(_("Received quantity exceeds the ordered quantity"))
			row.po_item = match.name

	def on_submit(self):
		for row in self.items:
			create_ledger_entry(
				company=self.company,
				branch=self.branch,
				warehouse=self.warehouse,
				product=row.product,
				quantity=row.qty,
				rate=row.rate,
				transaction_type="Purchase Receipt",
				transaction_doctype=self.doctype,
				transaction_name=self.name,
				voucher_no=self.name,
				posting_date=self.received_date,
				remarks=f"Supplier: {self.supplier}",
				idempotency_key=f"purchase-receipt:{self.name}:{row.name}",
			)
			if row.po_item:
				frappe.db.sql(
					"update `tabXIII Purchase Order Item` set received_qty = received_qty + %s where name = %s",
					[flt(row.qty), row.po_item],
				)
		self.db_set("status", "Submitted")
		self._update_order_status()

	def _update_order_status(self):
		if not self.purchase_order:
			return
		order = frappe.get_doc("XIII Purchase Order", self.purchase_order)
		received = sum(flt(item.received_qty) for item in order.items)
		ordered = sum(flt(item.qty) for item in order.items)
		status = "Received" if received >= ordered - 1e-6 else "Partially Received"
		frappe.db.set_value("XIII Purchase Order", order.name, "status", status)

	def on_cancel(self):
		for row in self.items:
			key = f"purchase-receipt:{self.name}:{row.name}"
			entry = frappe.db.get_value(LEDGER, {"idempotency_key": key}, "name")
			if entry:
				reverse_ledger_entry(entry, reason=f"Cancel receipt {self.name}")
			if row.po_item:
				frappe.db.sql(
					"update `tabXIII Purchase Order Item` set received_qty = received_qty - %s where name = %s",
					[flt(row.qty), row.po_item],
				)
		self.db_set("status", "Cancelled")
		self._update_order_status()
