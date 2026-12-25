# host: state at the pause

**Doing at this moment:** phase 2, trying to disprove the Wiki findings. I had just finished measuring wiki-5 and was about to read what the compatibility fingerprint controls.

**Fixes finished and committed:** none. No commit was made in this worktree; it is still at 44199ee.

**Fixes half done:** none in the worktree. Scratch only: scratchpad/host/wiki-disproof/fix5 is a copy of the Wiki with the wiki-5 change, used for measuring. Core tests 310 of 310 and script tests 139 of 139 pass there. No typecheck and no desktop runtime tests were run on it.

**Findings and verdicts, all written down:**
- scratchpad/findings/host.md: host-1 to host-9 with evidence. host-8 now quotes the GitHub documentation: it is proved by documentation, not by a run.
- scratchpad/disproof/wiki.md: wiki-5 CONFIRMED. The other Wiki findings have notes but no verdict.
- Lead's decisions: host-1 and host-8 go to the owner, host-3 is left alone. `social` was testing the rest; I have not seen its verdicts.

**Failing tests, uncommitted in /home/user/hq-wt/host** (also in scratchpad/host/failing-tests.patch):
- apps/desktop/electron/jones-code/authorizing.test.ts: host-1. A status check during a first sign-in ends "authorizing" and lets a second sign-in start.
- apps/desktop/electron/jones-code/locator.test.ts: host-2. A call for one destination first contacts another environment.
- apps/desktop/electron/sources/queue.test.ts: host-4 (two failing tests: `list` waits for the folder picker and for an unreachable gallery) and host-5 (one passing test that only measures and logs; do not commit it as it is).
- host-6 and host-7 have no unit test yet, only the probes in scratchpad/host/probe, which need the unpacked Electron in scratchpad/host/electron-dist.

**Processes:** none of mine are running. At 08:01 UTC an Electron and Xvfb started by `social` (scratchpad/social/probe/probe.mjs) were running from my unpacked Electron. I left them alone.

**Next steps, in order:**
1. Finish the Wiki verdicts: wiki-4 (try the fix, count reads while building), wiki-1 and wiki-2 (GFM rules, prose with pipes and dashes), wiki-6, wiki-3, wiki-7, then the fingerprint question.
2. Read the verdicts on host-2, 4, 5, 6 and 7.
3. Fix the ones that hold, in this grouping: host-6 with host-7 (preview/host.ts), host-4 with host-5 (sources/host.ts), host-2 (jones-code/host.ts). None of these files is in the compatibility registry.
4. Still uncovered: macOS, the updater suite, hq-records, apps/desktop/scripts, parts of test-support and three contracts files.

Nothing here is exploitable or private.
