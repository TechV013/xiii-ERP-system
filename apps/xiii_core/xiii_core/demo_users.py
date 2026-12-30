"""Seed demo staff logins for single-container deployments."""

from __future__ import annotations

import frappe
from frappe.utils.password import update_password


DEMO_USERS = (
	{
		"username": "cashier",
		"email": "cashier@xiii.local",
		"password": "13cashier",
		"role": "XIII Cashier",
		"full_name": "XIII Cashier",
	},
)


def ensure_demo_users() -> None:
	"""Create demo users if missing. Safe to call on every boot or deploy."""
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
