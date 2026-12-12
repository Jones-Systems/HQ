# Quit with an unsaved edit in Studio

This manual journey uses the [Studio board fixture and native driver](../studio-board/README.md)
at 1440 × 900 in light mode. Follow the [native prerequisites](../README.md).
Use Node 24.19.0, the pinned Electron executable and a fresh desktop build in
a clean HQ task checkout. Run serially after host admission. Set `HEAD_SHA`
to the full built commit and `EVIDENCE_PARENT` to an existing, private,
owner-only directory at a canonical absolute path outside the checkout.

## Unsent Request (default)

~~~sh
node tests/acceptance/studio-close/run.mjs --run "$HEAD_SHA" "$EVIDENCE_PARENT"
~~~

The board journey creates a private Request from a saved Tideline comment.
The driver replaces **What should change** with one renderer input and issues
its usual Electron `Browser.close` while the field has focus. Passive observers
time the trusted input and the product's veto against the 400 ms autosave delay.
The first Quit may time out waiting for the close command or waiting for the
process to exit. Neither timeout proves a veto. Only a prevented native unload,
the visible **Close HQ again** instruction, the same live renderer and an
exact saved readback permit one more Quit. An unresolved close fails the run.
A direct exit still gets a restart check, but cannot qualify the veto path.

Inspect `report.json` for `close`, `before`, `afterVeto`, `reopened` and
`afterOpen`. The same draft must advance once, retain the exact text and
source, and stay unassigned and unsent. The review stream, outbox and
receipts must stay empty with no configured services or destination.
This covers the unpackaged driver path, excluding OS menu interaction,
force quit and crashes.

## Saved Annotation

~~~sh
node tests/acceptance/studio-close/run.mjs --run "$HEAD_SHA" "$EVIDENCE_PARENT" --annotation
~~~

This separate run sets up the same isolated Tideline board. It opens
**Annotate** on Crossings, uses **M** and **Enter** to place mark A at the
center of the capture and waits for **Use pier A** to save. With the note
still focused, it types **2** and immediately asks Electron to quit.

In the `hq.studio-close-annotation/v1` report, check `close.input` and
`close.event`. The trusted keystroke must produce **Use pier A2** and a
trusted, prevented unload must follow in under 350 ms. The original renderer
must show **Screen comments saved** with the instruction **Close HQ again
when all drafts are ready.** The runner reads the document as soon as it
observes this notice and records it in `close.confirmation` with the elapsed
time since the unload attempt. It checks the saved edit again before one
explicit retry. A timeout alone or a direct exit fails the guard check.

Compare `before.marks` with `afterVeto.marks`. The document must advance
one revision and change only the note. The entire record must match in
`reopened` and `afterOpen`. Check the reopened editor, source details and
decoded image hashes against the same capture. Requests, outbox and
receipts must remain empty with no configured services or destination.

## Evidence and cleanup

The three-minute journey deadline and interrupts stop further steps.
Cleanup closes owned resources and removes the disposable profile. Keep the
printed evidence directory private. Require exit zero, a passed report,
matching build digests, successful cleanup and a complete `.closure.json`.
