"""Feature entitlement checks scoped to a company."""

from __future__ import annotations

import json

import frappe
from frappe import _
from frappe.exceptions import PermissionError

DEFAULT_FEATURES = {"core": True, "retail": True}

FEATURE_TO_APP = {"core": "xiii_core", "retail": "xiii_retail"}


def get_settings(company: str):
	if not frappe.db.exists("XIII Business Settings", {"company": company}):
		return None
	return frappe.get_doc("XIII Business Settings", {"company": company})


def get_features(company: str) -> dict[str, bool]:
	settings = get_settings(company)
	if not settings:
		return dict(DEFAULT_FEATURES)
	try:
		features = json.loads(settings.feature_flags or "{}")
	except (TypeError, json.JSONDecodeError):
		features = {}
	return {**DEFAULT_FEATURES, **{key: bool(value) for key, value in features.items()}}


def has_entitlement(feature: str, company: str) -> bool:
	settings = get_settings(company)
	if not settings or not settings.enabled:
		return False
	features = get_features(company)
	if not features.get(feature, False):
		return False
	app = FEATURE_TO_APP.get(feature)
	# app_name lives on the child table; querying the singleton parent with a
	# child filter produces a bad join, so check the child rows directly.
	return not app or bool(
		frappe.db.exists("Installed Application", {"app_name": app, "parent": "Installed Applications"})
	)


def require_entitlement(feature: str, company: str) -> None:
	if not has_entitlement(feature, company):
		raise PermissionError(_("Entitlement '{0}' is not active for this company").format(feature))
