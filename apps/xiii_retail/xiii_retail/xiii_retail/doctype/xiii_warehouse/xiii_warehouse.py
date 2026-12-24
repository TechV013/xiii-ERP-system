from __future__ import annotations

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.exceptions import ValidationError


class XIIIWarehouse(Document):
	def validate(self):
		self.warehouse_code = (self.warehouse_code or "").strip().upper()
		if frappe.db.get_value("XIII Branch", self.branch, "company") != self.company:
			raise ValidationError(_("Branch must belong to the selected company"))
		exists = frappe.db.exists(
			"XIII Warehouse",
			{"company": self.company, "warehouse_code": self.warehouse_code, "name": ("!=", self.name or "")},
		)
		if exists:
			frappe.throw(_("Warehouse code already exists in this company"))

	def on_update(self):
		if not self.is_default:
			return
		frappe.db.sql(
			"""update `tabXIII Warehouse` set is_default = 0
			where company = %s and branch = %s and name != %s""",
			(self.company, self.branch, self.name),
		)
