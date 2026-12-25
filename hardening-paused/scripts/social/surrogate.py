import json, sys, tempfile
from pathlib import Path
sys.path.insert(0, '/home/user/hq-wt/social/services/social')
from social_service.service import SocialService
s = SocialService(Path(tempfile.mkdtemp(dir='/dev/shm')), start_runs=False)
half = json.loads('"\\ud83c"')
for body in ({'title': 'a' * 199 + half, 'body': 'x'}, {'title': 'a' * 199 + '🎉', 'body': 'x'}):
    try: print(s.save_content(body)[0])
    except Exception as e: print(type(e).__name__, e)
