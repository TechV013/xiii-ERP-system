from __future__ import annotations

from email.utils import parseaddr

import frappe
from frappe import _
from frappe.model.document import Document


class XIIIContact(Document):
	def validate(self):
		self.first_name = (self.first_name or "").strip()
		self.last_name = (self.last_name or "").strip()
		if not self.full_name:
			self.full_name = " ".join(part for part in (self.first_name, self.last_name) if part)
		self.full_name = (self.full_name or "").strip()
		if not self.full_name:
			frappe.throw(_("Full name is required"))
		if self.email and parseaddr(self.email)[1] != self.email:
			frappe.throw(_("Enter a valid email address"))
		if self.party and frappe.db.get_value("XIII Party", self.party, "company") != self.company:
			frappe.throw(_("Party must belong to the selected company"))
