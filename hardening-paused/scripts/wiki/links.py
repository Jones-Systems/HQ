import re,os,subprocess,sys
R='/home/user/hq-wt/wiki/'
fs=subprocess.check_output(['git','-C',R,'ls-files','README.md','AGENTS.md','services/README.md','docs/dev-preview.md','docs/guides','docs/shared-agent-guidance.md','docs/ui-map','modules/wiki'],text=True).split()
def slug(h):
    h=re.sub(r'`|\*','',h.strip()); h=re.sub(r'\[([^\]]*)\]\([^)]*\)',r'\1',h).lower()
    return re.sub(r'\s','-',re.sub(r'[^\w\s-]','',h))
def anchors(p):
    out={}; s=set()
    for l in re.sub(r'(?ms)^```.*?^```','',open(p).read()).splitlines():
        m=re.match(r'#{1,6}\s+(.*?)\s*#*$',l)
        if m:
            a=slug(m[1]); n=out.get(a,0); out[a]=n+1; s.add(a if n==0 else f'{a}-{n}')
    return s
n=0
for f in fs:
    if not f.endswith('.md'): continue
    t=re.sub(r'(?ms)^```.*?^```','',open(R+f).read())
    for m in re.finditer(r'\]\(([^)\s]+)\)',t):
        u=m[1]
        if re.match(r'[a-z]+:',u): continue
        n+=1; p,_,a=u.partition('#'); q=os.path.normpath(os.path.join(R,os.path.dirname(f),p)) if p else R+f
        if not os.path.exists(q): print('MISSING',f,u); continue
        if a and q.endswith('.md') and a not in anchors(q): print('ANCHOR',f,u)
    for m in re.finditer(r'`((?:apps|modules|packages|services|tools|docs|tests)/[A-Za-z0-9_./-]+\.[a-z]+)`',t):
        n+=1
        if not os.path.exists(R+m[1]): print('PATH',f,m[1])
print(n,'references checked')
