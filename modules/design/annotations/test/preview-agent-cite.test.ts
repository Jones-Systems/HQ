import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AgentEvent } from '../src/contract.ts';
import { installPreviewAgent } from '../src/preview-agent/index.ts';
import { FakeWindow, buildPage, type FakeRange } from './fake-dom.ts';

function setup() {
  const win = new FakeWindow();
  const page = buildPage(win);
  const events: AgentEvent[] = [];
  const agent = installPreviewAgent(win as unknown as Window, { post: (event) => events.push(event) });
  // The fake range measures text only, so record where each range ends. A real range that ends in the next text
  // node also returns the boxes of the elements before it.
  const ranges: FakeRange[] = [];
  const create = win.document.createRange.bind(win.document);
  win.document.createRange = () => { const range = create(); ranges.push(range); return range; };
  return { win, page, events, agent, ranges };
}

test('a quote that ends its text node ends there, not at the start of the next one', () => {
  const { win, page, events, agent, ranges } = setup();
  agent.setMode('cite');
  const length = page.introText.data.length;
  const quote = page.introText.data.slice(15, length);
  win.selectText(page.introText, 15, length);
  ranges.length = 0;
  win.dispatch('mouseup', page.intro);
  win.flushTimers();
  assert.equal(events.length, 1);
  assert.ok(ranges.at(-1)?.endContainer === page.introText, 'the citation ends in the paragraph');
  agent.resolve([{ kind: 'text', quote, prefix: '', suffix: '' }]);
  assert.ok(ranges.at(-1)?.endContainer === page.introText, 'the re-found quote ends in the paragraph');
});

test('selecting the same words again after clearing the selection cites them again', () => {
  const { win, page, events, agent } = setup();
  agent.setMode('cite');
  const cite = () => { win.selectText(page.introText, 15, 30); win.dispatch('mouseup', page.intro); win.flushTimers(); };
  cite();
  win.selectText(page.introText, 0, 0);
  win.dispatch('selectionchange', page.intro);
  win.dispatch('mouseup', page.intro);
  win.flushTimers();
  cite();
  assert.equal(events.length, 2);
});
