import unittest,json
from unittest.mock import patch
from datetime import datetime,timedelta
import api
class Pilot(unittest.TestCase):
    @patch('api.read')
    def test_removed_route(self,read):
        from unittest.mock import Mock
        handler = Mock(command='POST', path='/pilot/head-lamp/on',
                       headers={'Origin': api.CONTROL_ORIGIN})
        with patch.object(api,'admin',return_value=True), patch.object(api.Path,'read_text',return_value='{}'):
            api.Handler.serve(handler)
        handler.send.assert_called_once_with(403,{})
        read.assert_not_called()

    @patch('api.read')
    def test_access(self,read):
        self.assertFalse(api.admin(''))
        read.assert_not_called()
        read.return_value=b'[]'
        self.assertFalse(api.admin('Bearer '+'a'*80))
        read.return_value=b'[{"approved":true}]'
        self.assertTrue(api.admin('Bearer '+'a'*80))
    @patch('api.read')
    def test_admin_requires_one_explicit_approval(self, read):
        token = 'Bearer ' + 'a' * 80
        for result in (None, {}, [None], [{}], [{'approved': False}], [{'approved': 1}],
                       [{'approved': 'true'}], [{'approved': True, 'extra': 0}],
                       [{'approved': True}, {'approved': True}]):
            with self.subTest(result=result):
                read.return_value = json.dumps(result).encode()
                self.assertFalse(api.admin(token))
        read.assert_called_with('http://rest:3000/profiles?select=approved',
                                {'Authorization': token, 'Accept-Profile': 'cottage_review'})

    @patch('api.read')
    def test_no_device_config_access_without_approval(self, read):
        from unittest.mock import Mock
        handler = Mock(command='POST', path='/pilot/head-lamp/on',
                       headers={'Authorization': 'Bearer ' + 'a' * 80,
                                'Origin': 'http://localhost:8787'})
        handler.serve = lambda: api.Handler.serve(handler)
        with patch.object(api.Path, 'read_text') as config:
            read.return_value = b'[]'
            api.Handler.do_POST(handler)
            handler.send.assert_called_once_with(403, {})
            handler.send.reset_mock()
            read.side_effect = TimeoutError()
            api.Handler.do_POST(handler)
            handler.send.assert_called_once_with(502, {'error': 'Service unavailable'})
            config.assert_not_called()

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
    @patch('api.read')
    def test_empty_bus_response(self, read):
        key = ('bus','59','126')
        errors = [{'msg':'No arrival times'}]
        read.return_value = json.dumps({'bustime-response':{'error':errors}})
        self.assertEqual(api.predictions(key, {'bus':'fake'})['arrivals'], [])
        errors.append({'msg':'Unexpected private provider text'})
        read.return_value = json.dumps({'bustime-response':{'error':errors}})
        with self.assertRaisesRegex(api.FeedError, '^bus provider error$'):
            api.predictions(key, {'bus':'fake'})

    @patch('api.read')
    def test_only_fresh_predictions_survive(self, read):
        key = ('bus','59','126')
        self.enterContext(patch.dict(api.DIRECTIONS, {key:'eastbound'}))
        now = datetime(2026, 1, 6, 12, tzinfo=api.ZoneInfo('America/Chicago'))
        self.enterContext(patch('api.time.time', return_value=now.timestamp()))
        good = dict(rtdir='Eastbound', des='Loop', prdtm='20260106 12:05', tmstmp='20260106 12:00')
        for stamp, reason in [('20260106 11:56', 'freshness'), ('20260106 12:02', 'freshness'),
                              ('bad', 'invalid prediction timestamp')]:
            with self.subTest(stamp=stamp):
                bad = dict(good, tmstmp=stamp)
                read.return_value = json.dumps({'bustime-response':{'prd':[bad,good,bad]}})
                arrivals = api.predictions(key, {'bus':'fake'})['arrivals']
                self.assertEqual([item['minutesAway'] for item in arrivals], [5])
                read.return_value = json.dumps({'bustime-response':{'prd':[bad]}})
                with self.assertRaisesRegex(api.FeedError, reason):
                    api.predictions(key, {'bus':'fake'})

if __name__=='__main__':unittest.main()
