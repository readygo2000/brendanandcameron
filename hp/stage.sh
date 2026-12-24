#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
test "$(hostname -s)" = __CC_HOST__
test -f ../.private-preview
sudo -v
dc() { sudo docker compose --env-file .env -p cottage-stage -f compose.yml "$@"; }
if [[ ! -f .env ]]; then
  test ! -d volumes/db/data
  tmp=$(mktemp -d ./.keys.XXXXXXXX)
  cp .env.example "$tmp/.env"
  (cd "$tmp" && sh ../utils/generate-keys.sh --update-env >/dev/null)
  mv "$tmp/.env" .env
  rm "$tmp/.env.old"
  rmdir "$tmp"
fi
chmod 600 .env
chmod 644 volumes/db/*.sql nginx.conf
python3 - <<'PY'
from pathlib import Path
import shutil
def read(p):
    return dict(line.split('=',1) for line in Path(p).read_text().splitlines() if '=' in line and not line.startswith('#'))
env, defaults = read('.env'),read('.env.example')
for key in ['JWT_SECRET','ANON_KEY','SERVICE_ROLE_KEY','POSTGRES_PASSWORD']:
    if not env.get(key) or env[key]==defaults[key]: raise SystemExit('Missing generated '+key)
if env['GOOGLE_ENABLED']!='false' or env['DISABLE_SIGNUP']!='true': raise SystemExit('Expected private preview configuration')
root=Path('public')
shutil.copytree('../dist', root, dirs_exist_ok=True)
marker='COTTAGE_STAGE_ANON_PLACEHOLDER'
found=False
for file in (root/'assets').glob('*.js'):
    code=file.read_text()
    if marker in code:
        file.write_text(code.replace(marker,env['ANON_KEY']))
        found=True
if not found: raise SystemExit('Missing preview placeholder')
html=root/'index.html'
s=html.read_text()
if '<div id="root">' not in s: raise SystemExit('Missing app root')
html.write_text(s.replace('<div id="root">','<div style="position:fixed;top:0;left:0;right:0;z-index:99999;background:#182633;color:white;text-align:center;padding:10px">Private HP preview · Sign-in and controls disabled</div><div inert id="root">'))
PY
chmod -R a+rX public
dc config -q
dc up -d --wait --wait-timeout 300 db auth rest storage imgproxy
echo 'Checking the preview database schema...'
db_id=$(dc ps -q db </dev/null)
test -n "$db_id"
sql() {
  local flags=""
  if [[ $1 == -1 ]]; then flags=-i; fi
  sudo -n timeout -k 5s 90s docker exec $flags \
    -e 'PGOPTIONS=-c lock_timeout=5000 -c statement_timeout=30000' \
    "$db_id" psql -X -w -v ON_ERROR_STOP=1 -U postgres -d postgres "$@" || {
    echo "Database step failed (exit $?, timeout is 124). Stopping preview setup." >&2
    return 1
  }
}
needs_schema=$(sql -Atc "SELECT to_regclass('public.devices') IS NULL" </dev/null)
[[ $needs_schema == t || $needs_schema == f ]] || exit 1
if [[ $needs_schema == t ]]; then
  export LC_ALL=C
  {
    for file in ../supabase/migrations/*.sql; do
      case "$file" in *20260201035326_*) continue ;; esac
      echo "Applying $(basename "$file")" >&2
      cat "$file"
      echo
    done
  } | sql -1 -q -f -
fi
echo 'Checking preview record counts...'
sql -c 'SELECT count(*) AS imported_devices FROM public.devices; SELECT count(*) AS automations FROM public.automations; SELECT count(*) AS accounts FROM auth.users;' </dev/null
echo 'Starting the private web preview...'
dc up -d --wait --wait-timeout 90 web
curl --retry 6 --retry-connrefused -fsS http://127.0.0.1:8787/auth/v1/health >/dev/null
curl -fsS http://127.0.0.1:8787/auth | grep -q 'Private HP preview'
dc ps
echo 'Private preview checks passed.'
