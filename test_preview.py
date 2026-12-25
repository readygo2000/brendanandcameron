"""No live accounts, hardware, SSH sessions or exports needed."""
import json
import runpy
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch, Mock

import preview


class Preview(unittest.TestCase):
    def setUp(self):
        self.profile = json.loads((preview.ROOT / "household.example.json").read_text())
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)

    def test_example_cannot_deploy(self):
        with self.assertRaises(ValueError):
            preview.render(self.folder, self.profile)
        self.assertEqual(list(self.folder.iterdir()), [])

    def test_missing_configuration_rejected_before_ssh(self):
        with patch.object(preview, "ROOT", self.folder), patch.object(sys, "argv", ["preview.py", "lights"]), \
                patch("subprocess.call") as call, patch("sys.stderr"):
            with self.assertRaises(SystemExit):
                preview.main()
            call.assert_not_called()

    def test_reject_bad_values(self):
        for field, value in (
            ("admin", "test';--@example.org"), ("host", "-oProxyCommand"),
            ("interface", "eth0;id"), ("address", "8.8.8.8/24"),
            ("address", "10.0.0.0/8"), ("pilot", "unknown"),
            ("excluded", list(self.profile["lamps"].values())),
            ("stops", [["bus", "1", "2", "invalid"]]),
        ):
            with self.subTest(field=field), self.assertRaises(ValueError):
                preview.settings({**self.profile, field: value}, offline=True)

    def test_https_staging(self):
        preview.render(self.folder, self.profile, offline=True)
        for invalid in (None, "example.com", "stage.example.com:443", "stage.example.com/path",
                        "stage.example.com; echo unsafe", "stage.-bad.example.com", "stage.example.com\n"):
            with self.assertRaises(ValueError):
                preview.https_origin(self.folder, invalid)
        self.assertEqual(preview.https_origin(self.folder, "stage.example.org"), "https://stage.example.org")
        stage = self.folder / "hp/https"
        config = (stage / "compose.yml").read_text()
        self.assertIn("https://stage.example.org/auth/v1/callback", config)
        self.assertNotIn("ports:", config)
        self.assertNotIn("localhost:8787", config)
        self.assertNotIn("STAGE_HOST", (stage / "nginx.conf").read_text())
        self.assertIn("localhost", (self.folder / "hp/lights/nginx.conf").read_text())

    def test_duplicate_keys(self):
        with self.assertRaises(ValueError):
            json.loads('{"host":"one","host":"two"}', object_pairs_hook=preview.unique)

    def test_render(self):
        preview.render(self.folder, self.profile, offline=True)
        for script in preview.COMMANDS.values():
            path = self.folder / (script + ".zsh")
            self.assertIn("preview-box", path.read_text())
            if shutil.which("zsh"):
                subprocess.run(["zsh", "-n", path], check=True)
        hp = self.folder / "hp"
        for script in hp.rglob("*.sh"):
            subprocess.run(["bash", "-n", script], check=True)
        view = (hp / "review/views.sql").read_text()
        self.assertIn("owner@example.invalid", view)
        self.assertIn("cottage_review.devices)<>2", view)
        self.assertIn("ALL('{}'::uuid[])", view)
        self.assertIn("email_verified", view)
        self.assertIn("SET LOCAL ROLE authenticated", view)
        self.assertIn("10.20.30.0/24", (hp / "lights/local_switch.py").read_text())
        api = runpy.run_path(str(hp / "pilot/api.py"))
        self.assertEqual(api["DIRECTIONS"], {("bus", "123", "22"): "northbound"})
        self.assertEqual(len(api["ALLOWED_LIGHTS"]), 2)
        self.assertEqual(json.loads((hp / "tapo/expected.json").read_text()), self.profile["switches"])
        self.assertFalse((hp / "pilot/extract.py").exists())
        self.assertNotIn("command", api)

    def test_stale_inventory_cannot_trigger_webhook(self):
        preview.render(self.folder, self.profile, offline=True)
        api = runpy.run_path(str(self.folder / "hp/pilot/api.py"))
        serve = api["Handler"].serve
        h = Mock(command="POST", headers={"Origin": "http://localhost:8787"})
        stale = "00000000-0000-0000-0000-000000000099"
        h.path = "/pilot/lights/" + stale + "/on"
        config = json.dumps({"lights": {stale: {"on": "test"}}})
        command = Mock()
        with patch.dict(serve.__globals__, admin=lambda _: True, command=command), \
                patch.object(Path, "read_text", return_value=config):
            serve(h)
        h.send.assert_called_once_with(403, {})
        command.assert_not_called()


if __name__ == "__main__":
    unittest.main()
