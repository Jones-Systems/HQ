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
