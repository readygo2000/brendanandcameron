#!/bin/bash
set -euo pipefail
test "$(hostname -s)" = __CC_HOST__
test -f ../.private-preview
mode=${1:-pilot}
[[ $mode == pilot || $mode == lights ]] || exit 1
python3 "$mode/configure.py"
sudo -v
dc(){ sudo docker compose -p cottage-stage --env-file .env --env-file google/client.env --env-file pilot/uid.env -f compose.yml -f google/override.yml -f review/override.yml -f "$mode/override.yml" "$@"; }
dc config -q
python3 - "$mode" <<'PY'
from pathlib import Path
import shutil
import sys
folder=Path(sys.argv[1])
site=folder/'site'
shutil.copytree(folder/'dist',site,dirs_exist_ok=True)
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
chmod 644 "$mode/nginx.conf" pilot/api.py
chmod -R a+rX "$mode/site"
echo 'Checking the admin and non-admin database views...'
sudo -n timeout 60s docker exec -i cottage-stage-db-1 psql -X -q -w -v ON_ERROR_STOP=1 -U postgres -d postgres -1 -f - <review/views.sql
dc up -d --no-deps --wait --wait-timeout 100 rest
dc up -d --no-deps --force-recreate --wait --wait-timeout 120 pilot
dc up -d --no-deps --force-recreate --wait --wait-timeout 90 web
base=http://localhost:8787
curl --retry 5 --retry-connrefused -fsS "$base/auth/v1/health" >/dev/null
curl -fsS "$base/devices" | grep -q 'Cottage Control'
case $(curl -s -o /dev/null -w '%{http_code}' "$base/rest/v1/devices") in 401|403) ;; *) echo 'Unexpected anonymous response'; exit 1;; esac
test "$(curl -s -X POST -o /dev/null -w '%{http_code}' "$base/rest/v1/devices")" = 403
test "$(sudo -n docker port cottage-stage-web-1 80/tcp)" = 127.0.0.1:8787
test "$(curl -s -o /dev/null -w '%{http_code}' "$base/functions/v1/cta-arrivals")" = 403
test "$(curl -s -o /dev/null -w '%{http_code}' "$base/pilot/head-lamp/on")" = 403
echo 'Checking CTA feeds without sending any device commands...'
dc exec -T pilot python -B - <<'CHECK'
import sys,json
sys.path.insert(0,'/')
import api
keys=json.loads(api.Path('/run/pilot.json').read_text())
for stop in sorted(api.STOPS):
    kind,number,route=stop
    print(route,number,end=': ')
    if not keys.get(kind):
        print('key missing')
        continue
    try:
        print(len(api.predictions(stop,keys)['arrivals']),'live predictions')
    except api.FeedError as exc:
        print('feed unavailable', str(exc))
    except Exception as exc:
        print('feed unavailable',type(exc).__name__)
CHECK
echo 'Lighting preview ready. Visit http://localhost:8787/devices'
