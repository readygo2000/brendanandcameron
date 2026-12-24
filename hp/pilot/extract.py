import csv,hashlib,json,re,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from import_preview import digests
if sys.stdout.isatty():sys.exit('Run via preview.py instead.')
files=list((Path.home()/'Downloads').glob('devices-export-__CC_DATE___*.csv'))
if len(files)!=1 or hashlib.sha256(files[0].read_bytes()).hexdigest()!=digests['devices']:
    sys.exit('Expected the original devices CSV in Downloads.')
with files[0].open(encoding='utf-8-sig',newline='') as f:
    row,=[r for r in csv.DictReader(f,delimiter=';') if r['name']=='__CC_PILOT__' and r['id']=='__CC_PILOT_ID__' and r['device_type']=='Light-On/Off']
links=json.loads(row['state'])['webhooks']
pair={k:links['webhook'+k.capitalize()] for k in ('on','off')}
if len(set(pair.values()))!=2 or not all(re.fullmatch(r'https://maker\.ifttt\.com/trigger/[a-zA-Z0-9_%.-]+/with/key/[a-zA-Z0-9_-]+',v) for v in pair.values()):
    sys.exit('Unexpected lamp configuration')
print(json.dumps(pair))
