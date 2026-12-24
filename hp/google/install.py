from pathlib import Path
import json, os, re, sys, tempfile
os.umask(0o077)
def check(test):
    if not test: raise SystemExit("Unexpected Google client or preview configuration. No credentials displayed.")
if len(sys.argv)>1:
    matches=[]
    for file in (Path.home()/'Downloads').glob('client_secret*.json'):
        web=json.loads(file.read_text()).get('web',{})
        if 'http://localhost:8787/auth/v1/callback' in web.get('redirect_uris',[]) and 'http://localhost:8787' in web.get('javascript_origins',[]): matches.append(web)
    check(len(matches)==1)
    web=matches[0]
    print(json.dumps([web['client_id'],web['client_secret']]))
    sys.exit()
cid,secret=json.load(sys.stdin)
check(re.fullmatch(r'[a-zA-Z0-9.-]+\.apps\.googleusercontent\.com',cid) and re.fullmatch(r'[a-zA-Z0-9_.-]+',secret))
env=dict(l.split('=',1) for l in Path('.env').read_text().splitlines() if '=' in l and not l.startswith('#'))
check(env['API_EXTERNAL_URL']=='http://localhost:8787/auth/v1' and env['ENABLE_EMAIL_SIGNUP']=='false' and env['ENABLE_PHONE_SIGNUP']=='false' and env['ENABLE_ANONYMOUS_USERS']=='false')
folder=Path('google')
site=folder/'site'
site.mkdir(exist_ok=True)
js=(folder/'google-test.js').read_text()
check(js.count('COTTAGE_STAGE_ANON_PLACEHOLDER')==1)
(site/'google-test.js').write_text(js.replace('COTTAGE_STAGE_ANON_PLACEHOLDER',env['ANON_KEY']))
(site/'index.html').write_bytes((folder/'test.html').read_bytes())
site.chmod(0o755)
for f in [site/'index.html',site/'google-test.js',folder/'nginx.conf']: f.chmod(0o644)
with tempfile.NamedTemporaryFile('w',dir=folder,delete=False) as tmp:
    tmp.write(f'TEST_GOOGLE_ID={cid}\nTEST_GOOGLE_SECRET={secret}\n')
os.replace(tmp.name,folder/'client.env')
