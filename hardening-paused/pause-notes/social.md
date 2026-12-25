# social agent: state at the pause

## Doing at this moment
Phase 2, second set: disproving the `host` findings and design-app-2. host-6 was just finished; I was about to read jones-code/host.ts (host-2) and the queue test (host-4).

## Fixes finished and committed
None. No commit exists on cloud/harden-20261225-hq-social beyond 44199ee.

## Fixes half done
None started. The request to fix social-1, 3, 5, 8 and 9 arrived just before the pause. I have not read FIX.md or disproof/social.md yet.

## Verdicts
- disproof/planner.md: all four planner findings, complete and delivered.
- disproof/host.md: host-6 only.
- Not reached, no verdict: host-2, host-3, host-4, host-5, host-7, design-app-2. disproof/design-app.md does not exist.
- Checked for all of them: no open PR touches sources/host.ts, jones-code/host.ts, screen-folders.ts, studio-builds, preview/host.ts, compose/screen-versions.ts or compose/screen-library.ts. PR 320 changes design-host.ts and jones-code/wire.ts.
- sources/host.ts was read for host-4: `list`, `status` and `chooseLocal` do all run in the same queue. Not run, and the race question is not answered.

## Uncommitted tests in /home/user/hq-wt/social (all fail on main on purpose; also in social/repros.patch)
- services/social/tests/test_runs.py: social-1, a failed status write ends the run queue's thread.
- modules/social/content/test/archive-open.test.tsx: social-3, a stale editor after archiving.
- modules/social/workbench/test/harden-receipt.test.tsx and harden-import.test.tsx: findings in findings/social.md, which names each one's test.
Not run: full suites, type check of the new tests.

## Processes
None of mine is running. Scratch copies are left in scratchpad/social (probe/, pl*/, lc/).

## Next steps, in order
1. Verdicts for host-4, host-2, host-7, then host-3 and host-5 (speed), then design-app-2 with a repeat of design-app/cap.mjs.
2. Read FIX.md and disproof/social.md, then fix social-1, 3, 5, 8 and 9 as the coordinator described in the last message:
   - social-1: retry the failed status write about once a second until the service stops, before taking the next run; stderr write inside the protected part; test queues 8 runs or checks the failed run's status.
   - social-3: longer form, tested copy in work/social-3-fixed-actions.ts; do not touch Library.tsx; test Archive, Undo, Restore and text typed meanwhile.
   - social-5: cut by code point at citation.ts:45 and :49.
   - social-8: the 45-draft snapshot should succeed; leave services/social/README.md:105 alone if PR 315 edits it.
   - social-9: catch only around the file read, message starts with the file name, carry on; test three files with the middle one unreadable.
   - services/social in its own commit, apart from modules/social and tools/social-compat. Report to fixes/social.md.
   - social-2, 4, 6, 7 and 10 are not to be fixed.
