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
            enroll = runpy.run_path(str(hp / 'smartlife/enroll.py'))
            self.identify = enroll['identify']
            self.verify = enroll['verify_switch']
            self.locate = enroll['locate']
            self.assignment = enroll['check_assignment']
        self.row = dict(ip='10.20.30.18', id='outlet', key='X'*16, version='3.4', dp='1')
        self.plug = Mock()

    def discovery(self, scans):
        def scan(addresses):
            self.assertEqual(addresses, {})
            results, devices = scans.pop(0)
            addresses.update(results)
            return devices
        mapping = dict(id='target', version='3.3', name='Sample Lamp', method='Virtual ID')
        with patch.dict(self.locate.__globals__, main=scan), patch('builtins.print'):
            return self.locate(mapping, 'Sample Lamp')

    def test_direct_address(self):
        row = dict(id='target', version='3.3', name='Sample Lamp', method='Virtual ID')
        with patch.dict(self.locate.__globals__, main=Mock(side_effect=AssertionError)):
            self.assertEqual(self.locate(row, 'Sample Lamp', self.row['ip']), self.row['ip'])
            for bad in ('host', '::1', '10.20.30.0', '10.20.30.255', '10.20.30.5', '10.20.31.18'):
                with self.assertRaises(SystemExit):
                    self.locate(row, 'Sample Lamp', bad)
            with self.assertRaises(SystemExit):
                self.locate(row, 'Second', self.row['ip'])

    def test_enrollment_conflicts_before_key(self):
        rows = {'one': self.row}
        self.assignment(rows, 'one', 'outlet', '10.20.30.19')
        for uid, ident, ip in [('one', 'other', self.row['ip']), ('two', 'other', self.row['ip']),
                               ('two', 'outlet', '10.20.30.19')]:
            with self.assertRaises(SystemExit):
                self.assignment(rows, uid, ident, ip)

    def test_intermittent_discovery(self):
        scans = [({'a': {'other'}}, {'other': '3.3'}),
                 ({'b': {'target'}}, {'target': 'unknown'}),
                 ({'c': {'target'}}, {'target': '3.3'})]
        self.assertEqual(self.discovery(scans), 'c')
        self.assertFalse(scans)

    def test_missing_plug_stops_after_three_scans(self):
        scans = [({}, {})] * 4
        with self.assertRaisesRegex(SystemExit, 'not verified after 3 scans'):
            self.discovery(scans)
        self.assertEqual(len(scans), 1)

    def test_conflicting_identity_or_protocol_stops(self):
        for addresses, version, message in [
                ({'a': {'target', 'other'}}, '3.3', 'Conflicting'),
                ({'a': {'target'}, 'b': {'target'}}, '3.3', 'Conflicting'),
                ({'a': {'target'}}, '3.4', 'protocol changed')]:
            scans = [(addresses, {'target': version}), ({}, {})]
            with self.assertRaisesRegex(SystemExit, message):
                self.discovery(scans)
            self.assertEqual(len(scans), 1)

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

    def simulate(self, replies):
        plugs = []
        def connect(_):
            plug = Mock()
            plug.status.side_effect = [replies[len(plugs)]]
            plugs.append(plug)
            return plug
        with patch.dict(self.verify.__globals__, connect=connect), patch('time.sleep'), patch('builtins.input'):
            try:
                return self.verify(self.row, 'Sample Lamp')
            finally:
                for plug in plugs:
                    plug.close.assert_called_once()
                    plug.status.assert_called_once()
                    plug.set_value.assert_not_called()

    def test_enroll_reconnect_after_toggle(self):
        on, off = {'dps': {'1': True}}, {'dps': {'1': False}}
        self.assertEqual(self.simulate([on, TimeoutError(), on, off, off, on]), '1')

    def test_enroll_reports_phase_without_leaking_response(self):
        on = {'dps': {'1': True}}
        with self.assertRaises(SystemExit) as error:
            self.simulate([on] + [{'Err': '914', 'Error': self.row['key']}] * 4)
        self.assertIn('toggle read failed', str(error.exception))
        self.assertIn('914', str(error.exception))
        self.assertNotIn(self.row['key'], str(error.exception))

    def test_enroll_identity_mismatch_stops_immediately(self):
        with self.assertRaisesRegex(SystemExit, 'identity mismatch'):
            self.simulate([{'dps': {'1': False}}, {'devId': 'wrong', 'dps': {'1': True}}])

    def test_enroll_fails_without_restoration(self):
        on, off = {'dps': {'1': True}}, {'dps': {'1': False}}
        with self.assertRaisesRegex(SystemExit, 'restore read failed'):
            self.simulate([on] + [off] * 5)
        with self.assertRaisesRegex(SystemExit, 'no change observed'):
            self.simulate([on] * 5)

    def test_migration(self):
        ids = list(self.cfg['lamps'].values())
        lamps = {self.uid: self.row}
        hooks = {uid: {'on': 'a', 'off': 'b'} for uid in ids}
        previous = dict(bus='', rail='', **hooks[self.uid])
        switches = {self.cfg['switches'][0]['id']: {}}
        matches = {uid: dict(id='outlet', version='3.4', name=name, method='Virtual ID')
                   for name, uid in self.cfg['lamps'].items()}
        args = previous, switches, matches
        self.assertEqual(self.routes('enrolled', lamps, *args),
                         dict(bus='', rail='', local_lamps=lamps))
        self.assertEqual(self.routes('enrolled', {}, *args)['local_lamps'], {})
        for mode in ('legacy', 'mixed', 'local'):
            with self.assertRaises(ValueError):
                self.routes(mode, lamps, *args)
        lamps[ids[1]] = dict(self.row, ip='10.20.30.19', id='other')
        with self.assertRaises(ValueError):
            self.routes('local', lamps, *args)
        matches[ids[1]]['id'] = 'other'
        self.assertEqual(self.routes('local', lamps, *args)['local_lamps'], lamps)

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
