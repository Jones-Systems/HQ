# HQ design overhaul — handoff at PAUSE (2026-12-01)

Artifact Type: work-note
Artifact ID: note.hq-design-overhaul-20261201-handoff
Purpose: Checkpoint at the owner's PAUSE, so the overhaul can resume without this thread.
Governing artifact: note.hq-design-overhaul-20261201 (the review index, [README.md](README.md))
Owner: HQ design overhaul coordinator (Jones Code, VPS)
Authority effect: none

Paused at about 16:30 UTC after the owner's stop watcher fired. Nothing is merged. Every child is stopped: all delegated tasks are completed, failed or cancelled, none is running, and no new work was started.

## What stopped the day early

- Fable 5.2 reached its usage limit at about 11:20 UTC. After round 1, every design round ran with one producer (Opus 5.5 xhigh). The question of whether Opus may stand in for the Fable slots was put to the owner and is unanswered.
- An account-wide Claude usage limit stopped every running child at about 12:25 UTC. It reset at 14:00 UTC, which was the stop time. Builders, reviews and round 3 producers that were mid-run did not finish.

## Done

- **UI map:** 135 surfaces, `docs/ui-map/registry.json` and a drift check in root Vitest (PR #260).
- **Round 1:** all four areas, Opus and Fable each, were produced, published and critiqued. Every critique recommended the Opus base with named Fable ideas merged: D1 Tempered plus 3 Strata rules, D2 Quiet Frame plus Meridian ideas, D3 Drafting Table plus 11 Threadline ideas, D4 Fine Grain plus 9 Daybook ideas. Build specs are in `critique/r1-*-build-spec.md`.
- **Round 2:** all four areas, Opus only, were produced, published and critiqued. Each verdict is "ready for build with a delta". The deltas are in `critique/r2-*-build-delta.md`.
- **Round 3:** D1 only, which finished late and has no critique.
- **Kit layer B1:** Phase 1 and Phase 2 are built. Phase 1 has an Opus review.
- **Shell layer B2:** Phase 1 has an Opus review, and part of Phase 2 is pushed.
- **Before screenshots:** baseline captures of the real app, from Linux under Xvfb and native macOS.
- **After screenshots:** a partial set for the kit layer only, 20 shots at `de1b93b`, published as `hq/r10-after-b1`.

## In progress when stopped

| Item | State | Where |
| --- | --- | --- |
| B1 kit, round 2 delta N1–N8 | Not started | `critique/r2-d1-build-delta.md` |
| B1 Phase 2 delta review (`74f700d...de1b93b`) | Stopped unfinished | — |
| B2 shell, remaining Phase 2 items and the r2 NOW delta | Stopped mid-item (N1 palette copy tests) | Mini worktree; uncommitted edits there are unverified |
| C Design, the r1 build spec NOW items | Stopped mid-item (broken-link pill tests) | Mini worktree; uncommitted edits there are unverified |
| D scheduling, the r1 build spec and r2 delta | Not applied: both messages reached the builder after its 13:30 cutoff | `critique/r1-d4-build-spec.md`, `critique/r2-d4-build-delta.md` |
| Round 3 for D2 and D4 | Stopped part-way; unfinished sources committed as work in progress (no renders, not reviewed) | `variations/d2-shell/opus-r3/`, `variations/d4-scheduling/opus-r3/`; briefs in `critique/r2-d2-round3-brief.md` and `critique/r2-d4-round3-brief.md` |
| After screenshots for B2, C and D | Not taken | — |

The two VPS builder worktrees (B1, D) are clean, and their branches match their PR heads. The two Mac mini builder worktrees (B2, C) could not be inspected from here, so any uncommitted edits in them remain local to the Mini and are not on GitHub.

## PRs (stack A → B1 → B2 → C, and B1 → D)

| PR | Layer | Head | Required checks | Code review |
| --- | --- | --- | --- | --- |
| [#260](https://github.com/Jones-Systems/HQ/pull/260) | A, UI map | `dfcf194338196dd91800ee7f5fb089154d11c495` | 7/7 green | Opus: changes requested; truth repairs done; P3/P4 recorded ([record](critique/review-pr-260.md)) |
| [#262](https://github.com/Jones-Systems/HQ/pull/262) | B1, kit | `de1b93b0af0b2d9f83bc50637f6e7c9ebc01cdd4` | 7/7 green | Opus on Phase 1 `74f700d`: changes requested, 3 P2 recorded ([record](critique/review-pr-262.md)); Phase 2 unreviewed |
| [#263](https://github.com/Jones-Systems/HQ/pull/263) | B2, shell | `3e21e7bb9c6021884073c3ab4c7e38e74af7ffc5` | 7/7 green | Opus on Phase 1 `30c903e`: changes requested, 2 P2 recorded ([record](critique/review-pr-263.md)); later commits unreviewed |
| [#264](https://github.com/Jones-Systems/HQ/pull/264) | C, Design | `706702794142174f6c1df2b5c73ac27f99b143c6` | 5/7: Design batch (1) and Design sections fail with TS2550 `isWellFormed` in files this PR does not change (cause not diagnosed) | none |
| [#261](https://github.com/Jones-Systems/HQ/pull/261) | D, scheduling | `ea0683b2935d5f4b025f93355b2de1ffc2ea2072` | 7/7 green | none |

The docs branch `design/hq-ui-overhaul-coord-20261201` has no PR.

## Gallery

Rounds are on the owner's private design review hub, project `hq`. Its address is private and deliberately not recorded in this public repository. Bundles are built outside the repository with `build_round.py` and `build_baseline.py` in the coordinator's private bundle folder.

| Round | Contents |
| --- | --- |
| `hq/r00-baseline` | Before: the real app on Linux and macOS (reference) |
| `hq/r01-d1-foundation`, `hq/r01-d2-shell`, `hq/r01-d3-board-flows`, `hq/r01-d4-scheduling` | Round 1, Opus and Fable, with critique and recommendation |
| `hq/r02-d1-foundation`, `hq/r02-d2-shell`, `hq/r02-d3-board-flows`, `hq/r02-d4-scheduling` | Round 2, Opus, with critique |
| `hq/r03-d1-foundation` | Round 3, D1, not critiqued |
| `hq/r10-after-b1` | Before and after for the kit layer, landings only (reference) |

No owner picks or decisions were recorded on the hub at the time of the pause.

## Open owner decisions

Each critique gives a recommended default:
- **Process**
  - Opus stand-in for Fable slots.
  - P2–P4 findings are held for the owner under the shared disposition rule.
- **Recorded P2 findings**
  - #262: the kit Dialog presence selector overrides consumer entrances, so Design's ReferenceLightbox fades captured preserved content and Work's DetailSheet scales.
  - #262: a Popover inside a Dialog draws under the scrim outside the shell.
  - #262: the command registry is keyed by scope only.
  - #263: an aged or doubted Planner failure softens to "Last reachable".
  - #263: section transitions move captured preserved content.
  - The proposed owner rules for #263 are "aging never softens a bad status" and "no view transition over preserved content".
- **#260**
  - P3-5: registry lane ownership.
- **D1 tokens and components**
  - D1: key secondary edge, exempt in light only.
  - D2: reduced motion at 0 ms vs a 90 ms fade floor.
  - D3: title 20/28.
  - D4: light canvas `#ECEFF4`.
  - D5: segmented thumb.
  - D6: category hue on a dot.
  - D7: dark floats keep the card fill, with ring plus keyline.
  - D8: font. IBM Plex is not bundled.
  - Deviations DEV-1 to DEV-4.
- **D2 shell**
  - Flat frame.
  - Existing page transition.
  - Crumbs plus search.
  - Getting started as a workspace row.
  - Check as the one verb.
  - A stored motion preference key.
  - Day Desk needs a shell-level reader.
- **D3 Design**
  - Onion skin as a fenced derived view, or not at all.
  - Does dragging edit the flow.
  - Re-pin cost.
  - Full-bleed board needs shell support.
  - Per-flow colours.
  - Play camera motion.
- **D4 scheduling**
  - Social's four-way view control. This reverses a line in `hq-ui-modernization.md`.
  - Ctrl/⌘+Z in Social.
  - Drop settle 240 ms.
  - Board columns 244 px.
  - `M` key.
  - Recurrence capability names (`hq-editorial-recurrence-v1`, `hq-planning-recurrence-v1`), which need service work.
  - Plan · Day for Work only.
- **Tests**
  - `work-live.integration` cleanup flake: retries on `rm` in the test's `afterEach`. This is outside these PRs.

## Coordination with other HQ owners

- Write cones were declared on [HQ #50](https://github.com/Jones-Systems/HQ/issues/50#issuecomment-7307066212).
- **Integration owner (VPS).** They own #220, #229 and #251 into `work/hq-foundation`. Layer C stayed out of `modules/design/app/compose/bridged-*.ts` and `modules/design/app/storage/**`.
- **Test-suite coordinator (laptop).** They own #256 test files. Overhaul layers did not edit them.
- **Design galleries coordinator.** The publishing contract is followed: private bundles, no third-party screenshots, short variant titles, reference rounds marked `kind: reference`.

## Resume steps

1. Read [README.md](README.md) (the review index) and this note. Check the hub for owner picks with `design-review decisions --project hq --json`.
2. Get the owner's rulings on the P2 findings and the decision list. Implement only what the owner selects.
3. Run Opus code review for #264, #261 and the unreviewed tails of #262 (`74f700d...de1b93b`) and #263 (`30c903e...3e21e7b`).
4. Diagnose the #264 Design typecheck failure (TS2550 `isWellFormed`, lib setting) before more Design work.
5. Resume builders in their existing worktrees, one commit per item, no rebase or force-push:
   - B1: `r2-d1-build-delta.md` N1–N8.
   - B2: `r2-d2-build-delta.md` NOW items. First recover any uncommitted Mini edits.
   - C: `r1-d3-build-spec.md` NOW items plus `r2-d3-build-delta.md`. First recover any uncommitted Mini edits.
   - D: `r1-d4-build-spec.md`, then `r2-d4-build-delta.md`.
6. Take after-screenshots of each layer head with `tools/dev-preview/capture.mjs --sizes 1440x900,760x560 --reduced-motion`, outside the repo, and publish them as reference rounds.
7. Continue design rounds from `critique/r2-*-round3-brief.md` (D2, D4), and critique `variations/d1-foundation/opus-r3/`.
8. Do not merge; the owner reviews first.
