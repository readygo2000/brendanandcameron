"""Prepare one private preview command in a temporary directory. Default is offline."""
import argparse
import datetime
import ipaddress
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import uuid

ROOT = Path(__file__).resolve().parent
TABLES = set("devices automations device_options guide_sections transit_guide transit_stops app_settings".split())
COMMANDS = {
    "https": "https-hp", "stage": "stage-hp", "google": "google-hp", "admin": "admin-hp",
    "access": "access-hp", "import": "import-hp", "review": "review-hp", "pilot": "pilot-hp",
    "lights": "lights-hp", "tapo": "discover-tapo", "smartlife": "discover-smartlife",
}
MODES = {"smartlife": ("scan", "match", "floor", "enroll"), "lights": ("mixed", "local"), "tapo": ("scan", "test-switch")}
MARKER = re.compile(r"__CC_([A-Z_]+?)__")


def require(ok, field):
    if not ok:
        raise ValueError("Check " + field)


def unique(items):
    result = dict(items)
    require(len(result) == len(items), "duplicate JSON fields")
    return result


def settings(c, *, offline=False):
    # Only narrowly typed values enter scripts. Reject shell/SQL metacharacters.
    require(re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9-]{0,62}", c["host"]), "SSH hostname")
    require(re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.-]{0,14}", c["interface"]), "interface")
    require(re.fullmatch(r"[a-z0-9_.+-]+@[a-z0-9.-]+\.[a-z]{2,}", c["admin"]), "lowercase admin email")
    ip = ipaddress.IPv4Interface(c["address"])
    require(any(ip.network.subnet_of(ipaddress.ip_network(net)) for net in
                ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))
            and 20 <= ip.network.prefixlen <= 30 and ip.ip not in
            (ip.network.network_address, ip.network.broadcast_address), "private host CIDR")
    lamps, switches, hidden = c["lamps"], c["switches"], c["excluded"]
    require(isinstance(lamps, dict) and lamps and isinstance(switches, list) and switches
            and isinstance(hidden, list), "lighting inventory")
    for row in switches:
        require(set(row) == {"name", "id", "dimmer"} and type(row["dimmer"]) is bool, "switch fields")
    names = [s["name"] for s in switches]
    all_names = names + list(lamps)
    require(all(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}", n) for n in all_names)
            and len({n.strip().casefold() for n in all_names}) == len(all_names), "unique device names")
    require(c["pilot"] in lamps and c["probe"] in lamps and c["test_switch"] in names, "test devices")
    ids = [s["id"] for s in switches]
    lights = ids + list(lamps.values())
    require(all(str(uuid.UUID(i)) == i and uuid.UUID(i).int for i in lights + hidden)
            and len(set(lights + hidden)) == len(lights + hidden), "unique device UUIDs")
    directions = {}
    for kind, stop, route, direction in c["stops"]:
        require(kind in ("bus", "rail") and re.fullmatch("[0-9]{1,8}", stop)
                and re.fullmatch("[a-zA-Z0-9-]{1,16}", route), "CTA stop")
        require(direction in ("northbound", "eastbound", "southbound", "westbound")
                if kind == "bus" else direction == "", "CTA direction")
        key = kind, stop, route
        require(key not in directions, "duplicate CTA stop")
        directions[key] = direction
    snap = c["snapshot"]
    counts, hashes = snap["counts"], snap["digests"]
    require(set(counts) == set(hashes) == TABLES, "snapshot tables")
    require(all(type(v) is int and v >= 0 for v in
                [*counts.values(), snap["actions"], snap["visible_actions"], snap["redactions"]]), "counts")
    require(counts["devices"] >= len(lights + hidden) and counts["transit_stops"] == len(directions)
            and counts["app_settings"] == 3 and counts["transit_guide"] == 1
            and snap["redactions"] <= counts["guide_sections"]
            and snap["visible_actions"] <= snap["actions"], "snapshot totals")
    require(all(re.fullmatch("[0-9a-f]{64}", h) for h in hashes.values()), "SHA-256 digests")
    if not offline:
        require(not c["admin"].endswith(".invalid") and "0"*64 not in hashes.values(), "example profile")
    return dict(HOST=c["host"], ADMIN=c["admin"], ADDRESS=str(ip), NETWORK=str(ip.network),
                INTERFACE=c["interface"], PILOT=c["pilot"], PILOT_ID=lamps[c["pilot"]],
                PROBE=c["probe"], PROBE_ID=lamps[c["probe"]], TEST_SWITCH=c["test_switch"],
                LAMPS=lamps, SWITCH_IDS=ids, SWITCH_UUIDS="{"+",".join(ids)+"}", LAMP_IDS=list(lamps.values()), LIGHT_IDS=lights,
                SWITCH_COUNT=len(ids), LAMP_COUNT=len(lamps), HIDDEN=hidden,
                EXCLUDED="{" + ",".join(hidden) + "}", DIRECTIONS=directions,
                URLS=sum(5 if s["dimmer"] else 2 for s in switches) + 2*len(lamps),
                DATE=datetime.date.fromisoformat(snap["date"]).isoformat(), DIGESTS=hashes,
                RECORDS=sum(counts.values()), VISIBLE=counts["devices"]-len(hidden),
                REDACTIONS=snap["redactions"], ACTIONS=snap["actions"],
                VISIBLE_ACTIONS=snap["visible_actions"], **{k.upper(): v for k, v in counts.items()})


def render(folder, profile, *, offline=False):
    values = settings(profile, offline=offline)
    bundled = Path.home()/".cache/codex-runtimes/codex-primary-runtime/dependencies/native/git/bin/git"
    git = str(bundled) if bundled.is_file() else "git"
    tracked = subprocess.check_output(
        [git, "ls-files", "-z", "--", "hp", "supabase/migrations"], cwd=ROOT)
    for name in tracked.decode().split("\0"):
        if not name or Path(name).name.startswith("test_"):
            continue
        source = ROOT / name
        require(source.is_file() and source.resolve() == source, "source file")
        target = folder / (source.stem if name.endswith(".zsh.in") else name)
        target.parent.mkdir(parents=True, exist_ok=True)
        text = source.read_text()
        if name == "hp/pilot/api.py":
            text = text.replace("DIRECTIONS={}  # household stops", "DIRECTIONS=__CC_DIRECTIONS__")
            text = text.replace("ALLOWED_LIGHTS=set()  # household lights", "ALLOWED_LIGHTS=set(__CC_LIGHT_IDS__)")
        text = MARKER.sub(lambda m: str(values[m[1]]), text)
        require("__CC_" not in text, "unresolved marker")
        if target.suffix == ".py":
            compile(text, name, "exec")
        target.write_text(text)
    (folder/"hp/tapo/expected.json").write_text(json.dumps(profile["switches"]))


def https_origin(folder, host):
    require(isinstance(host, str) and len(host) <= 253 and
            re.fullmatch(r"stage\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", host),
            "staging hostname (stage.example.com)")
    for name in ("nginx.conf", "compose.yml", "run.sh"):
        file = folder / "hp" / "https" / name
        file.write_text(file.read_text().replace("STAGE_HOST", host))
    return "https://" + host


def build(dist, action, profile, origin="http://localhost:8787"):
    values = settings(profile, offline=True)
    env = dict(os.environ, VITE_SUPABASE_URL=origin,
               VITE_SUPABASE_PUBLISHABLE_KEY="COTTAGE_STAGE_ANON_PLACEHOLDER",
               VITE_COTTAGE_PRODUCTION="yes" if action == "production" else "no",
               VITE_PREVIEW_DEVICE_COUNT=str(values["SWITCH_COUNT" if action == "production" else "VISIBLE"]),
               VITE_PILOT_DEVICE_ID=values["PILOT_ID"] if action == "pilot" else "",
               VITE_LAMP_TEST={"pilot": "yes", "lights": "lights", "production": "lights"}.get(action, ""))
    subprocess.run(["node", "node_modules/vite/bin/vite.js", "build", "--mode", "review",
                    "--outDir", str(dist)], cwd=ROOT, env=env, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", nargs="?", default="check", choices=["check", *COMMANDS])
    parser.add_argument("mode", nargs="?")
    parser.add_argument("--example", action="store_true")
    args = parser.parse_args()
    if args.example and args.action != "check":
        parser.error("Examples support offline checks only")
    if args.action != "https" and args.mode and args.mode not in MODES.get(args.action, ()):
        parser.error("Unsupported action mode")
    os.umask(0o077)
    source = ROOT / ("household.example.json" if args.example else "household.local.json")
    if not source.is_file() or source.is_symlink():
        parser.error("Missing household profile. See README.md.")
    if not args.example and (source.stat().st_mode & 0o077 or source.stat().st_uid != os.getuid()):
        parser.error("Use an owner-only profile (chmod 600 household.local.json)")
    with tempfile.TemporaryDirectory() as directory:
        folder = Path(directory)
        try:
            profile = json.loads(source.read_text(), object_pairs_hook=unique)
            render(folder, profile, offline=args.example)
            if args.action == "https":
                origin = https_origin(folder, args.mode)
        except (ValueError, TypeError, KeyError, AttributeError) as exc:
            parser.error(str(exc) if str(exc).startswith("Check ") else "Invalid household profile")
        if args.action == "check":
            print("Preview profile and templates validated offline.")
            return
        if args.action in ("stage", "review", "pilot", "lights", "https"):
            subprocess.run([sys.executable, "-B", "bootstrap.py", "--check"], cwd=ROOT, check=True)
            base = "" if args.action == "stage" else "hp/" + args.action
            if args.action == "https":
                build(folder/base/"site", args.action, profile, origin)
            else:
                build(folder/base/"dist", args.action, profile)
        (folder / ".profile-ready").touch()
        cmd = ["zsh", COMMANDS[args.action] + ".zsh"]
        if args.mode and args.action != "https":
            cmd.append(args.mode)
        raise SystemExit(subprocess.call(cmd, cwd=folder))


if __name__ == "__main__":
    main()
