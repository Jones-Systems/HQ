# planner findings (area: services/planner, tools/hq-cli, CI and tooling)

1. effort value: xhigh

Phase 1 complete. No fix has been written or tested; the fixes below are proposals.

## planner-1 (low/medium) PROVED: the static ratchet and its 69 tests run in no workflow
- Where: tools/static-ratchet.mjs, tools/static-ratchet.test.mjs; absent from .github/workflows/foundation.yml:50-51 and every other workflow.
- Trigger/effect: a PR that adds `.only(`, `.skip(`, `--passWithNoTests` or a duplicate JSON key passes all required checks. docs/engineering-specs/test-right-sizing-and-ci-efficiency.md:103 lists `static-ratchet.mjs --check` as a gate to preserve, and AGENTS.md says every retained test needs a suitable trigger.
- Evidence: `grep -rn static-ratchet .github` prints nothing; `node $S/planner/unclaimed.mjs <worktree>` lists tools/static-ratchet.test.mjs as claimed by no runner (748 test files in all; the only other one is the deliberate opt-in tools/social-compat). Check passes today: exit 0. Its tests: 69 pass, 2.8 s.
- Counter-argument: the spec may only mean "run it by hand".
- Smallest fix: one step in foundation.yml running the check and its test file. Files: .github/workflows/foundation.yml.

## planner-2 (medium) PROVED (was candidate A): web page reports a write as refused when a proxy answers 502/503/504, so saving again stores it twice
- Where: services/planner/public/js/api.js:67 (`if (!response.ok) throw new ApiError`), used by state.js:174-186 (mutate), state.js:305-307 (checkServer) and state.js:113 (load).
- Trigger: the Planner behind the private proxy the README names (README.md:41,278); the proxy loses the Planner's answer after the write was applied and answers 502 itself.
- Effect: "not saved" is shown, nothing is kept for replay, the owner saves again and a second copy is stored. A sync check answered 502 leaves the page saying it is online and saved.
- Evidence: `node /tmp/claude-0/s/438329747010/scratchpad/planner/gateway-repro.mjs` (real Planner, stand-in proxy) prints: save 1: ApiError "Request failed (502)." unconfirmed=0 connection=online / save 2: saved / stored items: [ 'Trip', 'Trip' ]. Unit test services/planner/tests/gateway_answers.test.mjs (uncommitted in worktree; copy in /tmp/claude-0/s/438329747010/scratchpad/planner/) fails 4 of 4 with "expected NetworkError, received ApiError" and "expected offline, actual online".
- Counter-argument: needs a proxy, which README.md:276-279 says is not set up here, so no current setup is known to hit it. The CLI already treats every 5xx on a write as unknown (tools/hq-cli/src/transport.ts request()), so the two clients disagree.
- Fix: in api.js request(), a 5xx whose body has no Planner `error` code is a NetworkError. The Planner's own JSON 500 stays a refusal, since the store rolled back; treating that as unknown could loop forever.
- Files: services/planner/public/js/api.js, one new test file. PR 319 touches app.js/actions.js/detail.js but not api.js or state.js; it does not cover this.

## planner-3 (low/medium) PROVED (was candidate B): the safety backup of a store with more than 5,000 items cannot be restored
- Where: services/planner/planning/store.py:729 (`len(raw_items) > MAX_IMPORT_ITEMS` in _validate_import), reached from restore_backup (store.py:548-559).
- Trigger: a store holding 5,001 or more items (archived ones count; nothing caps creation), then "Replace everything" or a restore.
- Effect: all items are deleted and the backup just written is refused: 422 "Imports are limited to 5000 items." The page promises the opposite (public/js/app.js:650 "A new safety backup ... is written first, so this can be reversed").
- Evidence: `PYTHONDONTWRITEBYTECODE=1 python3 /tmp/claude-0/s/438329747010/scratchpad/planner/restore_repro.py` prints: stored 5001 / replace 200 ... left 0 / restore 422 invalid_import.
- Counter-argument: the README targets "hundreds to a few thousand items", and the backup file itself is intact, so the data can be recovered by hand.
- Fix: apply the count limit to uploaded imports only, not to backups the server wrote. The 50 MiB cap (store.py:553) has the same shape but needs roughly 310,000 small history rows (measured 169 bytes each); report only.
- Files: services/planner/planning/store.py, tests/test_store.py. No open PR touches store.py.

## planner-4 (low) PROVED (was candidate E): local-checks says every required check passed without running the Social one
- Where: tools/ci/local-checks.mjs:18-23 (GROUPS), docs/dev-preview.md (local checks section).
- Trigger: `node tools/ci/local-checks.mjs` after a change in services/social.
- Effect: the tool ("Run HQ's required PR checks locally") prints "All selected local check commands passed" although the Social service suite never ran. docs/engineering-specs/test-right-sizing-and-ci-efficiency.md:99 names `HQ Social service` as one of the four required PR workflows.
- Evidence: plan(parseArgs([])) has 0 steps under services/social; parseJob() already reads social-service.yml's `social` job unchanged, so only the group entry is missing.
- Counter-argument: hosted CI still runs it, so nothing broken can merge; docs/dev-preview.md:171 says plainly "The default selects Foundation, CLI, Planner and Design" (under the heading "Local mirror of required checks"), so this may be a known omission. The fix must update that line too.
- Fix: add `social: { workflow: 'social-service.yml', job: 'social' }` and extend the existing drift-guard test. Files: tools/ci/local-checks.mjs, tools/ci/local-checks.test.mjs. No open PR touches them.

## Suspected and disproved
- README naming tests/check-groups.json: the file exists, relative to services/planner.
- 413 with unread body: 270 KB, 400 KB and 1 MB bodies got a readable 413 in 30 of 30 tries; 4 MB on /api/items gave EPIPE in 23 of 30, but no shipped client sends that, and the import page checks file size first.
- Zone names Python accepts but Node rejects: only Factory and localtime out of 599.
- Lost or doubled writes on crash: 6 rounds of 8 writers ended by SIGKILL (planner/race.py): integrity ok, 4,646 acknowledged, 0 missing, 0 duplicates.
- Slow reads at 2,000 items: snapshot 46 ms, move 14.5 ms, create 0.1 ms, measured with synchronous=OFF on tmpfs, so writes on a real disk are slower.
- Documented hq CLI commands: the ones run against a live Planner all exited 0; not every documented example was run.
- Empty check groups in tests/check-groups.toml: each says it has no repository test files. One stale path, apps/desktop/electron/components/, has no effect found.
- Python suite: 162 of 163 pass as root. test_startup.py:72 (readonly_file) fails because root can write a read-only file; the test_startup.py file passes 5 of 5 as an unprivileged user. Environment, not a defect.

## Observation outside my area, not verified
- modules/design/references/producer/test/cli.test.ts:39,94 appears to leave SENTINEL-DIR-* folders in TMPDIR (30 or more in /dev/shm, not created by me and left alone).

## Not covered
- Real browser behaviour (drag, dialogs, layout), a real proxy, macOS, and the Electron paths of tools/dev-preview.
- tests/acceptance journeys: listed and scanned for empty tests only, neither read in full nor run.
- detail.js (open PR 319), dev-preview args/prereq/page/steps/config, tests for timing-dependent flakes.
- CI-pinned Node 24.19.0 and Python 3.13.5: local runs used Node 22.24.0 and Python 3.13.18.
