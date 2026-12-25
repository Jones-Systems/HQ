# Verdicts on design-boards findings (tested by `renderer`)

Main at 44199ee, built from a separate copy (`$S/renderer/dd`), real Chromium 159 with real mouse and keyboard events.
Scripts: `$S/renderer/dd-*.cjs`. Fix variants: `$S/renderer/dd-variants/`. Neither worktree was changed.

## design-boards-1: CONFIRMED, wider than reported; use a slightly different fix
Real in the browser, not a test artefact. `node $S/renderer/dd-1.cjs base`:
- A.Y=300 then click B: A stays at top 80, nothing to undo. A label then click B: still "Home v1".
- Wrong frame: B and C both at X 900. Type X=1000 on B, click C: B stays 900, the field for C shows 1000. Focusing X and leaving it, with no typing, moves C to 1000. So the wrong write is real, but needs the same old value AND a later focus of that field.
- NEW, same cause: pressing the SAME frame (click or drag) also drops the edit. A stays at 80 while the field goes on showing 300. The blur arrives after the press has opened a gesture, and `edit` refuses edits during a gesture (`controller.ts:164`).
- NEW, same cause: Grid size typed, then a frame clicked: still 8.
Not deliberate: line 434's comment describes this ordering problem for the inline rename only. No open PR touches either file.
Severity: medium to high. Clicking away is the normal way to finish an edit; the loss is silent; the wrong write can be undone.

Are both halves needed?
- Blur first only: the edits are kept, but the wrong-frame write REMAINS (C ends at 1000). Both updates land in one render, so the field's value goes 900 -> 900 and its effect never runs.
- `key={model.id}` only: no wrong-frame write, but every edit is still lost.
- Blur first + the one-line fix for design-boards-6: everything correct, WITHOUT the `key`. The field resets its text before committing, so nothing stale is left. The key is then optional.

What blurring on press does:
- Invalid value (abc, or W=0): reverts, adds no undo step, the drag that follows works.
- Drag starting on that press: works. A takes Y=300 first, then drags. Two undo steps (the edit, the move), and undo returns to the start.
- Text field outside the board: keeps its text, `change` then `blur` fire once, as they do today for a left press on the board.
- PROBLEM with `active.blur()`: a press on a resize handle, or a middle-button pan, calls preventDefault, so nothing takes focus afterwards. Focus ends on `<body>` and arrow keys do nothing (today it stays in the field).
Recommended fix, tested as variant `rootsix`: when an INPUT or TEXTAREA is active, call `root.current?.focus({ preventScroll: true })` in place of line 435's blur, plus the design-boards-6 line. After a resize the board has focus and arrow keys nudge the frame. Inline rename still commits.
`$S/bin/heavy $S/renderer/canvas-tests.sh base half1 half2 both half1six rootsix`: base 5 failed / 179 passed (all 5 are the new tests); half1 3 failed; half2 4 failed; both 2 failed (design-boards-6 only); half1six and rootsix 184 passed.
Add tests for: pressing the same frame, Grid size then a frame, and focus after a resize-handle press.
