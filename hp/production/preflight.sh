#!/bin/bash
set -euo pipefail
umask 077
release=$1
[[ $release =~ ^check\.[A-Za-z0-9]{8}$ && -f ../.private-preview && -d $release ]]
[[ $(hostname -s) == __CC_HOST__ ]]
trap 'rm -rf -- "$release"' EXIT
sudo -v
echo 'Checking staging health, private networks and backup freshness...'
for service in cottage-stage-{db,rest,pilot}-1 cottage-https-stage-{web,auth}-1; do
  [[ $(sudo docker inspect -f '{{.State.Health.Status}}' "$service") == healthy ]] || { echo "$service is not healthy"; exit 1; }
done
sudo docker network inspect cottage-edge cottage-stage_default >/dev/null
sudo docker image inspect cottage-lights:1 >/dev/null
sudo systemctl is-active --quiet cottage-backup.timer
[[ -n $(sudo find /var/backups/cottage -maxdepth 1 -type f -name '*.tar.gz.age' -size +0c -mmin -2160 -print -quit) ]] ||
  { echo 'No encrypted backup found from the last 36 hours.'; exit 1; }
echo 'Checking switch inventory, CTA settings and Google client...'
python3 - "$release" <<'PY'
import json,sys
from pathlib import Path
def settings(path):
    return dict(line.split('=',1) for line in Path(path).read_text().splitlines() if '=' in line)
try:
    switches=json.loads(Path('lights/switches.json').read_text())
    if set(switches['devices']) != set(__CC_SWITCH_IDS__) or not switches['auth']:
        sys.exit('Switch inventory mismatch')
    cfg=json.loads(Path('lights/config.json').read_text())
    if not all(cfg[k] for k in ('bus','rail')):
        sys.exit('CTA settings incomplete')
    client=settings('google/client.env')
    if not all(client[k] for k in ('TEST_GOOGLE_ID','TEST_GOOGLE_SECRET')):
        sys.exit('Google client incomplete')
    if not settings('.env')['ANON_KEY']:
        sys.exit('Missing browser key')
except Exception:
    sys.exit('Unable to verify private server configuration')
PY
echo 'Validating Compose with placeholder Google credentials...'
sudo env STAGE_NGINX_IMAGE=nginx:stable-alpine LIVE_GOOGLE_ID=check LIVE_GOOGLE_SECRET=check PILOT_USER="$(id -u)" \
  docker compose -p cottage-live --env-file .env -f "$release/compose.yml" config -q
echo 'Testing access rules inside a transaction with rollback...'
sudo -n timeout 60s docker exec -i cottage-stage-db-1 psql -X -q -w -v ON_ERROR_STOP=1 -U postgres -d postgres -f - < "$release/rehearse.sql"
echo 'Production preflight passed. SQL rolled back. No deployment or route changes.'
