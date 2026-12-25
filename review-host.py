"""Run a read-only deployment review over an existing trusted SSH alias."""
import ipaddress
import json
import os
from pathlib import Path
import re
import shlex
import subprocess
import sys


def query(*args, sql=None):
    proc = subprocess.run(args, input=sql, text=True, capture_output=True,
                          timeout=30, env=dict(os.environ, LC_ALL='C'))
    proc.check_returncode()
    return proc.stdout.strip()


def section(name, check):
    print('\n' + name, flush=True)
    try:
        print(check() or 'No results', flush=True)
    except (OSError, subprocess.SubprocessError, ValueError, IndexError, KeyError, TypeError):
        print('UNVERIFIED (missing tool, denied, timeout or unexpected result)', flush=True)


def scope(addr):
    # ss can place the interface suffix inside or outside IPv6 brackets.
    addr = addr.split('%', 1)[0].strip('[]')
    if addr == '*':
        return 'all'
    ip = ipaddress.ip_address(addr)
    return 'v%d-%s' % (ip.version, 'loopback' if ip.is_loopback else
                       'all' if ip.is_unspecified else 'interface')


def listeners():
    ports = set()
    warnings = []
    try:
        lines = query('ss', '-H', '-lntu').splitlines()
    except (OSError, subprocess.SubprocessError):
        lines = []
    missed = 0
    for line in lines:
        fields = line.split()
        try:
            host, port = fields[4].rsplit(':', 1)
            if fields[0] not in ('tcp', 'udp') or not 0 <= int(port) <= 65535:
                raise ValueError()
            ports.add((fields[0], scope(host), int(port)))
        except (IndexError, ValueError):
            missed += 1
    if missed or not lines:
        warnings.append(f'ss skipped {missed} rows' if lines else 'ss returned no usable output')
        # Linux stores each 32-bit address word in native byte order.
        for table in ('tcp','tcp6','udp','udp6'):
            proto = table[:3]
            try:
                for row in (Path('/proc/net')/table).read_text().splitlines()[1:]:
                    fields = row.split()
                    if fields[3] != ('0A' if proto == 'tcp' else '07'):
                        continue
                    raw, port = fields[1].split(':')
                    packed = b''.join(int(raw[i:i+8],16).to_bytes(4,sys.byteorder)
                                      for i in range(0,len(raw),8))
                    ports.add((proto,scope(str(ipaddress.ip_address(packed))),int(port,16)))
            except (OSError, IndexError, ValueError, OverflowError):
                warnings.append('UNVERIFIED /proc/net/' + table)
        warnings.append('Supplemented with Linux socket tables')
    if not ports:
        warnings.append('UNVERIFIED no listeners found')
    return '\n'.join(warnings + [f'{proto} {binding} {port}' for proto,binding,port in sorted(ports)])


def firewall():
    lines = query('sudo', '-n', 'ufw', 'status', 'verbose').splitlines()
    result = []
    for line in lines:
        if line.startswith(('Status:', 'Default:')):
            result.append(line)
        match = re.search(r'\s+(ALLOW|LIMIT|DENY|REJECT) IN\s+(.+)', line)
        if match:
            target = line.split()[0]
            port = target if re.fullmatch(r'[0-9,:]+(/(tcp|udp))?', target) else 'service'
            source = 'any' if match[2].startswith('Anywhere') else 'restricted'
            result.append(f'{match[1]} {port} source={source}')
    return '\n'.join(result)


def ssh_policy():
    peer, _, local, port = os.environ['SSH_CONNECTION'].split()
    context = f'user={query("id", "-un")},addr={peer},host={peer},laddr={local},lport={port}'
    keys = {'passwordauthentication', 'pubkeyauthentication', 'kbdinteractiveauthentication',
            'permitrootlogin', 'maxauthtries', 'allowtcpforwarding', 'authenticationmethods'}
    return '\n'.join(line for line in query('sudo', '-n', '/usr/sbin/sshd', '-T',
                                              '-C', context).splitlines() if line.split()[0] in keys)


def updates():
    lines = query('apt', 'list', '--upgradable').splitlines()
    packages = [line for line in lines if '/' in line]
    security = [line.split()[0].split('/',1)[0] for line in packages
                if '-security' in line.split()[0]]
    names = [name if re.fullmatch(r'[a-z0-9][a-z0-9.+:-]*',name) else 'unknown' for name in security]
    return (f'Cached APT list only: {len(packages)} upgradable, {len(security)} security-labelled\n'
            + ('Security packages: '+', '.join(names)+'\n' if names else '')
            + f'Reboot requested: {Path("/var/run/reboot-required").exists()}')


def containers(project='cottage-stage'):
    fmt = '{{.Name}}|{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{end}}|{{.HostConfig.NetworkMode}}|{{json .NetworkSettings.Ports}}'
    ids = query('sudo', '-n', 'docker', 'ps', '-aq', '--filter',
                ('name=^/cottage-tunnel$' if project=='tunnel' else 'label=com.docker.compose.project='+project)).split()
    if not ids:
        return 'UNVERIFIED (no matching containers found)'
    rows = []
    for line in query('sudo', '-n', 'docker', 'inspect', '--format', fmt, *ids).splitlines():
        name, state, health, mode, ports = line.split('|')
        bindings = [f"{scope(b['HostIp'])}:{int(b['HostPort'])}->{target}"
                    for target, values in (json.loads(ports) or {}).items() for b in values or []]
        network = 'host network' if mode == 'host' else ', '.join(bindings) or 'no published ports'
        rows.append(f'{name.lstrip("/")} {state} {health or "no health check"} {network}')
    return '\n'.join(sorted(rows))


SQL = """
BEGIN READ ONLY;
SET LOCAL statement_timeout='4s';
SET LOCAL lock_timeout='1s';
SELECT 'Anonymous schema usage', has_schema_privilege('anon','cottage_review','USAGE');
SELECT 'Authenticated schema usage', has_schema_privilege('authenticated','cottage_review','USAGE');
SELECT 'Views / readable / writable / anonymous SELECT grants', count(*),
 count(*) FILTER (WHERE has_table_privilege('authenticated',oid,'SELECT')),
 count(*) FILTER (WHERE has_any_column_privilege('authenticated',oid,'INSERT,UPDATE')
                   OR has_table_privilege('authenticated',oid,'DELETE')),
 count(*) FILTER (WHERE has_any_column_privilege('anon',oid,'SELECT'))
 FROM pg_class WHERE relnamespace='cottage_review'::regnamespace AND relkind='v';
SELECT 'Public base tables / RLS enabled',count(*),count(*) FILTER (WHERE relrowsecurity)
 FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p');
SELECT 'Enabled preview automations',count(*) FROM public.automations WHERE enabled;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '00000000-0000-4000-8000-000000000000';
SELECT 'Unapproved test identity visible profiles / devices / automations',
 (SELECT count(*) FROM cottage_review.profiles), (SELECT count(*) FROM cottage_review.devices),
 (SELECT count(*) FROM cottage_review.automations);
ROLLBACK;
"""


LIVE_SQL = """
SELECT 'Anonymous guest RPC grants (expected 0)',count(*) FROM pg_proc
 WHERE pronamespace='cottage_review'::regnamespace AND proname IN ('guest_list','manage_guest','claim_guest','live_favorite')
 AND has_function_privilege('anon',oid,'EXECUTE');
SELECT 'Private schema anonymous / authenticated usage (expected f/f)',
 has_schema_privilege('anon','cottage_private','USAGE'),has_schema_privilege('authenticated','cottage_private','USAGE');
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '00000000-0000-4000-8000-000000000000';
SELECT 'Unapproved production profiles / switches / favorites (expected 0/0/0)',
 (SELECT count(*) FROM cottage_review.app_profiles),(SELECT count(*) FROM cottage_review.live_devices),
 (SELECT count(*) FROM cottage_review.live_favorites);
DO $check$
BEGIN
 PERFORM * FROM cottage_review.guest_list();
 RAISE EXCEPTION 'Unexpected guest list access';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END;
$check$;
SELECT 'Unapproved guest list denied';
"""


def database(live=False):
    return query('sudo', '-n', 'docker', 'exec', '-i', 'cottage-stage-db-1',
                 'psql', '-XqAtw', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres', sql=SQL.replace('SET LOCAL ROLE authenticated;', LIVE_SQL) if live else SQL)


def public_checks(host):
    from urllib.parse import urlsplit, parse_qs

    def check(path, expected):
        # curl uses macOS's certificate store. Never follow redirects or print cookies/state.
        info = query('curl', '-q', '-sS', '--max-time', '12', '--proto', '=https',
                     '-o', '/dev/null', '-w', '%{http_code}|%{redirect_url}|%header{cache-control}|%header{content-security-policy}',
                     'https://' + host + path)
        status, location, cache, policy = info.split('|', 3)
        if int(status) not in expected:
            return 'REVIEW HTTP ' + str(int(status))
        if path == '/':
            if 'no-store' not in cache.lower() or "frame-ancestors 'none'" not in policy:
                return 'REVIEW missing no-store or framing protection'
        if path.startswith('/auth/v1/authorize'):
            url = urlsplit(location)
            if url.scheme != 'https' or url.netloc != 'accounts.google.com' or parse_qs(url.query).get('redirect_uri') != ['https://'+host+'/auth/v1/callback']:
                return 'REVIEW unexpected OAuth destination'
        return 'PASS HTTP ' + str(int(status))

    for name, path, expected in [
        ('HTTPS and page headers', '/', (200,)),
        ('Google redirect and callback', '/auth/v1/authorize?provider=google&redirect_to=https%3A%2F%2F'+host+'%2Fauth', (302,303,307)),
        ('Anonymous device read denied', '/rest/v1/devices', (401,)),
        ('Anonymous transit read denied', '/functions/v1/cta-arrivals', (401,)),
        ('Automation route denied', '/rest/v1/automations', (403,)),
        ('Guest list GET denied', '/rest/v1/rpc/guest_list', (403,)),
    ]:
        section(name, lambda: check(path, expected))


def backup_status():
    files = query('sudo','-n','find','/var/backups/cottage','-maxdepth','1','-type','f',
                  '-name','*.tar.gz.age','-size','+0c','-mmin','-2160','-print')
    return 'Recent encrypted archive present' if files else 'REVIEW no recent archive'


def runtime():
    hp = Path.home()/'cottage-stage/hp'
    release = (hp/'.live-release').read_text().strip()
    if not re.fullmatch(r'live\.[a-zA-Z0-9]{8}',release):
        raise ValueError()
    base = hp/release
    for name in ('cta.json','client.env','switches.json'):
        item = base/'private'/name
        if item.is_symlink() or not item.is_file() or item.stat().st_uid != os.getuid() or item.stat().st_mode & 0o077:
            return 'REVIEW private file permissions'
    if set(json.loads((base/'private/cta.json').read_text())) != {'bus','rail'}:
        return 'REVIEW unexpected service settings'
    if 'LOCAL_ONLY = True' not in (base/'api.py').read_text().splitlines():
        return 'REVIEW local-only lighting flag missing'
    return 'Private files owner-only, CTA keys isolated, local-only lighting configured'



def review():
    live = sys.argv[2:] == ['--production']
    if 'SSH_CONNECTION' not in os.environ or query('hostname', '-s') != sys.argv[1]:
        sys.exit('Unexpected host. Stopped before sudo.')
    print('Host verified. Read-only review.', flush=True)
    if sys.argv[2:] == ['--follow-up']:
        section('Listening sockets', listeners)
        section('Updates', updates)
        return
    subprocess.run(['sudo', '-v'], check=True)
    section('Firewall', firewall)
    section('Listening sockets', listeners)
    section('SSH policy for this connection', ssh_policy)
    section('Updates', updates)
    for timer in ('apt-daily.timer', 'apt-daily-upgrade.timer'):
        section(timer, lambda: query('systemctl', 'is-active', timer))
    section('Preview containers', containers)
    if live:
        for project in ('cottage-live', 'cottage-https', 'tunnel'):
            section(project, lambda: containers(project))
        section('Live configuration', runtime)
        section('Backup schedule', lambda: query('systemctl','is-active','cottage-backup.timer'))
        section('Backup freshness', backup_status)
    section('Database (t = true, f = false)', lambda: database(live))
    print('End of review. Router forwarding was not checked.')


if __name__ == '__main__':
    if '__file__' not in globals():  # Remote python -c invocation
        review()
        sys.exit(0)
    via = None
    if len(sys.argv) >= 4 and sys.argv[-2] == '--via':
        via = sys.argv[-1]
        if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9-]{0,62}', via):
            sys.exit('Invalid SSH alias')
        sys.argv = sys.argv[:-2]
    live = len(sys.argv) == 4 and sys.argv[2] == '--production'
    follow = sys.argv[2:] == ['--follow-up']
    if (not live and not follow and len(sys.argv) != 2) or not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9-]{0,62}', sys.argv[1]):
        sys.exit('Supply the existing SSH alias matching the server short hostname.')
    if live:
        if len(sys.argv[3]) > 253 or not re.fullmatch(r'(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}', sys.argv[3]):
            sys.exit('Use the bare production hostname.')
        public_checks(sys.argv[3])
    source = Path(__file__).read_text()
    sys.exit(subprocess.call(['ssh', '-t', '-o', 'StrictHostKeyChecking=yes',
                              '-o', 'UpdateHostKeys=no', '-o', 'ConnectTimeout=8',
                              via or sys.argv[1], 'python3 -I -B -c ' + shlex.quote(source) + ' ' + sys.argv[1] + (' --production' if live else ' --follow-up' if follow else '')]))
