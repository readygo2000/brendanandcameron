"""Build the preview's private routing table. Never silently downgrade a lamp."""
import json
import os
from pathlib import Path
import tempfile

from local_lamp import validate


def routes(mode, local, previous, switches, matched):
    lamps = __CC_LAMPS__
    ids = set(lamps.values())
    if not set(local) <= ids or set(switches) != set(__CC_SWITCH_IDS__):
        raise ValueError()
    if mode not in ('enrolled', 'local') or (mode == 'local' and set(local) != ids):
        raise ValueError()
    for name, uid in lamps.items():
        if uid in local:
            row, match = local[uid], matched[uid]
            validate(row)
            if (match['name'] != name or match['method'] != 'Virtual ID'
                    or any(match[k] != row[k] for k in ('id', 'version'))):
                raise ValueError()
    for field in ('id', 'ip'):
        if len({r[field] for r in local.values()}) != len(local):
            raise ValueError()
    cfg = {k: previous[k] for k in ('bus', 'rail')}
    cfg['local_lamps'] = local
    return cfg


def main():
    os.umask(0o077)
    path = Path('lights/config.json')
    local_file = Path('smartlife/output/local.json')
    mode = os.environ.get('LAMP_MODE', 'enrolled')
    local = json.loads(local_file.read_text()) if local_file.exists() else {}
    if local and (local_file.is_symlink() or local_file.stat().st_mode & 0o077):
        raise ValueError()
    if path.exists() and not set(json.loads(path.read_text()).get('local_lamps', {})) <= set(local):
        raise ValueError()
    cfg = routes(mode, local, json.loads(Path('pilot/config.json').read_text()),
                 json.loads(Path('lights/switches.json').read_text())['devices'],
                 json.loads(Path('smartlife/output/lamps.json').read_text()) if local else {})
    with tempfile.NamedTemporaryFile(dir=path.parent, mode='w', delete=False) as f:
        json.dump(cfg, f)
    os.replace(f.name, path)
    print('Local lamps:', len(local))


if __name__ == '__main__':
    try:
        main()
    except Exception:
        raise SystemExit('Check the lamp deployment mode and verified mappings. No new routes saved.')
