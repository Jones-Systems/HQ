# design-boards findings

Effort: `xhigh` (from `echo "$CLAUDE_EFFORT"`).
Worktree: /home/user/hq-wt/design-boards at 44199ee. Phase 1, nothing fixed.

## Status
Phase 1 finished. All source in the area read; tests read only where they bear on a finding.
`S` below is /tmp/claude-0/s/438329747010/scratchpad.

## Proved findings
### design-boards-1 | MEDIUM | Canvas inspector edits are lost, or applied to the wrong frame, when the next frame is pressed
- Where: `modules/design/canvas/src/view/CanvasView.tsx:430-483` (`onPointerDown`; only the inline rename input is blurred, line 435) with `modules/design/canvas/src/view/Inspector.tsx:98-122` (`NumberField`, commits on blur, effect depends only on `[value]`, not keyed by frame) and `:124-132` (`FrameFields`), and the "Frame label" `LabelInput` at `:228` (artboard names at `:211` go through the same path, by reading).
- Trigger: select frame A, type a new X/Y/W/H or label in the inspector, then press another frame (no Enter/Tab first).
- Effect: pointerdown changes the selection before the browser blurs the field, so (a) the typed value is silently dropped, and (b) if both frames share the old value, the typed text stays in the field for the new frame and is written to THAT frame on its next blur.
- Evidence 1, real Chrome 159 on the built preview: `node $S/design-boards/cdp/c1.mjs` ->
  typed Y=300 on item-a, clicked item-b: item-a still top 200px; label edit: still "Home v1"; typed X=1000 on item-b, clicked item-c (both x=900): inspector shows X 1000 for item-c while it is at 900, and simply focusing X then Y moved item-c to 1000px. Clicking EMPTY canvas does keep the edit (root.focus() runs first), so this is a path that was missed.
- Evidence 2, failing test (uncommitted in worktree and `$S/design-boards/1-inspector-edits.test.patch`): `node_modules/.bin/vitest run --config modules/design/canvas/vitest.config.ts test/view/inspector-edits.test.tsx` -> 3 failed (40px vs 300px; 'Home v1' vs 'Renamed'; '1000' vs '1200').
- Strongest counter-argument: pressing Enter or Tab first works, and it can be undone. But the doc comment promises "commits on Enter or blur", the empty-canvas path keeps the edit, and line 434's comment shows the same ordering problem was already fixed for inline rename.
- Smallest fix: in `onPointerDown`, blur the focused text field before anything is dispatched (generalise line 435 to the document's active INPUT/TEXTAREA), and give `FrameFields` `key={model.id}`.
- Files: canvas/src/view/CanvasView.tsx, canvas/src/view/Inspector.tsx, new canvas/test/view/inspector-edits.test.tsx. Open PRs: none touch these files.

### design-boards-2 | LOW | Closing "Add version" drops keyboard focus to the page body
- Where: `modules/design/projects/src/views/detail.ts:396` (`key: panel?.kind === 'version' ? panel.viewId ?? 'none' : 'idle'`) with `modules/design/projects/src/views/forms.ts:122` `AddVersionForm` mount effect that focuses the label input.
- Trigger: open project > Add version > Escape or Cancel, with the real `@hq/ui` Presence the app passes (`app/compose/views/ProjectsView.tsx:26,183`).
- Effect: `closePanel` focuses the opener, then the key changes to 'idle' while Presence keeps the children mounted for the exit, so a second blank form mounts and takes focus. When the exit ends that input is removed and focus lands on `<body>`: a keyboard user loses their place. "Add view" (no key) is correct.
- Evidence, real Chrome: `node $S/design-boards/cdp/addversion.mjs` -> Add view after exit: BUTTON "Add view". Add version after exit: BODY, focus log ["Add version" button, label input]. Same under reduced motion. After a successful add, focus is stolen briefly but then moves to the new card.
- Evidence, failing test (uncommitted, `$S/design-boards/2-form-focus.test.patch`): `node --test modules/design/projects/test/form-focus.test.ts` -> Add view passes, Add version fails (active element is the "For example, Hero first pass" input).
- Strongest counter-argument: it only affects keyboard users and nothing is lost. But the code explicitly returns focus to the opener and the sibling form does it correctly.
- Smallest fix: keep the key while closing, for example hold the last version target in a ref and use it when `panel` is null.
- Files: projects/src/views/detail.ts, new projects/test/form-focus.test.ts. Open PRs: 333 edits forms.ts and interactions.test.ts, 310 edits section.ts/session.ts; none touch detail.ts.

### design-boards-3 | MEDIUM | A citation that ends at the end of its text also marks whatever follows it
- Where: `modules/design/annotations/src/preview-agent/agent.ts:148` (`positionAt`) used for range ENDS at `:247`, `:296`, `:336` (emitCite, resolveOne, exactOne).
- Trigger: cite text that ends at the end of its text node when the next element holds no text of its own (image, divider, coloured block), with no whitespace text node between them (minified or framework-rendered HTML).
- Effect: the end offset maps to offset 0 of the NEXT text node, so the range swallows the elements in between and `getClientRects` returns their boxes. The saved mark, its re-found position and the snapshot highlight the image as well as the quote.
- Evidence, real Chrome: `node $S/design-boards/cdp/cite.mjs`: quote "Ship the plan today." before a 600x240 block -> rects [{0,1,140x17},{0,30,600x240}], in both the cite event and `resolve()`.
- Counter-argument: whitespace between tags in hand-written HTML hides it, and the quote text itself is right. But React/Vue output has no such whitespace.
- Smallest fix: end-biased lookup for range ends (pick the node whose start is strictly below the offset).
- Files: annotations/src/preview-agent/agent.ts, annotations/test/preview-agent.test.ts. Open PRs: none touch annotations.

### design-boards-4 | LOW | Cite ignores the same text the second time, even after the app asked for it again
- Where: `modules/design/annotations/src/preview-agent/agent.ts:243-245` (`lastCite` is only cleared by `setMode`, `:375`).
- Trigger: cite a sentence, undo or delete the mark (or have its capture refused), then select the same sentence again with Cite still on. The undo case follows directly from the code; the refused-capture case is by reading only, and does not apply when the page navigated, because the agent is reinstalled then.
- Effect: nothing happens and nothing is reported. The user must turn Cite off and on.
- Evidence, real Chrome: `node $S/design-boards/cdp/cite.mjs` last line: selection cleared by a click, same sentence selected again -> still 1 event.
- Counter-argument: `preview-agent.test.ts:94` wants "identical selection is reported once". That is about two mouseups on one standing selection, not a new selection.
- Smallest fix: forget `lastCite` when the selection collapses (`selectionchange`), keeping the existing test.
- Files: as design-boards-3.

### design-boards-5 | LOW | The documented browser harness for the preview agent cannot load
- Where: `modules/design/annotations/test/browser/harness.ts:18` (`AGENT_FILES` lacks `host`, which `preview-agent/index.ts` exports from). README "Checks" tells people to run it for real-browser checks.
- Effect: `/agent/host.js` returns 404, the module graph fails, `window.__agent` is never set.
- Evidence: `node $S/design-boards/cdp/harness.mjs` -> `__ready: null __agent: undefined`, `404 .../agent/host.js`.
- Counter-argument: tooling only, no CI use. Fix: add 'host' to the set (one word).

(design-boards-3 and -4 failing tests: `node --test modules/design/annotations/test/preview-agent-cite.test.ts` -> 2 not ok; patch `$S/design-boards/3-4-preview-agent-cite.test.patch`)

### design-boards-6 | LOW | Canvas number fields keep showing a value the canvas refused or rounded
- Where: `modules/design/canvas/src/view/Inspector.tsx:101-105` (`NumberField.commit`), used at `:156` for Grid size (`setGrid` refuses anything outside 1..512; the caller rounds).
- Trigger: nothing selected, Grid size 8, type 600 or 8.4 and press Enter.
- Effect: the field goes on showing 600 (or 8.4) while the grid stays 8, with no message.
- Evidence: real Chrome `node $S/design-boards/cdp/c-num.mjs`; failing test, same file and command as design-boards-1, group "a number the canvas refuses or rounds" -> '600' vs '8', '8.4' vs '8'.
- Counter-argument: cosmetic; reselecting repaints the field. Fix is one line in the function design-boards-1 already touches: put the current value back before calling onCommit (an accepted edit then updates it), as annotations' `Coordinate` already does.

### design-boards-7 | LOW | The Compare page in the Design preview shows only errors
- Where: `modules/design/preview/sections/compare/View.tsx:24` (`createComparison(..., projectId(context.id), ...)`) against `modules/design/compare/src/fakes.ts:182` (`sampleCatalogData()` puts every version in 'sample-project'); refused at `compare/src/controller.ts:216`.
- Trigger: build or run the preview, open Review > Compare. Effect: all three panels say "Can't show Unresolved version / Version home-v1 is not available", Add panel is disabled, Swipe and Before/after cannot be reviewed. preview/README.md says each section's real UI is mounted over its synthetic seeds.
- Evidence, real Chrome on the unmodified build: `node $S/design-boards/cdp/all.mjs` -> 11 sections render without an error notice; review/compare lists the three errors. Screenshot `$S/design-boards/cdp/cmp.png`.
- Counter-argument: review tooling, not the app. But it is the only place this section can be looked at without the desktop app, and nothing tests it.
- Smallest fix: bind the sample versions and views to the comparison's project in that file. Files: preview/sections/compare/View.tsx. Open PRs: none.

### design-boards-8 | LOW | The documented "every test" script skips 36 of 334 Design test files and still reports 0 failing
- Where: `modules/design/preview/section-checks.sh:59,72-86`, described in `modules/design/preview/README.md:63-69` as "Every cone's typecheck, node:test and vitest command".
- Missing against `.github/workflows/design-sections.yml` HQD_INVENTORY: all 33 `app/compose/test/*.test.tsx` (the `app` Vitest row is never run), `app/sections/runs/{connection,pipeline}.test.ts` and `discovery/test/adapters/registry-adapters.test.ts` (globs one level deep; CI uses `**`).
- Trigger: change app/compose or a section's public API, run the script, see "SECTION CHECKS: 0 failing command(s)". Effect: failures only appear in CI.
- Evidence: listing the script's globs against the files on disk -> 334 test files, 36 not run (list in the session output; reproducible with the globs above).
- Counter-argument: CI does run them, so nothing broken can merge. Smallest fix: add the app Vitest run and use the same recursive globs. Files: preview/section-checks.sh. Open PRs: none.

### design-boards-9 | MEDIUM | A canvas edit made just before the window closes is lost  (REPORT ONLY: in PR 333's file)
- Where: `modules/design/canvas/src/view/useCanvasDocument.ts:98` (400 ms autosave timer; flushed only by `close()` on unmount, line 101). No `pagehide`/`beforeunload` handling in the canvas or for it in app/compose.
- Trigger: move or nudge a frame, then close, reload or quit within 400 ms. Effect: the timer dies with the page and the edit is gone with no warning. Annotations (`app/compose/review-close.ts`), requests and the Design chrome session all guard against this; app/compose/views/CanvasView.tsx:173 flushes the camera position on pagehide but not the document.
- Evidence, failing test with a passing control (uncommitted, `$S/design-boards/9-close-save.test.patch`): `node_modules/.bin/vitest run --config modules/design/canvas/vitest.config.ts test/view/close-save.test.tsx` -> "waiting out the delay" passes; "closing the window at once" fails, 0 writes.
- Not proved: that Electron delivers a write started in pagehide before the renderer goes away. A `beforeunload` guard like review-close.ts would be the certain version.
- Counter-argument: the window is 400 ms. PR 333 edits this file (adds unconfirmed-save handling, no close handling), so leave it until that merges.

## Suspected and disproved, or not worth fixing
- Space + drag over a focused frame loses the pan: two space-drags in real Chrome both panned (`cdp/c4.mjs`).
- Retarget options can reject unhandled: `app/compose/board-connect.ts:125-131` catches and returns null.
- Annotation coordinate fields lose or misapply edits like the canvas ones: real Chrome commits to the right mark (`cdp/annot2.mjs`).
- Annotation save stuck in "unknown": deliberate, tested (`annotations/test/review-save.test.ts`, "lost write receipts").
- Unhandled `refreshResolution` rejection: the app always passes `sourceFrame`, so that call never runs there.
- Over-long source revision making a project unreadable: the enrolled catalog already caps it at 300 characters.
- Canvas edits that save an unreadable document, or undo that does not return to the start: 3,000 random sessions of 60 steps, no failure (`fuzz-canvas.mjs`).
- Compare synced-scroll drift: stable, no idle events (`cdp/cmp.mjs`). The last 14px being unreachable needs visible scrollbars, which the app hides.
- Removing both compare panels within the 90 ms fade leaves one invisible: real, but not reachable by hand (`x-compare-double-remove.test.patch`).
- Speed: 1,000 linked frames: links 2.7 ms, labels 1.3 ms, encode 4.9 ms. Project document parse: 500 versions 10 ms, 2,000 95 ms, 5,000 370 ms (quadratic, but far beyond real sizes).
- There is no pixel-by-pixel image comparison in compare (swipe clips, crossfade changes opacity), so there was no such cost to measure.

## Second look (started after the phase 1 hand-over)
Covering what phase 1 listed as not covered: saved-document parsing in projects, compare, flows and the chrome session; leaks across section switches; touch; tests that prove nothing.
Paused here for phase 2 (disproving `renderer`). So far read only: compare/persist.ts, geometry.ts, presets.ts and ui/session.ts, nothing found. Next idea: can a model edit in compare save a layout its own parser refuses (for example a capture with a fractional viewport)?
