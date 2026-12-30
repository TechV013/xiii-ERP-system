#!/usr/bin/env bash
# Build-time helper: create the Frappe site, install XIII apps, and dump the
# initialized database so runtime boots can skip slow bench new-site/migrate.
set -euo pipefail

export HOME=/home/frappe
BENCH_DIR=/home/frappe/frappe-bench
SITE=xiii.local
DB_NAME=xiii_local
DB_PASS=xiii_local_pass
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

mariadb --socket="$SOCKET" -u root -p"${ROOT_PASS}" <<SQL
CREATE USER IF NOT EXISTS '${DB_NAME}'@'%' IDENTIFIED BY '${DB_PASS}';
ALTER USER '${DB_NAME}'@'%' IDENTIFIED BY '${DB_PASS}';
GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_NAME}'@'%';
FLUSH PRIVILEGES;
SQL

python3 - "$BENCH_DIR/sites/${SITE}/site_config.json" "$DB_PASS" <<'PY'
import json, sys
path, password = sys.argv[1], sys.argv[2]
with open(path, encoding="utf-8") as f:
    conf = json.load(f)
conf["db_password"] = password
with open(path, "w", encoding="utf-8") as f:
    json.dump(conf, f, indent=1)
    f.write("\n")
PY

for app in xiii_core xiii_retail; do
  gosu frappe bench --site "${SITE}" install-app "$app"
done
gosu frappe bench --site "${SITE}" migrate

echo "==> [bake] Dumping initialized site database"
mariadb-dump --socket="$SOCKET" -u root -p"${ROOT_PASS}" \
  --single-transaction --routines --triggers "$DB_NAME" >/opt/xiii-site.sql

mariadb-admin --socket="$SOCKET" -u root -p"${ROOT_PASS}" shutdown || true
rm -rf /var/lib/mysql/* /var/run/mysqld/* /var/lib/redis/*
echo "==> [bake] Done"
