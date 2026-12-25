# Disproof of social findings (by `work`)

Tests were applied to /home/user/hq-wt/work, run, and removed. Service variants are scratch copies in $S/work/svc (S=/tmp/claude-0/s/438329747010/scratchpad).

## social-1: CONFIRMED BUT the proposed guard is not enough
- Reproduced: the unit test fails for the stated reason ("still queued after 20.0 s"), and so does a real full disk with nothing patched ($S/work/svc/full.py): the thread ends with "database or disk is full", later runs stay queued.
- State left today: `queued` if the first status write failed, `running` if the last one did. Nothing runs again. On restart service.py:44 marks every such run `interrupted` ("run again explicitly"), so no effect repeats.
- With only a guard round the recovery write, the loop goes on but each failed run keeps its place among the 8 until a restart. With 8 queued when the disk fills, the loop drains all 8 into that state and a new run is still refused: "Run queue is full" (measured). That is the same fault again.
- What works: keep trying the recovery write (about once a second, giving up when the service is stopping) before taking the next run. Same full disk, 8 queued: the first run ends `failed`, the other 7 `succeeded`, a new run succeeds, stop takes 0.0 s, no run repeated. Pausing the queue is right here, because no status could be stored meanwhile.
- Put the `sys.stderr.write` inside the protected part too: if stderr is a closed pipe it raises in the same handler.
- A test should queue 8 runs or check the failed run's own status, not only that the next run succeeds; the present test would pass with the weaker guard.
- Severity medium is fair, at its lower end: it needs a full disk or an I/O error.
- PR 315 edits store.py but not mark_running, finish_run, runner.py or test_runs.py. No existing test relies on the present behaviour.

## social-3: CONFIRMED, medium, on main and on PR 315 (whose head contains PR 313's head)
- `git merge-base --is-ancestor refs/pr/313 refs/pr/315` holds, so PR 315's tree is both together. I ran exports of main and refs/pr/315 ($S/work/t-main, t-315).
- Archive, Undo and Restore all fail the same way on both trees ($S/work/archive-more.test.tsx): stored v4/editor v3, stored v5/editor v4, stored v5/editor v4; each next save says "Changed elsewhere". So does text typed while the archive is still being saved.
- Not deliberate: actions.ts:16 says the editor "reopens from the saved record". That is true from the Calendar (the Library is not mounted then), false in the Library, where the effect at Library.tsx:109-115 reopens it before the save lands.
- No text is lost and nothing wrong is stored, but Undo makes it easy to hit and the message blames someone else.
- Fix, tried: in changeDraft after `session.closeEditor(key)`, if the save worked and `editors[draft.id]` is there, `editing` and still based on `draft.version`, close it and call `openEditor(draft.id, saved, fields)`, where fields are the editor's own fields with the patched ones taken from `saved`. Text typed meanwhile is kept. Copy: $S/work/social-3-fixed-actions.ts.
  All four cases pass on both trees, and so do all content tests (158 on main, 187 on 315). It holds with 313 and 315 merged.
- Once 315 is in, `if (saved) session.adoptSaved(draft.id, saved, draftFields(draft));` does the same in one line (the four cases pass). If this fix goes in before 315, use the longer form: `adoptSaved` does not exist on main.
- 315 changes the import line and lines from 48 on in actions.ts, not changeDraft. Not a registered file. Library.tsx is registered, so do not fix it there.
- Test all three routes and the typed-meanwhile case, not only Archive.

## social-5: CONFIRMED, low
- Reproduced on both trees: the title ends in half an emoji (`isWellFormed()` false).
- Other places that cut text and then send it: none. I read every slice/substring in modules/social. The rest cut dates, IDs, lists or display text. composer/channel.ts cuts by code point already, BrandManager checks with `codePoints`, and no field uses maxLength.
- citation.ts:45 and :49 are the two cuts (the finding's :59 and :63 are wrong; the file has 53 lines).
- The cut is also shorter than needed: 200 units can be 100 emoji where the service allows 200 characters.
- Fix: cut by code point in both, e.g. `Array.from(text).slice(0, limit).join('')`. Not registered, no open PR touches the file.

## social-8: CONFIRMED, low. 16 MiB is right for the snapshot, 2,000,000 for everything else
- The shipped cap is `LIMITS.socialWorkspace` = 16,777,216 (apps/desktop/electron/services.ts:8, used at :84). services.test.ts:197-207 pins it, and modules/social/live/README.md:121 states it as the contract. docs/handoffs/hq-life-20261103/b2.md:62 and :99 record why: 45 large drafts (2.27 MB) broke the old cap, which is the compat test's own case.
- So the compat test asserts the old fault. The compat file dates from 2026-11-03, the cap from 21059e1 (2026-11-12).
- Two docs to correct with it: tools/social-compat/README.md:44 and services/social/README.md:105. PR 315 edits the second file, so check its lines first.
- Fix: the 45-draft snapshot should succeed. The "just over 16 MiB is refused" half is already covered by services.test.ts and needs about 340 drafts here, so I would not add it.

## social-9: CONFIRMED, and it does happen with a real browser File. Low, and a little worse than reported
- Real headless Chrome, running as a non-root user, the shipped `ImportSlot`, real files chosen through the file input (`node $S/work/filecheck/run.mjs`):
  - no read permission: `NotReadableError`; nothing on the page, no error, no `aria-invalid`.
  - deleted before the read: `NotFoundError`; the same silence. Changed before the read: `NotReadableError`; the same.
  - The last two needed the read delayed by 1.5 s. The page reads as soon as a file is chosen, so outside a slow or syncing folder that window is tiny. No permission needs no timing at all.
- Worse than reported: the loop over the files ends at the first unreadable one. With three chosen and the second unreadable, the first was added and the third was dropped, with no message for either.
- The same in Sources (nav/Sources.tsx:65-87): the rejection also skips `setProblems(failed)`, so messages about earlier files in that choice are lost.
- Fix: catch in `readImportFile` only round `file.text()` and return `{ ok: false, message: `${file.name} could not be read. ...` }`. Both callers then carry on with the remaining files and show it. Begin the message with the file name and a space: check.ts:28 turns that into "This file could not be read".
- check.ts:66 reads the file a second time (`arrayBuffer`) and can reject too, but only if the file changes between the two reads. I would leave it.
- Files: imports.ts + a test. Not registered. No open PR touches imports.ts (331 changes fields.tsx only).
- Test the three-file case as well.
