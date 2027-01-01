"""Seed demo staff logins and a test company for single-container deployments."""

from __future__ import annotations

import frappe
from frappe.utils.password import update_password


DEMO_COMPANY = "Demo Store & Cafe"
DEMO_BRANCH = "Main Counter"
DEMO_USERS = (
	{
		"username": "cashier",
		"email": "cashier@xiii.local",
		"password": "13cashier",
		"role": "XIII Cashier",
		"full_name": "XIII Cashier",
	},
)


def _get_or_create(doctype: str, filters: dict, values: dict | None = None) -> str:
	existing = frappe.db.get_value(doctype, filters, "name")
	if existing:
		return existing
	doc = frappe.new_doc(doctype)
	for key, value in {**filters, **(values or {})}.items():
		setattr(doc, key, value)
	doc.insert(ignore_permissions=True)
	return doc.name


def ensure_demo_company() -> dict[str, str]:
	"""Create an enabled retail company, branch, warehouse and assign demo staff to it.

	Idempotent: reuses existing records and never overwrites custom settings.
	"""
	company = _get_or_create(
		"XIII Company",
		{"company_name": DEMO_COMPANY},
		{"short_name": "DEMO", "default_currency": "INR", "enabled": 1},
	)
	branch = _get_or_create(
		"XIII Branch",
		{"company": company, "branch_code": "MAIN"},
		{"branch_name": DEMO_BRANCH, "is_default": 1, "enabled": 1},
	)
	uom = _get_or_create("XIII UOM", {"uom_name": "Nos"}, {"short_name": "Nos", "enabled": 1})
	warehouse = _get_or_create(
		"XIII Warehouse",
		{"company": company, "warehouse_code": "COUNTER"},
		{"branch": branch, "warehouse_name": "Counter Store", "is_default": 1, "enabled": 1},
	)
	_get_or_create(
		"XIII Retail Settings",
		{"company": company},
		{"default_warehouse": warehouse, "tax_rate": 0, "enabled": 1},
	)

	# XIII Company.after_insert creates XIII Business Settings with retail entitlement enabled;
	# ensure it is enabled for companies created before this helper existed.
	settings_name = frappe.db.get_value("XIII Business Settings", {"company": company})
	if settings_name:
		frappe.db.set_value("XIII Business Settings", settings_name, "enabled", 1)

	for spec in DEMO_USERS:
		user_email = spec["email"]
		if not frappe.db.exists("User", user_email):
			continue
		profile_name = frappe.db.get_value("XIII Staff Profile", {"user": user_email})
		if profile_name:
			frappe.db.set_value(
				"XIII Staff Profile",
				profile_name,
				{
					"company": company,
					"branch": branch,
					"employment_status": "Active",
					"enabled": 1,
				},
			)
		else:
			_get_or_create(
				"XIII Staff Profile",
				{"user": user_email},
				{
					"employee_name": spec["full_name"],
					"company": company,
					"branch": branch,
					"employment_status": "Active",
					"enabled": 1,
				},
			)

	return {"company": company, "branch": branch, "warehouse": warehouse, "uom": uom}


def ensure_demo_users() -> None:
	"""Create demo users and assign them to an enabled company. Safe on every boot/deploy."""
	previous_user = frappe.session.user
	frappe.set_user("Administrator")
	try:
		frappe.db.set_single_value("System Settings", "allow_login_using_user_name", 1)
		for spec in DEMO_USERS:
			create_staff_user(
				spec["username"],
				spec["password"],
				spec["role"],
				spec["full_name"],
				spec["email"],
			)
		ensure_demo_company()
		frappe.db.commit()
	finally:
		frappe.set_user(previous_user)


@frappe.whitelist()
def create_staff_user(
	username: str,
	password: str,
	role: str = "XIII Cashier",
	full_name: str | None = None,
	email: str | None = None,
) -> str:
	if not frappe.db.exists("Role", role):
		frappe.throw(f"Role {role} does not exist")

	frappe.db.set_single_value("System Settings", "allow_login_using_user_name", 1)
	user_email = email or f"{username}@xiii.local"
	name = frappe.db.exists("User", user_email)

	if name:
		user = frappe.get_doc("User", name)
		if not user.enabled:
			user.enabled = 1
			user.save(ignore_permissions=True)
		if user.username != username or role not in {row.role for row in user.roles}:
			user.username = username
			if role not in {row.role for row in user.roles}:
				user.append("roles", {"role": role})
			user.save(ignore_permissions=True)
		update_password(user=name, pwd=password, logout_all_sessions=True)
		frappe.db.commit()
		return username

	user = frappe.get_doc(
		{
			"doctype": "User",
			"email": user_email,
			"username": username,
			"first_name": full_name or username,
			"full_name": full_name or username,
			"user_type": "System User",
			"enabled": 1,
			"send_welcome_email": 0,
			"roles": [{"role": role}],
		}
	)
	user.insert(ignore_permissions=True)
	update_password(user=user_email, pwd=password)
	frappe.db.commit()
	return username
