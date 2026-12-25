# Fix brief (phase 3)

Fix only the findings the lead names in the go-ahead message. The shared brief (BRIEF.md) still applies.

1. Read the verdict for each finding in $S/disproof/<area>.md first. Where the verdict corrects the fix, follow the verdict.
2. Put a test in the area's own style and in a file or folder a CI runner already claims (for Design, the globs in .github/workflows/design-sections.yml). Give it a plain name: no `zz-harden`, no finding ids, in names or comments. Show that it fails on the old code for the right reason, then passes.
3. Make the smallest change in the style of the code around it. No refactoring, renaming, reformatting, new options or new dependencies. Never delete, skip or weaken an existing test. If an existing test must change, stop and tell the lead why.
4. If the change alters what a person sees or can do, update the matching docs/ui-map card and docs/ui-map/registry.json, and run apps/desktop/src/ui-map. Keep those edits small, because many open PRs edit the same files.
5. If a changed file is fingerprinted, `node tools/updater/packaging/compatibility.cjs` fails. Do not edit the registry yourself: tell the lead which group changed. The lead updates it once per PR.
6. Remove reproductions and dropped candidates that you are not turning into committed tests. Copies in $S are fine.
7. Before you commit: run the affected tests, the matching typecheck (through `heavy`), `node tools/static-ratchet.mjs --check`, and `git diff --check`. Run independent checks at the same time in one call. Then read your whole diff once as a critical reviewer.
8. Commit on your local branch: one commit per finding, or one for findings that share the same lines. Subject: a plain sentence saying what now works, like the repository's own history ("Keep the title's spaces while it is typed"). Body: what went wrong and why, in two or three short lines. No finding ids, scratch paths, personal details or security detail. End every message with these two lines after a blank line:

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_019C7unYoAZuA9srXgvMsZHx

9. Do not push. Do not touch another agent's files.

Memory: `bin/memcap` now also watches child processes, so `memcap 1500 node --test <file>` is safe.

Report: for each finding, the commit, the test that failed before and its old failure text, the checks you ran with their results, the ui-map and fingerprint state, and anything you decided not to fix and why. Append it to $S/fixes/<area>.md as you go.
