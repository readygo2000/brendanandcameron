import unittest,json
from unittest.mock import patch
from datetime import datetime,timedelta
import api
class Pilot(unittest.TestCase):
    @patch('api.read')
    def test_lamp(self,read):
        url='https://maker.ifttt.com/trigger/fake/with/key/test'
        for suffix in ('?x=1','/other'):
            with self.assertRaises(ValueError):api.command('on',{'on':url+suffix})
        read.assert_not_called()
        self.assertEqual(api.command('on',{'on':url}),200)
        read.assert_called_once_with(url)
        self.assertEqual(api.command('on',{'on':url}),429)
    @patch('api.read')
    def test_access(self,read):
        self.assertFalse(api.admin(''))
        read.assert_not_called()
        read.return_value=b'[]'
        self.assertFalse(api.admin('Bearer '+'a'*80))
        read.return_value=b'[{"approved":true}]'
        self.assertTrue(api.admin('Bearer '+'a'*80))
    @patch('api.read')
    def test_transit(self,read):
        now=datetime.now(api.ZoneInfo('America/Chicago'))
        future=now+timedelta(minutes=6)
        rail=('rail','30092','Blue')
        bus=('bus','59','126')
        self.enterContext(patch.dict(api.DIRECTIONS,{bus:'eastbound'}))
        creds={'bus':'fake','rail':'fake'}
        r=dict(isSch='0',arrT=future.isoformat(),prdt=now.isoformat(),destNm='Terminal')
        read.return_value=json.dumps(dict(ctatt=dict(errCd='0',eta=[r,dict(r,isSch='1'),dict(r,isFlt='1')])))
        self.assertEqual([i['minutesAway'] for i in api.predictions(rail,creds)['arrivals']],[6])
        b=dict(rtdir='Eastbound',des='Loop',prdtm=future.strftime('%Y%m%d %H:%M:%S'),tmstmp=now.strftime('%Y%m%d %H:%M:%S'))
        read.return_value=json.dumps({'bustime-response':{'prd':[b,dict(b,rtdir='Westbound')]}})
        self.assertEqual([i['minutesAway'] for i in api.predictions(bus,creds)['arrivals']],[6])
        read.return_value=b'{"bustime-response":{"error":[{"msg":"Invalid key"}]}}'
        with self.assertRaises(ValueError):api.predictions(bus,creds)
        read.return_value=b'{"bustime-response":{"error":[{"msg":"No service scheduled"}]}}'
        self.assertEqual(api.predictions(bus,creds)['arrivals'],[])
if __name__=='__main__':unittest.main()
