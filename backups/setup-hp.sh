#!/bin/bash
set -euo pipefail
trap 'echo "Backup step failed in ${0##*/} at line $LINENO" >&2' ERR
umask 077
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
[[ $(uname -m) == x86_64 && -n ${SUDO_USER:-} && $SUDO_USER != root ]]
group=$(id -gn "$SUDO_USER")
[[ $(getent group "$group" | cut -d: -f1) == "$SUDO_USER" ]] || { echo "Expected a private user group"; exit 1; }
config=/etc/cottage-backup
install -d -m 700 "$config"
if [[ -e $config/recipient ]]; then
  cmp -s recipient "$config/recipient" && [[ $(cat "$config/owner") == "$SUDO_USER" ]] || {
    echo "Owner or key changed. Preserve existing backups and check your recovery key."; exit 1;
  }
fi
install -d -m 750 -o root -g "$group" /var/backups/cottage
install -m 600 linux.tgz "$config/linux.tgz"
echo "63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd  $config/linux.tgz" | sha256sum -c -
tar -xOzf "$config/linux.tgz" age/age > "$config/age.new"
chmod 700 "$config/age.new"
"$config/age.new" --version
mv "$config/age.new" "$config/age"
rm "$config/linux.tgz"
install -m 600 recipient "$config/recipient"
printf '%s\n' "$SUDO_USER" > "$config/owner"
install -m 700 nightly.sh "$config/nightly.sh"
cat >/etc/systemd/system/cottage-backup.service <<'UNIT'
[Unit]
Description=Encrypted Cottage Control and dashboard backup
After=docker.service

[Service]
Type=oneshot
ExecStart=/etc/cottage-backup/nightly.sh
Nice=15
IOSchedulingClass=idle
TimeoutStartSec=30min
UMask=0077
UNIT
cat >/etc/systemd/system/cottage-backup.timer <<'UNIT'
[Unit]
Description=Daily private backup
[Timer]
OnCalendar=*-*-* 03:15:00 America/Chicago
Persistent=true
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
bash "$config/nightly.sh"
