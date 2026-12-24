from __future__ import annotations

import frappe
from frappe import _
from frappe.model.document import Document


class XIIIDepartment(Document):
	def validate(self):
		self.department_name = (self.department_name or "").strip()
		if not self.department_name:
			frappe.throw(_("Department name is required"))
		if self.parent_department == self.name:
			frappe.throw(_("A department cannot be its own parent"))
		if self.parent_department:
			parent_company = frappe.db.get_value("XIII Department", self.parent_department, "company")
			if parent_company != self.company:
				frappe.throw(_("Parent department must belong to the same company"))
		if self.head and frappe.db.get_value("XIII Staff Profile", self.head, "company") != self.company:
			frappe.throw(_("Head must belong to the selected company"))
