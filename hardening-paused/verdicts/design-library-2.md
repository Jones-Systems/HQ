# Verdicts on design-library-9 and -10, by design-app

## design-library-9: CONFIRMED BUT (MEDIUM, two of the three triggers; a smaller fix)
Path followed: `t3_project_list` -> `apps/desktop/electron/jones-code/projects.ts` readProjectInventory (does not look at remotes) ->
`apps/desktop/electron/sources/host.ts:152` mapper -> `catch { return; }` -> `registry.json` -> `list` -> Design source tiles.
- Reproduced in my worktree (copy removed after): `node --test …/adapters/jones-remotes.test.ts` 3 of 3 fail with the reported errors.
- Worse than reported on a working set-up. One good project enrolled, then a second one with an odd remote, then Refresh
  ($S/design-app/p2/jones-host.test.ts, real source host): `stale | Refresh incomplete. Showing the last successful catalog. | one:offline`.
  The good project turns `offline`, so its live preview and pairing stop working too, and nothing names the cause.
- Triggers, checked against the public server source that HQ talks to (pingdotgg/t3code, tag v0.1.0 and main; HQ is a client outside a
  thread, so it gets the full row with `locator.remoteUrl`). The installed Jones version is not known to me:
  - (a) `ssh://git@host/x`: REAL on both. main keeps the user of ssh addresses (packages/shared/src/cloneUrl.ts withoutRemoteUrlCredentials).
  - (b) local folder remote: real on v0.1.0 (remote passed raw); main skips local remotes (isLocalRemoteUrl).
  - (c) title with an outer space: NOT shown reachable. `Project.title` is TrimmedNonEmptyString in the server contract, trimmed on decode
    and on encode. projectChoices trims anyway, so a trim here is harmless but fixes nothing I can show. Leave it out.
  - (d) not in the finding: `https://name@host/x`, user name only. Common: it is the clone address Azure DevOps and Bitbucket give.
    Real on v0.1.0; main drops it. Refused today, and still refused by the proposed fix.
- Deliberate? Only in part. registry-adapters.test.ts:128 pins refusal of `https://user:pass@…`, unknown locator source, http previews, bad
  ids, duplicates, long titles. No test, comment or document covers an ssh user, a user name without password, or a local remote.
  identity.test.ts:45 pins that normalizeRemote accepts `ssh://git@…`. The rest of the feature drops single rows on purpose:
  enrolled-catalog.ts:82 "A bad row must not hide other sources", surfaces-design.md:116 "checks can exclude a row".
- The refused value has no use on screen: enrolled-catalog.ts:55-60 leaves the remote out for Jones rows, and EnrolledSourceDetails.tsx:123
  hides "Repository" for them. It is stored in registry.json and used in one digest (interactive-drafts.ts:85).
- What is stored for a second project (synthetic secret; registry.json and the `list` reply searched for it; real source host):

  | Remote | Now | Fix as proposed (ssh user only) | Password-only check |
  | --- | --- | --- | --- |
  | `ssh://user:secret@host/x` | all refused, nothing stored | same | same |
  | `ssh://SECRET@host/x` | all refused | listed, stores `host/x` | same as proposed |
  | `ssh://user%3Asecret@host/x` | all refused | listed, stores `host/x` | same as proposed |
  | `https://SECRET@host/x` | all refused | all refused | listed, stores `host/x` |
  | `https://user:secret@host/x` | all refused (pinned) | same | same |
  | `ssh://git@host/x` | all refused | listed, stores `host/x` | same as proposed |
  | `/srv/git/x.git` | all refused | listed, `localOnly: true`, path not stored | same as proposed |

  Shown on screen for each of them: never the remote, only the title. Error text is discarded by the `catch`, so it is not stored either.
  Reason the user name cannot get through: for any `scheme://` address normalizeRemote builds the value from hostname, port and path only.
- Smallest right fix (2 lines, adapter only): refuse only `url.password`, for every protocol; and when normalizeRemote returns null keep the
  entry without a remote instead of throwing. It covers (a), (b), (d), needs no ssh exception and stores no more than the proposal.
  All 16 tests of registry-adapters.test.ts pass against it unchanged (and against the proposed one).
- Drop only the odd project, with a count? Not better here. A dropped project is worse than a listed one whose unused remote is blank.
  There is no field for a count (CatalogSnapshot, SourceStatus). With `complete: true` the project would vanish silently; with
  `complete: false` the source is "Partial inventory. Refresh to check for more projects." forever, and mergeSnapshot then also keeps rows
  of deleted projects. It is the right idea for the refusals that stay (http preview address, `https://user:pass@…`, title over 160
  characters), but those are pinned and need a contract change: owner decision.
- Second place with the same fault: none for remotes; normalizeRemote has no other caller that throws. No open PR touches discovery/ or sources/.
