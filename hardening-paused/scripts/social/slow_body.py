import json, socket, sys, time, unittest
sys.path[:0] = ['/home/user/hq-wt/social/services/social', '/home/user/hq-wt/social/services/social/tests']
from support import ServiceTestCase
from social_service.extensions import parse_source
class T(ServiceTestCase):
    def test_slow(self):
        h = self.harness; handler = None
        import gc
        from http.server import BaseHTTPRequestHandler
        for cls in BaseHTTPRequestHandler.__subclasses__():
            if cls.__qualname__.startswith('make_handler'): cls.timeout = 1
        s = socket.create_connection(('127.0.0.1', h.port), timeout=10)
        s.sendall((f'POST /api/content HTTP/1.1\r\nHost: 127.0.0.1:{h.port}\r\nOrigin: http://127.0.0.1:{h.port}\r\nX-Workspace-Token: {h.token}\r\nContent-Type: application/json\r\nContent-Length: 100\r\n\r\n' + '{"title":').encode())
        data = b''
        t = time.time()
        while True:
            try: chunk = s.recv(4096)
            except OSError as e: print('client:', e); break
            if not chunk: break
            data += chunk
        print(f'{time.time()-t:.1f}s', data.split(b'\r\n')[0], b'connection: close' in data.lower(), data[-90:])
    def test_lines(self):
        for sep in ('\n', '\n'):
            raw = json.dumps({'answer': 'one' + chr(0x2028) + 'two'}, ensure_ascii=False) + '\n' + json.dumps({'answer': 'x'}) + '\n'
        try: print(parse_source({'name': 'n', 'kind': 'search-answers', 'file_name': 'a.jsonl', 'text': raw, 'as_of': ''})[0]['records'])
        except Exception as e: print(type(e).__name__, e)
unittest.main(argv=['x'])
