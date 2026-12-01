# Work Note — Work › Planner settings layout exploration

Artifact Type: work-note
Artifact ID: note.hq-work-settings-layouts
Purpose: Continuity for the work-settings design lane.
Decision owner: M Jones
Consumers: this lane's thread; HQ design coordinator
Authority effect: none

## Intent

Four purposeful, comparable layouts for Work › Planner settings that keep current planning behavior. Every option
puts the title before Capture and uses one left content edge. All four edges get a consistent inset, and a capture
creates a planning record without starting work. The skin is the current shared tokens and kit, held constant, so
the owner compares layout rather than styling. The owner chooses; no production implementation.

## Baseline

- HQ `work/hq-foundation` at `3b5b636a672627f103334b2b7a0ea588e4bbf384`; branch `design/hq-work-settings-20261021`.
- Read: HQ `AGENTS.md`, `hq-bootstrap`, `hq-ui-modernization`, UI map index and `work.md`, Work design and Planner
  inventory, `modules/work/nav/{routes.ts,WorkDomain.tsx,ToolbarCapture.tsx,nav.css}`, `export/WorkExport.tsx`,
  `capture/DraftsPanel.tsx`, `views/Review.tsx` (`QuietAfter`), `@hq/ui` tokens, kit CSS and palettes, desktop
  `ServiceSettings.tsx`.
- `.agents/shared-guidance.md` is absent in this checkout. Shared enrollment was unavailable; the Codex V3 snapshot
  constitution was loaded through host startup rules instead.
- Frontend-Development `main` resolved to `9a01d7131a057aee382c78485a2610eeba689b54`. Read `AGENTS.md`, `README.md`,
  `CUSTODY.md`, website layout guide, UI view maps, design language, website/iOS comparison and gallery completion.
- Owner screenshots viewed (not stored here): the Planner settings screen with Capture above the title and mixed
  edges; nested Coming up / Recent research cards; a tile that repeats its capability text.

## Acceptance (design)

Four genuinely different structures. Title-first capture in each. One owning gutter layer. Explicit loading, unreachable,
stale, empty, long-content, drafts, example and all export outcomes. Desktop 1440 / 1024 / 760 reflow is
declared per option. D's background keeps horizontal board-surface scrolling, plus Agenda as a separate control
beside the Month → Week → Day cycle. Honest mock labelling. Public-safe content only.

## Checks

| Check | Result |
| --- | --- |
| Fresh macOS admission | `codex-v3-work-capacity` not installed and no verified source checkout: qualified admission **unavailable**. A diagnostic raw sample only (12 cores, ~45% CPU, pressure level 2 = warning) authorized nothing. |
| `build.py` generation of the self-contained HTML | **Not run. Owner-deferred** (M Jones stopped executable tasks on 2026-10-21). |
| Render, html_preview / html_render, screenshots, geometry at 760/1024/1440, 200% text, text-spacing, keyboard | **Not run. Owner-deferred.** No visual or geometric claim is made. |
| Source desk review | Done by reading: fixed duplicate class attributes on D's panel buttons and a stray `aria-describedby`. |
| Gallery completion (producer route) | **Pending publication.** No task-owned Frontend-Development checkout or shared gallery state, and execution is deferred. No shared gallery service was touched. |

Parent UI thread and the optional source export: the dispatch summarized the owner's preferences, and a bounded
parse of the export confirmed only the current settings copy. The parent thread was not read directly.

## Pending owner decisions

See [README](README.md#owner-decisions-pending): which option to pick, editable versus read-only preferences, Work-wide
capture placement (structural-chrome lane), and D's routing and card-detail interplay. Authorization to run
generation and rendering checks is also pending.

## Next

When execution is authorized: take fresh admission, run `python3 build.py`, and inspect each option at
760/1024/1440 in Light and Warm Graphite, at 100% and 200% text. Measure the four content insets, the title/capture
order and the right-edge anchors, then record results here with the candidate commit. Keep evidence in private
task-owned storage.
