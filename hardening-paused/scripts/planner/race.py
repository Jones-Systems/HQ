# concurrent writers on one store through HTTP, with SIGKILL mid-stream, then integrity and exactly-once check
import subprocess, sys, os, re, threading, http.client, json, time, signal, sqlite3, tempfile, uuid
W='/home/user/hq-wt/planner/services/planner'
d=tempfile.mkdtemp(dir='/dev/shm'); db=os.path.join(d,'p.sqlite3')
def start():
    p=subprocess.Popen([sys.executable,'-m','planning','--data',db,'--port','0'],cwd=W,env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1','PYTHONUNBUFFERED':'1'},stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True)
    while True:
        m=re.search(r':(\d+)/',p.stdout.readline())
        if m: return p,int(m.group(1))
acked={}; sent={}
for round_ in range(6):
    p,port=start(); stop=False
    def work(k):
        c=http.client.HTTPConnection('127.0.0.1',port,timeout=5); i=0
        while not stop:
            rid=uuid.uuid4().hex; title=f'{round_}-{k}-{i}'; i+=1; sent[rid]=title
            try:
                c.request('POST','/api/items',json.dumps({'fields':{'title':title}}),{'content-type':'application/json','x-planning-request':'1','x-request-id':rid})
                r=c.getresponse(); b=r.read()
                if r.status==201: acked[rid]=(title,json.loads(b)['item']['id'])
            except Exception: return
    ts=[threading.Thread(target=work,args=(k,)) for k in range(8)]; [t.start() for t in ts]
    time.sleep(0.7); p.send_signal(signal.SIGKILL); p.wait(); stop=True; [t.join() for t in ts]
con=sqlite3.connect(db)
ids={r[0]:r[1] for r in con.execute('select id, json_extract(data, "$.title") from items')} if 'data' in [c[1] for c in con.execute('pragma table_info(items)')] else {r[0]:r[1] for r in con.execute('select id,title from items')}
print('integrity',con.execute('pragma integrity_check').fetchone()[0],'sent',len(sent),'acked',len(acked),'stored',len(ids))
print('acked but missing',sum(1 for t,i in acked.values() if ids.get(i)!=t),'duplicate titles',len(ids)-len(set(ids.values())))
v=con.execute("select count(*) from history where action='created'").fetchone()[0]; print('created history rows',v)
con.close(); import shutil; shutil.rmtree(d)
