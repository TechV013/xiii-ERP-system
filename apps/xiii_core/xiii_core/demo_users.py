"""Seed demo staff logins for single-container deployments."""

from __future__ import annotations

import frappe
from frappe.utils.password import update_password


DEMO_USERS = (
	{"username": "cashier", "password": "13cashier", "role": "XIII Cashier", "full_name": "XIII Cashier"},
)


def ensure_demo_users() -> None:
	"""Create demo users if missing. Safe to call on every boot or deploy."""
	previous_user = frappe.session.user
	frappe.set_user("Administrator")
	try:
		for spec in DEMO_USERS:
			create_staff_user(spec["username"], spec["password"], spec["role"], spec["full_name"])
		frappe.db.commit()
	finally:
		frappe.set_user(previous_user)


@frappe.whitelist()
def create_staff_user(
	username: str,
	password: str,
	role: str = "XIII Cashier",
	full_name: str | None = None,
) -> str:
	if not frappe.db.exists("Role", role):
		frappe.throw(f"Role {role} does not exist")

	if frappe.db.exists("User", username):
		user = frappe.get_doc("User", username)
		if not user.enabled:
			user.enabled = 1
			user.save(ignore_permissions=True)
		if role not in {row.role for row in user.roles}:
			user.append("roles", {"role": role})
			user.save(ignore_permissions=True)
		update_password(user=username, pwd=password, logout_all_sessions=True)
		frappe.db.commit()
		return username

	user = frappe.get_doc(
		{
			"doctype": "User",
			"email": username,
			"first_name": full_name or username,
			"full_name": full_name or username,
			"user_type": "System User",
			"enabled": 1,
			"send_welcome_email": 0,
			"roles": [{"role": role}],
		}
	)
	user.insert(ignore_permissions=True)
	update_password(user=username, pwd=password)
	frappe.db.commit()
	return username
