import sys, tempfile, os
sys.path.insert(0, '/tmp/claude-0/s/438329747010/scratchpad/social/pl3/services/planner')
from planning.store import Store, StoreError
import planning.store as ps
with tempfile.TemporaryDirectory(dir='/dev/shm') as d:
    s = Store(os.path.join(d, 'p.sqlite3'))
    s._conn.execute('PRAGMA synchronous=OFF')
    for n in range(101):
        s.create_batch({'items': [{'title': f'Item {n}-{i}'} for i in range(50 if n < 100 else 1)]})
    print('stored', len(s.snapshot()['items']))
    st, body, _ = s.import_data({'format': 'jones-planning-export', 'version': 1, 'items': [], 'history': []}, 'replace', 'replace')
    print('replace', st, body, 'left', len(s.snapshot()['items']))
    try:
        print('restore', s.restore_backup(body['backup'], 'replace'))
    except StoreError as e:
        print('restore', e.status, e.payload())
