set -euo pipefail
test -f tapo/output/inventory.json || { echo 'Run python3 preview.py tapo first.'; exit 1; }
sudo docker run --rm -it --read-only --cap-drop ALL --security-opt no-new-privileges --log-driver none \
 --user "$(id -u):$(id -g)" --entrypoint python \
 -v "$PWD/lights:/config" -v "$PWD/tapo/expected.json:/expected.json:ro" \
 -v "$PWD/tapo/output/inventory.json:/inventory.json:ro" cottage-discovery:0.13.0 -B /config/local_switch.py
