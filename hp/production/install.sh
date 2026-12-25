#!/bin/bash
# First installation only. Never edit tunnel routes or publish host ports.
set -euo pipefail
umask 077
release=$1
[[ $release =~ ^live\.[A-Za-z0-9]{8}$ && -d $release && -f ../.private-preview ]]
[[ $(hostname -s) == __CC_HOST__ ]]
host=LIVE_HOST
exec 9>.live-install.lock
flock -n 9
sudo -v
existing=$(sudo docker ps -aq --filter label=com.docker.compose.project=cottage-live)
if [[ -n $existing || -e .live-release ]]; then
  echo 'Existing live installation detected. Stopping without replacing it.'
  exit 1
fi
web_image=$(sudo docker inspect -f '{{.Image}}' cottage-https-stage-web-1)
digest=$(sudo docker image inspect -f '{{index .RepoDigests 0}}' "$web_image")
[[ $digest =~ ^(docker.io/library/)?nginx@sha256:[a-f0-9]{64}$ ]]
echo 'Preparing private runtime settings on the HP...'
python3 -B "$release/configure.py" "$release" "$host"
chmod 644 "$release"/{api.py,local_switch.py,nginx.conf}
chmod -R a+rX "$release/site"
dc() {
  sudo -n env STAGE_NGINX_IMAGE="$digest" PILOT_USER="$(id -u):$(id -g)" docker compose \
    -p cottage-live --env-file .env --env-file "$release/private/client.env" -f "$release/compose.yml" "$@"
}
dc config -q
dc run --rm --no-deps live-web -t
cleanup() {
  echo 'Installation incomplete. Stopping only the new cottage-live services.'
  dc down || echo 'Check cottage-live service status manually.'
}
trap cleanup EXIT
dc up -d --pull never --wait --wait-timeout 120
id=$(dc ps -q live-web)
ip=$(sudo -n docker inspect -f '{{(index .NetworkSettings.Networks "cottage-edge").IPAddress}}' "$id")
[[ -n $ip ]]
dc exec -T live-pilot python -B -c 'import api,local_switch,json,pathlib
assert api.LOCAL_ONLY and api.CONTROL_ORIGIN=="https://LIVE_HOST"
assert set(json.loads(pathlib.Path("/run/switches.json").read_text())["devices"])==api.ALLOWED_LIGHTS
assert set(json.loads(pathlib.Path("/run/pilot.json").read_text()))=={"bus","rail"}'
python3 -B "$release/verify.py" "$ip" "$host"
echo 'Applying the verified access transaction to the existing database...'
sudo -n timeout 60s docker exec -i cottage-stage-db-1 psql -X -q -w -v ON_ERROR_STOP=1 -U postgres -d postgres -f - < "$release/access.sql"
trap - EXIT
printf '%s\n' "$release" > .live-release
echo 'Production origin installed and checked. Cloudflare and public DNS unchanged.'
