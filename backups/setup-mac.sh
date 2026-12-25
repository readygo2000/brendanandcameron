#!/bin/bash
# Run from the Mac repository. Keep the private identity outside Git.
set -euo pipefail
trap 'echo "Backup step failed in ${0##*/} at line $LINENO" >&2' ERR
umask 077
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
cd "$(dirname "$0")"
host=${1:-}
[[ $host =~ ^[a-zA-Z0-9][a-zA-Z0-9-]*$ && $(uname -sm) == "Darwin arm64" ]] || { echo "Use an Apple Silicon Mac and supply an SSH alias"; exit 1; }
root="$HOME/Library/Application Support/CottageBackup"
label=local.cottage.weekly
plist="$HOME/Library/LaunchAgents/$label.plist"
mkdir -p "$root" "$HOME/Library/LaunchAgents"
chmod 700 "$root"
conn=(ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o UpdateHostKeys=no -o ConnectTimeout=10)
"${conn[@]}" "$host" "test \"\$(hostname -s)\" = '$host' && test -f ~/cottage-stage/.private-preview && test -d ~/west-loop"
tmp=$(mktemp -d "$root/.install.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT
get_age(){
  curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 --max-time 150 \
    "https://github.com/FiloSottile/age/releases/download/v1.4.0/age-v1.4.0-$1.tar.gz" -o "$tmp/$2"
  (cd "$tmp" && echo "$3  $2" | shasum -a 256 -c -)
}
get_age darwin-arm64 mac.tgz 4df1e454ac5385da12332df159e74c1c834cd59aac80dc084d0dcac3a9ce4876
get_age linux-amd64 linux.tgz 63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd
tar -xzf "$tmp/mac.tgz" -C "$tmp" age/age age/age-keygen
install -m 700 "$tmp/age/age" "$root/age"
if [[ ! -e $root/recovery.key ]]; then
  [[ ! -e $root/host ]] || { echo "Restore the original recovery.key first"; exit 1; }
  "$tmp/age/age-keygen" -o "$root/recovery.key" 2>"$tmp/keygen.log"
fi
chmod 600 "$root/recovery.key"
"$tmp/age/age-keygen" -y "$root/recovery.key" > "$tmp/recipient"
if [[ -e $root/host && $(cat "$root/host") != "$host" ]]; then echo "Unexpected host change"; exit 1; fi
echo "$host" > "$root/host"
install -m 700 weekly.sh "$root/weekly.sh"
echo "Keep a separate secure copy of $root/recovery.key. Never paste its contents."
echo "Preparing first HP archive. Enter the HP sudo password when prompted."
remote=$("${conn[@]}" "$host" 'umask 077; mktemp -d /tmp/cottage-install.XXXXXXXX')
[[ $remote =~ ^/tmp/cottage-install\.[a-zA-Z0-9]+$ ]]
COPYFILE_DISABLE=1 tar --no-xattrs -cf - nightly.sh setup-hp.sh -C "$tmp" linux.tgz recipient |
  "${conn[@]}" "$host" "cd '$remote' && tar -xf -"
"${conn[@]}" -t "$host" "cd '$remote' && sudo /bin/bash setup-hp.sh && rm -f nightly.sh setup-hp.sh linux.tgz recipient && rmdir '$remote'"
/bin/bash "$root/weekly.sh" first
echo "First copy verified. Enabling schedules."
"${conn[@]}" -t "$host" 'sudo systemctl enable --now cottage-backup.timer && systemctl list-timers cottage-backup.timer --no-pager'
cat > "$tmp/job.plist" <<'XML'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>Label</key><string>local.cottage.weekly</string>
<key>ProgramArguments</key><array><string>/bin/bash</string><string>-c</string>
<string>exec /bin/bash "$HOME/Library/Application Support/CottageBackup/weekly.sh"</string></array>
<key>RunAtLoad</key><true/>
<key>StartInterval</key><integer>3600</integer>
</dict></plist>
XML
plutil -lint "$tmp/job.plist"
domain="gui/$(id -u)"
if launchctl print "$domain/$label" >/dev/null 2>&1; then launchctl bootout "$domain/$label"; fi
install -m 600 "$tmp/job.plist" "$plist"
launchctl bootstrap "$domain" "$plist"
launchctl print "$domain/$label" >/dev/null
echo "Schedules registered. HP keeps 14 daily archives. Mac keeps four weekly copies."
