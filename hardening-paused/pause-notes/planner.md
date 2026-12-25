# planner: paused 2026-12-25 08:01 UTC

$S = /tmp/claude-0/s/438329747010/scratchpad. Worktree: /home/user/hq-wt/planner, branch cloud/harden-20261225-hq-planner, at origin/main 44199ee. Effort xhigh.

## At this moment
I had just finished the work-1 to work-4 verdicts and was reading code for phase 3 (fix planner-1 to planner-4). No fix has been started: no tracked file is edited, nothing is committed or pushed. No process of mine is running.

## Finished
- Phase 1 findings: $S/findings/planner.md. Confirmed by `social`: $S/disproof/planner.md.
- Disproof of the seven design-library findings: $S/disproof/design-library.md.
- Disproof of work-1 to work-4, and one new finding, work-7: $S/disproof/work.md. All are written down there with evidence:
  - work-1 CONFIRMED BUT, medium: the repeat guard must come after preventDefault and stopPropagation, and Enter needs it too.
  - work-2 CONFIRMED BUT, low at 300 cards, medium from about 1000: finding the card once, without a cache, gets most of the gain.
  - work-3 CONFIRMED BUT, low: keyboard focus is lost as well. The proposed fix is right.
  - work-4 CONFIRMED, raised to medium: the Check sends nothing, yet the page turns "online". The proposed fix is right.
  - work-7 NEW, medium: one press of N on a Review triage row saves "Need" and also opens quick capture. The next keys go into the capture title.
- The five work fixes were tried together through a build transform, never in a tracked file: modules/work suite 1300 of 1303 pass. The 3 failures are the two dropped candidates and work-5.

## Fixes committed
None.

## Fixes half done
None. Only the plan below exists.

## Failing tests
- Uncommitted in my worktree: services/planner/tests/gateway_answers.test.mjs. Fails 4 of 4 on main and proves planner-2: a proxy's 502, 503 or 504 is treated as a refusal, and the page stays online. Copy: $S/planner/gateway_answers.test.mjs.
- For whoever fixes the work findings, in $S/work/disproof/:
  - triage-n.test.tsx (goes in modules/work/nav/test/) fails on main and proves work-7.
  - restart.test.ts (goes in modules/work/live/test/) records the work-4 states to a scratch file. It passes on main, so it needs real assertions before it can be committed.

## Verdicts or findings not written down
None. Nothing exploitable or private found in this area.

## Next steps, in order, once told to resume (follow $S/FIX.md)
1. planner-2: in request() in services/planner/public/js/api.js, just before `if (!response.ok) throw new ApiError(...)` (line 67), throw NetworkError for a status of 500 or more when the payload has no `error` code. Commit with gateway_answers.test.mjs, plus a case showing that a 500 with a Planner code stays a refusal. The CI glob `tests/*.test.mjs` already picks the file up.
2. planner-3: in services/planner/planning/store.py, add `max_items` to import_data (line 489) and _validate_import (line 719), defaulting to MAX_IMPORT_ITEMS; pass None only from restore_backup. Add a test in tests/test_store.py. tests/test_boundary_properties.py must pass unchanged.
3. planner-1: one single-line step in .github/workflows/foundation.yml: `node tools/static-ratchet.mjs --check && node --test tools/static-ratchet.test.mjs`. Add an assertion for it to the drift guard in tools/ci/local-checks.test.mjs. In the PR text say that `.skip` slips through today, not `.only`, and that services/ and tests/ are not scanned.
4. planner-4: add `social: { workflow: 'social-service.yml', job: 'social' }` to GROUPS in tools/ci/local-checks.mjs, update its header comment, the group list in the drift guard, and docs/dev-preview.md lines 171 and 174 only.
5. Run the affected tests, the static ratchet check, `git diff --check` and the compatibility check. Then one commit per finding and a report in $S/fixes/planner.md.

Already checked for these: none of the files is in the compatibility registry, and services/planner/import-manifest.json records the original import, so it does not need a new hash. As root, tests/test_startup.py readonly_file fails with or without the changes.

## Traps for whoever continues
- Vitest 5 caches transformed modules in node_modules/.vitest-cache. Set `fsModuleCache: false` when trying a fix through a config plugin, or the old result is reused.
- $S/planner/workui/lib.mjs drives the real Work pages in headless Chrome. fixes.mjs there holds the exact text of the tested work fixes, and $S/planner/bench2/variants.mjs holds the one for work-2.

saved and stopped
