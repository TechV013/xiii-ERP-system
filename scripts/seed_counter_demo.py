"""Seed a small demo store/cafe counter dataset. Run inside the bench:

  cd frappe-bench && env/bin/python /workspace/xiii-platform/scripts/seed_counter_demo.py

Idempotent for the named company/items: re-running reuses existing records
and only stocks in when a product has no stock yet.
"""

from __future__ import annotations

import frappe

SITE = "development.localhost"
COMPANY = "Demo Store & Cafe"


def get_or_create(doctype: str, filters: dict, values: dict) -> str:
	existing = frappe.db.get_value(doctype, filters, "name")
	if existing:
		return existing
	doc = frappe.new_doc(doctype)
	for key, value in {**filters, **values}.items():
		setattr(doc, key, value)
	doc.insert(ignore_permissions=True)
	return doc.name


def main() -> None:
	frappe.init(site=SITE, sites_path="sites")
	frappe.connect()
	frappe.set_user("Administrator")
	try:
		company = get_or_create(
			"XIII Company",
			{"company_name": COMPANY},
			{"short_name": "DEMO", "default_currency": "INR", "enabled": 1},
		)
		branch = get_or_create(
			"XIII Branch",
			{"company": company, "branch_code": "MAIN"},
			{"branch_name": "Main Counter", "is_default": 1, "enabled": 1},
		)
		uom = get_or_create("XIII UOM", {"uom_name": "Nos"}, {"short_name": "Nos", "enabled": 1})
		warehouse = get_or_create(
			"XIII Warehouse",
			{"company": company, "warehouse_code": "COUNTER"},
			{"branch": branch, "warehouse_name": "Counter Store", "is_default": 1, "enabled": 1},
		)
		get_or_create(
			"XIII Retail Settings",
			{"company": company},
			{"default_warehouse": warehouse, "tax_rate": 0, "enabled": 1},
		)
		supplier = get_or_create(
			"XIII Party",
			{"company": company, "party_name": "Walk-in Supplier"},
			{"party_type": "Supplier", "enabled": 1},
		)

		from xiii_retail.stock import get_balance

		items = [
			{"product_name": "Cold Coffee", "sku": "CAFE-CC-250", "barcode": "8901001000011", "standard_rate": 149, "qty": 50, "rate": 70},
			{"product_name": "Masala Sandwich", "sku": "CAFE-MS-100", "barcode": "8901001000028", "standard_rate": 99, "qty": 40, "rate": 45},
			{"product_name": "Amul Milk 500ml", "sku": "GROC-AM-500", "barcode": "8901001000035", "standard_rate": 33, "qty": 100, "rate": 28},
		]
		for item in items:
			product = get_or_create(
				"XIII Product",
				{"company": company, "sku": item["sku"]},
				{
					"product_name": item["product_name"],
					"base_uom": uom,
					"standard_rate": item["standard_rate"],
					"taxable": 1,
					"track_inventory": 1,
					"enabled": 1,
				},
			)
			if not frappe.db.exists("XIII Barcode", {"parent": product, "barcode": item["barcode"]}):
				doc = frappe.get_doc("XIII Product", product)
				doc.append("barcodes", {"barcode": item["barcode"], "uom": uom, "is_primary": 1})
				doc.save(ignore_permissions=True)
			if get_balance(product, warehouse) <= 0:
				receipt = frappe.new_doc("XIII Purchase Receipt")
				receipt.company = company
				receipt.branch = branch
				receipt.supplier = supplier
				receipt.warehouse = warehouse
				receipt.idempotency_key = f"demo-seed-{item['sku']}"
				receipt.append("items", {"product": product, "qty": item["qty"], "rate": item["rate"]})
				receipt.insert(ignore_permissions=True)
				receipt.submit()
			print(f"{item['product_name']} [{item['sku']}] barcode={item['barcode']} price={item['standard_rate']} stock={get_balance(product, warehouse)}")
		frappe.db.commit()
		print(f"Demo ready: company={company} branch={branch} warehouse={warehouse}")
	finally:
		frappe.destroy()


if __name__ == "__main__":
	main()
