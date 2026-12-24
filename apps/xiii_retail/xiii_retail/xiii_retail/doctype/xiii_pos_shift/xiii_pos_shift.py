from __future__ import annotations

import frappe
from frappe import _
from frappe.exceptions import ValidationError
from frappe.model.document import Document
from frappe.utils import flt, now

from xiii_core.permissions import has_any_role
from xiii_retail.validators import validate_scope

SHIFT = "XIII POS Shift"


class XIIIPOSShift(Document):
	def validate(self):
		validate_scope(self)
		if self.status == "Open":
			open_shift = frappe.db.exists(
				SHIFT,
				{
					"company": self.company,
					"branch": self.branch,
					"cashier": self.cashier,
					"status": "Open",
					"name": ("!=", self.name or ""),
				},
			)
			if open_shift:
				frappe.throw(_("Cashier already has an open shift in this branch"))

	def before_submit(self):
		if self.cashier != frappe.session.user and not has_any_role(
			{"System Manager", "XIII Tenant Owner", "XIII Company Administrator", "XIII Store Manager"}
		):
			frappe.throw(_("Only the cashier or a manager can close this shift"))
		self.expected_amount = flt(
			frappe.db.sql(
				"""select coalesce(sum(grand_total), 0)
				from `tabXIII POS Invoice`
				where shift = %s and docstatus = 1""",
				[self.name],
			)[0][0]
		)
		self.end_time = self.end_time or now()
		self.status = "Closed"

	def on_submit(self):
		self.db_set("status", "Closed")

	def on_cancel(self):
		frappe.throw(_("POS shifts cannot be cancelled"))
