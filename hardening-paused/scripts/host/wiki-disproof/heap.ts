// usage: node --expose-gc heap.ts <tree> <home>: live heap of the real desktop runtime, stored index
const { openWikiRuntime } = await import(`${process.argv[2]}/apps/desktop/electron/wiki-runtime.mts`);
gc!(); const empty = process.memoryUsage().heapUsed; const rt = await openWikiRuntime(process.argv[3]!); await rt.whenIdle(); await new Promise((r) => setTimeout(r, 50)); gc!(); gc!();
const s = await rt.call('indexStatus', []); console.log('runtime live heap', ((process.memoryUsage().heapUsed - empty) / 1e6).toFixed(0), 'MB', s.value.namespaces[0].state, s.value.namespaces[0].pageCount); await rt.close();
