import json, sys, time, unittest
sys.path[:0] = ['/home/user/hq-wt/social/services/social', '/home/user/hq-wt/social/services/social/tests']
from support import ServiceTestCase
class T(ServiceTestCase):
    def test_all(self):
        import http.client
        h = self.harness if hasattr(self, 'harness') else self.start()
        def post(path, raw):
            c = http.client.HTTPConnection('127.0.0.1', h.port, timeout=20)
            c.request('POST', path, raw, {'Content-Type': 'application/json', 'X-Workspace-Token': h.service.token, 'Origin': f'http://127.0.0.1:{h.port}'})
            r = c.getresponse(); out = r.status, r.read()[:160]; c.close(); return out
        half = '\\ud83c'
        def run(name, tool, inp):
            status, body = post('/api/runs', '{"tool":"%s","input":%s,"is_example":false}' % (tool, inp))
            if status == 201:
                rid = json.loads(body.split(b',')[0] + b'}')['id'] if body.startswith(b'{"id"') else None
                for _ in range(100):
                    rec = [r for r in h.service.store.recent_runs()][0]
                    if rec['status'] not in ('queued', 'running'): break
                    time.sleep(.05)
                print(name, status, rec['status'], rec.get('error'))
            else: print(name, status, body)
        run('run half emoji x-studio', 'x-studio', '{"notes":"hello %s there","format":"short_post","audience":"a","intent":"b"}' % half)
        run('run half emoji publisher', 'social-publisher', '{"caption":"hello %s","format":"text"}' % half)
        run('run 1e999', 'social-publisher', '{"caption":"hello","format":"text","x":1e999}')
        run('run deep', 'social-publisher', '{"caption":"hello","format":"text","x":%s}' % ('[' * 900 + ']' * 900))
        for label, text in (('source half emoji content', json.dumps(json.dumps([{'title': '\ud83c'}]))), ('source ok', '"[]"')):
            print(label, post('/api/sources', '{"name":"n","kind":"feed-items","file_name":"f.json","text":%s,"as_of":""}' % text))
        print('source half emoji name', post('/api/sources', '{"name":"n%s","kind":"feed-items","file_name":"f.json","text":"[1]","as_of":""}' % half))
        print('project half emoji', post('/api/brands/default/project', '{"project_id":"p%s"}' % half))
        print('project ok', post('/api/brands/default/project', '{"project_id":"p"}'))
unittest.main(argv=['x'])
