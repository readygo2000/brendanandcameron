import json,os
from pathlib import Path
os.umask(0o077)
previous=json.loads(Path('pilot/config.json').read_text())
pending=Path('lights/links.pending')
lights=json.loads(pending.read_text())
pending.unlink()
switches=json.loads(Path('lights/switches.json').read_text())['devices']
if set(switches)!=set(__CC_SWITCH_IDS__) or set(lights)!=set(__CC_LAMP_IDS__) or lights.get('__CC_PILOT_ID__')!={k:previous[k] for k in ('on','off')}:
    raise SystemExit('Pilot lamp configuration mismatch')
cfg={k:previous[k] for k in ('bus','rail')}
cfg['lights']=lights
pending.write_text(json.dumps(cfg))
pending.chmod(0o600)
pending.replace('lights/config.json')
print('__CC_SWITCH_COUNT__ local switches and __CC_LAMP_COUNT__ IFTTT lamps prepared. Existing CTA keys retained.')
