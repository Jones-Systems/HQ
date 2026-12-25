// Cost of one rating + the re-read the panel does after it, as the journal grows (memory documents, WebCrypto digest as in the app).
const root='/home/user/hq-wt/design-library/modules/design/taste/src/';
const {createProjectTasteContribution,TASTE_DOCUMENT_KEY}=await import(root+'project-service.ts');
const {createJournalRecord}=await import(root+'journal.ts');
const {canonicalize}=await import(root+'jcs.ts');
const {webCryptoSha256}=await import(root+'web-digest.ts');
const {projectVersionSubject,GENESIS_HASH}=await import(root+'contract.ts');
const project='11111111-2222-4333-8444-555555555555';
for (const n of process.argv.slice(2).map(Number)) {
  let head={seq:0,hash:GENESIS_HASH}, jsonl='';
  const ev=(i)=>({type:'assessment.recorded',assessmentId:crypto.randomUUID(),scope:{kind:'project',projectId:project},subject:projectVersionSubject(project,'capture-'+String(i).padStart(64,'0'),'Checkout screen '+i),judgment:'liking',target:{kind:'overall'},value:1+i%5,supersedes:null});
  for(let i=0;i<n;i++){const r=await createJournalRecord(head,crypto.randomUUID(),ev(i),'2026-01-01T00:00:00.000Z',webCryptoSha256);head={seq:r.seq,hash:r.hash};jsonl+=canonicalize(r)+'\n';}
  let doc={revision:1,value:{schema:'hq.design.taste-journal/v1',jsonl}};
  const documents={kind:'workspace',namespace:'workspace',async getDocument(){return structuredClone(doc)},async putDocument(k,v){doc={revision:doc.revision+1,value:structuredClone(v)};return{revision:doc.revision}}};
  let digests=0;const sha256=(b)=>{digests++;return webCryptoSha256(b)};
  const {client}=createProjectTasteContribution({documents,projectId:project,sha256,clock:{now:()=>'2026-01-02T00:00:00.000Z'}});
  const t=[];let d=0;
  for(let k=0;k<5;k++){digests=0;const a=performance.now();const r=await client.submit({clientEventId:crypto.randomUUID(),event:ev(n+k)});const b=performance.now();await client.snapshot(project);const c=performance.now();if(r.status!=='appended')throw new Error(JSON.stringify(r));t.push([b-a,c-b]);d=digests}
  t.sort((x,y)=>x[0]+x[1]-y[0]-y[1]);const m=t[2];
  console.log(`${n} ratings, ${(jsonl.length/1e6).toFixed(2)} MB: save ${m[0].toFixed(0)} ms + re-read ${m[1].toFixed(0)} ms; ${d} digests per rating`);
}
