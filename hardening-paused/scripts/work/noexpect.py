import re,glob
for f in sorted(glob.glob('/home/user/hq-wt/work/modules/work/**/test/*.ts*', recursive=True)):
    s=open(f).read()
    for m in re.finditer(r"^( *)(?:it|test)(?:\.each\([\s\S]*?\))?\((['\"`])(.*?)\2", s, re.M):
        ind=m.group(1); end=re.search(r"^"+ind+r"\}(?:\)|, )", s[m.end():], re.M)
        body=s[m.start(): m.end()+(end.start() if end else 400)]
        if 'expect' not in body and 'zz-' not in f: print(f.split('modules/work/')[1], m.group(3)[:110])
