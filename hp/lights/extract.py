"""Emit the configured Smart Life mappings from the reviewed export to an SSH pipe only."""
import csv,hashlib,json,re,sys,uuid
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from import_preview import digests
if sys.stdout.isatty(): sys.exit("Run python3 preview.py lights instead.")
files=list((Path.home()/'Downloads').glob('devices-export-__CC_DATE___*.csv'))
if len(files)!=1 or hashlib.sha256(files[0].read_bytes()).hexdigest()!=digests['devices']:
    sys.exit('Expected the original devices CSV in Downloads.')
lights={}
with files[0].open(encoding='utf-8-sig',newline='') as f:
    for row in csv.DictReader(f,delimiter=';'):
        if row['device_type'] not in ('Light-Dimmable','Light-On/Off'):continue
        if row['id'] in __CC_HIDDEN__:continue
        keys=['off','25','50','75','100'] if row['device_type']=='Light-Dimmable' else ['off','on']
        links=json.loads(row['state'])['webhooks']
        lights[str(uuid.UUID(row['id']))]={k:links['webhook'+k.capitalize()] for k in keys}
urls=[url for group in lights.values() for url in group.values()]
if set(lights)!=set(__CC_LIGHT_IDS__) or len(urls)!=__CC_URLS__ or len(set(urls))!=__CC_URLS__ or not all(re.fullmatch(r'https://maker\.ifttt\.com/trigger/[a-zA-Z0-9_%.-]+/with/key/[a-zA-Z0-9_-]+',v) for v in urls):
    sys.exit('Unexpected lighting configuration')
for switch in json.loads(Path(__file__).resolve().parents[1].joinpath('tapo/expected.json').read_text()):
    del lights[switch['id']]
if set(lights)!=set(__CC_LAMP_IDS__):sys.exit('Unexpected lamp count')
print(json.dumps(lights))
