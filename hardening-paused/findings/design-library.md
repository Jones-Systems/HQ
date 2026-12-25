# design-library findings (Phase 1: found and proved, nothing fixed)

Effort: `echo "$CLAUDE_EFFORT"` printed `xhigh`.

## Baseline
All seven sections pass on Node 22.24 except references/producer, 126 of 127.
That one failure is this machine, not the product. Test: producer/test/cli.test.ts:115 "an unexpected failure is reported as a code".
It makes a file unreadable with chmod 0, and root ignores that. Proof: same uid, Node and TMPDIR, minus CAP_DAC_OVERRIDE and
CAP_DAC_READ_SEARCH (setpriv --bounding-set / --inh-caps), gives 7/7 on Node 22.24 and on Node 24.24. As root it is 6/7 on both.

## Findings

### design-library-1 (HIGH): a space cannot be typed at the end of a request title
- Where: modules/design/requests/ui/DraftEditor.tsx:107 (onChange -> session.edit set-title), refused by
  modules/design/requests/src/validate.ts:59 (`line`: value.trim() !== value -> throws).
- Trigger: type "Fix the header" into the Title field, one key at a time.
- Effect: every trailing space throws ValidationError out of the React change handler, the controlled input snaps back, and the
  title is stored as "Fixtheheader". No message is shown. A space goes in only when text already follows it.
- Evidence: modules/design/requests/test/ui.typing.test.tsx (uncommitted; copy in $S/design-library/), real keystrokes via user-event:
  `TMPDIR=/dev/shm VITEST_MAX_WORKERS=2 node_modules/.bin/vitest run --config modules/design/requests/vitest.config.ts test/ui.typing.test.tsx`
  -> expected 'Fixtheheader' to be 'Fix the header'.
- Counter-argument: trimmed titles are deliberate for stored and exchanged data. True, but that is the storage rule, and it is
  being applied to half-typed text. Existing tests only set whole titles.
- Smallest fix: keep the typed text in the editor and send the trimmed title to session.edit. Validator unchanged.
- Files: modules/design/requests/ui/DraftEditor.tsx, one test. Open PRs near it: none (310/311 touch other requests files).

### design-library-2 (MEDIUM): over-long pasted text is dropped with no message
- Where: modules/design/requests/ui/DraftEditor.tsx:112-115 (intent, limit 20000). The textarea has no maxLength.
- Trigger: paste 20,001 characters into "What should change".
- Effect: ValidationError thrown in the change handler; the whole paste vanishes and the field stays as it was, unexplained.
- Evidence: second test in the same file -> "expected 0 to be greater than 0".
- Counter-argument: 20,000 characters is a lot; refusing is right, being silent is not.
- Smallest fix: maxLength from LIMITS, as the Title field and ManualReturn already do.
- Files: same as design-library-1.

### design-library-3 (MEDIUM): a failed re-read after a send leaves Runs stuck on "Sending…" and hides the result
- Where: modules/design/connector/src/controller.ts, the `finally { busy = false; await load(); emit(); }` blocks in confirm,
  confirmResolveUnknown and checkStatus. If load() throws, emit() never runs, so the cached view still says busy.
- Trigger: any one storage read failing (outbox get/list, evidence list) straight after a send, a status check or a resolve.
- Effect: the send happened, but confirm() rejects with the read error instead of returning the result; ConnectorPanelHost calls
  `void controller.confirm()`, so it is an unhandled rejection. The panel stays disabled. In Runs, "Open packet" and "Refresh saved
  results" are also disabled while connector.busy (app/sections/runs/View.tsx:56), so only leaving Runs clears it.
- Evidence: modules/design/connector/test/reload.test.ts (uncommitted; copy in $S/design-library/):
  `node --test modules/design/connector/test/reload.test.ts` -> "the panel stays disabled", expected false, actual true.
- Counter-argument: it needs a transient storage failure in a short window, the durable outbox record is right, and nothing is resent.
  So this is a stuck and misleading screen, not a double send or lost record.
- Smallest fix: always emit after clearing busy, and keep the action's own result when only the re-read failed.
- Files: modules/design/connector/src/controller.ts, one test. Open PRs near it: none (333 is storage, not these files).

### design-library-4 (MEDIUM, speed): saving one screenshot re-reads and re-hashes every screenshot already saved
- Where: modules/design/references/src/graph-service.ts, adoptFlatLibrary -> #importPrepared -> #commitPrepared -> #presence(assetDigests).
  Called after every screenshot by app/sections/references/env.ts:79. In the real store hasBlob reads and hashes the whole file
  (packages/design-store/src/generation-store.ts:353 hasBlob -> readBlob), one at a time, and each is an IPC call in the desktop app.
- Trigger: import one screenshot into a library that already has images. "Apply to rest" repeats it for every image in the batch.
- Effect: cost per image grows with the library. Measured with the real file store on a RAM disk, 1 MiB images, app import path
  (`$S/bin/heavy node $S/design-library/adoptbench.mjs <n> 1024`):
    10 saved -> 42 ms, 100 -> 340 ms, 300 -> 1049 ms (of which hasBlob 901 ms, 301 MB re-read). First import into an empty library: 30 ms.
  So 50 images added to a library of 300 re-reads about 16 GB. IPC and real disk time come on top and were not measured.
- Evidence: failing test modules/design/references/test/library-reopen.test.ts (uncommitted; copy in $S/design-library/):
  20 saved images, one added -> expected 1 presence check, actual 21.
- Counter-argument: the check also notices an image file that has gone missing since. But refreshAvailability() exists for that, and
  nothing in the app relies on an import to find it.
- Smallest fix: in adoptFlatLibrary, only check digests that the graph does not already record as `present`; treat the rest as present.
- Files: modules/design/references/src/graph-service.ts, one test. PR 310 edits graph-ops.ts and test/graph.test.ts nearby, not this file.

### design-library-5 (LOW): a web address that grows past 2,048 characters when encoded makes the whole library unreadable
- Where: modules/design/references/src/provenance.ts:44 normalizeUrl. It limits the text it is given but not what it returns, and the
  loader re-checks the stored address with the same function (persist.ts source(), graph-persist.ts identity()).
- Trigger: importReference / importTree with a short address of non-Latin characters, for example 300 CJK characters (320 -> 2,720).
- Effect: saved as `created`; on the next open the library is `read-only`, `invalid-document`, and shows no references at all.
- Evidence: same test file, first test: access is {mode: read-only, reason: invalid-document, detail: ...source.url}.
- Counter-argument: the only app route, the screenshot form, checks normalizeLinkUrl first, which does limit the result. So today it takes
  another caller of the public service (the README names HQD-12 imports, and the producer uses importTree). Hence LOW.
- Smallest fix: return null when url.toString() is over 2,048 characters. Files: provenance.ts, one test. No open PR near it.

### design-library-7 (LOW): the producer never stores an image that was missing the first time
- Where: modules/design/references/producer/src/store.ts writeSource: same internal digest -> `unchanged`, without looking at the blobs.
  The internal packet names a missing image exactly as it names a present one, so its digest does not change when the image arrives.
- Trigger: run once with an image missing or unreadable, restore the image, run again.
- Effect: the second run reports `unchanged`, blobsHeld 4 and a new publishableDigest, but the store still has 3 images and the old
  publishable packet, which leaves that capture out. The only way out is to delete the output by hand.
- Evidence: same test file, first test: expected 4 stored images, actual 3.
- Counter-argument: a local owner-run command; the first run did tally `blobs-missing`.
- Smallest fix: when the internal packet matches, also compare the stored publishable packet and blob names; stage and swap when they differ.
- Files: producer/src/store.ts, one test. No open PR near it.

### design-library-8 (LOW, speed): every taste rating re-checks the whole journal twice
- Where: modules/design/taste/src/project-service.ts `run` -> DocumentJournal.read -> journal.ts verifyJournalBytes. Every save and every
  re-read parses the full journal and hashes every record twice; TastePanel re-reads after each save, so one rating does it two times.
- Trigger: rating designs once the journal has many entries.
- Evidence: `$S/bin/heavy node $S/design-library/tastebench.mjs 50 500 1500 2500` (memory storage, WebCrypto digest as in the app):
  50 ratings 13 ms per rating, 500 -> 170 ms, 1,500 -> 440 ms, 2,500 -> 806 ms (about the storage cap); 10,020 hashes for one rating.
- Counter-argument: the check is deliberate tamper detection, storage is not included, and a few hundred ratings cost under 0.2 s. Only
  worth doing if the owner expects over ~1,000 ratings.
- Smallest fix: keep the last verified text and records in the client closure; when the stored text starts with it, check only the new lines.
- Files: taste/src/project-service.ts, taste/src/journal.ts (start head for verification), one test. No open PR near it.

### design-library-9 (HIGH for anyone who connects Jones Code): one ordinary project hides every Jones project
- Where: modules/design/discovery/src/adapters/jones-projects.ts:119-126 (Git remote) and :150 (title). mapJonesProjects throws on one
  project, and the desktop host turns any throw into "unavailable" (apps/desktop/electron/sources/host.ts refresh catch).
- Triggers, each proved: (a) a project whose Git remote is `ssh://git@host/team/app.git`, a normal SSH address, is refused as
  "Credential repository URL" because of the user name `git`; (b) a remote that is a local folder such as `/srv/git/app.git`;
  (c) a project title with a space at either end, which the Jones reader (jones-code/identity.ts safeLabel) accepts.
- Effect: enrolling Jones shows "No catalog available." with no projects at all; on a later refresh the list freezes as stale. Nothing
  says which project caused it.
- Evidence: modules/design/discovery/test/adapters/jones-remotes.test.ts (uncommitted; copy in $S/design-library/), run with `node --test`:
  3 of 3 fail: "Credential repository URL", "Invalid repository remote", "Invalid or oversized text". Through the real desktop source host
  with two projects ($S/design-library/jones-host.test.ts): `git@example.test:team/app.git` -> ready, 2 listed;
  `ssh://git@example.test/team/app.git` -> unavailable, 0 listed; title with a trailing space -> unavailable, 0 listed.
- Counter-argument: the adapter is strict on purpose and a test pins refusal of `https://user:pass@...`, a partial identity and unsafe
  preview addresses. None of the three triggers is pinned, and test/identity.test.ts:48 expects normalizeRemote to accept `ssh://git@...`.
- Smallest fix: refuse a user name only when the protocol is not ssh (still refuse any password); when normalizeRemote returns null, list the
  project as local-only instead of throwing; trim the title. Leave the pinned refusals alone.
- Files: discovery/src/adapters/jones-projects.ts, one test. No open PR near it.

### design-library-10 (LOW, sample project only): easing number fields change what is typed into another number
- Where: modules/design/components/ui/MotionPlayer.tsx:44-55 (NumberField is bound to the last accepted value) with EasingEditor `apply`
  :62-68, which drops a rejected value without showing it.
- Trigger: on the Motion tab select a segment, then select the damping (26) and type 0.5, or clear the stiffness (170) and type 80.
- Effect: the "0" is refused and the field snaps back to 26, so the next keys give 26.5; clearing snaps back to 170, so typing 80 gives 1708.
  Both wrong numbers are valid, so they are applied, drive the curve and are saved. No message is shown.
- Evidence: modules/design/components/ui/motion-editing.test.tsx (uncommitted; copy in $S/design-library/), run with
  `npx vitest run --config modules/design/components/vitest.config.ts ui/motion-editing.test.tsx`: 2 of 2 fail,
  "expected '26.5' to be '0.5'" and "expected '1708' to be '80'" (user-event keystrokes in happy-dom, not real Chrome).
- Counter-argument: the comment "Out-of-range parameters are not applied" is deliberate and can stay true. Only the sample project has motion
  studies today: nothing but app/compose/sample/seed.ts calls saveMotionStudy for a first study. So few people meet it.
- Smallest fix: keep the typed text as a draft while it is not accepted, as PropsPanel.tsx PropControl in the same folder already does.
- Files: components/ui/MotionPlayer.tsx, one test. No open PR near it.

### design-library-11 (MEDIUM, owner decision): the reference graph stops for good at about 1,225 screenshots
- Where: the whole graph is one document (references/src/graph-service.ts #commit -> writeDocument), and the desktop host refuses any
  document over 2,000,000 bytes (apps/desktop/electron/design-host.ts:58 and :162).
- Trigger: keep adding screenshots. Each takes about 1,630 bytes in the graph, so longer titles, notes or tags bring the limit closer.
- Effect: from then on every import saves the image but says "Its site or app grouping could not be updated". The graph is locked with "A save
  may or may not have completed. Reload", which is wrong (nothing was saved), and reloading does not help: the next import locks it again.
  Any other graph change that makes it larger, such as pinning, is refused too. No image is lost. The flat library, at about 784 bytes each,
  would reach the same limit near 2,550 (worked out, not run); then images would no longer save.
- Evidence: `$S/bin/heavy node $S/design-library/graphcap.mjs 1200 1240 1245` (real file store, app import path, host limit imitated by a
  wrapper): 1,201 screenshots -> graph 1,960,818 bytes, saved; next step -> graph 2,003,166 bytes, refused, access fenced, 1,225 captures in
  the graph; after reopening: image saved, graph refused and fenced again, 1,225 captures against 1,247 images.
- Counter-argument: few people keep 1,200 screenshots, and the taste journal has the same limit on purpose (BACKEND-CONTRACT.md:177).
  But taste says it is full, and nothing documents or explains this one.
- Fix: splitting the document is a data migration, so it is for the owner. A small safe step is to check the size before writing and say the
  graph is full, as taste does. Files for that step: references/src/graph-service.ts, references/ui/graph-view-model.ts, one test.
- Open PR 310 edits graph-ops.ts and test/graph.test.ts, not these files.

### design-library-12 (LOW, tests): every producer test run leaves 104 temporary folders behind
- Where: modules/design/references/producer/test/fixtures.ts:15-17 `tmp()` makes a folder and nothing removes it. No test in that folder
  has a clean-up step.
- Effect: a normal run leaves 104 folders, 922 files, 3.9 MB each time (118 pass; the 1 failure is the known root-only one). The 208 in
  /dev/shm were my own two runs at 07:28 and 07:29; I have removed them. The Node tests of the other seven Design sections leave nothing.
- Evidence: empty TMPDIR, `node --test modules/design/references/producer/test/*.test.ts` without rerun.test.ts, then count the folders.
- Counter-argument: CI machines are thrown away, so only developer machines and long sessions fill up.
- Smallest fix: remember the folders in fixtures.ts and remove them in one `after()` hook, as taste/test/node-file-system.test.ts:16 does.
- File: modules/design/references/producer/test/fixtures.ts. No open PR near it.

## Suspected and disproved
- Requests/connector double send: submit is guarded synchronously, `submitting` is durable first, every later write is compare-and-swap.
- Overlapping controller loads can show packet A's evidence under packet B (reproduced on the bare controller with storage delay), but
  app/compose/request-navigation-connector.ts queues every selection on the shared controller, so the app cannot reach it.
- Imports: planning, apply, undo, conflicts and Check after an unknown result read as sound; every write is one atomic commit with
  compare-and-swap, and a stale plan writes nothing. No importable input was found that the stored-record check later refuses.
- normalizeUrl / normalizeLinkUrl: 630,000 accepted random addresses normalise to themselves the second time (length is the one exception).
- Taste statistics: 300 random journals (general, projects, opt-in, re-ratings, old plain version ids) match a naive model for every count,
  mean, spread and subject total; empty sets give no mean, and event order does not change the profile. Script $S/design-library/tastemath.mjs.
- Taste mean is rounded twice (2 places, then 1), so 100/29 = 3.448 shows 3.5, not 3.4: 128 of 3,320 cases up to 40 ratings. Not worth a fix.
- Taste refusals that prove nothing was saved are shown as "may or may not have reached the journal": deliberate, app/compose/BACKEND-CONTRACT.md
  "After a typed rejection the panel stays conservative".
- Taste file journal (journal.ts TasteJournal, node-file-system.ts): not used by the app, only by its tests, so not pursued.
- Graph overview is quadratic, but 50 ms at 1,000 captures.
- Discovery folder scan on a RAM disk (scanbench.mjs): 500 projects 0.46 s, with 300 KB previews 1.6 s, with 3 MB previews 4.6 s against the
  8 s limit; 100 projects plus 20,000 loose files 1.3 s. Only direct child folders are read, at most 500; symlinks, link cycles and hidden
  names are skipped. A slow real disk was not measured.
- Discovery preview bytes stay in memory only if a caller never aborts (100 MiB after 100 loads in previewleak.mjs). The one app caller aborts.
- A project folder deleted during a scan fails that whole scan; the next refresh works. By reading only.
- One Jones project with a non-loopback http preview address also hides every Jones project, but registry-adapters.test.ts:122-124 pins that
  refusal, so it is a decision for the owner and not listed as a bug.
- The gallery adapter refuses the whole gallery for an empty preview description or a stray `%` in a launch path. Not shown to be reachable.
- Components runner (timeouts, cleanup, output parsing): the app passes no runner (app/compose/views/ComponentsView.tsx) and SandboxFrame is
  used only by components/harness, so none of it runs in the product. Closing on unmount and on a late result reads as correct. If a runner is
  ever enabled, `runner.render` has no time limit and `runner.motion` is sent every frame without waiting for the last one.
- Components: quick prop edits cannot save out of order. Writes start in order and the document store runs them one at a time.
- Components: cubic-bezier matches plain bisection for 79,600 samples and the spring matches a numerical solution to 2e-7 (motionmath.mjs).
- Components: resolving 2,000 ordinary tokens takes 3 ms. A single chain of 1,000 aliases takes 1.3 s, which no real token set has.
- Components: one unreadable component hides all of them, an old panel selection keeps opening an older revision, and an edit made while a
  motion save runs is replaced. Only the sample project has components, one revision each, and saves take milliseconds: not reachable today.
- Connector reconcileOne with a malformed lookup reply: the desktop host builds the reply itself (electron/jones-code/receiver.ts:137-226),
  so a malformed one cannot arrive.
- ReferenceFlowViewer with an empty flow, or opening a second flow at the first one's position: flows without steps are filtered out
  (graph-view-model.ts:127) and the viewer is keyed by flow id.
- ScreenReview.ts, ImportsPanel.ts and ReferenceGraphView.tsx: read in full, nothing found.
- Process 26396, killed at 12 GB at 07:36:16: not my producer rerun test. That test had printed both results by 07:36:07, had no `head` in its
  command, compares only counts and digests, and peaks at 94 MB. My next command started at 07:36:17.

## Not covered
- Real Chrome, Windows, macOS and a slow disk: UI checks used happy-dom, and timings used Linux with a RAM disk.
- requests session.ts: a storage call that never answers would leave it waiting. Read only, not reproduced.
- The components runner and SandboxFrame in a real browser, because the app does not use them.
- The flat library limit near 2,550 screenshots is worked out from measured sizes, not run.
