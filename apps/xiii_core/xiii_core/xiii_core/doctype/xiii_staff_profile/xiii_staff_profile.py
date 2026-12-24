from __future__ import annotations

import frappe
from frappe import _
from frappe.model.document import Document


class XIIIStaffProfile(Document):
	def validate(self):
		if not self.user or not self.company or not self.employee_name:
			frappe.throw(_("User, employee name, and company are required"))
		if self.branch and frappe.db.get_value("XIII Branch", self.branch, "company") != self.company:
			frappe.throw(_("Branch must belong to the selected company"))
		if self.department and frappe.db.get_value("XIII Department", self.department, "company") != self.company:
			frappe.throw(_("Department must belong to the selected company"))
		if self.role_profile and not frappe.db.exists("Role Profile", self.role_profile):
			frappe.throw(_("Role profile does not exist"))
		if self.employment_status != "Active":
			self.enabled = 0
		if self.employment_status == "Active" and not self.branch and not self.can_access_all_branches:
			frappe.throw(_("Assign a branch or enable all-branch access"))

	def on_update(self):
		self._sync_user_role_profile()

	def _sync_user_role_profile(self):
		user = frappe.get_doc("User", self.user)
		if self.enabled and self.employment_status == "Active" and self.role_profile:
			if user.role_profile_name != self.role_profile:
				user.role_profile_name = self.role_profile
				user.save(ignore_permissions=True)
		elif user.role_profile_name and user.role_profile_name.startswith("XIII "):
			user.role_profile_name = None
			user.save(ignore_permissions=True)
