import sys, tempfile, os, time, json
sys.path.insert(0, '/home/user/hq-wt/planner/services/planner')
from planning.store import Store
from planning.server import PlanningApp, json_response
with tempfile.TemporaryDirectory(dir='/dev/shm') as d:
    s = Store(os.path.join(d, 'p.sqlite3')); s._conn.execute('PRAGMA synchronous=OFF')
    for n in range(40):
        s.create_batch({'items': [{'title': f'Item {n}-{i}', 'status': 'done', 'notes': 'x'*400, 'next_steps': [{'text': 'a'}]*3,
          'dates': [{'kind':'deadline','precision':'day','value':'2026-11-14','time':'09:00','tz':'America/New_York'}, {'kind':'target','precision':'month','value':'2027-01'}]} for i in range(50)]})
    def t(name, fn, n=5):
        xs = []
        for _ in range(n):
            a = time.perf_counter(); fn(); xs.append((time.perf_counter()-a)*1000)
        print(f'{name}: median {sorted(xs)[n//2]:.1f} ms')
    t('snapshot 2000 items', s.snapshot)
    t('snapshot+json', lambda: json_response(200, s.snapshot()))
    t('version', s.api_version)
    t('export', s.export)
    items = s.snapshot()['items']; it = items[1000]
    rev = [it['revision']]
    def move():
        _, b, _ = s.move_item(it['id'], rev[0], 'done', place='top' if rev[0] % 2 else 'bottom'); rev[0] = b['item']['revision']
    t('move in 2000-item column', move)
    t('create', lambda: s.create_item({'title': 'x'}))
    p = s._conn.execute("EXPLAIN QUERY PLAN SELECT id FROM items WHERE status='done' AND id<>'a' ORDER BY position, created_at, id").fetchall(); print([tuple(r) for r in p])
