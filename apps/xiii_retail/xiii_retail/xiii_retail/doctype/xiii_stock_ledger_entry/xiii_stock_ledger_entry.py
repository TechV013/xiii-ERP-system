from __future__ import annotations

import frappe
from frappe import _
from frappe.model.document import Document


class XIIIStockLedgerEntry(Document):
	def validate(self):
		if not self.is_new():
			frappe.throw(_("Stock ledger entries are immutable"))
		if self.reversal_of:
			return
		if self.transaction_type == "Stock Reversal" and not self.reversal_of:
			frappe.throw(_("A stock reversal must reference an original entry"))

	def on_trash(self):
		frappe.throw(_("Stock ledger entries cannot be deleted"))
