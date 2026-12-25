#!/bin/bash
set -euo pipefail
trap 'echo "Backup step failed in ${0##*/} at line $LINENO" >&2' ERR
umask 077
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
base=/var/backups/cottage
config=/etc/cottage-backup
owner=$(cat "$config/owner")
home=$(getent passwd "$owner" | cut -d: -f6)
group=$(id -gn "$owner")
db=cottage-stage-db-1
exec 9>/run/cottage-backup.lock
flock -n 9
echo "Checking deployment paths and free space."
test -f "$home/cottage-stage/.private-preview"
test -s "$home/cottage-stage/hp/.env"
test -s "$home/west-loop/compose.yaml"
test -s "$home/west-loop/metra-token"
test -s "$home/west-loop/preview-data/tv-token.txt"
test "$(df -Pk "$base" | awk 'END{print $4}')" -gt 5242880
work=$(mktemp -d "$base/.working.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
for name in postgres _supabase; do
  echo "Exporting and checking $name."
  docker exec "$db" pg_dump -w -U postgres --lock-wait-timeout=5s -Fc -d "$name" > "$work/$name.dump"
  docker exec -i "$db" pg_restore --file=/dev/null < "$work/$name.dump"
done
docker exec "$db" pg_dumpall -w -U postgres --globals-only > "$work/globals.sql"
test -s "$work/globals.sql"
docker exec "$db" tar -C /etc/postgresql-custom -cf - . > "$work/db-config.tar"
tar -tf "$work/db-config.tar" >/dev/null
day=$(date -u +%F)
tar --exclude=cottage-stage/hp/volumes/db/data --exclude='*/node_modules' --exclude='*/.git' \
    -czf - -C "$work" postgres.dump _supabase.dump globals.sql db-config.tar \
    -C "$home" cottage-stage west-loop |
  "$config/age" -R "$config/recipient" -o "$work/archive.age"
test -s "$work/archive.age"
chgrp "$group" "$work/archive.age"
chmod 640 "$work/archive.age"
mv -fT "$work/archive.age" "$base/$day.tar.gz.age"
cd "$base"
files=(????-??-??.tar.gz.age)
for ((i=0; i < ${#files[@]}-14; i++)); do rm -- "${files[i]}"; done
echo "Completed encrypted backup for $day UTC."
