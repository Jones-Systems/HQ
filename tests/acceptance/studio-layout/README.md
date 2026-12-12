# Studio layout inspection

This is an opt-in inspection of the built Electron renderer. It uses HQ's fictional
sample, local example mode, no Wiki corpus and a fresh disposable profile for
each configuration. It has no install or build step and no automatic CI trigger.

## Run

Use a clean, idle HQ task checkout, Node 24.19.0, the locked Electron binary
and a current desktop build. Follow the [dev-preview prerequisites](../../../docs/dev-preview.md#prerequisites)
and [native acceptance guidance](../README.md). Use a graphical Darwin session
or the supported Linux display sandbox. Reserve exclusive use of dev preview
in the candidate checkout. After host admission, run serially, directly without
a storage wrapper. The acceptance writer checks storage, including 40 GiB free
on each receiving filesystem. Supply a dedicated existing owner-only directory
(mode 0700, canonical absolute path outside both checkouts).

From the driver checkout, with HEAD_SHA set to the full revision that was built
and EVIDENCE_PARENT set to that directory, run

~~~sh
node tests/acceptance/studio-layout/run.mjs --run "$HEAD_SHA" --evidence "$EVIDENCE_PARENT"
~~~

Use --repo with the absolute path of another clean, trusted HQ task checkout
to inspect its build. The revision argument always identifies the candidate.
The report binds both checkouts and compares the complete build inventory before
and after. Freshness and unchanged hashes alone cannot establish build provenance.

| Profile | Default viewport | Theme | Text | Motion |
| --- | --- | --- | --- | --- |
| desktop | 1440 × 900 | Light | Original | No preference |
| narrow | 760 × 560 | Dark | Original | Reduced |
| reflow | 760 × 560 | Dark | 200% | Reduced |

All three run by default. Use --profiles with a comma-separated subset, for
example --profiles narrow,reflow. Override sizes with --desktop 1280x800 or
--narrow 820x640. The shell breakpoint is 1000 CSS pixels. Use --reduced-motion
to request reduced motion on desktop too. Viewports and media are emulated.
Reflow doubles computed font sizes and numeric line heights of HTML text and
form controls using temporary renderer styles, including newly mounted text.
It excludes capture artwork, SVG and generated text. This stress case cannot
qualify OS font settings or page zoom. Only its results include this intervention.

## Entry timing

To compare two built revisions, use the same driver and options for each run.
Set BUILT_CHECKOUT to the absolute path of the checkout at HEAD_SHA.

~~~sh
node tests/acceptance/studio-layout/run.mjs --timing --repo "$BUILT_CHECKOUT" --run "$HEAD_SHA" --evidence "$EVIDENCE_PARENT"
~~~

`--timing` uses the same profiles and guards and takes no screenshots. Each
profile visits the sample gallery, populated Canvas, Flow Player, the two Home
versions in Compare and the held Components preview. It repeats the rail
journey in the same renderer and sample. `projects-return` measures the gallery
revisit. The final `projects` row measures rebuilding the sample via the
original offer after Leave sample. Each narrow sheet opening has its own
`sheet-*` row. Destination timings exclude sheet and disclosure setup.

Read `runs[].views[]` in `report.json` (`hq.studio-entry-timing/v1`) by `id`
and `visit` (`fresh` or `repeat`). On the renderer clock, `firstMs` and
`stableMs` start just before invoking dev-preview click after pointer preflight.
`invocationToDispatchMs` ends at capture of the trusted click on the requested
target. `dispatchToUsableMs` and `dispatchToStableMs` start at that capture.
The first usable frame requires an enabled, visible control whose center
receives pointer input, with the expected sample content present. Stability
also requires the layout checks below, including the 160 ms observation window.
These are frame samples. They do not measure pixel presentation or set a speed
threshold. Check missing measurements, findings and the closure receipt before
comparing runs.

## Inspect an exact area of a comparison

Add `--detail` to the default command to inspect a pair at actual size
before opening Components. The driver pans with the keyboard, swaps the
baseline twice, peeks with Space and toggles Crossfade. It checks focus,
both ends of the Swipe divider, and whether Fit exposes the entire stage.
A compatible swap may move the inspected area by at most one CSS pixel.
The report identifies axes without overflow, which cannot verify panning.
Run timing separately so the extra actions do not affect the sample.

## What to inspect in the default matrix

The printed evidence directory contains viewport PNGs, a concise runtime.log,
detailed report.json, build-inventory.json and the acceptance writer's closure
receipt. Keep the directory private. Review the final report and .closure.json
together. A blocked step can have a diagnostic PNG of the preceding screen.

- Follow Projects gallery and detail, Canvas entry, Fit all, item chooser and
  the narrow navigation sheet. Check the selected sample flow in Player, focus
  mode, Storyboards, Outline and Board. The probe checks the current screen
  across switches and opens a Board selection back in Player.
- Compare preserves the sample pair through side by side, before and after,
  swipe, manual crossfade and matrix. Inspect the Library and Inspector toggles,
  Tokens, Motion, the command palette and Settings Overview and Appearance.
  The component runner stays held. The probe never starts study playback or saves edits.
- Inputs use dev-preview pointer and keyboard events. Pointer actions can
  scroll their target into view and refuse blocked or disabled controls.
  Tab, Shift+Tab, Enter, arrows, B, F, Escape, Cmd+K and Cmd+, exercise the
  renderer. Linux uses Ctrl chords. Focus checks use the actual opener or
  expected replacement such as the restored Player stage. The probe tracks
  the same shell, main element and renderer throughout each profile.
- Launch time covers dev-preview startup. Per-view milliseconds run from
  before the action, including any rail, sheet and input operations, to the
  first observed destination after dispatch and to stable geometry. Both
  snapshots include scroll positions, focus and boxes in CSS pixels. Stability
  requires 160 ms of unchanged sampled positions and sizes, loaded fonts,
  expected images, no visible busy selectors and no running finite animations.
  A 4.5 s observation limit yields a last sample with an explicit reason.
  PNG capture follows sampling. These timings include automation overhead,
  omit pixel presentation latency and can miss a transient before observation.
- Review controls with missed center or inset hit points, clipping ancestors,
  label overflow and offscreen focus. A scroll container, ellipsis, folded
  controls or intentional overlay can explain an observation. The probe scopes
  hit tests to the active modal or chooser when present. Image fit estimates
  use intrinsic dimensions, transformed boxes and centered CSS object fitting.
  Visible percentages describe rectangular clipping, before intentional swipe
  masks and blending. Check the PNGs for occlusion, colors and legibility.
  Reduced motion records the maximum observed finite animation end time and checks the
  crossfade playback guard. It cannot rule out all motion.

An observed run exits zero. A blocked interaction or unsettled view makes the
profile incomplete. Review findings, incomplete profiles, setup,
evidence, cleanup or identity failures exit nonzero. Inspect the affected
view and keyboard records, including the last sample if settling timed out.
No run counts as manual visual approval, a benchmark, assistive technology
qualification, installed-app acceptance or production connectivity evidence.
The ledger and renderer resource checks only cover their own observations.
