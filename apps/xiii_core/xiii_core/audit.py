"""Append-only audit event helpers."""

from __future__ import annotations

import json
from collections.abc import Callable
from functools import wraps
from typing import Any, TypeVar

import frappe

from xiii_core.permissions import current_user

F = TypeVar("F", bound=Callable[..., Any])


def log_event(
	action: str,
	*,
	company: str | None = None,
	branch: str | None = None,
	doctype: str | None = None,
	docname: str | None = None,
	endpoint: str | None = None,
	status: str = "Success",
	severity: str = "Info",
	message: str | None = None,
	metadata: dict[str, Any] | None = None,
) -> str | None:
	if frappe.flags.in_install or frappe.flags.in_migrate:
		return None
	event = frappe.new_doc("XIII Audit Event")
	event.action = action
	event.company = company
	event.branch = branch
	event.reference_doctype = doctype
	event.reference_name = docname
	event.endpoint = endpoint
	event.user = current_user()
	event.status = status
	event.severity = severity
	event.event_at = frappe.utils.now()
	event.message = message
	event.metadata = json.dumps(metadata or {}, default=str, sort_keys=True)
	event.insert(ignore_permissions=True)
	return event.name


def audited(action: str) -> Callable[[F], F]:
	def decorator(func: F) -> F:
		@wraps(func)
		def wrapper(*args: Any, **kwargs: Any) -> Any:
			try:
				result = func(*args, **kwargs)
			except Exception as exc:
				log_event(
					action,
					endpoint=func.__module__ + "." + func.__name__,
					status="Failed",
					severity="Error",
					message=str(exc),
				)
				raise
			payload = result.get("data") if isinstance(result, dict) else None
			metadata = payload if isinstance(payload, dict) else None
			log_event(
				action,
				endpoint=func.__module__ + "." + func.__name__,
				metadata={"result": metadata} if metadata else None,
			)
			return result

		return wrapper  # type: ignore[return-value]

	return decorator
