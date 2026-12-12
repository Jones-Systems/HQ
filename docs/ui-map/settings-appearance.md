# Settings › Appearance and dark palettes

Choose Light, Dark or System and edit light colors separately from dark presets. Design: [HQ Settings design](../design/settings/hq-settings-design-20261103.md) (Appearance section); captures: the after-20261103 evidence index (`docs/design/settings/evidence/after-20261103/README.md`, not present in this repository: capture trees were excluded).

## Entry points

- Rail or Navigation sheet → Settings → Appearance, the first category in the App group. Selecting it resets scroll and focuses the heading.
- `hq-open-settings` window event with `detail.source = 'appearance'` (opens directly on Appearance).
- The top bar offers Light, Dark and System, with a cycle button through 959 px. The command palette can open Appearance settings, Color theme, Dark palette settings or Customize colors. Its preset picker temporarily shows a dark preview until a choice is kept or the trial ends.

## States and subviews

- **Color theme** has three radio tiles stored in `hq.appearance.v1`. Arrow keys wrap and select, and only the selected tile is a tab stop. Light shows the light tokens with their overrides, Dark shows the selected dark preset, and System splits the two and reports the device theme.
- Switching from Settings runs inside `document.startViewTransition` (a short crossfade) when the browser has it and motion is allowed; with `prefers-reduced-motion` or `<html data-hq-motion="reduce">`, or without the API, the change is instant. The top-bar control does not use it.
- **Dark palette** offers Slate (desktop default), Warm Graphite, Harbor and Sage. The saved selection and edits for each preset live in `hq.palette.v1`. The kit default can differ.
- Light notice when the resolved theme is light; the palette is stored and previewed but chrome keeps light tokens.
- Inert preview using the selected palette through `data-hq-token-scope`.
- Customize colors: a disclosure row below the preview (`aria-expanded`, `aria-controls="palette-editor"`; label `Customize colors` / `Hide colors`). Closed by default; open when the selected preset has edits, and it opens when you switch to an edited preset. Inside, the colour editor for the selected palette: Backgrounds, Buttons and accent, Selection and Text groups always open; `More colors` expands hover, pressed, disabled, focus and status roles. Each row has a colour picker, hex field, contrast ratio or `Low contrast … needs …` note, and Reset when edited.
- Invalid hex: field marked invalid, message names the colour still in use.
- Reset palette: inline confirmation; other palettes keep their edits. With nothing edited the Reset button stays focusable and `aria-disabled`, and says why on hover and focus.
- A note says whether HQ is light or dark right now; both sentences always occupy the same cell, so switching theme does not move the page.
- **Edit light colors** opens `light-editor`. The same role groups, picker, hex validation and contrast feedback apply. A single reset returns a role to the authored tokens. Restore light colors clears light overrides after confirmation, leaving dark edits intact. [Light palette storage](../../apps/desktop/src/appearance/light-palette.ts) uses `hq.palette.light.v1`.
- Light and dark writes have separate alerts. A failed write leaves that editor’s changes in the session. Resetting one role returns focus to its hex input. Escape dismisses an open reset confirmation before closing the editor. Changing dark presets replaces the prior preset’s draft fields and confirmation while keeping the selecting radio focused.

## Contracts and consumers

Preset values, role labels and the role → `--hq-*` mapping live in [`@hq/ui` palettes](../../packages/hq-ui/src/palettes.ts); the stored shape and application live in [`appearance/`](../../apps/desktop/src/appearance). Every module consuming `--hq-*` roles follows the palette: the shell rail and top bar, Settings, Design chrome (kit mode), References, Social and Work. Shared buttons, tabs, menus and pressed toggles take the common selection fill. Captures, producer previews and artwork keep their own colours.

## Checks

The following observations belong to earlier candidates. The independent light editor, desktop preset default, command paths and tile colors remain **unverified**. With an isolated fixture, change a light role, switch to dark and back, then restore the light role. Expect the dark preset to retain its own edits. Discard the fixture after closing Settings.

Unit and App journeys: `apps/desktop/src/appearance/*.test.*` (including `ThemeTiles.test.tsx` for radio semantics, arrow keys, System wording and tile colour scopes, and `theme-switch.test.tsx` for the view-transition guard under reduced motion), `apps/desktop/src/settings/settings-css.test.ts` (token-only styling), `packages/hq-ui/test/palettes.test.ts`, `packages/hq-ui/test/styles.test.ts`. The integrated production build, unit and App journeys passed. Headless production-renderer captures show all four presets at 760–1440px. Headless Chrome captures of the redesigned tiles and the Customize colors disclosure (1280×820 and 560×820, light and dark, plus a theme-switch frame strip) are indexed in the after-20261103 evidence index (`docs/design/settings/evidence/after-20261103/README.md`, not present in this repository: capture trees were excluded); they use a synthetic harness, not the installed app. Native Electron, installed app and real owner profile remain separate pending gates. Other module-owned selection styles listed in the [modernization spec](../engineering-specs/hq-ui-modernization.md) are not covered by this entry.

## Recovery checkpoint, 2026-11-12

The SET-V recovery composes the retained accepted redesign onto shell source `367cfb2159b85927bd04720c57d809e0970640ed`. All results and capture descriptions above are historical. No builds, tests, app launches or captures ran for this candidate. Layout, gutters, narrow states, text stress, keyboard, accessibility, reduced motion, light/dark/system, native behavior and gallery completion remain **unverified** at this head. Historical capture trees were deliberately excluded; no presentation was exported.
