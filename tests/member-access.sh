#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp tests/member-access.mjs "$tmp/"
python3 -B - "$tmp/fixture" <<'PY'
import json, production, sys
from pathlib import Path
release=production.prepare(Path(sys.argv[1]), json.loads(Path("household.example.json").read_text()), "example.org")
production.rehearsal(release)
PY
npm install --prefix "$tmp" --ignore-scripts --no-audit --no-fund --no-package-lock @electric-sql/pglite@0.3.14
node "$tmp/member-access.mjs" "$tmp/fixture/hp/review/views.sql" "$tmp/fixture/hp/production/guests.sql" "$tmp/fixture/release/rehearse.sql"
