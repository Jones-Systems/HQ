# Live website to private change request

An opt-in, unpackaged macOS Electron journey for a serialized verifier. Use a
graphical login, Node 24.19.0, the pinned Electron binary and a fresh desktop
build from the exact clean candidate. Follow [acceptance admission](../README.md)
and the [dev-preview prerequisites](../../../docs/dev-preview.md). The runner
never installs or builds. Run it alone from the checkout root, with no other
dev-preview session, outside any already locked storage invocation.

Set `CANDIDATE_SHA` to the intended full commit and `PRIVATE_EVIDENCE_PARENT`
to an absolute, canonical, dedicated directory outside the checkout. An existing
parent must be private and owned (0700). An absent one is created after admission.

```sh
node tests/acceptance/studio-live/run.mjs --run --head "$CANDIDATE_SHA" --evidence "$PRIVATE_EVIDENCE_PARENT" --width 1440 --theme light
```

Choose `--width 760` (760×560) or `--width 1440` (1440×900) and `--theme light`
or `--theme dark`. Each invocation runs one combination with reduced motion,
resizes the HQ renderer to the other size and back, and starts a fresh private
profile. Run combinations one at a time.

- Create a project, save a loopback website and its content revision, then open
  it separately. Follow links to `/walks`, `/walks/cove` and `#meeting`. Verify
  the fitted frame, 1024×720 logical page, fragment and document continuity.
- Use **Capture** once, then **Review capture → Mark capture → Region**. The
  toolbar's **Comment** would capture again. Check the stored PNG, version
  identity, meeting card and saved coordinates. Save one unsent request and
  open its exact draft in Requests.
- Restart in the same profile, reopen the project and its saved version, then
  compare the image bytes, decoded pixels, annotation, revision and draft.
  The site must receive only the expected credential-free local GETs.

The fixture alone supplies the website. The runner accepts no URL, credentials
or user profile. It checks disconnected services, the live-send hold, empty
delivery records and the absence of any frozen packet or send. Inputs go through
the UI. Readbacks never create records, activate a destination or override a
production gate. These checks cover observed app and fixture effects, without
system-wide network monitoring.

The printed private run directory contains timed steps, frame and failure
diagnostics, numbered renderer screenshots and, after a verified capture,
`website-capture.png` from HQ's blob store. Renderer screenshots exclude native
child views and OS chrome. Require exit 0, `report.json` outcome `passed` **and**
`.closure.json` status `complete`. A visible product refusal is reported as
`blocked` with the step and reason. Any failure or incomplete evidence stops
qualification. Inspect the original evidence before any rerun.

Cleanup closes owned Electron processes, debugger connections and the fixture,
then checks scratch removal, source and build inventory. SIGINT and SIGTERM
request cleanup at the next checkpoint. Host loss or SIGKILL requires explicit
recovery of that run. Retained evidence is never swept by this driver.
