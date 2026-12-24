from __future__ import annotations

import frappe
from frappe import _
from frappe.exceptions import ValidationError
from frappe.model.document import Document
from frappe.utils import flt

from xiii_retail.stock import create_ledger_entry, reverse_ledger_entry
from xiii_retail.validators import calculate_rows, validate_product_company, validate_scope, validate_warehouse

LEDGER = "XIII Stock Ledger Entry"


class XIIIPOSReturn(Document):
	def validate(self):
		validate_scope(self)
		validate_warehouse(self.company, self.branch, self.warehouse)
		invoice = frappe.db.get_value(
			"XIII POS Invoice", self.invoice, ["company", "branch", "customer", "docstatus"], as_dict=True
		)
		if not invoice or (invoice.company, invoice.branch) != (self.company, self.branch):
			raise ValidationError(_("Invoice does not match the selected company and branch"))
		if invoice.docstatus != 1:
			raise ValidationError(_("Only a submitted POS invoice can be returned"))
		self._validate_return_quantities()
		_, self.refund_amount = calculate_rows(self.items)

	def _validate_return_quantities(self):
		for row in self.items:
			validate_product_company(self.company, row.product)
			sold = flt(
				frappe.db.sql(
					"select coalesce(sum(qty), 0) from `tabXIII POS Invoice Item` where parent = %s and product = %s",
					[self.invoice, row.product],
				)[0][0]
			)
			returned = flt(
				frappe.db.sql(
					"""select coalesce(sum(chi.qty), 0)
					from `tabXIII POS Return Item` chi
					inner join `tabXIII POS Return` parent on parent.name = chi.parent
					where parent.invoice = %s and chi.product = %s and parent.docstatus = 1
					and parent.name != %s""",
					[self.invoice, row.product, self.name or ""],
				)[0][0]
			)
			if returned + flt(row.qty) > sold + 1e-6:
				raise ValidationError(_("Return quantity exceeds sold quantity for {0}").format(row.product))

	def on_submit(self):
		invoice = frappe.get_doc("XIII POS Invoice", self.invoice)
		for row in self.items:
			create_ledger_entry(
				company=self.company,
				branch=self.branch,
				warehouse=self.warehouse,
				product=row.product,
				quantity=flt(row.qty),
				rate=flt(row.rate),
				transaction_type="POS Return",
				transaction_doctype=self.doctype,
				transaction_name=self.name,
				voucher_no=self.name,
				remarks=f"Return against {self.invoice}: {self.reason}",
				idempotency_key=f"pos-return:{self.name}:{row.name}",
			)
		payment = frappe.new_doc("XIII Payment")
		payment.company = self.company
		payment.branch = self.branch
		payment.invoice = self.invoice
		payment.customer = invoice.customer
		payment.mode = "Refund"
		payment.amount = -flt(self.refund_amount)
		payment.reference_no = self.idempotency_key
		payment.paid_at = frappe.utils.now()
		payment.status = "Completed"
		payment.insert(ignore_permissions=True)
		self.db_set("status", "Submitted")

	def on_cancel(self):
		for row in self.items:
			key = f"pos-return:{self.name}:{row.name}"
			entry = frappe.db.get_value(LEDGER, {"idempotency_key": key}, "name")
			if entry:
				reverse_ledger_entry(entry, reason=f"Cancel POS return {self.name}")
		frappe.db.set_value(
			"XIII Payment",
			{"reference_no": self.idempotency_key, "mode": "Refund", "status": "Completed"},
			"status",
			"Reversed",
		)
		self.db_set("status", "Cancelled")
