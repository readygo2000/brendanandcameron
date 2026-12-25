#!/bin/bash
# Supply a directory containing age and age-keygen. No network or real host paths.
set -euo pipefail
cd "$(dirname "$0")"
HOME=$(mktemp -d)
export HOME
trap 'rm -rf "$HOME"' EXIT
root="$HOME/Library/Application Support/CottageBackup"
mkdir -p "$root/weekly" "$HOME/server" "$HOME/cottage-stage/hp/volumes/db/data" "$HOME/west-loop/preview-data"
cp "$1/age" "$root/age"
"$1/age-keygen" -o "$root/recovery.key" 2>/dev/null
"$1/age-keygen" -y "$root/recovery.key" > "$root/recipient"
echo sample > "$root/host"
id -un > "$root/owner"
for f in cottage-stage/.private-preview cottage-stage/hp/.env cottage-stage/hp/volumes/db/data/private west-loop/compose.yaml west-loop/metra-token west-loop/preview-data/tv-token.txt; do
  echo sample > "$HOME/$f"
done
export FIXTURE_ROOT="$root"
cat > "$HOME/stubs" <<'STUB'
getent(){ echo "sample:x:1:2:test:$HOME:/bin/bash"; }
flock(){ :; }
df(){ echo 'sample 1 2 10000000'; }
docker(){
  case "$*" in
    *pg_restore*) cat >/dev/null ;;
    *pg_dump*) echo fixture ;;
    *postgresql-custom*) tar -cf - -C "$HOME" stubs ;;
    *) return 1 ;;
  esac
}
ssh(){ cat "$HOME/server/"*.tar.gz.age; }
STUB
sed -e 's|^base=.*|base="$HOME/server"|' -e 's|^config=.*|config="$FIXTURE_ROOT"|' \
    -e 's|/run/cottage-backup.lock|"$HOME/lock"|' -e 's/mv -fT/mv -f/' nightly.sh > "$HOME/nightly"
grep -Fq 'base="$HOME/server"' "$HOME/nightly"
export BASH_ENV="$HOME/stubs"
bash "$HOME/nightly"
for n in 01 02 03 04; do touch "$root/weekly/2000-W$n.tar.gz.age"; done
bash weekly.sh first
test "$(ls "$root/weekly" | wc -l)" -eq 4
archive="$root/weekly/$(date -u +%G-W%V).tar.gz.age"
cp "$archive" "$HOME/expected"
echo corrupt > "$HOME/server/$(date -u +%F).tar.gz.age"
if bash weekly.sh first 2>/dev/null; then exit 1; fi
cmp "$archive" "$HOME/expected"
for n in 01 02 03 04 05 06 07 08 09 10 11 12 13 14 15; do touch "$HOME/server/2000-01-$n.tar.gz.age"; done
bash "$HOME/nightly"
test "$(ls "$HOME/server" | wc -l)" -eq 14
echo "Archive, decryption, exclusions, retention and failed-copy checks passed."
