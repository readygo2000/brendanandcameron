"""Remove retired lighting URLs only from the two private preview configs."""
import json
import os
from pathlib import Path
import socket
import stat
import sys
import tempfile


def check(condition):
    if not condition:
        raise ValueError("Unexpected configuration")


def clean(folder, apply=False):
    changes = []
    for name, drop in [('pilot', {'on', 'off'}), ('lights', {'lights'})]:
        path = folder/name/'config.json'
        check(path.resolve() == path)
        info = path.lstat()
        check(stat.S_ISREG(info.st_mode) and info.st_uid == os.getuid()
              and info.st_nlink == 1 and not info.st_mode & 0o077)
        raw = path.read_bytes()
        data = json.loads(raw)
        check(isinstance(data, dict) and all(isinstance(data.get(k), str) for k in ('bus', 'rail')))
        retired = [data.pop(k) for k in drop if k in data]
        if name == 'lights':
            check(all(isinstance(mapping, dict) and all(isinstance(pair, dict) for pair in mapping.values())
                      for mapping in retired))
            retired = [url for mapping in retired for pair in mapping.values() for url in pair.values()]
        check(all(isinstance(url, str) and url.startswith('https://maker.ifttt.com/trigger/') for url in retired))
        check('maker.ifttt.com' not in json.dumps(data).lower())
        changes.append((path, raw, data, len(retired)))
    for path, raw, data, count in changes:
        if apply and json.loads(raw) != data:
            with tempfile.NamedTemporaryFile(dir=path.parent, mode='w', delete=False) as out:
                tmp = Path(out.name)
                try:
                    json.dump(data, out)
                    out.flush()
                    os.fsync(out.fileno())
                    check(path.read_bytes() == raw and path.resolve() == path)
                    os.replace(tmp, path)
                finally:
                    tmp.unlink(missing_ok=True)
        if apply:
            check(json.loads(path.read_bytes()) == data)
        print(path.parent.name, 'URLs removed' if apply else 'URLs found', count)


if __name__ == '__main__':
    try:
        check(len(sys.argv) == 3 and sys.argv[1] == socket.gethostname().split('.')[0])
        check(sys.argv[2] in ('--check', '--apply'))
        stage = Path.home()/'cottage-stage'
        check((stage/'.private-preview').is_file())
        clean(stage/'hp', sys.argv[2] == '--apply')
    except Exception:
        sys.exit('Stopped. Check host, private preview marker and file formats or permissions. Run --check to confirm state.')
