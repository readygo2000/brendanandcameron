"""Build minimal runtime files locally on the HP without displaying credentials."""
import base64
import json
import os
from pathlib import Path
import re
import sys


def env(path):
    return dict(line.split("=", 1) for line in Path(path).read_text().splitlines()
                if "=" in line and not line.startswith("#"))


def configure(folder, host):
    os.umask(0o077)
    private = folder/"private"
    private.mkdir(mode=0o700)
    client = env("google/client.env")
    cid, secret = client["TEST_GOOGLE_ID"], client["TEST_GOOGLE_SECRET"]
    if not (re.fullmatch(r"[a-zA-Z0-9.-]+\.apps\.googleusercontent\.com", cid)
            and re.fullmatch(r"[a-zA-Z0-9_.-]+", secret)):
        raise ValueError()
    key = env(".env")["ANON_KEY"]
    if not re.fullmatch(r"[\w-]+\.[\w-]+\.[\w-]+", key, re.ASCII):
        raise ValueError()
    if json.loads(base64.urlsafe_b64decode(key.split(".")[1]+"==="))["role"] != "anon":
        raise ValueError()
    cfg = json.loads(Path("lights/config.json").read_text())
    switches = json.loads(Path("lights/switches.json").read_text())
    if set(switches["devices"]) != set(__CC_SWITCH_IDS__):
        raise ValueError()
    (private/"client.env").write_text(f"LIVE_GOOGLE_ID={cid}\nLIVE_GOOGLE_SECRET={secret}\n")
    (private/"cta.json").write_text(json.dumps({k: cfg[k] for k in ("bus", "rail")}))
    (private/"switches.json").write_text(json.dumps({k: switches[k] for k in ("auth", "devices")}))
    marker = "COTTAGE_STAGE_ANON_PLACEHOLDER"
    found = False
    for path in (folder/"site/assets").glob("*.js"):
        text = path.read_text()
        if marker in text:
            if "https://"+host not in text or "manage_guest" not in text:
                raise ValueError()
            path.write_text(text.replace(marker, key))
            found = True
    if not found:
        raise ValueError()


if __name__ == "__main__":
    try:
        configure(Path(sys.argv[1]), sys.argv[2])
    except Exception:
        sys.exit("Could not verify server settings or production bundle")
