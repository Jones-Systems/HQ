# wiki findings

effort: xhigh

Status: in progress. Each finding is appended below once proved. "Leads" are NOT proved; do not act on them.

## Leads (unproven, from reading the code)
- L1 PROVED, see wiki-1.
- L2 PROVED, see wiki-2.
- L3 PROVED for one missing blob, see wiki-3.
- L4 core/src/snapshot.ts MAX_TERMS_PER_PAGE 100000: the builder does not enforce it, so one huge page may make every stored snapshot unreadable and force a rebuild on each start.
- L5 PROVED, see wiki-4.
- L6 ui/src/cache.ts: cached search/topics/backlinks may be served for 60 s after a reindex.
- L7 core build/index work runs synchronously in the Electron main process; measure blocking on several thousand pages.
- L8 processEmphasis / `[[` scanning: possible superlinear cost on pathological pages.

## Proved findings
Tests: uncommitted `modules/wiki/core/test/hardening-wiki.test.ts` in /home/user/hq-wt/wiki (copy: $S/wiki/hardening-core.test.ts).
Run: `cd /home/user/hq-wt/wiki && node --test modules/wiki/core/test/hardening-wiki.test.ts`.

### wiki-1 (medium) An aliased wiki link inside a table is always broken
- `modules/wiki/core/src/markdown-block.ts:184` `splitRow` keeps the `\` of an escaped `\|` in the cell; `markdown-inline.ts` then splits the wiki link at `|`.
- Trigger: `| [[Retry Policy\|retries]] |`, the only way to write an aliased wiki link in a Markdown table. Effect: target is `Retry Policy\`, so the link shows as missing, and the target page has no backlink. Code spans show a stray backslash (`` `x\|y` `` renders `x\|y`; GFM says `x|y`).
- Evidence: tests in `wiki-table-escapes` fail: actual `{kind:'missing', label:'Retry Policy\\'}`, expected page retry.md; actual `` `x\\|y` ``, expected `` `x|y` ``.
- Against: README calls the parser "CommonMark-lite"; plain text cells already look right. But the existing test is named "GFM tables: ... escaped pipes", and nothing documents this case as excluded.
- Fix: in `splitRow`, append `|` (not `\|`) when `ch === '\\' && s[i+1] === '|'`. The snapshot must be rebuilt: bump INDEX_RULES_VERSION (profile.ts). Files: markdown-block.ts, profile.ts, markdown.test.ts.

### wiki-2 (medium) A table written directly under a line of text is shown as raw pipes
- `modules/wiki/core/src/markdown-block.ts:395-409` (paragraph loop) never checks for a table header + delimiter row.
- Trigger: `The options are:\n| A | B |\n| --- | --- |\n| 1 | 2 |` (GitHub and cmark-gfm render a paragraph and a table). Same inside a list item. Effect: the whole table is one paragraph of pipe text.
- Evidence: test `wiki-table-after-paragraph` fails: actual `p["The options are:\n| A | B |\n| --- | --- |\n| 1 | 2 |"]`.
- Against: "CommonMark-lite"; a blank line avoids it. Not documented as excluded.
- Fix: in the paragraph loop, stop when `l` includes `|`, a next line exists and `delimiterAlign(next, splitRow(l).length)` is not null. Files: markdown-block.ts, profile.ts (same version bump), markdown.test.ts.

### wiki-3 (medium/low) A page whose blob is missing from the object store silently disappears from a "ready" index
- `modules/wiki/core/src/node-git-source.ts:175-178`: `git ls-tree -l` prints size `BAD` and exits 0 for a missing blob; parseLsTree counts it as "other" and drops it. Core README and build.ts say any source failure aborts the build; this path escapes that rule.
- Trigger: a bare repository with one missing blob (interrupted copy, pruned alternate). Effect: state `ready`, the page is absent from search, topics and links, and links to it are "missing"; nothing tells the user. Only a counter (skippedOther) records it.
- Evidence: test `a tree with one missing blob ...` fails: actual `['ready', 1]` for a two-page repository.
- Against: needs a damaged repository, and dropping one page keeps the rest readable. But a documented rule is broken, and the other missing-blob path does abort.
- Fix: for size `BAD` return the entry with `size: null` (the port already allows null), so readBlob answers not-found and the build fails as documented. Files: node-git-source.ts, git-adapter.test.ts.
- Disproved part: a blobless partial clone is reported `unavailable` (ls-tree exits 128), as it should be.

### wiki-4 (medium, most visible) The Wiki stays on "Indexing" forever when the first index takes longer than about 4 seconds
- `modules/wiki/ui/src/status.ts:72` `STARTUP_RETRY_DELAYS_MS = [250,500,1000,2000]`; the effect at `:171-181` stops after the 4th retry (3.75 s) even while a namespace reports `building`. The shell's own 8 s re-read (`apps/desktop/src/settings/DataSources.tsx:94-107`, not my area) only updates the rail; it never tells the Wiki module.
- Trigger: HQ opens on the Wiki (or a page link) while an index is being built for more than ~4 s. The build runs in the background after every launch where the branch has moved, and sources are indexed one after another. Effect: the card keeps saying "Indexing, 0 pages, Preparing the first index", has no Browse button and pages opened by link stay "Index unavailable" until the user presses "Check status" or leaves the Wiki. A second repository still waiting its turn shows "Unavailable. Check the repository in Wiki settings."
- Evidence: (a) `node --test modules/wiki/ui/test/hardening-wiki.test.ts` (copy: $S/wiki/hardening-ui.test.ts): the 3 s case passes, the 6 s case fails after a further 60 s. (b) Real bridge + runtime + module with a 5,000-page repository: `$S/bin/heavy node $S/wiki/e2e.ts 5000` printed `both indexes ready in the host at 6.6 s` and, at 16.7 s, `BusinessLessons Indexing 0 pages ... Preparing the first index`.
- Against: the cap is deliberate ("so a missing repository cannot cause endless reads") and a manual button exists. But the reason only covers `unavailable`; `building` always ends (host.ts clears it in `finally`).
- Fix: while any namespace is `building`, keep re-reading at the last delay (2 s); keep the four-try cap for `unavailable`, and start it again when a build ends. Files: ui/src/status.ts, ui/test/home.test.ts.

### wiki-5 (medium, speed) Building an index freezes the whole HQ main process for about 2 seconds per 5,000 pages, and keeps 145 MB it never uses
- `modules/wiki/core/src/build.ts:147-157`: term counting (tokenise + sort) for every page runs in one synchronous `pages.map` after all blobs are read. `modules/wiki/core/src/namespace-index.ts:158,195`: each page's `terms` table and the whole snapshot stay referenced after the postings are built; nothing reads them again.
- Runs in the Electron main process (`apps/desktop/electron/wiki-host.ts` imports the runtime in-process), starting at launch (the shell's first `status` call opens it). While blocked, window input, menus and every IPC call wait.
- Evidence (synthetic 5,000 pages, 19.3 MB, 500 words each; `$S/bin/heavy node $S/wiki/bench.ts 5000`): first index longest block 1,967-2,509 ms, ready in 4.9-6.5 s, heap 500-513 MB. `mem-run.ts`: live index 295 MB, 151 MB without the term tables.
  Scratch copy with the two changes below (`$S/wiki/exp`, `bench-exp.ts`): longest block 679-708 ms, heap 389-392 MB, same ready time.
- Against: only noticeable on large wikis; 1,000 pages block for 467 ms. Later launches load the stored index instead (1.1-1.3 s block, mostly JSON.parse 0.6-1.1 s; not fixed by this).
- Fix: call `countTerms` in the `mapPool` step, right after `analyzePage` (each blob read already yields there); build `IndexedPage` without `terms` and keep only the snapshot header. Same snapshot bytes, no version bump. Files: core/src/build.ts, core/src/namespace-index.ts (types), host.ts only if types need it.
- Speed elsewhere is fine at 5,000 pages: search 3-6 ms, getPage 1 ms, backlinks <0.1 ms, topics 6 ms.

### wiki-6 (low/medium) After a reindex, topics, search results and backlinks already seen are shown from the old index for up to a minute
- `modules/wiki/ui/src/load.ts:103` (`RESOURCE_MAX_AGE_MS`) with `modules/wiki/ui/src/cache.ts:127` (`invalidate`, which nothing in the app calls) and `status.ts:113` `useIndexChange`, which refreshes only the view that is mounted when the index changes.
- Trigger: look at Topics (or a search), open a page, reindex in Settings, go back to the same list within 60 s. Effect: the old list or "no results" is shown and stays for as long as that view is open, with no note. This is what someone does right after "I cannot find my new page, reindex".
- Evidence: `node --test --test-name-pattern=wiki-6 modules/wiki/ui/test/hardening-wiki.test.ts` fails: `topics come from the new index: 4 !== 1`.
- Against: a one-minute cache is deliberate and tested ("a revisit inside a minute does not ask again"). But the app already knows the index changed, and refreshes the open view for exactly this reason.
- Fix: in the root status hook, when a namespace's `indexedCommit` changes, call `cache.invalidate()` for its lists before the view renders them. Files: ui/src/status.ts (or view.ts), ui/test. PR 310 edits load.ts and common.ts nearby, not these lines.

### wiki-7 (low) One page with more than 100,000 different words makes HQ rebuild the whole index on every launch
- `modules/wiki/core/src/snapshot.ts:96,184` rejects a stored page with more than 100,000 terms; `build.ts:58-76` writes such pages without that limit.
- Trigger: a page under the 2 MiB cap with >100,000 distinct tokens (an ID list or data dump of about 720 KB). Effect: every stored snapshot is refused on read, so each start re-reads and re-indexes all pages.
- Evidence: `node $S/wiki/terms.ts` -> `launch 1/2/3: ready, blobs read 2 (0 = stored index used)`.
- Against: rare page shape; results stay correct, only start-up is slow.
- Fix: set the read limit to what a page at the byte cap can hold (a term needs at least 2 bytes with its separator: MAX_PAGE_BLOB_BYTES / 2). Files: core/src/snapshot.ts, core/test/index.test.ts.

### Lead from the coordinator: did a hostile page grow a process to 12 GB? Not reproduced with patho.ts
- `patho.ts` printed all 31 cases, including the last, so it finished; it does not look like the process that was killed (I did not record its pid, so I cannot rule it out by pid).
- Re-measured one case per process under `memcap 1500`, at 64, 256, 512, 1024 and 2048 KB (`$S/wiki/patho-all.sh`, results in `$S/wiki/patho-all.txt`): 0 of 155 runs stopped. Highest peak 790 MB ("loose list", 2 MiB), next 512 MB (64-column table). Time and memory grow about linearly; slowest single step 4.2 s ("definitions" at 1 MiB, noisy: 1.2 s at 1.27 MiB).
- Full host path (build, store, reload, getPage, validation, structured clone) for nine link-heavy or list-heavy pages at 64, 256, 1024, 2048 KB (`$S/wiki/hostpage.sh`): 0 of 36 runs stopped by the 1,500 MB cap, highest peak 683 MB. Worst growth: thousands of links to names shared by 50+ pages: 339 MB at 128 KB, 552 MB at 256 KB, 764 MB and a 3.2 s getPage at 384 KB; from 512 KB the 200,000-node limit turns the page raw (214-342 MB). Only a deliberately built repository does this, and it stays under 1 GB.
- `patho.ts all` again in one process under `memcap 1500`: completed, not stopped. Conclusion: not my script, no finding, no SECURITY item.

### Added evidence for wiki-1 and wiki-2 (public GFM sources, read 2026-12-25; copies in `$S/wiki/gfm/`)
- wiki-1: GFM `spec.txt:3371`: "Include a pipe in a cell's content by escaping it, including inside other inline spans"; its example renders a code span holding `\|` as `<code>|</code>`. HQ keeps the backslash. Wiki links are not part of GFM, so that half rests on HQ's own `[[target|label]]` syntax.
- wiki-2: cmark-gfm `test/extensions.txt:475`: "a table can be recognised when separated from a paragraph of text without an empty line", expecting a paragraph and then a table. The prose of the specification does not state this rule; the reference implementation's test does.

### wiki-8 (low) The README tells people to use a Node version the project excludes, partly for a security fix
- `README.md:9` says "Requires Node.js 22.18+ (the `engines` floor ...)". `package.json` has `^22.22.2 || ^24.15.0 || >=26.15.1`; commit e826145 raised part of it "for CVE-2026-143945".
- Trigger: installing Node 22.18-22.22.1, or 23, 25, 26.0-26.15.0. Effect: npm only warns (the repo has no .npmrc), so people stay on a version the project ruled out. I did not install such a version to see what else breaks.
- Against: type stripping does work from 22.18, and modules/wiki and tools/hq-cli state that as their own floor.
- Fix: quote the real range. Files: README.md. No open PR touches it.

### wiki-9 (low) Two documents describe CI as it no longer is
- `docs/dev-preview.md` last sentence: "the current Foundation workflow does not discover dev-preview tests". `.github/workflows/foundation.yml:46` runs `tools/dev-preview/test/**/*.test.mjs`, and `design-sections.yml:88` runs the other tooling suite. An agent would think these tests are unprotected, or add a second hook.
- `README.md:3` and its verification paragraph name only Planner under services and only the Foundation, Design and CLI/Planner workflows; `services/social` and `social-service.yml` exist. `AGENTS.md` says HQ has "Design, Social and Work domains", without Wiki.
- Fix: correct those sentences. Files: docs/dev-preview.md, README.md, AGENTS.md. No open PR touches them.
- Not worth a change alone: `modules/wiki/ui/design-20261103.md:6` links a missing file; three ui-map cards name a missing evidence folder (`docs/design/settings/evidence/after-20261103/`), and PRs 312, 317, 318 and 322 edit two of those cards.

## State of the leads
L1-L3 and L5: see wiki-1 to wiki-4. L4: wiki-7. L6: wiki-6. L7: wiki-5. L8: disproved. Nothing is fixed. Only the change in wiki-5 was tried, in a scratch copy; the other fixes are untested proposals.

## For the owner (no fix proposed)
- `AGENTS.md` allows merges into `work/hq-foundation` only and says it does not authorise foundation to main. Recent pull requests (#325, #328, #332) merged straight into `main`. The written policy and the practice differ.
- The Wiki notices new commits only at launch or through Recheck/Reindex. Left open, HQ keeps calling an older index "Ready" and "current". An automatic refresh would be a new feature.
- Loading a stored index on launch blocks the main process for 1.1-1.3 s at 5,000 pages, mostly one JSON.parse of a 57 MB file. Removing that needs a worker or another file format.

## Suspected and disproved
- Blobless partial clone shown as an empty ready wiki: it is reported unavailable.
- Hostile Markdown running away in time or memory: about linear and bounded (see above).
- Stored snapshots refused, or reads answering "internal", on odd content: 32,905 random wikis (odd names, control characters, broken Markdown and front matter), 0 problems (`$S/wiki/fuzz.ts`). wiki-7 is the only size case found.
- Slow search, backlinks or topics at 5,000 pages: about 20 ms at worst.
- Page history growth: capped at 100 visits; UI cache capped at 300 entries (by reading).
- Page graph cost: draws 8 nodes at a time and makes no extra reads (existing test).
- Quit waiting on a hung read: limited by the 30 s read timeout (by reading only, not run).

## Checks run
- `npm test --workspace @hq/wiki`: 864 tests, 858 pass, 6 fail; the 6 are my reproductions. No skipped tests.
- Wiki Electron tests and the ui-map test: 37 pass. Wiki typecheck: clean.
- Documented commands that worked as written: `npm run dev:web`, `local-checks.mjs --list`, both service launch commands, `validate-sources.ts`, the dev-preview `--help` screens. `npm run preview` started and answered 404 because this worktree has no renderer build.

## Not covered
- `capture.mjs`/`serve.mjs` sessions (no Electron download or bwrap here; the tool stops with a clear message), `npm run dev`, `npm start`, `npm run build`, the Planner and Social suites, the shared-guidance enrolment recipe, and the click-by-click steps in design-in-hq.md.
- The installed app, macOS and Windows. Freeze times are from Node, not Electron.
- UI-map cards were checked for broken links and paths only, not card by card against the screens. Wiki CSS was not reviewed.
