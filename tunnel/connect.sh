#!/bin/bash
# Run on the Mac. The secret is read on the remote tty, never as a shell command.
set -eu
cd "$(dirname "$0")"
host=${1:?Pass the trusted SSH alias matching the server hostname}
[[ $host =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]] || exit 2
bash -n connector.sh
# Use POSIX quoting for the remote login shell.
script=$(sed "s/'/'\\\\''/g" connector.sh)
exec ssh -t -o StrictHostKeyChecking=yes "$host" \
  "test \"\$(hostname -s)\" = '$host' && test -f \"\$HOME/cottage-stage/.private-preview\" && sudo bash -c '$script'"
