#!/usr/bin/env bash
# Entrypoint for the single-container Frappe + MariaDB + Redis Render image.
# The image ships a baked site database dump (/opt/xiii-site.sql) so cold
# starts only restore the dump instead of running slow bench new-site/migrate.
set -euo pipefail

export HOME=/home/frappe

BENCH_DIR=/home/frappe/frappe-bench
SITE="${SITE_NAME:-xiii.local}"
DB_ROOT_PASSWORD="${MARIADB_ROOT_PASSWORD:-admin}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-admin}"
DATA_DIR=/var/lib/mysql
PORT="${PORT:-8000}"
SOCKET=/var/run/mysqld/mysqld.sock
LOW_MEMORY="${LOW_MEMORY:-0}"
SKIP_MIGRATE="${SKIP_MIGRATE:-0}"

if [ "$LOW_MEMORY" = "1" ] && [ -z "${START_WORKER:-}" ]; then
  START_WORKER=0
fi
START_WORKER="${START_WORKER:-1}"

echo "==> Preparing data directory"
mkdir -p "$DATA_DIR" /var/run/mysqld /var/lib/redis /var/log/frappe
chown -R frappe:frappe "$DATA_DIR" /var/run/mysqld /var/lib/redis /var/log/frappe

echo "==> Starting Redis"
REDIS_OPTS=(--daemonize yes --dir /var/lib/redis --appendonly yes --bind 127.0.0.1 --port 6379)
if [ "$LOW_MEMORY" = "1" ]; then
  REDIS_OPTS+=(--maxmemory 32mb --maxmemory-policy allkeys-lru)
fi
gosu frappe redis-server "${REDIS_OPTS[@]}"

FRESH_DATA=0
if [ ! -d "$DATA_DIR/mysql" ]; then
  FRESH_DATA=1
  echo "==> Initializing MariaDB data directory"
  mariadb-install-db --user=frappe --datadir="$DATA_DIR" \
    --auth-root-authentication-method=normal >/dev/null
fi

echo "==> Starting MariaDB"
MARIADB_OPTS=(--user=frappe --datadir="$DATA_DIR"
  --socket="$SOCKET" --port=3306 --bind-address=127.0.0.1
  --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci
  --skip-character-set-client-handshake --innodb-snapshot-isolation=OFF)
if [ "$LOW_MEMORY" = "1" ]; then
  MARIADB_OPTS+=(--innodb-buffer-pool-size=32M --max-connections=25
    --key-buffer-size=4M --table-open-cache=32 --performance-schema=OFF
    --tmp-table-size=16M --max-heap-table-size=16M)
fi
gosu frappe mariadbd "${MARIADB_OPTS[@]}" >/var/log/frappe/mariadb.log 2>&1 &

for _ in $(seq 1 90); do
  if mariadb-admin --socket="$SOCKET" -u root ping --silent 2>/dev/null; then
    break
  fi
  sleep 1
done
mariadb-admin --socket="$SOCKET" -u root ping

if [ "$FRESH_DATA" = "1" ]; then
  echo "==> Configuring MariaDB root access"
  mariadb --socket="$SOCKET" -u root <<SQL
ALTER USER 'root'@'localhost' IDENTIFIED BY '${DB_ROOT_PASSWORD}';
CREATE USER IF NOT EXISTS 'root'@'%' IDENTIFIED BY '${DB_ROOT_PASSWORD}';
GRANT ALL ON *.* TO 'root'@'%' WITH GRANT OPTION;
FLUSH PRIVILEGES;
SQL
fi

cd "$BENCH_DIR"

# Frappe resolves "assets/assets.json" relative to the bench root, while built
# bundles live in sites/assets. Link them and guarantee a manifest exists so
# web templates never crash with AttributeError in bundled_asset().
if [ ! -f "assets/assets.json" ]; then
  if [ -f "sites/assets/assets.json" ]; then
    if [ -e "assets" ]; then
      cp -a sites/assets/. assets/
    else
      ln -s sites/assets assets
    fi
  else
    mkdir -p sites/assets assets
    echo '{}' > sites/assets/assets.json
    cp sites/assets/assets.json assets/assets.json
    chown -R frappe:frappe sites/assets assets
  fi
fi

echo "==> Configuring bench"
gosu frappe bench set-config -g db_host 127.0.0.1
gosu frappe bench set-config -gp db_port 3306
gosu frappe bench set-config -g redis_cache redis://127.0.0.1:6379
gosu frappe bench set-config -g redis_queue redis://127.0.0.1:6379
gosu frappe bench set-config -g redis_socketio redis://127.0.0.1:6379
gosu frappe bench set-config -gp socketio_port 9000
gosu frappe bench set-config -gp developer_mode 1
gosu frappe bench set-config -gp root_password "\"${DB_ROOT_PASSWORD}\""

if [ ! -f "$DATA_DIR/.xiii-data-ready" ]; then
  read -r SITE_DB_NAME SITE_DB_USER SITE_DB_PASS < <(python3 - "sites/${SITE}/site_config.json" <<'PY'
import json, sys
conf = json.load(open(sys.argv[1], encoding="utf-8"))
print(conf["db_name"], conf.get("db_user") or conf["db_name"], conf["db_password"])
PY
)
  echo "==> Restoring baked site database ${SITE_DB_NAME}"
  mariadb --socket="$SOCKET" -u root -p"${DB_ROOT_PASSWORD}" <<SQL
CREATE DATABASE IF NOT EXISTS \`${SITE_DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '${SITE_DB_USER}'@'localhost' IDENTIFIED BY '${SITE_DB_PASS}';
CREATE USER IF NOT EXISTS '${SITE_DB_USER}'@'%' IDENTIFIED BY '${SITE_DB_PASS}';
ALTER USER '${SITE_DB_USER}'@'localhost' IDENTIFIED BY '${SITE_DB_PASS}';
ALTER USER '${SITE_DB_USER}'@'%' IDENTIFIED BY '${SITE_DB_PASS}';
GRANT ALL ON \`${SITE_DB_NAME}\`.* TO '${SITE_DB_USER}'@'localhost', '${SITE_DB_USER}'@'%';
FLUSH PRIVILEGES;
SQL
  mariadb --socket="$SOCKET" -u root -p"${DB_ROOT_PASSWORD}" "$SITE_DB_NAME" </opt/xiii-site.sql
  touch "$DATA_DIR/.xiii-data-ready"
fi

echo "==> Setting admin password"
gosu frappe bench --site "${SITE}" set-admin-password "${ADMIN_PASSWORD}"

if [ "$SKIP_MIGRATE" != "1" ]; then
  echo "==> Running migrations"
  gosu frappe bench --site "${SITE}" migrate
fi

# Ensure the demo company, retail entitlement and cashier staff assignment exist.
gosu frappe bench --site "${SITE}" execute xiii_core.demo_users.ensure_demo_users

if [ "$START_WORKER" = "1" ]; then
  echo "==> Starting worker and scheduler"
  gosu frappe bench --site "${SITE}" worker --queue short,default,long >/var/log/frappe/worker.log 2>&1 &
  gosu frappe bench --site "${SITE}" schedule >/var/log/frappe/schedule.log 2>&1 &
else
  echo "==> Skipping worker and scheduler (low-memory mode)"
fi

echo "==> Starting gunicorn on 0.0.0.0:${PORT}"
exec gosu frappe "$BENCH_DIR/env/bin/gunicorn" --bind "0.0.0.0:${PORT}" \
  --workers "${GUNICORN_WORKERS:-2}" --threads "${GUNICORN_THREADS:-4}" \
  --timeout "${GUNICORN_TIMEOUT:-120}" xiii_wsgi:application
