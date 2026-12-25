import sys
root=sys.argv[1]
def edit(path, pairs):
    p=f'{root}/modules/wiki/core/src/{path}'; s=open(p).read()
    for a,b in pairs:
        assert s.count(a)==1,(path,s.count(a),a); s=s.replace(a,b)
    open(p,'w').write(s)
edit('build.ts',[
 ('  readonly analysis: PageAnalysis;\n}','  readonly analysis: PageAnalysis;\n  readonly counted: ReturnType<typeof countTerms>;\n}'),
 ("    return { candidate, analysis: { ...analyzePage(candidate.path, blob.value, profile), draft: null, rawText: null } };","    const analysis = analyzePage(candidate.path, blob.value, profile);\n    return { candidate, analysis: { ...analysis, draft: null, rawText: null }, counted: countTerms(analysis) };"),
 ('pages.map(({ candidate, analysis }) => {\n    const { targets','pages.map(({ candidate, analysis, counted }) => {\n    const { targets'),
 ('    const counted = countTerms(analysis);\n    return {\n      path','    return {\n      path'),
])
edit('namespace-index.ts',[
 ('({ ...page, ordinal, id:','({ ...page, terms: [], ordinal, id:'),
 ('of page.terms) {','of (snapshot.pages[page.ordinal] as SnapshotPage).terms) {'),
 ('  return { namespace, snapshot, pages,','  return { namespace, snapshot: { ...snapshot, pages: [] }, pages,'),
])
