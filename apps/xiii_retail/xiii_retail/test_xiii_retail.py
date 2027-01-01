from __future__ import annotations

import frappe
from frappe import ValidationError
from frappe.tests.utils import FrappeTestCase
from frappe.utils import random_string

from xiii_retail import api as retail_api
from xiii_retail.pricing import search_products
from xiii_retail.stock import create_ledger_entry, get_balance


class XIIIRetailTests(FrappeTestCase):
	def setUp(self):
		super().setUp()
		# Each test gets its own stock scope so ledger balances are never
		# affected by the order in which tests execute.
		suffix = random_string(8).upper()
		self.company = self._new("XIII Company", {
			"company_name": "Retail " + suffix,
			"short_name": "R" + suffix,
			"default_currency": "INR",
		})
		self.branch = self._new("XIII Branch", {
			"company": self.company, "branch_name": "Main", "branch_code": "RM" + suffix, "is_default": 1,
		})
		self.uom = self._new("XIII UOM", {"uom_name": "Unit " + suffix, "short_name": "U" + suffix})
		self.warehouse = self._new("XIII Warehouse", {
			"company": self.company, "branch": self.branch,
			"warehouse_name": "Main Store", "warehouse_code": "WS" + suffix, "is_default": 1,
		})
		self.settings = self._new("XIII Retail Settings", {
			"company": self.company, "default_warehouse": self.warehouse,
			"allow_negative_stock": 0, "manager_override_negative_stock": 0, "stock_precision": 6,
		})
		self.product = self._new("XIII Product", {
			"company": self.company, "product_name": "Test Product", "sku": "SKU" + suffix,
			"base_uom": self.uom, "standard_rate": 100, "enabled": 1,
		})

	@staticmethod
	def _new(doctype: str, values: dict):
		doc = frappe.new_doc(doctype)
		for key, value in values.items():
			setattr(doc, key, value)
		doc.insert(ignore_permissions=True)
		return doc.name

	def _receipt(self, qty: float, rate: float = 100.0, key: str | None = None):
		doc = frappe.new_doc("XIII Purchase Receipt")
		doc.company = self.company
		doc.branch = self.branch
		doc.supplier = self._supplier()
		doc.warehouse = self.warehouse
		doc.idempotency_key = key or frappe.generate_hash(length=16)
		doc.append("items", {"product": self.product, "qty": qty, "rate": rate})
		doc.insert(ignore_permissions=True)
		doc.submit()
		return doc.name

	def _supplier(self):
		existing = frappe.db.exists("XIII Party", {"company": self.company, "party_type": "Supplier"})
		if existing:
			return existing
		return self._new("XIII Party", {
			"company": self.company, "party_type": "Supplier", "party_name": "Supplier " + random_string(4),
		})

	def _invoice(self, qty: float, key: str | None = None):
		doc = frappe.new_doc("XIII POS Invoice")
		doc.company = self.company
		doc.branch = self.branch
		doc.warehouse = self.warehouse
		doc.idempotency_key = key or frappe.generate_hash(length=16)
		doc.append("items", {"product": self.product, "qty": qty, "rate": 100})
		doc.paid_amount = qty * 100
		doc.payment_mode = "Cash"
		doc.insert(ignore_permissions=True)
		doc.submit()
		return doc.name

	def test_purchase_receipt_updates_ledger_balance(self):
		self._receipt(10, 120)
		self.assertEqual(get_balance(self.product, self.warehouse), 10)
		entry = frappe.db.get_value(
			"XIII Stock Ledger Entry", {"product": self.product, "warehouse": self.warehouse}, "name"
		)
		self.assertEqual(frappe.db.get_value("XIII Stock Ledger Entry", entry, "valuation_rate"), 120)

	def test_idempotent_ledger_entry(self):
		key = "test-" + random_string(8)
		first = create_ledger_entry(
			company=self.company, branch=self.branch, warehouse=self.warehouse,
			product=self.product, quantity=5, rate=100,
			transaction_type="Stock Adjustment", idempotency_key=key,
		)
		second = create_ledger_entry(
			company=self.company, branch=self.branch, warehouse=self.warehouse,
			product=self.product, quantity=5, rate=100,
			transaction_type="Stock Adjustment", idempotency_key=key,
		)
		self.assertEqual(first, second)
		self.assertEqual(get_balance(self.product, self.warehouse), 5)

	def test_negative_stock_is_blocked(self):
		with self.assertRaises(ValidationError):
			self._invoice(1)
		self.assertEqual(get_balance(self.product, self.warehouse), 0)

	def test_pos_sale_and_return(self):
		self._receipt(10)
		invoice = self._invoice(4)
		self.assertEqual(get_balance(self.product, self.warehouse), 6)
		return_doc = frappe.new_doc("XIII POS Return")
		return_doc.company = self.company
		return_doc.branch = self.branch
		return_doc.invoice = invoice
		return_doc.warehouse = self.warehouse
		return_doc.reason = "Customer return"
		return_doc.idempotency_key = frappe.generate_hash(length=16)
		return_doc.append("items", {"product": self.product, "qty": 1, "rate": 100})
		return_doc.insert(ignore_permissions=True)
		return_doc.submit()
		self.assertEqual(get_balance(self.product, self.warehouse), 7)

	def test_counter_product_stock_in_and_barcode_search(self):
		suffix = random_string(6).upper()
		created = retail_api.create_product({
			"company": self.company,
			"product_name": f"Cafe Latte {suffix}",
			"sku": f"CAFE{suffix}",
			"standard_rate": 180,
			"category_name": f"Beverages {suffix}",
			"barcode": f"890{suffix}",
			"track_inventory": 1,
		})["data"]
		product = created["product"]
		rows = search_products(self.company, f"CAFE{suffix}")
		self.assertEqual([row["name"] for row in rows], [created["name"]])
		self.assertEqual(rows[0]["barcode"], f"890{suffix}")

		lookup = retail_api.lookup_barcode(self.company, f"890{suffix}")["data"]
		self.assertTrue(lookup["found"])
		self.assertEqual(lookup["product"]["name"], created["name"])
		self.assertEqual(lookup["price"], 180)

		# QR labels encode the product ID with a namespace prefix.
		qr_lookup = retail_api.lookup_barcode(self.company, f"XIII:PRODUCT:{created['name']}")["data"]
		self.assertTrue(qr_lookup["found"])
		self.assertEqual(qr_lookup["product"]["name"], created["name"])

		sku_lookup = retail_api.lookup_barcode(self.company, f"CAFE{suffix}")["data"]
		self.assertTrue(sku_lookup["found"])
		self.assertEqual(sku_lookup["product"]["name"], created["name"])

		stocked = retail_api.create_stock_in({
			"company": self.company,
			"branch": self.branch,
			"warehouse": self.warehouse,
			"supplier_name": f"Beans {suffix}",
			"idempotency_key": "stock-in-" + random_string(8),
			"items": [{"product": created["name"], "qty": 12, "rate": 90}],
		})["data"]
		self.assertTrue(stocked["name"])
		self.assertEqual(get_balance(created["name"], self.warehouse), 12)

	def test_invoice_detail_and_returns_report(self):
		self._receipt(10)
		invoice = self._invoice(4)
		detail = retail_api.get_invoice_detail(self.company, self.branch, invoice)["data"]
		self.assertEqual(detail["items"][0]["returnable_qty"], 4)
		self.assertEqual(detail["items"][0]["already_returned"], 0)

		retail_api.create_pos_return({
			"company": self.company,
			"branch": self.branch,
			"invoice": invoice,
			"warehouse": self.warehouse,
			"reason": "Customer return",
			"refund_mode": "Cash",
			"idempotency_key": "return-" + random_string(8),
			"items": [{"product": self.product, "qty": 1, "rate": 100}],
		})
		detail = retail_api.get_invoice_detail(self.company, self.branch, invoice)["data"]
		self.assertEqual(detail["items"][0]["already_returned"], 1)
		self.assertEqual(detail["items"][0]["returnable_qty"], 3)
		rows = retail_api.get_returns_report(self.company, self.branch)["data"]
		self.assertEqual(len(rows), 1)
		self.assertEqual(rows[0]["refund_amount"], 100)

	def test_shift_open_sale_and_close_reconciles_cash(self):
		self._receipt(10)
		opened = retail_api.open_pos_shift({
			"company": self.company,
			"branch": self.branch,
			"opening_amount": 500,
		})["data"]
		shift = opened["name"]
		self.assertEqual(opened["status"], "Open")

		current = retail_api.get_open_shift(self.company, self.branch)["data"]["shift"]
		self.assertEqual(current["name"], shift)
		self.assertEqual(current["expected_cash"], 500)

		# Re-opening returns the existing shift instead of a second one.
		again = retail_api.open_pos_shift({
			"company": self.company, "branch": self.branch, "opening_amount": 999,
		})["data"]
		self.assertEqual(again["name"], shift)
		self.assertTrue(again["already_open"])

		retail_api.create_pos_invoice({
			"company": self.company,
			"branch": self.branch,
			"warehouse": self.warehouse,
			"shift": shift,
			"idempotency_key": "shift-sale-" + random_string(8),
			"payment_mode": "Cash",
			"paid_amount": 200,
			"items": [{"product": self.product, "qty": 2, "rate": 100}],
		})
		delivery = retail_api.create_pos_invoice({
			"company": self.company,
			"branch": self.branch,
			"warehouse": self.warehouse,
			"shift": shift,
			"order_type": "Delivery",
			"order_note": "Less spicy",
			"idempotency_key": "shift-sale-" + random_string(8),
			"payment_mode": "UPI",
			"paid_amount": 100,
			"items": [{"product": self.product, "qty": 1, "rate": 100}],
		})["data"]
		self.assertEqual(frappe.db.get_value("XIII POS Invoice", delivery["name"], "order_type"), "Delivery")
		self.assertEqual(frappe.db.get_value("XIII POS Invoice", delivery["name"], "order_note"), "Less spicy")
		report = {row["name"]: row for row in retail_api.get_sales_report(self.company, self.branch)["data"]}
		self.assertEqual(report[delivery["name"]]["order_type"], "Delivery")

		summary = retail_api.get_shift_summary(shift)["data"]
		self.assertEqual(summary["invoices"], 2)
		self.assertEqual(summary["sales_total"], 300)
		self.assertEqual(summary["cash_sales"], 200)
		# Expected cash counts only the opening float plus cash sales.
		self.assertEqual(summary["expected_cash"], 700)

		closed = retail_api.close_pos_shift(shift, 695)["data"]
		self.assertEqual(closed["status"], "Closed")
		self.assertEqual(closed["shift"]["expected_cash"], 700)
		self.assertIsNone(retail_api.get_open_shift(self.company, self.branch)["data"]["shift"])

	def test_ledger_is_immutable(self):
		self._receipt(2)
		entry = frappe.db.get_value(
			"XIII Stock Ledger Entry", {"product": self.product, "warehouse": self.warehouse}, "name"
		)
		doc = frappe.get_doc("XIII Stock Ledger Entry", entry)
		doc.remarks = "changed"
		with self.assertRaises(ValidationError):
			doc.save(ignore_permissions=True)
