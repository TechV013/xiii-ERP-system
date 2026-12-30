"""WSGI entrypoint that pins every HTTP request to a single Frappe site.

Frappe v16 resolves the site from `X-Frappe-Site-Name` or the Host header.
Render's router and health checks send the service hostname, and Vercel
rewrites may forward the frontend hostname, so force the configured site here.
"""

import os

from frappe.app import application as frappe_application

SITE_NAME = os.environ.get("SITE_NAME", "xiii.local")


def application(environ, start_response):
    environ["HTTP_X_FRAPPE_SITE_NAME"] = SITE_NAME
    return frappe_application(environ, start_response)
