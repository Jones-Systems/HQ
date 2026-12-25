"""One failed status write inside the run loop: does the queue keep working afterwards?"""
import sqlite3, sys, tempfile, shutil, time, threading
from pathlib import Path
sys.path.insert(0, '/home/user/hq-wt/social/services/social')
from social_service.service import SocialService
threading.excepthook = lambda a: print('worker thread ended:', a.exc_type.__name__, a.exc_value)
tmp = Path(tempfile.mkdtemp(prefix='hq-social-worker-', dir='/dev/shm'))
service = SocialService(tmp)
real = service.store.finish_run
left = [2]
def finish(*args):
    if left[0]:
        left[0] -= 1
        raise sqlite3.OperationalError('database or disk is full')
    return real(*args)
service.store.finish_run = finish
body = {'tool': 'social-publisher', 'input': {'caption': 'hello', 'format': 'text'}, 'is_example': False}
ids = [service.submit_run(body)[1]['id'] for _ in range(3)]
time.sleep(4)
print('thread alive:', service.runs._thread.is_alive())
print('statuses 4 s later:', [service.get_run(i)[1]['status'] for i in ids])
for _ in range(6):
    try: service.submit_run(body)
    except Exception as exc: print('submit:', type(exc).__name__, exc); break
time.sleep(1)
print('all:', [r['status'] for r in service.store.recent_runs()])
service.close(); shutil.rmtree(tmp)
