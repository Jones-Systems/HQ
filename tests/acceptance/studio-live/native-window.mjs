import assert from 'node:assert/strict';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { requireOcclusion, requireVisibleSession, verifyContent, verifyPlacement } from './native-checks.mjs';

// Exactly one outstanding request per child. A lost reply ends this journey,
// including when the requested resize or diagnostic might already have run.
function pipe(child) {
  const output = createInterface({ input: child.stdout });
  let pending, failure;
  function fail(error) {
    failure ??= error;
    pending?.reject(failure);
  }
  child.stdin.on('error', fail);
  output.on('error', fail);
  output.on('close', () => fail(Error('Native window observer closed')));
  output.on('line', line => {
    if (!line.startsWith('studio-live ')) return;
    try {
      const { state, error } = JSON.parse(line.slice('studio-live '.length));
      if (error) throw Error(error);
      assert.equal(state.pid, child.pid, 'Unexpected observer process');
      pending.resolve(state);
    } catch (error) { fail(error); }
  });
  return async request => {
    if (failure) throw failure;
    assert.ok(!pending);
    pending = Promise.withResolvers();
    const timer = setTimeout(() => fail(Error('Native window observation timed out')), 4000);
    try {
      child.stdin.write(JSON.stringify(request) + '\n');
      return await pending.promise;
    } finally {
      clearTimeout(timer);
      pending = undefined;
    }
  };
}

export function nativeWindow(report, site, diagnostic) {
  const observations = report.native = [];
  let send, launch, size, adjusted = false;
  async function observe(request) {
    const state = await send(request);
    observations.push({ action: request.action, at: new Date().toISOString(), size,
      box: request.box, documentVisibility: request.visibility, ...state });
    verifyContent(state, size);
    return state;
  }
  return {
    entry: fileURLToPath(new URL('./native-main.mjs', import.meta.url)),
    bind(child, shellTarget) {
      send = pipe(child);
      launch = { shellTarget, origin: site.origin, diagnostic: diagnostic && !adjusted };
    },
    async resize(viewport) {
      size = viewport;
      await observe({ ...launch, action: launch ? 'launch' : 'resize', width: size.width });
      launch = undefined;
    },
    async frame(targetId, path, box, visibility) {
      const request = { action: 'frame', targetId, path, box, visibility };
      let state = await observe(request);
      verifyPlacement(state, box);
      if (!diagnostic) {
        requireVisibleSession(state);
      } else if (!adjusted) {
        assert.equal(path, '/');
        site.verify(false);
        assert.deepEqual(site.requests.map(r => r.path), ['/']);
        requireOcclusion(state, visibility);
        report.diagnosticAttempt = { targetId, id: state.guest.id, visibility };
        await observe({ ...request, action: 'diagnose' });
        adjusted = true;
        state = await observe({ ...request, visibility: undefined });
        verifyPlacement(state, box);
        assert.equal(state.guest.id, report.diagnosticAttempt.id);
        assert.equal(state.guest.backgroundThrottling, false);
      }
      return state;
    },
    async empty() {
      const state = await observe({ action: 'empty' });
      if (!diagnostic) requireVisibleSession(state);
      else assert.ok(adjusted, 'Missing diagnostic transition');
    },
  };
}
