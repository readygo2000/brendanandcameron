"""Render and check the future HTTPS release locally. Only explicit preflight contacts the HP."""
import os
import subprocess
import argparse
import json
from pathlib import Path
import re
import tempfile

import preview


def replace(text, old, new):
    preview.require(text.count(old) == 1, "production template drift: " + old)
    return text.replace(old, new)


def prepare(folder, profile, host):
    preview.require(len(host) <= 253 and not host.startswith(("stage.", "www.")) and
                    re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", host),
                    "production hostname")
    origin = "https://" + host
    values = preview.settings(profile, offline=True)
    preview.render(folder, profile, offline=True)
    hp = folder/"hp"
    release = folder/"release"
    release.mkdir()
    def source(name):
        return (hp/name).read_text()

    # Keep the private preview and read-only staging templates unchanged.
    nginx = source("https/nginx.conf")
    nginx = replace(nginx, "app_settings|device_options|user_settings|user_roles|user_shortcuts|user_device_favorites",
                    "app_settings|user_roles|user_device_favorites")
    nginx = replace(nginx, "  location ~ ^/(pilot", source("production/routes.conf")+"  location ~ ^/(pilot")
    nginx = replace(nginx, "    rewrite ^/rest/v1/(.*)$ /$1 break;\n    proxy_set_header Accept-Profile", """    rewrite ^/rest/v1/profiles$ /app_profiles break;
    rewrite ^/rest/v1/devices$ /live_devices break;
    rewrite ^/rest/v1/user_device_favorites$ /live_favorites break;
    rewrite ^/rest/v1/(.*)$ /$1 break;
    proxy_set_header Accept-Profile""")
    nginx = "limit_req_zone $binary_remote_addr zone=live_light:1m rate=2r/s;\n"+nginx
    compose = replace(source("https/compose.yml"), "  stage-web:", source("production/pilot.yml")+"  stage-web:")
    compose = replace(compose, 'GOTRUE_DISABLE_SIGNUP: "true"', 'GOTRUE_DISABLE_SIGNUP: "false"')
    compose = compose.replace("cottage-https", "cottage-live").replace("TEST_GOOGLE_", "LIVE_GOOGLE_")
    for name, text in [("compose.yml", compose), ("nginx.conf", nginx)]:
        (release/name).write_text(text.replace("STAGE_HOST", host).replace("stage-auth","live-auth").replace("stage-web","live-web"))
    api = replace(source("pilot/api.py"), "'http://localhost:8787'", repr(origin))
    api = replace(api, "LOCAL_ONLY = False", "LOCAL_ONLY = True")
    api = replace(api, "ALLOWED_LIGHTS=set("+str(values["LIGHT_IDS"])+")",
                  "ALLOWED_LIGHTS=set("+str(values["SWITCH_IDS"])+")")
    compile(api, "api.py", "exec")
    (release/"api.py").write_text(api)
    (release/"local_switch.py").write_text(source("lights/local_switch.py"))
    (release/"access.sql").write_text("BEGIN;\n"+source("review/views.sql")+"\n"+source("production/guests.sql")+"\nCOMMIT;\n")
    return release


def rehearsal(release):
    sql = (release/"access.sql").read_text()
    # No committed transaction is allowed in the uploaded rehearsal.
    preview.require(sql.startswith("BEGIN;\n") and sql.endswith("\nCOMMIT;\n"), "SQL boundaries")
    body = sql.removesuffix("COMMIT;\n")
    preview.require(not re.search(r"(?im)^\s*(commit|rollback)\b", body), "unexpected transaction")
    (release/"rehearse.sql").write_text(body+"ROLLBACK;\n")


def preflight(release, server):
    ssh = ["ssh", "-o", "StrictHostKeyChecking=yes", "-o", "BatchMode=yes", server]
    remote = ('set -eu; test "$(hostname -s)" = '+server+
              '; cd ~/cottage-stage/hp; test -f ../.private-preview; umask 077; ')
    name = subprocess.check_output(ssh+[remote+"mktemp -d check.XXXXXXXX"], text=True).strip()
    preview.require(re.fullmatch(r"check\.[a-zA-Z0-9]{8}", name), "remote check directory")
    try:
        data = subprocess.check_output(["tar","-cf","-","compose.yml","rehearse.sql","preflight.sh"],
                                       cwd=release, env=dict(os.environ,COPYFILE_DISABLE="1"))
        subprocess.run(ssh+[remote+"tar -xf - -C "+name], input=data, check=True)
        subprocess.run(ssh[:1]+["-t"]+ssh[1:]+[remote+f"bash {name}/preflight.sh {name}"], check=True)
    finally:
        subprocess.run(ssh+[remote+"rm -rf -- "+name], check=False)


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", metavar="HOST")
    mode.add_argument("--preflight", metavar="HOST")
    args = parser.parse_args()
    host = args.check or args.preflight
    path = preview.ROOT/("household.local.json" if args.preflight else "household.example.json")
    if args.preflight:
        preview.require(not path.is_symlink() and path.stat().st_uid == os.getuid()
                        and not path.stat().st_mode & 0o077, "private household profile")
    profile = json.loads(path.read_text(), object_pairs_hook=preview.unique)
    values = preview.settings(profile, offline=bool(args.check))
    with tempfile.TemporaryDirectory() as tmp:
        release = prepare(Path(tmp), profile, host)
        script = release/"preflight.sh"
        script.write_bytes((Path(tmp)/"hp/production/preflight.sh").read_bytes())
        subprocess.run(["bash","-n",str(script)],check=True)
        rehearsal(release)
        preview.build(release/"site", "production", profile, "https://"+host)
        js = "".join(f.read_text() for f in (release/"site/assets").glob("*.js"))
        preview.require("https://"+host in js and "COTTAGE_STAGE_ANON_PLACEHOLDER" in js
                        and "manage_guest" in js and "PRIVATE HP PREVIEW" not in js, "production bundle")
        print("Offline build passed. Google callback https://"+host+"/auth/v1/callback", flush=True)
        if args.preflight:
            preflight(release, values["HOST"])
