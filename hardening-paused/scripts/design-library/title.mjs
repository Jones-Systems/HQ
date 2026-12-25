const root='/home/user/hq-wt/design-library/modules/design/requests/src/';
const { newDraft, applyEdit } = await import(root+'draft.ts');
let d = newDraft({ requestId:'r1', draftId:'d1', now:'2026-01-01T00:00:00Z', title:'' });
let shown='';
for (const ch of 'Fix the header') {
  const attempt = shown+ch;
  try { d = applyEdit(d,{type:'set-title',title:attempt},'2026-01-01T00:00:00Z'); shown=d.title; } catch(e){ console.log(JSON.stringify(attempt),'->',e.name,e.message); }
}
console.log('final', JSON.stringify(shown));
