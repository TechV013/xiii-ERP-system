#!/usr/bin/env bash
# Build-time helper: create the Frappe site, install XIII apps, and dump the
# initialized database so runtime boots can skip slow bench new-site/migrate.
set -euo pipefail

export HOME=/home/frappe
BENCH_DIR=/home/frappe/frappe-bench
SITE=xiii.local
ROOT_PASS=xiii_build_root
SOCKET=/var/run/mysqld/mysqld.sock

mkdir -p /var/lib/mysql /var/run/mysqld /var/lib/redis /var/log/frappe
chown -R frappe:frappe /var/lib/mysql /var/run/mysqld /var/lib/redis /var/log/frappe

echo "==> [bake] Starting temporary Redis and MariaDB"
redis-server --daemonize yes --dir /var/lib/redis --appendonly no --bind 127.0.0.1 --port 6379
mariadb-install-db --user=frappe --datadir=/var/lib/mysql \
  --auth-root-authentication-method=normal >/dev/null
mariadbd --user=frappe --datadir=/var/lib/mysql --socket="$SOCKET" \
  --port=3306 --bind-address=127.0.0.1 \
  --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci \
  --skip-character-set-client-handshake --innodb-snapshot-isolation=OFF \
  >/var/log/frappe/bake-mariadb.log 2>&1 &

for _ in $(seq 1 60); do
  if mariadb-admin --socket="$SOCKET" -u root ping --silent 2>/dev/null; then
    break
  fi
  sleep 1
done
mariadb-admin --socket="$SOCKET" -u root ping

mariadb --socket="$SOCKET" -u root <<SQL
ALTER USER 'root'@'localhost' IDENTIFIED BY '${ROOT_PASS}';
CREATE USER IF NOT EXISTS 'root'@'%' IDENTIFIED BY '${ROOT_PASS}';
GRANT ALL ON *.* TO 'root'@'%' WITH GRANT OPTION;
FLUSH PRIVILEGES;
SQL

cd "$BENCH_DIR"
gosu frappe bench set-config -g db_host 127.0.0.1
gosu frappe bench set-config -gp db_port 3306
gosu frappe bench set-config -g redis_cache redis://127.0.0.1:6379
gosu frappe bench set-config -g redis_queue redis://127.0.0.1:6379
gosu frappe bench set-config -g redis_socketio redis://127.0.0.1:6379
gosu frappe bench set-config -gp socketio_port 9000
# xiii_core.install.apply_permissions() updates standard DocType records, which
# Frappe only allows while developer_mode is enabled.
gosu frappe bench set-config -gp developer_mode 1
gosu frappe bench set-config -gp root_password "\"${ROOT_PASS}\""

echo "==> [bake] Creating site ${SITE}"
gosu frappe bench new-site --db-type=mariadb --db-root-username=root --db-host=127.0.0.1 \
  --db-root-password="${ROOT_PASS}" --mariadb-user-host-login-scope=% \
  --admin-password=admin "${SITE}"

read -r DB_NAME DB_USER DB_PASS < <(python3 - "$BENCH_DIR/sites/${SITE}/site_config.json" <<'PY'
import json, sys
conf = json.load(open(sys.argv[1], encoding="utf-8"))
print(conf["db_name"], conf.get("db_user") or conf["db_name"], conf["db_password"])
PY
)

mariadb --socket="$SOCKET" -u root -p"${ROOT_PASS}" <<SQL
CREATE USER IF NOT EXISTS '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASS}';
CREATE USER IF NOT EXISTS '${DB_USER}'@'%' IDENTIFIED BY '${DB_PASS}';
ALTER USER '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASS}';
ALTER USER '${DB_USER}'@'%' IDENTIFIED BY '${DB_PASS}';
GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'localhost', '${DB_USER}'@'%';
FLUSH PRIVILEGES;
SQL

for app in xiii_core xiii_retail; do
  gosu frappe bench --site "${SITE}" install-app "$app"
done
gosu frappe bench --site "${SITE}" migrate
gosu frappe bench --site "${SITE}" execute xiii_core.demo_users.ensure_demo_users

echo "==> [bake] Dumping initialized site database"
mariadb-dump --socket="$SOCKET" -u root -p"${ROOT_PASS}" \
  --single-transaction --routines --triggers "$DB_NAME" >/opt/xiii-site.sql

mariadb-admin --socket="$SOCKET" -u root -p"${ROOT_PASS}" shutdown || true
rm -rf /var/lib/mysql/* /var/run/mysqld/* /var/lib/redis/*
echo "==> [bake] Done"
