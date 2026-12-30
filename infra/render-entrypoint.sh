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

echo "==> Preparing persistent data directory"
mkdir -p "$DATA_DIR" /var/run/mysqld /var/lib/redis /var/log/frappe
chown -R frappe:frappe "$DATA_DIR" /var/run/mysqld /var/lib/redis /var/log/frappe

echo "==> Starting Redis"
gosu frappe redis-server --daemonize yes --dir /var/lib/redis \
  --appendonly yes --bind 127.0.0.1 --port 6379

if [ ! -d "$DATA_DIR/mysql" ]; then
  echo "==> Initializing MariaDB data directory"
  gosu frappe mariadb-install-db --user=frappe --datadir="$DATA_DIR" \
    --auth-root-authentication-method=normal >/dev/null
fi

echo "==> Starting MariaDB"
gosu frappe mariadbd --user=frappe --datadir="$DATA_DIR" \
  --socket=/var/run/mysqld/mysqld.sock --port=3306 --bind-address=127.0.0.1 \
  --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci \
  --skip-character-set-client-handshake --innodb-snapshot-isolation=OFF \
  >/var/log/frappe/mariadb.log 2>&1 &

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

echo "==> Starting worker and scheduler"
gosu frappe bench --site "${SITE}" worker --queue short,default,long >/var/log/frappe/worker.log 2>&1 &
gosu frappe bench --site "${SITE}" schedule >/var/log/frappe/schedule.log 2>&1 &

echo "==> Starting gunicorn on 0.0.0.0:${PORT}"
exec gosu frappe gunicorn --bind "0.0.0.0:${PORT}" \
  --workers "${GUNICORN_WORKERS:-2}" --threads "${GUNICORN_THREADS:-4}" \
  --timeout "${GUNICORN_TIMEOUT:-120}" xiii_wsgi:application
