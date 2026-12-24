"""Idempotent Frappe bench bootstrap. Run inside the dev container."""

from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path("/workspace/xiii-platform")
DEV = Path("/workspace/development")
BENCH = DEV / "frappe-bench"
SITES = ("development.localhost", "test.localhost")
APPS = ("xiii_core", "xiii_retail")
ADMIN_PASSWORD = os.getenv("XIII_ADMIN_PASSWORD", "admin")
DB_ROOT_PASSWORD = os.getenv("MARIADB_ROOT_PASSWORD", "admin")
PYTHON_VERSION = os.getenv("XIII_PYTHON_VERSION", "3.14")
NODE_VERSION = os.getenv("XIII_NODE_VERSION", "24")

INIT_MARKER = BENCH / ".xiii-init-complete"
MIRRORS = ROOT / ".cache" / "git"

SHELL_PREFIX = (
	"export HOME=/home/frappe; "
	"source /home/frappe/.nvm/nvm.sh || true; "
	f"nvm use {NODE_VERSION} >/dev/null 2>&1 || true; "
	f"export PYENV_VERSION={PYTHON_VERSION}; "
	"export UV_HTTP_TIMEOUT=180; "
	"export GIT_HTTP_LOW_SPEED_LIMIT=1000; "
	"export GIT_HTTP_LOW_SPEED_TIME=120; "
)


def run(command: str, cwd: Path = DEV, check: bool = True) -> subprocess.CompletedProcess[str]:
	full = SHELL_PREFIX + command
	print(f"\n> {command}")
	return subprocess.run(
		["/bin/bash", "-c", full],
		cwd=cwd,
		check=check,
		text=True,
	)


def configure_git_mirrors() -> None:
	"""Redirect GitHub dependencies to locally prepared mirrors.

	Docker's DNS can resolve github.com but the bench container cannot always
	reach it. The host prepares full clones in .cache/git, and the container
	uses them for both the Frappe checkout and pip's git dependencies.
	"""
	if not (MIRRORS / "frappe" / ".git").exists():
		raise SystemExit(
			f"Missing git mirrors at {MIRRORS}. Run scripts/prepare_git_mirrors.ps1 on the host first."
		)
	for name in ("frappe", "pypika", "gunicorn"):
		repo = MIRRORS / name
		if not (repo / ".git").exists():
			raise SystemExit(f"Missing git mirror: {repo}")
		for path in (repo, repo / ".git"):
			subprocess.run(
				["git", "config", "--global", "--add", "safe.directory", str(path)],
				check=True,
			)
	for name in ("pypika", "gunicorn"):
		url = f"file://{MIRRORS / name}"
		subprocess.run(
			[
				"git",
				"config",
				"--global",
				"--replace-all",
				f"url.{url}.insteadOf",
				f"https://github.com/frappe/{name}",
			],
			check=True,
		)
		print(f"Redirected github.com/frappe/{name} to {url}")


def init_bench() -> None:
	if INIT_MARKER.exists():
		print("Bench already initialized; skipping init")
		return
	configure_git_mirrors()
	command = (
		f"bench init --skip-redis-config-generation --verbose "
		f"--frappe-path={MIRRORS / 'frappe'} --frappe-branch=version-16 frappe-bench"
	)
	for attempt in range(1, 5):
		if BENCH.exists():
			print("Removing incomplete bench from the previous attempt")
			subprocess.run(["rm", "-rf", str(BENCH)], check=True)
		print(f"\n=== bench init attempt {attempt}/4 ===")
		result = run(command, check=False)
		if result.returncode == 0:
			INIT_MARKER.write_text("ok\n", encoding="utf-8")
			return
		if attempt < 4:
			delay = attempt * 10
			print(f"bench init failed; retrying in {delay}s")
			time.sleep(delay)
	raise SystemExit("bench init failed after 4 attempts; check GitHub connectivity")


def configure_bench() -> None:
	commands = (
		"bench set-config -g db_host mariadb",
		"bench set-config -gp db_port 3306",
		"bench set-config -g redis_cache redis://redis-cache:6379",
		"bench set-config -g redis_queue redis://redis-queue:6379",
		"bench set-config -g redis_socketio redis://redis-queue:6379",
		"bench set-config -g chromium_path /usr/lib/chromium/chromium-headless-shell",
		"bench set-config -gp developer_mode 1",
		f"bench set-config -gp root_password '\"{DB_ROOT_PASSWORD}\"'",
	)
	for command in commands:
		run(command, BENCH)


def link_apps() -> None:
	for app in APPS:
		source = ROOT / "apps" / app
		if not source.exists():
			continue
		target = BENCH / "apps" / app
		if target.exists() or target.is_symlink():
			continue
		target.symlink_to(source)
	# Symlinks alone do not put the app packages on Python's import path.
	# Install them editable before creating sites, which reads apps.txt.
	for app in APPS:
		if (ROOT / "apps" / app).exists():
			run(f"uv pip install -e apps/{app} --python env/bin/python", BENCH)
	apps = sorted(
		path.name for path in (BENCH / "apps").iterdir() if path.is_dir() or path.is_symlink()
	)
	(BENCH / "sites" / "apps.txt").write_text("\n".join(apps) + "\n", encoding="utf-8")


def prepare_site(site: str) -> None:
	if not (BENCH / "sites" / site / "site_config.json").exists():
		run(
			f"bench new-site --db-type=mariadb --db-root-username=root --db-host=mariadb "
			f"--db-root-password={DB_ROOT_PASSWORD} --mariadb-user-host-login-scope=% "
			f"--admin-password={ADMIN_PASSWORD} {site}",
			BENCH,
		)
	run(f"bench --site {site} set-config developer_mode 1", BENCH)
	run(f"bench --site {site} set-config allow_tests true", BENCH)
	for app in APPS:
		if not (ROOT / "apps" / app).exists():
			continue
		result = run(f"bench --site {site} list-apps", BENCH, check=False)
		if app not in (result.stdout or "").split():
			run(f"bench --site {site} install-app {app}", BENCH)
	run(f"bench --site {site} migrate", BENCH)


def main() -> int:
	if not ROOT.exists():
		print(f"Repository not visible at {ROOT}", file=sys.stderr)
		return 1
	init_bench()
	configure_bench()
	link_apps()
	for site in SITES:
		prepare_site(site)
	print("\nBench bootstrap complete")
	return 0


if __name__ == "__main__":
	raise SystemExit(main())
