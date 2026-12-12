# Dropping images into Studio Imports

Run this opt-in journey on a clean, idle task checkout that includes the image
drop feature and this test. Use Node 24.19.0, Git, the locked dependencies and
Electron executable, a fresh desktop build of that revision and a supported
[preview display](../../../docs/dev-preview.md#prerequisites).

From the repository root, set `HEAD_SHA` to the full revision built and
`EVIDENCE_PARENT` to a dedicated, existing, private directory outside the
checkout (canonical absolute path, owned by you, mode 0700). After CPU
admission, run serially. The [acceptance writer](../README.md) handles storage
admission and evidence retention.

```sh
env -i PATH="$PATH" GIT_CONFIG_GLOBAL=/dev/null GIT_OPTIONAL_LOCKS=0 \
  node tests/acceptance/studio-media/run.mjs --run "$HEAD_SHA" "$EVIDENCE_PARENT"
```

The runner launches the built Electron app with a fresh profile, example mode
and Wiki off. It creates a saved project through Projects. The renderer encodes
synthetic images in memory and dispatches DOM drag events with a real
`DataTransfer`. OS drag gestures and the native file chooser remain untested.
The driver uses loopback debugging, no live connections or system settings
changes. Renderer resource entries and fixture ledgers provide limited network
observations.

The test checks for early writes after a blocked drop, a malformed batch and
review. It excludes a draft, applies once, then checks the rights statement,
conversion provenance, original PNG bytes and all three saved versions before
and after restarting Electron. It compares the displayed pixels with the
decoded input files.

Require exit zero, a passing `report.json`, successful cleanup and a complete
`.closure.json` in the printed run directory. Inspect the 1440 × 900 light and
760 × 560 dark captures there. The two-minute guard and interrupt handling
stop work at operation boundaries. In-flight operations and cleanup may take
longer. After a hard stop or failed cleanup, reconcile that run before retrying.
