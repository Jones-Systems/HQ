"""Fill the file-size limit so SQLite's COMMIT itself fails, then lift it and see whether the store recovers."""
import resource, sys, tempfile, shutil
from pathlib import Path
sys.path.insert(0, '/home/user/hq-wt/social/services/social')
from social_service.service import SocialService

tmp = Path(tempfile.mkdtemp(prefix='hq-social-commit-', dir='/dev/shm'))
service = SocialService(tmp, start_runs=False)
db = service.store._db
try:
    _, first = service.save_content({'title': 'before', 'body': 'x'})
    wal = tmp / 'hq-social.sqlite3-wal'
    soft, hard = resource.getrlimit(resource.RLIMIT_FSIZE)
    resource.setrlimit(resource.RLIMIT_FSIZE, (wal.stat().st_size + 2000, hard))
    try:
        service.save_content({'title': 'during the full disk', 'body': 'y' * 40000})
        print('save during limit: ok')
    except Exception as exc:
        print('save during limit:', type(exc).__name__, exc)
    print('transaction still open:', db.in_transaction)
    resource.setrlimit(resource.RLIMIT_FSIZE, (soft, hard))
    print('titles shown by the workspace:', [d['title'] for d in service.workspace()[1]['content']])
    for title in ('after 1', 'after 2'):
        try:
            print('save after space is back:', service.save_content({'title': title, 'body': 'z'})[0])
        except Exception as exc:
            print('save after space is back:', type(exc).__name__, exc)
finally:
    service.store.close()
again = SocialService(tmp, start_runs=False)
print('titles after restart:', [d['title'] for d in again.workspace()[1]['content']])
again.store.close()
shutil.rmtree(tmp)
