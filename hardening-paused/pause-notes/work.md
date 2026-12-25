# work: state at the pause

## Doing at this moment
Phase 2 was done and the work-7 check was finishing. Phase 3 (fixes) had been approved but NOT started: no source file in /home/user/hq-wt/work is changed and nothing is committed. None of my processes is running.

## Finished
- Phase 1 findings: findings/work.md (work-1 to work-6).
- Phase 2 verdicts on Social: disproof/social.md. social-1 confirmed, but the proposed guard is not enough. social-3 confirmed on main and PR 315, for Archive, Undo and Restore, with a tried fix (work/social-3-fixed-actions.ts; all content tests pass: 158 on main, 187 on 315). social-5, 8 and 9 confirmed, all low.
- work-7: confirmed, verdict added at the end of disproof/work.md.

## Fixes committed or half done
None.

## Not written down elsewhere
- N in an open menu outside the board probably still opens quick capture after the work-7 fix, because Menu type-ahead does not call preventDefault. Read in the code only. `node work/nkey/menus.mjs base` and `... fix` would settle it; it has never run.

## Uncommitted tests in my worktree (none is a committed test yet)
- views/test/zz-harden-review-repeat.test.tsx: a held D marks 5 captures done; a held N sends 5 patches (work-1). Mounted without the Work shell; in the app a held N opens capture instead.
- views/test/zz-harden-calendar.test.tsx: test 1 = a refused Alt+arrow changes the month (work-3); test 4 = the quiet-after change reverts another device's week start (work-5). Tests 2 and 3 are dropped candidates and must be removed.
- live/test/zz-harden-check-offline.test.ts: Check says "unsupported" before the Planner version is known (work-4).
- capture/test/zz-harden-ime.test.tsx: Enter during text composition saves the capture (work-6).
All paths are under modules/work/. work-7's failing test is work/disproof/triage-n.test.tsx, written by `planner`.

## Next steps, in order
1. work-1 with work-7: Review.tsx `triageKey`, `if (event.repeat) return;` directly after the preventDefault/stopPropagation line for write keys, and no openItem on a repeated Enter; arrows keep repeating. DraftsPanel.tsx `useCaptureShortcut`, listen on `document` and act only when the target is inside the Work root.
2. work-2: board/moves.ts `moveMenuEntries` finds the card's status and index once, no cache. A test ties every flag to `resolveMove` for every card, filtered and unfiltered, and for an unknown id.
3. work-3: Calendar.tsx `onChipKey` checks `planningBlock` after `if (!patch) return;`, announces the reason and returns. The test asserts focus as well as the month. A move the Planner refuses after it was sent stays as it is.
4. work-4: only once `planner` has confirmed it. There was no verdict yet when I stopped.
5. work-5 and work-6 wait for PRs 313 and 316.
6. Turn the zz-harden tests into plainly named ones and remove the rest. Run the affected tests, typecheck, static ratchet, compatibility check and `git diff --check`. One commit per finding, no push. Report in fixes/work.md.

Paths without a leading slash are under the shared scratchpad, except those under modules/work/. The scratchpad does not survive a new container, so anything the resumed work needs should be copied out of it.
Nothing here is exploitable or private.
