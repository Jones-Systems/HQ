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
or `--theme dark`. Each invocation starts a fresh private profile, uses reduced
motion and resizes the actual BrowserWindow content to the other size and back.
Use a 1× display with room for the larger window including its title bar.
Keep the test window visible, unobscured and focused in an unlocked session.
Run combinations one at a time.

The test entry point imports the built desktop main module. It uses the
runner's inherited pipes to size and observe just that window, centering it
if necessary. Only media preferences are emulated on the HQ renderer. The
guest keeps the product's logical viewport. At each page, fragment and resize,
the runner matches the renderer and guest debugger target IDs to the window
and its single attached WebContentsView. It checks the native bounds against
both the fitted frame and the content area before and after two visible guest
animation frames. The report retains these observations under `native` and
`frames`. This does not measure the OS composite or physical pointer input.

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

## Occlusion diagnostic only

For a separately authorized diagnostic, add `--diagnose-occlusion` to the same
command and use a separate evidence parent. It requires Electron to report a
locked session and the isolated fixture to start hidden in a visible, unfocused
window. Only then can the driver turn off background throttling once for that
fixture's WebContents. The shell's throttling setting must stay enabled.
The runner makes no OS settings changes.
The guest must render, navigate and close. The same capture, draft, isolation
and restart assertions still apply. A completed diagnostic records mode
`occlusion-diagnostic-only`, outcome `diagnostic-only`, exit 1 and closure
status `failed`. It can never qualify. Missing preconditions stop the run.
The normal run never switches to this mode.

## Verification and cleanup

The portable regression tests run with
`node --test tests/acceptance/studio-live/native-window.test.mjs`. They use
in-memory streams and synthetic bounds. Native acceptance requires the app run.

Cleanup closes owned Electron processes, debugger connections and the fixture,
then checks scratch removal, source and build inventory. SIGINT and SIGTERM
request cleanup at the next checkpoint. Host loss or SIGKILL requires explicit
recovery of that run. Retained evidence is never swept by this driver.
