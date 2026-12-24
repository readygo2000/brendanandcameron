"""Exercise the rendered driver, setup and HTTP handler without hardware."""
import json
import runpy
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch, Mock

import preview


class Lamps(unittest.TestCase):
    def setUp(self):
        self.cfg = json.loads((preview.ROOT / 'household.example.json').read_text())
        self.uid = next(iter(self.cfg['lamps'].values()))
        self.cfg['lamps']['Second'] = '00000000-0000-0000-0000-000000000003'
        self.cfg['snapshot']['counts']['devices'] += 1
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        preview.render(root, self.cfg, offline=True)
        hp = root / 'hp'
        self.driver = SimpleNamespace(**runpy.run_path(str(hp / 'lights/local_lamp.py')))
        self.api = runpy.run_path(str(hp / 'pilot/api.py'))
        with patch.dict(sys.modules, local_lamp=self.driver, discover=SimpleNamespace(main=Mock())):
            self.routes = runpy.run_path(str(hp / 'lights/configure.py'))['routes']
            self.identify = runpy.run_path(str(hp / 'smartlife/enroll.py'))['identify']
        self.row = dict(ip='10.20.30.18', id='outlet', key='X'*16, version='3.4', dp='1')
        self.plug = Mock()

    def operate(self, *reads, action='on'):
        self.plug.status.side_effect = reads
        control = self.driver.control
        with patch.dict(control.__globals__, connect=Mock(return_value=self.plug)), patch('time.sleep'):
            return control(self.row, action)

    def test_confirmed(self):
        for state in (True, False):
            self.plug.reset_mock()
            self.assertTrue(self.operate({'dps': {'1': not state}}, {'dps': {'1': state}},
                                         action='on' if state else 'off'))
            self.plug.set_value.assert_called_once_with(1, state)
            self.plug.close.assert_called_once()

    def test_already_on(self):
        self.assertTrue(self.operate({'dps': {'1': True}}))
        self.plug.set_value.assert_not_called()

    def test_bad_status_or_wrong_device(self):
        for reply in ({'dps': {'1': 1}}, {'dps': {'2': False}}, TimeoutError(),
                      {'dps': {'1': False}, 'devId': 'different'}, {'Err': '914'}):
            self.assertFalse(self.operate(reply))
        self.plug.set_value.assert_not_called()

    def test_unconfirmed(self):
        self.assertFalse(self.operate(*[{'dps': {'1': False}}]*3))
        self.plug.set_value.assert_called_once()

    def test_bad_network_and_command(self):
        self.assertFalse(self.operate(action='50'))
        self.row['ip'] = '10.9.8.7'
        self.assertFalse(self.operate())
        self.plug.status.assert_not_called()

    def test_identify(self):
        a, b = {'1': False, '2': True}, {'1': True, '2': True}
        self.assertEqual(self.identify(a, b, a), '1')
        for changed, restored in ((a, a), (b, b), ({'1': True, '2': False}, a)):
            with self.assertRaises(ValueError):
                self.identify(a, changed, restored)

    def test_migration(self):
        ids = list(self.cfg['lamps'].values())
        lamps = {self.uid: self.row}
        hooks = {uid: {'on': 'a', 'off': 'b'} for uid in ids}
        previous = dict(bus='', rail='', **hooks[self.uid])
        switches = {self.cfg['switches'][0]['id']: {}}
        matches = {uid: dict(id='outlet', version='3.4', name=name, method='Virtual ID')
                   for name, uid in self.cfg['lamps'].items()}
        args = previous, switches, matches
        mixed = self.routes('mixed', lamps, hooks, *args)
        self.assertEqual(list(mixed['lights']), ids[1:])
        with self.assertRaises(ValueError):
            self.routes('local', lamps, {}, *args)
        with self.assertRaises(ValueError):
            self.routes('legacy', lamps, hooks, *args)
        lamps[ids[1]] = dict(self.row, ip='10.20.30.19', id='other')
        with self.assertRaises(ValueError):
            self.routes('local', lamps, {}, *args)
        matches[ids[1]]['id'] = 'other'
        self.assertEqual(self.routes('local', lamps, {}, *args)['lights'], {})

    def test_no_cloud_retry(self):
        serve = self.api['Handler'].serve
        handler = Mock(command='POST', headers={'Origin': 'http://localhost:8787'})
        handler.path = '/pilot/lights/' + self.uid + '/off'
        config = {'local_lamps': {self.uid: self.row}, 'lights': {self.uid: {'off': 'stale'}}}
        cloud, local = Mock(), Mock(return_value=False)
        with patch.dict(serve.__globals__, admin=lambda _: True, command=cloud), \
                patch.object(Path, 'read_text', return_value=json.dumps(config)), \
                patch.dict(sys.modules, local_lamp=SimpleNamespace(control=local)):
            serve(handler)
            handler.send.assert_called_once_with(502, {'accepted': False, 'confirmed': False})
            local.assert_called_once_with(self.row, 'off')
            cloud.assert_not_called()


if __name__ == '__main__':
    unittest.main()
