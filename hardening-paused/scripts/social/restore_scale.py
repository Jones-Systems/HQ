import sys, os, tempfile, time, json
sys.path.insert(0, sys.argv[1])
import planning.store as ps
from planning.store import Store, StoreError
LIMIT = ps.MAX_IMPORT_ITEMS
EMPTY = {'format': 'jones-planning-export', 'version': 1, 'items': [], 'history': []}
def filled(d, count, name):
    s = Store(os.path.join(d, name)); s._conn.execute('PRAGMA synchronous=OFF')
    for start in range(0, count, 50):
        s.create_batch({'items': [{'title': f'Item {n}', 'notes': 'note ' * 40} for n in range(start, min(count, start + 50))]})
    return s
for count in (5001, 20000):
    with tempfile.TemporaryDirectory(dir='/dev/shm') as d:
        s = filled(d, count, 'p.sqlite3'); export = s.export()
        try: Store(os.path.join(d, 'other.sqlite3')).import_data(export, 'merge'); print(count, 'export -> import elsewhere: ok')
        except StoreError as e: print(count, 'export -> import elsewhere:', e.status, e.payload()['message'])
        _, body, _ = s.import_data(EMPTY, 'replace', 'replace')
        ps.MAX_IMPORT_ITEMS = 10**9   # stands in for the proposed fix on the restore path
        t = time.perf_counter(); _, r, _ = s.restore_backup(body['backup'], 'replace')
        size = os.path.getsize(s.backup_dir / body['backup'])
        print(count, f"restore without the limit: {r['imported']} items in {time.perf_counter()-t:.2f} s, backup {size/2**20:.1f} MiB, same items: {[i['id'] for i in s.export()['items']] == [i['id'] for i in export['items']]}")
        ps.MAX_IMPORT_ITEMS = LIMIT
