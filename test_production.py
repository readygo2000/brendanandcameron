"""Offline first-install checks with synthetic credentials and no Docker or SSH."""
import base64
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

import production


class Install(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        profile = json.loads(Path('household.example.json').read_text())
        self.host = profile['host']
        self.release = self.root/'live.ABC12345'
        production.prepare(self.root/'fixture', profile, 'example.org').rename(self.release)
        (self.root/'hp').mkdir()
        self.release = self.release.rename(self.root/'hp'/self.release.name)
        self.hp = self.release.parent
        (self.root/'.private-preview').touch()
        (self.hp/'google').mkdir()
        (self.hp/'google/client.env').write_text('TEST_GOOGLE_ID=test.apps.googleusercontent.com\nTEST_GOOGLE_SECRET=private-test\n')
        (self.hp/'lights').mkdir()
        (self.hp/'lights/config.json').write_text(json.dumps(dict(bus='bus-test',rail='rail-test',lights='excluded')))
        ids = production.preview.settings(profile,offline=True)['SWITCH_IDS']
        (self.hp/'lights/switches.json').write_text(json.dumps(dict(auth=['private-test'],devices=dict.fromkeys(ids))))
        (self.release/'site/assets').mkdir(parents=True)
        self.js = self.release/'site/assets/test.js'
        self.js.write_text('https://example.org manage_guest COTTAGE_STAGE_ANON_PLACEHOLDER')
        self.key('anon')

    def key(self,role):
        payload = base64.urlsafe_b64encode(json.dumps(dict(role=role)).encode()).decode().rstrip('=')
        (self.hp/'.env').write_text('ANON_KEY=a.'+payload+'.c')

    def configure(self):
        return subprocess.run(['python3','-B',str(self.release/'configure.py'),self.release.name,'example.org'],
                              cwd=self.hp,capture_output=True).returncode

    def test_private(self):
        self.assertEqual(self.configure(),0)
        private = self.release/'private'
        self.assertEqual(set(json.loads((private/'cta.json').read_text())),{'bus','rail'})
        for path in private.iterdir():
            self.assertEqual(path.stat().st_mode & 0o077,0)
        self.assertNotIn('private-test',self.js.read_text())
        self.assertNotIn('PLACEHOLDER',self.js.read_text())

    def test_reject_privileged_key(self):
        self.key('service_role')
        self.assertNotEqual(self.configure(),0)
        self.assertIn('PLACEHOLDER',self.js.read_text())

    def test_existing_install(self):
        for name,command in [('sudo','echo existing'),('hostname','echo '+self.host),('flock','exit 0')]:
            path=self.hp/name
            path.write_text('#!/bin/sh\n'+command+'\n')
            path.chmod(0o700)
        result=subprocess.run(['bash',str(self.release/'install.sh'),self.release.name],
                              cwd=self.hp,env=dict(os.environ,PATH=str(self.hp)+':'+os.environ['PATH']),
                              capture_output=True)
        self.assertNotEqual(result.returncode,0)
        self.assertIn(b'Existing live installation',result.stdout)
        self.assertFalse((self.release/'private').exists())
