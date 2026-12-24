#!/bin/bash
set -euo pipefail
test "$(hostname -s)" = __CC_HOST__
test -f ../.private-preview
umask 077
cd tapo
mkdir -p output
cidr=$(ip -o -4 addr show dev __CC_INTERFACE__ scope global | awk '$4 == "__CC_ADDRESS__" {print $4;exit}')
if [[ -z "$cidr" ]]; then echo 'Expected the HP Ethernet address on __CC_INTERFACE__. Stopping.';exit 1;fi
sudo -v
sudo docker build -t cottage-discovery:0.13.0 -f Dockerfile .
sudo docker run --rm -it --network host --user "$(id -u):$(id -g)" --read-only --cap-drop ALL \
  --security-opt no-new-privileges --log-driver none --tmpfs /tmp:rw,noexec,nosuid,size=16m \
  -v "$PWD/output:/output" cottage-discovery:0.13.0 "$cidr" "${1:-scan}"
