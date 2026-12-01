# Code review: PR #262 (layer B1, kit)

Reviewer: OV-V2, Opus 5.5 xhigh, independent correctness review. Head reviewed: `74f700d` (Phase 1). Verdict: changes requested.

What the reviewer verified: `vitest packages/hq-ui` plus the UI-map tests (20 files, 330 tests), typecheck and the token check all pass; tokens are additive and both copies are byte-equal; no inline `style` attributes or injected styles; no kit CSS targets `data-hq-content` directly; no existing test was deleted or weakened; consumer test subsets for Work, shell, navigation and Social pass. Not verified: full-suite runs, real Electron rendering, motion timing, forced colours, assistive technology, stacking inside the full shell layout.

| ID | Severity (original) | Finding | Disposition |
| --- | --- | --- | --- |
| P2-1 | P2, blocking | The kit's Dialog presence selector (`motion.css:53-58`, specificity 0,3,0) overrides consumers' own entrances: Design's `ReferenceLightbox` (which holds captured `PreservedContent`) now fades from opacity 0, and Work's detail sheet scales in instead of sliding from the edge | Recorded for the owner; not implemented. Disclosed in the PR description. Suggested fix: wrap kit presence selectors in `:where()` |
| P2-2 | P2, blocking | A Popover portaled to `<body>` (z 40) draws under a Dialog's scrim (z 50) unless an ancestor creates a stacking context; works in the shell only by accident of `view-transition-name` | Recorded for the owner; not implemented |
| P2-3 | P2, blocking | Command registry keys registrations by scope only: two registrants on one scope overwrite each other, and unmounting either removes the other's commands | Recorded for the owner; not implemented |
| P3-1 | P3 | Duplicate id within one scope: palette shows the last, `run` calls the first | Recorded |
| P3-2 | P3 | A closing Dialog empties while animating out when consumers clear data and close together (Work and Social calendars) | Recorded |
| P3-3 | P3 | Floating placement measures the box while scaled to 0.96 (about 4% off) | Recorded |
| P3-4 | P3 | Tabs indicator goes stale when a tab's width changes without a count or list-size change | Recorded |
| P3-5 | P3 | Escape does not dismiss a hover-opened tooltip when focus is elsewhere (WCAG 1.4.13) | Recorded |
| P3-6 | P3 | Reopening a Dialog during its exit from another button returns focus to the first opener | Recorded |
| P3-7 | P3 (unverified) | Popover inside an `aria-modal` Dialog sits outside the modal subtree; some screen readers may hide it | Recorded |
| P4 | P4 | Light field edge margin thin on `surface` and failing on `surface-sunken`/`control`; read-only field edge 1.23:1 / 1.5:1; RadioGroup ids from values; Select placeholder doc; `mergeRefs` and React 19 cleanups; Splitter glide not cancelled by drag; hard-coded "Close"; no RTL arrow mirroring | Recorded |
| T1–T6 | Truth corrections | PR/docs claim transform-and-opacity-only motion (Splitter animates `width`); README and UI map say all overlays portal (Sheet renders in place); "last registration wins" (order is by first scope registration); Escape dismisses a Tooltip (only with trigger focus); "Skeleton sheen off under reduced motion" listed as new (already on base); Menu "drops in" (it scales in) | Sent to the builder as truthfulness repairs |

Policy note: P2–P4 findings are not implemented without the owner's direction (shared review-finding disposition). False statements in the PR description and docs are corrected as truthfulness repairs, not scope additions.
