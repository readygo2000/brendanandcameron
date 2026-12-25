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
    if addr in ('*', ''):
        return 'all'
    ip = ipaddress.ip_address(addr.strip('[]').split('%')[0])
    return 'v%d-%s' % (ip.version, 'loopback' if ip.is_loopback else
                       'all' if ip.is_unspecified else 'interface')


def listeners():
    ports = set()
    for line in query('ss', '-H', '-lntu').splitlines():
        fields = line.split()
        host, port = fields[4].rsplit(':', 1)
        ports.add((fields[0], scope(host), int(port)))
    return '\n'.join(f'{proto} {binding} {port}' for proto, binding, port in sorted(ports))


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
    security = sum('-security' in line.split()[0] for line in packages)
    return (f'Cached APT list only: {len(packages)} upgradable, {security} security-labelled\n'
            f'Reboot requested: {Path("/var/run/reboot-required").exists()}')


def containers():
    fmt = '{{.Name}}|{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{end}}|{{.HostConfig.NetworkMode}}|{{json .NetworkSettings.Ports}}'
    ids = query('sudo', '-n', 'docker', 'ps', '-aq', '--filter',
                'label=com.docker.compose.project=cottage-stage').split()
    if not ids:
        return 'UNVERIFIED (no preview containers found)'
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


def database():
    return query('sudo', '-n', 'docker', 'exec', '-i', 'cottage-stage-db-1',
                 'psql', '-XqAtw', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres', sql=SQL)


def review():
    if 'SSH_CONNECTION' not in os.environ or query('hostname', '-s') != sys.argv[1]:
        sys.exit('Unexpected host. Stopped before sudo.')
    print('Host verified. Read-only preview review.', flush=True)
    subprocess.run(['sudo', '-v'], check=True)
    section('Firewall', firewall)
    section('Listening sockets', listeners)
    section('SSH policy for this connection', ssh_policy)
    section('Updates', updates)
    for timer in ('apt-daily.timer', 'apt-daily-upgrade.timer'):
        section(timer, lambda: query('systemctl', 'is-active', timer))
    section('Preview containers', containers)
    section('Database (t = true, f = false)', database)
    print('End of review. Router forwarding and public reachability are outside this check.')


if __name__ == '__main__':
    if '__file__' not in globals():  # Remote python -c invocation
        review()
        sys.exit(0)
    if len(sys.argv) != 2 or not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9-]{0,62}', sys.argv[1]):
        sys.exit('Supply the existing SSH alias matching the server short hostname.')
    source = Path(__file__).read_text()
    sys.exit(subprocess.call(['ssh', '-t', '-o', 'StrictHostKeyChecking=yes',
                              '-o', 'UpdateHostKeys=no', '-o', 'ConnectTimeout=8',
                              sys.argv[1], 'python3 -I -B -c ' + shlex.quote(source) + ' ' + sys.argv[1]]))
