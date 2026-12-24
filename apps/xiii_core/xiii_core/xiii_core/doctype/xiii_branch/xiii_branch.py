from __future__ import annotations

import frappe
from frappe import _
from frappe.model.document import Document


class XIIIBranch(Document):
	def validate(self):
		self.branch_name = (self.branch_name or "").strip()
		self.branch_code = (self.branch_code or "").strip().upper()
		if not self.branch_name or not self.branch_code:
			frappe.throw(_("Branch name and code are required"))
		existing = frappe.db.exists(
			"XIII Branch",
			{"company": self.company, "branch_code": self.branch_code, "name": ("!=", self.name or "")},
		)
		if existing:
			frappe.throw(_("Branch code {0} already exists in this company").format(self.branch_code))
		if self.location and frappe.db.get_value("XIII Location", self.location, "company") != self.company:
			frappe.throw(_("Location must belong to the selected company"))
		if self.manager and frappe.db.get_value("XIII Staff Profile", self.manager, "company") != self.company:
			frappe.throw(_("Manager must belong to the selected company"))

	def on_update(self):
		if not self.is_default:
			return
		frappe.db.sql(
			"""update `tabXIII Branch`
			set is_default = 0
			where company = %s and name != %s and is_default = 1""",
			(self.company, self.name),
		)
