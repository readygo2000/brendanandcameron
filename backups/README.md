# Private deployment backups

Run `bash backups/setup-mac.sh HOST` from the checkout on an Apple Silicon Mac.
HOST must be a trusted, key-authenticated SSH alias matching the Ubuntu x86_64
server's short hostname. Review the scripts before running them. Installation
requires sudo on the server. The installer downloads pinned age 1.4.0 binaries
from the upstream release and verifies SHA-256 digests before use. It does not
install a system-wide package or change either application's Compose stack.

## Recovery key

Save a separate secure copy of `~/Library/Application Support/CottageBackup/recovery.key`
in an existing secure vault or on protected offline media. Losing this file
can make every archive unrecoverable. Never put it in Git or paste it into chat.
The Mac's scheduled job needs this owner-only key for unattended verification.
Protect that account and use disk encryption. The HP receives the public recipient.
A key mismatch on reinstall stops setup. Preserve older keys if rotating.

## Coverage and retention

- The first run writes an encrypted archive immediately. The Mac retrieves it,
  decrypts it and checks required archive members before scheduling new jobs.
- A persistent systemd timer targets 03:15 America/Chicago. The HP keeps the
  newest 14 successful UTC dates in `/var/backups/cottage`. A rerun replaces
  the same day's archive after successful creation.
- A login LaunchAgent checks hourly while awake until a verified copy exists
  for the UTC week. The Mac keeps four weeks with successful copies under
  `~/Library/Application Support/CottageBackup/weekly`. SSH must work without
  prompts. Copies require an archive less than 36 hours old. Missed weeks can
  leave gaps. This is not an off-site backup.
- The archive includes both server deployment directories, dashboard pairing
  and configuration files, storage uploads, database globals, the database
  configuration volume and logical dumps of postgres and _supabase. PostgreSQL
  data files, Git metadata and node_modules are excluded. Temporary database
  exports are plaintext in a root-only staging directory until cleanup.
  Check for abandoned .working.* directories after a power interruption.
- Live database dumps and ordinary files are captured separately. They do not
  constitute an atomic snapshot across services. Source code, Mac-only household
  profiles and original CSVs, OS configuration, SSH keys, external services,
  containers and Docker images need independent recovery plans.

## Verify

On the HP run `systemctl list-timers cottage-backup.timer`,
`sudo journalctl -u cottage-backup.service -n 12 --no-pager` and
`ls -lh /var/backups/cottage`. The first manual run has no service journal entry.
On the Mac check `ls -lh "$HOME/Library/Application Support/CottageBackup/weekly"`
and `launchctl print "gui/$(id -u)/local.cottage.weekly"`. Check dates regularly.
No email notifications are configured.

## Recovery rehearsal

Use an isolated environment without outbound device routes or scheduled jobs.
Keep recovered files private. On a trusted Mac, set ARCHIVE to an absolute archive
path. Use a new directory on encrypted storage with sufficient space.

```bash
set -o pipefail
umask 077
root="$HOME/Library/Application Support/CottageBackup"
dest=$(mktemp -d "$HOME/cottage-recovery.XXXXXXXX")
"$root/age" -d -i "$root/recovery.key" "$ARCHIVE" | tar -xzf - -C "$dest"
```

Stop on any error. With the matching PostgreSQL tools, inspect each dump with
`pg_restore --list` and review globals privately. On a disposable matching
Supabase instance, reconcile existing roles, extensions and schemas before
restoring globals and each dump to its corresponding empty database. Use
`pg_restore --exit-on-error`, verify row counts, grants and storage references,
then compare the dashboard configuration. Never replay globals or overwrite
live databases as a test. Reading a dump or listing an archive alone does not
prove a working restore.

To pause future runs, use `sudo systemctl disable --now cottage-backup.timer`
on the HP and `launchctl bootout "gui/$(id -u)/local.cottage.weekly"` on the Mac.
Move the LaunchAgent plist out of ~/Library/LaunchAgents to keep it paused
after login. Preserve existing archives and the key.

### Production restore drill on a Mac

Start Docker Desktop and run `bash backups/drill-mac.sh HOST` with the configured
host alias or its `-remote` alias. This downloads the matching database image
if absent, saves the previous encrypted backup under a private `drill.*`
directory, then runs the existing HP backup service (normal daily replacement
and retention apply). Both encrypted copies stay there outside weekly rotation.
Retry without another backup using `python3 -B backups/rehearse.py /absolute/path/to/fresh.age`.

The drill checks live release files and restores both dumps to a disposable,
network-disabled database. It uses role names without production passwords,
skips original object ownership, and tests basic grants and unapproved access.
It does not validate exact ownership, role membership, storage contents,
Google login, device operation or a bootable application. No app services start.
