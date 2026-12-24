from __future__ import annotations

import json

import frappe
from frappe import _
from frappe.model.document import Document

KNOWN_FEATURES = frozenset({"core", "retail"})


class XIIIBusinessSettings(Document):
	def validate(self):
		if not self.default_currency:
			self.default_currency = frappe.db.get_value("XIII Company", self.company, "default_currency")
		features = self._parse_flags()
		if features.get("core") is not True:
			features["core"] = True
		unknown = set(features) - KNOWN_FEATURES
		if unknown:
			frappe.throw(_("Unknown feature flags: {0}").format(", ".join(sorted(unknown))))
		self.feature_flags = json.dumps(features, sort_keys=True)
		if int(self.audit_retention_days or 0) < 30:
			frappe.throw(_("Audit retention must be at least 30 days"))

	def _parse_flags(self) -> dict:
		try:
			value = json.loads(self.feature_flags or "{}")
		except json.JSONDecodeError:
			frappe.throw(_("Feature Flags must be valid JSON"))
		if not isinstance(value, dict):
			frappe.throw(_("Feature Flags must be a JSON object"))
		return value
