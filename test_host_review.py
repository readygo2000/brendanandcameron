import runpy
import shlex
import unittest
from unittest.mock import patch


class Review(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch("sys.argv", ["review-host.py", "testhost"]))
        self.code = runpy.run_path('review-host.py')
        self.env = self.code['review'].__globals__

    def test_launch(self):
        with patch('subprocess.call', return_value=0) as ssh, self.assertRaises(SystemExit):
            runpy.run_path('review-host.py', run_name='__main__')
        cmd = ssh.call_args.args[0]
        self.assertEqual(cmd[-2], 'testhost')
        source = shlex.split(cmd[-1])[-2]
        with patch('subprocess.run') as run, patch.dict('os.environ', {}, clear=True), self.assertRaises(SystemExit):
            exec(source, {'__name__': '__main__'})
        run.assert_not_called()

    def test_report(self):
        def fake(*args, **kwargs):
            return {'ss': 'tcp LISTEN 0 100 [::]:22 [::]:*\ntcp LISTEN 0 1 127.0.0.1:8787 *:*',
                    'sudo': 'Status: active\n22/tcp ALLOW IN 192.168.1.0/24 # comment'}[args[0]]
        with patch.dict(self.env, query=fake):
            self.assertEqual(self.code['firewall'](), 'Status: active\nALLOW 22/tcp source=restricted')
            self.assertEqual(self.code['listeners'](), 'tcp v4-loopback 8787\ntcp v6-all 22')

    def test_docker(self):
        info = '/web|running||bridge|{"80/tcp":[{"HostIp":"127.0.0.1","HostPort":"8787"}]}'
        with patch.dict(self.env, query=lambda *args: 'abc' if 'ps' in args else info):
            self.assertEqual(self.code['containers'](), 'web running no health check v4-loopback:8787->80/tcp')

    def test_database(self):
        def fake(*args, sql):
            self.assertIn('BEGIN READ ONLY;', sql)
            self.assertTrue(sql.strip().endswith('ROLLBACK;'))
            self.assertIn('cottage-stage-db-1', args)
        with patch.dict(self.env, query=fake):
            self.code['database']()

    def test_full_remote_report(self):
        from contextlib import redirect_stdout
        from io import StringIO
        with patch('subprocess.call', return_value=0) as ssh, self.assertRaises(SystemExit):
            runpy.run_path('review-host.py', run_name='__main__')
        source = shlex.split(ssh.call_args.args[0][-1])[-2]
        def fake(cmd, **kwargs):
            from subprocess import CompletedProcess
            if tuple(cmd[:2]) == ('sudo', '-n'):
                cmd = cmd[2:]
            output = {'hostname': 'testhost', 'sudo': '', 'ufw': 'Status: inactive',
                      'ss': 'tcp LISTEN 0 5 0.0.0.0:22 *:*', 'id': 'test',
                      '/usr/sbin/sshd': 'passwordauthentication no',
                      'apt': 'Listing...', 'systemctl': 'active',
                      'docker': 'abc'}.get(cmd[0])
            if 'inspect' in cmd:
                output = '/db|running|healthy|bridge|{"5432/tcp":null}'
            if 'exec' in cmd:
                output = 'Anonymous schema usage|f'
            self.assertIsNotNone(output)
            return CompletedProcess(cmd, 0, stdout=output)
        out = StringIO()
        with patch('subprocess.run', side_effect=fake), patch.dict('os.environ', SSH_CONNECTION='192.0.2.1 8888 192.0.2.2 22'), redirect_stdout(out), self.assertRaises(SystemExit) as stop:
            exec(source, {'__name__': '__main__'})
        self.assertEqual(stop.exception.code, 0)
        self.assertNotIn('192.0.2', out.getvalue())
        self.assertNotIn('UNVERIFIED', out.getvalue())
        self.assertIn('Anonymous schema usage|f', out.getvalue())

    def test_alias_and_public_output(self):
        from contextlib import redirect_stdout
        from io import StringIO
        from subprocess import CompletedProcess
        def fake(cmd, **kwargs):
            self.assertEqual(cmd[0], 'curl')
            self.assertNotIn('-L',cmd)
            url = cmd[-1]
            if '/authorize' in url:
                data = '302|https://accounts.google.com/o?state=private&redirect_uri=https://wrong.invalid/auth/v1/callback||'
            elif url.endswith('/'):
                data = "200||no-store|frame-ancestors 'none'"
            else:
                data = ('401' if url.endswith(('devices','cta-arrivals')) else '403')+'|||'
            return CompletedProcess(cmd,0,stdout=data)
        out = StringIO()
        args = ['review-host.py','testhost','--production','example.org','--via','testhost-remote']
        with patch('sys.argv',args), patch('subprocess.call',return_value=0) as ssh, patch('subprocess.run',side_effect=fake), redirect_stdout(out), self.assertRaises(SystemExit):
            runpy.run_path('review-host.py',run_name='__main__')
        cmd = ssh.call_args.args[0]
        self.assertEqual(cmd[-2], 'testhost-remote')
        self.assertEqual(shlex.split(cmd[-1])[-2:], ['testhost','--production'])
        self.assertEqual(out.getvalue().count('PASS'),5)
        self.assertIn('REVIEW unexpected OAuth',out.getvalue())
        self.assertNotIn('private',out.getvalue())

    def test_live_database(self):
        def fake(*args,sql):
            self.assertTrue(sql.strip().startswith('BEGIN READ ONLY;'))
            self.assertTrue(sql.strip().endswith('ROLLBACK;'))
            self.assertIn('cottage_review.live_devices',sql)
            self.assertIn('cottage_review.guest_list()',sql)
            self.assertNotIn('COMMIT;',sql)
        with patch.dict(self.env,query=fake):
            self.code['database'](True)

    def test_scoped_ipv6(self):
        for addr in ('[fd00::1%eth0]', '[fd00::1]%eth0', 'fd00::1%eth0'):
            self.assertEqual(self.code['scope'](addr), 'v6-interface')

    def test_partial_listener_output(self):
        rows = 'tcp LISTEN 0 10 *:22 *:*\nunexpected private-data'
        table = 'header\n0: 0100007F:22D3 00000000:0000 0A\n'
        with patch.dict(self.env, query=lambda *args: rows), patch('pathlib.Path.read_text',return_value=table):
            result = self.code['listeners']()
        self.assertIn('tcp all 22',result)
        self.assertIn('tcp v4-loopback 8915',result)
        self.assertIn('skipped 1',result)
        self.assertNotIn('private-data',result)

    def test_follow_up(self):
        args = ['review-host.py','testhost','--follow-up','--via','testhost-remote']
        with patch('sys.argv',args), patch('subprocess.call',return_value=0) as ssh, self.assertRaises(SystemExit):
            runpy.run_path('review-host.py',run_name='__main__')
        cmd = ssh.call_args.args[0]
        self.assertEqual(shlex.split(cmd[-1])[-2:], ['testhost','--follow-up'])
        def fake(*args):
            return {'hostname':'testhost','ss':'tcp LISTEN 0 10 *:22 *:*',
                    'apt':'example/noble-security 1.2 amd64'}[args[0]]
        with patch.dict(self.env,query=fake), patch.dict('os.environ',SSH_CONNECTION='test'), patch('sys.argv',args[:3]), patch('subprocess.run') as run, patch('builtins.print'):
            self.code['review']()
            run.assert_not_called()
            self.assertIn('Security packages: example',self.code['updates']())
