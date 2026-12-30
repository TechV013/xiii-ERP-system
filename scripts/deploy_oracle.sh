#!/usr/bin/env bash
# Deploy the XIII Frappe backend on an Oracle Cloud Always Free Ubuntu VM.
# Run as the ubuntu user with sudo privileges:
#   curl -fsSL https://raw.githubusercontent.com/TechV013/xiii-ERP-system/main/scripts/deploy_oracle.sh | bash
set -euo pipefail

REPO_URL="https://github.com/TechV013/xiii-ERP-system.git"
REPO_DIR="/opt/xiii-ERP-system"
DATA_DIR="/opt/xiii-data"
IMAGE="xiii-render:latest"
CONTAINER="xiii-backend"
PORT="${PORT:-8000}"
SITE_NAME="${SITE_NAME:-xiii.local}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-13admin}"
MARIADB_ROOT_PASSWORD="${MARIADB_ROOT_PASSWORD:-$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)}"
GUNICORN_WORKERS="${GUNICORN_WORKERS:-2}"

echo "==> Installing Docker"
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sudo sh
fi
sudo systemctl enable --now docker

echo "==> Fetching source"
if [ ! -d "$REPO_DIR/.git" ]; then
  sudo mkdir -p "$(dirname "$REPO_DIR")"
  sudo git clone "$REPO_URL" "$REPO_DIR"
else
  sudo git -C "$REPO_DIR" fetch --all
  sudo git -C "$REPO_DIR" reset --hard origin/main
fi

echo "==> Building Frappe + MariaDB + Redis image"
sudo docker build -f "$REPO_DIR/infra/Dockerfile.render" -t "$IMAGE" "$REPO_DIR"

echo "==> Starting container"
sudo mkdir -p "$DATA_DIR"
sudo docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
sudo docker run -d --name "$CONTAINER" --restart unless-stopped \
  -p "${PORT}:${PORT}" \
  -e PORT="$PORT" \
  -e SITE_NAME="$SITE_NAME" \
  -e ADMIN_PASSWORD="$ADMIN_PASSWORD" \
  -e MARIADB_ROOT_PASSWORD="$MARIADB_ROOT_PASSWORD" \
  -e GUNICORN_WORKERS="$GUNICORN_WORKERS" \
  -e GUNICORN_THREADS=4 \
  -e GUNICORN_TIMEOUT=120 \
  -v "${DATA_DIR}:/var/lib/mysql" \
  "$IMAGE"

echo "==> Opening firewall port ${PORT}"
sudo ufw allow "${PORT}/tcp" || true

echo "==> Waiting for backend health"
for i in $(seq 1 90); do
  if curl -fsS "http://127.0.0.1:${PORT}/api/method/xiii_core.api.get_session_context" >/dev/null 2>&1; then
    echo "Backend healthy at http://127.0.0.1:${PORT}"
    PUBLIC_IP="$(curl -fsS https://api.ipify.org 2>/dev/null || curl -fsS https://ifconfig.me 2>/dev/null || hostname -I | awk '{print $1}')"
    echo "Public URL: http://${PUBLIC_IP}:${PORT}"
    exit 0
  fi
  sleep 5
done

echo "Backend did not become healthy; showing logs:" >&2
sudo docker logs --tail 100 "$CONTAINER" >&2
exit 1
