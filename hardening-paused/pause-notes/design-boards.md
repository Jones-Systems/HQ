# design-boards: paused state (nothing here is exploitable or private)

## Doing at this moment
Phase 2: trying to disprove `renderer`'s findings. renderer-2 is finished. I was reading for renderer-1. No processes of mine are running.

## Fixes finished and committed
None. No commits; the branch cloud/harden-20261225-hq-design-boards is still at 44199ee.

## Fixes half done
None in the worktree. A scratch copy, $S/design-boards/dr/src (main at 44199ee, not a worktree), holds a trial fix for renderer-2: DraftEditor.tsx passes `shown.current` to onSaved, Library.tsx opens the saved draft only if shown. 155 tests pass there: renderer's test, my within-Social test and modules/social/content. Not tested in a browser, no typecheck, no other suites.

## Findings already written down
- Phase 1: $S/findings/design-boards.md, 9 findings (3 medium, 6 low). `renderer` was testing 1 to 6. 9 waits for PR 333.
- renderer-2 verdict: $S/disproof/renderer.md. CONFIRMED BUT: the proposed shell fix breaks the documented "Open Taste" toast after a domain switch (proved in Chrome, $S/design-boards/dr/toast.cjs, with $S/design-boards/dr/distA as the build that has the shell fix). The same pull also happens inside Social, which the shell fix does not cover.

## Reached but not written down (NOT verdicts)
- One run of renderer's reproductions in my worktree ($S/design-boards/dr/run1.log): tests A, B, D, F, G, H, I, J, K, the Social one and the Wiki palette one all fail on main. I checked the reason only for the Social one.
- renderer-1, by reading only: search.ts `rank(candidates, text)` drops provider rows whose title lacks the words, and the Wiki provider does search page text. Two cautions about the fix:
  - "status is done" does not prove the rows answer the current text. useReferenceSearch sets `pending` in an effect, so the first render after a keystroke still has the previous query's rows with status `done`. Storing the answered query in the state and comparing it would be safer.
  - With Design present, searchWithDesign publishes partial results as `pending`, so text-only Wiki hits would appear only once every source answers or the 1.5 s deadline passes. PR 329 splits the read by domain and appends the results in arrival order; status still covers all sources.
  - Work matches titles only, by reading. Social and Design providers were not read, so whether they would gain unexpected rows is open.
- renderer-3, by reading only: PR 329 makes the palette ask per domain, but leaves `find` in references.ts as it is, so "Link to..." would still have the fault.

## Uncommitted files in /home/user/hq-wt/design-boards
Mine, failing on purpose on main, each proves a phase 1 finding:
- modules/design/canvas/test/view/inspector-edits.test.tsx (1 and 6: inspector edits lost or applied to the wrong frame; refused number still shown)
- modules/design/projects/test/form-focus.test.ts (2: Add version focus)
- modules/design/annotations/test/preview-agent-cite.test.ts (3 and 4: cite range end; same text not cited twice)
- modules/design/canvas/test/view/close-save.test.tsx (9: edit lost if the window closes within 400 ms)
Mine, for renderer-2:
- apps/desktop/src/zz-within-social.test.tsx (late save pulls the user from Calendar to the draft, inside Social)
Copies of renderer's tests, to be removed after phase 2, never committed from here:
- apps/desktop/src/renderer-repro-expiry.test.tsx, renderer-repro-social.test.tsx, renderer-repro.test.tsx, zz-wiki-repro.integration.test.tsx
- packages/hq-ui/test/renderer-repro-freshness.test.tsx, renderer-repro-picker.test.tsx

## Next steps, in order
1. Finish renderer-1: test the stale-`done` render and the Social and Design providers, check against PR 329, write the verdict.
2. renderer-3, then renderer-5 with Input.imeSetComposition in Chrome, then 7, 9, 10, 4, 6, and 8 (only confirm it is real).
3. Remove the copies listed above and hand over the verdicts.
4. If asked, fix confirmed findings. After that, the paused second look at my own area (compare model edits its own parser may refuse; leaks across section switches; touch).
