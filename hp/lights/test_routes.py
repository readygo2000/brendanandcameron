import sys,json
from types import SimpleNamespace
from pathlib import Path
from unittest.mock import patch,Mock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'pilot'))
import api
# Never load the real webhooks, local credentials or network drivers in tests.
from uuid import UUID
devices={str(UUID(int=i)):dict(dimmer=i!=9) for i in range(1,10)}
lamps=[str(UUID(int=i)) for i in range(10,14)]
data={did:{action:f'https://maker.ifttt.com/trigger/test{i}{action}/with/key/test'
           for action in ('on','off')} for i,did in enumerate(lamps)}
def config(path):
    if path.name=='pilot.json':return json.dumps({'lights':data})
    if path.name=='switches.json':return json.dumps({'devices':devices,'auth':[]})
    raise AssertionError('Unexpected configuration lookup')
control=Mock(return_value=True)
h=Mock()
h.headers={'Origin':'http://localhost:8787','Authorization':'Bearer '+'a'*40}
h.command='POST'
with patch.object(api,'ALLOWED_LIGHTS',set(devices)|set(lamps)),patch.object(api,'read',return_value=b'') as fetch,patch.object(api,'admin',return_value=True) as auth,patch.object(Path,'read_text',config),patch.object(Path,'is_file',return_value=True),patch.dict(sys.modules,{'local_switch':SimpleNamespace(control=control)}):
    for did,group in data.items():
        for action,url in group.items():
            h.path='/pilot/lights/'+did+'/'+action
            api.Handler.serve(h)
            if h.send.call_args.args[0]!=200 or fetch.call_args.args!=(url,):raise RuntimeError('Routing mismatch')
    assert fetch.call_count==8
    for did,row in devices.items():
        for action in (['off','25','50','75','100'] if row['dimmer'] else ['on','off']):
            h.path=f'/pilot/lights/{did}/{action}'
            api.Handler.serve(h)
            control.assert_called_with(row,[],action)
            h.send.assert_called_with(200,{'accepted':True,'confirmed':True})
    assert control.call_count==42 and fetch.call_count==8
    control.return_value=False
    api.Handler.serve(h)
    h.send.assert_called_with(502,{'accepted':False,'confirmed':False})
    valid=h.path
    for path in [valid.rsplit('/',1)[0]+'/close','/pilot/lights/00000000-0000-0000-0000-000000000000/on','/pilot/lights/garage/open']:
        h.path=path
        api.Handler.serve(h)
        assert h.send.call_args.args[0]==403
    h.path=valid
    h.command='GET'
    api.Handler.serve(h)
    assert h.send.call_args.args[0]==403
    h.command='POST'
    h.headers['Origin']='http://example.invalid'
    api.Handler.serve(h)
    assert h.send.call_args.args[0]==403
    auth.return_value=False
    fetch.return_value=b'[]'
    h.headers['Origin']='http://localhost:8787'
    api.Handler.serve(h)
    assert h.send.call_args.args[0]==403
    # An authenticated non-owner must have a matching membership row.
    assert fetch.call_count==9 and 'member_switches?' in fetch.call_args.args[0]
    assert control.call_count==43
    control.return_value=True
    target=valid.split('/')[3]
    fetch.return_value=json.dumps([{'id':target}]).encode()
    api.Handler.serve(h)
    h.send.assert_called_with(200,{'accepted':True,'confirmed':True})
    assert control.call_count==44
    with patch.object(api,'command') as webhook:
        for lamp in lamps:
            h.path=f'/pilot/lights/{lamp}/on'
            fetch.return_value=json.dumps([{'id':lamp}]).encode()
            api.Handler.serve(h)
            h.send.assert_called_with(403,{})
        webhook.assert_not_called()
    h.headers.pop('Authorization')
    h.path=valid
    api.Handler.serve(h)
    h.send.assert_called_with(403,{})
    assert control.call_count==44
print('8 lamp and 42 Tapo routes, failed confirmation and denial checks passed')
