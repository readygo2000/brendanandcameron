#!/bin/bash
set -euo pipefail
trap 'echo "Backup step failed in ${0##*/} at line $LINENO" >&2' ERR
umask 077
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
cd "$HOME/Library/Application Support/CottageBackup"
host=$(cat host)
[[ $host =~ ^[a-zA-Z0-9][a-zA-Z0-9-]*$ ]]
mkdir -p weekly
week=$(date -u +%G-W%V)
target=weekly/$week.tar.gz.age
if [[ -s $target && ${1:-} != first ]]; then exit 0; fi
temp=$(mktemp -d ./weekly/.incoming.XXXXXXXX)
trap 'rm -rf "$temp"' EXIT
ssh -T -o BatchMode=yes -o ConnectTimeout=8 -o StrictHostKeyChecking=yes -o UpdateHostKeys=no \
  -o ServerAliveInterval=15 -o ServerAliveCountMax=3 "$host" '
  set -e
  cd /var/backups/cottage
  f=$(find . -maxdepth 1 -type f -name "????-??-??.tar.gz.age" -mmin -2160 | sort | tail -1)
  test -n "$f" || { echo "No fresh backup available"; exit 1; }
  cat "$f"
' > "$temp/copy.age"
./age -d -i recovery.key "$temp/copy.age" | tar -tzf - > "$temp/list"
for item in postgres.dump _supabase.dump globals.sql db-config.tar cottage-stage/hp/.env west-loop/compose.yaml west-loop/preview-data/tv-token.txt; do
  grep -Fxq "$item" "$temp/list" || { echo "Missing required archive member"; exit 1; }
done
if grep -q '^cottage-stage/hp/volumes/db/data/' "$temp/list"; then exit 1; fi
mv "$temp/copy.age" "$target"
files=(weekly/????-W??.tar.gz.age)
for ((i=0; i < ${#files[@]}-4; i++)); do rm -- "${files[i]}"; done
echo "Decrypted and verified archive contents for $week."
