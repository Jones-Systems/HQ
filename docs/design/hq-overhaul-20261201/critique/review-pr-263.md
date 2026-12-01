# Code review: PR #263 (layer B2, shell)

Reviewer: OV-V3, Opus 5.5 xhigh, independent correctness review. Head reviewed: `30c903e` (Phase 1), diff `74f700d...30c903e`. Verdict: changes requested.

What the reviewer verified:
- Typecheck passes.
- `vitest apps/desktop`: 1267 passed and 12 failed. Nine of the failures are electron tests that need a build; three timed out under load, and the two renderer files among them pass when run alone.
- Required CI is green at `30c903e`.
- Palette coexistence with Design's own palette is safe.
- No inline styles, and nothing outside `apps/desktop/src/**` and `docs/ui-map/**`.
- The leaked `localStorage.setItem` spy predates this PR.

Not verified:
- the electron tests, or the build;
- real layout, motion, forced colours or screen readers;
- live services;
- the P2-2 transition on screen.

| ID | Severity (original) | Finding | Disposition |
| --- | --- | --- | --- |
| P2-1 | P2, blocking | `observed-status.ts:99-102`: the age/doubt rule runs before the status branch. A known Planner failure ("Refused · start the Planner with --allowed-host…", or "Reachable · limited") therefore turns into a neutral "Last reachable · HH:MM" after 5 minutes or after any unclear response. The top-bar chip, Settings detail and Getting started all lose the failure and its fix hint | Recorded for the owner; not implemented. Suggested fix: age only answers with no status or a good-tone status, keep the bad wording and add the time, and add tests for refused-then-aged and refused-then-unclear |
| P2-2 | P2 (decision) | Section switches now call `navigateWithTransition`, whose view transition fades and moves the whole `main` snapshot. On Design sections that includes captured preserved content. Domain switches and Settings already did this before the PR; it now happens far more often | Recorded for the owner; not implemented. Suggested fix: skip the transition when `main` contains `[data-hq-content]`, or fix once in the kit |
| P3-1 | P3 | A backward clock jump keeps a stale answer reading "Reachable" | Recorded |
| P3-2 | P3 | Getting started says "Set up · not checked yet" for an aged answer. That wording differs from the other surfaces and is not true | Recorded (also truth correction 1) |
| P3-3 | P3 | A rewritten `ServiceSettings.test.tsx` case no longer asserts the "cleared the previous address" message | Recorded |
| P3-4 | P3 | Module commands stay runnable from the palette while Settings covers the module | Recorded |
| P3-5 | P3 | Persistent failure toasts without an action are cleared on a domain switch; the owner should confirm this is intended | Recorded; owner question |
| P4 | P4 | Wiki polling never restarts after 40 tries; `formatClock` has no date; hidden Getting started leaves a 1 px line; Design's default crumb for unknown destinations; shell service toasts not in `SHELL_OWNED`; whitespace group split; Ctrl shown as ⌘ on Mac; unlabelled "Check" button; missing space in `Updates`; reversed import direction `services`→`settings`; no shell-level test for `registerStatusInView` | Recorded |
| T1–T6 | Truth corrections | 1. The PR and `surfaces-shell.md` say Getting started uses the same wording as the other surfaces; it doesn't. 2. The PR says old answers read "Last reachable · HH:MM" or "checking"; the actual suffixes are "· not rechecked since" and "· a later request got no clear answer", and "Checking…" appears only during an explicit check. 3. The PR says four Settings tests and one fixture changed; nine Settings cases across four files changed, plus `observed-status`, `GettingStarted`, `ReturnPill` and the `onboarding-state` fixture. 4. `observed-status.ts:36-39` says an unclear outcome changes nothing; it now marks the answer as doubted. 5. `DataSources.tsx:8,10` overstates the re-read. 6. `TopBar.tsx:13-16` and `surfaces-shell.md` say unrecognised destinations get no crumb, which is false for Design; `getting-started.md` says a hidden tray takes no room, but 1 px remains | Sent to the builder as truthfulness repairs |

Policy note: P2–P4 findings are not implemented without the owner's direction (shared review-finding disposition). False statements in the PR description, docs and code comments are corrected as truthfulness repairs, not scope additions.
