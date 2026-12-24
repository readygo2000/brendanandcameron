"""Local on/off plugs. A failed read or write never triggers a cloud retry."""
from contextlib import closing
from ipaddress import ip_address, ip_network
import threading
import time

gate = threading.Lock()


def validate(row):
    network = ip_network('__CC_NETWORK__')
    ip = ip_address(row['ip'])
    if (ip not in network or ip in (network.broadcast_address, network.network_address)
            or row['version'] not in ('3.3', '3.4') or not row['id']
            or len(row['key'].encode()) != 16 or not row['dp'].isdigit()
            or not 1 <= int(row['dp']) <= 255):
        raise ValueError('Invalid outlet settings')


def connect(row):
    import tinytuya
    plug = tinytuya.OutletDevice(row['id'], row['ip'], row['key'])
    plug.set_version(float(row['version']))
    plug.set_socketTimeout(2)
    plug.set_socketRetryLimit(1)
    return plug


class IdentityMismatch(ValueError):
    pass


class StatusError(ValueError):
    def __init__(self, reply):
        code = str(reply.get('Err', '')) if isinstance(reply, dict) else ''
        self.code = code if len(code) == 3 and code.isascii() and code.isdigit() else ''
        super().__init__('No usable status')


def points(plug, ident):
    reply = plug.status()
    if isinstance(reply, dict) and any(k in reply and reply[k] != ident for k in ('devId', 'gwId')):
        raise IdentityMismatch('Outlet identity changed')
    if (not isinstance(reply, dict) or 'Error' in reply or 'Err' in reply
            or not isinstance(reply.get('dps'), dict)):
        raise StatusError(reply)
    return {str(k): v for k, v in reply['dps'].items() if type(v) is bool}


def control(row, action):
    if action not in ('on', 'off') or not gate.acquire(blocking=False):
        return False
    try:
        validate(row)
        state, dp = action == 'on', row['dp']
        with closing(connect(row)) as plug:
            if points(plug, row['id'])[dp] is state:
                return True
            plug.set_value(int(dp), state)
            for delay in (0.4, 0.8):
                time.sleep(delay)
                if points(plug, row['id'])[dp] is state:
                    return True
        return False
    except Exception:
        return False
    finally:
        gate.release()
