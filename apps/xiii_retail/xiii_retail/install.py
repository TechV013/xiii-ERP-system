"""Installation hooks for xiii_retail."""

from __future__ import annotations

import frappe

RETAIL_DOCTYPES = (
	"XIII Retail Settings",
	"XIII UOM",
	"XIII UOM Conversion",
	"XIII Item Category",
	"XIII Product",
	"XIII Price List",
	"XIII Warehouse",
	"XIII Stock Ledger Entry",
	"XIII Stock Reversal",
	"XIII Purchase Order",
	"XIII Purchase Receipt",
	"XIII POS Shift",
	"XIII POS Invoice",
	"XIII Payment",
	"XIII POS Return",
)

MANAGE_ROLES = (
	"XIII Tenant Owner",
	"XIII Company Administrator",
	"XIII Store Manager",
	"XIII Stock Manager",
	"XIII Purchase Manager",
	"System Manager",
)


def after_install() -> None:
	apply_permissions()
	frappe.db.commit()


def after_migrate() -> None:
	apply_permissions()


def apply_permissions() -> None:
	for doctype in RETAIL_DOCTYPES:
		doc = frappe.get_doc("DocType", doctype)
		doc.permissions = []
		for role in MANAGE_ROLES:
			doc.append("permissions", {"role": role, "read": 1, "write": 1, "create": 1})
		doc.append("permissions", {"role": "XIII Cashier", "read": 1, "write": 1, "create": 1})
		doc.append("permissions", {"role": "XIII Auditor", "read": 1, "export": 1})
		doc.save(ignore_permissions=True)

	ledger = frappe.get_doc("DocType", "XIII Stock Ledger Entry")
	ledger.permissions = []
	for role in MANAGE_ROLES + ("XIII Auditor",):
		ledger.append("permissions", {"role": role, "read": 1})
	ledger.save(ignore_permissions=True)

	for child in ("XIII Barcode", "XIII Price List Item", "XIII Purchase Order Item",
				  "XIII Purchase Receipt Item", "XIII POS Invoice Item", "XIII POS Return Item"):
		doc = frappe.get_doc("DocType", child)
		doc.permissions = []
		doc.save(ignore_permissions=True)
