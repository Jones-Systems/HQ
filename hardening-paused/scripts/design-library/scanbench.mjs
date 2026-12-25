// Cost of one project-folder scan on a real (RAM disk) folder.
import {mkdirSync,writeFileSync,rmSync,symlinkSync} from 'node:fs';import path from 'node:path';
const {buildLocalDirectorySnapshot}=await import('/home/user/hq-wt/design-library/modules/design/discovery/node/local-directory.ts');
const png=(n,i)=>{const b=Buffer.alloc(n,i&255);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.writeUInt32BE(i,8);return b};
const opts={rootId:'r',generation:1,observedAt:'2026-01-01T00:00:00.000Z'};
for(const [name,n,withPreview,size,extra] of [['500 projects, no previews',500,0,0,0],['500 projects, one 300 KB preview',500,1,300_000,0],['500 projects, one 3 MB preview',500,1,3_000_000,0],['100 projects + 20,000 loose files',100,1,300_000,20000]]){
  const root=path.join('/dev/shm/dl/scan');rmSync(root,{recursive:true,force:true});mkdirSync(root,{recursive:true});
  for(let i=0;i<n;i++){const d=path.join(root,'project-'+i,'.hq');mkdirSync(withPreview?d:path.dirname(d),{recursive:true});mkdirSync(path.join(root,'project-'+i,'node_modules/a/b/c'),{recursive:true});if(withPreview)writeFileSync(path.join(d,'preview.png'),png(size,i))}
  for(let i=0;i<extra;i++)writeFileSync(path.join(root,'note-'+i+'.txt'),'');
  symlinkSync(root,path.join(root,'cycle'));symlinkSync('/etc',path.join(root,'outside'));
  const t=performance.now();let peak=0;const timer=setInterval(()=>{peak=Math.max(peak,process.memoryUsage().rss)},5);
  const {snapshot}=await buildLocalDirectorySnapshot(root,opts,new AbortController().signal);clearInterval(timer);
  console.log(`${name}: ${(performance.now()-t).toFixed(0)} ms, ${snapshot.entries.length} entries, complete ${snapshot.complete}, peak ${(peak/1048576).toFixed(0)} MB`);
  rmSync(root,{recursive:true,force:true});
}
