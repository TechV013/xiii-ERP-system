from __future__ import annotations

import json

import frappe
from frappe import _
from frappe.model.document import Document


class XIIIAuditEvent(Document):
	def validate(self):
		if not self.is_new():
			frappe.throw(_("Audit events are append-only"))
		self._normalize_metadata()
		if self.company and not self.branch:
			default = frappe.db.get_value("XIII Branch", {"company": self.company, "is_default": 1})
			if default:
				self.branch = default

	def _normalize_metadata(self):
		try:
			value = json.loads(self.metadata or "{}")
		except json.JSONDecodeError:
			frappe.throw(_("Metadata must be valid JSON"))
		if not isinstance(value, dict):
			frappe.throw(_("Metadata must be a JSON object"))
		self.metadata = json.dumps(value, sort_keys=True, default=str)

	def on_trash(self):
		frappe.throw(_("Audit events cannot be deleted"))
