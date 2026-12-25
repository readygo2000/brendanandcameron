#!/bin/bash
# Run in CI with synthetic responses. No host ports, preview networks or real credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
project="https-test-$$"
dc() { docker compose -p "$project" -f "$tmp/compose.yml" "$@"; }
trap 'dc down >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT
chmod 755 "$tmp"
mkdir "$tmp/site"
cp index.html "$tmp/site/"
sed 's/STAGE_HOST/stage.example.org/g' hp/https/nginx.conf > "$tmp/nginx.conf"
sed -e 's/STAGE_HOST/stage.example.org/g' -e 's/external: true/internal: true/g' -e '/^    name: cottage-/d' hp/https/compose.yml > "$tmp/compose.yml"
export POSTGRES_PASSWORD=test POSTGRES_PORT=5432 POSTGRES_DB=postgres JWT_EXPIRY=3600 JWT_SECRET=test TEST_GOOGLE_ID=test TEST_GOOGLE_SECRET=test STAGE_NGINX_IMAGE=nginx:stable-alpine
dc config -q
cat > "$tmp/mock.conf" <<'MOCK'
server {
  listen 9999;
  listen 3000;
  location = /health { return 200 "ok"; }
  location = /authorize {
    if ($http_x_forwarded_proto != https) { return 400; }
    if ($host != stage.example.org) { return 400; }
    return 302 https://accounts.google.com/o/oauth2/v2/auth?redirect_uri=https%3A%2F%2Fstage.example.org%2Fauth%2Fv1%2Fcallback;
  }
  location = /devices {
    if ($http_accept_profile != cottage_review) { return 400; }
    return 200 "[]";
  }
  location = /token { return 200 "mock-token"; }
  location / { return 404; }
}
MOCK
sed -i '/^  stage-auth:/,/^  stage-web:/{ /^  stage-web:/!d; }' "$tmp/compose.yml"
sed -i '/^services:/a\  stage-auth:\n    image: nginx:stable-alpine\n    volumes: ["./mock.conf:/etc/nginx/conf.d/default.conf:ro"]\n    networks:\n      backend:\n        aliases: [rest]\n    healthcheck:\n      test: ["CMD", "wget", "-q", "--spider", "http://127.0.0.1:9999/health"]\n      interval: 2s' "$tmp/compose.yml"
dc up -d --wait --wait-timeout 65 || { dc logs; exit 1; }
ip=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' "$(dc ps -q stage-web)" | cut -d' ' -f1)
sed -n '/^import http.client/,$p' hp/https/run.sh | sed '$d' > "$tmp/check.py"
python3 "$tmp/check.py" "$ip" stage.example.org
base="http://$ip:8080"
req() { curl -fsS --noproxy '*' -H 'Host: stage.example.org' -H 'X-Forwarded-Proto: https' "$@"; }
test "$(req -H 'Authorization: Bearer fake' -H 'Accept-Profile: public' "$base/rest/v1/devices?select=id")" = '[]'
test "$(req -d '{}' "$base/auth/v1/token?grant_type=pkce")" = mock-token
echo 'Staging proxy checks passed'
