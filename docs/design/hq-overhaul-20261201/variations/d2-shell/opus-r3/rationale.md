# Quiet Frame · round 2 (D2 shell, producer opus-r2)

Round 2 does not redesign the shell. It renders the Phase 2 build spec (`critique/r1-d2-build-spec.md`) as the
default, on top of what PR #263 already ships, on round 1's fictional data. Then it draws each risky open decision
twice on the same screens: the default on the left, the alternative on the right. It also fixes every round 1
Quiet Frame defect (Q1–Q10), renders every key screen at 760 × 560, and includes a real forced-colours capture.

Open `index.html` for the gallery. `index.html?screen=<name>&theme=light|dark` opens one live screen.

## 1. Which pixels are default and which are alternatives

| Pixels | Status |
| --- | --- |
| Every key-screen render (`design`, `work`, `settings`, `palette*`, `shortcuts`, `sources`, `status`, `gs-*`, `settings-*`, `recovery`), in both themes and both sizes | **Default.** This is the build spec as written, with no new shell concepts |
| Left column of each `*-board` render ("Default · recommended") | **Default**, drawn with the same CSS as the key screens |
| Right column of each `*-board` render ("Alternative") | **Alternative only.** `[data-frame="desk"]` (D1), the ±24 px deck strip (D2), `.omni` (D6), `.gs-dock` + `.mod--drawer` (D7). None of these appear on a key screen |
| Module areas: Design's sidebar and board, Work's sidebar and status board, the Wiki page | **Module-owned stand-ins**, drawn roughly as the modules look today so the shell can be judged around them. They are not shell proposals. The 44 px unified page head stays excluded (build spec §14) |
| `fc-*.png` | Default screens captured under emulated forced colours |

## 2. What changes versus today and versus round 1

Today's baseline is in `baseline/shots/`. Round 1 is in `variations/d2-shell/opus-r1/`.

- **Frame.** There is one flat frame. A 40 px title bar and a 64 px rail sit on `--hq-canvas`. The workspace is
  `--hq-surface`, with one 12 px leading corner and a 1 px hairline (spec §1). There is no desk gutter and no
  sheet shadow.
- **Title bar.** It runs: brand · project switcher · return pill · crumbs, then the search field in the centre,
  then the Sources chip and Appearance at the end. The shrink order follows spec §3.1:
  1. Crumb middle segments collapse to "…". This is measured after layout; the builder would use a
     ResizeObserver.
  2. The return pill shows only "← Back".
  3. The project name is capped at 120 px.
  4. The search key hint hides.
  5. The chip shows shape + count ("▲ 1").
  6. Appearance becomes the cycle button.

  The domain segment and the leaf never collapse first (`d6-board`).
- **Rail.** Four domains with a sliding pill, then Settings and the fold control. A pip shows only when a source
  needs attention: Work ▲ and Wiki ◌ in the main fixture. Sample data never gets a pip (spec §2.3). There is no
  ring, capsule or second appearance button.
- **Domain status line.** A 28 px row shows only when the domain is not Ready-and-fresh. It holds shape + word,
  then the detail, then one action. Design has no remote source, so it never shows one (`design`). Work
  unreachable reads "showing what loaded at 10:42 · new cards and edits are paused · Retry" (`work`).
- **Sources chip.** It is readable without opening: "▲ Work unreachable", or "▲ 1" at 760 (`sources`).
- **Palette.** One registry-fed palette. Its parts are:
  - a filter row with live counts;
  - Best match;
  - groups of at most 3 rows with "N more · Tab";
  - snippets with the match underlined;
  - the verb on the active row ("Go");
  - a disabled row that keeps its reason in the detail column (⊘ "Select two captures on the board first");
  - an honest empty state that names indexing and unreachable gaps (`palette`, `palette-none`);
  - nested pages for Dark palette, with a live preview and Esc to restore, and for Keyboard shortcuts
    (`palette-dark`, `shortcuts`).
- **Getting started.** It stays Phase 1's workspace row:
  - The active step expands with one primary button. Other steps carry a quiet "Set up" link.
  - Wiki indexing shows "In progress · Indexing 2 of 3" with a still ◌, a half-filled segment and **no tick**
    (`gs-progress`).
  - On the fill board it rests folded (`gs-folded`, `design`).
  - It never covers the module (`gs-open`).
- **Settings.** It stays in the shell frame, with the crumb "Settings › Overview" and one Back control in the
  return-pill slot.
  - The Overview summary counts equal the rows: 1 unreachable, 1 indexing, 1 sample, 1 not set up, 1 ready = 5
    rows (`settings`).
  - A locked-on value is text with a permanent reason line ("On · set by this build" / "Always on in this build.
    HQ needs the copy to show anything while Work is down.").
  - A locked control has why, what unlocks it, and where to go ("Needs a connected Social brand. Connecting one
    makes this available. Connect Social") (`settings-locked`).
  - Updates uses the whole-category notice once. Its rows say only "⊘ Not available", and no box is drawn
    checked (`settings-updates`; today's baseline 107 draws a checked, disabled box).
  - Below 1024 px the categories become a chip strip.
- **Recovery.** One toast, "Work is reachable again · checked 10:51 · Edits are back on. Nothing was queued while
  it was away." It shows in Wiki, because Work's own line is not on screen there (`recovery`).

## 3. Flows, step by step

1. **First launch.** The domain opens with the Getting started row at the bottom of the workspace (`gs-open`). The
   first undone step, "Connect Work (Planner)", is expanded with **Connect Work…**. The row never covers the
   board. Fold makes it a 32 px bar ("Getting started · 1 of 5 · Show steps"). Hide removes it, with Undo, and
   Ctrl K → "Show getting started" brings it back. Settings › Overview → Getting started · Show is its durable
   home.
2. **Wiki is indexing.** The Wiki pip shows ◌, the chip says "◌ Wiki indexing", the Wiki status line says
   "Indexing · App Development · 2 of 3 steps". The Getting started step is *in progress*, not done. The same
   word appears on every surface (`status`, `gs-progress`).
3. **Work goes down.** Work's rail pip turns ▲ and the chip reads "▲ Work unreachable". In Work, the status line
   says what is shown and that edits are paused, then offers **Retry**. Cards stay readable, with quieter edges.
   The popover offers **Check** on Work's row and runs nothing on open. When Work answers, the line clears at once,
   and the one toast appears only outside Work.
4. **Find a Design section.** Ctrl K → type "comp". Best match is "Compare · Design › Review · this project".
   Places, Work cards (marked "▲ from the copy loaded at 10:42") and Wiki snippets follow. Tab moves through the
   scopes, and the counts always add up: All 8 = Actions 1 + Places 5 + 2 records; by domain, Design 4 + Work 2 +
   Social 1 + Wiki 1 = 8.
5. **No result.** The panel says what was searched, which sources were incomplete and why, then offers the one
   real fallback (Wiki full text). Every scope chip shows 0.
6. **Preview a dark palette from Light.** Ctrl K → "Dark palette…". Arrowing to Harbor previews it in dark for the
   session, with the note "Applies when HQ is dark… Esc restores Light and Warm Graphite". Enter keeps it; Esc
   restores both.
7. **Cross-domain Back.** A reference from Wiki opens Work with "← Back to Wiki · Pricing a market stall" after the
   project switcher. At 760 it becomes "← Back", with the full label in the tooltip and accessible name. The
   tooltip says it is cleared when you switch domain from the rail (Phase 1 rule).
8. **Locked Settings.** Focus lands on the control. `aria-describedby` points at the visible reason line, and no
   tooltip carries a reason. Where a destination exists, the reason ends in a link.

## 4. Decision boards (default left, alternative right)

| Board | What it shows | My call |
| --- | --- | --- |
| `d1-board` | Flat frame vs desk-and-sheets on the Design board and Work at 1440 and 760 (both are real shells; the desk variant is `[data-frame="desk"]`) | **Flat.** The desk costs 8 px of width and 8 px of height here, plus 16 px more for a companion inspector, and puts an elev-2 shadow on the largest surface. At 760 it has to dock to the window anyway, so the two are pixel-identical |
| `d2-board` | Wiki → Work storyboard, with six frames per column sampled from the real cubic-bezier tokens. Each frame states old/new opacity and y offset. A **Play both** button replays live | **Synthesis.** The deck moves 24 px against 8 px on every Ctrl+1–4, and the pill already says where you went |
| `d6-board` | Crumbs + search vs omnibar: shallow and deep paths at 1440 (cropped to 940 px), deep paths at 760, and the bar with Back | **Crumbs.** The omnibar can keep the domain ("Wiki / … / Pricing a market stall", fixing M8), but one control then has two click meanings: a segment navigates and the rest opens search |
| `d7-board` | Workspace row vs navigator dock, opened, at 1440 and at 760 (where the navigator is a drawer) | **Workspace row.** The dock pushes Boards out of view at 900 px tall and only exists while the drawer is open at 760 |

## 5. Component and state specs

Sizes, tokens and states follow build spec §§1–8 exactly. Notes specific to this prototype:

- **Status shapes.** There are seven: ● ready, ○ sample / not set up, ◌ checking or indexing (it spins only while
  a check runs, and is still for indexing), ◐ last reachable, ▲ unreachable, ■ failed, ⊘ not available. They are
  10 × 10 SVGs, always next to a word, with `forced-color-adjust: auto`.
- **Rail pip.** 8 px, set in a 12 px `--hq-canvas` ring (it becomes the pill colour on the selected item), and
  `aria-hidden`. The word goes into `aria-describedby`.
- **Return pill.** `--hq-size-control-sm` tall, `--hq-surface-selected` fill, 76 px minimum. It shrinks before
  the project name and the crumbs.
- **Getting started.** The step ring is a real 1.5 px border, so it survives forced colours. Two columns flow in
  DOM order (CSS `columns`) above 1264 px, one column below.
- **Toasts.** They sit inside `<main>`, so they are always above the Getting started row and never cover the rail
  or the title bar.

## 6. Motion spec

| Trigger | Element · property | Duration · curve | Distance | Reduced motion |
| --- | --- | --- | --- | --- |
| Hover | background colour | `--hq-duration-fast` · `--hq-ease-standard` | — | colour only |
| Press | icon or button scale to `--hq-motion-scale-press` | `instant` down, `fast` up | — | none |
| Domain switch | rail pill translate | `--hq-duration-spring-snappy` · `--hq-ease-spring-snappy` | one item | jump |
| Domain switch | selected icon scale from `--hq-motion-scale-enter` | spring-snappy | — | none |
| Domain switch | page (workspace wrapper): out | opacity · `fast` · `ease-exit` | — | instant |
| Domain switch | page: in | opacity + translateY · `slow` · `ease-enter` | `--hq-motion-distance-md` (8) | instant |
| Back | page in | opacity only · `base` · `ease-standard` | 0 | instant |
| Crumb change | changed segments only | opacity + translateY · `base` · `ease-enter` | `distance-sm` (4) | instant |
| Return pill appear | opacity + scale, after landing | `base` · `ease-spring`, delay `base` | — | 90 ms fade |
| Palette open | panel | `slow` · `ease-enter`; opacity `max(fast, fade-floor)` | −4 px, scale 0.98 | 90 ms fade |
| Palette nested page | list | `base` · `ease-enter` | 8 px from the end side | instant |
| Result, active row, scope | none | — | — | — |
| Sources popover | opacity + scale, origin at the chip | `base` · `ease-spring` | scale 0.98 | 90 ms fade |
| Status line appears | height instant; content fades | `max(base, fade-floor)` | — | 90 ms fade |
| Getting started open or fold | height instant; content fades | `max(base, fade-floor)` | — | 90 ms fade |
| Toast in | translateY + opacity | `slow` · `ease-spring` | `distance-lg` (16) | 90 ms fade |
| Settings category | page body rise | `slow` · `ease-enter` | 8 | instant; focus still moves |
| Checking spinner | rotate | 1.1 s linear | — | still; the word stays |

The gallery's Motion lab runs the switch, palette, popover, toast and Getting started on a live shell. The D2
board's **Play both** replays the two storyboards. No motion touches `[data-hq-content]`, and nothing uses a view
transition except the page swap, which the kit already does (spec §9).

## 7. Accessibility

- **Contrast, measured.** `?screen=contrast` (`renders/contrast-light.png`) computes WCAG 2 ratios in the page
  from the resolved tokens. For each foreground it takes the lowest ratio across workspace, rail/title bar and
  summary strip, in Light and all four dark palettes:
  - Status words: success 5.13–6.96, warning 5.59–7.13, danger 5.36–5.58, info 5.45–6.16.
  - Secondary text: `text-muted` 5.72–7.15, `text-subtle` 4.71–5.78.
  - `text-selected` on the pill: 6.84–12.23.

  Every pair passes 4.5:1. The lowest is `text-subtle` in Light (4.71) on today's canvas, `#F3F5F9`; D1's darker
  canvas proposal would lower it, and D1 reports 4.55. Pips use the same tone colours, so they clear 3:1 against
  the canvas. Pips on the selected pill were not measured separately. Status text on tints uses D1's `*-on-soft`
  roles.
- **Focus.** There is a 2 px `--hq-focus` outline. The rail and the Settings category list use a roving
  tabindex. Locked controls stay focusable (`aria-disabled`).
- **Keyboard.** See the `shortcuts` screen: Ctrl K, Ctrl 1–4, Ctrl ",", Alt ←, F6, F8, Esc, `?`, Tab for scope and
  Backspace for back in the palette. Nothing is hover-only. No rail peek or chord reveal is drawn.
- **Reduced motion.** Every render is captured with `prefers-reduced-motion: reduce`, so the PNGs show settled
  frames. The token file collapses durations and distances, and the fade floor keeps 90 ms opacity.
- **Forced colours, real capture.**
  - **How they were produced.** `render.mjs` drives one headless Chromium over the DevTools protocol, using
    `Emulation.setEmulatedMedia` with `forced-colors: active` and `prefers-color-scheme: dark` or `light`.
  - **Result.** Chromium then applies its built-in dark or light high-contrast system palette (Canvas,
    CanvasText, Highlight, GrayText, ButtonText) to author colours. These are real forced-colour pixels. They are
    **emulation, not native Windows High Contrast.**
  - **Coverage** (`fc-*-dark.png` and `fc-*-light.png`): the rail and title bar (`fc-design`), the typed palette
    (`fc-palette`), the Sources popover (`fc-sources`), Settings with locked rows (`fc-settings-locked`) and
    Getting started open (`fc-gs-open`, plus `fc-gs-open-narrow-dark`).
  - **Three defects the capture found, now fixed.** Box-shadow-only edges vanished: step rings, keycaps and the
    address field. Progress segments differed by colour only; they are now outlined Canvas against Highlight
    fill. And floats, the return pill, the status line, the Getting started row and toasts all get
    `1px CanvasText` borders.
  - **Other rules.** The palette's active row uses Highlight/HighlightText. Locked titles use GrayText, while
    reason lines stay CanvasText. Artwork keeps `forced-color-adjust: none`.

## 8. Implementation notes

- **CSP.** `index.html` carries `Content-Security-Policy: style-src 'self'; script-src 'self'`, so any inline
  style would be blocked and would show up in the renders. There are **0 `style=` attributes** and no injected
  `<style>`.
  - Per-element values are custom properties written with CSSOM: `--s`, `--mini-w`, `--mini-h` and `--crop-w`
    for board mini-frames, and `--o-old`, `--o-new` and `--y` for storyboard frames.
  - The rail pill position uses `.rail[data-sel]` attribute rules, not CSSOM.
- **Files.**
  - `tokens/hq-tokens.css`, `palettes.css` and `motion.css` are copied from round 1, which copied them from the
    kit.
  - `tokens/d1-tokens.css` uses D1 names (`--hq-elev-*`, `--hq-float-bg`, `--hq-ring-float`, `--hq-*-on-soft`,
    `--hq-key*`, `--hq-field`, `--hq-radius-popover`/`-item`/`-chip`/`-thumb`, `--hq-size-row`,
    `--hq-duration-fade-floor`, `--hq-ease-spring-snappy`, `--hq-motion-scale-popover`).
  - `shell.css` is the portable class layer. `gallery.css` covers boards and sheets only. `app.js` holds the
    markup. `render.mjs` and `jobs.mjs` produce the renders.
- **New tokens.** No new `--hq-*` names beyond D1's. The shell uses `--shell-rail-w`, `--shell-search-w`,
  `--shell-toast-bottom` and `--shell-sel` locals, as `shell.css` already does.
- **Container queries.** The shell is `container: shell / size`, and every narrow rule is `@container shell`. A
  760 × 560 frame inside a board therefore behaves exactly like a 760 × 560 window.
  - The app can keep media queries.
  - The overlays use `cqh`/`cqw` where the app uses `vh`/`vw`.
- **What stays.** Phase 1's grid, `hq.*` storage keys, the registry palette, `returnFrame`, the toast scope and
  `navigateWithTransition`.

## 9. Risks

- Measured crumb collapse needs a ResizeObserver on the title bar's start zone. Without it, a deep path at 1440
  overlaps search, which happened in this prototype before the fix.
- "On · set by this build" for keeping Work's last copy is a plausible example, not a confirmed setting. The
  builder should use a real locked-on row, or drop the example.
- The 760 × 560 module stand-ins hide module sidebars below 1000 px. Real modules decide their own narrow
  behaviour.
- The palette's disabled Design action and Design's keys in the shortcut page depend on Design registering its
  commands, which is excluded (Design lane).

## 10. Honest self-critique

- At board scale the desk looks almost identical to the flat frame. I added a 1:1 bottom-right corner crop to each
  column so the gutter, corner and shadow can be seen, but the full frames shrink to make room.
- The D6 1440 strips are cropped to 940 px, so the omnibar's end and the chip are cut off. The comparison stands,
  but it is not a full-width view.
- The status sheet is a sheet, not a screen. It proves consistency of wording, but it does not show the line in
  every domain.
- At 760, Getting started open takes 188 px of a 520 px workspace. Spec-correct (folded by default), but tight.
- Contrast is measured for text only, not for pips on the selected pill or for focus rings.

## 11. Round 1 defects fixed

| # | Fix | Evidence |
| --- | --- | --- |
| Q1 | 0 inline `style` attributes. A CSP meta tag enforces `style-src 'self'`, and CSSOM is used only for board scale and storyboard values | `index.html`, `app.js` |
| Q2 | No queue copy anywhere: "new cards and edits are paused"; recovery says "Nothing was queued while it was away" | `work`, `status`, `recovery` |
| Q3 | Getting started is a workspace row. It never covers the sidebar or page, and has no ring | `gs-open`, `gs-folded` |
| Q4 | Indexing step: "In progress · Indexing 2 of 3", still ◌, half segment, no tick | `gs-progress` |
| Q5 | Sources chip in words ("▲ Work unreachable"; "▲ 1" at 760) | every screen; `sources` |
| Q6 | No working updater: a whole-category "Updates aren't available in this build" notice and plain installed facts | `settings-updates` |
| Q7 | Design's page carries its title ("Canvas") in the module head, and the crumb leaf matches | `design` |
| Q8 | No chord badges (D9 stays round 2 / not built), so nothing overlaps | — |
| Q9 | The narrow section trigger is gone. Location is the crumb leaf in the title bar, and the module title appears once in the page | `work-narrow-*` |
| Q10 | `1px CanvasText` borders on the palette, popover, return pill, Getting started row, status line, toasts and project switcher, verified in a real forced-colours capture | `fc-*` |

Round 2 also fixed what this round's own renders exposed:

- At 1440 a deep path overlapped search, so middle segments now collapse by measurement.
- The domain crumb could shrink to "W…"; it is now protected.
- Forced colours dropped box-shadow edges and used colour-only progress segments.
- A toast could sit over the Getting started bar.
- The ↵ and ⌫ glyphs rendered as boxes in Liberation fonts, so they are now SVG.

## 12. Renders (`renders/`, 81 files, rendered serially with `node render.mjs` from the `jobs.mjs` list)

- **Key screens, 1440 × 900 and 760 × 560, light and dark** (`<step>-light.png`, `<step>-dark.png`,
  `<step>-narrow-light.png`, `<step>-narrow-dark.png`): `design`, `work`, `settings`, `palette`, `palette-none`,
  `palette-dark`, `shortcuts`, `sources`, `status`, `gs-open`, `gs-folded`, `gs-progress`, `settings-locked`,
  `settings-updates`, `recovery`. That is 15 steps × 4 = 60 files.
- **Decision boards** (`<decision>-board-light.png`, `<decision>-board-narrow-light.png`): `d1`, `d2`, `d6`,
  `d7`. That is 8 files.
- **Forced colours, emulated, dark and light high contrast** (`fc-<step>-dark.png`, `fc-<step>-light.png`):
  `design` (rail and title bar), `palette`, `sources`, `settings-locked`, `gs-open`, plus
  `fc-gs-open-narrow-dark`. That is 11 files.
- **Other:** `contrast-light.png` (measured contrast) and `gallery-light.png`.
