"""Installation hooks for xiii_core."""

from __future__ import annotations

import frappe

ROLES = (
	"XIII Tenant Owner",
	"XIII Company Administrator",
	"XIII Store Manager",
	"XIII Cashier",
	"XIII Stock Manager",
	"XIII Purchase Manager",
	"XIII Auditor",
)

ROLE_PROFILES = {
	"XIII Tenant Owner": ROLES,
	"XIII Company Administrator": (
		"XIII Company Administrator",
		"XIII Stock Manager",
		"XIII Purchase Manager",
		"XIII Auditor",
	),
	"XIII Store Manager": ("XIII Store Manager", "XIII Cashier", "XIII Auditor"),
	"XIII Cashier": ("XIII Cashier",),
	"XIII Stock Manager": ("XIII Stock Manager", "XIII Auditor"),
	"XIII Purchase Manager": ("XIII Purchase Manager", "XIII Auditor"),
	"XIII Auditor": ("XIII Auditor",),
}

CORE_DOCTYPES = (
	"XIII Company",
	"XIII Branch",
	"XIII Department",
	"XIII Location",
	"XIII Party",
	"XIII Contact",
	"XIII Address",
	"XIII Staff Profile",
	"XIII Business Settings",
	"XIII Audit Event",
)

READ_ONLY_FOR_AUDITOR = CORE_DOCTYPES


def after_install() -> None:
	ensure_roles()
	ensure_role_profiles()
	apply_permissions()
	frappe.db.commit()


def after_migrate() -> None:
	ensure_roles()
	ensure_role_profiles()
	apply_permissions()


def ensure_roles() -> None:
	for role_name in ROLES:
		if frappe.db.exists("Role", role_name):
			continue
		doc = frappe.new_doc("Role")
		doc.role_name = role_name
		doc.desk_access = 1
		doc.insert(ignore_permissions=True)


def ensure_role_profiles() -> None:
	for profile_name, roles in ROLE_PROFILES.items():
		doc = frappe.db.get_value("Role Profile", profile_name, "name")
		if doc:
			profile = frappe.get_doc("Role Profile", doc)
		else:
			profile = frappe.new_doc("Role Profile")
			profile.role_profile = profile_name
		existing = {row.role for row in profile.roles}
		for role in roles:
			if role not in existing:
				profile.append("roles", {"role": role})
		profile.insert(ignore_permissions=True) if profile.is_new() else profile.save(ignore_permissions=True)


def apply_permissions() -> None:
	owner_roles = ("XIII Tenant Owner", "XIII Company Administrator", "System Manager")
	manager_roles = (
		"XIII Tenant Owner",
		"XIII Company Administrator",
		"XIII Store Manager",
		"XIII Stock Manager",
		"XIII Purchase Manager",
		"System Manager",
	)

	for doctype in CORE_DOCTYPES:
		doc = frappe.get_doc("DocType", doctype)
		doc.permissions = []
		for role in owner_roles:
			doc.append(
				"permissions",
				{"role": role, "read": 1, "write": 1, "create": 1, "delete": 1, "export": 1},
			)
		for role in manager_roles:
			if role in owner_roles:
				continue
			doc.append("permissions", {"role": role, "read": 1, "write": 1, "create": 1})
		doc.append("permissions", {"role": "XIII Auditor", "read": 1, "export": 1})
		doc.save(ignore_permissions=True)

	audit = frappe.get_doc("DocType", "XIII Audit Event")
	audit.permissions = []
	for role in ("XIII Auditor", "XIII Tenant Owner", "XIII Company Administrator", "System Manager"):
		audit.append("permissions", {"role": role, "read": 1, "export": 1})
	audit.save(ignore_permissions=True)
