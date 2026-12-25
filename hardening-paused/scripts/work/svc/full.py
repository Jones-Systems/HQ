"""Real full disk (tiny private tmpfs), 8 runs queued, then space returns. argv: service root, mount."""
import sys, time, threading
from pathlib import Path
sys.path.insert(0, sys.argv[1])
from social_service.service import SocialService
threading.excepthook = lambda a: print('  worker thread ended:', a.exc_type.__name__, a.exc_value)
root = Path(sys.argv[2]); data = root / 'data'; data.mkdir()
service = SocialService(data, start_runs=False)
body = {'tool': 'social-publisher', 'input': {'caption': 'hello', 'format': 'text'}, 'is_example': False}
N = int(sys.argv[3])
ids = [service.submit_run(body)[1]['id'] for _ in range(N)]
filler = root / 'filler'
with filler.open('wb', buffering=0) as out:
    try:
        while True: out.write(b'f' * 4096)
    except OSError as exc: pass
service.runs.start(); time.sleep(2.5); filler.unlink(); time.sleep(4)
print('  4 s after space came back:', [service.get_run(i)[1]['status'] for i in ids], 'thread alive', service.runs._thread.is_alive())
try: new = service.submit_run(body)[1]['id']; time.sleep(2); print('  a new run:', service.get_run(new)[1]['status'])
except Exception as exc: print('  a new run is refused:', exc)
t = time.monotonic(); service.close(); print('  stop took %.1f s' % (time.monotonic() - t))
service = SocialService(data); print('  after a restart:', sorted({r['status'] for r in service.store.recent_runs()})); service.close()
