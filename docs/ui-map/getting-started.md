# Getting started panel

Product entry: first launch of HQ, any domain. A non-modal tray docked at the bottom of the workspace column welcomes the
user and offers a five-step checklist whose steps carry their live data-source status. Progress reads as steps ("N of 5"
and five still segments), never as a ring or spinner. It folds into a slim bar, can be hidden with Undo, and reopens from
the command palette.

| Item | Detail |
| --- | --- |
| Source | `apps/desktop/src/onboarding/` (`GettingStarted.tsx`, `onboarding-state.ts`, `onboarding.css`); exported from `onboarding/index.ts` |
| Mounted by | The shell, as a direct child of the workspace column after the module (the shell renders no footer at this head), inside `DataSourcesProvider` |
| Reads | `useDataSources()` (Social, Work and Wiki status) and the shell's `StoragePort`; stores `hq.onboarding.v1` |
| Events in | `hq-show-welcome` reopens; `hq-open-command-palette` (and Ctrl/⌘K) marks the palette step used |
| Events out | `hq-open-settings` with `detail.source` of `work`, `social` or `wiki`; `hq-open-command-palette` |
| Placement | A row of the workspace column below the module: in the layout, never over content, so the module shrinks by its height and a hidden tray takes no room beyond the 1 px line at the top of its row; `className` reaches the row |
| Folded by default | Below 900 px of workspace width or in a fill domain (Design and Wiki). Expanding there lasts for the session. Settings hides the mounted tray. |

Checks: `npx vitest run apps/desktop/src/onboarding` covers state parsing and checklist derivation (unit) and the panel
(render, persistence, Hide with Undo, reopen, Escape, narrow, completion, unreachable source). Real-app captures for the
first launch, both themes, the pill, Hide, restart, reopen, reduced motion, 760×560 and an unreachable service are in
[`docs/design/hq-cross-app-flow-assessment-20261103/b2`](../design/hq-cross-app-flow-assessment-20261103/b2/README.md).

The earlier captures are historical. The hosted Design command path, current layout, native macOS, screen readers, forced colors and real Wiki setup remain **unverified**.
