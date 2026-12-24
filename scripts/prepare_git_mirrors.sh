#!/usr/bin/env bash
# Prepares local git mirrors for the bench container on Linux/CI hosts.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cache="$root/.cache/git"
mkdir -p "$cache"

clone() {
  local name="$1" url="$2"; shift 2
  local target="$cache/$name"
  if [ -d "$target/.git" ]; then
    echo "$name: mirror already present"
    return
  fi
  for attempt in 1 2 3 4 5 6 7 8; do
    echo "$name: clone attempt $attempt"
    if git clone "$@" "$url" "$target"; then
      echo "$name: OK"
      return
    fi
    rm -rf "$target"
    sleep 3
  done
  echo "Could not clone $name after 8 attempts" >&2
  exit 1
}

clone frappe https://github.com/frappe/frappe --branch version-16 --depth 1
clone pypika https://github.com/frappe/pypika
clone gunicorn https://github.com/frappe/gunicorn

git -C "$cache/pypika" cat-file -e 7ef6e40215d46cd531e8c4e58650b84c11abbd04
git -C "$cache/gunicorn" cat-file -e 54b59ca884c79dcf04d4882658a32bbaf17e999f
echo "Git mirrors ready."
