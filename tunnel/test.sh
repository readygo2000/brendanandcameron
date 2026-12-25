#!/bin/bash
set -eu
cd "$(dirname "$0")"
bash -n connect.sh
bash -n connector.sh
source ./connector.sh
fake=eyJ$(printf '%085d' 1)
parse_token <<<"docker run --token $fake"
[[ $token == "$fake" ]]
parse_token <<<"$fake"
[[ $token == "$fake" ]]
if parse_token <<<"invalid" 2>/dev/null; then exit 1; fi
temp=$(mktemp -d)
trap 'rm -f "$temp/ssh"; rmdir "$temp"' EXIT
cat > "$temp/ssh" <<'END'
#!/bin/bash
set -e
bash -n -c "${!#}"
cmd=${!#}
cmd=${cmd#*sudo bash -c }
# Decode only the local fixture with a fixed host and no real credentials.
eval "set -- $cmd"
[[ $1 = "$(cat connector.sh)" ]]
# Exercise bash -c startup with a stub entry point.
bash -c "${1/then main;/then echo start;}" | grep -qx start
END
chmod +x "$temp/ssh"
PATH="$temp:$PATH" bash connect.sh preview-box
echo 'Token parser and SSH command quoting passed.'
