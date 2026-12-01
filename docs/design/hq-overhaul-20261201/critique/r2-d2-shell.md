# Round 2 critique: D2 shell (rail, navigation, palette, Settings, Getting started, status)

Artifact Type: work-note
Artifact ID: note.hq-overhaul-r2-d2-critique
Purpose: Verdict on the single round 2 direction for D2 ("Quiet Frame · round 2", Opus), flow by flow, with the defects still open, how it bears on PR #263's P2-1 and P2-2, and the owner decisions it puts on the table.
Governing artifact: note.hq-design-overhaul-20261201
Owner: lane OV-F2b (flow review, Opus 5.5 xhigh)
Authority effect: none

Reviewed: `variations/d2-shell/opus-r2/` (`rationale.md`, `app.js`, `shell.css` and 81 renders). Judged against
[the round 1 critique](r1-d2-shell.md), [the build spec](r1-d2-build-spec.md),
[the round 2 brief](r1-d2-round2-brief.md) and [the PR #263 review](review-pr-263.md). PR #263 was read with
`git show` only, at `c2bf11d9` (`services/observed-status.ts`, `services/data-source-status.ts`,
`navigation/search.ts`, `shell/shell.css`). There is no competitor this round: the bolder producer did not run.
Companion files: [build delta](r2-d2-build-delta.md), [round 3 brief](r2-d2-round3-brief.md), `r2-d2-critique.json`.

Renders were inspected directly. Every light key screen at 1440 × 900 was read, plus the narrow light renders of
Work, Getting started open, Settings and palette no-results. From the dark sets: palette Dark page, Work dark and
the forced-colours dark captures. All eight decision boards were read, along with forced colours (Design dark, the
typed palette in light, Sources in light, locked Settings in dark, Getting started narrow dark), the status sheet
and the contrast sheet.

## Verdict

**Ready for build, with a small delta. Two owner P2 items stay open, and two boards need a fairer redraw.**

What is good:

- r2 renders the build spec faithfully as the default, on Phase 1's anatomy.
- It fixes all ten round 1 defects. Q8 counts as fixed because chords are no longer drawn.
- The prototype has zero inline styles under a real CSP meta, verified.
- The first real 760 × 560 set and the first real forced-colours capture both exist. The captures found and fixed
  three real defects.
- The key screens read well. The Sources chip is legible without opening it. Settings Overview counts equal its
  rows. The locked rows say why, what unlocks them and where to go. Updates no longer draws a checked box.
  Wiki indexing is never ticked.

What is still wrong:

- It does **not** avoid PR #263's P2-1 or P2-2 by design. It is silent on both, and one r2 screen shows the
  P2-1 softening itself (R1, R2).
- The palette contradicts itself about Work (R3).
- The title bar starves its start zone, so the return label truncates at 1440 (R5).
- The D1 and D2 boards do not present the alternative, or the real risk, fairly (R6, R7).

None of this changes a recommended default.

## Do r2's status model and transition avoid P2-1 and P2-2?

**P2-1 (an aged Planner failure softening to "Last reachable"): no, not by design.**

- r2 models seven states with one shape each: ● ready, ○ sample or not set up, ◌ checking or indexing, ◐ last
  reachable, ▲ unreachable, ■ failed, ⊘ not available.
- PR #263 has nine levels: failed, unreachable, unavailable, stale, limited, checking, sample, unchecked and ready.
  The failure that P2-1 loses is "Refused · start the Planner with --allowed-host…", which is level
  `unreachable`, or "Reachable · limited".
- r2 never draws Refused, Limited, or any failure that has aged or been doubted. Its status sheet has no Getting
  started column, which is where P3-2 lives.
- On `settings-locked`, r2 itself shows the softening. The Work section header says "▲ Unreachable", while the
  Planner address row on the same screen says "Last reachable · 10:42 · not rechecked since".
- r2 does contain the right pattern. Its Failed row keeps the bad word and adds the time ("Social answered with an
  error at 10:47"). The delta's OWNER item turns that into a rule and exact wording.

**P2-2 (section transitions moving preserved content): no.**

- r2 keeps the kit view transition on the workspace wrapper for domain switches. Its motion table has no
  section-switch row.
- The rationale says "No motion touches `[data-hq-content]`". That is not true for a view-transition snapshot of a
  wrapper that contains the captures: their pixels fade and rise with it.
- The D2 storyboard uses abstract placeholder pages, so the owner never sees the Design captures move. Neither
  column says which mechanism runs. A view transition makes the page inert; CSS or WAAPI on the wrapper does not.
- The delta's OWNER item makes section switches instant whenever the page holds `[data-hq-content]`.

## Flows, walked as a user

1. **First launch and Getting started.**
   - **Open (`gs-open`).** The row sits under the board and never covers it. The active step "Connect Work
     (Planner)" is expanded with one primary button, and the others carry a quiet "Set up".
   - **Fold and Hide.** Both are plain buttons. The folded bar reads "Getting started · 2 of 5 · Show steps".
   - **Progress (`gs-progress`).** "Add a Wiki repository · In progress · Indexing 2 of 3 · done when it is
     Ready", with a still ◌ and a half segment. Good.
   - **But the fifth step is invisible** at 1440. It sits inside a 188 px scroller with no cue. At 760, opened, two
     of five steps show (R8).
2. **Domain switch.**
   - The pill and the selected label are clear.
   - Pips show only on Work ▲ and Wiki ◌. Sample data has none, which is right.
   - The motion is judged only through the board (R7).
3. **Palette search (`palette`).**
   - Best match, groups of at most three, "1 more · Tab", underlined matches and the verb "Go ↵" are all good.
   - The disabled action keeps its reason line ("⊘ Select two captures on the board first").
   - The Work card is marked "▲ from the copy loaded at 10:42".
   - The scope counts are consistent within each axis: types are 1 + 5 + 2 records, and domains are 4 + 2 + 1 + 1.
4. **Palette, no results (`palette-none`).** It says what was searched, names the indexing gap and offers the Wiki
   full-text fallback. But it also says "Work is unreachable, so its cards were not searched", while the typed state
   lists a Work card from the cached copy (R3).
5. **Sources chip and popover with Work unreachable.**
   - The chip reads "▲ Work unreachable", or "▲ 1" at 760.
   - The popover says "Opening this runs no checks", and each row has one action.
   - The same source offers **Retry** in the status line but **Check** in the popover and in Settings (R4).
6. **Recovery (`recovery`).**
   - One toast in Wiki, "Work is reachable again · checked 10:51", and the Work pip clears. Good.
   - The second line, "Nothing was queued while it was away", can read as "your edits were dropped" (R13).
7. **Locked Settings and Updates.**
   - Locked rows have reason, unlock and destination. Updates has a single category notice, with "⊘ Not available"
     rows and no box drawn checked.
   - But the Updates page body ships a design note ("Today this page draws one of these boxes checked… baseline
     107") as product copy (R11).
   - The locked-on example "Keep the last loaded copy · On · set by this build" is invented, as the rationale
     admits.
8. **Narrow window, crumbs and Back.**
   - At 760: "← Back · Work › Status board · 176 px search · ▲ 1". The domain and the leaf are kept, and the
     middle collapses to "…". The order is right.
   - At **1440**, though, the canonical pill truncates to "Back to Wiki · Prici…", and a four-level path already
     collapses to "Wiki › … › Pricing a market stall" (R5).
   - The narrow palette footer drops every key label (R12).
9. **Forced colours (emulated, both palettes).**
   - Selection outlines, float borders, outlined progress segments and Canvas-bordered link buttons all hold.
   - Locked titles use GrayText. Chromium's dark high-contrast palette renders that green, which is system
     behaviour, not a defect.
   - One defect: the active palette row's icon tile goes blank (white on white) in light high contrast (R10).
10. **Keyboard.**
    - The `?` page lists 13 bindings, including Esc to leave Settings, Alt+← only while the pill shows, F6, F8,
      Tab scope and Backspace to the root.
    - Nothing is hover-only.
    - The disabled-row Enter behaviour (spec §4.3) is not drawn, but the spec covers it.

## Round 1 defects Q1–Q10

| # | Status | Evidence |
| --- | --- | --- |
| Q1 inline styles | **Fixed.** 0 `style="` in `index.html` and `app.js`; the CSP meta has `style-src 'self'` | grep; `index.html` |
| Q2 queue copy | **Fixed.** "new cards and edits are paused"; no queue anywhere. The recovery line could be softer (R13) | `work`, `recovery` |
| Q3 sheet over content, ring | **Fixed.** A workspace row with no ring | `gs-open`, `d7-board` |
| Q4 ticked while indexing | **Fixed.** "In progress · Indexing 2 of 3" with a still ◌ and no tick | `gs-progress` |
| Q5 meaningless capsule | **Fixed.** The chip is in words | every screen; `sources` |
| Q6 working updater | **Fixed.** Category notice and installed facts. Remove the design note (R11) | `settings-updates` |
| Q7 Design page title | **Fixed.** "Canvas" in the module head, matching the crumb leaf | `design` |
| Q8 chord badge overlap | **Fixed by removal.** No chords are drawn (D9 stays deferred) | — |
| Q9 narrow repeat | **Fixed.** The location is the crumb leaf; the page title appears once | `work-narrow-light` |
| Q10 forced-colour borders | **Fixed** and verified in a real emulated capture. One new tile defect (R10) | `fc-*` |

## Do the boards present both options fairly?

| Board | Fair? | Notes |
| --- | --- | --- |
| D1 flat vs desk | **Partly** | The desk is drawn as −8 px width and −8 px height. Round 1 measured Meridian's desk at 24–32 px. The companion inspector sheet is described ("costs 16 px more") but not drawn. Frames are about 30 % scale at 1440 and about 260 px wide on the narrow board, so the identity argument cannot be judged. The 1:1 corner crop helps. The recommendation stands, but the board undersells the alternative (R6) |
| D2 motion | **Partly** | The timings are honest and sampled from the real curves. But both columns ghost at 45 ms (old 68 %, new 77 %, with "Wiki" and "Work" superimposed). Neither column shows preserved content or names the mechanism, which is the real risk (P2-2). "~60 switches a day" is asserted, not measured (R7) |
| D6 crumbs vs omnibar | **Mostly** | Both sides are drawn at 760, with Back and a deep path, and the omnibar keeps the domain, which fixes M8. The 1440 strips are cropped to 940 px, so the omnibar end is cut off. The caption "every segment clickable" sits over a crumb that already shows "…" (R5) |
| D7 workspace row vs dock | **Yes** | Same screen, same scale. The dock's cost (Boards and Plan week below the fold at 900 px; only a drawer at 760) is visible |

## Findings still open (R1…)

Severity: **high** blocks adopting that piece as drawn; **medium** must be fixed before build or owner sign-off;
**low** is polish.

| # | Sev | Finding | Evidence |
| --- | --- | --- | --- |
| R1 | high | P2-1 is not avoided by design. r2 has seven states against PR #263's nine levels: no Limited and no Refused wording. It never draws an aged or doubted failure, and its status sheet omits the Getting started surface. Its own Settings screen pairs "▲ Unreachable" with "Last reachable · 10:42 · not rechecked since". The Failed row already shows the right pattern: keep the bad word, add the time | `settings-locked-light`, `status-light`; `app.js:115-117, 216, 303` |
| R2 | high | P2-2 is not avoided. The domain switch keeps the view transition on the workspace wrapper, so captures in `[data-hq-content]` fade and rise inside the snapshot. There is no section-switch row. The rationale's "No motion touches `[data-hq-content]`" is false for a snapshot | rationale §6; `d2-board-light` |
| R3 | medium | Truth contradiction in the palette. The typed state lists "Compost bin build · ▲ from the copy loaded at 10:42"; no-results says "Work is unreachable, so its cards were not searched". Both lines come from the spec (§4.2 and §4.3). Phase 1 `search.ts` uses whatever the reference ports return, so the line must come from the actual search response | `palette-light`, `palette-none-light` |
| R4 | medium | One action, two verbs. Work unreachable offers **Retry** in the status line and **Check** in the popover and in Settings. This is inherited from spec §3.5 vs §3.6 | `work-light`, `sources-light`, `settings-light` |
| R5 | medium | The title bar starves the start zone. r2's mirrored `minmax(0,1fr) auto minmax(0,1fr)` grid (Phase 1 uses a flex row with a spacer) caps the start zone at about 540 px at 1440. The spec's 240 px pill cap cannot hold its own canonical label, which needs about 268 px. Result: "Back to Wiki · Prici…" at 1440, and a four-level crumb collapses at 1440 | `work-light`, `work-dark`, `d6-board-light`; `shell.css:65, 82` |
| R6 | medium | The D1 board undersells the desk. It draws a near-identical −8/−8 version with no companion sheet, at thumbnail scale | `d1-board-light`, `d1-board-narrow-light` |
| R7 | medium | The D2 default ghosts. The spec runs out (90 ms) and in (240 ms) concurrently, so at 45 ms both pages are about 70 % visible. Also, neither column shows preserved content or the mechanism | `d2-board-light` |
| R8 | medium | Getting started hides steps without a cue. 4 of 5 steps are visible at 1440 in `gs-progress`, and 2 of 5 at 760 when open. `.gs-body` is 188 px with `overflow: auto` and no edge or count | `gs-progress-light`, `gs-open-narrow-light`; `shell.css:185` |
| R9 | low | The contrast sheet measures text only. Pips (spec §13: ≥ 3:1 on canvas *and* on the selected pill) and the focus ring are unmeasured, for example the yellow ▲ on Warm Graphite's brown pill | `contrast-light`, `work-dark` |
| R10 | low | Forced colours: the active palette row's icon tile renders as a blank white square. The rule `.po.is-active { forced-color-adjust: none }` keeps the tile's author background while the icon turns HighlightText | `fc-palette-light`; `shell.css:431-432` |
| R11 | low | Design notes in product pixels. The Updates body says "Today this page draws one of these boxes checked and greyed (baseline 107)…". The invented locked-on row "Keep the last loaded copy · On · set by this build" must not be ported as a real setting | `settings-updates-light`, `settings-locked-light` |
| R12 | low | The narrow palette footer drops every key label (Move, Open, Close). The spec drops only the "Scope" and "Shortcuts" words | `palette-none-narrow-light` |
| R13 | low | The recovery second line, "Nothing was queued while it was away", can read as lost edits. The status sheet's recovery row shows "Sources ready" although Wiki is still indexing and Social is still on sample data in the same fixture | `recovery-light`, `status-light` |
| R14 | low | "Updates ⊘" is a permanent trailing mark in the Settings category list. Spec §7.1 allows an update dot only when an update exists; a mark that never clears stops meaning "look here" (the M5 lesson) | `settings-light`, `settings-narrow-light` |
| R15 | low | The status sheet drifts from the screens. Its popover column says "edits are paused" where the popover says "new cards and edits are paused". The title says "five surfaces" but four are shown | `status-light`, `sources-light` |

## Owner decisions (recommended defaults)

| # | Decision | Recommended default | One-line rationale |
| --- | --- | --- | --- |
| D1 | Flat frame vs desk and sheets | **(a) Flat** | Even at r2's generous −8/−8 the desk buys no function, docks to flat at 760 anyway and adds a shadow to the largest surface. Ask for a fair redraw (R6) only if the identity argument still matters |
| D2 | Domain-switch motion | **(a) Synthesis**, sequenced (incoming starts after outgoing) | 8 px at the frequency of Ctrl+1–4 is already plenty, and the pill shows direction. Fix the 45 ms ghosting (R7) |
| D2b | Section switch on a page with preserved content (PR #263 P2-2) | **Instant swap, no view transition**, when `main` contains `[data-hq-content]`; only the crumb leaf rolls | Captures must never be rasterised and moved, and section switches are the most frequent navigation |
| D6 | Crumbs + search vs omnibar | **(a) Crumbs + search** | Two controls, two meanings. Fix the start zone (R5) so the crumbs earn their width at 1440. Revisit the omnibar only for narrow windows |
| D7 | Getting started home | **(a) Workspace row** | It never covers content or squeezes navigation. Add a "more steps" cue (R8) |
| P2-1 | Aged or doubted failure wording | **Age never softens a bad status.** Keep the failure word, shape and fix hint, and replace the time phrase (delta OWNER-1) | The fix hint is the only way out of a refused Planner, and r2's Failed row already follows this pattern |
| R3 | Palette coverage line with Work unreachable | **Derive it from the search response**, not from derived status | The typed state and the no-results state must tell the same truth |
| R4 | One verb for "read this source now" | **Check** on every surface | The popover and Settings already say Check for the same operation, and one word lets the user see that it is one action |
| D4, D5, D8, D9 | Unchanged from round 1 | as round 1 | r2 adds no evidence on them |
