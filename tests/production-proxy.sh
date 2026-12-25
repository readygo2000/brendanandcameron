#!/bin/bash
# Synthetic upstreams only. No host ports or production networks.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
network="live-check-$$"
cleanup() {
  docker rm -f "$network-web" "$network-mock" >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT
python3 -B - "$tmp" <<'PY'
from pathlib import Path
import json, production, sys
production.prepare(Path(sys.argv[1]), json.loads(Path('household.example.json').read_text()), 'example.org')
PY
export POSTGRES_PASSWORD=test POSTGRES_PORT=5432 POSTGRES_DB=postgres JWT_EXPIRY=3600 JWT_SECRET=test LIVE_GOOGLE_ID=test LIVE_GOOGLE_SECRET=test STAGE_NGINX_IMAGE=nginx:stable-alpine PILOT_USER=1000
docker compose -f "$tmp/release/compose.yml" config -q
cat > "$tmp/mock.conf" <<'MOCK'
server {
  listen 3000;
  listen 8090;
  if ($http_authorization != "Bearer fake") { return 401; }
  location /rpc/ {
    if ($http_content_profile != cottage_review) { return 400; }
    return 200 $uri;
  }
  location / { return 200 $uri; }
}
MOCK
docker network create --internal "$network" >/dev/null
docker run -d --name "$network-mock" --network "$network" --network-alias rest --network-alias live-pilot -v "$tmp/mock.conf:/etc/nginx/conf.d/default.conf:ro" nginx:stable-alpine
docker run -d --name "$network-web" --network "$network" -v "$tmp/release/nginx.conf:/etc/nginx/conf.d/default.conf:ro" nginx:stable-alpine
ip=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$network-web")
req() { curl --max-time 5 -sS --noproxy '*' -H 'Host: example.org' -H 'X-Forwarded-Proto: https' -H 'Authorization: Bearer fake' "http://$ip:8080$1" "${@:2}"; }
post() { req "$1" -d '{}' -H 'Origin: https://example.org'; }
for i in {1..15}; do
  if [[ $(req /rest/v1/devices) == /live_devices ]]; then break; fi
  sleep 1
done
test "$(req /rest/v1/devices)" = /live_devices
test "$(req /rest/v1/profiles)" = /app_profiles
test "$(post /rest/v1/rpc/set_device_favorite)" = /rpc/live_favorite
test "$(post /rest/v1/rpc/manage_guest)" = /rpc/manage_guest
light=/pilot/lights/00000000-0000-0000-0000-000000000002/on
test "$(post "$light")" = "$light"
for path in "$light" /rest/v1/rpc/manage_guest /rest/v1/rpc/set_access /rest/v1/automations; do
  test "$(req "$path" -o /dev/null -w '%{http_code}' -d '{}' -H 'Origin: https://wrong.example.org')" = 403
done
echo 'Production proxy checks passed'
