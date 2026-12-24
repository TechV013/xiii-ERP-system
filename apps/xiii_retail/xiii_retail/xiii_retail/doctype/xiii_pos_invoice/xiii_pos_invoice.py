from __future__ import annotations

import frappe
from frappe import _
from frappe.exceptions import ValidationError
from frappe.model.document import Document
from frappe.utils import flt

from xiii_retail.pricing import get_price
from xiii_retail.stock import create_ledger_entry, reverse_ledger_entry
from xiii_retail.validators import (
	calculate_rows,
	validate_party,
	validate_product_company,
	validate_scope,
	validate_warehouse,
)

LEDGER = "XIII Stock Ledger Entry"


ORDER_TYPES = ("Counter", "Dine-in", "Takeaway", "Delivery")


class XIIIPOSInvoice(Document):
	def validate(self):
		self.order_type = self.order_type or "Counter"
		if self.order_type not in ORDER_TYPES:
			frappe.throw(_("Order type must be one of: {0}").format(", ".join(ORDER_TYPES)))
		validate_scope(self)
		validate_warehouse(self.company, self.branch, self.warehouse)
		validate_party(self.company, self.customer, "Customer")
		self._validate_shift()
		for row in self.items:
			if not flt(row.rate):
				row.rate = get_price(self.company, row.product)
			validate_product_company(self.company, row.product)
		self.total_qty, self.subtotal = calculate_rows(self.items)
		discount = flt(self.discount_amount)
		if discount < 0 or discount > flt(self.subtotal):
			frappe.throw(_("Discount must be between zero and the subtotal"))
		tax_rate = flt(
			frappe.db.get_value("XIII Retail Settings", {"company": self.company}, "tax_rate")
		)
		self.tax_amount = round(flt(self.subtotal) * tax_rate / 100, 6)
		self.grand_total = round(flt(self.subtotal) - discount + flt(self.tax_amount), 6)
		if flt(self.paid_amount) < flt(self.grand_total) - 1e-6:
			frappe.throw(_("Paid amount must cover the grand total"))
		self.change_amount = round(flt(self.paid_amount) - flt(self.grand_total), 6)

	def _validate_shift(self):
		if not self.shift:
			return
		shift = frappe.db.get_value(
			"XIII POS Shift", self.shift, ["company", "branch", "status", "cashier"], as_dict=True
		)
		if not shift or (shift.company, shift.branch) != (self.company, self.branch):
			raise ValidationError(_("POS shift does not match the selected company and branch"))
		if shift.status != "Open":
			raise ValidationError(_("POS shift is not open"))
		if shift.cashier != frappe.session.user:
			raise ValidationError(_("Only the assigned cashier can use this shift"))

	def on_submit(self):
		for row in self.items:
			create_ledger_entry(
				company=self.company,
				branch=self.branch,
				warehouse=self.warehouse,
				product=row.product,
				quantity=-flt(row.qty),
				rate=flt(row.rate),
				transaction_type="POS Invoice",
				transaction_doctype=self.doctype,
				transaction_name=self.name,
				voucher_no=self.name,
				posting_date=self.posting_date,
				remarks=f"POS invoice {self.name}",
				idempotency_key=f"pos-invoice:{self.name}:{row.name}",
			)
		payment = frappe.new_doc("XIII Payment")
		payment.company = self.company
		payment.branch = self.branch
		payment.invoice = self.name
		payment.customer = self.customer
		payment.mode = self.payment_mode
		payment.amount = flt(self.grand_total)
		payment.reference_no = self.idempotency_key
		payment.paid_at = frappe.utils.now()
		payment.status = "Completed"
		payment.insert(ignore_permissions=True)
		self.db_set("status", "Paid")

	def on_cancel(self):
		if frappe.db.exists("XIII POS Return", {"invoice": self.name, "docstatus": 1}):
			frappe.throw(_("Cancel returns before cancelling this invoice"))
		for row in self.items:
			key = f"pos-invoice:{self.name}:{row.name}"
			entry = frappe.db.get_value(LEDGER, {"idempotency_key": key}, "name")
			if entry:
				reverse_ledger_entry(entry, reason=f"Cancel POS invoice {self.name}")
		frappe.db.set_value("XIII Payment", {"invoice": self.name, "status": "Completed"}, "status", "Reversed")
		self.db_set("status", "Cancelled")
