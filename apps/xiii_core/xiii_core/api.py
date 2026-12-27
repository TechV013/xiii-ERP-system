"""Authenticated APIs for the XIII web and mobile clients."""

from __future__ import annotations

from typing import Any

import frappe
from frappe import _
from frappe.exceptions import PermissionError, ValidationError

from xiii_core.audit import log_event
from xiii_core.entitlements import get_features, has_entitlement
from xiii_core.permissions import (
	assert_branch_access,
	assert_company_access,
	assert_write_access,
	get_permitted_branches,
	get_permitted_companies,
	has_role,
	is_read_only,
)
from xiii_core.storage import create_download_url, create_upload_url

LIST_FIELDS: dict[str, list[str]] = {
	"XIII Company": ["name", "company_name", "short_name", "default_currency", "enabled"],
	"XIII Branch": ["name", "branch_name", "branch_code", "company", "is_default", "enabled"],
	"XIII Department": ["name", "department_name", "company", "parent_department", "enabled"],
	"XIII Location": ["name", "location_name", "company", "branch", "location_type", "enabled"],
	"XIII Party": ["name", "party_name", "party_type", "company", "tax_id", "enabled"],
	"XIII Contact": ["name", "full_name", "email", "phone", "company", "party"],
	"XIII Address": ["name", "address_line1", "city", "country", "company", "branch"],
	"XIII Staff Profile": ["name", "employee_name", "user", "company", "branch", "employment_status"],
	"XIII Business Settings": ["name", "company", "enabled", "feature_flags"],
	"XIII Audit Event": [
		"name", "action", "company", "branch", "user", "status", "severity", "event_at"
	],
}

NO_COMPANY_DOCTYPES = frozenset({"XIII Company", "XIII Audit Event"})


def _ok(data: Any) -> dict[str, Any]:
	return {"ok": True, "data": data}


def _company_of(doctype: str, doc: Any, payload: dict[str, Any] | None = None) -> str | None:
	if doctype in NO_COMPANY_DOCTYPES:
		return None
	return (payload or {}).get("company") or getattr(doc, "company", None)


def _branch_of(doctype: str, doc: Any, payload: dict[str, Any] | None = None) -> str | None:
	return (payload or {}).get("branch") or getattr(doc, "branch", None)


def _assert_scoped(doctype: str, company: str | None, branch: str | None) -> None:
	if doctype in NO_COMPANY_DOCTYPES:
		return
	assert_company_access(company)
	if branch:
		assert_branch_access(company, branch)


def _assert_manage_companies() -> None:
	if not (has_role("System Manager") or has_role("XIII Tenant Owner")):
		raise PermissionError(_("Only a Tenant Owner can manage companies"))


@frappe.whitelist(allow_guest=True)
def get_session_context() -> dict[str, Any]:
	companies = get_permitted_companies()
	first = companies[0] if companies else None
	return _ok(
		{
			"user": frappe.session.user,
			"roles": frappe.get_roles(),
			"read_only": is_read_only(),
			"companies": companies,
			"branches": {company: get_permitted_branches(company) for company in companies},
			"features": {company: get_features(company) for company in companies},
			"default_company": first,
		}
	)


@frappe.whitelist()
def get_companies() -> dict[str, Any]:
	return _ok(
		frappe.get_all(
			"XIII Company",
			filters={"name": ["in", get_permitted_companies()], "enabled": 1},
			fields=LIST_FIELDS["XIII Company"],
		)
	)


@frappe.whitelist()
def get_branches(company: str) -> dict[str, Any]:
	assert_company_access(company)
	return _ok(
		frappe.get_all(
			"XIII Branch",
			filters={"company": company, "name": ["in", get_permitted_branches(company)]},
			fields=LIST_FIELDS["XIII Branch"],
		)
	)


@frappe.whitelist()
def get_features_for(company: str) -> dict[str, Any]:
	assert_company_access(company)
	return _ok(get_features(company))


@frappe.whitelist()
def get_dashboard_summary(company: str, branch: str | None = None) -> dict[str, Any]:
	assert_company_access(company)
	branch_filters: dict[str, Any] = {"company": company, "enabled": 1}
	if branch:
		assert_branch_access(company, branch)
		branch_filters["name"] = branch
	return _ok(
		{
			"branches": frappe.db.count("XIII Branch", branch_filters),
			"departments": frappe.db.count("XIII Department", {"company": company, "enabled": 1}),
			"locations": frappe.db.count("XIII Location", {"company": company, "enabled": 1}),
			"staff": frappe.db.count(
				"XIII Staff Profile", {"company": company, "employment_status": "Active"}
			),
			"audit_events": frappe.db.count("XIII Audit Event", {"company": company}),
		}
	)


@frappe.whitelist()
def list_core_docs(
	doctype: str,
	company: str | None = None,
	branch: str | None = None,
	limit: int = 50,
	offset: int = 0,
) -> dict[str, Any]:
	if doctype not in LIST_FIELDS:
		raise ValidationError(_("Unsupported DocType"))
	filters: dict[str, Any] = {}
	if doctype not in NO_COMPANY_DOCTYPES:
		assert_company_access(company)
		filters["company"] = company
		if branch:
			assert_branch_access(company, branch)
			filters["branch"] = branch
	rows = frappe.get_all(
		doctype,
		filters=filters,
		fields=LIST_FIELDS[doctype],
		limit_page_length=max(1, min(int(limit), 200)),
		limit_start=max(0, int(offset)),
		order_by="modified desc",
	)
	return _ok(rows)


@frappe.whitelist()
def get_core_doc(doctype: str, name: str) -> dict[str, Any]:
	if doctype not in LIST_FIELDS:
		raise ValidationError(_("Unsupported DocType"))
	doc = frappe.get_doc(doctype, name)
	company = _company_of(doctype, doc)
	branch = _branch_of(doctype, doc)
	_assert_scoped(doctype, company, branch)
	return _ok(doc.as_dict())


@frappe.whitelist()
def save_core_doc(doctype: str, payload: dict[str, Any]) -> dict[str, Any]:
	if doctype not in LIST_FIELDS:
		raise ValidationError(_("Unsupported DocType"))
	assert_write_access()
	payload = dict(payload or {})
	name = payload.pop("name", None)
	if doctype == "XIII Company" and not name:
		_assert_manage_companies()
	company = _company_of(doctype, None, payload)
	branch = _branch_of(doctype, None, payload)
	_assert_scoped(doctype, company, branch)
	if doctype == "XIII Company" and name:
		_assert_manage_companies()
	if doctype == "XIII Audit Event":
		raise PermissionError(_("Audit events are append-only"))

	doc = frappe.get_doc(doctype, name) if name else frappe.new_doc(doctype)
	ignored = {"doctype", "owner", "creation", "modified", "modified_by", "docstatus", "idx", "name"}
	for field, value in payload.items():
		if field in ignored or not frappe.get_meta(doctype).has_field(field):
			continue
		if field == "enabled" and not value:
			value = 0
		setattr(doc, field, value)
	doc.save()
	log_event(
		"XIII Core Save",
		company=_company_of(doctype, doc),
		branch=_branch_of(doctype, doc),
		doctype=doctype,
		docname=doc.name,
		endpoint="xiii_core.api.save_core_doc",
		metadata={"payload": {key: str(value) for key, value in payload.items()}},
	)
	return _ok(doc.as_dict())


@frappe.whitelist()
def delete_core_doc(doctype: str, name: str) -> dict[str, Any]:
	if doctype not in LIST_FIELDS or doctype == "XIII Audit Event":
		raise ValidationError(_("Unsupported DocType"))
	assert_write_access()
	doc = frappe.get_doc(doctype, name)
	company = _company_of(doctype, doc)
	branch = _branch_of(doctype, doc)
	_assert_scoped(doctype, company, branch)
	if doctype == "XIII Company":
		_assert_manage_companies()
	doc.delete()
	log_event(
		"XIII Core Delete",
		company=company,
		branch=branch,
		doctype=doctype,
		docname=name,
		endpoint="xiii_core.api.delete_core_doc",
	)
	return _ok({"name": name, "deleted": True})


@frappe.whitelist()
def require_feature(company: str, feature: str) -> dict[str, Any]:
	assert_company_access(company)
	active = has_entitlement(feature, company)
	return _ok({"company": company, "feature": feature, "active": active})


@frappe.whitelist()
def get_upload_url(
	company: str,
	filename: str,
	content_type: str,
	size_bytes: int | str,
) -> dict[str, Any]:
	return _ok(create_upload_url(company, filename, content_type, size_bytes))


@frappe.whitelist()
def get_download_url(company: str, object_key: str) -> dict[str, Any]:
	return _ok(create_download_url(company, object_key))
