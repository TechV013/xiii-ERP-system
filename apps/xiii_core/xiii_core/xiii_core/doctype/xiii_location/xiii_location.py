from __future__ import annotations

import frappe
from frappe import _
from frappe.model.document import Document


class XIIILocation(Document):
	def validate(self):
		self.location_name = (self.location_name or "").strip()
		if not self.location_name:
			frappe.throw(_("Location name is required"))
		if self.branch and frappe.db.get_value("XIII Branch", self.branch, "company") != self.company:
			frappe.throw(_("Branch must belong to the selected company"))
		if self.address and frappe.db.get_value("XIII Address", self.address, "company") != self.company:
			frappe.throw(_("Address must belong to the selected company"))
