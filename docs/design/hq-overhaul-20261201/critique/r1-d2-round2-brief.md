# Round 2 brief: D2 shell

Artifact Type: work-note
Artifact ID: note.hq-overhaul-r1-d2-round2-brief
Purpose: One paragraph each for the Opus and the bolder producer of round 2, D2.
Governing artifact: note.hq-design-overhaul-20261201
Owner: lane OV-F2 (flow review)
Authority effect: none

## Before you start (both producers)

1. Read [the round 1 critique](r1-d2-shell.md) and [the Phase 2 build spec](r1-d2-build-spec.md).
2. Read what PR #263 already ships, read-only through `git show origin/design/hq-overhaul-b2-shell-20261201:<path>`,
   starting with `docs/ui-map/surfaces-shell.md`.
3. The shared rules in `variations/BRIEF.md` still apply.

Both producers converge on the recommended merge: Quiet Frame's flat frame, status language, palette and keyboard
model; the listed Meridian ideas; and Phase 1. Round 2 is judged on three things, not on new concepts:

- how clearly each producer renders both answers to the riskiest open decisions, side by side, on the same screens;
- whether every round 1 defect is gone;
- the two gaps neither round 1 set covered: a real 760 × 560 pass on every key screen, and a real forced-colours
  render.

Write the prototype class-based from the start, with no inline `style=` attributes, under CSP `style-src 'self'`.

## Opus producer (refined)

Render the build spec as the default on the same fictional data as round 1, without redesigning it. Cover these
screens, in light and dark, at 1440 × 900 and 760 × 560:

- Design, Work and Settings › Overview with Work unreachable;
- the typed palette;
- palette no-results with Wiki indexing;
- the Dark palette nested page;
- the `?` shortcut page;
- the Sources popover;
- the domain status line in each state;
- Getting started open, folded and with one step in progress (indexing, not ticked);
- a Settings category with a locked-on value and a whole-category locked notice (Updates unavailable in this
  build).

Then add one comparison sheet per decision, each at both sizes. Draw the recommended answer on the left and the
alternative on the right:

- **D1:** the flat frame vs Meridian's desk-and-sheets, on the Design board and Work.
- **D2:** a domain-switch storyboard with the synthesis page transition vs the ±24px directional deck, with frame
  timings.
- **D6:** separate crumbs + search vs the location-in-the-bar omnibar, including a deep path at 760px.
- **D7:** the Getting started workspace row vs the navigator dock.

Render forced colours for real: Chromium with emulated `forced-colors: active`, dark and light high-contrast
palettes, covering the rail, title bar, typed palette, Sources popover, Settings with a locked row, and Getting
started. Fix every Quiet Frame defect Q1–Q10. In particular, remove the "changes queue" copy and the
working-updater screen, and say in `rationale.md` which pixels are default and which are alternatives.

## Bolder producer

Converge on the same merge, and make the strongest honest case for the three Meridian ideas the critique set aside,
each built so the owner can adopt it as a swap rather than a redesign.

1. **The desk-and-sheets frame [D1].** Measure the cost in pixels at 1440 and 760. Show it with and without the
   companion inspector sheet. Show how it docks at 760.
2. **Directional rail motion [D2].** Implement it with CSS transitions or WAAPI on the workspace wrapper, not View
   Transitions, so input is never blocked. Keep `[data-hq-content]` and any live preview frame out of the moving
   snapshot. Show a ten-switch sequence with the frequency cost noted.
3. **The omnibar [D6].** Show clickable path segments inside the bar, and a deep path that keeps the domain instead
   of truncating it to "W.".

Also render the rail peek with a full keyboard path (→ on a rail item opens it; ↑↓ move; Enter goes; Esc returns
focus), so D9 can be decided on accessibility, not on hover.

Write the `rationale.md` round 1 lacked: flows, keyboard map, accessibility, risks and an honest self-critique.
Fix defects M3–M17. In particular, show one back affordance (no → arrow), pips only when a source needs attention,
a Settings summary whose counts match its rows, and Getting started steps that are not ticked while indexing.

Deliver the same 760 × 560 set and the same real forced-colours render as the Opus producer, with
`forced-color-adjust: auto` on status shapes, so the two sets can be compared screen for screen.
