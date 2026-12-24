"""One-time Smart Life discovery. No account, control, or persistent inventory."""
import contextlib, inspect, io, ipaddress, logging, re, sys
from collections import Counter

def summarize(records,network,addresses=None):
    unique={}
    for key, row in records.items():
        if not isinstance(row,dict):continue
        try:address=ipaddress.ip_address(row.get('ip') or key)
        except (ValueError,TypeError):continue
        if address not in network:continue
        version=str(row.get('version',''))
        ident=row.get('gwId') or row.get('id') or address
        if addresses is not None and isinstance(ident,str):
            addresses.setdefault(str(address),set()).add(ident)
        unique[ident]=version if re.fullmatch(r'3\.[0-9]',version) else 'unknown'
    counts=Counter(unique.values())
    print('Smart Life discovery complete')
    print('Tuya devices detected:',len(unique))
    for version,count in sorted(counts.items()):print('Protocol',version,'—',count)
    print('Names and lamp assignments still need verification. No controls sent.')

    return unique

def main(addresses=None):
    from tinytuya import scanner
    logging.disable(logging.CRITICAL)
    network=ipaddress.ip_interface(sys.argv[1]).network
    if not network.is_private or not 20<=network.prefixlen<=30:raise ValueError()
    options={'verbose':False,'poll':False,'forcescan':False,'scantime':20,'discover':True,'assume_yes':False,'byID':False,'snapshot':False}
    params=inspect.signature(scanner.devices).parameters
    if 'poll' not in params:
        sys.exit('Discovery interface changed. Parameters: '+', '.join(params))
    print('Looking for Smart Life devices on the HP network for about 20 seconds…')
    with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
        records=scanner.devices(**{k:v for k,v in options.items() if k in params})
    return summarize(records,network,addresses)

if __name__=='__main__':
    try:main()
    except Exception as exc:sys.exit('Discovery could not complete: '+type(exc).__name__)
