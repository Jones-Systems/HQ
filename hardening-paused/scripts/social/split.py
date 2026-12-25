import sys, os, tempfile, json
sys.path.insert(0, sys.argv[1])
from planning.store import Store
E = {'format': 'jones-planning-export', 'version': 1, 'items': [], 'history': []}
with tempfile.TemporaryDirectory(dir='/dev/shm') as d:
    s = Store(os.path.join(d, 'p.sqlite3')); s._conn.execute('PRAGMA synchronous=OFF')
    for n in range(101): s.create_batch({'items': [{'title': f'I{n}-{i}'} for i in range(50 if n < 100 else 1)]})
    before = s.export(); _, b, _ = s.import_data(E, 'replace', 'replace')
    data = json.loads((s.backup_dir / b['backup']).read_text())
    for part in (data['items'][:5000], data['items'][5000:]):
        ids = {i['id'] for i in part}
        s.import_data({**data, 'items': part, 'history': [h for h in data['history'] if h['item_id'] in ids]}, 'merge')
    after = s.export(); print('items back:', len(after['items']), 'same ids:', {i['id'] for i in before['items']} == {i['id'] for i in after['items']}, 'history', len(before['history']), len(after['history']))
