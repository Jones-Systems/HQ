import http.server, subprocess, sys, threading, tempfile, shutil, functools, socketserver
root, queries = sys.argv[1], sys.argv[2:]
got = threading.Event(); out = []
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        out.append(self.rfile.read(int(self.headers['content-length'])).decode()); self.send_response(204); self.end_headers(); got.set()
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(H, directory=root)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
for q in queries:
    got.clear(); prof = tempfile.mkdtemp(prefix='wkbench', dir='/dev/shm')
    p = subprocess.Popen(['/usr/bin/google-chrome','--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--window-size=1440,900','--user-data-dir='+prof,f'http://127.0.0.1:{port}/index.html?{q}'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = got.wait(120); p.terminate(); p.wait(20); shutil.rmtree(prof, ignore_errors=True)
    print(root.split('/')[-1], out[-1] if ok else 'TIMEOUT '+q, flush=True)
