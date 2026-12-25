const r='/home/user/hq-wt/design-library/modules/design/components/src/model/';
const {ease,progressAt,sampleStudy,parseMotionStudy}=await import(r+'motion.ts');const {resolveTokens,parseDesignSystem}=await import(r+'tokens.ts');
const ax=(a,b,s)=>3*(1-s)**2*s*a+3*(1-s)*s*s*b+s**3;
const exact=(x1,y1,x2,y2,p)=>{let lo=0,hi=1;for(let i=0;i<200;i++){const m=(lo+hi)/2;if(ax(x1,x2,m)<p)lo=m;else hi=m}return ax(y1,y2,(lo+hi)/2)};
let worst=0,bad=0,n=0,ex=null;
const grid=[0,0.01,0.1,0.25,0.42,0.5,0.75,0.9,0.99,1];
for(const x1 of grid)for(const x2 of grid)for(const [y1,y2] of [[0,1],[1,0],[-5,5],[5,-5]])for(let k=1;k<200;k++){const p=k/200;const a=ease({kind:'cubic-bezier',x1,y1,x2,y2},p),b=exact(x1,y1,x2,y2,p);const e=Math.abs(a-b);n++;if(e>0.02){bad++;if(e>worst){worst=e;ex={x1,y1,x2,y2,p,a,b}}}}
console.log('bezier',n,'samples, off by more than 0.02:',bad,'worst',worst,ex);
// spring against RK4
let w2=0,e2=null;for(const k of [1,10,170,5000])for(const c of [0.1,1,26,26.0768096,500])for(const m of [0.1,1,100]){let x=1,v=0,t=0;const h=1e-4;const f=(x,v)=>[v,-(k*x+c*v)/m];for(let i=1;i<=10000;i++){const a=f(x,v),b=f(x+h/2*a[0],v+h/2*a[1]),d=f(x+h/2*b[0],v+h/2*b[1]),g=f(x+h*d[0],v+h*d[1]);x+=h/6*(a[0]+2*b[0]+2*d[0]+g[0]);v+=h/6*(a[1]+2*b[1]+2*d[1]+g[1]);t=i*h;if(i%1000===0&&i<10000){const s=ease({kind:'spring',stiffness:k,damping:c,mass:m},t,1000);const e=Math.abs(s-(1-x));if(!(e<=w2)){w2=e;e2={k,c,m,t,s,ref:1-x}}}}}
console.log('spring worst error',w2,e2);
const sys=(tokens)=>parseDesignSystem({id:'s',name:'S',tokens,groups:[]});
console.log('tokens a->b->missing:',JSON.stringify(resolveTokens(sys([{id:'a',type:'color',value:'{b}'},{id:'b',type:'color',value:'{missing}'}])).problems));
console.log('tokens b first:',JSON.stringify(resolveTokens(sys([{id:'b',type:'color',value:'{missing}'},{id:'a',type:'color',value:'{b}'}])).problems));
const big=[];for(let i=0;i<3000;i++)big.push({id:'t'+i,type:'color',value:i===2999?'#fff':`{t${i+1}}`});let t=performance.now();resolveTokens(sys(big));console.log('3000-long alias chain',(performance.now()-t).toFixed(0),'ms');
