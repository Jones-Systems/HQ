# Getting started panel

On first launch, look for the five-step checklist below the module or its
launcher above Settings in the [rail](surfaces-shell.md#primary-rail).
The open tray reports “N of 5” and current source status. Collapse moves
focus to the launcher and frees the space below the module. In compact
navigation only the five segments are visible. The accessible name still
includes “Getting started · N/5”.

| Item | Detail |
| --- | --- |
| Source | `apps/desktop/src/onboarding/` (`GettingStarted.tsx`, `onboarding-state.ts`, `onboarding.css`); exported from `onboarding/index.ts` |
| Mounted by | [PresentationShell](../../apps/desktop/src/PresentationShell.tsx) inside `DataSourcesProvider`, with a portal into [Rail](../../apps/desktop/src/shell/Rail.tsx) |
| Reads | `useDataSources()` (Social, Work and Wiki status) and the shell's `StoragePort`; stores `hq.onboarding.v1` |
| Events in | `hq-show-welcome` reopens; `hq-open-command-palette` (and Ctrl/⌘K) marks the palette step used |
| Events out | `hq-open-settings` with `detail.source` of `work`, `social` or `wiki`; `hq-open-command-palette` |
| Placement | `gs-card` stays in the workspace. `gs-pill` uses `shell-setup-slot` when supplied, otherwise the inline fallback. `data-docked` removes the resting row border. |
| Folded by default | Below 900 px of workspace width or in a fill domain (Design and Wiki). Expanding there lasts for the session. Settings hides the mounted tray. |

Try collapsing with Escape, expanding from the rail, hiding with Undo and
reopening through Show getting started. [Settings Overview](surfaces-settings.md#settings-overview)
has its own Show or Hide action. Leave Settings to inspect the result. The
shell hides both placements while Settings is open.

Checks: `npx vitest run apps/desktop/src/onboarding` covers state parsing and checklist derivation (unit) and the panel
(render, persistence, Hide with Undo, reopen, Escape, narrow, completion, unreachable source). Real-app captures for the
first launch, both themes, the pill, Hide, restart, reopen, reduced motion, 760×560 and an unreachable service are in
[`docs/design/hq-cross-app-flow-assessment-20261103/b2`](../design/hq-cross-app-flow-assessment-20261103/b2/README.md).

The earlier captures are historical. The hosted Design command path, current layout, native macOS, screen readers, forced colors and real Wiki setup remain **unverified**.
