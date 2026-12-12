/**
 * Names of the visual-system tokens generated into `tokens/hq-tokens.css` (spec `iface.ui-kit.001`).
 * Values live only in that CSS; `test/tokens.test.ts` proves this list equals its declarations.
 */

/** 89 colour roles, each a `light-dark()` pair resolved by the `[data-theme]` / OS colour scheme. */
export const HQ_COLOR_ROLES = [
  '--hq-canvas', '--hq-nav', '--hq-surface', '--hq-surface-raised', '--hq-surface-overlay', '--hq-surface-sunken',
  '--hq-field', '--hq-surface-hover', '--hq-surface-pressed', '--hq-surface-selected', '--hq-selected-hover',
  '--hq-border', '--hq-border-subtle', '--hq-border-strong', '--hq-border-control', '--hq-border-control-hover',
  '--hq-control', '--hq-control-hover', '--hq-control-pressed', '--hq-control-disabled', '--hq-key', '--hq-key-hover',
  '--hq-key-pressed', '--hq-key-edge', '--hq-key-edge-hover', '--hq-text', '--hq-text-muted', '--hq-text-subtle',
  '--hq-text-disabled', '--hq-text-selected', '--hq-accent', '--hq-accent-hover', '--hq-accent-pressed',
  '--hq-accent-edge', '--hq-on-accent', '--hq-accent-text', '--hq-accent-strong', '--hq-accent-soft',
  '--hq-accent-on-soft', '--hq-accent-soft-hover', '--hq-focus', '--hq-selection', '--hq-success', '--hq-success-soft',
  '--hq-success-on-soft', '--hq-success-edge', '--hq-warning', '--hq-warning-soft', '--hq-warning-on-soft',
  '--hq-warning-edge', '--hq-danger', '--hq-danger-soft', '--hq-danger-on-soft', '--hq-danger-edge', '--hq-danger-fill',
  '--hq-on-danger', '--hq-info', '--hq-info-soft', '--hq-info-on-soft', '--hq-info-edge', '--hq-skeleton',
  '--hq-skeleton-sheen', '--hq-scrim', '--hq-tooltip-bg', '--hq-tooltip-fg', '--hq-tooltip-muted', '--hq-shadow-ink',
  '--hq-rim', '--hq-ring-float', '--hq-hue-coral', '--hq-hue-coral-soft', '--hq-hue-amber', '--hq-hue-amber-soft',
  '--hq-hue-lime', '--hq-hue-lime-soft', '--hq-hue-green', '--hq-hue-green-soft', '--hq-hue-teal', '--hq-hue-teal-soft',
  '--hq-hue-cyan', '--hq-hue-cyan-soft', '--hq-hue-blue', '--hq-hue-blue-soft', '--hq-hue-violet',
  '--hq-hue-violet-soft', '--hq-hue-pink', '--hq-hue-pink-soft', '--hq-hue-grey', '--hq-hue-grey-soft',
] as const;

/**
 * Category hues. A hue colours a graphic only (an 8px dot, an icon, a hairline, a calendar block edge, a chart mark),
 * and the label beside it keeps the text colour; a hue never carries meaning alone. Each has a `hue-{name}` colour and a
 * `hue-{name}-soft` tint. Modules map their own categories onto these ten.
 */
export const HQ_HUES = ['coral', 'amber', 'lime', 'green', 'teal', 'cyan', 'blue', 'violet', 'pink', 'grey'] as const;
export type HqHue = (typeof HQ_HUES)[number];

/** Theme-invariant artwork tokens: identical in every chrome theme, never `light-dark()`. */
export const HQ_ARTWORK_TOKENS = [
  '--hq-artwork-matte', '--hq-artwork-checker-a', '--hq-artwork-checker-b', '--hq-artwork-checker-size',
] as const;

/**
 * Timing constants that are identical in every theme and are NOT collapsed under reduced motion: a short
 * opacity-only fade where an element would otherwise pop over content, and hover intent before a tooltip.
 */
export const HQ_INVARIANT_MOTION_TOKENS = ['--hq-duration-reduced-fade', '--hq-delay-tooltip'] as const;

export const HQ_TYPE_TOKENS = [
  '--hq-font-family-sans', '--hq-font-family-mono',
  '--hq-font-weight-regular', '--hq-font-weight-medium', '--hq-font-weight-semibold',
  '--hq-type-display', '--hq-type-display-tracking', '--hq-type-title-lg', '--hq-type-title-lg-tracking',
  '--hq-type-title', '--hq-type-title-tracking',
  '--hq-type-heading', '--hq-type-heading-tracking', '--hq-type-body', '--hq-type-body-tracking',
  '--hq-type-body-strong', '--hq-type-body-strong-tracking',
  '--hq-type-small', '--hq-type-small-tracking', '--hq-type-label', '--hq-type-label-tracking',
  '--hq-type-rail', '--hq-type-rail-tracking', '--hq-type-eyebrow', '--hq-type-eyebrow-tracking',
  '--hq-type-meta', '--hq-type-meta-tracking', '--hq-type-mono', '--hq-type-mono-tracking', '--hq-font-numeric',
  '--hq-font-size-xs', '--hq-font-size-sm', '--hq-font-size-md', '--hq-font-size-lg',
  '--hq-font-size-xl', '--hq-font-size-2xl', '--hq-font-size-3xl',
  '--hq-font-leading-2xs', '--hq-font-leading-xs', '--hq-font-leading-sm', '--hq-font-leading-md',
  '--hq-font-leading-lg', '--hq-font-leading-xl', '--hq-font-leading-2xl',
] as const;

export const HQ_SPACE_TOKENS = [
  '--hq-space-none', '--hq-space-hair', '--hq-space-3xs', '--hq-space-2xs', '--hq-space-xs', '--hq-space-sm', '--hq-space-md',
  '--hq-space-lg', '--hq-space-xl', '--hq-space-2xl', '--hq-space-3xl', '--hq-space-4xl',
] as const;

export const HQ_RADIUS_TOKENS = [
  '--hq-radius-hairline', '--hq-radius-xs', '--hq-radius-sm', '--hq-radius-md', '--hq-radius-lg', '--hq-radius-sheet',
  '--hq-radius-dialog', '--hq-radius-pill', '--hq-radius-control', '--hq-radius-none', '--hq-radius-field',
  '--hq-radius-item', '--hq-radius-chip', '--hq-radius-thumb', '--hq-radius-tooltip', '--hq-radius-popover', '--hq-radius-card',
  '--hq-radius-panel',
] as const;

export const HQ_SIZE_TOKENS = [
  '--hq-size-titlebar-height', '--hq-size-titlebar-inset-mac', '--hq-size-titlebar-inset-other',
  '--hq-size-rail-width', '--hq-size-rail-item-width', '--hq-size-rail-item-height', '--hq-size-rail-indicator',
  '--hq-size-secnav-width', '--hq-size-secnav-width-medium', '--hq-size-drawer-width', '--hq-size-inspector-width',
  '--hq-size-control-sm', '--hq-size-control-md', '--hq-size-control-lg',
  '--hq-size-icon-sm', '--hq-size-icon-md', '--hq-size-icon-lg', '--hq-size-hit-min',
  '--hq-size-focus-width', '--hq-size-focus-offset', '--hq-size-content-max',
  '--hq-size-window-min-width', '--hq-size-window-min-height',
  '--hq-size-row', '--hq-size-row-menu', '--hq-size-calendar-hour', '--hq-size-check', '--hq-size-switch-width',
  '--hq-size-switch-height', '--hq-size-switch-thumb', '--hq-size-dot', '--hq-size-chip', '--hq-size-tooltip-max',
  '--hq-size-sheet', '--hq-size-dialog', '--hq-size-dialog-wide', '--hq-size-toast',
  '--hq-size-focus-offset-field', '--hq-size-focus-offset-inset',
] as const;

/** Spacing and border widths that are not part of the space scale. `compact` density rewrites some of them. */
export const HQ_LAYOUT_TOKENS = [
  '--hq-pad-control-x', '--hq-pad-card', '--hq-pad-panel', '--hq-gap-section', '--hq-gutter-page',
  '--hq-border-width', '--hq-border-width-strong',
] as const;

/**
 * Waiting thresholds. They are never reduced, because waiting is not motion. The first-tooltip delay,
 * `--hq-delay-tooltip`, is an invariant motion token (see `HQ_INVARIANT_MOTION_TOKENS`).
 */
export const HQ_DELAY_TOKENS = [
  '--hq-delay-tooltip-skip', '--hq-delay-skeleton', '--hq-delay-busy', '--hq-delay-busy-hold', '--hq-delay-saved-settle',
  '--hq-delay-long-load',
] as const;

/**
 * Durations collapse to 0ms, distances to 0px and scales to 1 under `prefers-reduced-motion: reduce` or
 * `<html data-hq-motion="reduce">`. The one exception is `--hq-duration-fade-floor`, 0ms normally and 90ms under
 * reduced motion, which a fade opts into with `max(var(--hq-duration-X), var(--hq-duration-fade-floor))`; opacity only.
 * See `motion/` for the primitives that consume them.
 */
export const HQ_MOTION_TOKENS = [
  '--hq-duration-instant', '--hq-duration-fast', '--hq-duration-base', '--hq-duration-slow', '--hq-duration-slower',
  '--hq-duration-spring-snappy', '--hq-duration-spring-gentle', '--hq-duration-fade-floor',
  '--hq-ease-standard', '--hq-ease-exit', '--hq-ease-enter', '--hq-ease-spring', '--hq-ease-spring-soft', '--hq-ease-spring-snappy',
  '--hq-ease-spring-gentle', '--hq-ease-emphasized',
  '--hq-motion-distance-xs', '--hq-motion-distance-sm', '--hq-motion-distance-md', '--hq-motion-distance-lg',
  '--hq-motion-scale-press', '--hq-motion-scale-popover', '--hq-motion-scale-enter', '--hq-motion-scale-lift', '--hq-motion-stagger',
] as const;

export const HQ_LAYER_TOKENS = [
  '--hq-z-sticky', '--hq-z-drawer', '--hq-z-popover', '--hq-z-dialog', '--hq-z-toast', '--hq-z-tooltip',
] as const;

/** Component roles alias a colour role; see `component` in `tokens/hq-tokens.json`. */
export const HQ_COMPONENT_TOKENS = [
  '--hq-rail-item-fg', '--hq-rail-item-fg-hover', '--hq-rail-item-fg-selected', '--hq-rail-item-bg-hover',
  '--hq-rail-item-bg-selected', '--hq-rail-item-indicator', '--hq-rail-item-fg-unavailable',
  '--hq-nav-item-fg', '--hq-nav-item-fg-selected', '--hq-nav-item-bg-selected', '--hq-nav-item-indicator',
  '--hq-button-primary-bg', '--hq-button-primary-bg-hover', '--hq-button-primary-bg-pressed', '--hq-button-primary-fg',
  '--hq-button-primary-edge', '--hq-button-secondary-bg', '--hq-button-secondary-bg-hover', '--hq-button-secondary-bg-pressed',
  '--hq-button-secondary-fg', '--hq-button-secondary-edge', '--hq-button-secondary-edge-hover',
  '--hq-button-ghost-fg', '--hq-button-ghost-bg-hover', '--hq-button-ghost-bg-pressed',
  '--hq-button-disabled-bg', '--hq-button-disabled-fg', '--hq-button-disabled-edge',
  '--hq-button-danger-bg', '--hq-button-danger-fg', '--hq-selected-bg', '--hq-selected-fg',
  '--hq-input-bg', '--hq-input-edge', '--hq-input-edge-invalid', '--hq-input-edge-hover', '--hq-input-edge-focus',
  '--hq-input-fg', '--hq-input-placeholder', '--hq-input-bg-disabled', '--hq-input-fg-disabled', '--hq-input-edge-disabled',
  '--hq-check-bg-on', '--hq-check-fg-on', '--hq-check-edge', '--hq-check-edge-hover',
  '--hq-switch-track-off', '--hq-switch-track-on', '--hq-switch-thumb', '--hq-switch-thumb-on',
  '--hq-segmented-track', '--hq-segmented-fg', '--hq-segmented-fg-hover', '--hq-segmented-thumb', '--hq-segmented-thumb-fg', '--hq-segmented-thumb-hover', '--hq-segmented-bg-hover', '--hq-segment-track', '--hq-segment-thumb',
  '--hq-chip-bg', '--hq-chip-bg-hover', '--hq-chip-fg', '--hq-chip-edge',
  '--hq-kbd-bg', '--hq-kbd-fg', '--hq-kbd-edge', '--hq-popover-bg',
  '--hq-card-bg', '--hq-card-edge', '--hq-card-edge-selected', '--hq-toast-bg',
  '--hq-divider', '--hq-float-bg', '--hq-float-ring', '--hq-card-bg-selected', '--hq-check-bg',
  '--hq-danger-ghost-fg', '--hq-danger-ghost-bg-hover',
] as const;

/**
 * Tokens that `<html data-hq-density="compact">` (or any subtree carrying it) rewrites. The shell owns the attribute
 * and its setting; the kit only honours it. Type does not change, and every interactive size stays at least
 * `--hq-size-hit-min`.
 */
export const HQ_COMPACT_DENSITY_TOKENS = [
  '--hq-size-control-sm', '--hq-size-control-md', '--hq-size-control-lg', '--hq-size-row', '--hq-size-row-menu',
  '--hq-pad-card', '--hq-pad-panel', '--hq-gap-section',
] as const;

/**
 * Component roles re-pointed at stronger colour roles under `prefers-contrast: more` or
 * `<html data-hq-contrast="more">`. Roles cannot be overridden by a stylesheet because a palette writes them inline.
 */
export const HQ_MORE_CONTRAST_TOKENS = [
  '--hq-button-secondary-edge', '--hq-button-secondary-edge-hover', '--hq-chip-edge', '--hq-float-ring', '--hq-divider', '--hq-card-edge',
] as const;

/**
 * Elevation, e0 to e4: flat, cards and keys, menus and popovers, dialogs and sheets, drag. Each value is a shadow list
 * with `light-dark()` inside its colours, declared in `:root` and again in `[data-hq-token-scope]` so a palette
 * preview casts its own shadow ink, rim and float ring.
 */
export const HQ_ELEVATION_TOKENS = ['--hq-elev-0', '--hq-elev-1', '--hq-elev-2', '--hq-elev-3', '--hq-elev-4'] as const;

/**
 * The older shadow names are aliases of `--hq-elev-1`, `--hq-elev-2` and `--hq-elev-4`. They are still emitted in the
 * three scheme blocks, so existing callers resolve unchanged.
 */
export const HQ_SHADOW_TOKENS = ['--hq-shadow-raised', '--hq-shadow-overlay', '--hq-shadow-drag'] as const;

/** Set by a preserved-content owner through CSSOM to the content's recorded scheme; see `PreservedContent`. */
export const HQ_CONTENT_SCHEME_PROPERTY = '--hq-content-scheme';

export const HQ_TOKEN_NAMES = [
  ...HQ_COLOR_ROLES, ...HQ_ARTWORK_TOKENS, ...HQ_INVARIANT_MOTION_TOKENS, ...HQ_TYPE_TOKENS, ...HQ_SPACE_TOKENS, ...HQ_RADIUS_TOKENS,
  ...HQ_SIZE_TOKENS, ...HQ_LAYOUT_TOKENS, ...HQ_DELAY_TOKENS, ...HQ_MOTION_TOKENS, ...HQ_LAYER_TOKENS, ...HQ_COMPONENT_TOKENS, ...HQ_ELEVATION_TOKENS, ...HQ_SHADOW_TOKENS,
] as const;

export type HqColorRole = (typeof HQ_COLOR_ROLES)[number];
export type HqTokenName = (typeof HQ_TOKEN_NAMES)[number];
