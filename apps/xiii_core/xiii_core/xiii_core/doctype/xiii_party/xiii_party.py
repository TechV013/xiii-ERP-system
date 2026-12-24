from __future__ import annotations

import frappe
from frappe import _
from frappe.model.document import Document


class XIIIParty(Document):
	def validate(self):
		self.party_name = (self.party_name or "").strip()
		if not self.party_name:
			frappe.throw(_("Party name is required"))
		existing = frappe.db.exists(
			"XIII Party",
			{
				"company": self.company,
				"party_type": self.party_type,
				"party_name": self.party_name,
				"name": ("!=", self.name or ""),
			},
		)
		if existing:
			frappe.throw(_("Party already exists for this company and party type"))
		for field, doctype in (("primary_contact", "XIII Contact"), ("primary_address", "XIII Address")):
			value = getattr(self, field, None)
			if value and frappe.db.get_value(doctype, value, "company") != self.company:
				frappe.throw(_("{0} must belong to the selected company").format(doctype))
