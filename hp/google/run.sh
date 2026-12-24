#!/bin/bash
set -euo pipefail
test "$(hostname -s)" = __CC_HOST__
test -f ../.private-preview
sudo -v
dc(){ sudo docker compose -p cottage-stage --env-file .env --env-file google/client.env -f compose.yml -f google/override.yml "$@"; }
dc config -q
dc up -d --no-deps --wait --wait-timeout 120 auth
dc up -d --no-deps --force-recreate --wait --wait-timeout 90 web
origin=http://localhost:8787
curl -fsS --retry 6 --retry-connrefused "$origin/auth/v1/health" >/dev/null
curl -fsS "$origin/auth" | grep -q 'PRIVATE HP PREVIEW'
test "$(curl -sS -o /dev/null -w '%{http_code}' "$origin/rest/v1/")" = 403
echo 'Google test page ready. Open http://localhost:8787/auth'
