# host findings

1. Effort value: xhigh

Worktree /home/user/hq-wt/host at 44199ee. This file is appended to as work goes on. Only entries under "Proved findings" have evidence.

Order of importance: host-6, host-4, host-2, host-1, host-7, host-8, host-9, host-5, host-3.
Failing tests as a patch: scratchpad/host/failing-tests.patch (they are also uncommitted in the worktree).

## Proved findings

### host-1 (low) Checking the Jones status during a first sign-in ends the "authorizing" state
- Where: apps/desktop/electron/jones-code/host.ts, load() (the line `if (!credential || ...) { state = 'needs-authorization'; return; }` runs before the `state !== 'authorizing'` guard).
- Trigger: no saved credential, `jonesCode.authorize` waiting on the browser, then any other Jones call. From reading: `jonesCode.status` is sent when Settings is mounted again, and by its own "Check status" button (ProjectSources.tsx:294), which is only shown while authorizing.
- Effect: state goes back to needs-authorization, so Settings says to authorize and the "already authorizing" refusal no longer holds: a second authorize starts a second sign-in, and configure is let through.
- Evidence: apps/desktop/electron/jones-code/authorizing.test.ts (uncommitted in the worktree). `TMPDIR=/dev/shm VITEST_MAX_WORKERS=2 node_modules/.bin/vitest run apps/desktop/electron/jones-code/authorizing.test.ts` -> one failure showing both: state "needs-authorization" instead of "authorizing", and 2 sign-ins started instead of 1. That configure is let through is read from the code, not run.
- Counter-argument: the pending authorize still finishes and corrects the state, and the button that started it is locked while Settings stays mounted. So it needs a remount or another window reload.
- Smallest fix: in load(), return early while state is 'authorizing' and no credential is usable. Files: jones-code/host.ts + the test. No open PR touches jones-code/host.ts (#320 changes wire.ts).

### host-2 (low to medium) Any action on a saved Jones destination first asks every other environment over the network
- Where: apps/desktop/electron/jones-code/host.ts, createJonesHost().call(), the `for (const profile of current.profiles)` search: it calls each candidate's `jonesCode.status`, which runs refreshCompatibility() over HTTP, one profile after another, only to learn which profile holds the locator.
- Trigger: two or more signed-in environments, one of them unreachable, then identify, lookup, fence or readEvidence for a destination on a healthy one.
- Effect: the call waits for the unreachable environment (20 s request limit in wire.ts, retried once per 30 s per environment) although the answer is in the local configuration.
- Evidence: apps/desktop/electron/jones-code/locator.test.ts (uncommitted; copy in scratchpad/host/). Run with `TMPDIR=/dev/shm VITEST_MAX_WORKERS=2 node_modules/.bin/vitest run <file>` -> the dead environment received `t3_environment_read` before the lookup reached the right one. The timing in the test uses a mock that never answers; the 20 s figure is read from wire.ts, not measured.
- Counter-argument: the probe result is kept 30 s, so only the first call in each period waits.
- Smallest fix: let the connection host answer "do I hold this locator" from load() and its bindings. Files: jones-code/host.ts + the test. No open PR touches it.

### host-3 (low, speed) Every gallery refresh reads and hashes every PNG again
- Where: apps/desktop/electron/screen-folders.ts scanFolder() (a new StudioBuildLibrary per scan) and studio-builds/index.ts `read` (readTarget + sha256 + CRC for each file). The Design workspace asks on window focus (at most every 30 s) and every 5 min (modules/design/app/compose/design-session.tsx:62-86).
- Evidence: `node scratchpad/host/gallery-bench.mjs <dist-electron> <dir> 250 500000 1` and `... 4`, synthetic PNGs, nothing changed between runs: 250 screens of 0.5 MB 407-437 ms, 250 of 1 MB 648-719 ms, 1,000 of 0.5 MB in 4 folders 1.6-2.1 s, almost all CPU. studio.image waits meanwhile, because list holds the exclusive gate.
- Counter-argument, and it is strong: it runs in the background, the longest main-thread stall was 8 ms, and reading the bytes is what makes the digests trustworthy. A cache would still have to do the path checks, so it would not save all of that time; I did not measure the split.
- Smallest fix: remember digest and size per file by dev/inode/size/mtime/ctime between scans. It needs a guard for files written moments ago, so I would only do it if the lead wants it. No open PR touches these files.

### host-4 (medium to low) The saved project catalog cannot be read while a folder picker is open or an unreachable gallery is being refreshed
- Where: apps/desktop/electron/sources/host.ts, call(): every route except `check` runs inside `exclusive`, so (a) `chooseLocal` holds the queue for as long as the native folder dialog is open, and (b) `refresh` and `enrollGallery` hold it for the whole network read (20 s limit per request).
- Effect: Design's `list` and Settings' `status` do not answer until the dialog closes or the request times out, although the answer is already saved on this device.
- Intent: the comment on check() says "The request runs outside the queue, so an unreachable gallery never delays the saved catalog", and catalog-host.ts takes its own folder choice outside its gate. So this is not deliberate.
- Evidence: apps/desktop/electron/sources/queue.test.ts (uncommitted; copy in scratchpad/host/), first two tests: `list` still waiting after 300 ms in both states. The dialog and the gallery are stand-ins; the 20 s figure is read from the code.
- Counter-argument: opening the picker is a person's own action, usually short, and answering from outside the queue during a refresh would show the reserved "stale" state for a moment.
- Smallest fix: (a) ask for the folder before entering the queue, after the same "is there room" check; (b) let the `refresh` route read the manifest before entering the queue, as check() already does, and pass it on. Leave `list` in the queue. Files: sources/host.ts + the test. No open PR touches it.

### host-5 (low, speed) A gallery's project files are fetched one at a time
- Where: sources/host.ts refresh(), `for (const path of selected) { const part = await body(await request(...)) }`, up to 999 files, inside the queue of host-4. The automatic check runs this whenever a gallery changed.
- Evidence: third test in queue.test.ts, 100 projects at a simulated 50 ms per request: 5.2 s, one request at a time, and `list` waits the same time.
- Counter-argument: real galleries may be small, and the work is in the background.
- Smallest fix: read in small batches, as review.ts does with 4, keeping the total-size check. Same file as host-4.

### host-6 (medium) Live preview never finishes opening when one image, script or frame of the page stalls
- Where: apps/desktop/electron/preview/host.ts, open() `await contents.loadURL(target.href)` and the `navigate` route `await live.view.webContents.loadURL(target.href)`. loadURL answers at the load event, which waits for every subresource. Nothing limits it. The renderer (modules/design/app/compose/interactive-workspace.ts call()/action()) has no limit either and keeps `busy` set, so every other preview action is ignored.
- Trigger: any page with a subresource whose server accepts the request and does not answer.
- Evidence: real Electron 44.9.0 (checksum matches node_modules/electron/checksums.json) on Linux under Xvfb, the built preview host, HQ_QUALIFY_PREVIEW=1, loopback server. `scratchpad/host/probe/preview-probe.mjs`, log out.log: `open /image (hanging image): NO ANSWER after 25003 ms`, `navigate /image: NO ANSWER after 25001 ms`; in the same run `open /redirect`, which ends on a small page with nothing stalled, answered after 157 ms.
- Counter-argument: leaving the section sends deactivate, which does end the pending open (proved in the same log), and a server that closes the connection ends the wait.
- Smallest fix: a limit on the load. When it passes and the document is ready, stop the remaining loads (`contents.stop()`) and go on; otherwise refuse with `load`. Files: preview/host.ts, preview/lifecycle.test.ts. No open PR touches it. Mac is the only platform where the preview is enabled for people; not tried there.

### host-7 (low) A page that sends itself elsewhere right after loading is sometimes refused by the live preview
- Where: preview/host.ts open(): `await contents.loadURL(...)` then `await install(live)`. If the page navigates between the two, the script call never answers, world() gives up after 3 s, and open() closes the preview with `load`.
- Evidence: scratchpad/host/probe/rate-probe.mjs, real Electron 44.9.0 on Linux: a page that sets location.href in a zero timer was refused in 3 of 60 opens, each after 3 s (and in 1 of 5 in two earlier runs). Meta refresh and redirect on load: 0 of 60 each.
- Counter-argument: opening again nearly always works, and the common kinds of redirect are not affected.
- Smallest fix: with host-6, install once more when the page has moved on since the load. Same files.

### host-8 (low, proved by GitHub documentation, not by a run) A development tag release would build and attest, then skip publishing without an error
- Where: .github/workflows/hq-desktop-package.yml, job `publish` (`needs: attest`, an `if` with no status function).
- Trigger: a push of an ordinary `hq-desktop-*` tag, the release route PACKAGING.md:264 describes. `developer-id` is skipped for tags. `attest` still runs because its condition contains `!cancelled()`. `publish` has none, so GitHub adds success(), which counts skipped ancestors, not only the direct need.
- Effect: `publish` is skipped, no release appears and no job fails.
- Evidence: https://github.com/actions/runner/issues/2205 (open, labelled bug) reports this exact graph: a job whose only need succeeded is skipped because an earlier ancestor was skipped. The repository's graph test (tools/updater/packaging/test/package.test.cjs:416-443) evaluates the conditions without that rule and has no case for an ordinary tag, so it cannot notice.
- Documentation, read 2026-12-25:
  - https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax (jobs.<job_id>.needs): "If a job fails or is skipped, all jobs that need it are skipped unless the jobs use a conditional expression that causes the job to continue. If a run contains a series of jobs that need each other, a failure or skip applies to all jobs in the dependency chain from the point of failure or skip onwards."
  - https://docs.github.com/en/actions/reference/workflows-and-actions/expressions (status check functions): "A default status check of success() is applied unless you include one of these functions."
  - Applied here: on a tag `developer-id` is the point of the skip. `attest` continues because its condition has `!cancelled()`. `publish` comes later in the same chain and its condition has no status check function, so it is skipped.
- Not run: that needs a tag push, which is out of bounds. The only non-main push run (39847957245, 2026-10-22, a branch) failed and says nothing about this.
- Reach: a tag must point at the head of work/hq-foundation (release-guard.cjs). That branch exists but is 743 commits behind main (71be7c0, 2026-12-01). Its copy of the workflow has the same job conditions, and a tag push runs that copy, so a fix on main has no effect until the branch moves.
- Counter-argument: the signed route from main is not affected, because there every ancestor succeeds. If only that route will be used, nothing is lost.
- Smallest fix: `!cancelled() && needs.attest.result == 'success' && ...` on `publish`, and a tag case in the test that models skipped ancestors. The workflow is not registered and no open PR touches it; package.test.cjs is changed by #323. It decides when a public release is made, so it is the owner's decision: repair the development tag route, or retire it and correct PACKAGING.md.

### host-9 (low, cannot happen yet) The Jones delivery record can grow until it refuses to be read
- Where: jones-code/storage.ts jsonStore(): read refuses a file above 16 MiB, write has no limit. jones-code/receiver.ts keeps every handoff in full in ledger.json and never removes one.
- Effect: after that every send ends as "unknown" although nothing was sent, and lookups are unavailable, until the file is removed by hand.
- Evidence: `node scratchpad/host/ledger-limit.mjs <dist-electron> /dev/shm`: with 119,000-byte handoffs (the limit is 120,000) `read refused after 141 saved entries, file 16782980 bytes: State oversized`. The send outcome is read from the code, not run.
- Counter-argument: delivery is switched off in this build (both constants in jones-code/status.ts are false), and ordinary handoffs are far smaller.
- Fix: refuse a write that would pass the limit. What to drop from an old record is the owner's decision, so I propose no fix beyond that. storage.ts is shared with the credential, profile, source and folder files.

### Compatibility registry (asked for in the updated brief)
- Not registered, so a fix leaves the value alone: jones-code/host.ts (host-1, host-2), sources/host.ts (host-4, host-5), preview/host.ts (host-6, host-7), studio-builds/index.ts.
- Registered: screen-folders.ts (host-3). A fix for host-3 would change the value. One more reason to leave it.
- host-1 is about the state shown during the Jones sign-in. It changes no permission and no credential handling, but the lead should decide whether it counts as a sign-in change for the owner.

## Suspected and disproved
- HQ stays running after Quit once a preview was used: no. With the preview closed, app.quit() ends the real Electron in about 5 ms (quit-probe.mjs, preview:quit). Only process.exit or app.exit with a window still open hung here, on Linux as root. HQ uses app.exit only when it cannot start.
- A redirect in the page head, a meta refresh or a section-only address breaks open or navigate: no, all answered.
- The main process delays the first window: no. Real Electron, 6 starts each: HQ creates its window after 388-611 ms, a bare Electron finishes loading about:blank after 273-418 ms.
- A failed first read of the preview agent is kept for good (preview/host.ts pinnedBundle): true from reading, but I could not name a realistic way for the read to fail once and then work. Dropped.

## For another area
- /dev/shm holds a large number of hq-producer-test-* folders that I did not create and left alone. Some test run leaves them behind.

## Not covered
- macOS, the only platform where the live preview and the updater are switched on for people. All Electron runs were Linux, Xvfb, as root with --no-sandbox.
- tools/updater and electron/updates were read only where open pull requests leave them alone; I did not run the updater suite. process-inventory.c, the native fixtures and the Swift importer were not read.
- hq-records/** (not used by the running app: capture receipts are switched off) was not reviewed.
- modules reached through the Design host (packages/design-store and modules/design/app/storage) belong to other areas.
- No live Jones, Planner, Social or gallery service was contacted.
