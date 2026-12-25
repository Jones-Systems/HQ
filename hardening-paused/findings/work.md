effort: xhigh

# work (modules/work/**) - phase 1 report

Two medium and four low findings. Nothing was fixed, committed or pushed. The failing tests are uncommitted in /home/user/hq-wt/work and copied to /tmp/claude-0/s/438329747010/scratchpad/work ($S/work below).
Run them all from the worktree: `TMPDIR=/dev/shm VITEST_MAX_WORKERS=2 node_modules/.bin/vitest run modules/work/views/test/zz-harden-review-repeat.test.tsx modules/work/views/test/zz-harden-calendar.test.tsx modules/work/live/test/zz-harden-check-offline.test.ts modules/work/capture/test/zz-harden-ime.test.tsx`
In zz-harden-calendar.test.tsx only the first and fourth tests back a finding; the second and third are candidates dropped below.
Worth fixing now, outside every open PR: work-1, work-2, work-3, work-4.

## Findings

### work-1 (C2) - medium, data: a held triage key in Review moves capture after capture
- Where: modules/work/views/Review.tsx, `triageKey` (guard on its first line ~38) and `move` (~62-69).
- Trigger: Review > Sort the Inbox, a row focused, hold D (or X, C, M, A, H) past the OS auto-repeat delay.
- Effect: `triageKey` ignores `event.repeat`; `move` focuses the next row in an animation frame, so every repeat lands on the next capture and moves it too. D marks each done, X drops each. Holding N/W/E/1-4 toggles the value on and off with a write each time, so the end value is chance.
- Evidence: scratch test `$S/work/review-repeat.test.tsx` (also uncommitted at modules/work/views/test/zz-harden-review-repeat.test.tsx), 33 ms between repeats: `TMPDIR=/dev/shm VITEST_MAX_WORKERS=2 node_modules/.bin/vitest run modules/work/views/test/zz-harden-review-repeat.test.tsx` -> 2 failed. One held D wrote in-a, in-b, in-c, in-d, in-e all to done (expected in-a only); one held N sent 5 patches (expected 1).
- Counter-argument: each move has Undo and is only a planning change; someone could hold the key on purpose. But the undo toast covers one move at a time, no doc or test mentions hold-to-triage, and Calendar, PlanWeek, PlanningViews, ScheduleDialog, nav/keys.ts and nav/undo.ts all refuse `event.repeat`.
- Smallest fix: return when `event.repeat` for the write keys (arrows may keep repeating). Files: modules/work/views/Review.tsx plus a test in modules/work/views/test.
- Open PRs near: none touches Review.tsx (checked pr-files.tsv).

### work-2 (C1) - medium, speed: every render of the status board is quadratic in cards; typing in the toolbar stalls
- Where: modules/work/board/BoardCard.tsx (~70, `moveMenuEntries(columns, item.id)` in the body of every card) and modules/work/board/moves.ts (`moveMenuEntries` -> 11x `resolveMove` -> `locate`, which maps every column to ids and scans them).
- Trigger: any render of the board: each character typed in the toolbar capture (ui.setCapture re-renders WorkDomain and the board), each 20 s poll, each store write (several state changes), each card focus, each drag-target change. All menus are closed at the time; the entries are only needed once one opens.
- Effect and measurement (real WorkDomain, minified production build, headless Chrome, median of 9 keystrokes / 5 polls, board page). Scripts in $S/work/bench (main.tsx, vite.config.mjs, run.py):

  | cards | one keystroke, main thread | with positions looked up once | one idle poll | with lookup |
  |---|---|---|---|---|
  | 300 | 27 ms | 16 ms | 24 ms | 16 ms |
  | 1000 | 129 ms | 43 ms | 118 ms | 40 ms |
  | 3000 | 641 ms | 139 ms | 698 ms | 132 ms |

  Mount at 3000: 1598 -> 1129 ms. `moveMenuEntries` alone for all 3000 cards: 586 ms in Vitest ($S/work/bench-board.test.tsx).
- Counter-argument: 3000 live cards is a lot, and at 300 it is 11 ms. But Done and Dropped cards stay on the board until archived by hand, and at 1000 cards it already drops several frames per character.
- Smallest fix: have `moveMenuEntries` derive `disabled` from the card's status, index and column length, found through one per-`columns` position map, with the same labels and intents. Files: modules/work/board/moves.ts (maybe BoardCard.tsx) and board/test/moves.test.ts (check new entries equal resolveMove for every card).
- Open PRs near: none touches moves.ts, BoardCard.tsx or StatusBoard.tsx.
- Not claimed: the remaining ~140 ms at 3000 is the plain linear re-render of every card.

### work-3 (C7) - low: a refused Alt+arrow in Calendar still flips the month
- Where: modules/work/views/Calendar.tsx:228-243 `onChipKey` (setCursor and setFocusKey run before `commit` applies `planningBlock`).
- Trigger: month view, a date chip near a month end, Alt+arrow while the card's last change is still saving (a second quick press or a held key), or while the card is paused, offline or unconfirmed.
- Effect: nothing is written (correct), but the calendar jumps to the next month, away from the chip, which stays where it was.
- Evidence: `$S/work/calendar-and-settings.test.tsx` (at modules/work/views/test/zz-harden-calendar.test.tsx), first test: expected 'October 2026', received 'November 2026', with one write recorded.
- Counter-argument: view state only, one click to go back.
- Smallest fix: announce and return on `planningBlock(env.store.getState(), item)` before moving the cursor. File: modules/work/views/Calendar.tsx. No open PR touches it.

### work-4 (C5) - low: after a restart with the Planner down, Check says "this Planner offers no replay check"
- Where: modules/work/live/adapter.ts:204 (`observedFeatures ?? []` treats "never read" as "not supported").
- Trigger: an unconfirmed change kept on the device, HQ restarted while the Planner is unreachable, then Check.
- Effect: the row says it cannot be checked and asks for a manual read-back, when the truth is that the Planner did not answer. A person may stop tracking a change that a later Check would settle. Check stays available, so nothing is lost by itself.
- Evidence: `$S/work/check-offline.test.ts` (at modules/work/live/test/zz-harden-check-offline.test.ts): expected {unavailable, unreachable}, received {replay_indeterminate, unsupported}.
- Counter-argument: the store's `checkable` still allows another Check, and the page shows the Planner as unreachable too.
- Smallest fix: when `observedFeatures` is null, `await readVersion()` first, as `write` already does for its baseline. File: modules/work/live/adapter.ts. PR 313 touches live/durable.ts only.

### work-5 (C6) - low, data: Quiet after overwrites a time zone or week start just changed on another device
- Where: modules/work/views/Review.tsx `QuietAfter.commit` sends `{ ...env.settings, stale_days }`; settings writes carry no revision.
- Trigger: week start or time zone changed in the Planner's own page, then Quiet after changed in HQ before the next poll (up to 20 s, longer if polls fail).
- Effect: the other change is silently reverted for every client.
- Evidence: fourth test in `$S/work/calendar-and-settings.test.tsx`: week_start 'mon' became 'sun'. live/test/transcript.test.ts:80 shows the service merges a partial settings body, so sending only the changed key is safe there.
- Counter-argument: short window, one user, rarely changed settings. The offline queue already compares per key.
- Not proposed now: the clean fix is in core/store.ts and core/durability.ts (`validSettings` needs all three keys), which PRs 313 and 316 rewrite.

### work-6 - low: Enter that ends an input-method composition saves a half-typed capture
- Where: modules/work/capture/QuickCapture.tsx `onTitleKey` (Enter with no composition check). Same gap in detail/Checklist.tsx (add, commit) and detail/CardDetail.tsx `onLineKey`.
- Trigger: typing a title with a Japanese, Chinese or Korean input method on macOS, where Enter accepts the candidate and arrives as key Enter with isComposing true.
- Effect: the capture is created with the unfinished title and the dialog closes.
- Evidence: `$S/work/ime.test.tsx` (at modules/work/capture/test/zz-harden-ime.test.tsx): one `create` sent, none expected. Simulated event; not tried with a real input method.
- Counter-argument: no sign the owner uses one. But ScheduleDialog, PlanWeek, TopBar and nav/keys.ts all check it.
- Smallest fix: return early on `event.nativeEvent.isComposing`. PRs 313 and 316 edit all three files (not these lines), so leave it until they land.

## Suspected and dropped
- Review page `includes` scans (views/Review.tsx:28-34): 18 ms per render at 1000 Inbox captures, 4 ms at 300. Not worth a change.
- core/store.ts refresh and move are quadratic, but cost 19 ms and 34 ms at 3000 cards outside the port ($S/work/bench-store.test.ts). PRs 313 and 316 own the file.
- live/wire.ts snapshot decoding: 2 to 4 ms for 1000 to 3000 cards.
- Calendar, Weekly plan, Timeline, Glance and By date at 2000 dated cards: 46 to 164 ms of main thread per toolbar keystroke, 12 to 28 ms at 300. Linear, no single cause found.
- List takes 1.1 s to open with 300 cards and 6.2 s with 2000 in the same bench. It grows linearly and later renders are cheap (47 ms at 300). I did not isolate the cause; each row holds four native selects. No small fix to offer.
- Moving, resizing and start-dragging timed blocks across seven time zones and both 2026 clock changes: 39,485 accepted moves in a seeded run, none changed a block's length ($S/work/fuzz-grid.test.ts). 46 results landed off by the clock change; the one example I checked of each kind falls in the repeated hour, which a stored wall time cannot tell apart; 30 blocks not drawn at that hour are next to PR 330.
- A one-hour block cannot be moved onto the repeated hour: refused with a message, one hour a year.
- "next week" typed on a Sunday offers the ISO week that Weekly plan calls "this week" with a Sunday start. The offer shows the week and must be accepted; which week is meant is a matter of taste.
- DateEditor and Checklist saving by list position after a refresh: real, already covered by PR 316.
- Opening a card reads the whole board once per Work link (detail/HqLinks.tsx, references/provider.ts). Cards rarely hold more than a few, and PR 329 edits that function.
- Two tests with no `expect` of their own (core/test/planner-properties, store-properties) assert inside shared helpers.
- By reading only, nothing found: write ledger and one-shot Apply, save ordering in live/durable.ts, wire decoders, listener and timer cleanup in the drag, calendar, timeline and board code, week and ISO-week arithmetic, export.

## Not covered
- No real Planner, desktop shell, touch, screen reader or real input method; the browser timings are headless Chrome on a shared machine, so treat them as ratios.
- core/store.ts, core/durability.ts, capture/drafts.ts and the detail panel were read at main only. I did not review what PRs 313 and 316 change in them.
- The existing modules/work suite, typecheck and build were not run, because nothing was changed.
- CSS and visual layout.
