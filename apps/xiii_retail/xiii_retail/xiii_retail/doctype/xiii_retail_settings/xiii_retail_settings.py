from __future__ import annotations

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.exceptions import ValidationError


class XIIIRetailSettings(Document):
	def validate(self):
		precision = int(self.stock_precision or 0)
		if precision < 1 or precision > 9:
			frappe.throw(_("Decimal precision must be between 1 and 9"))
		if frappe.db.get_value("XIII Warehouse", self.default_warehouse, "company") != self.company:
			raise ValidationError(_("Default warehouse must belong to the selected company"))
		if self.default_price_list and frappe.db.get_value(
			"XIII Price List", self.default_price_list, "company"
		) != self.company:
			raise ValidationError(_("Default price list must belong to the selected company"))
