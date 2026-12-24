"""One read-only check of the __CC_PROBE__. Never persist credentials."""
import contextlib, getpass, io, json, sys, warnings
from pathlib import Path
from discover import main

FLOOR='__CC_PROBE_ID__'

def target(row,devices,addresses):
    if row.get('name')!='__CC_PROBE__' or row.get('method')!='Virtual ID':
        raise SystemExit('No verified __CC_PROBE__ ID mapping.')
    ident=row['id']
    ips=[ip for ip,ids in addresses.items() if ident in ids]
    if len(ips)!=1 or addresses[ips[0]]!={ident}:
        raise SystemExit('No unique __CC_PROBE__ address found. Check plug power and retry.')
    version=devices.get(ident)
    if version not in ('3.3','3.4') or version!=row['version']:
        raise SystemExit('__CC_PROBE__ protocol missing or changed. Stopping.')
    return ident,ips[0],float(version)

def read_status(outlet,info,key):
    ident,ip,version=info
    if len(key.encode())!=16:raise SystemExit('Expected 16 bytes. Copy only the local_key value without quotation marks.')
    with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
        plug=outlet(ident,ip,key)
        try:
            plug.set_version(version)
            plug.set_socketTimeout(4)
            plug.set_socketRetryLimit(1)
            reply=plug.status()
        finally:
            with contextlib.suppress(Exception):plug.close()
    if not isinstance(reply,dict) or not isinstance(reply.get('dps'),dict) or not reply['dps']:
        code=str(reply.get('Err','')) if isinstance(reply,dict) else ''
        raise SystemExit('__CC_PROBE__ status unavailable.'+(' Tuya error '+code if code.isdigit() else ''))
    points=reply['dps']
    print('__CC_PROBE__ local status received. Protocol',version)
    switches=[str(k)+'='+('ON' if v else 'OFF') for k,v in points.items() if str(k).isdigit() and isinstance(v,bool)]
    print('Boolean data points:',', '.join(switches) or 'none')
    print('No switching commands sent. Key not saved.')

def run():
    import tinytuya
    if not sys.stdin.isatty():raise SystemExit('Interactive Terminal required.')
    row=json.loads(Path('/lamps.json').read_text())[FLOOR]
    addresses={}
    info=target(row,main(addresses),addresses)
    warnings.simplefilter('error',getpass.GetPassWarning)
    key=getpass.getpass('__CC_PROBE__ local_key (hidden): ')
    read_status(tinytuya.OutletDevice,info,key)

if __name__=='__main__':
    try:run()
    except Exception as exc:sys.exit('__CC_PROBE__ check failed: '+type(exc).__name__)
