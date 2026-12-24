from __future__ import annotations

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.exceptions import ValidationError
from frappe.utils import flt


class XIIIPriceList(Document):
	def validate(self):
		seen = set()
		for row in self.items:
			if frappe.db.get_value("XIII Product", row.product, "company") != self.company:
				raise ValidationError(_("Price list products must belong to the selected company"))
			if row.product in seen:
				frappe.throw(_("Duplicate product in price list"))
			seen.add(row.product)
			if flt(row.rate) < 0:
				frappe.throw(_("Rate cannot be negative"))
