from __future__ import annotations

import os
from unittest.mock import MagicMock, patch

import frappe
from frappe.exceptions import PermissionError, ValidationError
from frappe.tests.utils import FrappeTestCase
from frappe.utils import random_string

from xiii_core import api
from xiii_core.storage import StorageSettings

CONFIG = {
	"S3_ENDPOINT_URL": "https://s3.example.test",
	"S3_BUCKET": "xiii-test",
	"S3_ACCESS_KEY_ID": "test-access-key",
	"S3_SECRET_ACCESS_KEY": "test-secret-key",
	"S3_REGION": "auto",
	"S3_PRESIGN_EXPIRY": "900",
}


class XIIIStorageTests(FrappeTestCase):
	@classmethod
	def setUpClass(cls):
		super().setUpClass()
		cls.company = cls._company()
		cls.other_company = cls._company()

	@staticmethod
	def _company() -> str:
		doc = frappe.new_doc("XIII Company")
		doc.company_name = "Storage " + random_string(6)
		doc.short_name = "S" + random_string(5).upper()
		doc.default_currency = "INR"
		doc.insert(ignore_permissions=True)
		return doc.name

	def setUp(self):
		super().setUp()
		frappe.set_user("Administrator")
		self.addCleanup(frappe.set_user, "Administrator")
		self.env = patch.dict(os.environ, CONFIG)
		self.env.start()
		self.addCleanup(self.env.stop)

	def test_settings_are_read_from_environment(self):
		settings = StorageSettings.from_site()
		self.assertEqual(settings.endpoint_url, CONFIG["S3_ENDPOINT_URL"])
		self.assertEqual(settings.bucket, CONFIG["S3_BUCKET"])
		self.assertEqual(settings.presign_expiry, 900)

	def test_missing_settings_are_rejected(self):
		with patch.dict(os.environ, {key: "" for key in CONFIG}):
			with self.assertRaises(ValidationError):
				StorageSettings.from_site()

	def test_upload_url_is_signed_and_scoped_to_company(self):
		client = MagicMock()
		client.generate_presigned_url.return_value = "https://s3.example.test/upload"
		with patch("xiii_core.storage.make_client", return_value=client):
			result = api.get_upload_url(
				self.company, "../../receipt.png", "image/png", 2048
			)

		data = result["data"]
		self.assertEqual(result["ok"], True)
		self.assertEqual(data["method"], "PUT")
		self.assertEqual(data["headers"], {"Content-Type": "image/png"})
		self.assertTrue(data["upload_url"].startswith("https://s3.example.test/"))
		self.assertTrue(data["object_key"].startswith(f"sites/{frappe.local.site}/companies/{self.company}/"))
		self.assertTrue(data["object_key"].endswith(".png"))

		args, kwargs = client.generate_presigned_url.call_args
		self.assertEqual(args[0], "put_object")
		self.assertEqual(kwargs["Params"]["Bucket"], CONFIG["S3_BUCKET"])
		self.assertEqual(kwargs["Params"]["Key"], data["object_key"])
		self.assertEqual(kwargs["ExpiresIn"], 900)

	def test_upload_rejects_unsupported_content_type(self):
		client = MagicMock()
		with patch("xiii_core.storage.make_client", return_value=client):
			with self.assertRaises(ValidationError):
				api.get_upload_url(self.company, "script.html", "text/html", 10)
		client.generate_presigned_url.assert_not_called()

	def test_download_url_rejects_another_company_key(self):
		client = MagicMock()
		with patch("xiii_core.storage.make_client", return_value=client):
			with self.assertRaises(ValidationError):
				api.get_download_url(self.company, f"sites/{frappe.local.site}/companies/{self.other_company}/a.png")
		client.generate_presigned_url.assert_not_called()

	def test_upload_requires_authenticated_company_access(self):
		frappe.set_user("Guest")
		with self.assertRaises(PermissionError):
			api.get_upload_url(self.company, "receipt.png", "image/png", 10)
