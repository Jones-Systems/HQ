# Disproof of work-1 to work-4 (by planner)

Method: each path traced from the real entry point; reproductions run in /home/user/hq-wt/planner; the real `WorkDomain` driven in headless Chrome with real key events (500 ms delay, then a repeat every 33 ms). Fixes were tried through a build transform, so no tracked file was edited. Scripts: $S/planner/workui/ ($S = the shared scratchpad).

## work-1: CONFIRMED BUT (medium). The fix must sit in a particular place, and a worse bug sits next to it (work-7)
- Reproduced in the page, not only in happy-dom (`node $S/planner/workui/w1n.mjs base`): D held for 0.63 s moved it-0 to it-4 to Done, with 0 ms and with 20 ms per write. Holding W or 1 for 0.67 s sent 6 writes and saved **nothing** (the value ended null, revision 7).
- Correction: a held N does not send 5 patches in the app. It sends one, because the capture dialog opens and takes focus (work-7). The finding's test mounts PlanningViews without the Work shell, so it cannot see this.
- Is it a wanted way to sort fast? No. The design asks for "a key per choice, then the next item" (docs/design/work/flow-assessment-20261103.md, T-2) and "Every write stays one store call with Undo. Nothing is batched behind the user's back." No doc, hint or test mentions holding. Undo keeps 40 entries (core/store.ts:24), so Ctrl+Z several times does recover it; that keeps this at medium.
- Only the arrows are pure movement and must keep repeating. Enter must not: Enter held on a row's Done button moves that card, focus lands on the next row, and the repeats open the next card (nav got item/it-1 three times).
- Right fix: keep `preventDefault()` and `stopPropagation()` for a repeated write key, then return. In `triageKey`: `if (event.repeat) return;` directly AFTER the line `event.preventDefault(); event.stopPropagation();` that follows `if (!motivation && !horizon && !status) return;`, and `if (!event.repeat) env.openItem?.(item.id)` in the Enter branch.
- Trap, tested: an early `if (event.repeat && !arrow) return;` at the top lets a held N bubble to the Work shell, which opens quick capture and types "nnnn" into its title, even with work-7 fixed.
- With the right fix in Chrome: hold D moves one card; four quick taps (110 ms apart) still move four; hold ArrowDown still walks five rows; Enter still opens a card.
- Files: modules/work/views/Review.tsx + a test. Not registered. No open PR changes it.

## work-7 (NEW, found while testing work-1): MEDIUM, every press. N on a triage row saves "Need" AND opens quick capture
- Where: modules/work/capture/DraftsPanel.tsx, `useCaptureShortcut` (`element.addEventListener('keydown', ...)` on the Work root). That element is below React's root, so this native listener runs before React's delegated `triageKey`. At that point `event.defaultPrevented` is still false, and React's `stopPropagation()` comes too late.
- Trigger: Review > Sort the Inbox, a row focused, one normal press of N. The page itself tells the owner to do this ("Why: N Need").
- Effect in Chrome: the reason is saved, then the capture dialog opens and takes focus. The documented sequence N, 2, M wrote only `need` and typed "2m" into a new capture's title; the horizon and the move were lost. W, 2, M works.
- Failing test: $S/work/disproof/triage-n.test.tsx (put it in modules/work/nav/test/). It fails on the open dialog after the one correct write.
- Not deliberate: nav/keys.ts:34 solved exactly this for the number keys ("Document bubble runs after scoped React handlers have reserved triage keys"); N was missed. builder-brief-common.md:62 says scoped keys own their key. The existing N tests never focus a triage row.
- Smallest fix, tested in Chrome: listen on `document`, as nav/keys.ts does, and return unless `event.target` is a Node inside `element` (without that check N would work outside Work; capture.test.tsx:23-29 guards this). The defaultPrevented check is already there.
- Files: modules/work/capture/DraftsPanel.tsx + a test in modules/work/nav/test. Not registered. No open PR changes DraftsPanel.tsx (checked by blob against each PR's merge base).

## work-2: CONFIRMED BUT (low at 300 cards, medium from about 1000). The gain is real; a simpler fix than the proposed cache gets nearly all of it
- Repeated in the real `WorkDomain`, minified build, headless Chrome, shared machine (`$S/planner/bench2/bench.txt`, medians). Script time for one toolbar keystroke / one idle poll / one title save, in ms:

  | cards | now | position map (proposed) | find once, no cache | `useMemo` in BoardCard only |
  |---|---|---|---|---|
  | 300 | 32 / 26 / 71 | 17 / 15 / 38 | 22 / 23 / 57 | 17 / 14 / 60 |
  | 1000 | 128 / 142 / 246 | 41 / 48 / 100 | 55 / 52 / 123 | 34 / 33 / 279 |
  | 3000 | 826 / 767 / 1574 | 129 / 153 / 335 | 180 / 166 / 401 | 111 / 103 / 1521 |

- `moveMenuEntries` alone for every card at 3000: 776 ms now, 4 ms with the map, 24 ms finding the card once.
- Same entries and disabled flags? Yes, compared with JSON equality for about 9,800 cards on 1,500 random boards ($S/planner/bench2/equal.test.ts, equal.txt): 0 differences. That covers empty columns (1,474 boards), a filter on (600), cards hidden by a filter or archived (3,919, everything disabled as now) and an unknown id. A collapsed column changes nothing: `columns` always holds all seven statuses; collapsing only skips drawing.
- A card listed twice does differ (the flags follow the other copy). It cannot happen with a real Planner: `id TEXT PRIMARY KEY` (services/planner/planning/store.py:90). The decoder does not reject it, but React keys on the id already. Even then only a grey menu entry is wrong; the move itself still goes through `resolveMove`.
- Preferred fix: in `moveMenuEntries` find the card's status and index once, then set `disabled` from them. No cache, no assumption that `columns` is never changed after first use, about 88% of the gain. The WeakMap map is also correct if the last bit is wanted (nothing mutates a `boardColumns` result today). `useMemo` alone leaves every save as slow as now, so not that.
- Must have: a test that ties the copied rule to `resolveMove` for EVERY card on a board with empty, one-card and longer columns, filtered and not (`entry.disabled === (resolveMove(columns, id, entry.intent) === null)`), plus an id that is not there. moves.ts says it is the single move model, so the flags must not be able to drift.
- Realism: 300 cards costs about 10 to 15 ms per key on this slow shared machine. Done and Dropped cards stay until archived by hand, so 1000 is reachable, not typical.
- Files: modules/work/board/moves.ts, board/test/moves.test.ts. Not registered. No open PR changes them.

## work-3: CONFIRMED BUT (low, a little worse than reported: keyboard focus is lost too). The proposed fix is right
- Real page, month view, card on 2026-12-26 (`node $S/planner/workui/w3.mjs base`): Alt+Left, then Alt+Down while the first change is still saving. One write (correct), but the title goes to "January 2027", the chip is not shown and focus falls to the page body, so the next Alt+arrow does nothing. After the save finishes the page is still on January with no focus. The same happens with the Planner offline.
- Would checking first change what is announced? No. `commit` already announces the same `planningBlock` text; before and after the fix the live region said "Saving…" and "Planning paused while the Planner is offline."
- Would it change where focus goes? Yes, for the better: focus stays on the chip and the month stays on December. Today the refused call also clears `focusKey` while the first save is still running; returning before `setFocusKey` avoids that as well.
- Allowed moves are unchanged (`w3.mjs fix`): Alt+Down into January and Alt+Up back follow the date with focus kept; holding Alt+Right behaves the same with 0, 60 and 250 ms per write. The existing test "Alt+↓ moves a week, keeps focus on the chip, and follows the date into the next month" is the wanted path and must stay green.
- Fix that was tested, in `onChipKey` after the `if (!patch) return;` line: `const reason = planningBlock(env.store.getState(), item); if (reason) { env.announce(reason); return; }`. Assert focus as well as the month in the test.
- Still open after this fix: a move the Planner refuses AFTER it was sent (the item changed on another device) also leaves the calendar on the next month with focus lost, because the month moved before the answer. Going back on failure could pull the page away from someone who has moved on, so I would leave it and say so.
- Second place? No. The timed grid checks `planningBlock` before `goTo` (views/TimeGrid.tsx `current`), and the narrow board queues a second move behind the first, so both land.
- Files: modules/work/views/Calendar.tsx + a test. Not registered. No open PR changes it.

## work-4: CONFIRMED, and worse than reported (medium, not low). The proposed fix is right and complete
- Run end to end with the real store, real live adapter and a saved document across a restart ($S/work/disproof/restart.test.ts; goes in modules/work/live/test/). Session 1 loses the answer to an edit. Session 2 starts with the Planner down.
- What the finding missed: this Check sends **nothing at all**, yet the store treats the made-up answer as a reply. `recoveryFailure` calls `answered()` for `replay_indeterminate` (core/store.ts), so the status changes from "Offline" to **online**, "1 unconfirmed", with the Planner still down.
- The wrong answer is written to disk (`{"kind":"indeterminate","reason":"unsupported"}`), so it is shown again after another restart.
- "A later Check would settle it" holds only after some other read succeeds. With the Planner back up, Check pressed before the next poll (up to 20 s) still says "offers no replay check" and still sends nothing.
- The counter-argument is weak: the text tells the owner to read the board and that nothing will be sent, for a change that a single lookup settles.
- Can a Planner that truly lacks the feature still be told apart? Yes, tested with `features: []`. Down: "Offline", still unconfirmed. Back: `GET /api/version` answers without the feature and the row says "offers no replay check", as today. `null` (never read) and `[]` (read, not offered) are different values; only `?? []` merges them.
- With the fix: Planner down gives Offline, still unconfirmed, nothing written; Planner back gives version, replay, state and "Saved".
- Tested fix, in `replay()` in live/adapter.ts, just before the REPLAY_FEATURE test: `if (observedFeatures === null) await readVersion();`. It adds one read per session at most. The existing test "sends nothing without requests.replay or a recorded intent" stays green.
- Files: modules/work/live/adapter.ts + a test in modules/work/live/test. Not registered (the registry lists live/durable.ts, intent.ts and wire.ts, not adapter.ts). PRs 313 and 316 do not change adapter.ts.
- Not proposed: changing `recoveryFailure` in core/store.ts. With the adapter fixed, `unsupported` means the Planner really answered, and store.ts is registered and rewritten by PRs 313 and 316.

## All five fixes together (work-1, 2, 3, 4 and 7)
- Whole modules/work suite, 70 files, 1303 tests. Unfixed: 8 failed, 1295 passed (the 8 are the findings' tests, mine and the dropped candidates). All fixes applied: 3 failed, 1300 passed. Those 3 are the two dropped candidates and work-5, in the copied calendar test. Nothing that passed before fails.
- Exact replacements used: $S/planner/workui/fixes.mjs (`once` in $S/planner/bench2/variants.mjs for work-2).
- Not covered: the real desktop shell, macOS, a real Planner service, a screen reader. On macOS a held N, E, A or C may open the accent pop-up instead of repeating; not checked.

## work-7, second pair of eyes (by `work`): CONFIRMED, medium, and the proposed fix is right. It changes one more thing than intended
- Checked in headless Chrome on the real `WorkDomain`, one N keydown on each of 474 focusable controls across all ten pages and an open card, before and after the fix ($S/work/nkey/matrix.mjs, matrix-base.json, matrix-fix.json; synthetic keydown, capture dialog closed between controls).
- Today all 45 changed controls in Review are inside a triage row (the row, its title link and its buttons): each one saves the reason AND opens capture. With the fix each still saves and capture stays closed.
- Unchanged by the fix: Calendar, Weekly plan, By date, Glance, List, Timeline, Archive, Settings, the open card, and Review outside the triage rows. No text field, text area or select opens capture in either version.
- Side effect: N on a board card's "Move" menu button no longer opens capture (3 controls on the board, the same 3 with a card open). BoardCard.tsx:80 stops every key there on purpose: "The menu owns its keys (arrows, Enter, Escape, type-ahead), so they stop here". The number keys are already quiet there for the same reason. I would accept it.
- By reading only, not run: `Menu` type-ahead (packages/hq-ui/src/components/Menu.tsx, default case) does not call preventDefault, so N in an open menu outside the board (for "Next") would still open capture with this fix. The script for it is ready: $S/work/nkey/menus.mjs base|fix.
- Outside Work was not run in Chrome by me. The `element.contains` check covers it, and capture.test.tsx:23-24 tests it.
