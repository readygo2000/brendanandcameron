import getpass,json,os,re,tempfile
from pathlib import Path
os.umask(0o077)
target=Path('pilot/config.json')
cfg={}
previous=json.loads(target.read_text()) if target.exists() else {}
for k in ('bus','rail'):
    key=getpass.getpass('CTA '+('Bus' if k=='bus' else 'Train')+' Tracker API key (Return to keep or skip): ').strip()
    if key and not re.fullmatch('[A-Za-z0-9_.-]{8,160}',key):raise SystemExit('Unexpected key format')
    cfg[k]=key or previous.get(k,'')
    print(k,'configured' if cfg[k] else 'key missing')
with tempfile.NamedTemporaryFile(dir=target.parent,mode='w',delete=False) as f:
    json.dump(cfg,f)
os.replace(f.name,target)
Path('pilot/uid.env').write_text(f'PILOT_USER={os.getuid()}:{os.getgid()}\n')
