"""Generate XIII Retail DocType JSON and controller skeletons."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "apps" / "xiii_retail" / "xiii_retail" / "xiii_retail" / "doctype"
NOW = "2026-12-18 00:00:00.000000"


def f(name: str, label: str, fieldtype: str = "Data", **kwargs: Any) -> dict[str, Any]:
	return {"fieldname": name, "fieldtype": fieldtype, "label": label, **kwargs}


def slug(name: str) -> str:
	return re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")


def cls(name: str) -> str:
	return "".join(name.split())


COMPANY = f("company", "Company", "Link", options="XIII Company", reqd=1, in_list_view=1)
BRANCH = f("branch", "Branch", "Link", options="XIII Branch", reqd=1, in_list_view=1)

DOCTYPES: dict[str, dict[str, Any]] = {
	"XIII Retail Settings": {"title_field": "company", "fields": [
		COMPANY, f("default_warehouse", "Default Warehouse", "Link", options="XIII Warehouse", reqd=1),
		f("default_price_list", "Default Price List", "Link", options="XIII Price List"),
		f("allow_negative_stock", "Allow Negative Stock", "Check"),
		f("manager_override_negative_stock", "Manager May Override Negative Stock", "Check", default=1),
		f("stock_precision", "Decimal Precision", "Int", default=6),
		f("tax_rate", "Default Tax Rate (%)", "Float", default=0),
		f("enabled", "Enabled", "Check", default=1),
	]},
	"XIII UOM": {"title_field": "uom_name", "fields": [
		f("uom_name", "UOM Name", reqd=1, unique=1, in_list_view=1),
		f("short_name", "Short Name", reqd=1, unique=1, in_list_view=1),
		f("enabled", "Enabled", "Check", default=1),
	]},
	"XIII UOM Conversion": {"title_field": "from_uom", "fields": [
		f("from_uom", "From UOM", "Link", options="XIII UOM", reqd=1, in_list_view=1),
		f("to_uom", "To UOM", "Link", options="XIII UOM", reqd=1, in_list_view=1),
		f("conversion_factor", "Conversion Factor", "Float", reqd=1, default=1),
	]},
	"XIII Item Category": {"title_field": "category_name", "fields": [
		COMPANY, f("category_name", "Category Name", reqd=1, in_list_view=1),
		f("parent_category", "Parent Category", "Link", options="XIII Item Category"),
		f("enabled", "Enabled", "Check", default=1),
	]},
	"XIII Barcode": {"istable": True, "fields": [
		f("barcode", "Barcode", reqd=1, in_list_view=1),
		f("uom", "UOM", "Link", options="XIII UOM", reqd=1),
		f("is_primary", "Is Primary", "Check"),
	]},
	"XIII Product": {"title_field": "product_name", "fields": [
		COMPANY, f("product_name", "Product Name", reqd=1, in_list_view=1),
		f("sku", "SKU", reqd=1, in_list_view=1),
		f("category", "Category", "Link", options="XIII Item Category", in_list_view=1),
		f("base_uom", "Base UOM", "Link", options="XIII UOM", reqd=1),
		f("barcodes", "Barcodes", "Table", options="XIII Barcode"),
		f("standard_rate", "Standard Rate", "Currency", default=0, in_list_view=1),
		f("taxable", "Taxable", "Check", default=1),
		f("track_inventory", "Track Inventory", "Check", default=1),
		f("hsn_code", "HSN Code"),
		f("enabled", "Enabled", "Check", default=1, in_list_view=1),
	]},
	"XIII Price List": {"title_field": "price_list_name", "fields": [
		COMPANY, f("price_list_name", "Price List Name", reqd=1, in_list_view=1),
		f("currency", "Currency", "Link", options="Currency", reqd=1),
		f("enabled", "Enabled", "Check", default=1, in_list_view=1),
	]},
	"XIII Price List Item": {"istable": True, "fields": [
		f("product", "Product", "Link", options="XIII Product", reqd=1, in_list_view=1),
		f("rate", "Rate", "Currency", reqd=1, in_list_view=1),
	]},
	"XIII Warehouse": {"title_field": "warehouse_name", "fields": [
		COMPANY, BRANCH, f("warehouse_name", "Warehouse Name", reqd=1, in_list_view=1),
		f("warehouse_code", "Warehouse Code", reqd=1, in_list_view=1),
		f("is_default", "Is Default", "Check"),
		f("enabled", "Enabled", "Check", default=1, in_list_view=1),
	]},
	"XIII Stock Ledger Entry": {"title_field": "product", "fields": [
		COMPANY, BRANCH, f("warehouse", "Warehouse", "Link", options="XIII Warehouse", reqd=1, in_list_view=1),
		f("product", "Product", "Link", options="XIII Product", reqd=1, in_list_view=1),
		f("quantity", "Quantity", "Float", reqd=1, in_list_view=1),
		f("balance_quantity", "Balance Quantity", "Float", reqd=1, in_list_view=1),
		f("valuation_rate", "Valuation Rate", "Currency", reqd=1),
		f("amount", "Amount", "Currency", reqd=1),
		f("transaction_type", "Transaction Type", "Select",
		  options="Purchase Receipt\nPOS Invoice\nStock Adjustment\nStock Reversal\nPOS Return\nPurchase Return", reqd=1, in_list_view=1),
		f("transaction_doctype", "Transaction DocType"),
		f("transaction_name", "Transaction Name"),
		f("voucher_no", "Voucher No", in_list_view=1),
		f("posting_date", "Posting Date", "Date", reqd=1, default="Today", in_list_view=1),
		f("posting_time", "Posting Time", "Time", default="Now"),
		f("reversal_of", "Reversal Of", "Link", options="XIII Stock Ledger Entry"),
		f("idempotency_key", "Idempotency Key", unique=1),
		f("remarks", "Remarks", "Small Text"),
	]},
	"XIII Stock Reversal": {"title_field": "product", "is_submittable": True, "fields": [
		COMPANY, BRANCH, f("warehouse", "Warehouse", "Link", options="XIII Warehouse", reqd=1),
		f("product", "Product", "Link", options="XIII Product", reqd=1, in_list_view=1),
		f("original_entry", "Original Ledger Entry", "Link", options="XIII Stock Ledger Entry", reqd=1),
		f("quantity", "Quantity", "Float", reqd=1),
		f("reason", "Reason", "Small Text", reqd=1),
		f("approved_by", "Approved By", "Link", options="User"),
		f("status", "Status", "Select", options="Draft\nSubmitted\nCancelled", default="Draft", in_list_view=1),
	]},
	"XIII Purchase Order": {"title_field": "supplier", "is_submittable": True, "autoname": "naming_series:", "fields": [
		f("naming_series", "Series", "Select", options="XIII-PO-.YYYY.-", default="XIII-PO-.YYYY.-", reqd=1),
		COMPANY, BRANCH, f("supplier", "Supplier", "Link", options="XIII Party", reqd=1, in_list_view=1),
		f("warehouse", "Warehouse", "Link", options="XIII Warehouse", reqd=1),
		f("order_date", "Order Date", "Date", default="Today", reqd=1),
		f("items", "Items", "Table", options="XIII Purchase Order Item", reqd=1),
		f("total_qty", "Total Quantity", "Float", default=0, read_only=1),
		f("total_amount", "Total Amount", "Currency", default=0, read_only=1),
		f("status", "Status", "Select", options="Draft\nSubmitted\nPartially Received\nReceived\nCancelled", default="Draft", in_list_view=1),
	]},
	"XIII Purchase Order Item": {"istable": True, "fields": [
		f("product", "Product", "Link", options="XIII Product", reqd=1, in_list_view=1),
		f("qty", "Quantity", "Float", reqd=1, in_list_view=1),
		f("rate", "Rate", "Currency", reqd=1, in_list_view=1),
		f("amount", "Amount", "Currency", read_only=1, in_list_view=1),
		f("received_qty", "Received Quantity", "Float", default=0, read_only=1),
	]},
	"XIII Purchase Receipt": {"title_field": "supplier", "is_submittable": True, "autoname": "naming_series:", "fields": [
		f("naming_series", "Series", "Select", options="XIII-GR-.YYYY.-", default="XIII-GR-.YYYY.-", reqd=1),
		f("idempotency_key", "Idempotency Key", unique=1),
		COMPANY, BRANCH, f("supplier", "Supplier", "Link", options="XIII Party", reqd=1, in_list_view=1),
		f("warehouse", "Warehouse", "Link", options="XIII Warehouse", reqd=1),
		f("purchase_order", "Purchase Order", "Link", options="XIII Purchase Order"),
		f("received_date", "Received Date", "Date", default="Today", reqd=1),
		f("items", "Items", "Table", options="XIII Purchase Receipt Item", reqd=1),
		f("total_qty", "Total Quantity", "Float", default=0, read_only=1),
		f("total_amount", "Currency Total", "Currency", default=0, read_only=1),
		f("status", "Status", "Select", options="Draft\nSubmitted\nCancelled", default="Draft", in_list_view=1),
	]},
	"XIII Purchase Receipt Item": {"istable": True, "fields": [
		f("product", "Product", "Link", options="XIII Product", reqd=1, in_list_view=1),
		f("qty", "Quantity", "Float", reqd=1, in_list_view=1),
		f("rate", "Rate", "Currency", reqd=1, in_list_view=1),
		f("amount", "Amount", "Currency", read_only=1, in_list_view=1),
		f("po_item", "Purchase Order Item", "Data"),
	]},
	"XIII POS Shift": {"title_field": "cashier", "is_submittable": True, "autoname": "naming_series:", "fields": [
		f("naming_series", "Series", "Select", options="XIII-SHIFT-.YYYY.-", default="XIII-SHIFT-.YYYY.-", reqd=1),
		COMPANY, BRANCH, f("cashier", "Cashier", "Link", options="User", reqd=1, in_list_view=1),
		f("start_time", "Start Time", "Datetime", default="Now", reqd=1),
		f("end_time", "End Time", "Datetime"),
		f("opening_amount", "Opening Amount", "Currency", default=0),
		f("closing_amount", "Closing Amount", "Currency", default=0),
		f("expected_amount", "Expected Amount", "Currency", default=0, read_only=1),
		f("status", "Status", "Select", options="Open\nClosed\nCancelled", default="Open", in_list_view=1),
	]},
	"XIII POS Invoice": {"title_field": "customer", "is_submittable": True, "autoname": "naming_series:", "fields": [
		f("naming_series", "Series", "Select", options="XIII-POS-.YYYY.-", default="XIII-POS-.YYYY.-", reqd=1),
		f("idempotency_key", "Idempotency Key", unique=1),
		COMPANY, BRANCH, f("warehouse", "Warehouse", "Link", options="XIII Warehouse", reqd=1),
		f("shift", "POS Shift", "Link", options="XIII POS Shift"),
		f("customer", "Customer", "Link", options="XIII Party"),
		f("order_type", "Order Type", "Select", options="Counter\nDine-in\nTakeaway\nDelivery", default="Counter", in_list_view=1),
		f("order_note", "Order Note", "Data"),
		f("posting_date", "Posting Date", "Date", default="Today", reqd=1),
		f("items", "Items", "Table", options="XIII POS Invoice Item", reqd=1),
		f("total_qty", "Total Quantity", "Float", default=0, read_only=1),
		f("subtotal", "Subtotal", "Currency", default=0, read_only=1),
		f("discount_amount", "Discount Amount", "Currency", default=0),
		f("tax_amount", "Tax Amount", "Currency", default=0, read_only=1),
		f("grand_total", "Grand Total", "Currency", default=0, read_only=1),
		f("paid_amount", "Paid Amount", "Currency", default=0),
		f("change_amount", "Change Amount", "Currency", default=0, read_only=1),
		f("payment_mode", "Payment Mode", "Select", options="Cash\nCard\nUPI\nBank Transfer", default="Cash"),
		f("status", "Status", "Select", options="Draft\nPaid\nCancelled", default="Draft", in_list_view=1),
	]},
	"XIII POS Invoice Item": {"istable": True, "fields": [
		f("product", "Product", "Link", options="XIII Product", reqd=1, in_list_view=1),
		f("qty", "Quantity", "Float", reqd=1, in_list_view=1),
		f("rate", "Rate", "Currency", reqd=1, in_list_view=1),
		f("amount", "Amount", "Currency", read_only=1, in_list_view=1),
	]},
	"XIII Payment": {"title_field": "invoice", "fields": [
		COMPANY, BRANCH, f("invoice", "POS Invoice", "Link", options="XIII POS Invoice"),
		f("customer", "Customer", "Link", options="XIII Party"),
		f("mode", "Mode", "Select", options="Cash\nCard\nUPI\nBank Transfer\nRefund", reqd=1, in_list_view=1),
		f("amount", "Amount", "Currency", reqd=1, in_list_view=1),
		f("reference_no", "Reference No"),
		f("paid_at", "Paid At", "Datetime", default="Now", reqd=1),
		f("status", "Status", "Select", options="Completed\nReversed", default="Completed", in_list_view=1),
	]},
	"XIII POS Return": {"title_field": "invoice", "is_submittable": True, "autoname": "naming_series:", "fields": [
		f("naming_series", "Series", "Select", options="XIII-RET-.YYYY.-", default="XIII-RET-.YYYY.-", reqd=1),
		f("idempotency_key", "Idempotency Key", unique=1),
		COMPANY, BRANCH, f("invoice", "POS Invoice", "Link", options="XIII POS Invoice", reqd=1, in_list_view=1),
		f("warehouse", "Warehouse", "Link", options="XIII Warehouse", reqd=1),
		f("reason", "Reason", "Small Text", reqd=1),
		f("items", "Items", "Table", options="XIII POS Return Item", reqd=1),
		f("refund_amount", "Refund Amount", "Currency", default=0, read_only=1),
		f("refund_mode", "Refund Mode", "Select", options="Cash\nCard\nUPI\nBank Transfer", default="Cash"),
		f("status", "Status", "Select", options="Draft\nSubmitted\nCancelled", default="Draft", in_list_view=1),
	]},
	"XIII POS Return Item": {"istable": True, "fields": [
		f("product", "Product", "Link", options="XIII Product", reqd=1, in_list_view=1),
		f("qty", "Quantity", "Float", reqd=1, in_list_view=1),
		f("rate", "Rate", "Currency", reqd=1, in_list_view=1),
		f("amount", "Amount", "Currency", read_only=1, in_list_view=1),
	]},
}


def write(name: str, spec: dict[str, Any]) -> None:
	folder = BASE / slug(name)
	folder.mkdir(parents=True, exist_ok=True)
	fields = spec["fields"]
	doc = {
		"actions": [], "allow_rename": 0,
		"autoname": spec.get("autoname", "hash"),
		"creation": NOW, "doctype": "DocType", "editable_grid": 1, "engine": "InnoDB",
		"field_order": [field["fieldname"] for field in fields], "fields": fields,
		"indexes": [], "links": [], "modified": NOW, "module": "XIII Retail", "name": name,
		"owner": "Administrator", "permissions": [], "sort_field": "modified", "sort_order": "DESC",
		"states": [], "title_field": spec.get("title_field", fields[0]["fieldname"]),
		"track_changes": 1,
	}
	if spec.get("istable"):
		doc["istable"] = 1
	if spec.get("is_submittable"):
		doc["is_submittable"] = 1
	(folder / f"{slug(name)}.json").write_text(json.dumps(doc, indent=1) + "\n", encoding="utf-8")
	controller = folder / f"{slug(name)}.py"
	if not controller.exists():
		controller.write_text(
			f'from __future__ import annotations\n\nimport frappe\nfrom frappe.model.document import Document\n\n\nclass {cls(name)}(Document):\n\tpass\n',
			encoding="utf-8",
		)
	init = folder / "__init__.py"
	if not init.exists():
		init.write_text("", encoding="utf-8")


def main() -> None:
	for name, spec in DOCTYPES.items():
		write(name, spec)
	print(f"Generated {len(DOCTYPES)} Retail DocTypes in {BASE}")


if __name__ == "__main__":
	main()
