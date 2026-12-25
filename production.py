"""Render and check the future HTTPS release locally. Preflight and install contact the HP."""
import io
import tarfile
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
    api = replace(api, "PREVIEW_LAMPS = True", "PREVIEW_LAMPS = False")
    api = replace(api, "ALLOWED_LIGHTS=set("+str(values["LIGHT_IDS"])+")",
                  "ALLOWED_LIGHTS=set("+str(values["SWITCH_IDS"])+")")
    compile(api, "api.py", "exec")
    (release/"api.py").write_text(api)
    (release/"local_switch.py").write_text(source("lights/local_switch.py"))
    (release/"access.sql").write_text("BEGIN;\n"+source("review/views.sql")+"\n"+source("production/guests.sql")+"\nCOMMIT;\n")
    for name in ("install.sh", "preflight.sh", "configure.py", "verify.py"):
        (release/name).write_text(source("production/"+name).replace("LIVE_HOST", host))
    return release


def rehearsal(release):
    sql = (release/"access.sql").read_text()
    # No committed transaction is allowed in the uploaded rehearsal.
    preview.require(sql.startswith("BEGIN;\n") and sql.endswith("\nCOMMIT;\n"), "SQL boundaries")
    body = sql.removesuffix("COMMIT;\n")
    preview.require(not re.search(r"(?im)^\s*(commit|rollback)\b", body), "unexpected transaction")
    (release/"rehearse.sql").write_text(body+"ROLLBACK;\n")


def archive(release, files):
    data = io.BytesIO()
    with tarfile.open(fileobj=data, mode="w:gz") as tar:
        for name in files:
            tar.add(release/name, arcname=name)
    return data.getvalue()


def transfer(release, server, *, install=False):
    ssh = ["ssh", "-o", "StrictHostKeyChecking=yes", "-o", "BatchMode=yes", server]
    remote = ('set -eu; test "$(hostname -s)" = '+server+
              '; cd ~/cottage-stage/hp; test -f ../.private-preview; umask 077; ')
    prefix = "live" if install else "check"
    script = "install.sh" if install else "preflight.sh"
    files = ["compose.yml", script]
    if install:
        files.extend(["api.py", "local_switch.py", "nginx.conf", "site", "configure.py", "verify.py", "access.sql"])
    else:
        files.append("rehearse.sql")
    data = archive(release, files)
    name = subprocess.check_output(ssh+[remote+f"mktemp -d {prefix}.XXXXXXXX"], text=True).strip()
    preview.require(re.fullmatch(prefix+r"\.[a-zA-Z0-9]{8}", name), "remote release directory")
    try:
        subprocess.run(ssh+[remote+"tar -xzf - -C "+name], input=data, check=True)
        subprocess.run(ssh[:1]+["-t"]+ssh[1:]+[remote+f"bash {name}/{script} {name}"], check=True)
    finally:
        # A live release can be mounted even if SSH disconnected before confirmation.
        if not install:
            subprocess.run(ssh+[remote+"rm -rf -- "+name], check=False)


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", metavar="HOST")
    mode.add_argument("--preflight", metavar="HOST")
    mode.add_argument("--install", metavar="HOST", help="Install privately on the HP, leaving public routing unchanged")
    args = parser.parse_args()
    host = args.check or args.preflight or args.install
    path = preview.ROOT/("household.local.json" if not args.check else "household.example.json")
    if not args.check:
        preview.require(not path.is_symlink() and path.stat().st_uid == os.getuid()
                        and not path.stat().st_mode & 0o077, "private household profile")
    profile = json.loads(path.read_text(), object_pairs_hook=preview.unique)
    values = preview.settings(profile, offline=bool(args.check))
    with tempfile.TemporaryDirectory() as tmp:
        release = prepare(Path(tmp), profile, host)
        for script in ("preflight.sh","install.sh"):
            subprocess.run(["bash","-n",str(release/script)],check=True)
        rehearsal(release)
        preview.build(release/"site", "production", profile, "https://"+host)
        js = "".join(f.read_text() for f in (release/"site/assets").glob("*.js"))
        preview.require("https://"+host in js and "COTTAGE_STAGE_ANON_PLACEHOLDER" in js
                        and "manage_guest" in js and "PRIVATE HP PREVIEW" not in js, "production bundle")
        print("Offline build passed. Google callback https://"+host+"/auth/v1/callback", flush=True)
        if not args.check:
            transfer(release, values["HOST"])
        if args.install:
            transfer(release, values["HOST"], install=True)
