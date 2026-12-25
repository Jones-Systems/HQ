const p = process.argv[2];
for (const size of [270_000, 400_000, 1_000_000, 4_000_000]) {
  const out = {};
  for (let i = 0; i < 30; i++) {
    let r; try { const x = await fetch(`http://127.0.0.1:${p}/api/items`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-planning-request': '1' }, body: 'x'.repeat(size) }); r = `${x.status}`; await x.text(); } catch (e) { r = e.cause?.code ?? e.message; }
    out[r] = (out[r] ?? 0) + 1;
  }
  console.log(size, out);
}
