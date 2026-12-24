"""Stock ledger core. The ledger is the only source of truth for inventory."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from decimal import Decimal
from typing import Any

import frappe
from frappe import _
from frappe.exceptions import ValidationError
from frappe.utils import flt, now, today

from xiii_core.audit import log_event
from xiii_core.permissions import assert_branch_access, assert_company_access, has_any_role

LEDGER = "XIII Stock Ledger Entry"
SETTINGS = "XIII Retail Settings"


def _settings(company: str):
	return frappe.db.get_value(SETTINGS, {"company": company}, ["name", "allow_negative_stock",
		"manager_override_negative_stock", "stock_precision"], as_dict=True)


def precision(company: str) -> int:
	row = _settings(company)
	return int(row.stock_precision or 6) if row else 6


def q(value: Any, company: str) -> float:
	return round(flt(value), precision(company))


@contextmanager
def stock_lock(product: str, warehouse: str) -> Iterator[None]:
	key = f"xiii_stock:{product}:{warehouse}"
	locked = frappe.db.sql("select get_lock(%s, 15)", [key])[0][0]
	if not locked:
		frappe.throw(_("Stock record is busy. Retry the request."))
	try:
		yield
	finally:
		frappe.db.sql("select release_lock(%s)", [key])


def get_balance(product: str, warehouse: str) -> float:
	value = frappe.db.sql(
		f"""select coalesce(sum(quantity), 0)
			from `tab{LEDGER}`
			where product = %s and warehouse = %s""",
		[product, warehouse],
	)[0][0]
	return flt(value)


def get_average_rate(product: str, warehouse: str) -> float:
	row = frappe.db.sql(
		f"""select coalesce(sum(quantity), 0) as qty, coalesce(sum(amount), 0) as amount
			from `tab{LEDGER}`
			where product = %s and warehouse = %s and quantity > 0""",
		[product, warehouse],
		as_dict=True,
	)[0]
	qty = flt(row.qty)
	return flt(row.amount) / qty if qty > 0 else 0.0


def _validate_context(company: str, branch: str, warehouse: str, product: str) -> None:
	assert_company_access(company)
	assert_branch_access(company, branch)
	warehouse_row = frappe.db.get_value(
		"XIII Warehouse", warehouse, ["company", "branch"], as_dict=True
	)
	if not warehouse_row or warehouse_row.company != company or warehouse_row.branch != branch:
		raise ValidationError(_("Warehouse does not belong to the selected company and branch"))
	product_company = frappe.db.get_value("XIII Product", product, "company")
	if product_company != company:
		raise ValidationError(_("Product does not belong to the selected company"))


def _check_negative(company: str, projected: float) -> None:
	if projected >= 0:
		return
	settings = _settings(company)
	if settings and settings.allow_negative_stock:
		return
	if settings and settings.manager_override_negative_stock and has_any_role(
		{"System Manager", "XIII Tenant Owner", "XIII Company Administrator", "XIII Store Manager"}
	):
		return
	frappe.throw(_("Insufficient stock. Negative stock is disabled for this company."))


def create_ledger_entry(
	*,
	company: str,
	branch: str,
	warehouse: str,
	product: str,
	quantity: float,
	transaction_type: str,
	transaction_doctype: str | None = None,
	transaction_name: str | None = None,
	voucher_no: str | None = None,
	rate: float | None = None,
	posting_date: str | None = None,
	remarks: str | None = None,
	idempotency_key: str | None = None,
) -> str:
	_validate_context(company, branch, warehouse, product)
	key = idempotency_key or frappe.generate_hash(length=24)
	if frappe.db.exists(LEDGER, {"idempotency_key": key}):
		existing = frappe.db.get_value(LEDGER, {"idempotency_key": key}, "name")
		return existing

	with stock_lock(product, warehouse):
		movement = q(quantity, company)
		if not movement:
			frappe.throw(_("Ledger quantity cannot be zero"))
		balance = q(get_balance(product, warehouse), company)
		projected = q(balance + movement, company)
		_check_negative(company, projected)
		average = q(get_average_rate(product, warehouse), company)
		valuation_rate = q(rate, company) if movement > 0 and rate is not None else average
		entry = frappe.new_doc(LEDGER)
		entry.company = company
		entry.branch = branch
		entry.warehouse = warehouse
		entry.product = product
		entry.quantity = movement
		entry.balance_quantity = projected
		entry.valuation_rate = valuation_rate
		entry.amount = q(movement * valuation_rate, company)
		entry.transaction_type = transaction_type
		entry.transaction_doctype = transaction_doctype
		entry.transaction_name = transaction_name
		entry.voucher_no = voucher_no
		entry.posting_date = posting_date or today()
		entry.posting_time = now().split(" ")[1]
		entry.idempotency_key = key
		entry.remarks = remarks
		entry.insert(ignore_permissions=True)

	log_event(
		"Stock Ledger Entry",
		company=company,
		branch=branch,
		doctype=LEDGER,
		docname=entry.name,
		metadata={
			"product": product, "quantity": movement, "balance": projected,
			"transaction": transaction_type,
		},
	)
	return entry.name


def reverse_ledger_entry(
	original_name: str,
	*,
	reason: str,
	approved_by: str | None = None,
	quantity: float | None = None,
) -> str:
	original = frappe.db.get_value(
		LEDGER,
		original_name,
		["name", "company", "branch", "warehouse", "product", "quantity", "reversal_of", "valuation_rate"],
		as_dict=True,
	)
	if not original:
		raise ValidationError(_("Ledger entry does not exist"))
	if original.reversal_of:
		raise ValidationError(_("A reversal cannot itself be reversed"))
	if frappe.db.exists(LEDGER, {"reversal_of": original_name}):
		raise ValidationError(_("This ledger entry was already reversed"))
	amount = abs(flt(original.quantity))
	if quantity is not None and q(abs(quantity), original.company) != amount:
		raise ValidationError(_("Reversal quantity must match the original entry"))
	movement = -flt(original.quantity)
	return create_ledger_entry(
		company=original.company,
		branch=original.branch,
		warehouse=original.warehouse,
		product=original.product,
		quantity=movement,
		transaction_type="Stock Reversal",
		transaction_doctype="XIII Stock Reversal",
		voucher_no=original_name,
		rate=flt(original.valuation_rate),
		remarks=f"{reason} | approved_by={approved_by or frappe.session.user}",
		idempotency_key=f"reversal:{original_name}",
	)
