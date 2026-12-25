import json, subprocess, sys, zoneinfo
names = sorted(zoneinfo.available_timezones())
js = "const n=JSON.parse(process.argv[1]);const bad=[];const canon={};for(const z of n){try{canon[z]=new Intl.DateTimeFormat('en-US',{timeZone:z}).resolvedOptions().timeZone}catch{bad.push(z)}}const c=[...new Set(Object.values(canon))];console.log(JSON.stringify({bad,c,all:Intl.supportedValuesOf('timeZone')}))"
out = json.loads(subprocess.run(['node', '-e', js, json.dumps(names)], capture_output=True, text=True, check=True).stdout)
have = set(names)
print('python zones', len(names), '| refused by Node:', out['bad'])
print('names Node reports that Python here lacks:', sorted((set(out['c']) | set(out['all'])) - have))
