"""Time GET /api/workspace's body with growing drafts, runs and stored sources."""
import json, sys, tempfile, shutil, time, uuid
from pathlib import Path
sys.path.insert(0, '/home/user/hq-wt/social/services/social')
from social_service.service import SocialService
def measure(drafts, runs, sources, source_kb):
    tmp = Path(tempfile.mkdtemp(prefix='hq-social-perf-', dir='/dev/shm'))
    service = SocialService(tmp, start_runs=False)
    db = service.store._db
    db.execute('BEGIN')
    for i in range(drafts):
        db.execute("INSERT INTO content VALUES (?,?,?,'default','X','2026-12-01',NULL,'[]',0,1,'2026-12-01T00:00:00+00:00')", (uuid.uuid4().hex, f'Draft {i}', 'word ' * 400))
    for i in range(runs):
        db.execute("INSERT INTO runs(id,tool,status,is_example,created_at,finished_at,error,source_ids) VALUES (?,'x-studio','succeeded',0,?,?,NULL,'[]')", (uuid.uuid4().hex, f'2026-01-01T00:00:{i:06d}', '2026'))
    db.execute('COMMIT')
    rows = [{'id': f'item-{i}', 'title': 'x' * 60, 'score': i} for i in range(source_kb * 10)]
    for i in range(sources):
        service.extensions.put('source', dict(id=uuid.uuid4().hex, name=f's{i}', kind='feed-items', file_name='f.json', sha256=f'{i:064x}', bytes=1, records=1, as_of=None, archived=0, imported_at='2026', content=rows))
    best = min(_time(service) for _ in range(3))
    size = len(json.dumps(service.workspace()[1]))
    service.close(); shutil.rmtree(tmp)
    print(f'drafts={drafts:5} runs={runs:6} sources={sources:4} x {source_kb:4} KB  ->  {best*1000:8.1f} ms  reply {size/1e6:.2f} MB')
def _time(service):
    start = time.perf_counter(); service.workspace(); return time.perf_counter() - start
for case in [(50, 50, 0, 0), (1000, 5000, 0, 0), (1000, 200, 20, 100), (1000, 200, 20, 1000), (1000, 5000, 100, 10), (1000, 20000, 100, 10)]: measure(*case)
