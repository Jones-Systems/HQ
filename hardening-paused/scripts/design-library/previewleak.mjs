// Bytes still held after previews have loaded, been handed over and been dropped by every caller.
const root='/home/user/hq-wt/design-library/modules/design/discovery/src/';
const {DiscoveryService}=await import(root+'discovery.ts');const {digestBytes}=await import(root+'identity.ts');
const {hostId,isoFromMs}=await import(root+'contract.ts');
const host=hostId('laptop-local');const size=1024*1024;
const make=(i)=>{const b=new Uint8Array(size);new DataView(b.buffer).setUint32(0,i);return b};
let calls=0;
const cache={namespace:'cache',async readDocument(){return null},async writeDocument(){},async readBlob(){return null},async writeBlob(){throw new Error('unavailable')},async deleteBlob(){},async listBlobs(){return[]}}; // as in bridged-discovery.ts
const byDigest=new Map();
const adapter={label:'x',qualification:'fake',async listSnapshot(){throw 0},async readPreview(ref){calls++;return make(byDigest.get(ref.digest))}};
const service=new DiscoveryService({cache,clock:{now:()=>0,setTimeout,clearTimeout},adapters:{a:adapter},refreshOnOpen:false,enrollments:[{hostId:host,label:'x',adapterKey:'a',enrolledAt:isoFromMs(0)}]});
await service.open();
const refs=[];for(let i=0;i<100;i++){const digest=await digestBytes(make(i));byDigest.set(digest,i);refs.push({digest,mediaType:'image/png',bytes:size})}
const held=()=>{gc();gc();return Math.round(process.memoryUsage().arrayBuffers/1048576)};
const before=held();
for(let round=1;round<=3;round++){
  for(const ref of refs){const c=new AbortController();const bytes=await service.loadPreview(host,ref,{signal:c.signal});if(bytes.length!==size)throw 1;c.abort()}
  await new Promise(r=>setTimeout(r,50));console.log(`after ${round*100} loads of 1 MiB with callers done and aborted: ${held()-before} MiB held, ${calls} reads`);
}
for(const ref of refs){const c=new AbortController();await service.loadPreview(host,ref,{signal:c.signal})}
await new Promise(r=>setTimeout(r,50));console.log(`100 more loads, callers finished without aborting: ${held()-before} MiB held`);
service.dispose();await new Promise(r=>setTimeout(r,50));console.log(`after dispose: ${held()-before} MiB held`);
