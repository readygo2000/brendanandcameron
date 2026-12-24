"""Only control a switch matched to the previously reviewed inventory."""
import asyncio, logging, json, threading, ipaddress, getpass, os
from pathlib import Path
from contextlib import suppress
from kasa import Discover, Credentials

logging.getLogger("kasa").disabled=True
gate=threading.Lock()

async def operate(row,auth,action=None):
    levels={'25','50','75','100'}
    if action is not None and action not in ({'off'} | (levels if row['dimmer'] else {'on'})):
        raise ValueError()
    if ipaddress.ip_address(row['ip']) not in ipaddress.ip_network('__CC_NETWORK__'):
        raise ValueError()
    dev=await Discover.discover_single(row['ip'],credentials=Credentials(*auth),timeout=2,discovery_timeout=2)
    if dev is None:raise RuntimeError()
    try:
        if dev.model.split('(')[0].strip().upper()!=row['model']:raise ValueError()
        await dev.update()
        def identity():
            if dev.device_id!=row['device_id'] or dev.alias!=row['name'] or ('brightness' in dev.features)!=row['dimmer']:
                raise ValueError()
        identity()
        if action is None:return True
        if action=='off':await dev.turn_off()
        elif action=='on':await dev.turn_on()
        else:await dev.features['brightness'].set_value(int(action))
        for delay in (.45,.8,1.2):
            await asyncio.sleep(delay)
            await dev.update()
            identity()
            if dev.is_on is (action!='off') and (action not in levels or dev.features['brightness'].value==int(action)):
                return True
        return False
    finally:
        with suppress(Exception):await dev.disconnect()

def control(row,auth,action):
    if not gate.acquire(blocking=False):return False
    try:return asyncio.run(asyncio.wait_for(operate(row,auth,action),timeout=11))
    finally:gate.release()

async def setup():
    logging.disable(logging.CRITICAL)
    os.umask(0o077)
    folder=Path('/config')
    expected=json.loads(Path('/expected.json').read_text())
    records=json.loads(Path('/inventory.json').read_text())
    mapped={}
    for spec in expected:
        matches=[r for r in records if r['candidate']==spec['id'] and r['name']==spec['name'] and r['dimmer']==spec['dimmer']]
        if len(matches)!=1:raise SystemExit('Missing unique match for '+spec['name']+'. Run python3 preview.py tapo again.')
        r=matches[0]
        if r['model'] not in ('S515D','S500D','S515'):raise ValueError()
        mapped[spec['id']]={k:r[k] for k in ('device_id','name','ip','model','dimmer')}
    if not expected or len(mapped)!=len(expected) or any(len({r[k] for r in mapped.values()})!=len(expected) for k in ('ip','device_id')):raise ValueError()
    path=folder/'switches.json'
    if path.exists():
        old=json.loads(path.read_text())
        if any(old['devices'][k]['device_id']!=r['device_id'] for k,r in mapped.items()):raise SystemExit('Switch identity changed. Stopping.')
        auth=old['auth']
    else:
        print('The HP needs your Tapo email and password for unattended control.')
        print('Stored in plaintext on the HP in lights/switches.json (owner only, also accessible to root and the pilot service).')
        if input('Type SAVE to continue or Enter to cancel: ')!='SAVE':raise SystemExit('Cancelled.')
        auth=[input('TP-Link ID (email): ').strip(),getpass.getpass('Tapo password (hidden): ')]
        if not all(auth):raise SystemExit('Missing credentials.')
    for row in mapped.values():
        print('Checking',row['name'],flush=True)
        await asyncio.wait_for(operate(row,auth),timeout=10)
    tmp=folder/'switches.tmp'
    tmp.write_text(json.dumps(dict(auth=auth,devices=mapped)))
    tmp.chmod(0o600)
    tmp.replace(path)
    print('Verified configured local switches. No lighting commands sent.')

if __name__=='__main__':
    try:asyncio.run(setup())
    except Exception as exc:raise SystemExit('Switch verification stopped: '+type(exc).__name__)
