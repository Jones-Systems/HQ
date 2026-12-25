import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NEW_DRAFT_KEY } from '../../content/model';
import { DEFAULT_BRAND_ID, TOOL_IDS, recordCalls, resetSocialSessions, socialSession } from '../../core';
import { TOOL_GUIDES } from '../catalog';
import { createWorkbenchFixture, WORKBENCH_EXAMPLES } from '../fixtures/examples';
import { WorkbenchSection } from '../WorkbenchSection';
import { CONTEXT, clickRun, executions, loadExample, openTool, setup, toolName, type Setup } from './support';

afterEach(() => {
  cleanup();
  resetSocialSessions();
  vi.useRealTimers();
});

const findH1 = () => waitFor(() => {
  const h = document.querySelector('h1');
  if (!h) throw new Error('h1 not mounted');
  return h;
});
const findH2 = (name: string) => waitFor(() => {
  const h = [...document.querySelectorAll('h2')].find((el) => el.textContent === name);
  if (!h) throw new Error(`h2 ${name} not mounted`);
  return h;
});
const tabsScope = () => within(document.querySelector<HTMLElement>('[role="tablist"]')!);

describe('workbench catalog and navigation', () => {
  it('groups the eight delivered tools by category and states each delivered limit', async () => {
    setup();
    for (const category of ['Discover', 'Create', 'Measure', 'Plan', 'Connect']) expect(await findH2(category)).toBeTruthy();
    const cards = document.querySelectorAll('li.sw-card');
    expect(cards).toHaveLength(8);
    for (const tool of TOOL_IDS) expect(screen.getByText(TOOL_GUIDES[tool].limit)).toBeTruthy();
    expect(screen.getByRole('note').textContent).toMatch(/No account connection, posting, live collection or scheduling/u);
  });

  it('navigation, examples, form edits, mode switches, file import and receipts make zero execution calls', async () => {
    const s = setup();
    await findH2('Discover');
    for (const tool of TOOL_IDS) {
      fireEvent.click(document.querySelector<HTMLButtonElement>(`button[aria-label="Open ${await toolName(s, tool)}"]`) ?? screen.getByRole('button', { name: `Open ${await toolName(s, tool)}` }));
      expect(s.destination()).toBe(`workbenches/${tool}`);
      await loadExample(s);
      expect(screen.getByText(TOOL_GUIDES[tool].limit)).toBeTruthy();
      fireEvent.click(tabsScope().getByRole('tab', { name: 'Advanced JSON' }));
      expect(JSON.parse((screen.getByLabelText('Native input object') as HTMLTextAreaElement).value)).toStrictEqual(WORKBENCH_EXAMPLES[tool]);
      fireEvent.click(tabsScope().getByRole('tab', { name: /^Form/u }));
      s.go('workbenches');
      await findH2('Discover');
    }
    await openTool(s, 'x-studio');
    fireEvent.change(screen.getByLabelText('Rough notes'), { target: { value: 'Typing never runs anything' } });
    await openTool(s, 'creator-relationships');
    const batchText = JSON.stringify({ account_id: 'a', creators: [] });
    await s.user.upload(screen.getByLabelText('Creator batch', { selector: 'input' }), new File([batchText], 'batch.json', { type: 'application/json' }));
    await screen.findByText(`batch.json · ${batchText.length} bytes`);
    s.go('runs');
    const receiptBtn = await waitFor(() => {
      const btn = [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => /^Open receipt/u.test(b.getAttribute('aria-label') ?? b.textContent ?? ''));
      if (!btn) throw new Error('no receipt button');
      return btn;
    });
    fireEvent.click(receiptBtn);
    await screen.findByText(/^Run receipt/u);

    expect(executions(s.recorded)).toHaveLength(0);
    expect(s.recorded.callsOf('read').length).toBeGreaterThan(0);
  }, 20_000);

  it('keeps form input across a module remount without calling the service', async () => {
    const s = setup({ destination: 'workbenches/x-studio' });
    fireEvent.change(await screen.findByLabelText('Rough notes'), { target: { value: 'Half-written notes' } });
    s.unmount();
    setup({ destination: 'workbenches/x-studio' });
    expect(((await screen.findByLabelText('Rough notes')) as HTMLTextAreaElement).value).toBe('Half-written notes');
  });
});

describe('explicit Run', () => {
  it.each(TOOL_IDS)('%s: one Run submits once with the exact example input, and its result renders', async (tool) => {
    const s = setup({ destination: `workbenches/${tool}` });
    await findH1();
    await loadExample(s);
    await clickRun(s, tool);
    await waitFor(() => expect(executions(s.recorded)).toHaveLength(1));
    const call = executions(s.recorded)[0]!;
    expect(call.method).toBe('submitRun');
    expect(call.args).toStrictEqual([tool, WORKBENCH_EXAMPLES[tool], true]);
    const runId = s.fixture.controls.inspect().runs.at(-1)!.id;
    await screen.findByText('Queued');
    act(() => { s.fixture.settle(runId); });
    await screen.findByText('Succeeded', {}, { timeout: 2000 });
    expect(screen.getByLabelText('Result summary')).toBeTruthy();
    expect(screen.getByText('Raw result JSON')).toBeTruthy();
    expect(executions(s.recorded)).toHaveLength(1);
  });

  it('submits form-built input for the simple-field tools exactly as entered', async () => {
    const s = setup({ destination: 'workbenches/x-studio' });
    fireEvent.change(await screen.findByLabelText('Rough notes'), { target: { value: 'Cupping hour' } });
    fireEvent.change(screen.getByLabelText('Format'), { target: { value: 'thread' } });
    fireEvent.change(screen.getByLabelText(/^Audience/u), { target: { value: 'Tea clubs' } });
    await clickRun(s, 'x-studio');
    await waitFor(() => expect(executions(s.recorded)).toHaveLength(1));
    expect(executions(s.recorded)[0]!.args).toStrictEqual(['x-studio', { notes: 'Cupping hour', format: 'thread', audience: 'Tea clubs' }, false]);

    await openTool(s, 'social-publisher');
    fireEvent.change(screen.getByLabelText('Caption'), { target: { value: 'Three steeping times' } });
    await clickRun(s, 'social-publisher');
    await waitFor(() => expect(executions(s.recorded)).toHaveLength(2));
    expect(executions(s.recorded)[1]!.args).toStrictEqual(['social-publisher', { caption: 'Three steeping times', format: 'text' }, false]);

    await openTool(s, 'x-intelligence');
    fireEvent.change(screen.getByLabelText('Topic name'), { target: { value: 'Tea' } });
    await s.user.type(screen.getByLabelText('Matching terms'), 'oolong{Enter}steeping,');
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }));
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: 'A fictional observation' } });
    await clickRun(s, 'x-intelligence');
    await waitFor(() => expect(executions(s.recorded)).toHaveLength(3));
    expect(executions(s.recorded)[2]!.args).toStrictEqual(['x-intelligence', { topic: 'Tea', terms: ['oolong', 'steeping'], items: [{ id: 'item-1', content_text: 'A fictional observation' }] }, false]);
  });

  it('builds structured input from typed file imports with a shape preview', async () => {
    const s = setup({ destination: 'workbenches/tiktok-intelligence' });
    const json = (value: unknown, name: string) => new File([JSON.stringify(value)], name, { type: 'application/json' });
    await s.user.upload(await screen.findByLabelText('Niche definition', { selector: 'input' }), json({ name: 'Niche' }, 'niche.json'));
    await s.user.upload(screen.getByLabelText('Batch 1 manifest', { selector: 'input' }), json({ batch_id: 'b1' }, 'manifest.json'));
    await s.user.upload(screen.getByLabelText('Batch 1 records', { selector: 'input' }), json([{ post: 1 }, { post: 2 }], 'records.json'));
    expect(await screen.findByText('2 records')).toBeTruthy();
    expect(screen.getByText('Object · 1 key (name)')).toBeTruthy();
    const asOf = screen.getByLabelText('Data as of');
    fireEvent.change(asOf, { target: { value: '2026-10-01T12:00:00Z' } });
    expect(executions(s.recorded)).toHaveLength(0);
    await clickRun(s, 'tiktok-intelligence');
    await waitFor(() => expect(executions(s.recorded)).toHaveLength(1));
    expect(executions(s.recorded)[0]!.args).toStrictEqual(['tiktok-intelligence', { niche: { name: 'Niche' }, as_of: '2026-10-01T12:00:00Z', batches: [{ manifest: { batch_id: 'b1' }, records: [{ post: 1 }, { post: 2 }] }] }, false]);

    await openTool(s, 'search-visibility');
    await s.user.upload(screen.getByLabelText('Answer observations', { selector: 'input' }), new File(['{"q":1}\n{"q":2}\n'], 'answers.jsonl'));
    expect(await screen.findByText('2 observations')).toBeTruthy();
    await s.user.upload(screen.getByLabelText('Query panel', { selector: 'input' }), new File(['{ broken'], 'panel.json'));
    expect(await screen.findByText(/^panel\.json: Not valid JSON/u)).toBeTruthy();
    expect(executions(s.recorded)).toHaveLength(1);
  });

  it('keeps every article packet chosen in one pick, and an edit made while they are read', async () => {
    const s = setup({ destination: 'workbenches/seo-studio' });
    const packet = (slug: string) => new File([JSON.stringify({ slug })], `${slug}.json`, { type: 'application/json' });
    const picker = await screen.findByLabelText('Article packets', { selector: 'input' });
    const slow = packet('b');
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const text = slow.text.bind(slow);
    Object.defineProperty(slow, 'text', { value: async () => { await held; return text(); } });
    fireEvent.change(picker, { target: { files: [packet('a'), slow, packet('c')] } });
    fireEvent.change(screen.getByLabelText('Data as of'), { target: { value: '2026-10-01' } });
    release();
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Article packets preview' })).getAllByRole('listitem')).toHaveLength(3));
    expect((screen.getByLabelText('Data as of') as HTMLInputElement).value).toBe('2026-10-01');
    await s.user.upload(screen.getByLabelText('Site configuration', { selector: 'input' }), new File(['{"site":"example.invalid"}'], 'site.json'));
    await screen.findByText(/^site\.json/u);
    await clickRun(s, 'seo-studio');
    await waitFor(() => expect(executions(s.recorded)).toHaveLength(1));
    expect(executions(s.recorded)[0]!.args[1]).toStrictEqual({ config: { site: 'example.invalid' }, packets: [{ slug: 'a' }, { slug: 'b' }, { slug: 'c' }], as_of: '2026-10-01' });
  });

  it('keeps what was typed while a slow example was loading', async () => {
    const s = setup({ destination: 'workbenches/x-studio' });
    await findH1();
    let answer!: () => void;
    const gate = new Promise<void>((resolve) => { answer = resolve; });
    const example = s.recorded.port.example;
    s.recorded.port.example = async (tool) => { await gate; return example(tool); };
    fireEvent.click(screen.getByRole('button', { name: 'Load example' }));
    fireEvent.change(screen.getByLabelText('Rough notes'), { target: { value: 'My own notes' } });
    await act(async () => { answer(); await gate; });
    expect((await screen.findByRole('alert')).textContent).toMatch(/inputs changed while the example was loading/u);
    expect((screen.getByLabelText('Rough notes') as HTMLTextAreaElement).value).toBe('My own notes');
    expect(screen.queryByText('Example data')).toBeNull();
    // Asking again, with nothing typed meanwhile, loads it.
    await loadExample(s);
    expect((screen.getByLabelText('Rough notes') as HTMLTextAreaElement).value).toBe(WORKBENCH_EXAMPLES['x-studio'].notes);
  });

  it('shows a finished run as finished on return, without a second toast or another read', async () => {
    const s = setup({ destination: 'workbenches/x-studio' });
    await findH1();
    await loadExample(s);
    await clickRun(s, 'x-studio');
    await screen.findByText('Queued');
    act(() => { s.fixture.settle(s.fixture.controls.inspect().runs.at(-1)!.id); });
    await screen.findByText('Succeeded', {}, { timeout: 2000 });
    s.go('workbenches');
    await findH2('Discover');
    const reads = () => s.recorded.calls().filter((call) => call.method === 'run').length;
    const before = reads();
    s.fixture.controls.setUnavailable(true);
    await openTool(s, 'x-studio');
    expect(screen.getByText('Succeeded')).toBeTruthy();
    expect(screen.getByLabelText('Result summary')).toBeTruthy();
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(screen.queryByText('Status unknown.')).toBeNull();
    expect(reads()).toBe(before);
  });

  it('a blocked Run makes no call and moves focus to the problem summary', async () => {
    const s = setup({ destination: 'workbenches/creator-relationships' });
    await findH1();
    await clickRun(s, 'creator-relationships');
    const summary = await screen.findByRole('alert');
    expect(summary.textContent).toMatch(/Import the creator batch file/u);
    await waitFor(() => expect(document.activeElement).toBe(summary));
    await s.user.click(within(summary).getByRole('button', { name: 'Add at least one niche topic.' }));
    expect(document.activeElement).toBe(screen.getByLabelText('Niche topics'));
    expect(executions(s.recorded)).toHaveLength(0);
  });

  it('marks an edited example as supplied input, not an example run', async () => {
    const s = setup({ destination: 'workbenches/social-publisher' });
    await findH1();
    await loadExample(s);
    await s.user.type(screen.getByLabelText('Caption'), '!');
    expect(screen.getByText('Edited example')).toBeTruthy();
    await clickRun(s, 'social-publisher');
    await waitFor(() => expect(executions(s.recorded)).toHaveLength(1));
    expect(executions(s.recorded)[0]!.args).toStrictEqual(['social-publisher', { caption: `${WORKBENCH_EXAMPLES['social-publisher'].caption as string}!`, format: 'text' }, false]);
  });

  it('a lost response renders unknown with possible matches and never resubmits', async () => {
    const s = setup({ destination: 'workbenches/x-studio' });
    await findH1();
    await loadExample(s);
    s.fixture.controls.loseNextSubmitResponse();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    await clickRun(s, 'x-studio');
    await act(async () => { await Promise.resolve(); await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByText('Run status unknown')).toBeTruthy();
    const created = s.fixture.controls.inspect().runs.at(-1)!;
    const matches = screen.getByRole('region', { name: 'Possible matches' });
    expect(within(matches).getByRole('button', { name: `Open receipt ${created.id.slice(-8)}` })).toBeTruthy();
    // The seeded queued Writing studio run is not new, so it is not offered as a match.
    expect(within(matches).getAllByRole('button', { name: /^Open receipt/u })).toHaveLength(1);
    expect(screen.queryByText('Succeeded')).toBeNull();
    expect(executions(s.recorded)).toHaveLength(1);

    fireEvent.click(within(matches).getByRole('button', { name: 'Check run history again' }));
    s.go('workbenches');
    s.go('workbenches/x-studio');
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByText('Run status unknown')).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    vi.useRealTimers();
    expect(executions(s.recorded)).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Run Writing studio…' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(executions(s.recorded)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Run Writing studio…' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Create another run' }));
    await waitFor(() => expect(executions(s.recorded)).toHaveLength(2));
  });

  it('a definite rejection is shown as not run, without a retry', async () => {
    const s = setup({ destination: 'workbenches/x-studio' });
    await findH1();
    await loadExample(s);
    s.fixture.controls.failNext('submitRun', { kind: 'conflict', message: 'Run queue is full. Wait for a run to finish.' });
    await clickRun(s, 'x-studio');
    expect(await screen.findByText('Run queue is full. Wait for a run to finish.')).toBeTruthy();
    expect(executions(s.recorded)).toHaveLength(1);
  });

  it.each([
    ['forbidden', 'The Social service refused this request. The run did not start.'],
    ['not_found', 'The Social service could not find what this run needs. The run did not start.'],
  ] as const)('keeps a %s refusal inline and does not submit again on navigation', async (kind, message) => {
    const s = setup({ destination: 'workbenches/x-studio' });
    await findH1();
    await loadExample(s);
    s.fixture.controls.failNext('submitRun', { kind });
    await clickRun(s, 'x-studio');
    expect(await screen.findByText((text) => text.startsWith(message))).toBeTruthy();
    expect(executions(s.recorded)).toHaveLength(1);
    s.go('workbenches');
    await openTool(s, 'x-studio');
    expect(await screen.findByText((text) => text.startsWith(message))).toBeTruthy();
    expect(executions(s.recorded)).toHaveLength(1);
  });

  it('pauses runs with a reason while the service is unreachable', async () => {
    const fixture = createWorkbenchFixture();
    fixture.controls.setUnavailable(true);
    const recorded = recordCalls(fixture.port);
    render(<WorkbenchSection port={recorded.port} context={CONTEXT} destination="workbenches/x-studio" navigate={() => {}} />);
    expect(await screen.findByText('Social service unreachable')).toBeTruthy();
    const run = screen.getByRole('button', { name: 'Run x-studio' }) as HTMLButtonElement;
    expect(run.disabled).toBe(true);
    expect(screen.getByText('Runs pause while the Social service is unreachable.')).toBeTruthy();
    expect(recorded.callsOf('execution')).toHaveLength(0);
  });
});

describe('Start draft from a result', () => {
  async function finishedStudioRun(s: Setup) {
    await findH1();
    await loadExample(s);
    await clickRun(s, 'x-studio');
    await waitFor(() => expect(executions(s.recorded)).toHaveLength(1));
    const runId = s.fixture.controls.inspect().runs.at(-1)!.id;
    act(() => { s.fixture.settle(runId); });
    await screen.findByText('Succeeded', {}, { timeout: 2000 });
    return runId;
  }
  const newEditor = () => socialSession(CONTEXT.id).getState().editors[NEW_DRAFT_KEY];
  const saves = (s: Setup) => s.recorded.calls().filter((call) => call.method === 'saveDraft');

  it('opens the Library composer with the result and its citation, saving nothing and running nothing', async () => {
    const s = setup({ destination: 'workbenches/x-studio', holdNavigation: true });
    const runId = await finishedStudioRun(s);
    const before = s.fixture.controls.inspect().content.length;
    expect(newEditor()).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: 'Start draft' }));
    expect(s.navigated).toStrictEqual(['library/new']);
    const editor = newEditor()!;
    expect(editor).toMatchObject({ base: null, status: 'editing' });
    expect(editor.fields.links).toEqual([expect.objectContaining({ kind: 'run', entityId: runId, domain: 'social', projectId: CONTEXT.id })]);
    expect(editor.fields.title.length).toBeGreaterThan(0);
    expect(editor.fields.body.length).toBeGreaterThan(0);
    // Unsaved until Save in the Library; the receipt no longer carries its own editor.
    expect(saves(s)).toHaveLength(0);
    expect(s.fixture.controls.inspect().content).toHaveLength(before);
    expect(screen.queryByRole('button', { name: 'Save to library' })).toBeNull();
    expect(executions(s.recorded)).toHaveLength(1);
  });

  it('reads Draft started from the editor holding this run, then offers the Library without changing it', async () => {
    const s = setup({ destination: 'workbenches/x-studio', holdNavigation: true });
    const runId = await finishedStudioRun(s);
    fireEvent.click(screen.getByRole('button', { name: 'Start draft' }));
    expect(await screen.findByText('Draft started')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start draft' })).toBeNull();
    const before = newEditor();
    fireEvent.click(screen.getByRole('button', { name: 'Open in Library' }));
    expect(s.navigated).toStrictEqual(['library/new', 'library/new']);
    expect(newEditor()).toBe(before);
    expect(newEditor()!.fields.links).toEqual([expect.objectContaining({ entityId: runId })]);
    expect(saves(s)).toHaveLength(0);
  });

  it('reads Draft saved from a stored draft that cites this run, with a path to it', async () => {
    const s = setup({ destination: 'workbenches/x-studio', holdNavigation: true });
    await finishedStudioRun(s);
    fireEvent.click(screen.getByRole('button', { name: 'Start draft' }));
    // The Library saves the editor; this view only reads the result.
    const session = socialSession(CONTEXT.id);
    const draft = await session.saveEditor(s.recorded.port, NEW_DRAFT_KEY);
    expect(draft).not.toBeNull();
    expect(await screen.findByText('Draft saved')).toBeTruthy();
    expect(screen.queryByText('Draft started')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open saved draft' }));
    expect(s.navigated.at(-1)).toBe(`library/${draft!.id}`);
    expect(screen.getByRole('button', { name: 'Start another draft' })).toBeTruthy();
    expect(executions(s.recorded)).toHaveLength(1);
  });

  it('never overwrites unsaved text in the Library composer: the user opens it or replaces it', async () => {
    const s = setup({ destination: 'workbenches/x-studio', holdNavigation: true });
    await finishedStudioRun(s);
    const session = socialSession(CONTEXT.id);
    session.openEditor(NEW_DRAFT_KEY, null, { title: 'My own half-written post', body: 'Do not lose this', brand_id: DEFAULT_BRAND_ID, channel: 'X', planned_date: '', archived: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Start draft' }));
    const open = await screen.findByRole('button', { name: 'Open the unsaved draft' });
    expect(screen.getByText("The Library's new draft has unsaved text")).toBeTruthy();
    expect(s.navigated).toStrictEqual([]);
    expect(newEditor()!.fields.title).toBe('My own half-written post');
    await waitFor(() => expect(document.activeElement).toBe(open));

    fireEvent.click(open);
    expect(s.navigated).toStrictEqual(['library/new']);
    expect(newEditor()!.fields.body).toBe('Do not lose this');
    expect(screen.queryByText("The Library's new draft has unsaved text")).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Start draft' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Replace it with this result' }));
    expect(s.navigated.at(-1)).toBe('library/new');
    expect(newEditor()!.fields.title).not.toBe('My own half-written post');
    expect(newEditor()!.fields.links).toEqual([expect.objectContaining({ kind: 'run' })]);
    expect(saves(s)).toHaveLength(0);
  });

  it('dismissing the conflict leaves the composer untouched and returns focus to Start draft', async () => {
    const s = setup({ destination: 'workbenches/x-studio', holdNavigation: true });
    await finishedStudioRun(s);
    socialSession(CONTEXT.id).openEditor(NEW_DRAFT_KEY, null, { title: 'Kept', body: 'Kept body', brand_id: DEFAULT_BRAND_ID, channel: 'X', planned_date: '', archived: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Start draft' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText("The Library's new draft has unsaved text")).toBeNull();
    expect(newEditor()!.fields.title).toBe('Kept');
    expect(s.navigated).toStrictEqual([]);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Start draft' }));
  });

  it('replaces a blank composer without asking', async () => {
    const s = setup({ destination: 'workbenches/x-studio', holdNavigation: true });
    await finishedStudioRun(s);
    socialSession(CONTEXT.id).openEditor(NEW_DRAFT_KEY, null, { title: '  ', body: '', brand_id: DEFAULT_BRAND_ID, channel: 'X', planned_date: '', archived: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Start draft' }));
    expect(screen.queryByText("The Library's new draft has unsaved text")).toBeNull();
    expect(s.navigated).toStrictEqual(['library/new']);
    expect(newEditor()!.fields.links).toEqual([expect.objectContaining({ kind: 'run' })]);
  });

  it('without hq-references-v1 the citation is said not to be saved and is never silently dropped', async () => {
    const s = setup({ destination: 'workbenches/x-studio', features: [], holdNavigation: true });
    await finishedStudioRun(s);
    expect(screen.getByText(/the run citation is not saved with the draft/u)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start draft' }));
    expect(s.navigated).toStrictEqual(['library/new']);
    expect('links' in newEditor()!.fields).toBe(false);
    // Nothing links the editor to the run, so the receipt keeps offering Start draft rather than claiming a state.
    expect(screen.getByRole('button', { name: 'Start draft' })).toBeTruthy();
    expect(screen.queryByText('Draft started')).toBeNull();
    expect(saves(s)).toHaveLength(0);
    expect(executions(s.recorded)).toHaveLength(1);
  });
});
