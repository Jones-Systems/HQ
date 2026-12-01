# HQ design overhaul: native macOS "before" baseline (lane OV-B1)

48 PNGs of the real, built HQ desktop app running as a native Electron app on macOS, in `example` mode with
synthetic data only. They are the macOS "before" set for the 2026-12-01 design overhaul. Nothing was
configured: no accounts, services, folders or personal data.

- Base commit (HEAD when captured, build not stale, tree clean): `9a317d3763335731e7a85b3e8e1a3e22b43b2bd8`
  on `work/hq-foundation`.
- Machine: Apple-silicon Mac, macOS 27.2.1 (26B131), Electron 44.9.0 (Chromium 152.0.7977.167).
- Node v26.12.1 was used; CI pins 24.19.0, so this is **not** the pinned runtime. Python was not needed
  (`example` mode). No `.agents/shared-guidance.md` bridge is present in this checkout.
- Captured at 1x device scale (the tool emulates a 1440x900 or 760x560 viewport), 2026-12-01.
- `TZ=UTC` was set for the capture processes so the Social calendar's "Times in …" line does not print the
  host's time zone. The Work Planner's "America/New_York" is the product's built-in default, not host data.

## What ran

```sh
npm ci --ignore-scripts --no-audit --no-fund                      # 1.8 s
npm run build                                                     # 3.9 s
# Stock tour: every domain, light and dark, two sizes (20 PNGs).
# The very first run also executed --install-electron (Electron download).
TZ=UTC node tools/dev-preview/capture.mjs --install-electron --sizes 1440x900,760x560 --reduced-motion --out <dir>
# Custom tour (28 PNGs): see tour-steps.json
TZ=UTC node tools/dev-preview/capture.mjs --steps tour-steps.json --reduced-motion --out <dir>
```

The Darwin route worked on the first attempt: no error, no documented fix needed, no product code or tooling
changed. The committed images come from the final warm runs of the stock tour and the tour; earlier runs
(first cold run, and runs without `TZ=UTC` while developing the steps) were discarded.

| Run | Wall time | Result |
| --- | --- | --- |
| First stock run incl. Electron install | 76.2 s (capture itself 35.9 s, the rest is the download) | 20 shots, 0 failed |
| Stock run, warm (committed) | 38.5 s (35.5 s in the manifest) | 20 shots, 0 failed, 8 warnings (see below) |
| Custom tour (committed) | 19.2 s (16.0 s in the manifest) | 28 shots, 0 failed steps, 1 warning |

Before heavy work the Mac was at roughly 25 to 35% CPU with memory pressure free about 41%, so no waiting
was needed. Each capture ended with `cleanup: scratch removed=true, children closed=true, remaining=0`. One
interactive `serve` session, used to map the UI, ended with `ctl quit`; afterwards no session files, scratch
directories or Electron processes were left.

## Contents

`manifest.json` records both runs (per-shot theme, size, what the page showed, settle details, warnings and
console entries; zero console entries in either run). `tour-steps.json` is the exact step file.

**`domains/`** (stock tour): `NN-<domain>-<theme>-<size>.png` for Design, Social, Work, Wiki and Settings,
light and dark, at 1440x900 (01 to 10) and 760x560 (11 to 20). These keep the app's first-run state, including
the "Welcome to HQ" panel (a collapsed "Getting started" pill at 760x560).

**`tour/`** (custom steps, 1440x900, light unless noted; the Mac's own appearance is dark, see below):

| Files | Shows |
| --- | --- |
| 01 | Settings > Appearance on a cold start under system dark (no theme switch yet) |
| 02 | Design > Projects with one synthetic project and one view |
| 03 to 05 | Design > Resources: References, Components, Flows |
| 06 to 09 | Design > Review: Canvas, Compare, Annotations, Taste |
| 10 to 12 | Design > Requests, Imports, Runs |
| 13 to 15 | Social > Calendar: Month, Week, Agenda (November 2026, where the example drafts are) |
| 16 to 18 | Work: Status board, Calendar Month, Calendar Week |
| 19, 20 | Work planner: Plan week, Planner settings |
| 21, 22 | Command palette (Cmd+K), then the query "plan" |
| 23 | Settings > Appearance, light |
| 24 to 28 | Settings > Appearance, dark: Warm Graphite (default), Customize colors open, Slate, Harbor, Sage |

## macOS observations and differences

I did not have the Linux set to compare against; the Linux notes come from `docs/dev-preview.md`, so check
them side by side before relying on them.

- **Typeface.** The renderer falls back to `-apple-system` (San Francisco): IBM Plex Sans is neither bundled
  nor installed on this Mac. The Linux doc says its shots use a Liberation Sans stand-in, so letterforms and
  text widths will differ between the two sets.
- **Default appearance is dark.** With no media override the app resolves to dark because macOS is in dark
  mode, so the tour sets `prefers-color-scheme` explicitly. Linux headless defaults differ.
- **Cmd glyphs and shortcuts.** The UI prints `⌘K`, `⌘\`, `⌘+Shift+\`; the `meta` modifier drove the palette.
- **No native window frame, menu bar or OS dialog is captured** (renderer-only screenshots). So no title bar
  with a username or path can appear. All 48 images were also OCR-scanned for user names, filesystem paths and
  e-mail addresses (no hits), and most were viewed by eye.
- **Design has no seeded example data**, so the Design shots are empty states. Importing needs a native file
  picker, which the dev-preview build reports as unavailable ("File selection is unavailable in this build",
  "Saving to disk is unavailable in this build"). The reference graph is hidden when empty, and Compare,
  Annotations and Taste have no versions to show. To get project-scoped chrome, the tour creates one
  throwaway project ("Example project") and view ("Home page") through the in-app forms, in the session's
  scratch profile that is deleted on exit. A graph with real references was not capturable here.
- **"Planner" is Work's** Plan week and Planner settings. Social has no Planner surface in this build.
- **Dates move with the clock.** Work's example data is relative to today (the board shows "Today · 10:30 AM",
  "Overdue · Nov 29"). Social's example drafts are fixed in Oct to Nov 2026, so December's calendar is empty
  and the tour jumps back with "Last planned: Nov 2".
- **Settle warnings (8 in the stock run).** `div.gs-bar`, the Welcome panel's endless progress animation, is
  reported as a loading indicator on the 1440x900 shots; harmless.
- **Visible quirks seen in the baseline** (not compared with Linux):
  - Under system dark on a cold start, the "Light" theme tile in Appearance renders dark navy (`tour/01`),
    though the docs say it always shows light colours. After the theme has been switched it renders light
    (`tour/23`, `26` to `28`).
  - The Wiki search field's magnifier overlaps the first letter of its placeholder at both sizes.
  - Work's "Search planning" placeholder is clipped at 1440x900, and the Status board's Active column runs
    off the right edge behind a scroll chevron.

## Limits

This is source-only, unqualified Darwin evidence from one machine: one 1x scale, one macOS version, a
non-pinned Node. It runs no unit tests and certifies no native behavior, installed-app behavior or packaging.
