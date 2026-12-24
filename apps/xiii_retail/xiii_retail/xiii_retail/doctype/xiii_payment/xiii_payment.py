from __future__ import annotations

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import flt

from xiii_retail.validators import validate_scope


class XIIIPayment(Document):
	def validate(self):
		validate_scope(self)
		amount = flt(self.amount)
		if not amount:
			frappe.throw(_("Payment amount cannot be zero"))
		if amount < 0 and self.mode != "Refund":
			frappe.throw(_("Only refund payments may be negative"))
