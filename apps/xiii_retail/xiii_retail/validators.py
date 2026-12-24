"""Shared Retail DocType validation."""

from __future__ import annotations

import frappe
from frappe import _
from frappe.exceptions import ValidationError
from frappe.utils import flt

from xiii_core.permissions import assert_branch_access, assert_company_access


def validate_scope(doc) -> None:
	company = getattr(doc, "company", None)
	branch = getattr(doc, "branch", None)
	assert_company_access(company)
	if branch:
		assert_branch_access(company, branch)


def validate_warehouse(company: str, branch: str, warehouse: str) -> None:
	row = frappe.db.get_value("XIII Warehouse", warehouse, ["company", "branch"], as_dict=True)
	if not row or row.company != company or row.branch != branch:
		raise ValidationError(_("Warehouse does not belong to the selected company and branch"))


def validate_party(company: str, party: str | None, expected_type: str | None = None) -> None:
	if not party:
		return
	values = frappe.db.get_value("XIII Party", party, ["company", "party_type"], as_dict=True)
	if not values or values.company != company:
		raise ValidationError(_("Party does not belong to the selected company"))
	if expected_type and values.party_type != expected_type:
		raise ValidationError(_("Party must be a {0}").format(expected_type))


def calculate_rows(rows: list, qty_field: str = "qty", rate_field: str = "rate") -> tuple[float, float]:
	total_qty = 0.0
	total_amount = 0.0
	for row in rows:
		qty = flt(row.get(qty_field))
		rate = flt(row.get(rate_field))
		if qty <= 0:
			raise ValidationError(_("Quantity must be greater than zero"))
		if rate < 0:
			raise ValidationError(_("Rate cannot be negative"))
		row.amount = round(qty * rate, 6)
		total_qty += qty
		total_amount += flt(row.amount)
	return round(total_qty, 6), round(total_amount, 6)


def validate_product_company(company: str, product: str) -> None:
	if frappe.db.get_value("XIII Product", product, "company") != company:
		raise ValidationError(_("Product does not belong to the selected company"))
