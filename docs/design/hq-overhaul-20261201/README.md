# HQ design overhaul — review index (2026-12-01)

Artifact Type: work-note
Artifact ID: note.hq-design-overhaul-20261201
Purpose: Review index and continuity for the HQ design overhaul: UI surface map, upgraded components and styling, and flow-by-flow UX upgrades with animation.
Governing artifact: spec.hq-ui-modernization
Owner: HQ design overhaul coordinator (Jones Code, VPS)
Authority effect: none

Status: paused at the owner's PAUSE (2026-12-01, about 16:30 UTC). Nothing here is merged; M Jones reviews before any merge. Handoff and resume steps: [HANDOFF.md](HANDOFF.md).

## Outcome

A more fleshed-out, modern, clean HQ with consistent style, more and better
motion, and polished components, keeping HQ's identity (cool neutral surfaces,
restrained blue accent, compact sans text, filled selection, 8px control radius,
four dark palettes) unless evidence shows it should evolve.

## Base and stack

Stack shape: A → B1 → B2 → C, and B1 → D. Builders start in parallel from A and merge their parent branch as it lands (ordinary merges, no rebase). All implementation is based on `work/hq-foundation` (the desktop app lives
there, not on `main`). Starting tip: `87acfb0`.

| Layer | Scope | Branch | PR |
| --- | --- | --- | --- |
| A | UI surface map complete (135 surfaces, `registry.json`) + drift check in root Vitest | `design/hq-overhaul-a-ui-map-20261201` | [#260](https://github.com/Jones-Systems/HQ/pull/260) |
| B1 | Kit: component coverage, motion, command registry port (`packages/hq-ui`, not `calendar/`) | `design/hq-overhaul-b1-kit-20261201` (VPS builder OV-K1) | [#262](https://github.com/Jones-Systems/HQ/pull/262) |
| B2 | Shell: one palette, truthful status, docked getting started, Settings, rail (`apps/desktop/src`) | `design/hq-overhaul-b2-shell-20261201` (Mini builder OV-K2) | [#263](https://github.com/Jones-Systems/HQ/pull/263) |
| C | Design: sample workspace, board, flows, compare/components sub-views, review loop (`modules/design`) | `design/hq-overhaul-c-design-20261201` (Mini builder OV-K3) | [#264](https://github.com/Jones-Systems/HQ/pull/264) |
| D | Social + Work scheduling, conflicts, readability, stability (`modules/social`, `modules/work`, `packages/hq-ui/src/calendar`) | `design/hq-overhaul-d-schedule-20261201` (VPS builder OV-K4) | [#261](https://github.com/Jones-Systems/HQ/pull/261) |
| Docs | This index, synthesis, research, baseline, variations, critiques, decisions | `design/hq-ui-overhaul-coord-20261201` | pending |

## Lanes

| ID | Lane | Model | Output |
| --- | --- | --- | --- |
| OV-S1 | Initial design synthesis | Fable 5.2 high | `synthesis/` |
| OV-R1 | Best-in-class reference patterns | Sonnet 5.5 xhigh | `research/` |
| OV-B0 | Run HQ, capture before screenshots, flow walk | Sonnet 5.5 xhigh | `baseline/` |
| OV-M1 | UI map + drift check (layer A) | Sonnet 5.5 xhigh | PR A |
| OV-D* | Variation producers by area (pairs, iterated in rounds until 14:00 UTC) | Opus 5.5 xhigh (refined) + Fable 5.2 xhigh (bolder) | `variations/<area>/<producer>-r<round>/` |
| OV-F* | Flow review / critique of each round | Opus 5.5 xhigh or Fable 5.2 xhigh | `critique/` |
| OV-K* | Builders (layers B–D) | Sonnet 5.5 xhigh | PRs B–D |
| OV-V* | Code review | Opus 5.5 xhigh | PR review notes |

## Gallery

Every round is published to the owner's private design review hub (project `hq`; its address is private and deliberately not recorded in this public repository). Bundles are built outside this repository from the files here.

| Round | Hub link | Contents |
| --- | --- | --- |
| r00-baseline | `hq/r00-baseline` | Real app today: Linux Electron under Xvfb (foundation `495adfb`) and native macOS (`9a317d3`) |
| r01-d1-foundation | `hq/r01-d1-foundation` | Tokens and core components: Opus "Tempered" vs Fable "Strata" |
| r01-d4-scheduling | `hq/r01-d4-scheduling` | Social calendar, Planner, Work: Opus "Fine Grain" vs Fable "Daybook" |
| r01-d2-shell | `hq/r01-d2-shell` | Shell, rail, palette, Settings: Opus "Quiet Frame" vs Fable "Meridian" (Fable incomplete: renders and gallery, no rationale) |
| r02-* (four areas), r03-d1-foundation | `hq/r02-d1-foundation` … `hq/r03-d1-foundation` | Rounds 2 and 3, Opus, with critiques (round 3 not critiqued) |
| r10-after-b1 | `hq/r10-after-b1` | Before and after for the kit layer (landings, reference) |
| r01-d3-board-flows | `hq/r01-d3-board-flows` | Design board, flows, compare, components, references: Opus "Drafting Table" vs Fable "Threadline" |

## Directory map

- `baseline/` — before screenshots of the real built app (synthetic example data) and the flow walk log.
- `research/` — written pattern notes from best-in-class products. No third-party screenshots are stored in this repository.
- `synthesis/` — the initial design synthesis and lane plan.
- `variations/` — competing rendered variations (HTML mockups + PNG renders) per area and producer.
- `critique/` — flow-by-flow UX critique and missing-behaviour inventory.
- `decisions.md` — recommended picks and rationale (added after review).

## Coordination

- Write cones declared on [HQ #50](https://github.com/Jones-Systems/HQ/issues/50#issuecomment-7307066212) and to the VPS HQ integration owner.
- The integration owner is landing #220 (`modules/design/app/compose/bridged-*.ts`), #229 (Design storage test) and Electron-only PRs into foundation, then #251 last. Layer C must not edit `modules/design/app/compose/bridged-*.ts` or `modules/design/app/storage/**`.
- The test-suite optimization coordinator (laptop) edits tests on `main` (#256: `modules/design/flows/test/model.test.ts`, `modules/wiki/contract/test/destination.test.ts`). Overhaul layers add tests and do not edit those files.
- The laptop and Mini links from this VPS have expired, so those threads could not be messaged directly. #50 is the shared channel.

## Rounds

Owner scope update (09:46 UTC): iterate continuously (variations → critique → improved round) until the stop watcher at about 14:00 UTC or a PAUSE, publishing every round to the private `hq-design-review` gallery site. Design/critique models upgraded to Fable 5.2 xhigh and Opus 5.5 xhigh; OV-S1 started before the upgrade at Fable 5.2 high and was left running.

| Round | Areas | Started | Status |
| --- | --- | --- | --- |
| R1 | D1 foundation, D2 shell, D3 board & flows, D4 scheduling (Opus + Fable each) | 09:50 UTC | Done. All four published with critiques; each recommends the Opus direction as base with named Fable ideas merged (D1 Tempered + 3 Strata rules; D2 Quiet Frame + Meridian ideas; D3 Drafting Table + 11 Threadline ideas; D4 Fine Grain + 9 Daybook ideas). Build specs sent to builders |
| R2 | D1, D2, D3, D4: converge on the merged direction; both answers to open decisions side by side; 760×560; forced colours | 11:20–11:45 UTC | Done (Opus only; bolder slots empty). All four published and critiqued: each ready for build with a small delta |
| R3 | D1, D2, D4 (Opus) | 12:00–12:20 UTC | D1 finished after 14:00 (published); D2 and D4 stopped by the account usage limit at about 12:25 UTC |

## Assumptions

- Fable 5.2 reached its usage limit at about 11:20 UTC, resetting at 14:00 UTC (the stop time). The D2 Fable producer stopped after rendering and before writing its rationale; the D4 Fable round 2 producer failed at start. Substituting Opus for the Fable slots was put to the owner; until answered, rounds continue with Opus producers and Opus critics only.

- Running and screenshots use the real Electron app on the VPS under Xvfb via `tools/dev-preview` (synthetic example data). The VPS↔Mini link was restored at 09:44 UTC (valid to 2026-12-31), so native macOS captures and builders can also run on the Mini.
- `CUSTODY.md`, `VERIFICATION.md` and `.agents/shared-guidance.md` are absent in HQ; required checks come from `AGENTS.md` "Required checks and test placement".
- The local reference library on the VPS holds health/fitness iOS apps only; desktop productivity patterns come from public product knowledge and read-only Mobbin search.

## Status at stop (14:15 UTC)

An account-wide Claude usage limit stopped every running child at about 12:25 UTC (reset 14:00 UTC, the stop time). Work in flight at that moment did not finish:

- Builders: the shell (B2) and Design (C) builders stopped mid-Phase 2; the scheduling builder (D) never received its build spec in time and applied none of it; the kit builder (B1) finished Phase 2 but not the after-screenshots or the round 2 delta.
- Reviews: Phase 1 of B1 (#262 at `74f700d`) and B2 (#263 at `30c903e`) were reviewed by Opus (records in `critique/review-pr-262.md`, `critique/review-pr-263.md`). The delta review of B1 Phase 2 (`74f700d...de1b93b`) stopped unfinished. A (#260) was reviewed earlier. C (#264) and D (#261) have no code review.
- Design rounds: round 3 for D2 and D4 stopped; D1 round 3 finished late.
- Fable 5.2 reached its own usage limit at about 11:20 UTC, so every round after the first had one producer (Opus).

| PR | Layer | Head | Required checks | Review |
| --- | --- | --- | --- | --- |
| [#260](https://github.com/Jones-Systems/HQ/pull/260) | A UI map | `dfcf194` | 7/7 green | Opus: changes requested; truth repairs done, P3/P4 recorded |
| [#262](https://github.com/Jones-Systems/HQ/pull/262) | B1 kit | `de1b93b` | 7/7 green | Opus on Phase 1: changes requested (3 P2 recorded); Phase 2 unreviewed |
| [#263](https://github.com/Jones-Systems/HQ/pull/263) | B2 shell | `3e21e7b` | 7/7 green | Opus on Phase 1: changes requested (2 P2 recorded); later commits unreviewed |
| [#264](https://github.com/Jones-Systems/HQ/pull/264) | C Design | `7067027` | 5/7: Design batch (1) and Design sections fail (TS2550 `isWellFormed` in files the PR does not change) | none |
| [#261](https://github.com/Jones-Systems/HQ/pull/261) | D scheduling | `ea0683b` | 7/7 green | none |

Next owner steps: decide the open decisions below and the recorded P2 findings; run code review for #264, #261 and the unreviewed tails of #262/#263; diagnose the #264 typecheck failure; resume the scheduling builder with the D4 spec and the shell/Design builders' remaining NOW items.

Open owner decisions (defaults recommended in the critiques): Opus stand-in for Fable slots (asked, unanswered); P3-5 registry lane ownership (#260); P2 findings on #262 (Dialog presence overrides consumer entrances so Design's lightbox fades captured content; Popover under dialog scrim; registry keyed by scope) and #263 (aged failures soften to "Last reachable"; section transitions move captured content); D1 secondary button key edge (exempt in light only); D2 reduced motion 0 ms vs 90 ms fade floor; D3 title 20/28; D4 light canvas; D5 segmented thumb; D6 category hue on a dot; D7 dark floats keep card fill plus ring and keyline; Social four-way view control (reverses a spec line); Ctrl/⌘+Z in Social; drop settle 240 ms; board columns 244 px; `M` key; recurrence capability names; Day Desk (needs a shell-level reader); Design onion skin, drag edits the flow, re-pin cost; flat frame; aging never softens a bad status; no view transition over preserved content; Check as the one verb; a persistent motion preference key; font (IBM Plex not bundled); `work-live.integration` cleanup flake fix (retries on `rm`, outside these PRs).
