"""S3-compatible object-storage abstraction for XIII uploads.

Credentials are read from the active Frappe site config or process environment.
Object keys are always generated server-side and include the site and company,
so one tenant cannot address another tenant's objects.
"""

from __future__ import annotations

import os
import re
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import PurePosixPath
from typing import Any

import frappe
from frappe import _
from frappe.exceptions import ValidationError

from xiii_core.audit import log_event
from xiii_core.permissions import assert_company_access, assert_write_access

MAX_UPLOAD_BYTES = 25 * 1024 * 1024
DEFAULT_PRESIGN_EXPIRY = 900
MIN_PRESIGN_EXPIRY = 60
MAX_PRESIGN_EXPIRY = 3600

ALLOWED_CONTENT_TYPES = frozenset(
	{
		"application/json",
		"application/pdf",
		"application/zip",
		"image/gif",
		"image/heic",
		"image/jpeg",
		"image/png",
		"image/webp",
		"text/csv",
		"text/plain",
	}
)

_EXTENSION = re.compile(r"\.[a-z0-9]{1,10}\Z")
_UNSAFE = re.compile(r"[^A-Za-z0-9._-]+")


@dataclass(frozen=True)
class StorageSettings:
	endpoint_url: str
	bucket: str
	access_key_id: str
	secret_access_key: str
	region: str = "auto"
	presign_expiry: int = DEFAULT_PRESIGN_EXPIRY

	@classmethod
	def from_site(cls) -> StorageSettings:
		values = {
			"endpoint_url": _setting(("S3_ENDPOINT_URL",), ("s3_endpoint_url",)),
			"bucket": _setting(("S3_BUCKET",), ("s3_bucket",)),
			"access_key_id": _setting(("S3_ACCESS_KEY_ID",), ("s3_access_key_id",)),
			"secret_access_key": _setting(("S3_SECRET_ACCESS_KEY",), ("s3_secret_access_key",)),
		}
		missing = [key for key, value in values.items() if not value]
		if missing:
			raise ValidationError(
				_("Object storage is not configured: {0}").format(", ".join(sorted(missing)))
			)

		region = _setting(("S3_REGION",), ("s3_region",)) or "auto"
		raw_expiry = _setting(("S3_PRESIGN_EXPIRY",), ("s3_presign_expiry",))
		try:
			expiry = int(raw_expiry) if raw_expiry else DEFAULT_PRESIGN_EXPIRY
		except (TypeError, ValueError) as exc:
			raise ValidationError(_("S3_PRESIGN_EXPIRY must be an integer")) from exc
		if not MIN_PRESIGN_EXPIRY <= expiry <= MAX_PRESIGN_EXPIRY:
			raise ValidationError(
				_("S3_PRESIGN_EXPIRY must be between {0} and {1} seconds").format(
					MIN_PRESIGN_EXPIRY, MAX_PRESIGN_EXPIRY
				)
			)

		return cls(
			endpoint_url=str(values["endpoint_url"]),
			bucket=str(values["bucket"]),
			access_key_id=str(values["access_key_id"]),
			secret_access_key=str(values["secret_access_key"]),
			region=str(region),
			presign_expiry=expiry,
		)


def _setting(env_names: tuple[str, ...], conf_names: tuple[str, ...]) -> str | None:
	conf = getattr(frappe.local, "conf", {}) or {}
	for name in env_names:
		value = os.getenv(name)
		if value:
			return value
	for name in conf_names:
		value = conf.get(name)
		if value:
			return str(value)
	return None


def _slug(value: str) -> str:
	return _UNSAFE.sub("-", value.lower()).strip("-") or "unknown"


def _prefix(company: str) -> str:
	site = _slug(str(getattr(frappe.local, "site", None) or "site"))
	return f"sites/{site}/companies/{_slug(company)}"


def _safe_filename(filename: str) -> str:
	name = PurePosixPath(str(filename or "").replace("\\", "/")).name
	name = _UNSAFE.sub("_", name).lstrip(".") or "upload"
	return name[-120:]


def make_client(settings: StorageSettings) -> Any:
	"""Create a boto3 S3 client with path-style addressing for S3-compatible services."""
	import boto3
	from botocore.config import Config

	return boto3.client(
		"s3",
		endpoint_url=settings.endpoint_url,
		aws_access_key_id=settings.access_key_id,
		aws_secret_access_key=settings.secret_access_key,
		region_name=settings.region,
		config=Config(
			signature_version="s3v4",
			s3={"addressing_style": "path"},
			retries={"max_attempts": 2, "mode": "standard"},
		),
	)


def _object_key(company: str, filename: str) -> str:
	now = datetime.now(timezone.utc)
	name = _safe_filename(filename)
	extension = PurePosixPath(name).suffix.lower()
	if not _EXTENSION.fullmatch(extension):
		extension = ""
	stem = name[: -len(extension)] if extension else name
	return (
		f"{_prefix(company)}/{now:%Y/%m}/{uuid.uuid4().hex}-"
		f"{_slug(stem)}{extension}"
	)


def create_upload_url(
	company: str,
	filename: str,
	content_type: str,
	size_bytes: int | str,
	client: Any | None = None,
) -> dict[str, Any]:
	"""Return a presigned PUT URL for a new object owned by the given company."""
	assert_company_access(company)
	assert_write_access()

	media_type = str(content_type or "").split(";", 1)[0].strip().lower()
	if media_type not in ALLOWED_CONTENT_TYPES:
		raise ValidationError(_("Unsupported content type"))
	try:
		size = int(size_bytes)
	except (TypeError, ValueError) as exc:
		raise ValidationError(_("Invalid upload size")) from exc
	if size <= 0 or size > MAX_UPLOAD_BYTES:
		raise ValidationError(
			_("Upload size must be between 1 and {0} bytes").format(MAX_UPLOAD_BYTES)
		)

	settings = StorageSettings.from_site()
	object_key = _object_key(company, filename)
	resolved = client or make_client(settings)
	url = resolved.generate_presigned_url(
		"put_object",
		Params={
			"Bucket": settings.bucket,
			"Key": object_key,
			"ContentType": media_type,
		},
		ExpiresIn=settings.presign_expiry,
		HttpMethod="PUT",
	)
	log_event(
		"XIII Storage Upload URL",
		company=company,
		endpoint="xiii_core.api.get_upload_url",
		metadata={"object_key": object_key, "content_type": media_type, "size_bytes": size},
	)
	return {
		"upload_url": str(url),
		"method": "PUT",
		"headers": {"Content-Type": media_type},
		"object_key": object_key,
		"expires_in": settings.presign_expiry,
		"max_size_bytes": size,
	}


def create_download_url(company: str, object_key: str, client: Any | None = None) -> dict[str, Any]:
	"""Return a presigned GET URL for an object inside the company's prefix."""
	assert_company_access(company)
	key = str(object_key or "")
	if not key.startswith(f"{_prefix(company)}/"):
		raise ValidationError(_("Object does not belong to this company"))

	settings = StorageSettings.from_site()
	resolved = client or make_client(settings)
	url = resolved.generate_presigned_url(
		"get_object",
		Params={"Bucket": settings.bucket, "Key": key},
		ExpiresIn=settings.presign_expiry,
		HttpMethod="GET",
	)
	log_event(
		"XIII Storage Download URL",
		company=company,
		endpoint="xiii_core.api.get_download_url",
		metadata={"object_key": key},
	)
	return {"download_url": str(url), "expires_in": settings.presign_expiry}
