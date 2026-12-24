"""Match only user-selected lamps. No keys, polling, or device commands."""
import getpass,json,os,re,sys
from pathlib import Path
from discover import main

LAMPS=__CC_LAMPS__

def match(devices,addresses,ask,folder):
    complete=folder/'lamps.json'
    partial=folder/'candidates.json'
    if complete.exists():
        print('Complete mapping already saved. No changes.')
        return
    result=json.loads(partial.read_text()) if partial.exists() else {}
    for name,uuid in LAMPS.items():
        if uuid in result:
            print(name,'previously saved.');continue
        while True:
            entry=ask(name+' — last 6 Virtual ID characters or confirmed local IP (hidden, Enter skips): ').strip().lower()
            if not entry:break
            if '.' in entry:
                ids=list(addresses.get(entry,set()))
                method='local IP'
            elif re.fullmatch('[a-z0-9]{6}',entry):
                ids=[k for k in devices if isinstance(k,str) and k.lower().endswith(entry)]
                method='Virtual ID'
            else:
                print('Enter six letters or digits, a local IP, or Enter to skip.')
                continue
            if len(ids)!=1:
                print('Multiple devices match.' if ids else 'No device matched in this scan.')
                continue
            prior=next((v['name'] for v in result.values() if v['id']==ids[0]),None)
            if prior:
                print('Already matched to',prior)
                continue
            result[uuid]=dict(name=name,id=ids[0],version=devices[ids[0]],method=method)
            tmp=partial.with_suffix('.tmp')
            tmp.write_text(json.dumps(result))
            tmp.replace(partial)
            print(name,'candidate saved by',method)
            break
    print('Saved candidates:',len(result),'of',len(LAMPS),'. No controls sent.')
    if set(result)==set(LAMPS.values()) and all(v['method']=='Virtual ID' for v in result.values()):
        partial.replace(complete)
    elif any(v['method']=='local IP' for v in result.values()):
        print('IP candidates need identity verification before control.')

if __name__=='__main__':
    os.umask(0o077)
    if not sys.stdin.isatty():sys.exit('Terminal required.')
    addresses={}
    devices=main(addresses)
    if not devices:sys.exit('No devices detected.')
    match(devices,addresses,getpass.getpass,Path('/output'))
