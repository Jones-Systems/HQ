# Design chrome and Interactive controls

Start in desktop Design → Projects or Flows. The shell
[browser preview](../../apps/desktop/src/preview/composition.tsx) shows a
Design unavailable message. The separate Design harness uses synthetic data.
Neither proves native access, a selected source or a reachable site.

The desktop [shell](navigation.md) hosts primary navigation, the header slot
and shared palette. Design owns the workspace and optional inspector.
[InteractivePanel](../../modules/design/app/compose/views/InteractivePanel.tsx)
uses [workbench styles](../../modules/design/app/compose/views/interactive-workbench.css)
in Projects and Flows. A live session hides the mounted Projects gallery or
detail. Current desktop journeys are **unverified**.

## Live preview workbench

Before opening a session, inspect the grouped websites and web prototypes.
A selection can update project context and the bookmark. Check **Save captures
to** for an enrolled source. **Keep separate** uses the source project. To
save future captures in an existing project, choose it and use **Link project**
or **Replace link**. Use **Unlink project** to remove a pairing. Earlier
captures stay put. Escape in the picker discards a pending change.

The [pairing](surfaces-design.md#design-capture-destination) binds the host,
root and source project ids. A pending change holds other launches, including
a saved website. After saving, the panel refreshes and checks the source and
destination before selecting it again. Recheck the destination if the save
cannot be confirmed. Missing projects need a replacement or unlink.

**Open live preview**, **Resume** or an eligible project action requests a
session. Missing, offline, conflicting or unavailable sources have reasons. A saved link supplies an
address, never a hosting service. The [desktop host gate](../../apps/desktop/electron/preview/status.ts)
enables normal preview support on macOS. An actual session still needs the
desktop bridge, storage and a usable source.

| Surface | Action and expected state |
| --- | --- |
| Annotation mode | Browse uses the site. Pick and Cite require session qualification and an agent. The optional Comment for next mark accompanies live marking. A crashed session needs closing and reopening. |
| [Capture and comments](surfaces-design.md#design-live-capture-and-comments) | Capture saves the matched frame. Comment captures and opens the image editor. Mark capture uses the current image. Choose Point or Region, enter text and save. Missing, changed or read-only captures can block edits. |
| [Visual edit](surfaces-design.md#design-visual-edit) | In Review, start from a saved image with writable comments, or choose Region → Mock up area in the capture editor. Select an area, sample its style, change text and compare Original and Mockup. Save visual edit records a region comment. Edit mockup preserves its anchor and inclusion choice. The original image and website stay unchanged. |
| [Review](surfaces-design.md#design-live-capture-review) | Add screen to flow, inspect saved screens, edit or flag comments, and check Pick or Cite anchors. Filter revisits separately from inclusion in a request. Use Back to preview to return. |
| Change request | Check the source revision, capture reference and selected marks. Reconfirm text when the capture changed. Save unsent request creates a local draft. Open Requests can select its matching receipt. There is no dispatch here. |

In the visual editor, arrows move the region in document pixels. Option+arrows
resize it and Shift increases the step to 10 px. Escape cancels an unfinished
corner or drag. Closing a changed draft offers Keep editing or Discard draft.
Check missing pixels, a changed capture and an unfinished comment edit before
saving. For a saved proposal, continue to [Requests](design-core.md#review-a-request).

[Frame fitting](../../modules/design/app/compose/preview-frame.ts) caps scale
at 100% within stage width and one scrollport. Review sits in a 320 px column
from 1180 px. At narrower widths the stage must still have at least 360 px
and retain 90% of the stacked scale. Otherwise Review follows the stage.
The native surface hides for overlays, a hidden document, an off-screen frame
or image editing. Show preview returns to the active mode control. Check
bounds, focus, status messages and reactivation in an actual desktop session.

### Earlier evidence

Earlier synthetic rendered tests targeted labels, a disclosure, review
placement and route submission. Native acceptance of candidate `e9d98e6` on the
staged packaged app (Electron 44.9.0, 1x display) verified, against a real
loopback gallery website and phone prototype: native bounds equal to the DOM
frame within 1 DIP at panel widths 524, 760, 1006, 1280 and 1600 and two window
heights, with widget surfaces exactly the bounds (no native background); in-site
link navigation keeping bounds and widget size; phone centring; HQ zoom 125%
conversion; scrolling to pause and Show preview restoring; Settings hiding and
restoring one session; 200% text without horizontal overflow; keyboard order and
`aria-pressed`. OS window capture was unavailable, so composite pixels are
inferred from shell captures plus measured bounds and widget images.

That run also found defects, corrected in source after it and `unverified`
natively until rerun: an overlapping-placement race left a resumed phone view
at a stale oversized box, hidden; a 1px context-row growth in Pick/Cite could
fence a height-limited frame; failed marks vanished silently; a finished notice
hid the mode instruction; focus was lost after Show preview; no separation
before Project folders. Coherent capture at a scaled frame was intermittently
`pixels-unstable` on a real image-heavy site (Pick at 92% failed twice; capture
alternated), while unscaled frames passed. At 200% HQ zoom in a short window the
stage floor cannot fit, so the preview correctly stays paused.

A later unpackaged qualification run on the repaired source (builder evidence)
verified, on the real site and a synthetic image-heavy page: Capture, Pick and
Cite at 92%, 68% and 100% frames with repeated captures byte-identical; the Pick
context row and preview generation stable while toggling; Show preview returning
focus to the pressed mode; review beside the frame at panel width 1006 and
stacked at 760; a closed phone preview resuming visible at its frame. During a
scaled capture the page briefly renders at the full-resolution shot size
(about 155 ms at 92%), the same transient Chromium already made for each
screenshot; the native view keeps the frame bounds and clips that surface to the
frame, so nothing paints or takes input over HQ's controls. Failed-mark reporting, the mode notice and Project folders
separation remain covered by source tests only; the packaged app and a
high-density display were not part of that run.

### Historical narrow chrome observations

The following measurements describe the earlier standalone sidebar and rail.
They do not qualify the shared desktop rail, header or inspector.

Narrow chrome (later 2026-10-21 repair): rail padding, item padding and gaps scale
with the rail width (`--rail-w`) before labels shrink; below the compact threshold the
rail stays icon-only with accessible names. Data-source names and statuses wrap
between words, and the recheck control overlays its row on hover or focus. The
selected rail item has no side stripe. The Design sidebar floor is 80 px, its padding
shrinks first, and an open sidebar is never narrower than its current labels while
space allows (`fitSidebar`); pointer drag and keyboard stop at that natural width
and window pressure can still squeeze to the floor. Synthetic checks of the built
fallback in both appearances: no rail or source label truncates at rail widths
96–280; the Projects sidebar reaches 92 px by pointer and keyboard and Resources fits
at 117 px. The earlier observations below are historical.

The 2026-10-21 correction checks the rail through keyboard widths 64, 88, 96,
104, 112, 120, 160 and 280: compact behavior is retained, and expanded rows
have only icon/label tracks. At 112px the Design label fits its full intrinsic
width; narrower text tracks ellipsize only under real pressure. Actual pointer
drag reaches the 120px sidebar floor; rendered event tests additionally cover
continuous samples, release at 100/50, cancellation and collapse/restore.

Interactive checks at 600/760/1024/1280/1440/1536px show wrapping groups and no
horizontal panel overflow. The final narrow source selector retains useful
width instead of being squeezed beside Refresh. At 200% text, the controls
remain reachable through the existing compose scroll region. Live preview,
private sources, annotation actions and native installation remain unverified.
Light/dark and exact candidate hashes are retained in private task evidence.
These checks predate the live preview workbench layout and are historical for
its open state.

## Saved flows in Flows

The [flow library](surfaces-design.md#design-flows) shows a title or Saved
flows selector. Choosing another enrolled source’s saved flow switches project
before routing. The empty state offers New flow, Open Projects and a preview
shortcut when available. The editor pins saved versions and records screen
order, start and links independently of the current preview.

Player follows hotspots or saved screen order. Storyboards, Outline and Board
open a selected screen in Player. [Board](surfaces-design.md#design-flows-board-view)
lets you zoom and inspect links with pointer or keyboard before moving Player.
Stored PNGs are checked by digest. A missing
image has a reason. Comment requires a saved image. Show this page in the live
preview requires an idle session in the same project and a captured location
that can be navigated. This action does not start an unrelated session.

## Project-to-preview navigation

A saved project's [website link](surfaces-design.md#design-project-website)
projects into Saved websites alongside separately enrolled sources. A source
tile opens read-only details with an explicit open action for eligible targets.
Opening rechecks the source identity. Names alone never bind a saved project.

The [bookmark](../../modules/design/app/compose/preview-navigation.ts) remembers
only the host and source ids from an explicit selection under
`hq.design.last-explicit-preview.v1`. Resume can offer that
source after refresh. The [workbench](../../modules/design/app/compose/interactive-workspace.ts)
keeps navigation history and the last page in memory. A saved capture can
separately retain the route, query and fragment as version evidence. A missing
bookmark target has an explanation. Startup does not open a preview.

Affected checks cover collection metadata and stable identities, disabled stills,
exact source selection, explicit Resume and desktop mount preservation. Native
card-to-preview, domain return and restart journeys require separate evidence;
browser fixtures cannot verify an Electron WebContentsView.
