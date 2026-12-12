# Inspiration in the built desktop app

Run this opt-in journey serially from the root of an idle, clean task checkout.
Use Node 24.19.0, Git, the locked dependencies and Electron executable, and a
fresh `npm run build` of the candidate. Follow the [dev-preview prerequisites](../../../docs/dev-preview.md#prerequisites)
for a graphical macOS session or a supported Linux display sandbox.

Set `HEAD_SHA` to the full revision you built and `EVIDENCE_PARENT` to an existing,
dedicated, owner-only directory (0700, canonical absolute path outside the checkout).
After fresh CPU admission, run directly without a storage wrapper. The
[acceptance writer](../README.md) checks storage and needs 40 GiB available on
each receiving filesystem.

```sh
env -i PATH="$PATH" GIT_CONFIG_GLOBAL=/dev/null GIT_OPTIONAL_LOCKS=0 \
  node tests/acceptance/studio-inspiration/run.mjs --run "$HEAD_SHA" "$EVIDENCE_PARENT"
```

The driver starts Electron in example mode with Wiki off and a fresh private
profile. It uses desktop controls for changes and reads local Design documents
through the preload. It checks the inert bookmark across restart, then opens
the fictional sample and follows a portrait into the Taste queue without
rating it. Renderer resource entries and fixture ledgers give limited network
observations. This journey does not exercise live services or installed builds.

Append `--project` to the command to continue after leaving the sample. The
driver creates two local projects and supplies a generated checkout PNG to
the saved bookmark's file input for each one. It checks the prefilled source,
submits each import, files both images in Review and links each to its own
project. Only the linked screenshot should appear under **Add item → References**.
The first project's placement must retain its exact reference, PNG digest and
decoded pixels after the second import and another restart. Inspect the placed
and restored captures and `report.project` alongside the original evidence.

Immediately after placing **Review order** in Market, the driver measures the
Canvas confirmation and saved reference toast together at 1440 × 900 in light
mode before scrolling, recentering or capturing the board. It checks the same toast
again immediately after the 760 × 560 dark capture, then restores the wide
view. Both notices must remain visible with zero overlap. The driver checks
the center and eight inset points on both **Undo** and **Rate taste** without
activating either button. Inspect the bounds, overlap area and hit
points in `report.project.placementNotices`.

The OS chooser and packet importer are outside this path. The generated images
are authorized for this test. Publication rights must remain unknown. Different
pixels at the same address create a separate reference. The desktop library
offers no unlink or in-place image replacement control, so this journey cannot
verify invalidation of an existing pin. The [provider view test](../../../modules/design/app/compose/test/reference-canvas-view.test.tsx)
covers removal of pixels on restriction and unlink through the library service.

Look in the printed run directory for the PNGs, build inventory, logs and
`report.json`. Require exit zero, a passing report, confirmed cleanup and a
complete `.closure.json`. Inspect the light and dark portrait and Taste shots at
1440 × 900 and 760 × 560 alongside the recorded image digests and geometry.

UI waits allow 8 seconds and Electron startup polls allow 15 seconds each.
The 90-second journey deadline and SIGINT/SIGTERM stop further steps at
operation boundaries. In-flight preview operations and teardown can take longer.
The session closes its children and removes its exact scratch root. After a
hard kill or a cleanup failure, reconcile any remaining run before retrying.
The driver refuses occupied preview scratch and retains each evidence run.
