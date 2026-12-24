#!/bin/bash
set -euo pipefail
test "$(hostname -s)" = __CC_HOST__
test -f ../.private-preview
cd smartlife
cidr=$(ip -o -4 addr show dev __CC_INTERFACE__ scope global | awk '$4 == "__CC_ADDRESS__" {print $4;exit}')
test -n "$cidr"
sudo -v
sudo docker build -q -t cottage-smartlife-discovery:1.22.0 .
args=()
command_args=()
if [[ ${1:-scan} == match ]]; then
  mkdir -m 700 -p output
  command_args=(-B -u /match.py)
  args=(-it -v "$PWD/output:/output" -v "$PWD/match.py:/match.py:ro" --entrypoint python)
elif [[ ${1:-scan} == enroll ]]; then
  test -s output/lamps.json
  command_args=(-B -u /enroll.py)
  args=(-it -v "$PWD/output:/output" -v "$PWD/enroll.py:/enroll.py:ro" -v "$PWD/local_lamp.py:/local_lamp.py:ro" --entrypoint python)
elif [[ ${1:-scan} == floor ]]; then
  test -s output/lamps.json || { echo 'No complete lamp mapping on HP.'; exit 1; }
  command_args=(-B -u /floor.py)
  args=(-it -v "$PWD/output/lamps.json:/lamps.json:ro" -v "$PWD/floor.py:/floor.py:ro" --entrypoint python)
fi
sudo docker run --rm "${args[@]}" --read-only --network host --cap-drop ALL --security-opt no-new-privileges \
 --log-driver none --user "$(id -u):$(id -g)" --tmpfs /tmp:rw,noexec,nosuid,size=16m \
 cottage-smartlife-discovery:1.22.0 "${command_args[@]}" "$cidr"
