from __future__ import annotations

import frappe
from frappe import _
from frappe.exceptions import ValidationError
from frappe.model.document import Document

from xiii_retail.validators import calculate_rows, validate_party, validate_scope, validate_warehouse


class XIIIPurchaseOrder(Document):
	def validate(self):
		validate_scope(self)
		validate_warehouse(self.company, self.branch, self.warehouse)
		validate_party(self.company, self.supplier, "Supplier")
		self.total_qty, self.total_amount = calculate_rows(self.items)

	def before_submit(self):
		if self.status == "Cancelled":
			frappe.throw(_("A cancelled purchase order cannot be submitted"))
		self.status = "Submitted"

	def on_submit(self):
		self.db_set("status", "Submitted")

	def before_cancel(self):
		if frappe.db.exists("XIII Purchase Receipt", {"purchase_order": self.name, "docstatus": 1}):
			throw = frappe.throw
			throw(_("Cancel linked purchase receipts before cancelling this order"))

	def on_cancel(self):
		self.db_set("status", "Cancelled")
