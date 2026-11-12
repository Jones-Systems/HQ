# B5 Wiki validation source recovery

Artifact Type: implementation-handoff
Artifact ID: hq.b5.wiki-validation-recovery
Purpose: Recover the synthetic validation tool against the landed Wiki adapter.
Authority effect: none

Base: foundation `8945d156585510fbdf1515fad01798f416146b4e`.
Source: selected tool/synthetic files from `38fe4ea221e2b756479aa095327aa68948126953`;
prior builder handoff is retained on `origin/work/hq-b5-wiki-validate-20261103`.
Current interfaces: landed runtime PR #207 (`169fb865c94ea043caa327f24fd65b5046ed01b7`)
and reference provider PR #205 (`91d8814d692238ec0e8792e82475d0db9a54d602`).
The provider, runtime, app, contracts and private assessment are untouched.

## Implementation

Tool and synthetic suites live in `modules/wiki/scripts/`. Wiki package test discovery
includes the new suite, and the core tsconfig includes `../scripts`. Root typecheck
still does not explicitly run that core tsconfig; use the dedicated command below.
No root manifest, lockfile or workflow changes are included.

Report v2 replaces the invalid per-page process interpretation. Both existing adapter
seams are wrapped. Successful starts come from `spawn` events; phase is captured at
seam invocation. One-shot and persistent batch children are counted independently.
Every captured child stays owned until `close`, including retired/replaced readers.
Failed starts are separate. Return waits for source shutdown and tracker cleanup;
all successful starts must have matching closures and zero active children.
Cleanup kills only captured direct children and has a five-second confirmation bound.
Failure prevents a successful report. SIGINT/SIGTERM and fixed unexpected-failure
handlers perform the same cleanup. Uncatchable termination cannot run cleanup.
No runtime instrumentation surface or additive contract is needed.

Synthetic process tests force retirement with an oversized read, then read through a
replacement child; they assert exact seven starts and seven closures (five plumbing,
two batch). Separate cancellation/failure coverage checks an unrelated live peer,
failed spawn and refusal after shutdown. Scratch tests cover success, failure, independent
roots and SIGINT/SIGTERM child-closure-before-removal; all remain unexecuted. Integration assertions retain all hand-derived
corpus figures and check process conservation rather than inferring starts from pages.
Idle expiry can legitimately add starts. This measures direct adapter children only,
not descendant processes, Electron scheduling or installed-app behavior.

The tool creates no scratch or persistent index. Validation test scratch has its own
unique roots and awaits owned-child shutdown before exact-root removal on normal
teardown and handled signals. Unconfirmed cleanup retains roots and fails. SIGKILL or
host loss can leave scratch; there is no sweep. Scratch teardown preserves an original
work failure if cleanup also fails. The default suites only construct synthetic corpora;
caller-selected corpus input remains a separate explicit CLI action requiring its own
authorization. No owner paths, corpus strings or raw error text belong in public output.

## Evidence and remaining verification

This is a source checkpoint, not behavioral qualification. No tests, builds, installs,
servers, app/native execution or personal corpus reads were performed. Syntax-only
`node --check` parsing (local parser Node v26.10.0), relative-import existence, JSON
parsing, write-cone review and `git diff --check` passed. Parser version is not the
pinned verification runtime. Node 24.19.0 remains required for subsequent qualification.
No timing, pass count, cleanup or private-corpus success is claimed.

Parent owns one serial Apple Silicon Mini slot after fresh host admission. With the
existing dependencies and pinned Node 24.19.0, run from the candidate worktree:

```sh
node --test --test-concurrency=1 modules/wiki/scripts/test/*.test.ts
node_modules/.bin/tsc -p modules/wiki/core/tsconfig.json --noEmit
node --test --test-concurrency=1 modules/wiki/contract/test/*.test.ts modules/wiki/core/test/*.test.ts modules/wiki/scripts/test/*.test.ts modules/wiki/ui/test/*.test.ts modules/wiki/app/test/*.test.ts
npm run typecheck
```

The first command provides focused diagnostics; the full Wiki command overlaps it
and need not be repeated absent a new change if qualification already uses the full
suite. Parent owns full Foundation verification and publication. No PR was requested
or opened. Compare measured suite wall time and Foundation execution/queue time with
the required fast-feedback budget before integration. Historical builder timing was
15–40 seconds for this suite; current-head time is unknown. No retries, weakened
assertions, skipped E2E, private validation or release readiness are implied.

No genuine core interface blocker was found. The deferred picker amplification,
revision-token, backlink-windowing and `0a5f819` additive-contract work stays separate.
