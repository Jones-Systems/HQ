# Work › Planner settings — four layout options

Artifact Type: design-exploration
Artifact ID: design.hq-work-settings-layouts
Purpose: Give M Jones four distinct, comparable layouts for Work › Planner settings before any production change.
Decision owner: M Jones
Consumers: Work presentation owner, HQ design-system coordinator
Authority effect: none

**Status:** browser design mock, source only. Nothing here is production code, and none of it has been rendered or
checked yet (see [Work Note](work-note.md)). Synthetic data. No Planner is read or written, nothing is captured, and
nothing starts. The owner chooses; no option is selected or shipped.

## Open it

`src/prototype.html` is the source. `build.py` inlines the current `@hq/ui` tokens
(`packages/hq-ui/src/tokens/hq-tokens.css`), the shared kit (`packages/hq-ui/src/components/hq-ui.css`) and the
Warm Graphite palette (`packages/hq-ui/src/palettes.ts`, using the same role mapping as `paletteTokens`) into one
self-contained `work-settings-options.html`. Running the build is owner-deferred, so that output does not exist yet.
Once generated, the page has controls for option (A–D or all four), window width (1440 / 1024 / 760), state,
export outcome, read-only or editable preferences, Light or Warm Graphite, 100% or 200% text, Work navigation
open or closed, rail labels or icons, and what sits behind option D. A URL hash such as
`#variant=all&width=narrow&state=long` opens a given setup.

The skin stays the same in every option: the same tokens, buttons, status chips, fields, headings and the Work
content gutter, which is medium (12px) on all four edges. One layer, `.page`, owns that gutter, as the accepted
insets correction requires. The options differ only in information architecture, hierarchy, grouping, placement
and progressive disclosure.

## What the page has to do (current behavior, kept)

| Content | Source | Kept as |
| --- | --- | --- |
| Week starts on, Display time zone, Quiet after | `SettingsPage`, `Settings` (`week_start`, `default_tz`, `stale_days` 1–365) | Read-only by default; editing is a labelled proposal |
| "Planner items aren't project-scoped" | `PROJECT_NOTE` | Folded into the page description once |
| Export JSON / Markdown with all seven outcomes | `WorkExport` | Same buttons and status copy |
| Import and restore stay in the Planner | `WorkExport` hint | One meta line |
| HQ drafts awaiting Send drafts | `DraftsPanel` | Same count, scope note, Send and Discard |
| Example-data truth | `EXAMPLE_NOTE` | An "Example data" tag beside the title (full text as its tooltip), plus the source status |
| Quick capture (title into Inbox; a planning record only, never starts work) | `ToolbarCapture`, `QuickCapture`, N shortcut | Always reachable and placed after the title, never above it; placement differs per option |

## The four options

| | A · Settings sheet | B · Effect preview | C · Overview tiles | D · Inspector over the view |
| --- | --- | --- | --- | --- |
| Structure | One column (max 760px) of grouped label/help → value rows: Planning, Export, Source. Same row idiom as HQ Settings › Data sources. | Each preference beside a read-only preview of its effect: this week's days, "today" in the zone, the items quiet right now, what an export contains. | Equal flat tiles, status first: HQ drafts (only when waiting), Planner, Week and time, Review, Export. | Settings open as a closable right panel over the last Calendar or Status board, the same way card detail opens over the last page. |
| Best for | Occasional check or change; fastest scan; least new UI. | Understanding *why* weeks, today or Review look the way they do. | Health at a glance: connected, drafts waiting, export result. | Changing week start or zone while seeing the Calendar respond. |
| Cost | Empty space right of the column on wide windows; effects explained only in words. | Taller page; previews are extra computed views that must stay truthful and read-only. | Preferences split across tiles; strict anatomy needed to avoid dashboard clutter. | Changes what the `settings` destination shows; narrower panel; interplay with card detail is an open question. |
| Capture | Header action after the title (Capture + N) opens the existing dialog. | Pinned once in the Work navigation footer for all Work pages; header button when navigation is closed. | Inline field right of the title (closest to today's always-visible field), wraps under the title on narrow windows. | Stays in the underlying view's header; the panel has none. |
| Reflow | Below 560px of content, the value moves under its label and every edge aligns left. | Below 720px, each preview stacks under its setting. | auto-fill tiles (minimum 260px): 3 → 2 → 1 columns; the key/value list stacks below 600px. | From 700px of content up, a side panel (340px) behind a splitter; below that, a full-width sheet with "‹ Calendar" back. |

Alignment rule held in every option: the title, description, banners, section headings and group edges share the
page's left content edge. No element is centred against a different box. Values in A anchor to the group's right
inner edge, which is a single, consistent anchor.

Option D's background respects the other Work contracts. The Status board surface itself is the horizontal
scroller and fills the remaining height, so the blank space under short lanes still scrolls sideways; lanes keep
their natural height. The Calendar keeps a separate **Agenda** button and one **Month → Week → Day** cycle
button. Going from Agenda back to the cycle returns to the last grid without advancing. Month rows follow the
chosen week start.

## States in the mock

Connected; Example data (no Planner); Loading (skeleton values); Planner unreachable with nothing loaded (values
say "Unknown"; the views' fallback is stated); Planner unreachable with values last read (read-only, timestamp);
HQ drafts waiting; empty Planner (no items, no quiet items); long content (a long zone ID, 365 days, long draft
and item titles). Export: ready, in progress, saved, cancelled, failed (500), unknown, no connection. Also:
editable proposal with a per-row Saved receipt; 200% text through doubled type tokens; Light and Warm Graphite;
capture dialog and toasts; Work navigation closed with its restore grip; rail reduced to icons.

## Entry points (source discovery, all unverified)

| Entry | Source | In the options |
| --- | --- | --- |
| Work nav › Planner › Planner settings (destination `settings`) | `modules/work/nav/routes.ts` `NAV_ITEMS` | A–C: page. D: opens the panel over the last page |
| Restored last Work page after a domain switch | `WorkDomain` session `lastPage` | D: the panel reopens over the remembered page |
| `item/<id>` card detail over the last page | `WorkDomain` | A–C unchanged. D: open question (detail beside panel, or replacing it) |
| Review › Active but quiet › Quiet after (writes `stale_days`) | `views/Review.tsx` `QuietAfter` | Read-only mode links "Change in Review" |
| Settings › Data sources › Work (connection check) | `apps/desktop/src/ServiceSettings.tsx`, `hq-open-settings` target `work` | "Data sources…" link (navigation only) |
| N shortcut while focus is in Work | `useCaptureShortcut` | Opens the capture dialog in every option |

## Source findings that shaped the options

1. **Contradictory editing copy.** The page says "HQ does not change these settings yet". Review already changes
   Quiet after through the store's `updateSettings`. The options keep read-only as current and show editing as a
   labelled proposal.
2. **The unreachable state looks like loading.** `SettingsPage` treats `confirmed === null` as loading, so a Planner
   that never answers shows "Loading the Planner…" indefinitely (inferred from source; not reproduced). Every option
   shows an explicit unreachable state and names the views' fallback (`DEFAULT_SETTINGS`).
3. **Mixed insets.** `WorkExport` hard-codes a 20px margin, 20px padding and an 18px heading, apart from the Work gutter
   and tokens. That gives the second left edge seen in the owner's screenshot.
4. **Capture above the title.** The Work toolbar renders before the page heading (the `h1` is screen-reader-only), so
   Capture reads first. Every option puts the title first.
5. **Repeated capability text.** The project note, "Read from…", the capture note and the export hint add up to four
   explanatory lines. Each option keeps one footnote and moves the rest into labels, tooltips or the dialog.

## Owner decisions pending

1. Choose an option, or combine parts (for example A's rows with B's previews on demand). The mock recommends nothing.
2. Should HQ edit week start and time zone here through the existing Planner settings write, or stay read-only as now?
3. Capture placement for the whole Work domain is a shared-chrome decision. The structural-chrome lane owns it,
   and this lane only recommends.
4. If you pick D: does `settings` become a panel route, and how does it coexist with card detail?
