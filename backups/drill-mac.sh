#!/bin/bash
# Preserve the current HP archive before asking the existing backup job to refresh it.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
root="$HOME/Library/Application Support/CottageBackup"
python="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3"
[[ -x $python ]] || python=python3
test -x "$root/age" && test -s "$root/recovery.key" || { echo "Missing backup tools or recovery key"; exit 1; }
docker --context desktop-linux info >/dev/null
image=supabase/postgres:17.6.1.136
docker --context desktop-linux image inspect "$image" >/dev/null 2>&1 ||
  docker --context desktop-linux pull --platform linux/amd64 "$image"
host=$(cat "$root/host")
[[ $host =~ ^[a-zA-Z0-9][a-zA-Z0-9-]*$ ]] || exit 1
target=${1:?Provide the trusted SSH alias}
[[ $target == "$host" || $target == "$host-remote" ]] || exit 1
opts=(-o BatchMode=yes -o StrictHostKeyChecking=yes -o UpdateHostKeys=no -o ConnectTimeout=10)
check="set -eu; test \"\$(hostname -s)\" = '$host'; cd /var/backups/cottage;"
dir=$(mktemp -d "$root/drill.XXXXXXXX")
echo "Keeping encrypted archives in $dir"
fetch() {
  ssh -T "${opts[@]}" "$target" "$check"'
    file=$(find . -maxdepth 1 -type f -name "????-??-??.tar.gz.age" | sort | tail -1)
    test -s "$file"
    cat "$file"' > "$dir/$1.age"
  "$root/age" -d -i "$root/recovery.key" "$dir/$1.age" >/dev/null
}
fetch previous
echo "Previous archive preserved. Starting the HP backup service."
ssh -t "${opts[@]}" "$target" "$check sudo systemctl start cottage-backup.service"
fetch fresh
if cmp -s "$dir/previous.age" "$dir/fresh.age"; then echo "No new archive detected"; exit 1; fi
"$python" -B rehearse.py "$dir/fresh.age"
