import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from retire_webhooks import clean


@patch('builtins.print')
class Cleanup(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.pilot = self.root/'pilot/config.json'
        self.lights = self.root/'lights/config.json'
        self.keys = dict(bus='bus', rail='rail')
        self.local = dict(local_lamps={'example': {'dp': 1}})
        urls = dict(on='https://maker.ifttt.com/trigger/example', off='https://maker.ifttt.com/trigger/test')
        for path, fields in [(self.pilot, urls), (self.lights, dict(lights={'example':urls}, **self.local))]:
            path.parent.mkdir()
            path.write_text(json.dumps(dict(self.keys, **fields)))
            path.chmod(0o600)

    def test_cleanup(self, output):
        clean(self.root)
        self.assertIn('on', json.loads(self.pilot.read_text()))
        clean(self.root, True)
        clean(self.root, True)
        self.assertEqual(json.loads(self.pilot.read_text()), self.keys)
        self.assertEqual(json.loads(self.lights.read_text()), dict(self.keys, **self.local))
        self.assertEqual(self.lights.stat().st_mode & 0o777, 0o600)

    def test_reject_unknown_action_before_writes(self, output):
        original = self.pilot.read_bytes()
        self.lights.write_text(self.lights.read_text().replace('maker.ifttt.com', 'example.invalid'))
        with self.assertRaises(ValueError):
            clean(self.root, True)
        self.assertEqual(self.pilot.read_bytes(), original)

    def test_reject_symlink(self, output):
        self.lights.unlink()
        self.lights.symlink_to(self.pilot)
        with self.assertRaises(ValueError):
            clean(self.root, True)
