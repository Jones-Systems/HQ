# Verdicts on the Wiki findings, by `host` (paused, incomplete)

Effort: xhigh. Everything ran in /home/user/hq-wt/host at 44199ee and in scratch copies under scratchpad/host/wiki-disproof. The reproductions were copied in, run and removed. Only wiki-5 has a verdict.

## wiki-5: CONFIRMED (medium for large repositories, low at about 1,000 pages and below)
- Speed, real desktop runtime, two runs each, synthetic 500-word pages (`bench-base.ts` against `bench-fix5.ts`, busy 4-core machine):

| Pages | Longest block now | With the change | Index ready now | With the change |
| --- | --- | --- | --- | --- |
| 1,000 | 485-487 ms | 111-147 ms | 1.36-1.46 s | 1.44-1.58 s |
| 5,000 | 2,568-2,745 ms | 806-952 ms | 6.8-7.0 s | 6.9-8.0 s |

- Memory, real desktop runtime with a stored 5,000-page index after a forced collection (`heap.ts`, two runs each): 284 MB now, 140 MB with the change. At 1,000 pages the index alone goes from 70 to 35 MB (`same.ts`). My first comparison showed no saving, because my script held the snapshot itself; I corrected it and ran it again.
- No later reader of the term tables: `page.terms` is read only at namespace-index.ts:174, while the postings are built. host.ts uses only commit, ref, commitTime, indexedAt and profileKey of the kept snapshot. The snapshot is written before the index is created (host.ts:301-305).
- Snapshot unchanged: same length and same sha256 (first 16 digits compared) with a fixed time at 1,003 pages (dbbddb7b329bc3e3) and 5,003 pages (3aba8ff077608277). The set includes an empty page, a not-text page and one with unusual frontmatter. No version bump needed.
- Tests on the changed copy: modules/wiki/core/test 310 of 310, core/scripts/test 139 of 139. Not run: typecheck, desktop runtime tests.
- Against: the index is not ready sooner. Later launches still block 1.3-2.1 s at 5,000 pages while the stored index is read, with or without the change.
- Fix: right and small. Better to narrow the types (`Omit<SnapshotPage, 'terms'>`, `Omit<IndexSnapshot, 'pages'>`) than to store empty arrays, so a later reader fails the typecheck.

## No verdict yet: what I have so far
- Reproductions, run in my worktree: wiki-1 (2 tests), wiki-2, wiki-3 (missing blob), wiki-4 (6 s case; the 3 s case passes) and wiki-6 all fail as the finding says. Logs: core.log and ui.log in scratchpad/host/wiki-disproof.
- wiki-4, from reading: I found no other event that refreshes the Wiki. The shell's 8 s read never raises statusVersion (DataSources.tsx loadWiki); only a source change, a check or an open Settings panel does (wiki-changes.ts). Changing project or section remounts the Wiki and starts the four tries again. `building` always ends: every Git step has a limit (15 s, 60 s, 30 s) and host.ts clears it in `finally`. So re-reading while building should end too. The fix itself was not tried. A repository waiting its turn is reported as `unavailable` by the service although the admin status says `indexing`; the proposed fix does not change that wording.
- wiki-1, from reading: a page's own links are parsed when it is opened, but backlinks come from the stored index, so the version bump is needed. modules/wiki/core/README.md states the version is 2 and would need the same change; the finding does not list it.
- Version bump, from reading: one rebuild per configured repository on the next launch. The stored file has the same name with another key, so an older HQ after a rollback refuses it and rebuilds once too. Not run.
- wiki-6: only reproduced. The flash and repeated-read questions are open.
- wiki-2 (ordinary prose turning into a table), wiki-3 (the other side), wiki-7 and the meaning of a changed fingerprint: not started.
