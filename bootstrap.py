"""Install and test a development checkout. No accounts or live services required."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

import preview


def run(*cmd):
    subprocess.run(cmd, cwd=preview.ROOT, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Use installed dependencies and leave the profile untouched")
    args = parser.parse_args()
    if sys.version_info < (3, 11) or not shutil.which("node"):
        sys.exit("Install Python 3.11+ and Node.js 24 with npm.")
    if not args.check:
        if not shutil.which("npm"):
            sys.exit("Install npm alongside Node.js first.")
        if (preview.ROOT / "node_modules").exists():
            sys.exit("Existing node_modules preserved. Use --check or run npm ci --ignore-scripts yourself.")
        run("npm", "ci", "--ignore-scripts", "--no-fund", "--no-audit")
    run(sys.executable, "-B", "preview.py", "--example")
    run(sys.executable, "-B", "-m", "unittest", "test_preview", "test_lamps", "test_production", "test_host_review")
    run(sys.executable, "-B", "-m", "unittest", "discover", "-s", "hp/pilot")
    run(sys.executable, "-B", "hp/lights/test_routes.py")
    run("node", "node_modules/typescript/bin/tsc", "-p", "tsconfig.app.json", "--noEmit")
    run("node", "node_modules/vitest/vitest.mjs", "run")
    example = preview.ROOT / "household.example.json"
    profile = json.loads(example.read_text())
    with tempfile.TemporaryDirectory() as tmp:
        preview.build(Path(tmp) / "dist", "lights", profile)
    if not args.check:
        os.umask(0o077)
        try:
            with (preview.ROOT / "household.local.json").open("x") as f:
                f.write(example.read_text())
            print("Created a private example. Replace its sample values before deployment.")
        except FileExistsError:
            print("Existing profile preserved.")
    print("Development checks passed. No devices or deployment services contacted.")


if __name__ == "__main__":
    main()
