from __future__ import annotations

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.exceptions import ValidationError
from frappe.utils import flt

from xiii_retail.validators import validate_product_company


class XIIIProduct(Document):
	def validate(self):
		self.sku = (self.sku or "").strip().upper()
		self.product_name = (self.product_name or "").strip()
		if not self.sku or not self.product_name:
			frappe.throw(_("Product name and SKU are required"))
		exists = frappe.db.exists(
			"XIII Product", {"company": self.company, "sku": self.sku, "name": ("!=", self.name or "")}
		)
		if exists:
			frappe.throw(_("SKU {0} already exists in this company").format(self.sku))
		if self.category and frappe.db.get_value("XIII Item Category", self.category, "company") != self.company:
			raise ValidationError(_("Category must belong to the selected company"))
		if self.standard_rate < 0:
			frappe.throw(_("Standard rate cannot be negative"))
		seen = set()
		for row in self.barcodes:
			if row.barcode in seen:
				frappe.throw(_("Duplicate barcode in product"))
			seen.add(row.barcode)
		if sum(1 for row in self.barcodes if row.is_primary) > 1:
			frappe.throw(_("Only one barcode can be primary"))

	def on_update(self):
		rows = frappe.get_all(
			"XIII Barcode",
			filters={"parent": ("!=", self.name), "barcode": ["in", [row.barcode for row in self.barcodes]]},
			pluck="name",
		)
		if rows:
			frappe.throw(_("Barcode is already assigned to another product"))
