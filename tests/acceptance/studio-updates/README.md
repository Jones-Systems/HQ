# Automatic Studio updates on restart

Run serially from a clean task checkout with Node 24.19.0, a fresh desktop
build of `HEAD_SHA` and the [Studio board prerequisites](../studio-board/README.md).
Keep the desktop visible. Use the full built commit and an existing, dedicated
0700 evidence directory outside the checkout with a canonical absolute path.

```sh
env -i PATH="$PATH" node tests/acceptance/studio-updates/run.mjs --run "$HEAD_SHA" --evidence "$EVIDENCE_PARENT"
```

The runner provisions only the synthetic folder selection in a fresh profile.
It uses **Add & sync** and saves a two-screen walkthrough. After Electron exits,
the fixture publishes the revised Crossings timetable through the
[build producer](../../../docs/design/studio-builds.md). On restart HQ must save
one new version and show the updated count before the driver opens the project.
The driver selects both versions in Compare, restarts with the same builds,
then moves the selected folder offline and replays the original pins.

Run a second time with `--rotate` after the evidence directory. This moves
the first release outside the selected folder while HQ is closed. The new
capture must still arrive automatically. The test compares the original
saved bytes and verifies both the release order and the pinned walkthrough.

Require exit zero, a passing `report.json`, successful cleanup, matching build
digests and a complete `.closure.json` in the printed evidence directory.
The 150-second guard stops further actions at operation boundaries. Cleanup
can take longer. This exercises startup at 1440 × 900 in light mode. Native
folder selection, periodic and focus refresh, and live sources remain untested.
