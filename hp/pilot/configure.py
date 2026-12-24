import getpass,json,os,re
from pathlib import Path
os.umask(0o077)
target=Path('pilot/config.json')
pending=Path('pilot/lamp.pending')
cfg=json.loads(pending.read_text())
pending.unlink()
if set(cfg)!={'on','off'}:raise SystemExit('Unexpected lamp data')
previous=json.loads(target.read_text()) if target.exists() else {}
for k in ('bus','rail'):
    key=getpass.getpass('CTA '+('Bus' if k=='bus' else 'Train')+' Tracker API key (Return to keep or skip): ').strip()
    if key and not re.fullmatch('[A-Za-z0-9_.-]{8,160}',key):raise SystemExit('Unexpected key format')
    cfg[k]=key or previous.get(k,'')
    print(k,'configured' if cfg[k] else 'key missing')
pending.write_text(json.dumps(cfg))
pending.chmod(0o600)
pending.replace(target)
Path('pilot/uid.env').write_text(f'PILOT_USER={os.getuid()}:{os.getgid()}\n')
