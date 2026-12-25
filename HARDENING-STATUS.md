# HQ hardening: paused

**Paused on 2026-12-25 on the owner's instruction. Everything on this branch is unfinished. Do not merge it.** No pull request was opened.

- Task `cloud-9b2f7787`, group `hq`. Branch `cloud/harden-20261225-hq-paused`, from main `44199ee`.
- **Fixed and finished:** nothing.
- **Half done:** design-library-1 and 2, the only product code changed here.
- **Found:** one sweep of nine areas, of at most five. About a third of the findings have a finished check by a second sub-agent.
- **Many tests on this branch fail on purpose.** Each proves a problem that is not fixed yet.

Full evidence is in `hardening-paused/`; its README explains the folders. "Confirmed" below means a different sub-agent tried to disprove the finding and could not. "Not checked" means only the finder's own proof exists.

## Findings

### High

| Finding | Problem | Where | Check | Next |
|---|---|---|---|---|
| design-library-1 | A space cannot be typed at the end of a request title: "Fix the header" becomes "Fixtheheader" | `modules/design/requests/ui/DraftEditor.tsx:107` | Confirmed | Half done here |
| design-app-4 | Importing images into a nearly full project (about 2,900 versions) makes it unreadable; Undo and restart do not help. The data is intact | `modules/design/app/compose/imports-content-link.ts:184-214` | Confirmed | Apply `design-app-4.patch`: refuse in `imports-storage.ts` before anything is written |
| design-app-2 | A project refuses every change once its record reaches 2,000,000 bytes, and nothing says why | `modules/design/projects/src/repository.ts:58`, `apps/desktop/electron/design-host.ts:162` | Not checked | Small fix: say why, and stop before storing images. The limit itself is an owner decision |

### Medium

| Finding | Problem | Where | Check | Next |
|---|---|---|---|---|
| design-boards-1 | Canvas inspector edits are lost when a frame is clicked, and can land on the wrong frame | `modules/design/canvas/src/view/CanvasView.tsx:430-483`, `Inspector.tsx:98-132` | Confirmed, wider | Apply `design-boards-1-and-6.patch` (184 canvas tests passed) |
| design-library-2 | Refused pasted text vanishes with no message | `requests/ui/DraftEditor.tsx` | Confirmed | Half done here |
| design-library-3 | A failed re-read after a send leaves Runs on "Sending…" | `modules/design/connector/src/controller.ts` | Confirmed | Plan in the pause note |
| design-library-4 (also design-app-5) | Each screenshot import hashes every saved image again; about 1 s at 300 images | `modules/design/references/src/graph-service.ts` | Confirmed | Trust images already recorded as present; one damaged file must not block later imports |
| design-library-9 | One Jones project with an ssh, user-only or local-folder remote hides every Jones project | `modules/design/discovery/src/adapters/jones-projects.ts:119-126` | Confirmed | Apply `design-library-9.patch` |
| social-1 | One failed status write ends the run queue until the service restarts | `services/social/social_service/runner.py:151-152` | Confirmed | Retry the write; a guard alone is not enough. Trial: `social-1.patch` |
| social-3 | Archive, Undo or Restore of the open draft makes its next save a false "Changed elsewhere" | `modules/social/content/actions.ts:28` | Confirmed | Apply `social-3.patch` (158 tests passed) |
| work-1 | A held triage key acts on several captures | `modules/work/views/Review.tsx`, `triageKey` | Confirmed | Repeat check after preventDefault and stopPropagation; also for Enter |
| work-7 | N on a triage row also opens quick capture, so the next keys go into its title | `modules/work/capture/DraftsPanel.tsx`, `useCaptureShortcut` | Confirmed | Fix with work-1 |
| work-4 | Check says "no replay check" when the Planner is down, and the page turns online | `modules/work/live/adapter.ts:204` | Confirmed, worse | Read the version first when it was never read |
| work-2 | Board rendering is quadratic; medium from about 1,000 cards, low at 300 | `modules/work/board/moves.ts` | Confirmed | Find the card once, no cache |
| renderer-2 | A Social save that finishes late pulls the user out of Work, or from Calendar inside Social | `modules/social/content/DraftEditor.tsx:104`, `Library.tsx:261` | Confirmed, but the first fix was wrong | Apply `renderer-2.patch` (155 tests passed). Do not change the shell: that breaks "Open Taste" |
| host-6 | Live preview never finishes opening if one image or script stalls | `apps/desktop/electron/preview/host.ts:411`, `:487` | Confirmed; the fix has a cost | Use a generous limit and say that loading was stopped. A link inside an open page fails too |
| wiki-5 | Building an index blocks the app for about 2 s per 5,000 pages | `modules/wiki/core/src/build.ts:147-157`, `namespace-index.ts` | Confirmed | Apply `wiki-5.patch`: longest block 2.6-2.7 s to 0.8-1.0 s, memory 284 to 140 MB |
| wiki-4 | The Wiki stays on "Indexing" when the first index takes over about 4 s | `modules/wiki/ui/src/status.ts:72`, `171-181` | Partly checked | Finish the check |
| wiki-1, wiki-2 | Aliased links in tables break; a table right under text shows as raw pipes | `modules/wiki/core/src/markdown-block.ts` | Reproduced, no verdict | Needs an index version bump |
| wiki-3 | A page with a missing blob silently disappears | `modules/wiki/core/src/` | Reproduced, no verdict | Finish the check |
| renderer-1 | Ctrl+K never shows Wiki pages that match only in their text | `apps/desktop/src/navigation/search.ts:118` | Partly checked | Two cautions in the design-boards note |
| renderer-3 | One area with many matches hides the others in "Link to…" | `apps/desktop/src/references.ts`, `find` | Not checked | Check |
| renderer-5 | Input-method keys act on dialogs (macOS) | `packages/hq-ui/src/components/modal.ts`, `LinkPicker.tsx:62-69` | Not checked | Check |
| renderer-8 | Links on a Work card stop opening after five minutes | `modules/work/detail/HqLinks.tsx:40-50` | Not checked | Wait for PR 313 |
| design-app-3 | One failed read breaks Requests, Runs and References until reload | `modules/design/app/compose/closure-workspace.ts:44-62` | Not checked | Check |
| design-app-6 | From the 7th request, Quick Open finds no request or reference | `modules/design/app/compose/quick-open-links.ts:14` | Not checked | First find out whether it searches the right project |
| design-boards-3 | A citation also marks what follows it | `modules/design/annotations/src/preview-agent/agent.ts:148` | Not checked | Check |
| design-boards-9 | A canvas edit in the last 400 ms before closing is lost | `modules/design/canvas/src/view/useCanvasDocument.ts:98` | Not checked | Wait for PR 333 |
| design-library-11 | The reference graph stops at about 1,225 screenshots | See findings file | Not checked | Owner decision; a "graph is full" message is the small step |

### Low, or low to medium

| Finding | Problem | Check | Next |
|---|---|---|---|
| planner-1 | The static ratchet and its 69 tests run in no workflow | Confirmed | One step in `foundation.yml` |
| planner-2 | A proxy's 502, 503 or 504 reads as a refusal, so saving again stores it twice (`services/planner/public/js/api.js:67`) | Confirmed | One-line fix |
| planner-3 | A backup of over 5,000 items cannot be restored (`services/planner/planning/store.py:729`) | Confirmed | `max_items` parameter |
| planner-4 | Local checks leave out Social (`tools/ci/local-checks.mjs:18-23`) | Confirmed | Add the group; fix the docs |
| social-5 | "Start draft" can cut an emoji in half (`modules/social/workbench/citation.ts`) | Confirmed | Cut by code point |
| social-8 | A compatibility check expects a 2 MB cap; it is 16 MiB (`tools/social-compat/fieldnotes.compat.test.ts:352-359`) | Confirmed | Fix the test |
| social-9 | An unreadable file fails silently and drops the files after it (`modules/social/workbench/imports.ts:72`) | Confirmed | Name the file and carry on |
| work-3 | A refused Alt+arrow in Calendar moves the month and loses focus (`modules/work/views/Calendar.tsx:228-243`) | Confirmed | Check before moving |
| design-library-5 | An address over 2,048 characters once encoded makes the library unreadable (`modules/design/references/src/provenance.ts:44`) | Confirmed | Return null |
| design-library-12 | Each producer test run leaves 104 temporary folders | Not checked | Clean up in one `after()` hook |
| host-2 | A Jones action contacts other environments first (`jones-code/host.ts`) | Not checked | Check |
| host-4 | The saved catalog waits for a folder picker or a slow gallery (`sources/host.ts`) | Not checked | Check |
| host-5, host-7 | Gallery files load one at a time; a page that redirects at once is sometimes refused | Not checked | With host-4 and host-6 |
| renderer-4, 6, 7, 9, 10 | Search on every key; focus lost on recheck; Settings return place; "Unknown" for a second; Alt+Left in tabs | Not checked | Check |
| design-boards-2, 4 to 8 | Focus after "Add version"; repeat citation; test harness; refused numbers; preview Compare page; a script that skips 36 of 334 test files | 6 tested with 1; the rest not checked | Check |
| wiki-6, 7 | Old lists after a reindex; over 100,000 terms forces a rebuild at each launch | 6 reproduced; 7 not checked | Check |
| wiki-8, 9 | Documents give a wrong Node version and describe old CI | Not checked | Fix the README and `docs/dev-preview.md`; the `AGENTS.md` points are the owner's |
| design-app-1, 7, 8 | Intermittent journey test; saved links reported missing; projects over 2,048 versions not opened by Quick Open | 1 partly checked | Check |

**Report only, no fix planned:** design-library-7, 8 and 10; social-2, 4, 6, 7 and 10; host-3 and 9; work-5 and 6 (these wait for PRs 313 and 316).

## Half done

**design-library-1 and 2**, in `modules/design/requests/ui/DraftEditor.tsx` and `modules/design/requests/test/ui.typing.test.tsx`. The 8 new tests pass; 7 of them fail on the old code.

- **Changed on purpose:** Freeze is held while refused text is on screen, and the title's `maxLength` is gone because it cut pasted text silently.
- **Still to do:** the other requests and app tests, typecheck, static ratchet, compatibility check, a real browser check, and the `design.request-draft` UI map card.

The patches in `hardening-paused/trial-fixes/` were tried only in scratch copies. All seven apply cleanly to `44199ee`. `social-1.patch` is an experiment, not a finished fix.

## Sub-agents

Each swept its own area, then tested another's findings. All nine have stopped.

| Sub-agent | Own area | Was doing at the pause |
|---|---|---|
| planner | Planner, CLI, CI tools | Finished checking design-library and work; reading code for its fixes |
| social | Social service and module | Checking host; only host-6 finished |
| work | Work module | Finished checking social and work-7; no fix started |
| host | Electron host, updater | Checking wiki; only wiki-5 finished |
| renderer | Desktop screens, shared UI | Checking design-boards; only 1 finished. Stopped by the usage limit |
| wiki | Wiki, documents | Checking design-app; only 4 finished |
| design-app | Design app, storage | Checking design-library-10; 9 finished. Stopped by the usage limit |
| design-boards | Canvas, projects, annotations, compare | Checking renderer; only 2 finished |
| design-library | Requests, references, connector, discovery | Fixing: 1 and 2 written, 3 being read |

`renderer` and `design-app` left no pause note, so the lead wrote theirs from their files.

## Tests on this branch

- **Pass:** `modules/design/requests/test/ui.typing.test.tsx`.
- **Not ready to keep:** in `modules/work/views/test/zz-harden-calendar.test.tsx`, tests 2 and 3 are dropped candidates. In `apps/desktop/electron/sources/queue.test.ts`, the third test only measures.
- **Contain failures on purpose:** the other new test files (some also hold passing control tests), and the cases added to four existing files: `services/social/tests/test_runs.py`, `apps/desktop/src/wiki-references.integration.test.tsx`, and `quick-open.test.ts` and `reference-reads.test.ts` in `modules/design/app/compose/test/`.
- **Not in place yet:** the failing test for work-7 is `hardening-paused/scripts/work/disproof/triage-n.test.tsx`; it belongs in `modules/work/nav/test/`. The tested text of all five Work fixes is in `hardening-paused/scripts/planner/workui/fixes.mjs`.
- `zz-harden`, `renderer-repro` and `hardening-wiki` are working names; rename them before use.

This combined branch has not been built, typechecked or tested as a whole.

**Checks on unchanged main:** CI on `44199ee` was green. Sub-agents ran the CLI, Planner, Wiki and Design section tests. The only failures not caused by the new tests were one Planner Python test and one Design producer test, both because this machine runs as root. The full root Vitest suite, a full typecheck, macOS and the packaged app were not run.

## Owner decisions

1. Where Design project versions and the reference graph should live, or whether to raise the 2,000,000-byte limit (design-app-2, design-library-11).
2. host-1: checking Jones status during a first sign-in ends "authorizing" and allows a second sign-in to start.
3. host-8: the development tag release would build and then skip publishing. Repair that route or retire it.
4. `AGENTS.md` allows merges only into `work/hq-foundation`, but PRs 325, 328 and 332 merged into main. It also leaves out Wiki.
5. Whether the Wiki should refresh itself. Loading a stored index blocks launch for over a second at 5,000 pages.
6. A Jones project with a non-loopback `http://` preview address hides all Jones projects. A test pins this today.

## Next steps, only after the owner says to resume

1. Finish the checks marked above, starting with design-app-2, 3 and 6, host-4, wiki-4, and renderer-1 and 3.
2. Finish design-library-1 and 2, then make the confirmed fixes, one commit each, with a test that failed before.
3. Update the UI map for screen changes, and `tools/updater/packaging/compatibility-registry.json` once per pull request. Ten open PRs edit that file: 310, 312, 313, 315, 316, 317, 318, 320, 322 and 327.
4. Start the pull request branches from main, not from this branch. Open at most three: Design; desktop app (Work, Social, Wiki, shell, host); services, CI and documents.
5. Run further sweeps: stop after two in a row find nothing, or after five in all.
