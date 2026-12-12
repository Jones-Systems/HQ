# @hq/ui

HQ's shared visual tokens and accessible UI primitives for the desktop shell, Design, Social, Work and Wiki. This is task `task.ui-kit.001` in `docs/engineering-specs/hq-social-work.md`; the interface is `iface.ui-kit.001`. It is a workspace package that resolves by name and is not published to a registry.

**Status:** wired into the modernization source candidate. Merge remains held for the integration owner; source checks and browser evidence do not establish installed application status. The current shell and calendar contract is [HQ UI modernization](../../docs/engineering-specs/hq-ui-modernization.md).

## Use it

```tsx
import { Button, PreservedContent, SaveIndicator, StatusChip } from '@hq/ui';

<StatusChip tone="warning" label="Stale" detail="last observed 3 days ago" />
<SaveIndicator state="unknown" onCheck={readBackTheSave} />
<PreservedContent kind="captured" recordedScheme="light">
  <img src={captureUrl} alt="Landing hero, captured 18 Oct" />
</PreservedContent>
```

Importing `@hq/ui` loads stylesheets as side effects:

- `src/tokens/hq-tokens.css`: `--hq-*` custom properties, `color-scheme` on `:root` and `[data-theme]`, and the preserved-content rules for `[data-hq-content]`. Reduced motion (the OS preference or `<html data-hq-motion="reduce">`) collapses every duration, distance and scale, except `--hq-duration-fade-floor` (0 ms, 90 ms when reduced) which an opacity fade opts into with `max(var(--hq-duration-X), var(--hq-duration-fade-floor))`; two invariant tokens, `--hq-duration-reduced-fade` (90 ms, opacity only) and `--hq-delay-tooltip` (400 ms), are deliberately not collapsed.
- `src/components/hq-ui.css`: shared primitives plus a modern baseline for ordinary native controls. Preserved content and Design capture surfaces are excluded.
- `src/components/controls.css`: form controls, segmented control, chip and key cap.
- `src/components/overlays.css`: tooltip, popover and sheet.
- `src/calendar/calendar.css`: shared timed-grid geometry and interaction states.

The scheme comes from `<html data-theme="light|dark">`, which T0's shell already writes. Without that attribute the OS preference applies.

## What it provides

| Export | What it is |
| --- | --- |
| Tokens | `src/tokens/hq-tokens.{css,json}` and `t0-bridge.css` match `docs/design/hq-visual-system/tokens/`. The current palette follows Design's cool neutrals and blue accent. Keep both copies synchronized when regenerating; `test/tokens.test.ts` checks equality and generated provenance. |
| `tokens.ts` | Token names only (`HQ_COLOR_ROLES`, `HQ_ELEVATION_TOKENS`, `HQ_TOKEN_NAMES`, …): 89 colour roles, 4 artwork invariants, and type, space, radius, size, motion, layer, component and shadow roles; token groups for elevation, layout, waiting delays, compact density and more contrast; and `HQ_HUES`, the ten category hues (`hue-*` and an 18% `hue-*-soft`, derived per palette preset by `deriveHue`). Values live only in the CSS. |
| `contrast.ts` | `contrastRows(tokens)` recomputes the 226 contrast pairs from the JSON source (WCAG 2.x, translucent roles composited), plus `contrastRatio`, `parseColor`, `composite` and `resolveRole`. |
| `Button`, `IconButton` | Primary, secondary, ghost, danger and danger-ghost variants (danger-ghost: transparent with danger text, for a destructive action that already asks for confirmation or can be undone); `busy` shows a spinner and a verb in progress and ignores activation. `IconButton` requires a text `label`. Both default to `type="button"`. |
| `Splitter` | Pointer and keyboard resizing, zero-width collapse, restoration and cancellation; dimensions are applied through CSSOM. Pass `panelRef` (the panel the separator sizes by `width`) and a collapse or restore of 64 px or more glides; drags and arrow steps never animate, and nothing animates under reduced motion. Leave `panelRef` out for a panel that must never animate its box, such as the one containing Design's live preview. |
| Motion | `Presence`/`usePresence` (enter/exit), `useListMotion` (FLIP reorder), `navigateWithTransition` + `PAGE_TRANSITION_CLASS` (View Transitions), `Skeleton`, `useReducedMotion`, `animateElement`, and `hq-enter-*`, `hq-stagger`, `hq-press`, `hq-lift`, `hq-flash`, `hq-shimmer-text` classes. All honour reduced motion. See [motion and feedback](../../docs/design/hq-visual-system/motion-and-feedback.md). |
| Feedback | `toast` / `useToast` with `ToastViewport` (the shell mounts it), `InlineNotice`, `StatusIndicator`, `FieldError` + `fieldErrorProps`, `ErrorBoundary` and `useAsyncAction`. |
| `TimeGrid` | Shared Week/Day geometry and gestures: 15-minute snapping, overlapping blocks, move/resize cancellation and one callback on drop. Domain adapters own time zones, persistence and version guards. |
| `Menu` | Menu button with roving focus. Enter, Space or ArrowDown open it on the first item and ArrowUp on the last. Arrow keys wrap, Home and End jump, and typing jumps to a matching label. Escape closes and returns focus. Disabled items can be focused but not activated. The list stays mounted, inert and hidden from assistive technology until its exit ends. |
| `Dialog` | Modal. Focus moves in on open, Tab is trapped, Escape closes, and focus returns to the opener when it closes. `role="alertdialog"` is available. Keep it mounted and pass `open={false}` to get its exit animation; unmounting it directly skips the exit. |
| `Toast`, `ToastRegion` | A polite live region with an action, usually Undo, and an optional Dismiss (also Escape). Toasts never dismiss themselves. |
| `Tabs` | One tab stop. Arrow keys, Home and End move between tabs. Activation is automatic by default; with `manual`, Enter or Space selects. Where the browser can measure the tabs, the selected fill is one indicator that glides between them (transform only); otherwise the selected tab draws its own fill. |
| `StatusChip` | A status word is always visible. Each tone (neutral, success, warning, danger, info, unknown, unavailable, running, queued) has its own shape, so status never relies on colour alone, and an empty label throws. Success, warning, danger and info are soft chips (soft fill, on-soft text, hairline edge). |
| `SaveIndicator` | Saved, saving, unsaved, failed with Retry, offline (kept on this device), and unknown with Check. Saving here is local persistence only and never starts execution. An unknown result is checked, never retried blindly. |
| `StateView` | Empty, loading (busy skeleton), error, offline, unavailable and unknown. |
| `TextField`, `TextArea`, `Select` | Labelled fields with description, error (`aria-invalid` and `aria-describedby`), `busy` (`aria-busy`, spinner, stays editable), disabled, read-only, three sizes and start/end adornments. `TextField` takes `multiline`; `Select` is a styled native select with `options`, `placeholder` or native children. |
| `Checkbox`, `Switch`, `RadioGroup` | Native inputs drawn by the kit, so form participation works. `Checkbox` has indeterminate and read-only; `Switch` is `role="switch"` with `busy` and read-only; `RadioGroup` has one tab stop and arrow-key selection. Read-only and busy stay focusable but cannot change. |
| `SegmentedControl` | Radio semantics (`radiogroup` of `radio`), one tab stop, arrows/Home/End move choice and focus together, one selected fill that slides on `transform`. |
| `Chip`, `Kbd` | Chip is `static`, `filter` (`aria-pressed`) or `removable` (named remove button; Delete and Backspace); `hue` adds a decorative category dot (one of `HQ_HUES`) and `tinted` fills the chip with that hue's soft tint, while the label stays the only name. `Kbd` is a native `<kbd>` cap, or `keys` for a shortcut. |
| `Tooltip`, `Popover`, `Sheet` | `Tooltip` and `Popover` mount through Portal; `Sheet` renders in place, like `Dialog`. `Tooltip`: 400 ms hover intent, instant on keyboard focus or right after another tooltip, a press dismisses it and Escape dismisses it only while the trigger has focus, `aria-describedby` while open. `Popover`: non-modal, focus in and returned, Escape, outside press, Tab-out closes, flips and slides to stay on screen. `Sheet`: modal side overlay with the same focus handling as `Dialog`. All stay mounted until their exit ends and skip it under reduced motion. `Popover`, `Sheet` and `Menu` set `data-hq-overlay="open"` while on screen so Design's native preview steps aside; `Tooltip` sets `data-hq-overlay="tooltip"`, which does not. |
| `CommandRegistryProvider`, `useRegisterCommands`, `useRegisteredCommands`, `HostCommand` | Command registry port for the shell palette. A view calls `useRegisterCommands(scope, commands)`; commands exist while it is mounted. `run` always calls the latest closure and does nothing while `disabledReason` is set. A palette reads `useRegisteredCommands()`. Outside a provider the hooks do nothing; the kit binds no keys. |
| `PreservedContent`, `setContentScheme` | The RS-2 well, explained in the next section. |

## Preserved content

Captures, producer previews and exports go in a `PreservedContent` well, or any element marked `data-hq-content="captured" | "producer" | "export"`. The well sits on the constant artwork matte; `matte="checker"` gives a fixed transparency grid instead. The well pins `--hq-content-scheme` to the content's **recorded** scheme through CSSOM (`element.style.setProperty`). CSSOM is used because the app CSP (`style-src 'self'`) blocks inline style attributes.

An embedded iframe's `prefers-color-scheme`, and an SVG used as `<img>`, follow the owner element's used `color-scheme`. Without the pin, switching HQ to Dark would re-theme a light capture. Modules that render their own wells call `setContentScheme(element, 'light' | 'dark')`. No filter, blend mode or opacity is ever applied to preserved content, and the well has no `style` prop.

## Constraints for consumers

- **No inline styles.** The CSP blocks `style` attributes, so the primitives never set them. Size and state come from classes and explicit CSSOM custom properties.
- **Fonts.** The token stacks name IBM Plex first, but no font file ships with the kit, so text renders in the system fallback (interface text uses sans-serif; code can use monospace) unless Plex happens to be installed locally. Bundling Plex is held for an exact-file SIL OFL 1.1 provenance check under root ownership. Runtime Google Fonts are never used.
- **Domain roles.** Domain colours stay module-local under `--social-*` or `--work-*`. Each needs a light and a dark value and must be paired with a word and a shape.

## Checks

From the repository root:

```sh
npx vitest run --project node --project dom packages/hq-ui      # token integrity, names, contrast pairs, CSS invariants, keyboard paths, overlays, command registry
npx tsc -p packages/hq-ui/tsconfig.json --noEmit
```

The happy-dom tests prove roles, names, keyboard paths and focus return, and stand in for the animation engine (`test/support/animations.ts`) to prove that an exiting element stays until its animation ends and that reduced motion skips it, but not pixels, frame timing or computed colours. Those need a browser. The kit evidence page in `test/kit/` runs under the app's exact CSP; build and serve it with `npx vite build --config packages/hq-ui/test/kit/vite.config.ts`, then `npx vite preview --config packages/hq-ui/test/kit/vite.config.ts`. Its results are recorded, with preserved-content pixel and `color-scheme` checks, in [`docs/evidence/hq-social-work/ui/`](../../docs/evidence/hq-social-work/ui/README.md). That evidence lists the surfaces it does not cover: Electron, macOS, SF Pro fallback, screen readers, forced colours and 2× capture.
