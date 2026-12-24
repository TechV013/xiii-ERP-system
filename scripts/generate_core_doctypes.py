"""Generate the XIII Core DocType JSON and controller skeletons.

Run from anywhere: python scripts/generate_core_doctypes.py
The generated files are committed; this script is the source of the schema shape.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "apps" / "xiii_core" / "xiii_core" / "xiii_core" / "doctype"
NOW = "2026-12-18 00:00:00.000000"


def f(name: str, label: str, fieldtype: str = "Data", **kwargs: Any) -> dict[str, Any]:
	return {"fieldname": name, "fieldtype": fieldtype, "label": label, **kwargs}


def slug(name: str) -> str:
	return re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")


def cls(name: str) -> str:
	return "".join(name.split())


DOCTYPES: dict[str, dict[str, Any]] = {
	"XIII Company": {
		"title_field": "company_name",
		"fields": [
			f("company_name", "Company Name", reqd=1, unique=1, in_list_view=1),
			f("short_name", "Short Name", reqd=1, unique=1, in_list_view=1),
			f("default_currency", "Default Currency", "Link", options="Currency", reqd=1, in_list_view=1),
			f("default_branch", "Default Branch", "Link", options="XIII Branch"),
			f("business_settings", "Business Settings", "Link", options="XIII Business Settings", read_only=1),
			f("date_format", "Date Format", "Select", options="yyyy-mm-dd\ndd-mm-yyyy\nmm-dd-yyyy", default="yyyy-mm-dd"),
			f("fiscal_year_start_month", "Fiscal Year Start Month", "Select", options="1\n4\n7\n10", default="1"),
			f("enabled", "Enabled", "Check", default=1, in_list_view=1),
			f("notes", "Notes", "Small Text"),
		],
	},
	"XIII Branch": {
		"title_field": "branch_name",
		"fields": [
			f("company", "Company", "Link", options="XIII Company", reqd=1, in_list_view=1),
			f("branch_name", "Branch Name", reqd=1, in_list_view=1),
			f("branch_code", "Branch Code", reqd=1, in_list_view=1),
			f("location", "Location", "Link", options="XIII Location"),
			f("manager", "Manager", "Link", options="XIII Staff Profile"),
			f("is_default", "Is Default", "Check"),
			f("enabled", "Enabled", "Check", default=1, in_list_view=1),
		],
	},
	"XIII Department": {
		"title_field": "department_name",
		"fields": [
			f("company", "Company", "Link", options="XIII Company", reqd=1, in_list_view=1),
			f("department_name", "Department Name", reqd=1, in_list_view=1),
			f("parent_department", "Parent Department", "Link", options="XIII Department"),
			f("head", "Head", "Link", options="XIII Staff Profile"),
			f("enabled", "Enabled", "Check", default=1, in_list_view=1),
		],
	},
	"XIII Location": {
		"title_field": "location_name",
		"fields": [
			f("company", "Company", "Link", options="XIII Company", reqd=1, in_list_view=1),
			f("branch", "Branch", "Link", options="XIII Branch", in_list_view=1),
			f("location_name", "Location Name", reqd=1, in_list_view=1),
			f("location_type", "Location Type", "Select", options="Office\nStore\nWarehouse\nOther", default="Store"),
			f("address", "Address", "Link", options="XIII Address"),
			f("enabled", "Enabled", "Check", default=1, in_list_view=1),
		],
	},
	"XIII Party": {
		"title_field": "party_name",
		"fields": [
			f("party_type", "Party Type", "Select", options="Customer\nSupplier\nEmployee\nOther", reqd=1, in_list_view=1),
			f("party_name", "Party Name", reqd=1, in_list_view=1),
			f("company", "Company", "Link", options="XIII Company", reqd=1, in_list_view=1),
			f("tax_id", "Tax ID", in_list_view=1),
			f("primary_contact", "Primary Contact", "Link", options="XIII Contact"),
			f("primary_address", "Primary Address", "Link", options="XIII Address"),
			f("enabled", "Enabled", "Check", default=1, in_list_view=1),
		],
	},
	"XIII Contact": {
		"title_field": "full_name",
		"fields": [
			f("first_name", "First Name"),
			f("last_name", "Last Name"),
			f("full_name", "Full Name", reqd=1, in_list_view=1),
			f("company", "Company", "Link", options="XIII Company", in_list_view=1),
			f("party", "Party", "Link", options="XIII Party"),
			f("email", "Email", in_list_view=1),
			f("phone", "Phone", in_list_view=1),
			f("is_primary", "Is Primary", "Check"),
			f("enabled", "Enabled", "Check", default=1),
		],
	},
	"XIII Address": {
		"title_field": "address_title",
		"fields": [
			f("company", "Company", "Link", options="XIII Company", reqd=1, in_list_view=1),
			f("branch", "Branch", "Link", options="XIII Branch"),
			f("address_title", "Address Title", reqd=1, in_list_view=1),
			f("address_line1", "Address Line 1", reqd=1),
			f("address_line2", "Address Line 2"),
			f("city", "City", reqd=1, in_list_view=1),
			f("state", "State"),
			f("postal_code", "Postal Code"),
			f("country", "Country", "Link", options="Country", reqd=1),
			f("is_primary", "Is Primary", "Check"),
			f("enabled", "Enabled", "Check", default=1),
		],
	},
	"XIII Staff Profile": {
		"title_field": "employee_name",
		"fields": [
			f("user", "User", "Link", options="User", reqd=1, unique=1, in_list_view=1),
			f("employee_name", "Employee Name", reqd=1, in_list_view=1),
			f("company", "Company", "Link", options="XIII Company", reqd=1, in_list_view=1),
			f("branch", "Branch", "Link", options="XIII Branch", in_list_view=1),
			f("department", "Department", "Link", options="XIII Department"),
			f("designation", "Designation"),
			f("role_profile", "Role Profile", "Link", options="Role Profile"),
			f("employment_status", "Employment Status", "Select", options="Active\nInactive\nSuspended", default="Active", in_list_view=1),
			f("can_access_all_branches", "Can Access All Branches", "Check"),
			f("enabled", "Enabled", "Check", default=1),
		],
	},
	"XIII Business Settings": {
		"title_field": "company",
		"fields": [
			f("company", "Company", "Link", options="XIII Company", reqd=1, unique=1, in_list_view=1),
			f("enabled", "Enabled", "Check", default=1, in_list_view=1),
			f("feature_flags", "Feature Flags (JSON)", "Text"),
			f("default_currency", "Default Currency", "Link", options="Currency"),
			f("base_locale", "Base Locale", "Select", options="en-IN\nen-US", default="en-IN"),
			f("audit_retention_days", "Audit Retention (Days)", "Int", default=365),
			f("strict_scope", "Strict Company/Branch Scope", "Check", default=1),
			f("notes", "Notes", "Small Text"),
		],
	},
	"XIII Audit Event": {
		"title_field": "action",
		"fields": [
			f("action", "Action", reqd=1, in_list_view=1),
			f("company", "Company", "Link", options="XIII Company", in_list_view=1),
			f("branch", "Branch", "Link", options="XIII Branch", in_list_view=1),
			f("user", "User", "Link", options="User", reqd=1, in_list_view=1),
			f("reference_doctype", "Reference DocType", in_list_view=1),
			f("reference_name", "Reference Name"),
			f("endpoint", "Endpoint"),
			f("status", "Status", "Select", options="Success\nFailed\nWarning", default="Success", in_list_view=1),
			f("severity", "Severity", "Select", options="Info\nWarning\nError\nCritical", default="Info", in_list_view=1),
			f("event_at", "Event At", "Datetime", reqd=1, default="Now", in_list_view=1),
			f("request_id", "Request ID"),
			f("message", "Message", "Small Text"),
			f("metadata", "Metadata (JSON)", "Text"),
		],
	},
}


def write_doctype(name: str, spec: dict[str, Any]) -> None:
	folder = BASE / slug(name)
	folder.mkdir(parents=True, exist_ok=True)
	fields = spec["fields"]
	doc = {
		"actions": [],
		"allow_rename": 0,
		"autoname": "hash",
		"creation": NOW,
		"doctype": "DocType",
		"editable_grid": 1,
		"engine": "InnoDB",
		"field_order": [field["fieldname"] for field in fields],
		"fields": fields,
		"indexes": [],
		"links": [],
		"modified": NOW,
		"module": "XIII Core",
		"name": name,
		"owner": "Administrator",
		"permissions": [],
		"sort_field": "modified",
		"sort_order": "DESC",
		"states": [],
		"title_field": spec.get("title_field", "name"),
		"track_changes": 1,
	}
	(folder / f"{slug(name)}.json").write_text(json.dumps(doc, indent=1) + "\n", encoding="utf-8")
	module = slug(name)
	controller = folder / f"{module}.py"
	if not controller.exists():
		controller.write_text(
			f'from __future__ import annotations\n\nimport frappe\nfrom frappe.model.document import Document\n\n\nclass {cls(name)}(Document):\n\tpass\n',
			encoding="utf-8",
		)
	init_file = folder / "__init__.py"
	if not init_file.exists():
		init_file.write_text("", encoding="utf-8")


def main() -> None:
	for name, spec in DOCTYPES.items():
		write_doctype(name, spec)
	print(f"Generated {len(DOCTYPES)} DocTypes in {BASE}")


if __name__ == "__main__":
	main()
