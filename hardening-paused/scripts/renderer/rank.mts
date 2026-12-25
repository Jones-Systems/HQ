import { rank } from '/home/user/hq-wt/renderer/apps/desktop/src/navigation/match.ts';
const items=Array.from({length:2048},(_,i)=>({title:`Autumn launch screen ${i} — Checkout variation ${i%17}`,keywords:[`Project number ${i%512}`,`v${i%9}`]}));
for(const q of ['au','launch','checkout variation 12','zzqx nothing']){rank(items,q);const t=performance.now();for(let i=0;i<20;i++)rank(items,q);console.log(q,((performance.now()-t)/20).toFixed(2),'ms for 2048 items');}
