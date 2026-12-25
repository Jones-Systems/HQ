# wiki, paused

## Doing at this moment
Phase 2: trying to disprove the design-app findings. design-app-4 is done and written to /tmp/claude-0/s/438329747010/scratchpad/disproof/design-app.md. I was between design-app-4 and design-app-6. No process of mine is running. Nothing in the worktree changed in phase 2.

## Fixes finished and committed
None. Nothing committed or pushed.

## Fixes half done
None in the worktree. A candidate fix for design-app-4 exists only in a scratch copy: /tmp/claude-0/s/438329747010/scratchpad/wiki/dis/tree (git diff there, 2 edits in modules/design/app/compose/imports-storage.ts). 50 of 50 tests in three import test files pass there. Not type-checked, not run in the app, no contract text changed.

## Verdicts reached
- design-app-4: CONFIRMED, fix better placed in imports-storage.ts commit(). Full evidence in the disproof file.

## Partial evidence, no verdict
- design-app-1: harness /tmp/claude-0/s/438329747010/scratchpad/wiki/dis/run.sh, output /tmp/claude-0/s/438329747010/scratchpad/wiki/dis/flake-output.log.
  - Idle: passes. Four busy loops on its core: 2 of 2 runs fail, with the CI error among the errors; Annotations took 1.3 to 1.4 s to load.
  - Requests held back 4 s with a longer wait: passes, so the page does arrive.
  - Code imported early, four busy loops: the sections load in 7 to 22 ms and the one-second error is gone, but the runs I read still failed with "Test timed out in 5000ms". So the proposed fix removes the CI error and does not protect against a much slower machine. The load was heavier than in CI (other agents were also running), so a lighter run is needed.
  - Lazy loading: modules/design/ui/test/vite/section-outlet.test.ts tests the loading state, a failed load with Try again, and one load per section, using stub sections. Not checked: whether another test loads the real section descriptors.
- design-app-6: from reading only. PR 329 changes only design-search.ts (and a test) and splits the non-Design search, so it does not touch this read budget. renderer-1 is in navigation/search.ts and CommandPalette.tsx; different cause and files, so two separate changes look right.
  - Open question that could change the finding: the palette passes the shell project (PresentationShell.tsx:421, context.id, starting as hq-local), while a request carries the project it was made in, and reference-reads.ts lists only an exact match. If the shell project does not follow the opened project (setContext, PresentationShell.tsx:97, not traced), Quick Open may miss those requests at any count.
- design-app-3, -7, -8: finding text read, nothing run. design-app-2 belongs to social, -5 is a duplicate.

## Findings of my own area (phase 1)
All nine are in /tmp/claude-0/s/438329747010/scratchpad/findings/wiki.md, complete. host was testing them; I have not seen its verdicts.

## Failing tests still uncommitted, in /home/user/hq-wt/wiki (kept as they are)
- modules/wiki/core/test/hardening-wiki.test.ts and modules/wiki/ui/test/hardening-wiki.test.ts: 6 failing cases in total that reproduce wiki findings, mapped to them in /tmp/claude-0/s/438329747010/scratchpad/findings/wiki.md. Copies: /tmp/claude-0/s/438329747010/scratchpad/wiki/hardening-core.test.ts, /tmp/claude-0/s/438329747010/scratchpad/wiki/hardening-ui.test.ts. Expected to fail until the fixes exist.

## Next steps
1. design-app-6 through the real palette, answering the open question first.
2. design-app-3, then finish design-app-1 with a lighter load, then 7 and 8.
3. Read the verdicts on the wiki findings, then fix the confirmed ones. README and docs/dev-preview.md corrections are allowed; the AGENTS.md points in wiki-9 are the owner's.
4. Remove the scratch copy /tmp/claude-0/s/438329747010/scratchpad/wiki/dis when no longer needed.
