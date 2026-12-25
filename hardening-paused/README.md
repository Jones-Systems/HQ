# Saved hardening evidence (paused, unfinished)

Start with [`../HARDENING-STATUS.md`](../HARDENING-STATUS.md). Remove this folder before any of this work goes into a pull request.

- `findings/`: what each sub-agent found, with evidence, in its own words.
- `verdicts/`: a second sub-agent's attempt to disprove those findings. The file is named after the area tested.
- `pause-notes/`: where each sub-agent stopped.
- `trial-fixes/`: patches against main `44199ee`. They were tried in scratch copies and are not applied here.
- `scripts/`: reproduction and measuring scripts. Many contain absolute paths from the old machine, need built output, or relied on full source copies that were not kept. Treat them as a record, not as ready to run.
- `briefs/`: the instructions the sub-agents worked to.

In these files `$S` and `scratchpad` mean the old scratch folder, which is not kept. `disproof/` is now `verdicts/`, and `$S/<area>/` is now `scripts/<area>/`. `/home/user/hq-wt/<area>` was that sub-agent's working copy; its tests are at their normal paths on this branch.
