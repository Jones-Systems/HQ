// Synthetic values only. SECRET marks anything that must never be stored.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
const wt='/home/user/hq-wt/design-app';
const now=(await import(wt+'/modules/design/discovery/src/adapters/jones-projects.ts')).mapJonesProjects;
const fixed=(await import('./fixed/adapters/jones-projects.ts')).mapJonesProjects;
const ctx={hostId:'synthetic-host',rootId:'synthetic-root',generation:4,observedAt:'2026-10-20T00:00:00Z',hostFingerprint:'fp'};
const remotes=['ssh://user:12345/more@host.test/x','https://user:12345/more@host.test/x','https://user@host.test/x'];const old=[
 'ssh://git@host.test/team/x.git','ssh://user:SECRET@host.test/x','ssh://SECRET@host.test/x','ssh://user%3ASECRET@host.test/x','ssh://user:@host.test/x','ssh://:SECRET@host.test/x','SSH://user:SECRET@host.test/x',
 'ssh://a@b:SECRET@host.test/x','ssh://user:SECRET/more@host.test/x','ssh://user:SEC#RET@host.test/x','ssh://user:SEC?RET@host.test/x','git+ssh://git@host.test/x','git+ssh://user:SECRET@host.test/x',
 'https://SECRET@host.test/x','https://user:SECRET@host.test/x','https://host.test/x?token=SECRET','https://host.test/x#SECRET','https:/user:SECRET@host.test/x','https:user:SECRET@host.test/x','https::SECRET@host.test/x',
 'ext::ssh://user:SECRET@host.test/x','https::https://user:SECRET@host.test/x',
 'user:SECRET@host.test/x','user:SECRET@host.test:team/x','user:SECRET@host.test:x','SECRET@host.test:team/x','git@host.test:team/x.git','host.test/x?token=SECRET','git@host.test:x?token=SECRET','SECRET@host.test/x',
 '/srv/git/app.git','../app.git','file:///srv/git/app.git','file://user:SECRET@host.test/srv/app.git','C:\\repos\\app','C:/repos/app','.','git@[::1]:team/x','ssh://git@[::1]/team/x','https://host.test//team//x','git://user:SECRET@host.test/x'];
async function run(map,remoteUrl){
  try{const s=await map({projects:[{id:'one',title:'One',workspaceRoot:'/s/one',scripts:[],repositoryIdentity:{canonicalKey:'k',locator:{source:'git-remote',remoteName:'origin',remoteUrl}}}],nextCursor:null},ctx,{complete:true});
    const e=s.entries[0]; const j=JSON.stringify(s); return (e.repoIdentity.normalizedRemote??'(local only)')+(/SECRET|SEC/i.test(j)?'   <-- LEAK':'');}
  catch(x){return 'refuses all: '+x.message}
}
for(const r of remotes) console.log(r.padEnd(46),'| now:',(await run(now,r)).padEnd(52),'| fix:',await run(fixed,r));
