# Code review: PR #260 (layer A, UI map)

Reviewer: OV-V1, Opus 5.5 xhigh, independent correctness review. Head reviewed: `8650ddf`. Verdict: changes requested.

The drift check is discovered by the required Foundation job (15 tests, 628 ms in CI run 46625639603) and does what it claims at the level of strings. The findings concern accuracy of the map and the strength of the check.

| ID | Severity (original) | Finding | Disposition |
| --- | --- | --- | --- |
| P2-1 | P2, blocking | `design.interactive-workbench` credits Capture/Pick/Cite to the packaged native run of `e9d98e6`; they were verified later in an unpackaged run | Corrected as false text (truthfulness), same PR |
| P2-2 | P2, blocking | `data-source-status` and `data-source` selectors match only import paths or comments, never rendered attributes | Corrected as false text, same PR |
| P2-3 | P2, blocking | 13 of 170 role claims are wrong | Corrected as false text, same PR |
| P3-1 | P3 | Three evidence entries cite records that do not support them; one wording mismatch | Corrected as false text, same PR |
| P3-2 | P3 | Selector rule is a plain substring match over whole files, including comments and imports; some prefixes and generic words can never fail | Recorded for the owner; not implemented |
| P3-3 | P3 | Card anchor check accepts an anchor to the wrong section of the right file | Recorded for the owner; not implemented |
| P3-4 | P3 | Nothing keeps registry fields and markdown cards in step beyond ids | Recorded for the owner; not implemented |
| P3-5 | P3 | New AGENTS.md rule (every UI change edits the shared `registry.json`) conflicts with lane-local ownership and invites merge conflicts | Open owner decision: treat a lane's own ui-map entries as lane-local docs, and/or split the registry per domain |
| P4 | P4 | Link-checker edge cases, Social section parsing robustness, `ref` required on verified evidence, unchecked `destinations`/`shared`, typos | Typos corrected; the rest recorded |

Policy note: P2–P4 findings are not implemented without the owner's direction. P2-1, P2-2, P2-3 and P3-1 are corrections of false statements in the map itself (the PR's own contract is that no evidence is overstated), so they were fixed as truthfulness repairs rather than as scope additions.
