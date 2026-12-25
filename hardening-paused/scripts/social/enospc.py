"""Run inside a private mount namespace with a tiny tmpfs at argv[1]: a real ENOSPC during COMMIT."""
import sys
from pathlib import Path
sys.path.insert(0, '/home/user/hq-wt/social/services/social')
from social_service.service import SocialService
root = Path(sys.argv[1]); data = root / 'data'; data.mkdir()
service = SocialService(data, start_runs=False)
db = service.store._db
service.save_content({'title': 'before', 'body': 'x'})
filler = root / 'filler'
with filler.open('wb', buffering=0) as out:
    try:
        while True: out.write(b'f' * 4096)
    except OSError as exc: print('filled:', exc)
for attempt in range(3):
    try:
        service.save_content({'title': f'while full {attempt}', 'body': 'y' * 30000}); print('save while full: ok')
    except Exception as exc:
        print('save while full:', type(exc).__name__, exc, '| open transaction:', db.in_transaction)
filler.unlink()
print('titles shown:', [d['title'] for d in service.workspace()[1]['content']])
try: print('save after space is back:', service.save_content({'title': 'after', 'body': 'z'})[0])
except Exception as exc: print('save after space is back:', type(exc).__name__, exc)
service.store.close()
again = SocialService(data, start_runs=False)
print('titles after restart:', [d['title'] for d in again.workspace()[1]['content']])
again.store.close()
