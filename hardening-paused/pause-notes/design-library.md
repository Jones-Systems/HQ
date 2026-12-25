# design-library: paused 2026-12-25

Worktree /home/user/hq-wt/design-library, branch cloud/harden-20261225-hq-design-library, at 44199ee. Nothing committed, nothing pushed,
no stash, no process of mine running. A patch of everything uncommitted: $S/design-library/paused-worktree.patch
($S is /tmp/claude-0/s/438329747010/scratchpad). Findings with evidence: $S/findings/design-library.md.

## At the moment of the pause
Phase 3, asked to fix 1, 2, 3, 4, 5, 9 and 12. Fix 1 and 2 were written. I was reading the connector controller for fix 3 and had not edited it.

## Finished and committed
None.

## Half done: findings 1 and 2, uncommitted
- Files: modules/design/requests/ui/DraftEditor.tsx (changed), modules/design/requests/test/ui.typing.test.tsx (new).
- What it does: the title and description show the text as typed while the draft still holds its stored form, tied to the draft id, so a
  reconciled, recovered or frozen draft wins. The title is stored without outer spaces. Refused text stays on screen with "Not saved. Use up
  to N characters." or "Not saved. Remove the hidden character, such as a tab or a page break."
- Three choices the lead should know about: Freeze is held while refused text is on screen, otherwise it would record older text than the
  screen shows. The title's existing maxLength=300 is removed, because it cut pasted text silently. "Ask" and the clarification answer use
  the same check and now show their reason over 4,000 characters.
- Test result: 8 of 8 pass on the new code. On the old code 7 of 8 fail, for example "expected 'Fixtheheader' to be 'Fix the header'". The
  eighth ("a draft that changes underneath replaces the typed text") passes on both and guards the new code.
- NOT done: the rest of the requests tests, app section tests, typecheck, static ratchet, git diff --check, fingerprint check, real Chrome,
  ui-map card `design.request-draft` (docs/ui-map/surfaces-design.md and registry.json, states), and the final read of the diff.

## Not started
- 3: no code changed. Plan for modules/design/connector/src/controller.ts: rename the present `load` body to `read`, and let `load` record a
  read error on failure and clear it on success. `sendGate` returns that reason ("The saved state could not be read. Refresh saved results.").
  The three `finally` blocks clear busy, try `load`, swallow only its error, always emit, and keep the action's own result. Still to check:
  after a failed `get` the lifecycle would read "not sent", which is also wrong, so hide it or say so while the read error stands.
- 4: modules/design/references/src/graph-service.ts. Trust images already recorded `present`; keep re-checking those recorded missing; one
  damaged file (hasBlob throws) must not stop later imports reaching the graph.
- 5: modules/design/references/src/provenance.ts:44, return null when the encoded address is over 2,048 characters.
- 9: modules/design/discovery/src/adapters/jones-projects.ts, per $S/disproof/design-library-2.md: refuse only an address with a password,
  for every protocol; keep the project without a remote when normalizeRemote returns nothing. Leave titles and the pinned refusals alone.
- 12: modules/design/references/producer/test/fixtures.ts, remove the temporary folders in one after() hook.

## Uncommitted tests in the worktree
- modules/design/requests/test/ui.typing.test.tsx: passes with the uncommitted DraftEditor.tsx (1, 2).
- modules/design/connector/test/reload.test.ts: FAILS on purpose, proves 3 (panel stays "Sending…" when the read after a send fails).
- modules/design/references/test/library-reopen.test.ts: FAILS on purpose, 2 tests, proves 4 (21 presence checks, 1 expected) and 5
  (a long encoded address makes the library read-only).

## Tests I removed from the worktree on the lead's instruction, kept in $S/design-library/
- jones-remotes.test.ts (9). Needs changing to the confirmed scope before use: its title case is not to be fixed.
- motion-editing.test.tsx (10, reported only).

## Report only, do not fix
- 7, 8, 10, 11 (details in the findings file). 11 may later get a small "graph is full" message.

## Not written down elsewhere
- Read only, not proved: when the read inside the controller's `select` fails, the panel says nothing and the old record stays beside the newly
  chosen destination. The plan for 3 would hold Send there too.

## Next steps, in order
1. Finish 1 and 2: ui-map card, requests and app section tests, typecheck, ratchet, Chrome check, commit.
2. 3, then 4 and 5, then 9, then 12, one commit each, following $S/FIX.md.
3. Append the report to $S/fixes/design-library.md. That file does not exist yet.
