# D2 build delta after round 2

Artifact Type: work-note
Artifact ID: note.hq-overhaul-r2-d2-build-delta
Purpose: The changes to `r1-d2-build-spec.md` that round 2 (Quiet Frame r2) justifies, sized for the shell builder before it stops new work at 13:30 UTC, plus the two PR #263 P2 items written out for the owner.
Governing artifact: note.hq-design-overhaul-20261201
Owner: lane OV-F2b (flow review); consumer: shell builder (layer B2, `design/hq-overhaul-b2-shell-20261201`, PR #263)
Authority effect: none

Apply these on top of [the build spec](r1-d2-build-spec.md). Everything else in that spec stands. The reasons are in
[the round 2 critique](r2-d2-shell.md), findings R1–R15. Every NOW item stays inside `apps/desktop/src/**` and
`docs/ui-map/**`. None needs a new stored key, capability, token, contract or layer.

- **NOW:** apply before the builder stops.
- **LATER:** record it for the next pass; do not start it now.
- **OWNER:** a P2 fix from the PR #263 review. Under the shared review-finding disposition it is not implemented
  without the owner's direction. The exact wording is here so the owner can approve it as written.

## NOW

| # | Spec section | Change |
| --- | --- | --- |
| N1 (R3) | 4.3 No results, line 2 | Take the coverage line from **what each record source returned for this query**, not from derived status alone. **If** the domain is not Ready **and** its search returned rows, say: "Work is unreachable, so only the copy already loaded was searched." **If** it returned unavailable or nothing, say: "Work is unreachable, so its cards were not searched." In that case no Work row may appear in the typed state either. A typed Work row from a non-Ready source carries the detail "▲ from the copy already loaded". Use the source's real level word (Unreachable, Refused, Last reachable) in place of "unreachable". |
| N2 (R4) | 3.6 Content and examples; 3.5 Popover rows | The action that reads one source is **Check** on every surface: status line, popover, Settings and Getting started. Status line example: "▲ Unreachable · showing what loaded at 10:42 · new cards and edits are paused · Check". Social failed: "■ Failed · … · Check". "Retry" no longer appears as a source action. §0.4 keeps "Recheck all". |
| N3 (R5) | 3.1 Layout; 3.3 Label | Keep Phase 1's title-bar flex row (`.shell-topbar`: content · `.shell-spacer` · search · end zone). **Do not port** r2's mirrored `minmax(0,1fr) auto minmax(0,1fr)` grid: it caps the start zone at about 540 px at 1440 and truncates the return pill there. The search is centred only when the start zone fits. Return pill: `max-width: 288px` (was 240px), so "← Back to Wiki · Pricing a market stall" fits at 1440. The shrink order is unchanged. Acceptance: at 1440 × 900, with that pill and a three-segment crumb, nothing truncates. |
| N4 (R8) | 6 Open layout | The two-column step list uses CSS grid (`grid-template-columns: repeat(2, minmax(0, 1fr))`, row flow, DOM order), **not** CSS `columns`. Multi-column overflow adds hidden columns instead of scrolling. While the body overflows, toggle `.is-overflowing`; it adds a 16px bottom fade (`mask-image: linear-gradient(to bottom, #000 calc(100% - 16px), transparent)`). The header count stays "N of 5". In forced colours, drop the mask and draw `border-bottom: 1px solid CanvasText` on the body. Acceptance: in `gs-progress` at 1440 and in the open row at 760, a sighted user can tell more steps are below. |
| N5 (R10) | 12 Forced colours, palette active row | The active row's icon tile gets `background: transparent; border: 1px solid HighlightText; color: HighlightText`. Without that, `forced-color-adjust: none` on the row keeps the tile's light author fill under a white icon. |
| N6 (R9) | 2.3 Drawing | Keep the spec's **2px `--hq-canvas` ring on the selected item too**. r2's pill-coloured ring on the selected item is not adopted. §13 contrast test: add each pip tone on `--hq-surface-selected` and on `--hq-canvas`, ≥ 3:1, in light and all four palettes, and the focus ring against both. |
| N7 (R13) | 5 One recovery message | The toast is "Work is reachable again · checked 10:51", with at most one second line: "Edits are back on." Never mention queueing in either direction ("Nothing was queued" is not used). |
| N8 (R14) | 7.1 Category list | Updates carries **no** trailing mark while updates are unavailable. The page's category notice says it once. A dot appears only when an update is actually available. |
| N9 (R11) | 7.3, 7.5 | Product copy carries no design notes. Do not port r2's Updates footnote ("Today this page draws… baseline 107"). Do not build the locked-on example "Keep the last loaded copy · On · set by this build" unless a real locked-on setting exists; otherwise draw the locked-on pattern on a real row or omit it. |
| N10 (R12) | 11 Palette footer | Below 760px, the footer keeps the words Move, Open and Close next to their keys. It drops only "Scope" and "Shortcuts" (keys kept). |
| N11 (R1, fresh states only) | 15 Tests | The one-wording test covers **six** surfaces: rail pip description, chip, popover, status line, Settings Overview **and Getting started**. It covers PR #263's levels `limited` and the Refused wording at level `unreachable`, both fresh. The aged and doubted cases are added with OWNER-1. Record in `docs/ui-map/surfaces-shell.md` that Getting started reads the same words. |

## LATER

| # | Spec section | Change |
| --- | --- | --- |
| L1 (R7) | 9 Domain switch, In | Sequence the swap so the two pages never double-expose. Today the old page fades over 90 ms while the new one rises over 240 ms, so at 45 ms both are about 70 % visible. Change In to: opacity + translateY(`--hq-motion-distance-md` → 0) · `--hq-duration-slow` · `--hq-ease-enter`, **delayed by `--hq-duration-fast`** (`::view-transition-new(workspace) { animation-delay: var(--hq-duration-fast) }`). Verify on screen before shipping; the PR review could not see transitions run. Reduced motion is unchanged (instant). |
| L2 (R6, R7) | 14 Excluded, D1 and D2 | Before the owner rules on D1 and D2, round 3 redraws the desk at Meridian's measured cost (24–32 px), with the companion sheet, at 1:1. It also redraws the D2 storyboard on the Design board, with captures in frame. |

## OWNER

### OWNER-1 (PR #263 P2-1): age never softens a bad status

**Spec section.** 3.6 Copy rule, and 5 One wording. The code is `describe()` in `services/observed-status.ts`.

**Rule.** Aging (`OBSERVATION_STALE_MS`) and doubt (`doubtAt`) apply only to a good answer, meaning no status or a
status at level `ready`.

- For a status at any other level (`failed`; `unreachable`, which includes Refused and Address rejected; or
  `limited`):
  - The level, shape and fix hint never change.
  - Only the time phrase changes. "observed HH:MM" becomes "HH:MM · not rechecked since" once the answer has aged,
    or "HH:MM · a later request got no clear answer" once it is doubted.
  - Set `stale: true`, so Check is offered.
- A level never improves through time alone.
- Settings rows, the popover, the chip, the rail and Getting started all read this one result. No surface prints
  its own "Last reachable" next to a bad level. r2's `settings-locked` screen does exactly that.

**Exact wording (Work, Planner refused, last answer at 10:42):**

| Surface | Fresh | Aged (≥ 5 min) | Doubted |
| --- | --- | --- | --- |
| Status line | ▲ Refused · start the Planner with --allowed-host for this address · observed 10:42 · Check | ▲ Refused · start the Planner with --allowed-host for this address · 10:42 · not rechecked since · Check | ▲ Refused · start the Planner with --allowed-host for this address · 10:42 · a later request got no clear answer · Check |
| Sources chip | ▲ Work refused | ▲ Work refused | ▲ Work refused |
| Chip `aria-label` | Data sources: Work refused at 10:42 | Data sources: Work refused at 10:42, not rechecked since | Data sources: Work refused at 10:42, a later request got no clear answer |
| Popover and Settings row | Work · ▲ Refused · start the Planner with --allowed-host for this address · observed 10:42 · Check | … · 10:42 · not rechecked since · Check | … · 10:42 · a later request got no clear answer · Check |
| Rail pip | ▲, described "Work: Refused" | same | same |
| Getting started, Connect Work | Set up · refused · start the Planner with --allowed-host for this address | same, plus "· 10:42 · not rechecked since" | same, plus "· 10:42 · a later request got no clear answer" |

**Limited** (fresh: "Reachable · limited (…) · observed 10:42"). Once aged it reads "▲ Last reachable · limited (…)
· 10:42 · not rechecked since · Check". The level stays `limited` with the ▲ warning shape, never `stale` ◐.

**A good answer** keeps today's rule: "◐ Last reachable · 10:42 · not rechecked since · Check".

**Tests** (in `observed-status.test.ts`):

- refused-then-aged;
- refused-then-doubted;
- limited-then-aged;
- ready-then-aged (unchanged);
- the six-surface one-wording test (N11) extended with these four states.

This also resolves P3-2: Getting started no longer says "not checked yet" for an aged answer.

### OWNER-2 (PR #263 P2-2): no view transition over preserved content

**Spec sections.** 0.3, and 9 (the Skip rule and the Section switch row).

- **Skip rule** (replaces "when the outgoing or incoming page contains a live preview frame"): "Skip and apply
  instantly when the outgoing or incoming `main` contains `[data-hq-content]` or a live preview frame, or when a
  drag is in progress. A view-transition snapshot of a wrapper counts as moving everything inside it."
- **Section switch row:** "Section switch on a page with `[data-hq-content]`: instant swap; only the crumb segments
  whose text changed roll in (§3.2). Elsewhere: as domain switch."
- **0.3, add:** "A wrapper may fade or move during a page transition only when it contains no `[data-hq-content]`."

**Recommended scope.** All page transitions, not section switches alone. Entering Design, or leaving it for Settings,
then swaps instantly. The rail pill and crumbs still carry the motion.

**Test.** Extend `App.section-transition.test.tsx`: no `startViewTransition` call when the current or next page
contains `[data-hq-content]`.
