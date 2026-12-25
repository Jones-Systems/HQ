# social findings (Phase 1, complete)

Effort: xhigh. Worktree /home/user/hq-wt/social at 44199ee. Nothing fixed, nothing committed.
Uncommitted repro tests, also saved as scratchpad/social/repros.patch:
- services/social/tests/test_runs.py (one added test)
- modules/social/content/test/archive-open.test.tsx
- modules/social/workbench/test/harden-receipt.test.tsx (2 tests)
- modules/social/workbench/test/harden-import.test.tsx
Run the client ones with `TMPDIR=/dev/shm VITEST_MAX_WORKERS=2 node_modules/.bin/vitest run <path>`. All fail on main.
$S below is the scratchpad.

## Worth fixing

### social-1 (medium) One failed status write ends the run queue until the service restarts
- Where: services/social/social_service/runner.py:151-152 (`_loop`).
- Trigger: disk full, or any SQLite error, while a run changes status. The handler's own `finish_run` raises too and the only worker thread ends.
- Effect: later runs stay "queued" even once space is back; after 8, submissions get 409 "Run queue is full" until a restart. Drafts still save, so nothing points at the cause.
- Evidence: `unshare -rm sh -c "mount -t tmpfs -o size=600k tmpfs $S/social/mnt && python3 $S/social/worker_enospc.py $S/social/mnt"` (real full disk, nothing patched): "worker thread alive: False", three runs still queued 5 s after space came back. worker_death.py (injected error) shows the 409. New unit test, from services/social: `PYTHONPATH=tests python3 -m unittest -k status_cannot_be_stored test_runs` fails with "still queued after 20.0 s".
- Against: needs a full disk or I/O error; a restart clears it. But the code comment says "one bad run must never stop the queue".
- Fix: guard the recovery write so the loop goes on. Not decided: the failed run itself would stay "running" and hold one of 8 places until restart.
- Files: runner.py, tests/test_runs.py. No open PR touches runner.py; 315 does not touch test_runs.py.

### social-3 (medium) Archiving or restoring the open draft from the list makes the next save a false "Changed elsewhere"
- Where: modules/social/content/actions.ts:28 (`changeDraft` closes the clean editor before saving) with content/Library.tsx:109-113 (the effect reopens it at once from the old snapshot).
- Trigger: open a draft, choose Archive in that row's "..." menu, then edit and save it. Restore and Undo use the same function; only Archive was run.
- Effect: stored draft is v4/archived, the editor rests on v3/not archived. The save is refused although nobody else changed anything.
- Evidence: archive-open.test.tsx, editor and stored versions printed as above, then the notice. Fails the same way with PR 315's modules/social checked out, which contains PR 313.
- Against: no text is lost; "Load their version" or "Save as copy" recovers. The changeDraft comment says the editor "reopens from the saved record"; it does not.
- Fix: after the save lands, close that editor again if it is still clean and on the old version. Text typed during the save needs care.
- Files: actions.ts and a test. Do NOT edit Library.tsx (see notes). 313/315 change actions.ts, but not this function.

### social-9 (low) A chosen file that cannot be read fails silently
- Where: modules/social/workbench/imports.ts, `readImportFile` (`await file.text()` has no catch). Callers: workbench/fields.tsx `onFiles`, nav/sources/check.ts.
- Trigger: the file is moved, deleted or loses permission between choosing and reading. Effect: unhandled rejection, no message.
- Evidence: harden-import.test.tsx, with a File whose text() rejects NotReadableError. Simulated; not reproduced with a real file. Still fails with PR 331's modules/social.
- Fix: return `{ ok: false, message }` from readImportFile. Files: imports.ts + test. No open PR touches imports.ts.

### social-5 (low) "Start draft" can cut an emoji in half, and the save is refused with a misleading message
- Where: modules/social/workbench/citation.ts:59 and :63 (`slice` counts UTF-16 units; the service counts characters).
- Trigger: an emoji across unit 200 of the first line, or unit 50,000 of the body. Effect: "Title must be text, 1-200 characters" for a 200-character title.
- Evidence: harden-receipt.test.tsx second test; $S/social/surrogate.py (half emoji refused, whole emoji 201).
- Against: needs an emoji at exactly that place; deleting the broken character recovers.
- Fix: cut by code point. Files: citation.ts + test. No open PR touches it.

### social-4 (low, repeated work) Opening an already-finished receipt from Run history reloads the whole workspace
- Where: modules/social/workbench/RunReceipt.tsx:71-75.
- Evidence: harden-receipt.test.tsx first test: "run reads 1 | extra workspace reads 1". The reply is 2.3 MB with 1000 drafts. Same with PR 331.
- Against: loopback reads are cheap, and the refresh is right when the listed record was still active; a fix must keep that.
- Files: RunReceipt.tsx + test. PR 331 adds lines in the same callback, so this would conflict. Better after 331.

### social-8 (low) The opt-in Social compatibility check asserts a cap HQ no longer has
- Where: tools/social-compat/fieldnotes.compat.test.ts:352-359 and its README. The snapshot cap is 16 MiB (apps/desktop/electron/services.ts:8, since 21059e1).
- Evidence: ran it against HQ's own service through $S/social/fake-fieldnotes; log $S/social/compat.log: "Expected the call to be rejected, but it resolved". 19 passed, 6 failed. The other 5 come from HQ's service answering differently from Fieldnotes and are not claimed as faults. Fieldnotes is private and was not run.
- Against: opt-in and not in CI. Files: those two. No open PR touches them.

### social-10 (low, docs) Two READMEs describe an older state
- services/social/README.md:105 says HQ caps responses at 2,000,000 bytes (snapshot: 16 MiB); :116-118 says the golden exchanges are not captured evidence, but `contract/generate.py --check` reports "Verified 21 real HTTP exchanges".
- modules/social/live/README.md:44 "no write path yet" (port.ts:91 has one), :45-46 "Planned" (port.ts:99-106), :103 "six closed routes" (15), :126 "may not be in your checkout yet".
- Against: PR 315 edits both files and 313/322 one line of live/README.md; other lines, but close by. Better after 315.

## Real, but I would not spend a PR on them
- social-6 (low) server.py:207-221: a request body that stalls 30 s gets a 500 without `Connection: close`, then a traceback on stderr. No data touched, the socket closes. $S/social/slow_body.py (timeout lowered to 1 s).
- social-7 (low) extensions.py:86: `splitlines()` refuses JSON Lines sources containing U+2028. slow_body.py `test_lines`. HQ's pages do not call this route.
- social-2 (low, speed) extensions.py:141-150 and store.py:255: GET /api/workspace parses every stored source and scans all runs per source. $S/social/workspace_perf.py: 5.9 ms with no sources; 179 ms with 20 x 1 MB; 583 ms with 100 sources + 20,000 runs. HQ's pages save no sources today.

## Disproved or dropped
- Failed COMMIT leaving the transaction open: SQLite rolls back itself on I/O error and on a real full disk (commit_fail.py, enospc.py).
- Slow typing with many drafts: 18 ms median per keystroke at 1000 drafts in a production build in headless Chrome (12 ms at 500). The jsdom figure of 174 ms was misleading.
- links.ts key-order comparison: needs a link no HQ provider makes.
- Slot checks on load: 230 ms for 1000 timed drafts; realistic numbers are far smaller.
- Time zones: every zone Node reports exists in Python here; the only stored names Node refuses are 'Factory' and 'localtime', which HQ never sends.
- Lost-save and stale-read races in session.ts: covered by PRs 313/315.
- 1e999 in run input, or half an emoji in a brand's project ID, gives 500 instead of 400 (edges.py): HQ's client sends neither the first, nor plausibly the second.
- The 8 analyzers: no wrong result found by reading.

## Notes for the lead
- tools/updater/packaging/compatibility-registry.json lists content/Library.tsx, nav/SocialDomain.tsx and workbench/ToolWorkbench.tsx. Editing them changes HQ's compatibility value. None of the fixes above needs them.
- During my compat run the kernel killed a node process at 12 GB (pid 26396, shared memory limit). My run finished; I cannot tell whose it was, so another agent may have a missing result.
- /dev/shm holds many hq-producer-test-* directories that are not mine. I left them.

## Not covered
- The real Electron app, macOS and Windows, a real Fieldnotes, a power cut mid-write.
- Calendar speed; whole test suites and the typecheck of the new test files were not run.
- No other agent has tried to disprove these yet.
