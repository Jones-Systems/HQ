"""Real ENOSPC, nothing patched. argv[1] is a tiny private tmpfs. Two runs queued, the disk fills, then space returns."""
import sys, time, threading
from pathlib import Path
sys.path.insert(0, '/home/user/hq-wt/social/services/social')
from social_service.service import SocialService
root = Path(sys.argv[1]); data = root / 'data'; data.mkdir()
service = SocialService(data, start_runs=False)
body = {'tool': 'social-publisher', 'input': {'caption': 'hello', 'format': 'text'}, 'is_example': False}
ids = [service.submit_run(body)[1]['id'] for _ in range(2)]
filler = root / 'filler'
with filler.open('wb', buffering=0) as out:
    try:
        while True: out.write(b'f' * 4096)
    except OSError as exc: print('filled:', exc)
service.runs.start()
time.sleep(2)
filler.unlink()
print('space is back')
ids.append(service.submit_run(body)[1]['id'])
time.sleep(5)
print('worker thread alive:', service.runs._thread.is_alive())
print('statuses 5 s after space came back:', [service.get_run(i)[1]['status'] for i in ids])
service.close()
