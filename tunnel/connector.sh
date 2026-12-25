#!/bin/bash
set +x
set -euo pipefail
umask 077
name=cottage-tunnel
net=cottage-edge
dir=/etc/cottage-tunnel
image=cloudflare/cloudflared:latest

parse_token() {
  local input
  IFS= read -rs -p 'Paste tunnel token or single-line Docker command (hidden), then Enter: ' input
  echo
  # Accept the dashboard Docker command as data only. Never evaluate the input.
  input=${input%$'\r'}
  token=${input##* }
  [[ $token =~ ^eyJ[A-Za-z0-9+/=_-]+$ && ${#token} -ge 63 && ${#token} -le 4096 ]] || {
    echo 'Input did not look like a tunnel token.' >&2
    return 1
  }
}

main() {
  [[ $EUID == 0 && -t 0 ]] || exit 2
  command -v curl >/dev/null
  docker info >/dev/null
  if docker container inspect "$name" >/dev/null 2>&1 || [[ -e $dir || -L $dir ]]; then
    echo 'Existing connector or credentials found. Stopping without overwriting them.'
    exit 1
  fi
  docker pull "$image"
  digest=$(docker image inspect --format '{{index .RepoDigests 0}}' "$image")
  [[ $digest =~ ^cloudflare/cloudflared@sha256:[a-f0-9]{64}$ ]]
  docker run --rm --network none "$digest" tunnel run --help | grep -F -- '--token-file' >/dev/null
  parse_token
  docker network create --driver bridge "$net" >/dev/null
  trap 'docker network rm "$net" >/dev/null 2>&1 || true' EXIT
  mkdir -m 0700 "$dir"
  trap 'rm -f "$dir/token"; rmdir "$dir"; docker network rm "$net" >/dev/null' EXIT
  printf '%s' "$token" > "$dir/token"
  unset token
  chown 65532:65532 "$dir/token"
  chmod 0400 "$dir/token"
  docker run -d --name "$name" --network "$net" --restart unless-stopped \
    --user 65532:65532 --cap-drop ALL --security-opt no-new-privileges:true \
    --read-only --pids-limit 128 --memory 256m --log-opt max-size=5m --log-opt max-file=2 \
    --mount "type=bind,src=$dir/token,dst=/tunnel-token,readonly" \
    "$digest" tunnel --no-autoupdate --metrics 0.0.0.0:2000 run --token-file /tunnel-token >/dev/null
  trap - EXIT
  for attempt in {1..24}; do
    ip=$(docker inspect --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$name")
    if [[ -n $ip ]] && curl --noproxy '*' -fs --max-time 2 "http://$ip:2000/ready" >/dev/null; then
      echo 'Tunnel connected. No ports published or application routes added.'
      return
    fi
    sleep 2
  done
  echo 'Connector created but readiness unconfirmed. Check the tunnel dashboard before continuing.'
  exit 1
}
if [[ "${BASH_SOURCE[0]:-$0}" == "$0" ]]; then main; fi
