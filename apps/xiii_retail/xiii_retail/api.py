"""Retail APIs shared by the XIII web and mobile clients."""

from __future__ import annotations

from typing import Any

import re

import frappe
from frappe import _
from frappe.exceptions import ValidationError
from frappe.utils import flt, getdate, today

from xiii_core.audit import log_event
from xiii_core.entitlements import require_entitlement
from xiii_core.permissions import (
	assert_branch_access,
	assert_company_access,
	assert_write_access,
)
from xiii_retail.pricing import (
	get_price,
	get_product_by_code,
	get_product_row,
	search_products,
)
from xiii_retail.stock import get_average_rate, get_balance
from xiii_retail.validators import validate_scope


def _ok(data: Any) -> dict[str, Any]:
	return {"ok": True, "data": data}


def _scope(company: str, branch: str | None = None) -> None:
	require_entitlement("retail", company)
	assert_company_access(company)
	if branch:
		assert_branch_access(company, branch)


def _existing(key: str, value: str | None):
	if not value:
		return None
	doctypes = ("XIII POS Invoice", "XIII Purchase Receipt", "XIII POS Return")
	for doctype in doctypes:
		if frappe.db.exists(doctype, {"idempotency_key": value}):
			return {"doctype": doctype, "name": frappe.db.get_value(doctype, {"idempotency_key": value}, "name")}
	return None


@frappe.whitelist()
def get_warehouses(company: str, branch: str | None = None) -> dict[str, Any]:
	_scope(company, branch)
	filters: dict[str, Any] = {"company": company, "enabled": 1}
	if branch:
		filters["branch"] = branch
	rows = frappe.get_all(
		"XIII Warehouse",
		filters=filters,
		fields=["name", "warehouse_name", "branch"],
		order_by="warehouse_name asc",
	)
	return _ok(rows)


@frappe.whitelist()
def get_products(company: str, search: str | None = None, limit: int = 50) -> dict[str, Any]:
	_scope(company)
	return _ok(search_products(company, search, limit))


@frappe.whitelist()
def lookup_barcode(company: str, barcode: str) -> dict[str, Any]:
	_scope(company)
	code = str(barcode or "").strip()
	if code.startswith("XIII:PRODUCT:"):
		code = code[len("XIII:PRODUCT:"):].strip()
	product = get_product_by_code(company, code)
	if not product:
		return _ok({"found": False})
	row = get_product_row(product)
	price = get_price(company, product)
	if row:
		row["standard_rate"] = price
	return _ok({"found": True, "product": row or product, "price": price})


@frappe.whitelist()
def get_counter_context(company: str, branch: str | None = None) -> dict[str, Any]:
	_scope(company, branch)
	settings = frappe.db.get_value(
		"XIII Retail Settings", {"company": company, "enabled": 1},
		["tax_rate", "default_warehouse"], as_dict=True,
	) or {}
	filters: dict[str, Any] = {"company": company, "enabled": 1}
	if branch:
		filters["branch"] = branch
	warehouses = frappe.get_all(
		"XIII Warehouse", filters=filters,
		fields=["name", "warehouse_name", "branch"], order_by="warehouse_name asc",
	)
	return _ok(
		{
			"tax_rate": flt(settings.get("tax_rate")),
			"default_warehouse": settings.get("default_warehouse"),
			"warehouses": warehouses,
			"payment_modes": ["Cash", "Card", "UPI", "Bank Transfer"],
		}
	)


def _default_uom() -> str:
	for name, short in (("Nos", "Nos"), ("Unit", "Unit"), ("Piece", "Pc")):
		existing = frappe.db.get_value("XIII UOM", {"uom_name": name}, "name") or frappe.db.get_value(
			"XIII UOM", {"short_name": short}, "name"
		)
		if existing:
			return existing
	doc = frappe.new_doc("XIII UOM")
	doc.uom_name = "Nos"
	doc.short_name = "Nos"
	doc.enabled = 1
	doc.insert(ignore_permissions=True)
	return doc.name


def _category_for(company: str, payload: dict[str, Any]) -> str | None:
	category = (payload.get("category") or "").strip() if isinstance(payload.get("category"), str) else payload.get("category")
	if category:
		if frappe.db.get_value("XIII Item Category", category, "company") != company:
			raise ValidationError(_("Category must belong to the selected company"))
		return category
	name = (payload.get("category_name") or "").strip()
	if not name:
		return None
	existing = frappe.db.get_value(
		"XIII Item Category", {"company": company, "category_name": name}, "name"
	)
	if existing:
		return existing
	doc = frappe.new_doc("XIII Item Category")
	doc.company = company
	doc.category_name = name
	doc.enabled = 1
	doc.insert(ignore_permissions=True)
	return doc.name


@frappe.whitelist()
def create_product(payload: dict[str, Any]) -> dict[str, Any]:
	"""Create a sellable item (store product or cafe menu item) from the counter UI."""
	payload = dict(payload or {})
	company = payload.get("company")
	_scope(company)
	assert_write_access()

	product_name = (payload.get("product_name") or "").strip()
	if not product_name:
		raise ValidationError(_("Product name is required"))
	sku = (payload.get("sku") or "").strip().upper()
	if not sku:
		sku = re.sub(r"[^A-Z0-9]+", "-", product_name.upper()).strip("-")[:24] or "ITEM"
		if frappe.db.exists("XIII Product", {"company": company, "sku": sku}):
			sku = f"{sku}-{frappe.generate_hash(length=6).upper()}"
	rate = flt(payload.get("standard_rate"))
	if rate < 0:
		raise ValidationError(_("Rate cannot be negative"))

	doc = frappe.new_doc("XIII Product")
	doc.company = company
	doc.product_name = product_name
	doc.sku = sku
	doc.category = _category_for(company, payload)
	doc.base_uom = payload.get("base_uom") or _default_uom()
	doc.standard_rate = rate
	doc.taxable = 0 if payload.get("taxable") in (0, False, "0") else 1
	doc.track_inventory = 0 if payload.get("track_inventory") in (0, False, "0") else 1
	doc.enabled = 1
	barcodes = payload.get("barcodes") or ([payload["barcode"]] if payload.get("barcode") else [])
	seen = set()
	for index, barcode in enumerate(barcodes):
		code = str(barcode).strip()
		if not code or code in seen:
			continue
		seen.add(code)
		doc.append("barcodes", {"barcode": code, "uom": doc.base_uom, "is_primary": 1 if index == 0 else 0})
	doc.insert()
	log_event(
		"Retail Product Create", company=company, doctype=doc.doctype, docname=doc.name,
		endpoint="xiii_retail.api.create_product",
	)
	row = get_product_row(doc.name) or doc.as_dict()
	return _ok({"name": doc.name, "product": row})


def _supplier_for(company: str, name: str | None) -> str:
	label = (name or "").strip() or "Walk-in Supplier"
	existing = frappe.db.get_value(
		"XIII Party", {"company": company, "party_type": "Supplier", "party_name": label}, "name"
	)
	if existing:
		return existing
	doc = frappe.new_doc("XIII Party")
	doc.company = company
	doc.party_type = "Supplier"
	doc.party_name = label
	doc.enabled = 1
	doc.insert(ignore_permissions=True)
	return doc.name


@frappe.whitelist()
def create_stock_in(payload: dict[str, Any]) -> dict[str, Any]:
	"""Receive stock (stock-in) without needing a pre-created supplier party."""
	payload = dict(payload or {})
	company, branch = payload.get("company"), payload.get("branch")
	_scope(company, branch)
	assert_write_access()
	key = payload.get("idempotency_key")
	if not key:
		raise ValidationError(_("idempotency_key is required for stock-in"))
	found = _existing("idempotency_key", key)
	if found:
		return _ok(found)
	items = [
		{"product": row.get("product"), "qty": flt(row.get("qty")), "rate": flt(row.get("rate"))}
		for row in payload.get("items", [])
		if row.get("product")
	]
	if not items or any(row["qty"] <= 0 for row in items):
		raise ValidationError(_("Add at least one item with quantity greater than zero"))
	doc = frappe.new_doc("XIII Purchase Receipt")
	doc.company = company
	doc.branch = branch
	doc.supplier = _supplier_for(company, payload.get("supplier_name") or payload.get("supplier"))
	doc.warehouse = payload.get("warehouse")
	doc.idempotency_key = key
	if payload.get("received_date"):
		doc.received_date = payload["received_date"]
	for row in items:
		doc.append("items", {
			"product": row["product"], "qty": row["qty"],
			"rate": row["rate"] or get_price(company, row["product"]),
		})
	return _commit_doc(doc, "Retail Stock In")


@frappe.whitelist()
def get_stock_balance(company: str, branch: str, warehouse: str, product: str) -> dict[str, Any]:
	_scope(company, branch)
	return _ok(
		{
			"product": product,
			"warehouse": warehouse,
			"balance": get_balance(product, warehouse),
			"average_rate": get_average_rate(product, warehouse),
		}
	)


@frappe.whitelist()
def get_stock_ledger(company: str, product: str | None = None, limit: int = 50) -> dict[str, Any]:
	_scope(company)
	filters: dict[str, Any] = {"company": company}
	if product:
		filters["product"] = product
	rows = frappe.get_all(
		"XIII Stock Ledger Entry",
		filters=filters,
		fields=[
			"name", "product", "warehouse", "quantity", "balance_quantity",
			"valuation_rate", "transaction_type", "posting_date",
		],
		limit_page_length=max(1, min(int(limit), 200)),
		order_by="creation desc",
	)
	return _ok(rows)


@frappe.whitelist()
def get_dashboard(company: str, branch: str | None = None) -> dict[str, Any]:
	_scope(company, branch)
	filters: dict[str, Any] = {"company": company, "docstatus": 1}
	today_filters = dict(filters, posting_date=getdate(today()))
	if branch:
		filters["branch"] = branch
		today_filters["branch"] = branch
	today_total = frappe.db.sql(
		"""select coalesce(sum(grand_total), 0) from `tabXIII POS Invoice`
		where company = %s and docstatus = 1 and posting_date = %s"""
		+ (" and branch = %s" if branch else ""),
		[company, getdate(today()), branch] if branch else [company, getdate(today())],
	)[0][0]
	payment_split = frappe.db.sql(
		"""select payment_mode, coalesce(sum(grand_total), 0) as total, count(*) as invoices
		from `tabXIII POS Invoice`
		where company = %s and docstatus = 1 and posting_date = %s"""
		+ (" and branch = %s" if branch else "")
		+ " group by payment_mode order by total desc",
		[company, getdate(today()), branch] if branch else [company, getdate(today())],
		as_dict=True,
	)
	order_split = frappe.db.sql(
		"""select coalesce(order_type, 'Counter') as order_type,
			coalesce(sum(grand_total), 0) as total, count(*) as invoices
		from `tabXIII POS Invoice`
		where company = %s and docstatus = 1 and posting_date = %s"""
		+ (" and branch = %s" if branch else "")
		+ " group by order_type order by total desc",
		[company, getdate(today()), branch] if branch else [company, getdate(today())],
		as_dict=True,
	)
	low_stock = frappe.db.sql(
		"""select p.name, p.product_name, p.sku,
			coalesce((select sum(sle.quantity) from `tabXIII Stock Ledger Entry` sle
			 where sle.product = p.name), 0) as balance
		from `tabXIII Product` p
		where p.company = %s and p.enabled = 1 and p.track_inventory = 1
		having balance <= 5 order by balance asc, p.product_name asc limit 10""",
		[company],
		as_dict=True,
	)
	# Branch-scoped low stock needs warehouse filtering; the company-wide
	# signal above is still useful for a single-counter pilot.
	return _ok(
		{
			"products": frappe.db.count("XIII Product", {"company": company, "enabled": 1}),
			"stock_entries": frappe.db.count("XIII Stock Ledger Entry", {"company": company}),
			"pos_invoices": frappe.db.count("XIII POS Invoice", filters),
			"purchase_receipts": frappe.db.count("XIII Purchase Receipt", filters),
			"today_sales_total": flt(today_total),
			"today_refund_total": flt(
				frappe.db.sql(
					"""select coalesce(sum(refund_amount), 0) from `tabXIII POS Return`
					where company = %s and docstatus = 1 and date(creation) = %s"""
					+ (" and branch = %s" if branch else ""),
					[company, getdate(today()), branch] if branch else [company, getdate(today())],
				)[0][0]
			),
			"today_invoices": frappe.db.count("XIII POS Invoice", today_filters),
			"sales_by_payment_mode": payment_split,
			"sales_by_order_type": order_split,
			"low_stock": low_stock,
		}
	)


def _commit_doc(doc, action: str) -> dict[str, Any]:
	doc.insert()
	if hasattr(doc, "submit") and doc.meta.get_field("naming_series"):
		doc.submit()
	log_event(
		action,
		company=doc.company,
		branch=doc.branch,
		doctype=doc.doctype,
		docname=doc.name,
		endpoint="xiii_retail.api",
	)
	return _ok(
		{
			"name": doc.name,
			"doctype": doc.doctype,
			"status": getattr(doc, "status", None),
			"grand_total": flt(getattr(doc, "grand_total", 0)),
			"change_amount": flt(getattr(doc, "change_amount", 0)),
			"payment_mode": getattr(doc, "payment_mode", None),
		}
	)


@frappe.whitelist()
def create_purchase_receipt(payload: dict[str, Any]) -> dict[str, Any]:
	payload = dict(payload or {})
	company, branch = payload.get("company"), payload.get("branch")
	_scope(company, branch)
	key = payload.get("idempotency_key")
	found = _existing("idempotency_key", key)
	if found:
		return _ok(found)
	doc = frappe.new_doc("XIII Purchase Receipt")
	for field in ("company", "branch", "supplier", "warehouse", "purchase_order", "received_date", "idempotency_key"):
		if payload.get(field):
			setattr(doc, field, payload[field])
	for row in payload.get("items", []):
		doc.append("items", {
			"product": row.get("product"),
			"qty": flt(row.get("qty")),
			"rate": flt(row.get("rate")) or get_price(company, row.get("product")),
		})
	return _commit_doc(doc, "Retail Purchase Receipt")


def _shift_summary(shift: str) -> dict[str, Any]:
	row = frappe.db.get_value(
		"XIII POS Shift", shift,
		["name", "company", "branch", "cashier", "start_time", "end_time", "opening_amount", "closing_amount", "expected_amount", "status"],
		as_dict=True,
	)
	if not row:
		return {}
	sales = frappe.db.sql(
		"""select count(*) as invoices,
			coalesce(sum(grand_total), 0) as total,
			coalesce(sum(case when payment_mode = 'Cash' then grand_total else 0 end), 0) as cash_total
		from `tabXIII POS Invoice` where shift = %s and docstatus = 1""",
		[shift],
		as_dict=True,
	)[0]
	refunds = frappe.db.sql(
		"""select count(*) as returns_count,
			coalesce(sum(ret.refund_amount), 0) as total,
			coalesce(sum(case when ret.refund_mode = 'Cash' then ret.refund_amount else 0 end), 0) as cash_total
		from `tabXIII POS Return` ret
		inner join `tabXIII POS Invoice` invoice on invoice.name = ret.invoice
		where invoice.shift = %s and ret.docstatus = 1""",
		[shift],
		as_dict=True,
	)[0]
	opening = flt(row.get("opening_amount"))
	cash_sales = flt(sales.get("cash_total"))
	cash_refunds = flt(refunds.get("cash_total"))
	return {
		**row,
		"invoices": int(sales.get("invoices") or 0),
		"sales_total": flt(sales.get("total")),
		"cash_sales": cash_sales,
		"returns_count": int(refunds.get("returns_count") or 0),
		"refund_total": flt(refunds.get("total")),
		"cash_refunds": cash_refunds,
		"expected_cash": round(opening + cash_sales - cash_refunds, 6),
	}


@frappe.whitelist()
def get_open_shift(company: str, branch: str) -> dict[str, Any]:
	"""The current cashier's open shift for this counter, with its day-to-date summary."""
	_scope(company, branch)
	name = frappe.db.get_value(
		"XIII POS Shift",
		{"company": company, "branch": branch, "cashier": frappe.session.user, "status": "Open"},
		"name",
		order_by="start_time desc",
	)
	return _ok({"shift": _shift_summary(name) if name else None})


@frappe.whitelist()
def get_shift_summary(name: str) -> dict[str, Any]:
	doc = frappe.get_doc("XIII POS Shift", name)
	validate_scope(doc)
	return _ok(_shift_summary(name))


@frappe.whitelist()
def open_pos_shift(payload: dict[str, Any]) -> dict[str, Any]:
	payload = dict(payload or {})
	company, branch = payload.get("company"), payload.get("branch")
	_scope(company, branch)
	assert_write_access()
	existing = frappe.db.get_value(
		"XIII POS Shift",
		{"company": company, "branch": branch, "cashier": frappe.session.user, "status": "Open"},
		"name",
	)
	if existing:
		return _ok({"name": existing, "status": "Open", "already_open": True})
	doc = frappe.new_doc("XIII POS Shift")
	doc.company = company
	doc.branch = branch
	doc.cashier = frappe.session.user
	doc.start_time = frappe.utils.now()
	doc.opening_amount = flt(payload.get("opening_amount"))
	doc.status = "Open"
	doc.insert()
	log_event("Retail POS Shift Open", company=company, branch=branch, doctype=doc.doctype, docname=doc.name)
	return _ok({"name": doc.name, "status": doc.status, "shift": _shift_summary(doc.name)})


@frappe.whitelist()
def close_pos_shift(name: str, closing_amount: float) -> dict[str, Any]:
	doc = frappe.get_doc("XIII POS Shift", name)
	validate_scope(doc)
	doc.closing_amount = flt(closing_amount)
	doc.submit()
	log_event("Retail POS Shift Close", company=doc.company, branch=doc.branch, doctype=doc.doctype, docname=doc.name)
	return _ok(
		{
			"name": doc.name,
			"status": "Closed",
			"expected_amount": doc.expected_amount,
			"shift": _shift_summary(doc.name),
		}
	)


@frappe.whitelist()
def create_pos_invoice(payload: dict[str, Any]) -> dict[str, Any]:
	payload = dict(payload or {})
	company, branch = payload.get("company"), payload.get("branch")
	_scope(company, branch)
	key = payload.get("idempotency_key")
	if not key:
		raise ValidationError(_("idempotency_key is required for POS invoices"))
	found = _existing("idempotency_key", key)
	if found:
		return _ok(found)
	doc = frappe.new_doc("XIII POS Invoice")
	for field in (
		"company", "branch", "warehouse", "shift", "customer", "order_type", "order_note", "posting_date",
		"discount_amount", "paid_amount", "payment_mode", "idempotency_key",
	):
		if payload.get(field):
			setattr(doc, field, payload[field])
	for row in payload.get("items", []):
		product = row.get("product")
		doc.append("items", {
			"product": product,
			"qty": flt(row.get("qty")),
			"rate": flt(row.get("rate")) or get_price(company, product),
		})
	return _commit_doc(doc, "Retail POS Invoice")


@frappe.whitelist()
def create_pos_return(payload: dict[str, Any]) -> dict[str, Any]:
	payload = dict(payload or {})
	company, branch = payload.get("company"), payload.get("branch")
	_scope(company, branch)
	key = payload.get("idempotency_key")
	if not key:
		raise ValidationError(_("idempotency_key is required for POS returns"))
	found = _existing("idempotency_key", key)
	if found:
		return _ok(found)
	doc = frappe.new_doc("XIII POS Return")
	for field in ("company", "branch", "invoice", "warehouse", "reason", "refund_mode", "idempotency_key"):
		if payload.get(field):
			setattr(doc, field, payload[field])
	for row in payload.get("items", []):
		doc.append("items", {
			"product": row.get("product"),
			"qty": flt(row.get("qty")),
			"rate": flt(row.get("rate")),
		})
	return _commit_doc(doc, "Retail POS Return")


@frappe.whitelist()
def get_invoice_detail(company: str, branch: str | None, invoice: str) -> dict[str, Any]:
	"""Invoice header + lines with already-returned quantities (for the returns screen)."""
	_scope(company, branch)
	header = frappe.db.get_value(
		"XIII POS Invoice", invoice,
		["name", "posting_date", "customer", "order_type", "order_note", "grand_total", "paid_amount", "payment_mode", "status", "warehouse", "branch"],
		as_dict=True,
	)
	if not header or header.branch != (branch or header.branch):
		raise ValidationError(_("Invoice not found for this branch"))
	returned = {
		row.product: flt(row.qty)
		for row in frappe.db.sql(
			"""select chi.product, coalesce(sum(chi.qty), 0) as qty
			from `tabXIII POS Return Item` chi
			inner join `tabXIII POS Return` parent on parent.name = chi.parent
			where parent.invoice = %s and parent.docstatus = 1
			group by chi.product""",
			[invoice],
			as_dict=True,
		)
	}
	items = frappe.get_all(
		"XIII POS Invoice Item",
		filters={"parent": invoice},
		fields=["name", "product", "qty", "rate", "amount"],
		order_by="idx asc",
	)
	lines = []
	for row in items:
		done = returned.get(row["product"], 0.0)
		lines.append(
			{
				**row,
				"product_name": frappe.db.get_value("XIII Product", row["product"], "product_name"),
				"already_returned": done,
				"returnable_qty": max(0.0, flt(row["qty"]) - done),
			}
		)
	return _ok({"invoice": header, "items": lines})


@frappe.whitelist()
def get_returns_report(company: str, branch: str | None = None) -> dict[str, Any]:
	_scope(company, branch)
	conditions = "ret.company = %s and ret.docstatus = 1"
	params: list[Any] = [company]
	if branch:
		conditions += " and ret.branch = %s"
		params.append(branch)
	rows = frappe.db.sql(
		f"""select ret.name, ret.invoice, date(ret.creation) as return_date,
			ret.refund_amount, ret.refund_mode, ret.reason, ret.status
			from `tabXIII POS Return` ret where {conditions}
			order by ret.creation desc limit 200""",
		params,
		as_dict=True,
	)
	return _ok(rows)


@frappe.whitelist()
def get_sales_report(company: str, branch: str | None = None) -> dict[str, Any]:
	_scope(company, branch)
	conditions = "invoice.company = %s and invoice.docstatus = 1"
	params: list[Any] = [company]
	if branch:
		conditions += " and invoice.branch = %s"
		params.append(branch)
	rows = frappe.db.sql(
		f"""select invoice.name, invoice.posting_date, invoice.customer, invoice.order_type,
			invoice.grand_total, invoice.paid_amount, invoice.payment_mode, invoice.status
			from `tabXIII POS Invoice` invoice where {conditions}
			order by invoice.posting_date desc limit 200""",
		params,
		as_dict=True,
	)
	return _ok(rows)
