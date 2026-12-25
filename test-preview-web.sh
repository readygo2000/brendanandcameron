#!/bin/bash
# Test only the proxy, with loopback fixture upstreams and no network or published ports.
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
container=
trap 'if [[ -n $container ]]; then docker rm -f "$container" >/dev/null; fi; rm -rf "$tmp"' EXIT
cp index.html "$tmp/index.html"
chmod 755 "$tmp"
chmod 644 "$tmp/index.html"
cat > "$tmp/fixture.conf" <<'EOF'
server {
  listen 8090;
  listen 9999;
  listen 3000;
  access_log off;
  return 200 "fixture";
}
EOF
container=$(docker run -d --network none --add-host auth:127.0.0.1 --add-host rest:127.0.0.1 --add-host pilot:127.0.0.1 \
  -v "$PWD/hp/lights/nginx.conf:/etc/nginx/conf.d/default.conf:ro" \
  -v "$tmp/fixture.conf:/etc/nginx/conf.d/fixture.conf:ro" \
  -v "$tmp/index.html:/usr/share/nginx/html/index.html:ro" nginx:stable-alpine)
for i in {1..15}; do
  if docker exec "$container" wget -q -O - http://127.0.0.1/index.html | grep -Fq 'id="root"'; then break; fi
  sleep 1
done
docker exec "$container" nginx -t
docker exec "$container" sh -ec '
  wget -q -T 3 -O - http://127.0.0.1/index.html | grep -Fq "id=\"root\""
  wget -q -O - http://127.0.0.1/auth/v1/health | grep -q fixture
  wget -S -O - "http://127.0.0.1/auth/v1/unknown?code=private-marker" 2>&1 | grep -q "403 Forbidden"
  url=http://127.0.0.1/pilot/lights/abcde123/on
  wget --post-data=test -q -O - "$url" | grep -q fixture
  for n in 1 2 3 4 5 6 7 8 9 10 11 12; do
    wget --post-data=test -q -O /dev/null "$url" || true
  done
'
docker logs "$container" >"$tmp/events" 2>&1
grep -q 'area=auth status=403' "$tmp/events"
grep -q 'area=light status=200' "$tmp/events"
grep -q 'area=light status=429' "$tmp/events"
if grep -Eq 'private-marker|abcde123' "$tmp/events"; then exit 1; fi
echo 'Web health, denied route, lighting rate limit and log redaction passed.'
