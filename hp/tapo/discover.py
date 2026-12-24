"""Read-only inventory by default, with an opt-in __CC_TEST_SWITCH__ test."""
import asyncio, getpass, ipaddress, json, logging, os, re, sys
from pathlib import Path
from collections import Counter
from contextlib import suppress

def clean(value):
    return ''.join(c for c in str(value or '') if c.isprintable())[:90].strip()

def name_key(value):
    return re.sub('[^a-z0-9]', '', re.sub(r'^s5\d\d[a-z]*\b\s*', '', value.lower()))

def classify(records, expected):
    counts=Counter(name_key(r['name']) for r in records)
    assigned=set()
    for row in records:
        key=name_key(row['name'])
        choices=[e for e in expected if name_key(e['name'])==key]
        row['candidate']=None
        if key and len(choices)==1 and counts[key]==1 and choices[0]['dimmer']==row['dimmer']:
            row['candidate']=choices[0]['id']
            assigned.add(row['candidate'])
    return [e['name'] for e in expected if e['id'] not in assigned]

def model_of(dev):
    try:return clean(dev.model).split('(')[0].strip().upper()
    except Exception:return ''

SWITCHES={'S500','S500D','S505','S505D','S515','S515D'}

def unsupported_label(exc):
    info=getattr(exc,'discovery_result',None) or {}
    model=clean(info.get('device_model') or info.get('model') or info.get('device_type')) if isinstance(info,dict) else ''
    if not re.fullmatch(r'[A-Za-z0-9(). _-]{1,40}',model):model='unknown'
    return f'{model} ({type(exc).__name__})'

async def inventory(found, network, authentication_error):
    rows=[]
    failures=0
    for ip,device in found.items():
        model=model_of(device)
        if ipaddress.ip_address(ip) not in network or model not in SWITCHES:
            continue
        try:
            await asyncio.wait_for(device.update(),timeout=15)
            brightness=device.features.get('brightness')
            row=dict(model=model,ip=ip,device_id=device.device_id,name=clean(device.alias),
                     dimmer=brightness is not None,level=brightness.value if brightness is not None else None,
                     on=device.is_on)
            if not row['device_id']:raise ValueError()
            rows.append(row)
        except authentication_error:
            raise SystemExit('Tapo authentication was rejected. Stopped before trying more switches. Do not send your password.')
        except Exception as exc:
            failures+=1
            print(model,'could not read status:',type(exc).__name__)
    return rows, failures

def save_inventory(folder,rows,expected):
    path=folder/'inventory.json'
    history=folder/'seen.json'
    seen=json.loads(history.read_text()) if history.exists() else {}
    for row in (json.loads(path.read_text()) if path.exists() else []) + rows:
        seen[row['device_id']]={k:row[k] for k in ('name','model','dimmer')}
    seen={k:v for k,v in seen.items() if name_key(v["name"]) in {name_key(e["name"]) for e in expected}}
    known=list(seen.values())
    missing=classify(known,expected)
    previous=[r['name'] for key,r in seen.items() if r['candidate'] and
              key not in {x['device_id'] for x in rows}]
    print('Unique matches across saved scans:',len(expected)-len(missing),'of',len(expected))
    if previous:print('Previously matched, no current reading:',', '.join(previous))
    for file,data in ((history,seen),(path,rows)):
        tmp=file.with_suffix('.tmp')
        tmp.write_text(json.dumps(data,indent=2))
        tmp.replace(file)

async def test_switch(found,rows,previous):
    matches=[r for r in rows if r['candidate'] and r['name']=='__CC_TEST_SWITCH__' and r['model']=='S500D']
    if len(matches)!=1 or previous.get(matches[0]['device_id'],{}).get('candidate')!=matches[0]['candidate']:
        print('__CC_TEST_SWITCH__ identity not confirmed across scans. Test skipped.')
        return
    row=matches[0]
    device=found[row['ip']]
    if row['on'] is not False:
        print('__CC_TEST_SWITCH__ must be off first. Test skipped.')
        return
    if input('Type TEST to turn __CC_TEST_SWITCH__ on for 5 seconds and then off, or Enter to skip: ').strip()!='TEST':
        print('Test skipped.')
        return
    await device.update()
    if device.is_on is not False or device.device_id!=row['device_id'] or device.alias!='__CC_TEST_SWITCH__':
        print('Switch or status changed. Test skipped.')
        return
    print('Starting local test. Keep Terminal open until OFF is confirmed.')
    try:
        await device.turn_on()
        await asyncio.sleep(2)
        await device.update()
        print('ON confirmed by switch' if device.is_on is True else 'ON not confirmed')
        await asyncio.sleep(3)
    finally:
        try:
            await device.turn_off()
            await asyncio.sleep(2)
            await device.update()
            if device.is_on is not False:raise RuntimeError()
            print('OFF confirmed by switch')
        except Exception:
            raise SystemExit('OFF not confirmed. Check __CC_TEST_SWITCH__ in Tapo or at the wall.')

async def run():
    from kasa import Discover, Credentials
    from kasa.exceptions import AuthenticationError
    logging.disable(logging.CRITICAL)
    if not sys.stdin.isatty():raise SystemExit('An interactive Terminal is required.')
    os.umask(0o077)
    expected=json.loads(Path('expected.json').read_text())
    network=ipaddress.ip_interface(sys.argv[1]).network
    if not network.is_private or not 20<=network.prefixlen<=30:raise SystemExit('Unexpected network.')
    email=input('TP-Link ID (email): ').strip()
    pwd=getpass.getpass('Tapo account password (hidden): ')
    if not email or not pwd:raise SystemExit('Missing TP-Link credentials.')
    pilot=sys.argv[2:]==['test-switch']
    targets=[str(network.broadcast_address),'255.255.255.255']
    print('Listening for TP-Link devices on your home network…')
    unsupported={}
    found={}
    async def unknown(exc):
        unsupported[getattr(exc,'host',None) or len(unsupported)]=unsupported_label(exc)
    try:
        for target in targets:
            if found:print('Checking for additional switches…')
            batch=await Discover.discover(target=target,credentials=Credentials(email,pwd),
                                          discovery_timeout=7,timeout=5,on_unsupported=unknown)
            for ip,device in batch.items():
                if ip in found:
                    with suppress(Exception):await device.disconnect()
                else:found[ip]=device
            if sum(model_of(d) in SWITCHES for d in found.values())>len(expected):break
        for ip in found:unsupported.pop(ip,None)
        print('Discovery responses:',len(found),'supported by library,',len(unsupported),'unrecognized.')
        if unsupported:
            print('Unrecognized models:',', '.join(f'{k} x{v}' for k,v in Counter(unsupported.values()).items()))
        print('Advertised models:',', '.join(f'{k or "unknown"} x{v}' for k,v in Counter(map(model_of,found.values())).items()) or 'none')
        rows,failures=await inventory(found,network,AuthenticationError)
        report(rows,failures,expected)
        if pilot:
            previous=json.loads(Path('/output/seen.json').read_text()) if Path('/output/seen.json').exists() else {}
            save_inventory(Path('/output'),rows,expected)
            await test_switch(found,rows,previous)
        else:
            save_inventory(Path('/output'),rows,expected)
            print('No device commands sent.')
        print('No credentials saved.')
    finally:
        for d in found.values():
            with suppress(Exception):await d.disconnect()

def report(rows,failures,expected):
    rows[:]=[r for r in rows if name_key(r["name"]) in {name_key(e["name"]) for e in expected}]
    missing=classify(rows,expected)
    print('--- Switch summary ---')
    for r in sorted(rows,key=lambda r:r['name']):
        state='off' if r['on'] is False else 'on' if r['on'] else 'unknown'
        if r['on'] and r['level'] is not None:state+=f" {r['level']}%"
        print(r['model'],r['name'] or '(unnamed)',state,'|', 'name match' if r['candidate'] else 'check mapping')
    print('Read:',len(rows),'| Name matches:',len(expected)-len(missing),'of',len(expected),'| Read errors:',failures)
    if missing:print('Unmatched Cottage Control lights:',', '.join(missing))
if __name__=='__main__':
    try:asyncio.run(run())
    except Exception as exc:sys.exit('Discovery failed: '+type(exc).__name__)
