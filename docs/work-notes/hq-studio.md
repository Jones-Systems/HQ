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
