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
