# HQ project workflow integration

<!-- codex-section:begin id="worknote.hq-studio#ctx.artifact-header.001" -->
Artifact Type: work-note
Artifact ID: worknote.hq-studio
Purpose: Track the recovery and verification of the project workflow.
Governing artifact: spec.hq-studio
Continuity owner: HQ integration
Consumers: HQ implementers and reviewers
Authority effect: none
<!-- codex-section:end id="worknote.hq-studio#ctx.artifact-header.001" -->

<!-- codex-section:begin id="worknote.hq-studio#ctx.evidence.001" -->
## Source recovery

The [project workflow](../engineering-specs/hq-studio.md) starts from
`15499c38`. The five earlier candidates have different branch points. The
combined source at `0eb8d953` retains the corrected surface inventory from
#260, shared controls from #262, shell work from #263, Design review work
from #264 and timed scheduling from #261. It preserves the later Wiki startup
and Design discovery changes on the base. Checks on the individual heads do
not qualify this composition.

A project gallery with a continuous workspace was preferred to a cross-project
screen browser or an empty canvas as the entry point. A new user may have
enrolled sources and no saved project. Selecting the example from the count
of saved projects would hide those sources. An optional sample also avoids a
registry read on the critical path to the first render.

Private coordination registration was unavailable. No private records,
credentials or operational configuration belong in this checkout. Existing
review and activation boundaries remain in effect.
<!-- codex-section:end id="worknote.hq-studio#ctx.evidence.001" -->

<!-- codex-section:begin id="worknote.hq-studio#test.baseline.001" -->
## Native checkpoints

The isolated Electron run at `0eb8d953` visited nine surfaces in light and
dark at 1440 × 900 and 760 × 560. All five example checkout steps played.
The narrow board clipped after fitting, Compare repeated version labels and
cropped a preview, Wiki search text overlapped, and Projects mixed example
and durable storage language. These are retest targets on the combined UI.

At `54514840` the desktop build, typecheck and 44 targeted checks passed.
Two isolated Electron journeys exercised the screen-folder host after
provisioning a synthetic selection. Both saved two PNGs, reopened the
project, added one version on a changed refresh and none on an unchanged
refresh. The original bytes and decoded pixels survived another restart.
This covers host behavior after selection. The native folder chooser and
later changes to the shell, navigation and review still need their own
evidence. No production credentials or external messages were used.

At `4d9461e6`, a real desktop trial exposed two independent problems. A
hidden duplicate control fooled the board driver. The first gesture to
open a saved website remounted Projects and cancelled its own selection
before any request was made. The driver now addresses the visible control
and the website opens in the active project without a redundant transition.
A second planning trial at `f7dca6de` found that a help row moved the time
button while the pointer was down. Preserving the row's footprint lets the
original gesture complete.

At `bc08b31e` a fresh build and typecheck passed. In isolated Electron
profiles using synthetic data, the original board journey passed at both
window sizes in both themes. It exercised placement, editing, playback,
comments, unsent drafts, restart, changed content and version pinning.
Planning passed the original check including schedule, move, resize, Wiki
return and a Social draft. The local service used Python 3.13.17 for this
trial. All five inspiration groups passed. At narrow widths, stacked
notifications still covered part of the schedule.

All four unmodified live trials at that revision stopped at the window
visibility assertion. The host reported an occluded window. A private
diagnostic that kept only the synthetic guest active exercised the site,
capture, annotation, draft and restart. It also exposed an obsolete expected
capture identity in the harness. Paired captures include the destination
project. The check now uses that project without accepting either identity
interchangeably. These trials do not qualify unobscured native visibility.

At 4e9e4446 the board editing trials passed at both widths, including
grouping, undo, hotspot adjustment and restart. The renderer decoded PNG,
JPEG and WebP in the drop trial. The physical file chooser and OS drag
were outside the fixture. The planning trials passed at both widths.

At 228623ac, normal builds failed on an unknown-value narrowing error in
the private draft reader. A diagnostic build still allowed both widths
to exercise review creation in Work, scheduling and the two returns to
the original Design request. A separate diagnostic exposed an Undo
button overlapping Save visual edit at the narrow width. The project
inspiration test found a hidden header duplicate. Its visible-header
variant passed the eight groups. These observations need confirmation
against a build that passes type checking.

At bdc78268 the checked project inspiration journey passed all eight
groups. At 4b1f957a the desktop build and Design type check passed.
The checked desktop trials covered ordinary and rotating releases,
closing during a draft save, both sizes of visual editing and scheduling
a review in Work, and wide flow authoring. Separate hit tests found the
visual edit Save button clear of Undo at both sizes. A synthetic Planner
used Python 3.13.17. The narrow authoring trial stopped when Remove
screen overlapped Set as start. The driver refused the wrong hit twice.
The next layout gives those actions separate rows and checks their full
set of hit targets. A separate two-window fixture incorrectly continued
to reject a manual refresh. After bounding the injected conflict, all
seven applicable source checks passed at 986d1296. Native and packaging
jobs that did not run supply no additional evidence.

The baseline timing probe at `986d1296` measured a median of 320 ms from
a first click to a usable control across five destinations. At `a2d91e4b`
it measured 51 ms and all 74 layout views settled. The detailed Compare
trial checked both directions of a swap, panning and the keyboard handles.
The updated child-directory identity exposed an outdated expectation in
the authoring and board fixtures. The checked journeys stopped there.

At `9f48ba51` all 110 focused tests and eight board and authoring runs
passed across light 1440 × 900 and dark 760 × 560. The review trial
checked the annotated screen, scheduled one card in a synthetic Planner
and returned to the original request. The Planner used Python 3.13.17.
The click median measured 65 ms for a first visit and 19 ms on return,
compared with 16 ms for a return on the baseline. These are driver
measurements of control readiness, not displayed-frame timings.
Two narrow Save hit points landed on the previous confirmation. Both
update trials stopped on an outdated offline label. Separate diagnostic
drivers checked that the paused subscription kept its destination and
saved versions. The updated driver now requires that evidence.

At `6cbd8dce` all seven applicable PR checks passed. In isolated Linux
Electron, 615 focused tests passed without skips. Standard and rotating
updates, both sizes of flow authoring and all 74 layout views completed.
Direct editing reached the nested editor, but the metadata check omitted
the review selector. Supplying it in a separate diagnostic passed all 13
steps at each width. The checked driver retains all five identity fields.

On macOS at `6cbd8dce`, both update and flow creation trials passed.
The narrow scheduled card still lost six of 17 sampled points to a
confirmation. At `4313e78c`, checked direct editing and flow creation
passed at both sizes on Linux. In that run the notification intercepted
one Edit time point and three Plan for points. The receipt test read
a packet before the deferred view finished opening. Waiting for the
original action to settle kept the exact packet assertions intact.

At `358b07da` the four size and theme combinations on macOS passed
324 schedule and confirmation hit checks. Both authoring runs passed
all 72 footer targets and 16 saved link transitions. Direct edits survived
restart at both sizes and the 15 planning steps passed. On Linux the two
review runs passed 162 hit checks and 3,442 distinct tests passed. A
stylesheet import had changed a file tracked for storage compatibility.
Loading it alongside the shell styles restored the reviewed source and
all seven required checks passed at `1420ab35`.

Separate narrow diagnostics found expanded notification history over the
scheduled card, clipped confirmation text at twice the label size and
a transient notification over the playback explanation. Check focus with
F8, readable status and controls in both history states, preservation of
a manual scroll and clearance around the saved screen description. Also
check the full replacement identifier by keyboard and confirm that dropping
a source link requires a separate save.

At `698ac711` the Mac build passed the References typecheck, 49 focused
interaction tests and 15 map checks. Two review trials passed 38 steps
and 162 hit checks. Both walkthrough trials passed 30 steps and 72 footer
checks. Expanded history stayed clear at normal size. A diagnostic found
the saved card could scroll out of view after closing history and doubling
text. At `c0eda151`, a Linux run showed part of Plan for… below the pane.
Check the enlarged card before the driver scrolls it. A narrow replacement
also needed a manual scroll to see the full version identifier.

At `9aaddf94`, the Mac build and 129 focused tests passed. In the real
window, immediate Quit was prevented within 2.8 ms for a saved screen
annotation and 3.0 ms for a Request. Both saved the last edit, closed on
the next attempt and restored the exact record on restart. Neither sent
a request. Both update trials and both review sizes passed. The synthetic
Planner used Python 3.13.17. The Inbox confirmation still covered the
card footer. Subsequent changes measure that clearance independently
of the schedule and verify the controls while the notice remains visible.

Source review on `c0eda151` found two ways to starve a subscription,
including a stale read taking another project’s turn. By `9aaddf94`,
connected collections had priority across folders and a retry preserved
the next turn. The review also found immediate Quit could lose local
text. The close checks above cover saved annotations and Requests.
At `e2b32261` inspection found three further cases to exercise. Close
during an unfinished visual edit, reconcile after another window revises
and freezes, and interrupt Revise while a competing editor saves. Keep
all three open until their own checks pass. The creation race requires
one winning draft even when both clients propose identical bytes.

At `e0be519b` the desktop build and three Mac typechecks passed. Two
review trials hit all 162 sampled week controls. Two walkthrough trials
showed the full replacement ID and the project Inspiration journey passed
all eight groups. Of 240 focused cases, the two-creator reservation test
failed after the winning write. Its transport double returned no event
history. The desktop and Linux diagnostics both passed with an explicit
empty review stream. Check the committed response and the winning
request identity again on the combined source.

At `57886b29` the visual editor protects a pending edit on Quit. A new
close trial enters a last character, requests Quit, verifies the veto
and checks for zero automatic writes. It then saves explicitly and checks
the exact mark after restart. The request store checks earlier continuation
identities. It binds each new Revise operation to the digest and revision
of the reviewed input. A changed draft survives an interrupted write.
Verify that the export reads no private input records and that a competing
editor can inspect both versions and close after a deliberate choice.

At `1abeda2a` four Linux scheduling trials showed at least 20 CSS pixels
of clearance between the creation notice and Card details actions. The
reservation race passed. Three map checks failed because the two recovery
field names were assembled dynamically. The full labels were restored
in `b88c66d2` without weakening the inventory check.

A second review at `febcc680` found two blocking cases. Retiring a page
after a Quit veto unmounted its region editor (P0). The open mockup now
lives above the capture and session conditions. Check the original
region, copyable text, repeated vetoes and an explicit discard after a
generation change. An overlapping Freeze and Revise could strand a
read-only conflict (P1). Exercise this separately from sequential edits.
The input digest resolved the reviewed-text substitution case. A legacy
revision reconstructed with a later clock may open read-only (P2).
Retain its bytes and defer changes to historic identity checks.

At `febcc680`, the Mac build, three typechecks, 301 focused tests and
seven desktop journeys passed. A trusted Quit was paused 3.2 ms after
the last visual character. There were no automatic writes, one explicit
Save and an exact restart match. Both sizes passed review and visual
editing. All 162 scheduled-card hits landed. The Archive footer needed
scrolling. The synthetic Planner used Python 3.13.17. This saved-screen
test does not simulate a changing live page.

At `10fd32d0`, a competing revision must match the exact continuation,
its input digest and the next storage revision. Choosing the saved copy
checks history again without retrying a write. The frozen packet and
competing revision remain intact and read-only. Exercise both the
independent-client store and the mounted Quit and remount cases.

Review at `5e11faf0` confirmed that the live visual comment stays
available after a page change. Two freeze races still blocked Quit
(P1). A reviser could keep typing in a cached editor, and either person
could start from an earlier revision. At `1992f0a4`, verify both roles
from each starting point. Changing the review history or the saved
document must invalidate a discard choice. Check exact bytes, copy,
remount, final Quit and zero recovery writes.

At `a52e901e` the Linux build, 1,441 tests and seven desktop journeys
passed. The changing-page regression failed before the fix and passed
after it. Playback details could sit behind a flow notification (P2).

At `5e11faf0`, the Mac build, 363 focused tests and seven desktop
journeys passed. Both walkthrough editors passed all 72 footer probes.
The saved reference and placement actions passed 36 probes while both
notices were present. Review and return passed at both sizes, including
all 162 scheduled-card probes. The visual editor prevented Quit 3.8 ms
after typing. It wrote nothing until Save, then reopened the exact text.
The synthetic Planner used Python 3.13.17. Some compact numeric fields
needed scrolling while the save notice was visible.

Review at `05a1ba8b` confirmed recovery for the two original editors
and exposed two more races (P1). A successful Revise can lose its
receipt. A second conditional save can finish during comparison. At
`77ec1fb3`, reconstruct the checked revision separately from any later
edits and recheck the full saved version before a reviewed discard.
Test a lost receipt, a real intervening save and refusal of mismatched
source, timestamp or edit history. Never replay either operation.

At `8302e7bf`, 1,268 Linux tests, the build and three desktop journeys
passed. The lost-reply and intervening-save cases failed individually on
`05a1ba8b` and passed after the repair. Both editors can compare the new
saved version. Choosing stale evidence keeps the local text. Neither
recovery writes to storage or sends a request. A separate review confirmed
both cases in source. These checks used two file-store clients and
mounted UI. Concurrent native windows and immediate Quit from Returned
after a lost reply remain unverified (P2).

On Apple Silicon at `05a1ba8b`, both update modes, Planning, Media and
the two board journeys at both widths passed. The 74-view and 119-view
matrices and both timing invocations failed. All 36 apparent misses were
descendants of closed native disclosures. Chromium retained their boxes
while reporting them hidden. Opening Playback details exposed a separate
interaction problem. The Restart hint obscured the summary, and closing
with enlarged text left the focused summary below the viewport. Keep
the shortcut inline, bring only the still-focused summary into view and
verify both closed and open states, including pointer hit tests. The
observed click medians of 60 ms on entry and 22 ms on return came from
those failed timing runs. A previous failed import notice could remain
beside a successful import. The media itself persisted.

The separate four-domain checkpoint passed at `8302e7bf`. The
routine failed while looking for Check now in the banner. With that
selector corrected, it expected an offline project in the interactive picker. A diagnostic run targeting
the top bar and the read-only card passed. It also showed that Work
described a restored record as session-only. The updated routine checks
the device notice after restart, the single lookup and the offline
card after a visible reload. It still verifies the original request
bytes, gallery hashes and removal across restart.

At `651dc74e` the Linux routine passed, including the explicit single
lookup and offline read-only card. On Apple Silicon 193 layout views and
300 focus hit tests passed across normal and detailed profiles. The two
timing runs recorded 102 observations. Median time to a usable control
was 54.65 ms on first visit and 16.05 ms on return, compared with 320.05
and 16.45 at `986d1296`. Changes in the driver limit this comparison.
The nested summary focus ring still clipped. An inset outline fixed it
in a separate diagnostic.

At `2f2adaea` six Linux typechecks, 1,801 tests, build, checkpoint,
routine, layout and compact review passed. The focused outline check
passed at both text sizes. On Apple Silicon the selected run reported
14 passes, two holds and six gaps. The native picker and distinct-host
gallery remain held. The trial verified decoded pixels, but restarted
before checking an unavailable folder. The renderer height was 788 px.
The old report incorrectly assumed 900 px.

A second inventory scan could authorize the same digest for a different
project while Design retained the earlier card. Keep inventory scans
separate from Design image reads. Withdraw previews on source invalidation
even when the root stays the same, and reserve each dispatched read's
slot until the transport replies. Check a moved image, a delayed reply,
an unchanged selection, and image disappearance without a restart.

The `207cce95` run caught a nullable generation and a test expecting
two overlapping reads at a limit of one. Check reverse completion with
two slots and prove queuing with one. A separate diagnostic on Apple
Silicon confirmed the visible image disappeared after a failed refresh
in the same renderer. The selected run also reached Work before its
restored card had rendered. Wait for one exact card before opening it.

A folder removal can succeed before the registry write fails. Invalidate
the visible image on settlement, check the current root and never replay
the mutation. Reselecting an alias for the same folder retains the reader
with checks against the new path. Retargeting that alias must fail closed.

A later lookup can reveal that a previously selected folder is no longer
accessible. Check the folder before and after a file read. Only a file
conflict under a still-valid reader is local to one tile. If the reader
is lost, clear that scan's images and ignore stale failures from previous
scans. Keep an identical workspace cover. Each Projects controller has
its own dispatch limit, so unresolved reads may overlap across controllers
when switching projects.

At `07c6a5a3`, 674 Linux checks and 116 Mac checks passed. Two selected
Mac runs each passed 14 rows, with two holds and six gaps. Both displayed
the exact fixture image, withdrew it on Settings refresh, restored it after
a new scan and withdrew it again when that scan failed in the same renderer.
Native folder selection and distinct-host qualification remain held.

At `e83bd98a` the Projects reader handled lost folder access, but a failed
read in Discovery could still leave an image in Projects. Share the loss
handler below the adapter's cancellation boundary. Bind decoded images and
outstanding requests to the scan that authorized them. A failure from a
retired scan cannot clear a new one.

At `e83bd98a`, a Linux check mounted the gallery against a real directory
and retargeted its alias. The next lookup cleared the cached image, a late
reply could not restore it, and the identical saved cover survived. These
checks distinguished the fix from `07c6a5a3`. All 483 repository tests in
that Linux run passed. On Apple Silicon, 129 tests, checkpoint and routine
passed. The selected run had 14 passing rows, two holds and six gaps. Moving
the folder removed its preview on the next lookup without another refresh.
The metadata could still say Fresh after the image disappeared.

At `8af67734`, the enrolled catalog test also exercises loss from Discovery.
A conflict on one file leaves the sibling alone. Losing the reader clears
the Projects tile, keeps an identical saved cover, and rejects the old
reference even after the next scan. All seven required hosted checks passed
with 10,007 test executions and no test skips. Foundation took 232 seconds
(290 including queueing). The Design batch took 142 seconds (210 including
queueing). Both exceeded the two-minute target and stayed below the
390-second limit. Five optional jobs skipped. See the
[acceptance guide](../../tests/acceptance/README.md#selected-t7-scenarios)
for the distinction between measured rows and full qualification.

The integration owner keeps synthetic captures in private evidence.
Only inspected examples move to ignored PR media staging in the task
checkout. Remove the staging copies after upload and reader verification.
Keep the original run reports and image digests separate from publication.
<!-- codex-section:end id="worknote.hq-studio#test.baseline.001" -->

<!-- codex-section:begin id="worknote.hq-studio#choice.request-actions.001" -->
## [Q-001] Draft request actions

How should HQ arrange the draft request editor and its actions so someone starting from a saved screen comment can understand the exact change, privacy and next step at a glance, on both 760×560 and 1440×900?

The editor in `a2d91e4b` matches the two synthetic review captures from
`4b1f957a`. The narrow view spends the top third on navigation and actions.
In both sizes Plan review and Review handoff have separate descriptions
above the editable fields. Freeze is the strongest action below. Keep the
source, mark, privacy, save result, attachment selection, clarifications,
guarded actions, and keyboard and enlarged text access. Leave data,
transport, sender qualification, confirmation and sample behavior intact.

These numbers rank design alternatives. They are not product quality scores.

### Coordinator

1. Review header, 94/100. Keep one compact action bar above the source and draft. Emphasize Review handoff for a connected editable request, keep Plan review beside it and demote standalone local Freeze. A clear safe first step matters when local freeze can leave an unbound packet.
2. Review footer, 82/100. Place the actions after the editor with handoff first, keeping the image and change at the top. The sequence reads naturally but actions can lie below a short window.
3. Request first, 65/100. Keep the current action locations, remove repeated help, and move optional draft fields behind disclosure. This is the smallest change, but leaves the user comparing competing next steps.

### Independent recommendation A

1. Marked screen beside editor, actions directly below — 96/100. Compact the request list at 760 and retain the left rail at 1440. Pair the full version, revision and mark with editable text, privacy and save status. Prioritize eligible Review handoff, keeping local Freeze and Plan review secondary. Sending requires separate confirmation.
2. Draft header with local Freeze primary — 84/100. Place Freeze request beside save status and “Saves a fixed copy here. Nothing is sent.” Keep the marked source and editable change together. Group Review handoff with Destination and Plan review with the saved title. Wrap controls at enlarged type.

### Independent recommendation B

1. Marked screen beside editable draft, inline actions — 96/100. Move the list below when narrow so the original comment, full version and revision stay visible beside edits. Show privacy and save status above. Emphasize “Freeze request · nothing sent” or its blocker beside quieter Review handoff and Plan review.
2. Review handoff in the draft header — 87/100. Pair eligible handoff with private, unsent and save status. Designers can inspect proposed text and destination before committing. Keep Plan review secondary, local Freeze beside attachments and clarifications, and sending separately confirmed.
3. Single-column editor with a compact source strip — 79/100. Place the uncropped marked thumbnail, full version, revision and original comment above the fields. Follow with wrapping actions and visible blockers. One reading and keyboard order accommodates enlarged type, although actions sit lower on short screens.

### Decision

No two primary choices matched. D1 is the handoff header (coordinator 1,
B2), D2 is the handoff footer (coordinator 2, A1). Both have two supporters
and one runner-up. D1 wins the strength tie-break 181 to 178. D3 retains
the existing locations (coordinator 3), D4 separates local freeze in the
header (A2), D5 groups inline actions with local freeze first (B1), and
D6 stacks the image above the fields (B3). Each has only one supporter.

Use D1 with its secondary Work action. Retain the current marked image
beside the text where it fits and keep blockers with their controls.
No coordinator fallback or additional minority mechanism is needed.
<!-- codex-section:end id="worknote.hq-studio#choice.request-actions.001" -->

<!-- codex-section:begin id="worknote.hq-studio#choice.planning-notice.001" -->
## [Q-002] Keep a scheduled card visible

How should a scheduled Work card and its confirmation be presented so people can immediately read and act on the result? Preserve the exact saved change, all Undo choices, durable failures, keyboard and pointer access, screen-reader messages, narrow reflow, both themes and a stable layout. Leave planning behavior, timers, source boundaries and unrelated domains unchanged.

At `9f48ba51` the 760 × 560 dark review trial placed a confirmation and
the earlier actions disclosure over Saturday's saved time and planning
controls. The 1440 × 900 light trial had room beneath the list. The
relevant UI was unchanged at `6cbd8dce`. A successful click through a
passive part of the notification cannot prove the card is readable.

### Coordinator

1. Dedicated status line, 5/5. Let the existing Work status row host the active successful planning notice, its Undo and the earlier-actions disclosure. Hold that row steady as notices arrive or expire and leave persistent failures available in the shared viewport. The card never sits under the confirmation.
2. Move a conflicting confirmation, 4/5. Place a routine notice at the nearest clear edge when the changed card would overlap it. One shared viewport retains all existing handlers, but its position can vary with the selected day.
3. Reserve a footer, 3/5. A compact row under the plan keeps both actions and cards visible if the schedule scrolls. The lost height hurts a short week view.

### Independent recommendation A

1. **Reserved Weekly plan confirmation strip — 5/5.** Keep the full saved time, date kind and Plan for… accessible on the card. Reserve a stable strip outside the scrolling days for the exact saved change, planning-only message, Undo, dismissal and earlier notifications. Wrap at narrow widths and keep the saved card visible. Preserve existing timers, persistent failures, focus, shortcuts and announcements in both themes.

2. **Measured notification clearance — 4/5.** Retain the shared notification stack. When it would obscure the saved card, provide enough trailing scroll space to reveal the entire card above the stack, including the disclosure. Preserve the reading position when notifications expire. This limits changes to Weekly plan, though expanded stacks and enlarged text make positioning more complex.

### Independent recommendation B

1. **Reserved planning status row — 5/5.** Keep the card’s title, date kind, full saved time and Plan for… immediately visible, wrapping controls beneath the title when narrow. Reserve a stable row below the week toolbar for the exact saved change, planning-only message, Undo and earlier notifications. Keep failures visible and preserve existing keyboard shortcuts, announcements, timers and focus behavior. This keeps confirmation and action accessible without covering or shifting cards in either theme.

2. **Card-local confirmation — 4/5.** Show a saved indicator and matching Undo beside the affected card’s schedule, using reserved space. Keep earlier actions, off-screen results and persistent failures accessible through the Work notification area. This strengthens the connection between change and confirmation but requires careful handling when cards move or leave the visible week.

### Decision

All three primary recommendations use a reserved row outside the scrolling
days (D1). Its location within the header can follow the existing space for
status. Keep the date, time and controls readable on the card. The remaining
directions each had one supporter. D2 moves the notice (coordinator 2), D3
reserves a footer (coordinator 3), D4 scrolls past the stack (A2), and D5
puts the confirmation on the card (B2). The primary majority decides the
choice without a strength calculation, fallback or minority addition.
<!-- codex-section:end id="worknote.hq-studio#choice.planning-notice.001" -->

<!-- codex-section:begin id="worknote.hq-studio#choice.project-preview.001" -->
## Showing a local preview in Projects

At `651dc74e`, a selected repository's preview reference reaches the tile
but its loader requests a saved workspace blob. Which reader should serve
the tile and how should HQ withdraw it? Keep file access with the existing
catalog host. Preserve saved covers, fake and sample behavior, limits and
priority. Include prefetch and delayed completion across context changes,
even for identical bytes. Keep storage, IPC, eligibility, system chooser
and release decisions outside this choice.

### Coordinator

1. **One scheduler with source-scoped reads — 96/100.** Give the Projects thumbnail loader a separate, optional reader for local catalog entries. Carry source identity and scan scope through requests, keys and prefetch. Check current membership before and after reading. The saved-blob reader stays separate. This keeps one concurrency and memory budget and makes identical bytes safe across origins.
2. **Separate source loader — 82/100.** Let the gallery own a second thumbnail loader bound to a current catalog snapshot. Share the underlying queue or divide the budgets and split prefetch at the gallery boundary. Revoking the loader is straightforward, but reserving capacity and handing off two prefetch sets adds work.

### Independent recommendation A

1. **One bounded loader, two explicit readers — 98/100.** Discovery authorizes current local previews through the existing catalog adapter. Saved covers use workspace blobs exclusively. Key rendering, prefetch, coalescing and retention by origin, opaque host/root/project identity, generation, context epoch and full preview reference. Publish context changes even when rows stay unchanged. On failure, replacement, forget or withdrawal, cancel reads, evict affected images and reject late results after verification. Preserve gallery limits, visible priority, SHA-256, media and size checks, fake and sample behavior.

2. **Separate reader facades over shared scheduling — 84/100.** Give catalog previews a disposable scope while retaining workspace thumbnails independently. This simplifies withdrawal but requires careful coordination of shared budgets, priority and cancellation.

### Independent recommendation B

1. **One scheduler, scoped thumbnail requests — 97/100.** Inject a desktop catalog reader backed by the existing local adapter and main-process checks. Keep saved covers on workspace storage. Key visible reads, prefetch, retention and rendering by origin, opaque host/root/project identities, generation, context epoch and full preview reference. On refresh failure, root change or context withdrawal, immediately invalidate affected images, cancel reads and reject late results, even for identical digests. Preserve existing limits, priority, verification, fake and sample behavior.

2. **Separate catalog loader with shared budgets — 84/100.** Recreate the catalog loader for each authorized scope and discard its frames and subscriptions on withdrawal. This simplifies isolation but requires coordination across loaders to preserve aggregate concurrency, retention and visible-first scheduling.

### Decision

All three first choices use the same bounded scheduler with different
readers and scoped keys (D1). All three second choices isolate the source
loader or its facade and coordinate the budgets separately (D2).
The primary majority selects D1. No strength calculation, fallback or
minority addition is needed.
<!-- codex-section:end id="worknote.hq-studio#choice.project-preview.001" -->
