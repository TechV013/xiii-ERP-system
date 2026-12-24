from __future__ import annotations

import frappe
from frappe import _
from frappe.model.document import Document


class XIIIAddress(Document):
	def validate(self):
		for fieldname in ("address_title", "address_line1", "city", "country"):
			if not (getattr(self, fieldname) or "").strip():
				frappe.throw(_("{0} is required").format(self.meta.get_label(fieldname)))
		if self.branch and frappe.db.get_value("XIII Branch", self.branch, "company") != self.company:
			frappe.throw(_("Branch must belong to the selected company"))
