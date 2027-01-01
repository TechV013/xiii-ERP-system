"""Product lookup and price resolution."""

from __future__ import annotations

import frappe
from frappe import _
from frappe.exceptions import ValidationError
from frappe.utils import flt


def get_price(company: str, product: str, price_list: str | None = None) -> float:
	if price_list:
		row = frappe.db.get_value(
			"XIII Price List Item", {"parent": price_list, "product": product}, "rate"
		)
		if row is not None:
			return flt(row)
	return flt(frappe.db.get_value("XIII Product", product, "standard_rate"))


PRODUCT_FIELDS = [
	"name", "product_name", "sku", "base_uom", "standard_rate",
	"category", "track_inventory", "taxable", "enabled",
]


def get_product_row(product: str) -> dict | None:
	if not product:
		return None
	fields = ", ".join(f"p.{field}" for field in PRODUCT_FIELDS)
	row = frappe.db.sql(
		f"""select {fields},
			(select b.barcode from `tabXIII Barcode` b
			 where b.parent = p.name order by b.is_primary desc, b.idx asc limit 1) as barcode,
			coalesce((select sum(sle.quantity) from `tabXIII Stock Ledger Entry` sle
			 where sle.product = p.name), 0) as stock_balance
			from `tabXIII Product` p where p.name = %s""",
		[product],
		as_dict=True,
	)
	return row[0] if row else None


def get_product_by_barcode(company: str, barcode: str):
	rows = frappe.db.sql(
		"""select parent from `tabXIII Barcode`
			where barcode = %s
			and parent in (select name from `tabXIII Product` where company = %s and enabled = 1)""",
		[barcode, company],
		as_dict=True,
	)
	if not rows:
		return None
	if len(rows) > 1:
		raise ValidationError(_("Barcode is mapped to more than one product"))
	return rows[0].parent


def get_product_by_code(company: str, code: str):
	"""Resolve an exact barcode, QR product ID, or SKU within the company."""
	code = (code or "").strip()
	if not code:
		return None
	product = get_product_by_barcode(company, code)
	if product:
		return product
	rows = frappe.db.sql(
		"""select name from `tabXIII Product`
			where company = %s and enabled = 1 and (name = %s or sku = %s)
			order by case when name = %s then 0 else 1 end limit 1""",
		[company, code, code, code],
		as_dict=True,
	)
	return rows[0].name if rows else None


def search_products(company: str, search: str | None = None, limit: int = 50) -> list[dict]:
	fields = ", ".join(f"p.{field}" for field in PRODUCT_FIELDS)
	query = f"""select {fields},
		(select b.barcode from `tabXIII Barcode` b
		 where b.parent = p.name order by b.is_primary desc, b.idx asc limit 1) as barcode,
		coalesce((select sum(sle.quantity) from `tabXIII Stock Ledger Entry` sle
		 where sle.product = p.name), 0) as stock_balance
		from `tabXIII Product` p
		left join `tabXIII Item Category` c on c.name = p.category
		where p.company = %s and p.enabled = 1"""
	params: list = [company]
	if search:
		query += """ and (
			p.product_name like %s or p.sku like %s or c.category_name like %s
			or exists (select 1 from `tabXIII Barcode` b where b.parent = p.name and b.barcode like %s)
		)"""
		like = f"%{search}%"
		params += [like, like, like, like]
	query += " order by p.product_name asc limit %s"
	params.append(max(1, min(int(limit), 100)))
	return frappe.db.sql(query, params, as_dict=True)
