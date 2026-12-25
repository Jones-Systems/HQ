# planner findings: disproof (by the social agent, worktree /home/user/hq-wt/social at 44199ee)

## planner-1: CONFIRMED BUT one stated trigger is wrong
- No workflow runs it. `node $S/planner/unclaimed.mjs <my worktree>` again lists tools/static-ratchet.test.mjs. Check: exit 0 in 0.9 s; its tests: 69 pass in 4 s.
- Not deliberate, as far as I can find: commit 5eb9694 adds the tool and never mentions CI, and the spec (test-right-sizing-and-ci-efficiency.md:103) lists it among the gates to "preserve". I found no file that explains leaving it out.
- WRONG PART: "a PR that adds `.only(` passes all required checks". With CI=true, Vitest fails the run ("Unexpected .only modifier"), and `node --test` ignores `.only` without --test-only (2 tests ran, the other one failed as it should). I ran both.
- RIGHT PART: `.skip(` passes Vitest with CI=true, and the ratchet catches it. By reading, the same holds for `.todo(`, new `as any`, `@ts-ignore`, empty catches, `--passWithNoTests` and duplicate JSON keys.
- Placement: foundation.yml is right. It runs on every PR and path, has Node, and local-checks mirrors a single-line step by itself. About 5 s of a 6-minute limit. No open PR edits any workflow.
- Limit to state in the PR: the tool scans apps, modules, packages and tools only, so services/ and tests/ stay unchecked.


## planner-2: CONFIRMED BUT low, not medium
- Reproduced in my worktree for the stated reason: the unit test fails 4 of 4 (ApiError instead of NetworkError; 'online' instead of 'offline'), and the stand-in proxy run stores ['Trip', 'Trip'].
- Severity: nothing in this repository puts a proxy that answers by itself in front of this page. README.md:276-279 says a private proxy is not set up here. The two in-repo proxies (tools/dev-preview/session.mjs, tests/acceptance/fixtures/planner.mjs) drop the connection instead of answering 502, which the page already handles. `--allowed-host` exists for such a proxy, so the case is supported but not in use as far as the repository shows.
- Would the rule queue a request the Planner truly refused? Not found by reading: every Planner 5xx carries an `error` code (server.py server_error and send_error; store.py backup_failed). If the proxy hides the refusal itself, replay gets the real 400 and the queue empties (ran it: queued 0, online).
- Can the queue block? Yes, while the proxy keeps answering 5xx to writes but lets reads through: 1 queued, page offline, new saves refused with OfflineError after 3 checks. There is no discard button. It clears once the proxy recovers. A dropped connection already behaves this way today.
- Is repeating safe? Yes. Replay sends the original request ID and bytes; an applied-but-lost create was stored once. Import and restore use their normal route with the same ID: the second call was answered from the record (one backup written per action, not two). Examples: same mechanism by reading, not run.
- PR 319: does not touch api.js or state.js. With the rule added to its head, all 94 JS tests pass (90 of its own plus the 4 new ones). On main: 67 of 67 (63 plus 4).
- Fix is the smallest right one: one line in api.js request(). Keep a coded 5xx as a refusal. The CLI (transport.ts:83) and the desktop adapter (adapter.ts:107) treat every 5xx on a write as unknown, so the page is the odd one out.

## planner-3: CONFIRMED BUT low
- Reproduced: 5001 stored, replace leaves 0, restore answers 422 "Imports are limited to 5000 items."
- The limit is deliberate for imports (README.md:291-292; test_boundary_properties.py:738-753 pins preview, merge and replace). Nothing documents it for restore, and app.js:650 promises the replacement "can be reversed".
- Callers of _validate_import: preview_import and import_data. restore_backup reaches it only through import_data.
- Does restore need the protection? No sign of it. With the limit lifted, 5001 items restored in 0.47 s and 20,000 in 2.04 s (16.8 MiB), same item IDs (tmpfs, synchronous=OFF, so a real disk is slower). The 50 MiB file cap still applies.
- Severity: README targets "hundreds to a few thousand items". No data is lost: I split the backup into two files and merged them, and all 5001 items and history rows came back. Item order was not compared.
- Fix tried in a scratch copy: a max_items parameter defaulting to 5000 on _validate_import and import_data, with None passed from restore_backup. The reproduction then restores 5001. Python suite 162 of 163; the one failure (test_startup readonly_file) also fails without the change, because I run as root.
- Keep the limit on /api/import and its preview. Not covered by the fix: an export of more than 5,000 items still cannot be imported on another machine; that is the documented limit.

## planner-4: CONFIRMED (low), looks like an oversight
- `--list` has no Social step, while the file header says "Run HQ's required PR checks locally" and the spec (test-right-sizing-and-ci-efficiency.md:99) counts HQ Social service among the four required workflows.
- Deliberate? No comment, doc or test gives a reason. docs/dev-preview.md:171 lists the four groups without explaining the gap. The b4 handoff describes the mirror and never mentions Social. This clone is shallow, and both files are already in its oldest relevant commit (21059e1), so history cannot settle which came first.
- Fix tried in a scratch copy: with one GROUPS entry, `--only social` ran 527 tests. 2 errors, both because this machine has no IPv6. The 9 existing local-checks tests still pass.
- The fix must also change docs/dev-preview.md:171 and :174, the header comment, and the drift-guard list in local-checks.test.mjs (it names four groups by hand, which is why it missed this).
- Effect is limited: hosted CI still runs Social.
