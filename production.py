"""Render and check the future HTTPS release locally. Never installs or contacts the HP."""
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


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", required=True, metavar="HOST")
    args = parser.parse_args()
    example = json.loads((preview.ROOT/"household.example.json").read_text())
    with tempfile.TemporaryDirectory() as tmp:
        release = prepare(Path(tmp), example, args.check)
        preview.build(release/"site", "production", example, "https://"+args.check)
        js = "".join(f.read_text() for f in (release/"site/assets").glob("*.js"))
        preview.require("https://"+args.check in js and "COTTAGE_STAGE_ANON_PLACEHOLDER" in js
                        and "manage_guest" in js and "PRIVATE HP PREVIEW" not in js, "production bundle")
        print("Offline build passed. Google callback https://"+args.check+"/auth/v1/callback")
