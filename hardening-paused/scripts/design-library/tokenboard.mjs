const r='/home/user/hq-wt/design-library/modules/design/components/src/model/';
const {resolveTokens,parseDesignSystem,groupTokens}=await import(r+'tokens.ts');
const sys=(tokens)=>parseDesignSystem({id:'s',name:'S',tokens,groups:[]});
for (const n of [200,1000,2000]) { // realistic: 40% literals, rest alias one or two hops
  const t=[];for(let i=0;i<n;i++)t.push({id:`g${i%20}.t${i}`,type:'color',value:i<n*0.4?'#336699':`{g${(i-Math.floor(n*0.3))%20}.t${i-Math.floor(n*0.3)}}`});
  const s=sys(t);let a=performance.now();for(let k=0;k<5;k++)resolveTokens(s);console.log('realistic',n,((performance.now()-a)/5).toFixed(2),'ms');
}
for (const n of [100,300,1000]) {const t=[];for(let i=0;i<n;i++)t.push({id:'t'+i,type:'color',value:i===n-1?'#fff':`{t${i+1}}`});const s=sys(t);let a=performance.now();resolveTokens(s);console.log('chain, last literal',n,(performance.now()-a).toFixed(1),'ms');}
{const n=1000;const t=[];for(let i=0;i<n;i++)t.push({id:'t'+i,type:'color',value:i===n-1?'{gone}':`{t${i+1}}`});const s=sys(t);let a=performance.now();const o=resolveTokens(s);console.log('chain to missing',n,(performance.now()-a).toFixed(1),'ms, problems',o.problems.length);}
console.log(groupTokens.toString().slice(0,1500));
