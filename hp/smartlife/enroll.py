"""Enroll an outlet only after two locally observed, manually initiated changes."""
from contextlib import closing
from getpass import getpass, GetPassWarning
from pathlib import Path
import json
import os
import sys
import tempfile
import warnings

from discover import main
from local_lamp import connect, points, validate

LAMPS = __CC_LAMPS__


def identify(before, changed, restored):
    if not before or before != restored or before.keys() != changed.keys():
        raise ValueError()
    dp, = [k for k in before if before[k] != changed[k]]
    return dp


def run():
    if not sys.stdin.isatty():
        raise SystemExit('Interactive terminal required.')
    os.umask(0o077)
    warnings.simplefilter("error", GetPassWarning)
    folder = Path('/output')
    mapping = json.loads((folder / 'lamps.json').read_text())
    if set(mapping) != set(LAMPS.values()):
        raise SystemExit('Check the saved mapping against this household.')
    for i, name in enumerate(LAMPS, 1):
        print(i, name)
    choice = int(input('Choose one lamp number: '))
    if not 1 <= choice <= len(LAMPS):
        raise ValueError()
    name = list(LAMPS)[choice-1]
    uid = LAMPS[name]
    row = mapping[uid]
    if row['name'] != name or row['method'] != 'Virtual ID':
        raise ValueError()
    addresses = {}
    devices = main(addresses)
    ident = row['id']
    ip, = [ip for ip, ids in addresses.items() if ident in ids]
    if addresses[ip] != {ident} or devices.get(ident) != row['version']:
        raise ValueError()
    entry = dict(id=ident, ip=ip, version=row['version'], key=getpass('Local key (hidden): '))
    validate(dict(entry, dp='1'))
    with closing(connect(entry)) as plug:
        first = points(plug, ident)
        if not first:
            raise ValueError()
        input('Toggle only ' + name + ' manually. Press Enter once it changes. ')
        second = points(plug, ident)
        input('Restore the original state manually, then press Enter. ')
        entry['dp'] = identify(first, second, points(plug, ident))
    validate(entry)
    path = folder / 'local.json'
    rows = json.loads(path.read_text()) if path.exists() else {}
    if uid in rows and rows[uid]['id'] != ident:
        raise ValueError()
    rows[uid] = entry
    if any(len({r[k] for r in rows.values()}) != len(rows) for k in ('ip', 'id')):
        raise ValueError()
    print('Verified', name, 'through local reads. No device commands sent.')
    if input('Type SAVE to store or replace its plaintext key on the HP (owner only): ') != 'SAVE':
        return
    with tempfile.NamedTemporaryFile(dir=folder, mode='w', delete=False) as f:
        json.dump(rows, f)
    os.replace(f.name, path)
    print('Saved', len(rows), 'of', len(LAMPS), 'lamps. Preview unchanged.')


if __name__ == '__main__':
    try:
        run()
    except Exception:
        sys.exit('Could not verify this lamp. Restore its previous state and check the mapping and key.')
