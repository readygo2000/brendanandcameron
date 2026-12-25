#!/bin/bash
set -euo pipefail
release=$1
[[ $release =~ ^https\.[A-Za-z0-9]{8}$ && -f ../.private-preview && -f .env ]]
host=STAGE_HOST
sudo -v
sudo docker network inspect cottage-edge cottage-stage_default >/dev/null
test "$(sudo docker inspect -f '{{.Config.Image}}' cottage-stage-auth-1)" = supabase/gotrue:v2.200.0
test "$(sudo docker inspect -f '{{.State.Health.Status}}' cottage-stage-rest-1)" = healthy
web_image=$(sudo docker inspect -f '{{.Image}}' cottage-stage-web-1)
digest=$(sudo docker image inspect -f '{{index .RepoDigests 0}}' "$web_image")
[[ $digest =~ ^(docker.io/library/)?nginx@sha256:[a-f0-9]{64}$ ]]
python3 - "$release" "$host" <<'PY'
from pathlib import Path
import sys,base64,json
site=Path(sys.argv[1])/'site'
env=dict(l.split('=',1) for l in Path('.env').read_text().splitlines() if '=' in l and not l.startswith('#'))
key=env['ANON_KEY']
if json.loads(base64.urlsafe_b64decode(key.split('.')[1]+'==='))['role']!='anon':
    sys.exit('Expected only the anonymous browser key')
marker='COTTAGE_STAGE_ANON_PLACEHOLDER'
found=False
for f in (site/'assets').glob('*.js'):
    src=f.read_text()
    if marker in src:
        if 'https://'+sys.argv[2] not in src: sys.exit('Incorrect frontend origin')
        f.write_text(src.replace(marker,key))
        found=True
if not found: sys.exit('Missing staging bundle')
PY
chmod 644 "$release/nginx.conf"
chmod -R a+rX "$release/site"
dc() { sudo env STAGE_NGINX_IMAGE="$digest" docker compose -p cottage-https --env-file .env --env-file google/client.env -f "$release/compose.yml" "$@"; }
dc config -q
dc run --rm --no-deps stage-web -t
dc up -d --wait --wait-timeout 120
id=$(dc ps -q stage-web)
ip=$(sudo docker inspect -f '{{(index .NetworkSettings.Networks "cottage-edge").IPAddress}}' "$id")
[[ -n $ip ]]
python3 - "$ip" "$host" <<'PY'
import http.client,sys,urllib.parse
ip,host=sys.argv[1:]
def check(path,expected,method='GET',name=host,proto='https'):
    conn=http.client.HTTPConnection(ip,8080,timeout=7)
    conn.request(method,path,headers={'Host':name,'X-Forwarded-Proto':proto})
    res=conn.getresponse()
    conn.close()
    if res.status not in expected: sys.exit(f'Staging check failed for {path.split("?")[0]} ({res.status})')
    return res.getheader('Location','')
check('/',[200])
check('/',[403],name='localhost')
check('/',[308],proto='http')
check('/rest/v1/devices',[401])
check('/pilot/lights/test/on',[403],'POST')
check('/rest/v1/rpc/set_device_favorite',[403],'POST')
check('/auth/v1/signup',[403],'POST')
location=check('/auth/v1/authorize?provider=google&redirect_to=https%3A%2F%2F'+host+'%2Fauth',[302,303,307])
url=urllib.parse.urlsplit(location)
if url.hostname!='accounts.google.com' or urllib.parse.parse_qs(url.query).get('redirect_uri')!=['https://'+host+'/auth/v1/callback']:
    sys.exit('Unexpected Google login redirect')
print('Staging origin verified. Google redirect prepared. Public route unchanged.')
PY
