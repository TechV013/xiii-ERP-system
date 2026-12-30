#!/usr/bin/env bash
# Entrypoint for the single-container Frappe + MariaDB + Redis Render image.
set -euo pipefail

export HOME=/home/frappe

BENCH_DIR=/home/frappe/frappe-bench
SITE="${SITE_NAME:-xiii.local}"
DB_ROOT_PASSWORD="${MARIADB_ROOT_PASSWORD:-admin}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-admin}"
DATA_DIR=/var/lib/mysql
PORT="${PORT:-8000}"
LOW_MEMORY="${LOW_MEMORY:-0}"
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

if [ ! -d "$DATA_DIR/mysql" ]; then
  echo "==> Initializing MariaDB data directory"
  gosu frappe mariadb-install-db --user=frappe --datadir="$DATA_DIR" \
    --auth-root-authentication-method=normal >/dev/null
fi

echo "==> Starting MariaDB"
MARIADB_OPTS=(--user=frappe --datadir="$DATA_DIR"
  --socket=/var/run/mysqld/mysqld.sock --port=3306 --bind-address=127.0.0.1
  --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci
  --skip-character-set-client-handshake --innodb-snapshot-isolation=OFF)
if [ "$LOW_MEMORY" = "1" ]; then
  MARIADB_OPTS+=(--innodb-buffer-pool-size=32M --max-connections=25
    --key-buffer-size=4M --table-open-cache=32 --performance-schema=OFF
    --tmp-table-size=16M --max-heap-table-size=16M)
fi
gosu frappe mariadbd "${MARIADB_OPTS[@]}" >/var/log/frappe/mariadb.log 2>&1 &

for _ in $(seq 1 90); do
  if mariadb-admin --socket=/var/run/mysqld/mysqld.sock -u root ping --silent 2>/dev/null; then
    break
  fi
  sleep 1
done
mariadb-admin --socket=/var/run/mysqld/mysqld.sock -u root ping

if [ ! -f "$DATA_DIR/.mariadb-root-configured" ]; then
  echo "==> Configuring MariaDB root access"
  mariadb --socket=/var/run/mysqld/mysqld.sock -u root <<SQL
ALTER USER 'root'@'localhost' IDENTIFIED BY '${DB_ROOT_PASSWORD}';
CREATE USER IF NOT EXISTS 'root'@'%' IDENTIFIED BY '${DB_ROOT_PASSWORD}';
GRANT ALL ON *.* TO 'root'@'%' WITH GRANT OPTION;
FLUSH PRIVILEGES;
SQL
  touch "$DATA_DIR/.mariadb-root-configured"
fi

cd "$BENCH_DIR"

echo "==> Configuring bench"
gosu frappe bench set-config -g db_host 127.0.0.1
gosu frappe bench set-config -gp db_port 3306
gosu frappe bench set-config -g redis_cache redis://127.0.0.1:6379
gosu frappe bench set-config -g redis_queue redis://127.0.0.1:6379
gosu frappe bench set-config -g redis_socketio redis://127.0.0.1:6379
gosu frappe bench set-config -gp socketio_port 9000
gosu frappe bench set-config -gp developer_mode 0
gosu frappe bench set-config -gp root_password "\"${DB_ROOT_PASSWORD}\""

echo "==> Ensuring site ${SITE}"
if [ ! -f "sites/${SITE}/site_config.json" ]; then
  gosu frappe bench new-site \
    --db-type=mariadb --db-root-username=root --db-host=127.0.0.1 \
    --db-root-password="${DB_ROOT_PASSWORD}" --mariadb-user-host-login-scope=% \
    --admin-password="${ADMIN_PASSWORD}" "${SITE}"
fi

for app in xiii_core xiii_retail; do
  if ! gosu frappe bench --site "${SITE}" list-apps | grep -qx "$app"; then
    gosu frappe bench --site "${SITE}" install-app "$app"
  fi
done
gosu frappe bench --site "${SITE}" migrate

if [ "$START_WORKER" = "1" ]; then
  echo "==> Starting worker and scheduler"
  gosu frappe bench --site "${SITE}" worker --queue short,default,long >/var/log/frappe/worker.log 2>&1 &
  gosu frappe bench --site "${SITE}" schedule >/var/log/frappe/schedule.log 2>&1 &
else
  echo "==> Skipping worker and scheduler (low-memory mode)"
fi

echo "==> Starting gunicorn on 0.0.0.0:${PORT}"
exec gosu frappe gunicorn --bind "0.0.0.0:${PORT}" \
  --workers "${GUNICORN_WORKERS:-2}" --threads "${GUNICORN_THREADS:-4}" \
  --timeout "${GUNICORN_TIMEOUT:-120}" xiii_wsgi:application
