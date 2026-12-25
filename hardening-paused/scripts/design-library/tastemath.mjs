const root='/home/user/hq-wt/design-library/modules/design/taste/src/';
const {projectTaste,buildProfile}=await import(root+'profile.ts');
const {ratingSlots,DEFAULT_ASPECTS,formatMean}=await import(root+'ui/view-model.ts');
const {TasteService}=await import(root+'service.ts');
const {qualifySubjectId}=await import(root+'contract.ts');
let seed=1;const rnd=(n)=>{seed=(seed*1103515245+12345)&0x7fffffff;return Math.floor(seed/0x7fffffff*n)%n};
let checks=0;
for(let round=0;round<300;round++){
  const recs=[];const mem={get head(){return{seq:recs.length,hash:String(recs.length)}},get status(){return{state:'open',head:this.head}},records:()=>recs,async append(id,p,pre){const r=pre(recs);if(r)return{status:'rejected',reason:r};recs.push({seq:recs.length+1,hash:String(recs.length+1),recordedAt:'x',payload:p,clientEventId:id});return{status:'appended'}}};
  const svc=new TasteService(mem,{sha256:async()=>'0'});const model=new Map();const opt=new Map();let id=0;
  for(let i=0;i<40;i++){
    if(rnd(10)===0){const p='p'+rnd(3),on=rnd(2)===1;await svc.submit({clientEventId:'c'+id++,event:{type:'project-contribution.set',projectId:p,contributesToGeneral:on}});opt.set(p,on);continue}
    const g=rnd(3)===0,p='p'+rnd(3);const scope=g?{kind:'general'}:{kind:'project',projectId:p};
    const version=rnd(2)===0;const sid=version?(rnd(2)?qualifySubjectId(p,'v'+rnd(3)):g?qualifySubjectId(p,'v'+rnd(3)):'v'+rnd(3)):'r'+rnd(3);
    const norm=version&&!sid.startsWith('pv1:')?qualifySubjectId(p,sid):sid;
    const j=rnd(2)?'liking':'descriptive';const t=j==='liking'&&rnd(2)?{kind:'overall'}:{kind:'aspect',aspect:['typography','color'][rnd(2)]};
    const key=JSON.stringify([g?'g':p,norm,j,t]);const cur=model.get(key);const value=1+rnd(5);const aid='a'+id++;
    const r=await svc.submit({clientEventId:'c'+id++,event:{type:'assessment.recorded',assessmentId:aid,scope,subject:{id:sid,kind:version?'version':'reference',label:'x'},judgment:j,target:t,value,supersedes:cur?.aid??null}});
    if(r.status!=='appended')throw new Error(JSON.stringify([r,key]));model.set(key,{aid,value});
  }
  const state=projectTaste(recs);
  for(const scope of [{kind:'general'},{kind:'project',projectId:'p0'},{kind:'project',projectId:'p1'}]){
    const prof=buildProfile(state,scope);const by=new Map();const subs=new Set();
    for(const [k,v] of model){const [s,sub,j,t]=JSON.parse(k);if(scope.kind==='general'?!(s==='g'||opt.get(s)):s!==scope.projectId)continue;subs.add(sub);const kk=JSON.stringify([j,t]);by.set(kk,[...(by.get(kk)??[]),v.value]);}
    if(prof.sample.count!==subs.size)throw new Error('subjects');if(prof.summaries.length!==by.size)throw new Error('groups');
    for(const s of prof.summaries){const vs=by.get(JSON.stringify([s.judgment,s.target]));const mean=vs.reduce((a,b)=>a+b,0)/vs.length;if(s.count!==vs.length||Math.abs(s.mean-mean)>0.0051||s.distribution.reduce((a,b)=>a+b,0)!==vs.length)throw new Error('summary');checks++}
  }
}
console.log('profile matches a naive model:',checks,'summaries');
let bad=0,all=0;for(let c=1;c<=40;c++)for(let s=c;s<=5*c;s++){all++;const shown=formatMean(Math.round(s/c*100)/100);const exact=Math.round(s*10/c)/10;if(Number(shown)!==exact)bad++}
console.log('mean shown differs from the correctly rounded one:',bad,'of',all,'; e.g. 100/29 =',(100/29).toFixed(4),'shown',formatMean(Math.round(100/29*100)/100));
