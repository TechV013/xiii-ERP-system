from __future__ import annotations

import json

import frappe
from frappe import _
from frappe.model.document import Document

from xiii_core.permissions import has_role


class XIIICompany(Document):
	def validate(self):
		self.company_name = (self.company_name or "").strip()
		self.short_name = (self.short_name or "").strip()
		if not self.company_name or not self.short_name:
			frappe.throw(_("Company name and short name are required"))
		if self.enabled:
			self.enabled = 1

	def after_insert(self):
		if self.business_settings:
			return
		settings = frappe.new_doc("XIII Business Settings")
		settings.company = self.name
		settings.enabled = 1
		settings.default_currency = self.default_currency
		settings.feature_flags = json.dumps({"core": True, "retail": True})
		settings.insert(ignore_permissions=True)
		self.db_set("business_settings", settings.name)

	def on_update(self):
		if not (has_role("System Manager") or has_role("XIII Tenant Owner")):
			return
		settings = frappe.db.get_value("XIII Business Settings", {"company": self.name})
		if settings:
			frappe.db.set_value(
				"XIII Business Settings", settings, "default_currency", self.default_currency
			)
