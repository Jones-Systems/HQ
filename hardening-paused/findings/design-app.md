# design-app findings (written as they are proved)

CLAUDE_EFFORT: xhigh
Worktree: /home/user/hq-wt/design-app, branch cloud/harden-20261225-hq-design-app, at 44199ee. Nothing committed.
Scratch: /tmp/claude-0/s/438329747010/scratchpad/design-app/

Order by severity: 4 and 2 (high), 3 and 6 (medium), 1, 7 and 8 (low). 5 is a duplicate. Failing tests are uncommitted in the worktree; patches are in the scratch folder. No fix has been made.

## Findings

### design-app-1 (low, CI reliability, test only) The return-comparison journey times out while its section code is still being compiled

- Where: modules/design/app/compose/test/return-comparison-journey.test.tsx:126 (and the same shape in completed-route.test.tsx, which opens the same two lazy sections). Product code is not at fault.
- Trigger: a cold Vitest module cache (always true in CI) plus a busy machine. The Requests section is a dynamic import (modules/design/requests/design-module.ts:7). Its first transform happens inside `findByLabelText`, which waits 1000 ms. CI showed the loading placeholder for that whole second.
- Verdict: slow, not lost. Not a product race.
- Evidence (scratch harness design-app/flake/run.sh and vitest.config.ts; nothing in the repo changed; cold cache, test and N busy loops pinned to one core):
  - 4 busy loops, 4 runs: the exact CI error in 4 of 4 ("Unable to find a label with the text of: What should change"). Requests code took 965 to 1032 ms to arrive.
  - No load, code held back 1200 ms: same error at the same line.
  - No load, code held back 4000 ms, only that wait allowed longer: both tests pass in full. So the page does arrive, with nothing missing.
  - Section code imported with the test file: the CI error in 0 of 6 runs, section load 1 to 25 ms. At 2 busy loops, 3 of 3 pass (3.7 to 4.0 s) against 2 of 3 without it (5.0 to 5.1 s, one 5 s test timeout).
- Limit of the fix: at 4 busy loops the first test still hits Vitest's own 5 s per-test limit in 3 of 3 runs, because the whole test runs about 4 times slower. I have not seen that in CI, where everything up to the click took 489 ms.
- Strongest counter-argument: one failure in CI, and a rerun passes.
- Smallest fix: static imports of the lazily loaded section code (closure-views.tsx, sections/requests/View.tsx, views/AnnotationsView.tsx, views/CompareView.tsx) at the top of the two journey tests, so compiling is not inside a wait. No assertion, wait or timeout changes.
- Files: return-comparison-journey.test.tsx, completed-route.test.tsx. No open PR touches them.
- Not shown: completed-route.test.tsx failing. It has the same shape, but I did not reproduce a failure there.

### design-app-2 (high) A project stops accepting any change once its content record reaches 2,000,000 bytes, and nothing says why

- Where: the whole project (all views and all versions, append-only) is one document, modules/design/projects/src/repository.ts:58. The host refuses any document over 2,000,000 bytes, apps/desktop/electron/design-host.ts:58 and :162. Nothing on the way there checks or explains it: modules/design/app/compose/screen-versions.ts (repository.update at the end of syncScreens), screen-library.ts (the catch in apply's update).
- Trigger: ordinary synced releases. Each saved version costs about 630 bytes, so a 300-screen project is full on its 11th release; 50 screens would take about 64 releases.
- Effect:
  - Every later sync fails, for good. The person sees only "Couldn't update <name>. Saved versions are still available." New releases are never saved.
  - Other changes to the project fail the same way as soon as they do not fit. Versions cannot be removed, so there is no way back.
  - Each refresh reads and stores every image again before failing (300 of 300 on the retry).
- Evidence: `TMPDIR=/dev/shm node --no-warnings design-app/cap.mjs 300` in the scratch folder. It uses the built desktop host, the real file store, the real bridge and syncScreens; only the images and the folder reader are synthetic.
  - release 10: 3000 versions, 1,929,735 bytes, saved.
  - release 11: "DesignBridgeError: Design storage bridge: invalid", stored versions stay at 3000, blob.put 300.
  - retry: same error, blob.put 300 again.
  - small edits afterwards: 193 more views fit, then "Design storage bridge: invalid".
- Known elsewhere: Taste hit the same cap and handles it with a named "journal is full" failure (taste/src/project-service.ts:22). Project content has no equivalent.
- Strongest counter-argument: saved versions stay readable and nothing is lost from the store. The cap itself is deliberate.
- Fix: two parts.
  - Small, in my area: recognise the full document and say so (as Taste does), and stop before storing images that cannot be recorded.
  - Owner decision: where the versions should live (split the record, or raise the cap). That changes the stored format, so I have not planned it.
- Files for the small part: compose/screen-versions.ts, compose/screen-library.ts, one test. No open PR touches them.

## design-app-3 (medium) One failed read leaves Requests, Runs and References broken until the app reloads; "Try again" cannot work

- Where: `/home/user/hq-wt/design-app/modules/design/app/compose/closure-workspace.ts:44-48` (`sessions.set(id, session)` keeps a rejected promise), `:61` (`runs ??=`), `:62` (`references ??=`). `modules/design/app/compose/workspace.ts:97` exposes `bridged.retry`, which only drops project content caches (`bridged-workspace.ts:247`), so the section's own "Try again" never replaces these promises.
- Trigger: the first storage read of a request draft, of the references library, or of the connector outbox fails once (host answers `unavailable`, or the call is lost). The host then answers normally.
- Effect: Requests shows "Requests unavailable" and Runs or References shows "This section could not be shown". Every "Try again" replays the stored failure without asking the host again. `projectRequests` opens every request of every project, so one request's failed read hides the request list of all projects. The only way out is reloading the app.
- Evidence: `modules/design/app/compose/test/closure-recovery.test.tsx` (uncommitted; patch in `/tmp/claude-0/s/438329747010/scratchpad/design-app/patches/design-app-3-failing-test.patch`). It fails exactly one read, lets everything after it succeed, and clicks "Try again" three times.
  Command: `DEBUG_PRINT_LIMIT=0 TMPDIR=/dev/shm $S/bin/heavy node_modules/.bin/vitest run --config modules/design/app/vitest.config.ts modules/design/app/compose/test/closure-recovery.test.tsx`
  Result: 6 of 6 fail. Three unit cases reject the second open with the first `DesignBridgeError: unavailable` (one host failure in total); three view cases still show the failure text after three clicks.
- Counter-argument: the references half is known, `workspace.ts:82-88` says "The section memoizes its first open, including a rejected read" and replaces it, but only when the Canvas reads references. Nothing does so for the section's own button, for Runs or for Requests. A single failed read is uncommon in normal use, which is why this is medium.
- Smallest fix: `closure-workspace.ts` forgets a request session whose open rejected; the Runs and References opens stay memoised while they are failing (React `use` needs a stable promise, clearing on rejection would loop) and a `retryFailed()` clears them; `workspace.ts` calls it from `retry`. About 12 lines plus the test above.
- Files: `modules/design/app/compose/closure-workspace.ts`, `modules/design/app/compose/workspace.ts`, `modules/design/app/compose/test/closure-recovery.test.tsx`. No open PR touches them (333 touches `bridged-workspace.ts`, which this does not need).

## design-app-4 (high) Importing images into a nearly full project makes the whole project unreadable, for good

- Where: `/home/user/hq-wt/design-app/modules/design/app/compose/imports-content-link.ts:184-214` (`plan` adds versions to the project's content document and never looks at its size). The host caps documents at 2,000,000 bytes when it writes with `doc.put` (`apps/desktop/electron/design-host.ts:162`) and when it reads (`:99`, `:223`), but not when it writes with `import.commit` (`:77-97`, only a 64 MB total).
- Trigger: a project whose content document is within about 640 bytes per picked image of 2,000,000 bytes (roughly 2,900 saved versions, see design-app-2), then an ordinary PNG import. One import can add up to 256 images, about 160 KB.
- Effect: the import reports "Import applied. Imported 100 screens". From then on every read of that project fails with "Design storage bridge: unavailable": Projects, Canvas, Flows, Compare, Annotations, and Imports itself. Restarting does not help, undoing the import does not shrink the document, and no other write can be made because every write reads first. The bytes are still in the store file, but HQ has no way back to them.
  It follows naturally from design-app-2: once the sync stops working, importing the missing screens by hand is the obvious next step.
- Evidence:
  - Real desktop host, real file store, real bridge, real importer; only the picker and the image pixels are synthetic. `cd /tmp/claude-0/s/438329747010/scratchpad/design-app && TMPDIR=/dev/shm node --no-warnings import-over-cap.mjs` prints
    `before import: versions 3000 bytes 1929735`, `import 1 of 100 images: applied`, `project loads: ok 3100 1993505`, `import 2 of 100 images: applied ... Imported 100 screens`, `PROJECT DOES NOT LOAD: DesignBridgeError Design storage bridge: unavailable`, `after restart: PROJECT DOES NOT LOAD: ... unavailable`.
  - Failing test in the area's style: `modules/design/app/compose/test/imports-content-cap.test.ts` (uncommitted; patch `design-app/patches/design-app-4-failing-test.patch`): "the saved project is 2002077 bytes: the host will not return it again".
- Counter-argument: it needs about 2,900 versions in one project first. Synced folders add every screen of every release, so a 300-screen project gets there in 10 releases. The team already guards the same limit for reference packets ("The desktop document limit covers the complete graph", `sections/references/packet-intake.ts:93`), and for the Taste journal.
- Smallest fix: in `plan`, measure `JSON.stringify(next)` for each changed project and refuse with the existing `too-large` failure before anything is sent ("Couldn't apply the import. It is larger than HQ can store. Nothing was changed."). About 5 lines plus the test. Belt and braces for the host agent: `validImportOps` should refuse a document value over `DESIGN_VALUE_CAP`, as `doc.put` does.
- Files: `imports-content-link.ts`, `imports-content-cap.test.ts` (and `apps/desktop/electron/design-host.ts` if the host agent agrees). No open PR near `imports-content-link.ts`.

## design-app-5: duplicate of design-library-4 (no separate cause; no fix from me)

Same call (`env.ts:79` -> `adoptFlatLibrary` -> `hasBlob` for every saved image), same effect. `design-library` owns the fix. I checked for a separate cause in `modules/design/app/sections/references/env.ts` and found none: it makes one call for each saved image. My independent measurement agrees: 852 to 974 ms for each new image with 200 x 1 MiB saved, 201 to 203 `blob.has` calls (`ref-import.mjs`).

## design-app-6 (medium) From the 7th request on, Quick Open can no longer find any Design request or reference, in any project

- Where: `/home/user/hq-wt/design-app/modules/design/app/compose/quick-open-links.ts:14` (`let remaining = 40`, one budget for the whole search) with `modules/design/app/compose/reference-reads.ts` (`list` opens every request on the device, not only the project's; an unfrozen request costs 6 reads).
- Trigger: 7 or more saved requests, in any mix of projects, and any search in the command palette.
- Effect: the read budget runs out part-way, the whole lookup is rejected, and the palette shows only "Some Design requests or references could not be searched." on every search from then on. References are lost with the requests. Frozen or returned requests use the budget faster. I found no route that deletes a request, so it does not recover.
- Not fixed by PR 329 (checked at refs/pr/329, f1e2568): that PR leaves `quick-open-links.ts`, `reference-reads.ts` and `quick-open.ts` the same as main, and only splits the search of the other areas. The palette's own `searchWithDesign` gives the same result on both trees:
  `cd /tmp/claude-0/s/438329747010/scratchpad/design-app && TMPDIR=/dev/shm node --no-warnings quick-329.mjs <tree>` with `<tree>` = my worktree, or `/tmp/claude-0/s/438329747010/scratchpad/design-app/pr329` (an export of the PR head)
  - `6 requests: found 6; notices []`
  - `7 requests: found 0; notices ["Some Design requests or references could not be searched."]`, the same for 8.
- Also with the real host and store: `TMPDIR=/dev/shm node --no-warnings quick-links.mjs`: 6 requests, 38 host calls, found; 7 to 12 requests, 40 host calls, `Design request observation incomplete`.
- Failing test: patch `/tmp/claude-0/s/438329747010/scratchpad/design-app/patches/design-app-6-failing-test.patch`, run `TMPDIR=/dev/shm node --no-warnings --test modules/design/app/compose/test/quick-open.test.ts`: `not ok 6 - finds a request when the device holds more than a few requests`. The other 5 pass.
- Counter-argument: the budget is deliberate and tested ("stops a long history at the read budget"). But its comment gives the reason as "a single request may have a long packet history", not seven short ones. Reading everything is cheap: without the budget, 20 requests took 34 ms, 60 took 91 ms and 100 took 445 ms on this busy machine (`quick-links-cost.mjs`, one run each). The palette already cancels a search at 1.5 s and on each keystroke, and `current()` then stops the reads.
- Smallest fix: count the 40 reads per request (key prefix `design/requests/<id>/`) instead of per search. The existing test, 100 reads of one request, still stops at 40. The 256-key limit on a listing in the same file would be the next wall, because the listing of `design/requests/` counts every document of every request. That is from reading the code, not from a run; the fix should be tested past it.
- Files: `modules/design/app/compose/quick-open-links.ts`, `modules/design/app/compose/test/quick-open.test.ts`.

## design-app-7 (low) A saved link used in a project is reported as missing and never found by search or link pickers

- Where: `/home/user/hq-wt/design-app/modules/design/app/compose/reference-reads.ts`, function `library`: it reads only `design/references/library`. Saved links and their project uses are kept in a second document (`LINKS_DOCUMENT_KEY`, see `modules/design/references/src/library-documents.ts`).
- Trigger: References, save a link, then "Use in <project>", then search for it in Quick Open or a link picker.
- Effect: `list` leaves it out, without a warning, and `read` answers `missing`. The provider's README says "only authoritative absence is `missing`". An imported screenshot used in the same way is found.
- Evidence: patch `/tmp/claude-0/s/438329747010/scratchpad/design-app/patches/design-app-7-failing-test.patch`, run `TMPDIR=/dev/shm node --no-warnings --test modules/design/app/compose/test/reference-reads.test.ts`: `not ok 13 - lists and resolves a saved link used in the project`, `'missing' !== 'found'`. The other 12 pass.
- Counter-argument: nothing says links should be searchable, so this may be a gap left when links were added rather than a broken promise. No data is affected.
- Smallest fix: read the second document in `library` with the existing `parseLinkDocument` and `withLinks` (about 6 lines).
- Files: `modules/design/app/compose/reference-reads.ts`, `modules/design/app/compose/test/reference-reads.test.ts`. No open PR touches them.

## design-app-8 (low) A project with more than 2,048 versions is listed in Quick Open but cannot be opened from it

- Where: `/home/user/hq-wt/design-app/modules/design/app/compose/quick-open.ts`, `metadataStorage` (`entries.length > 2_048` throws). The limit is there to bound the search, but `open` reads through the same storage.
- Trigger: 2,049 or more saved versions, for example 300 screens after 7 releases. Such a project still works everywhere else (it fits until about 3,000 versions, see design-app-2).
- Effect: choosing the project says "Could not open this selection. Check Projects and try again." every time. Its screens are missing from the search too, which is the intended limit and is announced.
- Evidence: `TMPDIR=/dev/shm node --no-warnings /tmp/claude-0/s/438329747010/scratchpad/design-app/quick-large.mjs`
  - `2048 versions (383973 bytes): listed 129, partial true; open -> opened alpha`
  - `2049 versions (384162 bytes): listed 1, partial true; open -> FAILS: Project too large for Quick Open; Projects itself: 2049 versions`
- Counter-argument: the limit is deliberate, and the project opens from Projects.
- Smallest fix: keep the limit for `list` and give `open` a repository without it (about 3 lines), plus a test.
- Files: `modules/design/app/compose/quick-open.ts`, `modules/design/app/compose/test/quick-open.test.ts` (same test file as design-app-6). No open PR touches them.

## Suspected and disproved

- Importing a PNG that Design already stores under another media type: works, the importer leaves out blobs that are already there (`import-known.mjs`).
- Applied import intents kept for good and re-read on open: they hold digests and event text, not image bytes. Cost judged small from the code, not measured with many.
- Canvas, Compare and Projects subscriptions leaking with each content change: those caches are built once per project.
- Object URLs never revoked: the area makes none; images are `data:` URLs.
- Lost replies repeating a write: capture save, flow writes, board links, proposals and drafts read back and compare first.
- `interactive-workspace.ts` staying on hold after an unknown preview outcome: deliberate, per its comment.
- Results applied to the wrong project after a switch in Imports, Flows, Taste, Annotations, handoff, Quick Open: from reading, each checks the project, version or a generation counter after waiting.
- `draft-lifecycle.ts` flush looping: `flushPending` always leaves the `unsaved` state or stops on an unknown or failed save.
- A walkthrough over several hundred screens being refused: flows have no limit on the number of screens.

## Observations for other areas (not proved as faults)

- `modules/design/projects/src/content.ts` `parseProjectContent` grows faster than the project: 13.6 ms at 900 versions, 76.4 ms at 2,700 (median, `load-profile.mjs`). Opening Canvas parses the same content about three times.
- `apps/desktop/electron/design-host.ts` keeps a failed first `open()` of the store until the app restarts (read, not run).
- The host checks only the 64 MB total on `import.commit`, not the 2,000,000-byte limit it applies to each document elsewhere. That is the second half of design-app-4.

## Not covered

- Not read: `sources/*` and `sample/*` in compose, `InteractiveCapture`, `InteractiveEdit*`, `InteractiveReview`, `EnrolledSourceDetails`, `ProjectWebsite`, `PacketImport`, `ScreenshotImport`, `ReturnedComparison`, and the store's own tests.
- Store: read in full. Nothing provable found in atomic writes, journals, locks or recovery; I did not run crash or full-disk injection, and I left `lock.ts` and `open.ts` to PR 320.
- Not tested: a real Electron app, a real disk (all timings are on a memory disk), and whether the References, graph and registry documents reach the same 2,000,000-byte limit in practice (303 references take 391 KB in the graph document, so about 1,500 would; that is an estimate).
- Not run: the whole Design suites or type checks.
