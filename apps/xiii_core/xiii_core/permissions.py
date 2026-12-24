"""Server-side company and branch access enforcement."""

from __future__ import annotations

from collections.abc import Iterable

import frappe
from frappe import _
from frappe.exceptions import PermissionError

ALL_COMPANY_ROLES = frozenset(
	{"XIII Tenant Owner", "XIII Company Administrator", "XIII Auditor", "System Manager"}
)
ALL_BRANCH_ROLES = ALL_COMPANY_ROLES
STAFF_DOC = "XIII Staff Profile"


def current_user() -> str:
	return frappe.session.user or "Guest"


def has_role(role: str, user: str | None = None) -> bool:
	return role in frappe.get_roles(user or current_user())


def has_any_role(roles: Iterable[str], user: str | None = None) -> bool:
	user = user or current_user()
	return any(has_role(role, user) for role in roles)


def get_staff_profiles(user: str | None = None) -> list[dict]:
	user = user or current_user()
	return frappe.get_all(
		STAFF_DOC,
		filters={"user": user, "employment_status": "Active"},
		fields=["name", "company", "branch", "can_access_all_branches", "enabled"],
	)


def get_permitted_companies(user: str | None = None) -> list[str]:
	user = user or current_user()
	if user == "Administrator":
		rows = frappe.get_all("XIII Company", filters={"enabled": 1}, pluck="name")
		return [row for row in rows if row]
	if has_any_role(ALL_COMPANY_ROLES, user):
		rows = frappe.get_all("XIII Company", filters={"enabled": 1}, pluck="name")
		return [row for row in rows if row]
	rows = get_staff_profiles(user)
	return sorted({row.company for row in rows if row.enabled and row.company})


def get_permitted_branches(company: str, user: str | None = None) -> list[str]:
	user = user or current_user()
	assert_company_access(company, user)
	if user == "Administrator" or has_any_role(ALL_BRANCH_ROLES, user):
		rows = frappe.get_all(
			"XIII Branch", filters={"company": company, "enabled": 1}, pluck="name"
		)
		return [row for row in rows if row]
	rows = get_staff_profiles(user)
	branches = {
		row.branch for row in rows if row.enabled and row.company == company and row.branch
	}
	if any(row.can_access_all_branches for row in rows if row.enabled and row.company == company):
		all_rows = frappe.get_all(
			"XIII Branch", filters={"company": company, "enabled": 1}, pluck="name"
		)
		branches.update(row for row in all_rows if row)
	return sorted(branches)


def assert_company_access(company: str | None, user: str | None = None) -> None:
	if not company:
		raise PermissionError(_("Company is required"))
	if company not in get_permitted_companies(user):
		raise PermissionError(_("You do not have access to this company"))


def assert_branch_access(company: str, branch: str | None, user: str | None = None) -> None:
	assert_company_access(company, user)
	if not branch:
		raise PermissionError(_("Branch is required"))
	if branch not in get_permitted_branches(company, user):
		raise PermissionError(_("You do not have access to this branch"))


def is_read_only(user: str | None = None) -> bool:
	user = user or current_user()
	return has_role("XIII Auditor", user) and not has_any_role(
		{"XIII Tenant Owner", "XIII Company Administrator", "System Manager"}, user
	)


def assert_write_access(user: str | None = None) -> None:
	if is_read_only(user):
		raise PermissionError(_("Auditors have read-only access"))


def assert_doctype_access(doctype: str, company: str, branch: str | None = None) -> None:
	assert_company_access(company)
	if branch:
		assert_branch_access(company, branch)
	if not frappe.has_permission(doctype, ptype="read"):
		raise PermissionError(_("Not permitted to read {0}").format(doctype))
