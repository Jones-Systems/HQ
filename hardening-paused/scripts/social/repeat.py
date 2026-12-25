import sys, os, tempfile
sys.path.insert(0, sys.argv[1])
from planning.store import Store
E = {'format': 'jones-planning-export', 'version': 1, 'items': [], 'history': []}
with tempfile.TemporaryDirectory(dir='/dev/shm') as d:
    s = Store(os.path.join(d, 'p.sqlite3')); s.create_batch({'items': [{'title': 'A'}]})
    a = s.import_data(E, 'replace', 'replace', 'req-import-1', 'fp1'); b = s.import_data(E, 'replace', 'replace', 'req-import-1', 'fp1')
    print('import  replayed:', a[2], b[2], 'backups', len(s.list_backups()))
    n = a[1]['backup']; a = s.restore_backup(n, 'replace', 'req-restore-1', 'fp2'); b = s.restore_backup(n, 'replace', 'req-restore-1', 'fp2')
    print('restore replayed:', a[2], b[2], 'backups', len(s.list_backups()), 'items', len(s.export()['items']))
