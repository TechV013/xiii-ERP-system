from __future__ import annotations

import frappe
from frappe import _
from frappe.exceptions import ValidationError
from frappe.model.document import Document

from xiii_core.permissions import has_any_role
from xiii_retail.stock import reverse_ledger_entry
from xiii_retail.validators import validate_scope


class XIIIStockReversal(Document):
	def validate(self):
		validate_scope(self)
		original = frappe.db.get_value(
			"XIII Stock Ledger Entry", self.original_entry,
			["company", "branch", "warehouse", "product"], as_dict=True
		)
		if not original:
			raise ValidationError(_("Original ledger entry does not exist"))
		if (original.company, original.branch, original.warehouse, original.product) != (
			self.company, self.branch, self.warehouse, self.product
		):
			raise ValidationError(_("Reversal must match the original entry context"))
		if not has_any_role(
			{"System Manager", "XIII Tenant Owner", "XIII Company Administrator", "XIII Store Manager"}
		):
			frappe.throw(_("Only a manager can reverse stock"))
		self.approved_by = self.approved_by or frappe.session.user

	def on_submit(self):
		reverse_ledger_entry(self.original_entry, reason=self.reason, approved_by=self.approved_by)
		self.db_set("status", "Submitted")

	def on_cancel(self):
		frappe.throw(_("Stock reversals cannot be cancelled; reverse the new ledger entry instead"))
