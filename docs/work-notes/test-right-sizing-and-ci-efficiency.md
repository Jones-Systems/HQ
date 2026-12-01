# HQ test right-sizing and CI efficiency

Artifact Type: work-note
Artifact ID: worknote.hq-test-right-sizing-ci
Purpose: Preserve the HQ right-sizing decisions, CI measurements and delivery gates.
Continuity owner: HQ test right-sizing workstream
Consumers: HQ contributors and integration owner
Authority effect: none

## Accepted outcome

The October 24, 2026 owner assignment covers a full owned-test pass, separate
removal PRs with reasons, a final bulk review and its restores, fast required
PR checks, and a native tier of three to five critical journeys placed nightly
or on demand. Required feedback targets are median at most ten minutes, p90
at most twenty minutes including queueing, and each required job at most
six minutes thirty seconds. No failing test is removed, skipped or weakened
to get green. No change to repository protection, credentials, signing or installed software is included. The later explicit successor authorization below permits only bounded integration-branch advances through this workstream's own PRs.

## Source and ownership baseline

- Main baseline: `bc8202a9731d51922c7cddde91f6ada0074adc1d`.
- This baseline contains Planner and CLI source, 18 test files, no desktop
  application, no native acceptance harness, no workflows and no agent guide.
- Foundation reference: `b7b8c29dbc0feb73787b98bf926a90c3edfb21ea` on
  `work/hq-foundation`; its tree has 334 test files, counted by `.test` JS/TS
  and `test_*.py` filenames. This is a different, unmerged source population.
- [HQ#50](https://github.com/Jones-Systems/HQ/issues/50) is the existing
  integration coordination record. Foundation PR #2 retains its explicit
  integration/native acceptance hold. Shared configuration and integration
  refs retain their existing owners. This workstream cannot import the
  application into main as a prerequisite to changing its tests.
- Existing related candidates are #135/#138 (native acceptance), #141/#142
  (updater/package/signing), and #145 (Design CI batching). Their existing PRs remain preserved. The authorized successors below target their relevant source branches without merging or closing those PRs.
- Graphify has no selected HQ graph; current source and GitHub readbacks supply
  the evidence instead.

## Executed main baseline

Linux, Node 24.22.1, Python 3.13.5; each command ran serially after a fresh
same-host admission allowed one test process. The tests use synthetic stores
and owned child processes. No native, installed-app or cross-host claim follows.

| Group | Command from group directory | Cases | Result | Runner duration |
| --- | --- | ---: | --- | ---: |
| Planner Python | `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t tests` | 69 | pass | 1.807 s |
| Planner client | `node --test --test-concurrency=1 'tests/*.test.mjs'` | 29 | pass | 0.703 s |
| CLI, including actual disposable Planner | `HQ_CLI_E2E=1 node --test --test-concurrency=1 'test/**/*.test.mjs'` | 85 | pass | 8.473 s |
| Total | | 183 | no failures, skips or todos | |

The Python discovery already executes contract drift tests, including the real
HTTP exchange capture. A second standalone contract capture is duplicate work.
Scratch readback after these commands found no retained per-invocation roots.

## Execution constraints

### Owner-authorized successor route

On October 24, 2026, M Jones explicitly selected **“Authorize scoped integration
successors and their qualified merges”** for the proposal in PR #148. This
covers resolving overlapping test, shared CI, native and packaging ownership
with #2/#94/#82/#86/#135/#138/#141/#142 and using their relevant integration
bases instead of main. Merging this workstream's qualified successor PRs may
advance those named source branches. Existing PRs are neither merged nor
closed; foundation-to-main and release/install holds remain intact.

Each successor uses a dedicated non-main worktree with the root as sole Git
owner. Builders receive disjoint file scopes and cannot mutate Git. No sudo,
credentials, rulesets, signing, deployment, destructive cleanup or unrelated
integration is authorized. The approval ends when these scoped successors,
their bulk review/restores and the workstream report are complete.

The root owns Git in each declared worktree; builders have bounded, disjoint source scopes and no Git authority. Research and review children are read-only. No sudo is authorized. The explicit mode is
Frontier Max, with Astra/Max initial planning and the owner-selected bulk review
tuples. The installed preference CLI does not recognize the Max mode spelling;
no shared preference was changed. No shared runtime preference or enrollment is changed.

## Main test decisions

The full source assessment found no complete case with a clear removal benefit.
Imported Planner baseline tests are preserved. Counts below are expanded cases,
matching the executed 183-case baseline; assertion loops and Python subtests are
not counted as additional cases.

| Test group | Cases | Decision and reason |
| --- | ---: | --- |
| Planner app smoke | 3 | Keep: boot, routing and display-zone wiring cross the renderer boundary. |
| Planner client logic | 8 | Keep: date precision, filtering, review and ordering have distinct rules. |
| Planner display zone | 6 | Keep: timezone/DST boundaries protect an existing regression. |
| Planner render smoke | 10 | Keep: view-specific branches, literal owner text and coarse dates remain distinct. |
| Planner store | 39 | Keep: transactions, retention, revisions, persistence, imports and recovery protect durable data. |
| Planner server | 22 | Keep: request guards, framing, routes and fingerprints cover different boundaries. |
| Planner contract | 4 | Keep: reproducibility, wire capture, manifest completeness and cleanup are separate contracts. |
| Planner references backend | 4 | Keep: reopen/import/restore/batch persistence cannot be proved by CLI mocks. |
| Planner references UI | 2 | Keep: rendering/editing preserve provenance and prevent markup interpretation. |
| CLI core | 7 | Keep: discovery, parser, precedence, schemas and actual launcher behavior. |
| CLI reads | 9 | Keep; add one wiring test for explicit timezone precedence on relative-date writes. |
| CLI transport | 14 | Keep: route restrictions, timeouts, redirects, classification and body limits. |
| CLI date writes | 5 | Keep: date freezing, precision, DST validation and pre-send refusal. |
| CLI writes | 14 | Keep: no retry, unknown outcomes, durable intent and cancellation protect writes. |
| CLI replay | 7 | Keep: modern/legacy recovery, endpoint binding and original bytes are distinct. |
| CLI batch | 16 | Keep: atomicity, durable progress and completed-prefix recovery avoid duplicate writes. |
| CLI references | 9 | Keep cases; seven direct assertions duplicate canonical vectors, pending path ownership. |
| CLI actual-service E2E | 4 | Keep: real service interoperability and success/failure/signal teardown. |

The seven duplicate assertions use the same `conforms(referenceEnvelope, ...)`
boundary already exercised by named vectors `utf16-boundary`, `utf16-overflow`,
`source-revision-overflow`, `extra-key`, `scheme`, `route-overflow` and
`destination-extra`. Removal-only PR #154 removes zero cases/files and claims no measured runtime saving. These validation assertions require the final
security-sensitive bulk review. The owner resolved the #94 collision by authorizing the successor into its source branch.

Two further real gaps are post-send intent-file failure preserving the known
receipt, and contradictory replay replies preserving uncertainty without a
retry. Their existing test files overlap #82/#86. The owner assigned successor bases; #152/#153 add two cases each without a production repair or adoption of the existing PRs.

## Integration CI baseline

These measurements describe integration branches, not main. The latest 100
PR workflow runs contained 70 successes, 28 cancellations and two failures.
Across 21 heads with all three fast workflow families successful, the
workflow-created-to-latest-update completion proxy had median 82 seconds and
nearest-rank p90 109 seconds.

A job-level sample of five heads (125 jobs across fifteen workflows) gives:

| Head | Design / CLI / foundation run IDs | Summed job minutes | Queue-inclusive completion |
| --- | --- | ---: | ---: |
| `b7b8c29` | 40043338297 / 40043338183 / 40043338182 | 9.05 | 62 s |
| `b5b07bf` | 39925384520 / 39925384367 / 39925384502 | 9.60 | 84 s |
| `cab2de7` | 39924765938 / 39924765970 / 39924765945 | 8.58 | 112 s |
| `6dd4694` | 39927522905 / 39927522878 / 39927522847 | 9.12 | 77 s |
| `bbbdd2c` | 39927044520 / 39927044462 / 39927044455 | 8.92 | 91 s |

Sum each job's completed-minus-started interval: total 45.27 job minutes,
per-head median 9.05 minutes, p90 9.60 minutes. Completion is earliest workflow
creation to last job completion: median 84 seconds, p90 112 seconds, with
initial queue times of 2–12 seconds. These are execution intervals, not billed
minutes. Actual push timestamps were not available in this sample, so true
push-to-last-required completion remains unknown.

The package workflow's fifteen first attempts had zero successes, eleven
failures and four cancellations. Diagnosed causes include Planner reverse-DNS
startup blocking (a bounded repair already belongs to #141), resource admission
refusals, and unavailable native process inventory. These do not justify
weakening tests or safeguards. There is no package qualification claim.

## Foundation test decisions

The read-only pass scanned all 316 foundation-only test files at the pinned
revision, then inspected candidates and their surviving coverage. No expanded
whole-application case total or native pass is inferred. No skip/todo/only
markers were found in test bodies. Imported Planner tests, Work's upstream
Planner copies and copied wire fixtures remain excluded.

| Removal | Cases | Category and reason | Surviving coverage |
| --- | ---: | --- | --- |
| `modules/work/skeleton.test.ts` | 2 | Superseded bootstrap exports/mount. | `nav/test/registry.test.tsx` exports and Board/home; `nav/test/domain.test.tsx` six passive destinations. |
| `modules/social/skeleton.test.ts` | 2 | Trivial dependency and superseded mount. | `nav/test/registry.test.tsx` exports/Overview; `nav/test/domain.test.tsx` passive mount/remount. |
| `packages/hq-ui/skeleton.test.ts` | 1 | Trivial package/constant check. | `test/preserved-content.test.tsx` marker output, scheme changes, matte and validation. |
| Wiki core index: `parameters are the plan values` | 1 | Redundant literal parameter check. | Adjacent independently hard-coded scoring/ranking reference. |
| Wiki app static: `the expected files exist` | 1 | Trivial four-filename inventory. | Client, mounted app, CSP build and retained import-boundary checks. |
| Wiki core static: directory-layout inventory | 1 | Obsolete implementation-lane layout constraint. | Core functional suites and retained purity/no-shell/no-network/no-write scans. |

PRs #149/#150 perform exactly these removals: three files and eight cases. Foundation now has 331 test files instead of 334. No runtime saving is claimed for this small removal delta. Production behavior and remaining assertions are unchanged.

| Remaining area | Decision and reason |
| --- | --- |
| Desktop security, preload, services, sources/export and connector | Keep: sender identity, closed IPC, OAuth, limits and uncertain durable writes are distinct. |
| Desktop preview and shell integration | Keep: capture coherence, cancellation, passive navigation and restoration cross component boundaries. |
| Design annotations | Keep: anchor identity, generation fences, redaction, persistence and undo. |
| Design canvas/compare | Keep: geometry, rendering, controllers and revision truth protect separate behavior. |
| Design components | Keep: sandbox, frame/nonce identity, immutable revisions and motion sampling. |
| Design discovery/projects | Keep: partial state, ordering, containment, cancellation and immutable versions. |
| Design flows | Keep: graph/player semantics and real rendered edges; generated-case cost remains unmeasured. |
| Design imports/references/producer | Keep: rights, provenance, filtering, idempotency, containment and atomic failure. |
| Design requests/connector | Keep: freeze/send durability, consumed confirmation, uncertainty and owner fences. |
| Design composition/storage | Keep: crash recovery, projections and renderer safety; preserve shipped regression coverage. |
| Design JCS | Keep: separate serializers and deliberately different rejection/digest semantics. |
| Design taste/UI | Keep: journal integrity, opt-in, accessibility, session preservation and evidence trustworthiness. |
| Work beyond bootstrap | Keep: guarded movement, replay, dates, undo, export and live compatibility. |
| Social beyond bootstrap | Keep: validation, reconciliation, capabilities, cancellation and explicit execution. |
| Wiki beyond named candidates | Keep: bounded read-only Git, parsing, freshness, stale-response refusal and safe rendering. |
| Shared contracts/UI | Keep: type compatibility, no execution, accessibility and reference actions. |
| Design store, all ten files | Keep: faults, real termination, migrations, locks and corruption protect durable data. |
| Acceptance/storage harness | Keep: peer survival, truthful results, environment isolation and capacity/cancellation. |

## Initial plan and ownership gates

Astra/Max completed initial planning against the exact source references above.
The accepted sequence is:

1. Add the isolated CLI timezone wiring regression in `reads.test.mjs`, with
   production behavior unchanged; run focused and full main checks.
2. Publish this independently qualified main work and the read-only assessment.
3. Resolve exact overlapping ownership before reference removals, other gap
   additions or CI source edits. Keep removals in their own PR.
4. On an authorized native source base, cap routine journeys, shrink only
   unneeded harness code, place native/package work off the ordinary PR path,
   and preserve release acceptance obligations. Build on #145 for Design CI.
5. Run the final bulk review over all decisions; apply its restore/gap list,
   merge only qualified owned PRs with a head guard, and report actual outcomes.

The concrete CI/native proposal is in the
[engineering spec](../engineering-specs/test-right-sizing-and-ci-efficiency.md).
The owner resolved the source-assignment gate through the bounded successor authorization above. Existing source PRs and their broader integration holds remain intact.

## Delivered scope and measured after state

Main and the source branches remain separate populations. Do not sum the rows below into a fictional assembled application. The full foundation pass comprised the 18 main files plus all 316 foundation-only files; the keep/removal reasons above cover every group.

| Population / runner | Before | After | Evidence |
| --- | ---: | ---: | --- |
| Main Planner + CLI cases | 183 | 184 | #148: 69 Python + 29 client + 86 CLI; real Planner enabled, no failures/skips/todos |
| Foundation test files | 334 | 331 | Exact tracked filename inventory at b7b8c29 and the merged foundation head |
| Foundation root Vitest cases | 1,800 | 1,795 | Three bootstrap files removed; full local and hosted discovery pass |
| Foundation Wiki Node cases | 509 | 506 | Three structural/constant cases removed; full local and hosted discovery pass |
| Foundation Design cases | 1,523 | 1,523 | 1,408 Node + 115 Vitest, complete section discovery; unchanged |
| Foundation CLI/Planner cases | 183 | 183 | Preserved foundation source; the independent main/source-branch gaps are not silently imported |
| Foundation portable acceptance/storage cases | 31 | 31 | Existing cases now execute in required PR CI, zero failures/skips/todos |
| Foundation total discovered cases | 4,046 | 4,038 | Distinct runner populations above; eight removals. Previously required PR execution covered 4,015, now 4,038 because 31 existing cases gained placement |
| #82 successor CLI cases | 91 | 93 | #152 adds applied/unknown final intent persistence cases; real Planner enabled, no failures/skips/todos |
| #86 successor CLI cases | 91 | 93 | #153 adds contradictory resend/lookup outcomes; real Planner enabled, no failures/skips/todos |
| #94 successor CLI cases | 90 | 90 | #154 removes seven duplicated input assertions, no cases/files; 87 pass and three unchanged pre-existing TODOs |
| #138 native portable cases | 22 | 22 | Three obsolete simulator tests removed with implementation; closed-read, routine-result and rejected-mutation checks added |
| Native routine journeys | No bounded routine tier | 4 | Clean candidate fa67027; exact-head Linux Electron run passed in 4.970 s with the passive-mutation oracle |

The foundation expanded count combines the baseline hosted root/Wiki/Design/CLI/Planner discovery with the unchanged 31 portable cases verified in the new hosted required job. It excludes non-test native journey scripts and manual acceptance obligations. Assertions inside loops and Python subtests are not extra cases. The two source-branch 91-case before counts and native 22-case before count are derived from their exact case deltas; they are not separate baseline execution claims. No runtime saving is attributed to the eight removals.

Removal categories: four superseded Work/Social bootstrap cases, one trivial UI constant/package case, one duplicate BM25 constant case, two file/directory layout pins, seven duplicated reference inputs, and three tests of a deleted harness simulator. The simulator removal belongs with its implementation change in #156; all other removals are isolated in #149/#150/#154. Additions: one timezone wiring case on main, two final-intent persistence cases, two contradictory replay cases, the three portable harness checks described above, and one signed-release workflow reachability case. No production behavior changes were needed.

The #94 TODO diagnostics are retained: read-time date derivation rejects a stored DST-gap time, and lone-surrogate validation permits a string that later fails UTF-8 JSON response encoding, yielding HTTP 500. The legacy-port TODO body passes. No TODO/skip marker or failing assertion was added, removed or weakened. Their original HQR-A3 integration dependency remains a limitation; 87-pass/three-TODO is not all-green acceptance.

## CI result and placement

#151 declares required/advisory checks in foundation's AGENTS.md. Required: Foundation typecheck/tests/build, both CLI/Planner jobs, Design inventory, every emitted Design section job and its fan-in. Foundation and CLI/Planner have six-minute timeouts, all-base/all-path PR code events, manual dispatch and cancellation. Native/package/nightly are advisory for ordinary source merges; missing/cancelled/skipped required execution is not a pass. No protections or rulesets changed.

Removed duplicate work: two unnecessary dependency installs, a second real HTTP contract capture, a second Electron build and main-push copies of the fast workflows. Foundation builds once then runs complete Vitest/Wiki and portable fixture/storage discovery. #145 retains Design batching ownership; its workflow is untouched.

| Fast CI metric | Before: five heads | After: #151 and refreshed #150 |
| --- | ---: | ---: |
| Summed job execution minutes, median | 9.05 | 8.93 |
| Summed job execution minutes, nearest-rank p90 | 9.60 | 9.08 |
| Workflow creation to last required completion, median | 84 s | 83 s |
| Workflow creation to last required completion, nearest-rank p90 | 112 s | 95 s |
| Longest observed required job in after sample | — | 93 s |

After sample: #151 has 9.083 job minutes / 95 s (runs 40104011663/40104011672/40104011681); #150 has 8.767 / 71 s (40104217389/40104217414/40104217499). Each has 25 successful required jobs. The timestamp recorded immediately before #151's push gives a conservative push-to-green upper bound of 102.30 s, including publication and queueing. Earlier push timestamps are unavailable, so workflow-created timing is a proxy for the statistical comparison, not a claimed exact historical push-to-green distribution. Both observed after heads are comfortably below 10-minute median / 20-minute p90 targets; two heads are too few to establish a durable percentile. Execution intervals are not billed minutes; runner variability prevents a causal runtime-saving claim from this sample.

Packaging baseline remains zero successes in 15 attempts (11 failures, four cancellations). #155 demotes ordinary packaging to nightly, relevant `ci/package` PR label, dispatch and existing release tags, plus the preserved explicitly enabled canonical-main signed-release exception. Both architecture/signing/admission/cleanup boundaries remain. No macOS runner was triggered by this workstream; the signed-release activation variable and trust gates are unchanged. This fixes placement; it does not certify a working package. Existing startup/resource/process-inventory failures remain release obligations.

#156 runs exactly four critical Linux native journeys by nightly, `hq-native-journeys` PR label or dispatch. The authorized #138 source base contains 27 tracked acceptance JavaScript modules; they shrink from 2,934 to 2,864 lines (70 fewer, including the review gap fix). Production modules excluding test files shrink 2,485 to 2,433 lines; the explicit native/qualification script inventory remains because cleanup, evidence and separately held release journeys still need it. The four observed journeys cover shell restart, Work uncertain capture/explicit lookup, confirmed Work persistence without replay, and gallery enrollment/last-good recovery. Full/selected acceptance preserves every reserved row and held HQ-07/HQ-09H edge.

The final native run at fa67027ae119ad1d27ac0c38443dfbfcedd5484f used a fresh clean-candidate build, real Electron/preload and owned Planner/database and passed in 4.970 seconds. It observed zero Work mutations before capture and zero Social mutations through teardown. Build inventory SHA-256: `9853eb0221d580538db68222fc839959bc6b34c84c89a40ed36ac979c34709c4`. Cleanup removed the exact runtime root, closed captured children and left zero remaining children. No native pass is inferred for Social saves/references, Wiki references, live preview, native chooser/displayed image, distinct-host or installed-app qualification. Nightly schedules become active only after the corresponding workflows reach the default branch; the foundation-to-main hold deliberately prevents that promotion here.

## Bulk review and delivery ledger

The single final Astra/xhigh bulk review completed. **Restore list: empty.** Independent source inspection confirmed the bootstrap replacement coverage, independently hardcoded BM25 scoring, all seven canonical reference inputs, production codec/uncertainty coverage and the five meaningful CLI gap additions.

The review found a P1 workflow wiring regression: removing main push entirely made the existing enabled signed-publication graph unreachable. PR #157 restores only that existing trigger/condition exception behind its unchanged activation gate, and adds a real workflow-condition/release-guard reachability test. It does not enable signing or publication. The 18-case packaging file passes without skips; the check itself runs on the existing package nightly/label/manual tier.

The review also found a meaningful native gap: rejected unsolicited mutations were recorded but did not fail the shell qualification. The native successor now requires zero Work mutations before intentional capture and zero Social mutations through teardown, with a portable negative oracle. Its 11-case changed fixture/scenario group passes without skips, including rejected POST/PUT/PATCH/DELETE attempts against both fixture and real-Planner ledgers. This needs no simulator restoration.

A local repeat of portable/storage checks exposed the VPS's inherited 0002 umask: test-created group-writable fixture directories were correctly rejected by storage admission. That run was stopped through its exact owned process group, and its one surviving empty fixture root was removed by exact path. All 24 storage cases pass under umask 0077 with a new private task-owned TMPDIR; no assertion, guard, skip or test body changed. Hosted discovery already passed all 31 portable cases under its normal fixture permissions. Local reproduction requires those private-fixture prerequisites.

| PR | Scope | Target | Integration result |
| --- | --- | --- | --- |
| #148 | Timezone wiring gap + assessment | main | Merged ca597564 |
| #149 | Work/Social/UI bootstrap removals | work/hq-foundation | Merged a0f975c1 |
| #150 | Wiki structural removals | work/hq-foundation | Merged 34d73a0f |
| #151 | Fast CI + required/advisory declaration | work/hq-foundation | Merged 916dcc71 |
| #152 | Final intent persistence gap | review/hq-main-a8-cli-writes | Merged e72ce522 |
| #153 | Contradictory replay gap | review/hq-main-a7-cli-transport | Merged 330c0e85 |
| #154 | Duplicate reference inputs | work/hqr-a9-harness-20261020 | Merged f9648bb2 |
| #155 | Package placement | work/macos-signing-hq-20261022 | Merged 2057eb32 |
| #156 | Native cap + harness/placement | work/ui-fidelity-t7-macos-20261022 | Merged 1a268db3 |
| #157 | Preserve gated signed-release graph | work/macos-signing-hq-20261022 | Merged 354e7aea |

All scoped implementation successors are merged. Every merge used the exact head guard and kept branches. The final native head had all 23 emitted Foundation/Design checks green; its unlabeled native job was advisory/skipped, with actual native execution qualified locally as recorded above. #152/#153/#154 source bases have no emitted hosted workflows; qualification is the full local real-Planner CLI evidence above, with the #94 TODO debt explicitly preserved. The application successors retain their emitted Foundation/Design checks. Existing PRs #2/#82/#86/#94/#135/#138/#141/#142 remain open and unmerged. No release, installation, signing, main foundation promotion or broader integration has occurred.

Later work: integrate the preserved source PRs under HQ#50, activate default-branch schedules through that authorized promotion, land the existing Planner fixes before dropping their TODO markers, qualify packaging and all reserved native/release obligations, and gather a larger queue-inclusive CI sample. These are held application/release obligations rather than hidden passes in this scoped successor delivery.

## Portable CI follow-through

The delivery measurements above describe the originally qualified successor heads. A later HQ #2 run at foundation `34d73a0fa83f741dca2875fa8fd41887ebade31b` failed the newly required portable/storage step: [run 40104535901, job 120903372247](https://github.com/Jones-Systems/HQ/actions/runs/40104535901/job/120903372247), 28 of 31 cases passed, three failed, none skipped. Earlier build, root and Wiki steps passed. The exact tested merge checkout was `1e53731850d1398aa3ebc258caf051b71e88d00c`; the checkout log identifies base `ca597564`, despite the older base retained in PR metadata. Prior successor or local passes do not qualify this failed head.

The first failure was the subsequent invocation at storage test line 207 in `failed evidence preservation retains exact scratch and original child outcomes`. All three exceptions came from `launcher.mjs:75` after exclusive lock creation, metadata write and synchronization, before their intended callbacks/assertions; acquisition cleanup reported no errors. Ordinary lifecycle fixtures shared an artificial 100 ms total acquisition budget. I/O or scheduling latency exhausted that budget, but the log does not isolate the interval or prove a production defect.

Independent Astra Max diagnosis recommended the one-file repair in [#159](https://github.com/Jones-Systems/HQ/pull/159): ordinary lifecycle setup inherits the unchanged production 5,000 ms budget; explicit contention, shared-total-deadline and cancellation contexts retain 100 ms. Every previous assertion remains, including <155 ms total-deadline, owner preservation, scratch retention and cleanup. Production modules and workflows are unchanged. One serial regression performs real synchronization plus a controlled 200 ms delay, verifies short-context refusal before callback with lock cleanup, then verifies the actual lifecycle context acquires both locks, executes and cleans scratch/locks. Its mock is restored in finally.

On CI's Node 24.19.0 with private local fixtures, that regression fails at the same post-sync guard under the original shared 100 ms policy; the repaired full portable command passes **32/32**, zero failures, cancellations, skips or TODOs, in 19.554 seconds. This is controlled causal evidence, not a measurement of the failed hosted runner's latency. The added case raises the foundation population from 4,038 to 4,039; the original eight removals, restore list and other additions remain unchanged.

PR #159 head `5ef336eace98e130f05299e34384b289ab62bf3a` passed all 25 required checks, including hosted 32/32 portable and 506/506 Wiki cases, then merged with its exact head guard as `63d19b5cd1367029e07958b2788d9b3baed1112d`. Its three required workflow runs (40107634338/40107634391/40107634324) consumed 8.85 summed job execution minutes; workflow creation to last required completion was 89 seconds, longest required job 86 seconds. These are execution and queue-inclusive proxy measurements, not billed minutes or exact push-to-green. The resulting foundation head independently passed all 25 required checks: [run 40107786071, job 120912964965](https://github.com/Jones-Systems/HQ/actions/runs/40107786071/job/120912964965) verified 32/32 portable cases and 506/506 Wiki cases with no failures/skips/TODOs; its checkout was merge `7483c07` against main `673cceee`. Across runs 40107786057/40107786071/40107786086, summed job execution was 9.08 minutes, workflow-created to last required completion 92 seconds, and the longest required job 90 seconds. The original failed head remains recorded as failed evidence. No rerun or cancellation of the failed head has been requested. HQ #2 remains draft/open; all foundation-to-main, native/package, signing, install, activation, release, broader merge and unknown-cleanup holds remain. No AppUpdates retained root or lock is touched.

## December 1 whole-repository optimization sweep

At intake, canonical `main` and the coordination checkout agreed at
`1ec096d16750ad1df904cba0a22e9ff3a5a06c29`, tree
`b19291a91ab3e1fe964a9ad52e6200370f22f310`. The checkout is reserved
for this Work Note. Implementation slices use their own non-main worktrees.
The current sweep supersedes the historical population snapshots above.
Preserve required signals, full discovery, toolchain pins and release boundaries.

### Hosted baseline

The base contains 441 tracked filenames matching the test/spec inventory
patterns, before runner assignment and expanded case counting. It has six
workflows. The closest green PR baseline is [#246](https://github.com/Jones-Systems/HQ/pull/246).
Its head has the same tree as the sweep base. Logs report the PR merge checkout
`4a1f20ee94012b0ca01416822044d1ebe264fae4`. GitHub GraphQL independently
returned the same tree and ordered parents `cb8977f`, `d5d6410`.
The default-branch Design push run directly checked out the sweep base.

| Job | Run | Executed job wall | Test runner wall | Cases |
| --- | --- | ---: | ---: | ---: |
| Foundation | [44515065378](https://github.com/Jones-Systems/HQ/actions/runs/44515065378) | 106 s | 86.62 s | 2,346 Vitest, 578 Wiki, 79 portable, 179 updater/package |
| CLI with real Planner | [44515065556](https://github.com/Jones-Systems/HQ/actions/runs/44515065556) | 42 s | 14.25 s | 108 |
| Planner Python and Node | [44515065556](https://github.com/Jones-Systems/HQ/actions/runs/44515065556) | 32 s | 10.82 s | 119 Python, 62 Node |
| Social service | [44515065479](https://github.com/Jones-Systems/HQ/actions/runs/44515065479) | 69 s | 52.70 s | 515 |
| Design, PR batch | [44515065393](https://github.com/Jones-Systems/HQ/actions/runs/44515065393) | 85 s | 55.60 s | 1,718 across 20 sections |
| Design, main batch | [46604676614](https://github.com/Jones-Systems/HQ/actions/runs/46604676614) | 106 s | 80.85 s | 1,718 across 20 sections |

The #246 required job path took 112 s from first required job start to
last required job completion. Its six required jobs used 286 summed
job seconds and 167.432 summed test-runner wall seconds. Social
adds 69 job seconds and 52.70 test-runner seconds. The test runners
reported no skips or TODOs. Design uses one test batch and separate
inventory and fan-in jobs. The main Design workflow took 131 s from
creation through its final job, including 2 s initial queue, and used
124 job seconds. Inventory, batch and fan-in jobs took 13, 106 and 5 s.
It also passed six inventory-runner cases. In its 92.00 s of section execution,
`design-store` took 26.81 s and `app-storage` 18.08 s. The expensive
cases exercise real process death, faults and durable recovery. Foundation
spent 41.79 s in Vitest and 24.56 s in portable acceptance/storage, one
cleanup case accounting for 14.46 s of the latter. An uncleared 2 s grace
timer per completed cleanup fixture is a candidate for controlled
measurement. The Foundation investigator found about 14.4 s for this
case across six logs. Later #251 Foundation observations were 108 s
at `b6f62e9` and 140 s at `a4867c2`; the latter executes 3,498 Vitest,
831 Wiki, 292 portable and 188 updater/package cases. These are different
populations and do not replace the matched baseline. The #246 fast cohort
consumed zero macOS job minutes.
Native and package timing are separate from these PR jobs.

Design took 114 s queue-inclusive on the matched #246 tree and 173 s
on #251 `a4867c2`, where 2,170 section and 15 inventory cases passed.
The #251 Design result finished 30 s after Foundation. Historical
[#145 controls](https://github.com/Jones-Systems/HQ/pull/145) ran one, two
and four batches against 1,509 cases. Two batches reduced graph time from
121 to 81 s and increased summed batch job time from 101 to 114 s,
a 12.87% increase. Four batches took 62 s and 122 batch job seconds.
Keep one batch for initial fixture work. A new partition needs a current
matching pass pair and fresh cost evidence. Section logs show no retained
artifacts and no cross-job reuse. npm install takes 2–5 s per batch.

The strongest Design experiment is to profile exact seed, operation,
reopen and cleanup costs in `packages/design-store/test/crash.test.ts`
and `migration.test.ts`. Explore copies of a real closed seed into
independent roots only if seeding dominates. Preserve the same crash
locations and outcomes, real filesystem behavior, ownership, test IDs
and cleanup. Retain the actual SIGKILL sweep.

CLI ran all nine real Planner cases, with no dependency installation.
The Planner job already does the real HTTP capture, manifest, vectors and
Work byte-copy checks. Its log has a 7.251 s gap after the last result in
`client_logic.test.mjs`, consistent with the seven-second toast and
180 ms removal timers. A test-local timer cleanup is a candidate. Social
took 52.70 s for 515 cases after #245 repaired the earlier burst issue.
Profile modules before changing fresh-service fixtures. Retain the HTTP
oracle, real worker and capability-sensitive cases.

| Advisory workflow | Evidence | Job wall and scope |
| --- | --- | --- |
| Linux journeys | [46529280237](https://github.com/Jones-Systems/HQ/actions/runs/46529280237/job/142238583484) | 17 s job, 21 s from creation. Stopped at missing bubblewrap before all four journeys. No artifact. |
| Apple Silicon package | [46505725352](https://github.com/Jones-Systems/HQ/actions/runs/46505725352/job/142155315294) | Latest nightly reached assembly after 179 portable and 2,346 desktop passes, then failed at fresh installer smoke. |
| Package nightlies, Nov 25–30 | [Scheduled runs](https://github.com/Jones-Systems/HQ/actions/workflows/hq-desktop-package.yml?query=event%3Aschedule+branch%3Amain) | Six jobs, 26m31s of Apple Silicon execution and no Intel jobs. Each failed at installer smoke. Job wall 3m30s–5m33s, creation through completion 3m34s–8m46s. |

The native and package evidence grants no acceptance or release claim.
Package graph changes and new native capability work remain with their
existing owners. The root suite excludes the separate manually run
Fieldnotes compatibility harness, which needs a sibling repository and
retains its documented ownership.

### Ownership and earlier work

- [#246](https://github.com/Jones-Systems/HQ/pull/246) landed as the current
  base. Its clock-driven shared-lock deadline regression is complete.
- [#253](https://github.com/Jones-Systems/HQ/issues/253) tracks a separate
  repeated 100 ms precondition flake. The affected command test exists on
  foundation and is absent from the intake `main` tree. Failed jobs
  `142498500683` and `142506828401` both report expiry after lock sync
  during acquisition, before the command graph starts, with no cleanup
  errors. The relative contribution of filesystem and scheduler latency
  is unknown. A future isolated repair can use the existing production
  timeout for ordinary fixtures, keep a short explicit contention
  fixture, and exercise both with #246's serial clock seam. It requires
  the command file to reach the assigned main base or a separate base
  assignment.
- [#251](https://github.com/Jones-Systems/HQ/pull/251) is the separate
  draft foundation-promotion PR. Foundation advanced during the audit
  through [#213](https://github.com/Jones-Systems/HQ/pull/213) to
  `a4867c249f1642093b471eafcee7dbaa6724ee06`. Refresh the overlap
  map and base before any branch or publication.
- The four source PRs target `main`. They remain on hold outside HQ’s
  standing merge policy for the named foundation integration writer.
- [#240](https://github.com/Jones-Systems/HQ/pull/240) owns the native
  workflow probe. Its hosted namespace capability and execution holds
  remain.
- The earlier test-by-test census still has incomplete case identities.
  The two removals below were verified against the current tree and
  their existing discovery paths.
- [#254](https://github.com/Jones-Systems/HQ/issues/254) is an owner-deferred
  cross-owner contract recapture with a Work-live re-pin. The installer
  [#243](https://github.com/Jones-Systems/HQ/issues/243), shutdown
  [#144](https://github.com/Jones-Systems/HQ/issues/144) and trusted-citation
  [#129](https://github.com/Jones-Systems/HQ/issues/129) issues still need
  their separate native or package evidence.

### Candidate scope

The sweep selected four disjoint test changes. Foundation and Design
workflow changes remain deferred while promotion #251 owns the affected
workflows. The initial timing forecasts were withdrawn after concept
review. Each candidate uses the existing full PR qualification.

### Removal candidate

[#256](https://github.com/Jones-Systems/HQ/pull/256) at
`c1e9115710f750a972548fdb4343f34d356f9d47` removes two cases. The
Wiki search case folds the literal maximum-length spelling into the
existing round trip. The invalid-input test still asserts `too-long`
at 257 characters. The Design survivor validates the same fixture
and requires both exact broken IDs, `h-receipt` and `h-promo`.
Hosted Wiki passed 577 cases, flows passed 47, and Design sections
passed 1,717, all with zero skips. No runtime savings are attributed
to the removals.

### Portable cleanup candidate

[#257](https://github.com/Jones-Systems/HQ/pull/257) at
`9a72d4b9767cb5e2752054928c68dc3a7477632a` clears the two-second
grace timer when the child closes and retains process-group KILL and
the final close wait. One additional case exercises a ready synthetic
child that ignores TERM and verifies SIGKILL and owned-root cleanup.

### Planner timer candidate

[#258](https://github.com/Jones-Systems/HQ/pull/258) is open against
`main` at head `31cfdee32f6f27c19cafad8eed9bd58b4746feff`. The
HQ-owned missing-item undo case uses the Node test-scoped `setTimeout`
mock to prevent an outstanding toast timer delaying process exit. Both
assertions stay in place. The Add date case exercises an empty `changed`
array and creates no success toast. Static verification passed.
[CLI and Planner run 46618701721](https://github.com/Jones-Systems/HQ/actions/runs/46618701721)
passed all 62 Node, 119 Python and 108 CLI cases, including nine real
Planner E2Es, with zero skips.

### Design Store candidate and removal review

[#259](https://github.com/Jones-Systems/HQ/pull/259) is open against
`main` at head `db0f6fc31418f384dbe7d6b1b566b60d1b4d748b`. The crash
and migration suites copy closed fixture state into private writable
roots with preserved file timestamps. The 58-case serial Store run on
macOS arm64 with Node 24.21.0 changed from 97.093 to 48.988 seconds, with
zero skips and the same 15 diagnostics. Instrumented scratch runs matched
all 499 fault outcomes and traces. The actual SIGKILL sweep retained all
23 stages. An independent-root probe compared timestamps, bytes and
inodes, exercised separate writer locks, and checked that one copy's
real write left its sibling and the seed unchanged. Profiling scratch
was removed. [Hosted Design run 46619568215](https://github.com/Jones-Systems/HQ/actions/runs/46619568215)
qualified the candidate on Ubuntu and Node 24.19.0.

The #256 review confirmed the Design survivor and found a P2 Wiki oracle
gap. The formatter and parser canonicality check share a helper, so
round-tripping the result alone could accept a coordinated spelling
change at the 256-character limit. Head
`c1e9115710f750a972548fdb4343f34d356f9d47` adds the literal spelling
assertion to the surviving test and retains the same removal counts.
The revised head passed hosted qualification.

### Portable regression repair

[Run 46618507862](https://github.com/Jones-Systems/HQ/actions/runs/46618507862/job/142541767296)
on `082f7ec` passed the 79 original portable cases, with no skips.
The original cleanup matrix fell from 14.458 to 0.547 seconds. The
new case failed before the signal assertions because the IPC event
contained `['ready', undefined]`. The second argument is the optional
handle. Head `9a72d4b9767cb5e2752054928c68dc3a7477632a` now asserts
the payload, and keeps the ready gate, full grace, SIGKILL, child close
and scratch-absence assertions. The revised head passed all 80
portable cases.

### Required job wall

On the four tested heads, every declared fast job and advisory Social
passed. Native Linux and package-related advisory jobs were skipped
where scheduled without opt-in. The PRs were non-draft and mergeable,
with no GitHub reviews or open review threads.

| PR | Foundation | CLI | Planner | Design inventory / batch / fan-in | Slowest required job |
| --- | ---: | ---: | ---: | ---: | ---: |
| #246 exact-main control | 106 s | 42 s | 32 s | 18 / 85 / 3 s | 106 s |
| #256 repaired removals | 96 s | 33 s | 33 s | 13 / 89 / 5 s | 96 s |
| #257 repaired cleanup | 91 s | 34 s | 33 s | 10 / 96 / 5 s | 96 s |
| #258 Planner timers | 114 s | 35 s | 29 s | 17 / 84 / 5 s | 114 s |
| #259 Design seeds | 124 s | 36 s | 35 s | 12 / 84 / 2 s | 124 s |

These are displayed GitHub job walls. There is one Design batch in every
run and zero macOS runner minutes in this cohort. No cumulative candidate
tree has been qualified. Runner-reported test times and queue clocks are
tracked separately.

### Final hosted evidence

All five cohorts used `pull_request` on hosted Ubuntu. The control is
the exact intake main tree, `b19291a91ab3e1fe964a9ad52e6200370f22f310`.
The four candidate runs each exercise only their own change. Each has six
required jobs, one Design batch and zero macOS runner minutes. All
test-bearing jobs reported zero test skips. The hosted job IDs and
native timestamps are retained in the linked workflows.

| PR | Foundation | Design | CLI and Planner | Advisory Social |
| --- | --- | --- | --- | --- |
| #246 | [44515065378](https://github.com/Jones-Systems/HQ/actions/runs/44515065378) | [44515065393](https://github.com/Jones-Systems/HQ/actions/runs/44515065393) | [44515065556](https://github.com/Jones-Systems/HQ/actions/runs/44515065556) | [44515065479](https://github.com/Jones-Systems/HQ/actions/runs/44515065479) |
| #256 | [46619670199](https://github.com/Jones-Systems/HQ/actions/runs/46619670199) | [46619670249](https://github.com/Jones-Systems/HQ/actions/runs/46619670249) | [46619670193](https://github.com/Jones-Systems/HQ/actions/runs/46619670193) | [46619670347](https://github.com/Jones-Systems/HQ/actions/runs/46619670347) |
| #257 | [46620431549](https://github.com/Jones-Systems/HQ/actions/runs/46620431549) | [46620431624](https://github.com/Jones-Systems/HQ/actions/runs/46620431624) | [46620431575](https://github.com/Jones-Systems/HQ/actions/runs/46620431575) | [46620431501](https://github.com/Jones-Systems/HQ/actions/runs/46620431501) |
| #258 | [46618701666](https://github.com/Jones-Systems/HQ/actions/runs/46618701666) | [46618701702](https://github.com/Jones-Systems/HQ/actions/runs/46618701702) | [46618701721](https://github.com/Jones-Systems/HQ/actions/runs/46618701721) | [46618701659](https://github.com/Jones-Systems/HQ/actions/runs/46618701659) |
| #259 | [46619568225](https://github.com/Jones-Systems/HQ/actions/runs/46619568225) | [46619568215](https://github.com/Jones-Systems/HQ/actions/runs/46619568215) | [46619568205](https://github.com/Jones-Systems/HQ/actions/runs/46619568205) | [46619568228](https://github.com/Jones-Systems/HQ/actions/runs/46619568228) |

All time columns below are seconds. The required-job total sums job wall.
The required test total sums runner-reported test durations across
Foundation, Design, CLI and Planner. The graph starts with the first
required job, and the completion proxy starts with the earliest relevant
workflow creation. Both end at the last required completion. Exact push
timestamps were unavailable. The gap between the start clocks is initial
queue and orchestration time. Further scheduling gaps remain in the graph.

| PR | Required test cases | Foundation / Design / CLI / Planner test time | Required test total | Required job total | Initial start gap | Graph / completion proxy | Advisory Social job / test time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| #246 | 5,195 | 86.624 / 55.738 / 14.246 / 10.824 | 167.432 | 286 | 2 | 112 / 114 | 69 / 52.701 |
| #256 | 5,193 | 73.770 / 57.659 / 11.366 / 10.765 | 153.560 | 269 | 94 | 421 / 515 | 61 / 39.576 |
| #257 | 5,196 | 68.954 / 69.714 / 11.000 / 10.535 | 160.203 | 269 | 108 | 509 / 617 | 73 / 55.519 |
| #258 | 5,195 | 91.804 / 56.563 / 10.966 / 2.423 | 161.756 | 284 | 261 | 425 / 686 | 72 / 54.752 |
| #259 | 5,195 | 101.150 / 53.379 / 15.554 / 9.588 | 179.671 | 293 | 110 | 347 / 457 | 60 / 44.348 |

Social retained all 515 Python cases in every run. The #257 Design
fan-in completed green at 10:00:08Z and took five seconds once started.
This direct readback supersedes the earlier queued observation. The
candidate's Foundation job took 91 seconds, 15 less than the control.
Its portable step took 6.471 seconds versus 24.562. The retained cleanup
case took 0.446 seconds versus 14.458, and the new escalation case
passed in 2.027 seconds. All 79 original portable cases and the new
case passed. The 96-second Design batch was its slowest job, versus the
control's 106-second Foundation job. The full graph took longer on
every candidate and end-to-end acceleration remains unproved.

#258 kept all 62 Planner Node cases and reduced runner time from 8.135
to 0.770 seconds. It retained 119 Python passes and all 108 CLI passes,
including nine real Planner E2Es. #259 kept all 58 Design Store cases
and 15 diagnostics. The Store's hosted runner time was 14.056 seconds
on #246, 26.651 on the same-tree `main` push [46604676614](https://github.com/Jones-Systems/HQ/actions/runs/46604676614),
and 11.079 on #259. The Design batch job changed from 85 to 84 seconds.
The Store speed result is more specific than the Design batch result.
The matched macOS result and fault traces support the fixture mechanism.
Runner variation and job scheduling limit attribution of aggregate
differences. #256's two removals preserve the named assertions, with no
timing credit assigned to the exclusions.

### Disposition

All four exact heads are green and non-draft. They target `main` and
remain on hold under HQ’s standing merge policy.

The four concept-review P1 concerns remain scoped to the deferred work:
mixed populations and clocks for aggregate gain, loss of Foundation's
portable signal and local parity after a split, loss of Design inventory
as the batch matrix producer, and the Design timeout correction mixed
with merge policy. The timeout discrepancy remains, and Social stays
advisory. The P2 Design concurrency concern is unresolved for isolated
scratch, worker contention and failure and cancellation handling. The
#256 P2 literal query assertion was resolved and checked on `c1e9115`.

#246 completed the earlier lock deadline regression. #245 repaired the
Social reset case. The updater inventory contention test is already in
the portable suite. #251 promotion, #240 native capability, #243
installer investigation, #144 shutdown and #255 Wiki startup remain
with their existing owners. #253 has a diagnosed repair and requires
a file-bearing assigned base. #254 remains deferred for its paired
Planner and Work-live recapture.
