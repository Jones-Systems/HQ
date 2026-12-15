import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { JsonValue, StoragePort } from '../src/contract.ts';
import { documentKey, streamId } from '../src/ids.ts';
import { canonicalize } from '../src/jcs.ts';
import { open, copyClosedStoreTo, runBounded, scratch, WORKSPACE } from './helpers.ts';

const CHILD = fileURLToPath(new URL('./fixtures/kill-child.ts', import.meta.url));

async function seed(root: string): Promise<string> {
  const { store } = await open(root);
  await store.putDocument(WORKSPACE, documentKey('draft'), { body: 'old text' });
  await store.putDocument(WORKSPACE, documentKey('scratch'), { temp: true });
  await store.appendEvent(WORKSPACE, streamId('decisions'), { type: 'proposed', payload: { candidate: 'c1' } });
  await store.close();
  return root;
}

async function observe(root: string): Promise<string> {
  const { store } = await open(root);
  try {
    return canonicalize(await snapshot(store));
  } finally {
    await store.close();
  }
}

async function snapshot(store: StoragePort): Promise<JsonValue> {
  const documents: Record<string, JsonValue> = {};
  for (const id of await store.listDocuments(WORKSPACE)) documents[id] = (await store.getDocument(WORKSPACE, id))?.value ?? null;
  const events = (await store.readEvents(WORKSPACE, streamId('decisions'))).events.map((event) => event.payload);
  return { documents, events };
}

/** Runs the child until it parks before mutating call `pauseAt`, then SIGKILLs it. */
function runChild(root: string, scenario: string, pauseAt: number): Promise<{ readonly outcome: 'killed' } | { readonly outcome: 'done'; readonly calls: number }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CHILD, root, scenario, String(pauseAt)], { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let errors = '';
    let outcome: 'killed' | 'done' | null = null;
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      output += chunk;
      if (outcome === null && output.includes('PAUSED')) {
        outcome = 'killed';
        child.kill('SIGKILL');
      } else if (outcome === null && output.includes('DONE')) {
        outcome = 'done';
      }
    });
    child.stderr.on('data', (chunk: string) => {
      errors += chunk;
    });
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (outcome === 'killed' && signal === 'SIGKILL') resolve({ outcome: 'killed' });
      else if (outcome === 'done' && code === 0) {
        const match = /DONE (\d+)/u.exec(output);
        resolve({ outcome: 'done', calls: match ? Number(match[1]) : 0 });
      } else reject(new Error(`child exited code=${String(code)} signal=${String(signal)} output=${output} errors=${errors}`));
    });
  });
}

describe('SIGKILL of a real writer process at every write stage', () => {
  // Minimum stages: put = temp write, fsync, rename, dir fsync; append into an existing stream = append, fsync.
  for (const [scenario, minimumKills] of [['put', 4], ['commit', 10], ['append', 2]] as const) {
    it(`${scenario}: the reopened store holds the old or the new state`, async (t) => {
      const base = scratch(t);
      const seedRoot = await seed(join(base, 'seed'));
      const oldState = await observe(await copyClosedStoreTo(seedRoot, join(base, 'old')));
      const newRoot = await copyClosedStoreTo(seedRoot, join(base, 'new'));
      const full = await runChild(newRoot, scenario, -1);
      assert.equal(full.outcome, 'done');
      const newState = await observe(newRoot);
      assert.notEqual(oldState, newState);
      let kills = 0;
      const stages = Array.from({ length: full.calls + 1 }, (_, i) => i);
      await runBounded(stages, 4, async (pauseAt) => {
        const root = await copyClosedStoreTo(seedRoot, join(base, `kill-${pauseAt}`));
        const result = await runChild(root, scenario, pauseAt);
        const state = await observe(root);
        assert.ok(state === oldState || state === newState, `kill before call ${pauseAt} produced a mixed state ${state}`);
        if (pauseAt < full.calls) {
          assert.equal(result.outcome, 'killed', `expected SIGKILL at stage ${pauseAt}`);
          kills += 1;
        } else {
          assert.equal(result.outcome, 'done');
          assert.equal(state, newState);
        }
      });
      t.diagnostic(`${kills} real SIGKILL stages`);
      assert.ok(kills >= minimumKills, `expected at least ${minimumKills} kill stages, saw ${kills}`);
    });
  }
});
