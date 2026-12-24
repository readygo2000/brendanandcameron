#!/bin/bash
set -euo pipefail
test "$(hostname -s)" = __CC_HOST__
test -f ../.private-preview
sudo -v
dc(){ sudo docker compose -p cottage-stage --env-file .env --env-file google/client.env -f compose.yml -f google/override.yml -f review/override.yml "$@"; }
dc config -q
python3 - <<'PY'
from pathlib import Path
import shutil
site=Path('review/site')
shutil.copytree('review/dist',site,dirs_exist_ok=True)
key=next(x.split('=',1)[1] for x in Path('.env').read_text().splitlines() if x.startswith('ANON_KEY='))
marker='COTTAGE_STAGE_ANON_PLACEHOLDER'
found=False
for f in (site/'assets').glob('*.js'):
    src=f.read_text()
    if marker in src:
        found=True
        f.write_text(src.replace(marker,key))
if not found: raise SystemExit('Missing preview build')
PY
chmod 644 review/nginx.conf
chmod -R a+rX review/site
echo 'Checking the admin and non-admin database views...'
sudo -n timeout 60s docker exec -i cottage-stage-db-1 psql -X -q -w -v ON_ERROR_STOP=1 -U postgres -d postgres -1 -f - <review/views.sql
dc up -d --no-deps --wait --wait-timeout 100 rest
dc up -d --no-deps --force-recreate --wait --wait-timeout 90 web
base=http://localhost:8787
curl --retry 5 --retry-connrefused -fsS "$base/auth/v1/health" >/dev/null
curl -fsS "$base/devices" | grep -q 'Cottage Control'
case $(curl -s -o /dev/null -w '%{http_code}' "$base/rest/v1/devices") in 401|403) ;; *) echo 'Unexpected anonymous response'; exit 1;; esac
test "$(curl -s -X POST -o /dev/null -w '%{http_code}' "$base/rest/v1/devices")" = 403
test "$(sudo -n docker port cottage-stage-web-1 80/tcp)" = 127.0.0.1:8787
echo 'Read-only review ready. Visit http://localhost:8787/devices'
