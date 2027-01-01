from __future__ import annotations

import json

import frappe
from frappe import ValidationError
from frappe.exceptions import PermissionError
from frappe.tests.utils import FrappeTestCase
from frappe.utils import random_string

from xiii_core.entitlements import get_features, has_entitlement
from xiii_core.permissions import (
	assert_branch_access,
	assert_company_access,
	get_permitted_branches,
	get_permitted_companies,
)


class XIIICoreTests(FrappeTestCase):
	@classmethod
	def setUpClass(cls):
		super().setUpClass()
		cls.company = cls._company()
		cls.branch = cls._branch(cls.company, "Main", "MAIN")
		cls.other_company = cls._company()
		cls.other_branch = cls._branch(cls.other_company, "Other", "OTHER")

	@staticmethod
	def _company():
		doc = frappe.new_doc("XIII Company")
		doc.company_name = "Test " + random_string(6)
		doc.short_name = "T" + random_string(5).upper()
		doc.default_currency = "INR"
		doc.insert(ignore_permissions=True)
		return doc.name

	@staticmethod
	def _branch(company, name, code):
		doc = frappe.new_doc("XIII Branch")
		doc.company = company
		doc.branch_name = name
		doc.branch_code = code + random_string(4).upper()
		doc.is_default = 1
		doc.insert(ignore_permissions=True)
		return doc.name

	def test_company_creates_business_settings(self):
		settings = frappe.db.get_value("XIII Business Settings", {"company": self.company}, "name")
		self.assertTrue(settings)
		features = json.loads(frappe.db.get_value("XIII Business Settings", settings, "feature_flags"))
		self.assertTrue(features["core"])
		self.assertTrue(features["retail"])

	def test_branch_code_unique_per_company(self):
		duplicate = frappe.new_doc("XIII Branch")
		duplicate.company = self.company
		duplicate.branch_name = "Duplicate"
		duplicate.branch_code = frappe.db.get_value("XIII Branch", self.branch, "branch_code")
		with self.assertRaises(ValidationError):
			duplicate.insert(ignore_permissions=True)

	def test_audit_event_is_append_only(self):
		event = frappe.new_doc("XIII Audit Event")
		event.action = "Test"
		event.user = "Administrator"
		event.company = self.company
		event.insert(ignore_permissions=True)
		event.message = "changed"
		with self.assertRaises(ValidationError):
			event.save(ignore_permissions=True)
		with self.assertRaises(ValidationError):
			event.delete(ignore_permissions=True)

	def test_features_and_entitlements(self):
		features = get_features(self.company)
		self.assertTrue(features["core"])
		self.assertTrue(has_entitlement("core", self.company))

	def test_company_scope(self):
		email = "scope-" + random_string(6).lower() + "@example.test"
		user = frappe.new_doc("User")
		user.email = email
		user.first_name = "Scope"
		user.enabled = 1
		user.send_welcome_email = 0
		user.append("roles", {"role": "XIII Store Manager"})
		user.insert(ignore_permissions=True)

		profile = frappe.new_doc("XIII Staff Profile")
		profile.user = email
		profile.employee_name = "Scope User"
		profile.company = self.company
		profile.branch = self.branch
		profile.employment_status = "Active"
		profile.insert(ignore_permissions=True)

		try:
			frappe.set_user(email)
			with self.assertRaises(PermissionError):
				assert_company_access(self.other_company)
			self.assertEqual(get_permitted_companies(), [self.company])
			self.assertIn(self.branch, get_permitted_branches(self.company))
			with self.assertRaises(PermissionError):
				assert_branch_access(self.company, self.other_branch)
		finally:
			frappe.set_user("Administrator")

	def test_demo_company_assigned_to_cashier(self):
		from xiii_core.demo_users import ensure_demo_company, ensure_demo_users

		ensure_demo_users()
		seeded = ensure_demo_company()
		cashier = "cashier@xiii.local"
		self.assertTrue(has_entitlement("retail", seeded["company"]))
		self.assertEqual(
			frappe.db.get_value("XIII Staff Profile", {"user": cashier}, "company"),
			seeded["company"],
		)
		frappe.set_user(cashier)
		try:
			self.assertEqual(get_permitted_companies(), [seeded["company"]])
			self.assertIn(seeded["branch"], get_permitted_branches(seeded["company"]))
		finally:
			frappe.set_user("Administrator")
