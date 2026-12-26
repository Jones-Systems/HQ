# Settings → Updates

Purpose: show the installed HQ identity, prepare an update without closing the current session, and accept one exact verified candidate for installation on the next launch.

## Entry points and ownership

- Rail → Settings → Updates (the last category of the **App** group). The category lives in [`ServiceSettings.tsx`](../../apps/desktop/src/ServiceSettings.tsx); the view lives in [`settings/Updates.tsx`](../../apps/desktop/src/settings/Updates.tsx).
- The palette opens Updates or targets the Update preferences row. The `hq-open-settings` event has no Updates target.
- Back returns to the domain that opened Settings. Selecting another category or closing Settings removes the Updates subscription; it does not cancel a native download or scheduled installation.
- The frozen `window.hqUpdates` bridge implements [`UpdatesPort`](../../packages/contracts/src/updates.ts). Settings reads and subscribes to status; it never calls the shell health acknowledgement. Native status and actions belong to the desktop updater.

## States and actions

Installed identity shows version, full source revision when recorded, channel and last-check time. Missing source identity is explicit. Dates include the Eastern time-zone abbreviation. The channel is displayed, not editable.

| State | Visible behavior |
| --- | --- |
| Loading | Loading status; no update action before status arrives |
| Never checked / no candidate | Manual Check for updates; no invented current-version guarantee |
| Checking | Busy check control; current work continues |
| Available | Candidate version, source, size and publication time; Download update passes that candidate ID |
| Downloading | Accessible progress and byte counts; Cancel download remains available while the start request is pending |
| Verifying | Indeterminate verification progress; download is not presented as install-ready |
| Ready | Install on next launch accepts the displayed exact candidate; copy explains that the current session stays open |
| Scheduled | Pending next-launch installation and Cancel scheduled installation. When the last start could not install it, HQ opens the installed version, says why, tries again at each start and still offers Cancel. The version shown is the one the installation holds, also when the saved update record is old or unreadable; Cancel ends that one or nothing. One that HQ had already handed over, while the installed app is still in place, ends like a rollback. Both stay when a preference cannot be saved; the error shows beside them |
| Stale consent | Rejection explains that the candidate changed; another explicit action is required for the new candidate |
| Error / recovery hold | Host error and recovery state; a hold does not expose an install action. A finished rollback is not a hold: its Recovery text stays, and checks, settings and installing work as usual, with the same update back at Ready. Scheduling or cancelling with an uncertain result is a hold, also after the 60-second limit; no other action or error ends it, and HQ settles it at its next start. A damaged download goes back to Available and is fetched afresh. A check that could not run or finish, for example because a developer tool is missing, keeps the download at Ready and says so (“Your download was kept. Try again.”). A new download that could not be checked is removed (“Download it again.”) |
| Unconfirmed request result | Further actions wait for Refresh update status or a fresh native status notification; no mutation is retried automatically |
| Unsupported installation | Installed identity and reason remain visible; action buttons stay visible but unavailable (`aria-disabled`) and each names its reason on hover and keyboard focus; the two preference checkboxes are `aria-disabled` (never native `disabled`), show off, stay focusable, ignore the click, name their reason on hover and keyboard focus and say it in words under the setting ("Updates aren’t available for this installation. This setting is off and can’t be changed here. Use an HQ build that supports updates.") |
| Missing bridge | Explicit browser/development unavailable state; no fake version or install controls |

Action buttons that cannot run (no status yet, unconfirmed result, another action in flight, unsupported installation) stay visible and focusable with a one-line reason linked by `aria-describedby`; activating them does nothing. A busy button keeps its width, shows a busy label and `aria-busy`. A successful action ends in a toast that auto-dismisses after 4 seconds. A failure is one surface, the inline `InlineNotice` at the top of the panel: it stays until the next action, says what the host reported, and offers Retry only for a check (a download, install or preference change is never retried automatically); a lost result is the unconfirmed notice with Refresh update status. No toast repeats either. Loading shows skeleton rows. While a preference saves, its checkbox is unavailable with the reason "Saving…".

Automatic checks and background downloads are separate visible preferences. Each change sends the complete preference pair and keeps the host-confirmed values. A download never grants installation consent. The view exposes no feed URL, filesystem path, shell command, provider control, quit or restart action. Before scheduling, it explains that an ad-hoc signed macOS update may prompt for Keychain access again; it does not promise credential continuity.

## Layout and shared consumers

The view reuses the Settings page, grouped category navigation, scroll owner, 720px content limit and the Settings building blocks in [`settings/parts.tsx`](../../apps/desktop/src/settings/parts.tsx) (`SettingsHeading`, `Panel`, `Row`, `ActionButton`), the `@hq/ui` feedback primitives (`InlineNotice`, `Skeleton`, toasts) and `--hq-*` typography/color tokens. Shared Settings styles ([`settings.css`](../../apps/desktop/src/settings/settings.css)) also serve the data-source categories and [Appearance](settings-appearance.md). No shared component or token changes are part of this view.

[`updates.css`](../../apps/desktop/src/settings/updates.css) keeps long source revisions inside their metadata column, wraps actions and preserves the parent-owned gutters. Metadata labels stack below a 360px content width. The desktop [Settings shell](settings-data-sources.md#shell) now uses one scrollable category row. Historical browser inspection covered 1280×800 and 760×800 CSS viewports without page-level horizontal overflow; text-spacing and enlarged-text reflow remain unverified.

## Reproduction and cleanup

From the repository root with the committed dependencies installed, the focused synthetic checks are:

```sh
npx vitest run --project dom apps/desktop/src/settings/Updates.test.tsx apps/desktop/src/ServiceSettings.test.tsx
npx vitest run --project node apps/desktop/src/settings
```

The modules are included by the existing `dom` Vitest project, the `hq-updates-ui` affected-check group and the broader `hq-root-build` group. They use in-memory typed ports, deferred promises and status notifications. React cleanup unmounts each view and restores any test-owned window bridge; no account, profile, package cache, filesystem scratch or network connection is used by these fixtures.

For the real browser fallback, start the repository's renderer script from the root in an owned session:

```sh
npm run dev:web -- --host 127.0.0.1 --port 5173 --strictPort
```

After Vite reports ready, use an isolated empty browser context at its reported URL. Open Rail → Settings → Updates and expect the missing-bridge state. Return to Appearance and Data sources, then close Settings. Stop only the server and browser context created for this check. Do not clear an existing browser profile or shared storage. This recipe cannot exercise the native update bridge.

For the synthetic candidate journey, the tests begin with an available candidate, invoke Download update with its exact ID, emit progress, cancel, then separately begin from a verified ready candidate and schedule/cancel next-launch installation. A replacement candidate rejects stale consent until another explicit selection. The tests also cover failed status reads, rejected preferences, recovery holds, late responses, bridge replacement and subscription cleanup, the unavailable-action reasons (reachable by keyboard focus, activation ignored) and the outcomes (success toast; failed check with Retry, failed download without Retry and lost result with Refresh, each as one inline notice and no toast).

## Evidence boundaries

Source discovery is complete for the category and the listed entry points. The two paragraphs below record the October 22, 2026 evidence for the **earlier** presentation of this view (13 focused tests); the November 3, 2026 redesign restyled the view, replaced native `disabled` buttons with reasoned `aria-disabled` ones and added toasts, so that evidence documents history, not the current markup. The redesigned view has 17 focused tests; its renderer captures are in the after-20261103 evidence index (`docs/design/settings/evidence/after-20261103/README.md`, not present in this repository: capture trees were excluded) (synthetic harness port, not the native bridge).

October 22, 2026 evidence for the earlier presentation: the 13 focused Updates tests passed, with the integration owner's exact source and command evidence in the work record. An isolated incognito T3 Browser tab displayed the missing-bridge state, then exercised an injected in-memory port through available → ready → scheduled → ready. Download and scheduling each received the displayed candidate ID once; cancellation returned the ready state. Captures were visually inspected in the light system appearance at both viewport sizes above. The temporary Vite process exited and the owned tab was closed.

Browser evidence used a dirty candidate based on `3b5b636a672627f103334b2b7a0ea588e4bbf384`. `Updates.tsx` SHA-256 was `de32021dfe187fd089e62063b6adc4b6983a57253a708b4033b6cc5e277ff356`; the browser and server returned identical raw-module bytes with SHA-256 `ce3f46b6f3a3f9199cb60d598ee88f9b2d2accd7d733e4b73ac40e3a3a2bdfff`. This establishes the inspected view's source correspondence, not a packaged-build attestation. Screenshot scaling was not independently measured.

Keyboard and text-enlargement/reflow checks, installed Electron navigation, macOS package verification, next-launch activation, native recovery and Keychain behavior remain **unverified** here. Browser state used a synthetic port and did not test real downloads, persistence, installation or a private profile. The native package harness is separate from this renderer evidence.

## Recovery checkpoint, 2026-11-12

The SET-V recovery composes the retained accepted redesign onto shell source `367cfb2159b85927bd04720c57d809e0970640ed`. All results and capture descriptions above are historical. No builds, tests, app launches or captures ran for this candidate. Layout, gutters, narrow states, text stress, keyboard, accessibility, reduced motion, light/dark/system, native behavior and gallery completion remain **unverified** at this head. Historical capture trees were deliberately excluded; no presentation was exported.
