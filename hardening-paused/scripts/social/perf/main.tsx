import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { createFixtureWorkspace, type Draft } from '/home/user/hq-wt/social/modules/social/core';
import { SocialContent } from '/home/user/hq-wt/social/modules/social/content';
const NOW = () => new Date('2026-10-20T12:00:00Z');
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const drafts = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i.toString(16).padStart(32, '0'), title: `Draft ${i}`, body: 'word '.repeat(200), brand_id: 'default', channel: 'X', planned_date: '2026-10-21', archived: 0, version: 1, updated_at: '2026-10-20T00:00:00+00:00', links: [] })) as unknown as Draft[];
async function measure(n: number) {
  const host = document.createElement('div'); document.body.append(host);
  const fixture = createFixtureWorkspace({ seed: { brands: [{ id: 'default', name: 'My workspace' }], content: drafts(n), runs: [] } });
  function Host() { const [c, set] = useState(`library/${'0'.repeat(32)}`); return <SocialContent port={fixture.port} projectId={`p${n}`} destination={c} now={NOW} navigate={set} />; }
  const root = createRoot(host); root.render(<Host />); await wait(2500);
  const box = [...host.querySelectorAll('input')].find((i) => i.value === 'Draft 0')!;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  const times: number[] = [];
  for (let i = 0; i < 25; i++) { const t = performance.now(); flushSync(() => { setter.call(box, `Draft 0 ${'x'.repeat(i + 1)}`); box.dispatchEvent(new Event('input', { bubbles: true })); }); document.body.offsetHeight; times.push(performance.now() - t); await wait(5); }
  root.unmount(); host.remove();
  times.sort((a, b) => a - b);
  return `drafts=${n} rows median ${times[12]!.toFixed(1)} ms p90 ${times[22]!.toFixed(1)} ms`;
}
(async () => { const out: string[] = []; try { for (const n of [20, 200, 500, 1000]) out.push(await measure(n)); } catch (e) { out.push(String((e as Error).stack)); } document.body.innerHTML = `<pre id=out>${out.join('\n')}</pre>`; document.title = 'done'; })();
