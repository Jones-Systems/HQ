# Studio board native smoke

Opt in from a clean HQ checkout with a fresh desktop build, Node 24.19.0
and the pinned Electron executable already present. Use the
[native acceptance prerequisites](../README.md) for a macOS GUI session or
Linux with Xvfb and bubblewrap. Nothing is installed or built by the runner.

```sh
node tests/acceptance/studio-board/run.mjs --evidence "$HOME/hq-evidence/studio-board" --size 1440x900 --theme light
```

Use a dedicated absolute path outside the checkout, with real, privately
owned directories. Run serially. Each invocation gets a unique evidence
directory and fresh profile. For the full matrix run both `1440x900` and
`760x560` with each of `light` and `dark`. Defaults are wide and light.
Sizes describe the renderer viewport in CSS pixels at scale 1. The runner
emulates system appearance and reduced motion.

1. Start empty. Draw two fictional ferry screens locally and publish
   `tideline-r1` through the Studio build producer. While HQ is closed,
   provision only its temporary folder selection. Native picker interaction
   is outside this smoke. No real source, service config or login is used.
2. Add & sync Tideline. Place each saved version from Projects. Move, resize
   and rename the second frame, then check Fit all against both saved frames.
3. Play from the second frame, restart playback, advance and save the named
   flow. Comment on the midday sailing and inspect the local unsent request.
4. Quit and reopen the same profile. Check the board and all saved documents.
   Publish the changed timetable as `tideline-r2`. Refresh twice. Expect one
   new version, no duplicates and the original flow, pixels and comment intact.

The runner uses the acceptance CDP connection for mouse and keyboard input
and the read-only operations of the desktop bridges for verification. It
never freezes or sends a request. This exercises static capture playback.

Require exit zero, `report.json` with `outcome` equal to `passed`, successful
cleanup, matching build digests and a `.closure.json` status of `complete`.
Review the numbered screenshots, original `source-*.png` images, decoded
pixel hashes, step timings, saved records and fit measurements in the printed
directory. Build freshness uses source timestamps. Retain build provenance
separately. A refused storage check, missing evidence or incomplete cleanup
cannot qualify a run. The three-minute journey deadline and interrupts stop
further steps. The runtime closes its own resources and removes only its
disposable run directory. Keep evidence private.

## Detailed editing journey

Run this separately under the same prerequisites and evidence rules. Omit
`--edit` for the original 15-step smoke, including comments and refresh.

```sh
node tests/acceptance/studio-board/run.mjs --edit --evidence "$HOME/hq-evidence/studio-board" --size 1440x900 --theme light
```

After placing the two synthetic captures, the runner box-selects both frames,
groups them in an artboard, waits for the save and clicks **Undo**. It checks
the restored arrangement against the original. It then saves the walkthrough,
links Harbor to Crossings over the sun, reopens the same hotspot and redraws
it over **See crossings**. Both saves must change only the named flow.

The player must register a miss on the sun and stay on Harbor. A pointer click
on **See crossings** must follow the saved link to the Crossings capture.
After restarting HQ, the runner compares the stored documents and revisions,
checks the reopened board and repeats both clicks on the pinned pixels.

For this run look for `hq.studio-board-edit/v1` in `report.json`. Compare
`grouped` with the restored board in `saved`, and the first hotspot in
`created` with its adjusted rectangle in `saved.flows`. Check `play` and
`replay` for both pointer positions and the `entered`, `navigated` history.
Review the numbered editor, miss, destination and reopened board screenshots.
