"""Mac-only offline restore drill. Never connect to the production database."""
import io
import json
from pathlib import Path
import re
import secrets
import subprocess as sp
import sys
import tarfile

ROOT = Path.home() / "Library/Application Support/CottageBackup"
IMAGE = "supabase/postgres:17.6.1.136"
DOCKER = ["docker", "--context", "desktop-linux"]
HP = "cottage-stage/hp/"


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def read_archive(path):
    raw = sp.check_output([ROOT/"age", "-d", "-i", ROOT/"recovery.key", path],
                          stderr=sp.DEVNULL)
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as archive:
        def read(name):
            item = archive.getmember(name)
            require(item.isfile() and item.size, "Missing or empty recovery file")
            return archive.extractfile(item).read()

        for name in (HP+".env", "west-loop/compose.yaml", "west-loop/metra-token",
                     "west-loop/preview-data/tv-token.txt"):
            read(name)
        with tarfile.open(fileobj=io.BytesIO(read("db-config.tar"))) as config:
            require(config.getmembers(), "Empty database configuration archive")
        dumps = [read(name+".dump") for name in ("postgres", "_supabase")]
        require(all(d.startswith(b"PGDMP") for d in dumps), "Invalid database dump")
        # Recreate only role names. Never replay passwords or privileged global SQL.
        roles = re.findall(rb"^CREATE ROLE ([a-z_][a-z0-9_]*);$", read("globals.sql"), re.M)
        require({b"postgres", b"anon", b"authenticated"} <= set(roles), "Missing database roles")
        print("Both dump headers, database configuration and dashboard files verified.", flush=True)
        require(HP+".live-release" in archive.getnames(), "Archive predates production or lacks live release marker")
        release = read(HP+".live-release").decode().strip()
        require(re.fullmatch(r"live\.[A-Za-z0-9]{8}", release), "Invalid release marker")
        base = HP+release+"/"
        for name in ("compose.yml", "nginx.conf", "api.py", "local_switch.py", "site/index.html"):
            read(base+name)
        assets = [n for n in archive.getnames() if n.startswith(base+"site/assets/") and n.endswith(".js")]
        require(any(b"manage_guest" in read(n) for n in assets), "Production JavaScript missing")
        for name in ("client.env", "cta.json", "switches.json"):
            key = base+"private/"+name
            require(not archive.getmember(key).mode & 0o077, "Private file permissions too broad")
            data = read(key)
            if name == "switches.json":
                require(len(json.loads(data)["devices"]) == 9, "Unexpected switch count")
            if name == "cta.json":
                require(set(json.loads(data)) == {"bus","rail"}, "Transit configuration incomplete")
        print("Production release files verified.", flush=True)
        return [b"".join(b"CREATE ROLE "+r+b" NOLOGIN;\n" for r in roles), *dumps]


DRILL = r"""
set -euo pipefail
umask 077
export PGHOST=/tmp PGUSER=drill_admin PGDATA=/tmp/cluster
cd /tmp
export PATH="$(pg_config --bindir):$PATH"
tar -xf - roles.sql postgres.dump _supabase.dump
echo "Initializing disposable database"
initdb -U drill_admin -D "$PGDATA" -A trust --no-locale -E UTF8 >/dev/null
# initdb bypasses the Supabase entrypoint and its preload configuration.
# Keep the HTTP worker away from the restored database and its request queue.
cat >> "$PGDATA/postgresql.conf" <<'CONFIG'
shared_preload_libraries = 'pg_net,pg_stat_statements'
pg_net.database_name = 'template1'
log_line_prefix = 'drill-state=%e '
CONFIG
echo "Starting isolated PostgreSQL with extension preloads"
pg_ctl -D "$PGDATA" -l /tmp/server.log -o "-k /tmp -c listen_addresses='' -c shared_buffers=32MB -c jit=off" -w start >/dev/null || {
  tail -n 20 /tmp/server.log >&2
  exit 1
}
trap 'tail -n 20 /tmp/server.log >&2' ERR
echo "Creating isolated roles"
psql -Xq -v ON_ERROR_STOP=1 -d postgres -f roles.sql
echo "Creating empty _supabase database"
# pg_net may hold a connection to template1, which prevents copying it.
createdb --template=template0 _supabase
for db in postgres _supabase; do
  echo "Restoring $db"
  pg_restore --verbose --exit-on-error --no-owner --single-transaction -d "$db" "$db.dump"
  psql -XqAt -v ON_ERROR_STOP=1 -d "$db" -c 'SELECT 1' >/dev/null
done
echo "Checking data and permissions"
psql -XqAt -v ON_ERROR_STOP=1 -d postgres <<'SQL'
SELECT 'Devices / profiles / transit stops', (SELECT count(*) FROM public.devices),
 (SELECT count(*) FROM public.profiles), (SELECT count(*) FROM public.transit_stops);
SELECT 1 / CASE WHEN
 (SELECT count(*) FROM public.devices) >= 9 AND EXISTS (SELECT FROM public.profiles)
 AND EXISTS (SELECT FROM public.transit_stops)
 AND (SELECT count(*) FROM pg_tables WHERE schemaname='public' AND rowsecurity) >= 18
 AND NOT EXISTS (SELECT FROM pg_tables WHERE schemaname='public' AND NOT rowsecurity)
 AND NOT has_schema_privilege('anon','cottage_review','USAGE')
 AND NOT has_schema_privilege('authenticated','cottage_private','USAGE')
 AND NOT has_schema_privilege('anon','cottage_private','USAGE')
 THEN 1 ELSE 0 END;
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '00000000-0000-4000-8000-000000000000';
SELECT 1 / CASE WHEN NOT EXISTS (SELECT FROM cottage_review.app_profiles)
 AND NOT EXISTS (SELECT FROM cottage_review.live_devices)
 AND NOT EXISTS (SELECT FROM cottage_review.live_favorites) THEN 1 ELSE 0 END;
ROLLBACK;
SQL
pg_ctl -D "$PGDATA" -m fast -w stop >/dev/null
"""


def diagnostic(stderr):
    """Only emit known categories, extension names and numeric dump IDs."""
    categories = (
        (b"is being accessed by other users", "database template in use"),
        (b"could not bind", "socket bind failed"),
        (b"could not open configuration file", "configuration unavailable"),
        (b"invalid value for parameter", "invalid PostgreSQL parameter"),
        (b"could not create shared memory", "shared memory unavailable"),
        (b"could not map anonymous shared memory", "insufficient shared memory"),
        (b"server did not start", "server startup failed"),
        (b"could not start server", "server startup failed"),
        (b"shared_preload_libraries", "extension preload required"),
        (b"could not access file", "missing library"),
        (b"could not load library", "library load failed"),
        (b"extension is not available", "missing extension"),
        (b"permission denied", "permission denied"),
        (b"must be owner", "object ownership"),
        (b"already exists", "duplicate object"),
        (b"does not exist", "missing dependency"),
        (b"division by zero", "data or access check failed"),
        (b"no space left", "temporary storage full"),
        (b"read-only file system", "read-only filesystem"),
    )
    error = re.search(rb"(?:ERROR|FATAL):[^\n]*", stderr)
    focus = error.group() if error else stderr
    category = next((label for key, label in categories if key in focus.lower()), "unclassified")
    details = ["Restore diagnostic", category]
    states = re.findall(rb"^drill-state=([A-Z0-9]{5}) (?:ERROR|FATAL|PANIC):", stderr, re.M)
    if states:
        details.append("SQLSTATE " + states[-1].decode())
    entries = re.findall(rb"from TOC entry (\d{1,9})", stderr)
    if entries:
        details.append("dump entry " + entries[-1].decode())
    for ext in ("pg_net", "pg_stat_statements", "pgcrypto", "supabase_vault", "uuid-ossp"):
        if ext.encode() in focus:
            details.append(ext)
    return " | ".join(details)


def run(parts):
    image = sp.check_output(DOCKER+["image","inspect","--format","{{.Id}}",IMAGE], text=True).strip()
    require(re.fullmatch(r"sha256:[a-f0-9]{64}", image), "Unexpected local image identifier")
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w") as tar:
        for name, data in zip(("roles.sql","postgres.dump","_supabase.dump"), parts):
            info = tarfile.TarInfo(name)
            info.size = len(data)
            tar.addfile(info, io.BytesIO(data))
    name = "cottage-drill-"+secrets.token_hex(10)
    try:
        result = sp.run(DOCKER+["run","--rm","-i","--name",name,"--network","none",
            "--read-only","--tmpfs","/tmp:rw,nosuid,nodev,size=512m,mode=1777",
            "--user","postgres","--cap-drop=ALL","--security-opt=no-new-privileges",
            "--memory=1g","--cpus=1","--pids-limit=128","--log-driver=none",
            "--entrypoint","/bin/bash",image,"-c",DRILL],
            input=buf.getvalue(), stderr=sp.PIPE, timeout=300)
        if result.returncode:
            print(diagnostic(result.stderr), "| exit", result.returncode)
            raise RuntimeError("Container or restore failed at the last displayed step")
    finally:
        sp.run(DOCKER+["rm","-f",name], stdout=sp.DEVNULL, stderr=sp.DEVNULL)
        require(not sp.check_output(DOCKER+["ps","-aq","--filter","name=^/"+name+"$"]).strip(),
                "Check disposable container cleanup")
    print("PASS: isolated database restore and access checks. Disposable container removed.")


if __name__ == "__main__":
    try:
        require(len(sys.argv)==2, "Supply one encrypted archive path")
        run(read_archive(Path(sys.argv[1]).resolve()))
    except RuntimeError as exc:
        sys.exit(str(exc))
    except Exception as exc:
        sys.exit("Recovery stopped ("+type(exc).__name__+"). Private details suppressed.")
