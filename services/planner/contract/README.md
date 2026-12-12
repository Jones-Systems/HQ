# Planner wire contract

These synthetic fixtures describe the HQ-owned Planner service. They contain
no owner records or configured service address. Consumers may copy the JSON
files and pin their SHA-256 values from `SHA256SUMS`; this directory is a
contract artifact, not a runtime library.

`reference-vectors.json` has schema `hq.planner.reference-vectors/v1`.
Each case supplies an `input` reference list and either its normalized
`expected` list or exact `errors`. Tests may inject `generated_entry_id` when
an entry has no ID. The HQ target contract matches `parseReference` and Work
validation, including all four public domains (Design, Social, Work and Wiki):
closed keys, JavaScript trim and UTF-16 text limits, preserved optional
provenance, and slash-joined domain/kind/entity deduplication. Planner labels
keep the existing Python whitespace normalization and code-point limits.
Cross-language consumers should run the same vectors against their validator.
`tools/hq-cli/test/references.test.mjs` pins this file's SHA-256, so any
vector change must update that pin in the same integration.

`exchanges/*.json` have schema `hq.planner.exchange/v1`. They are ordered
captures of actual requests and responses from a disposable HTTP service.
`request.body_utf8` preserves the exact bytes used for request-ID fingerprints;
encode it as UTF-8. Headers retain native security, cache, content-length and
replay behavior. HTTP `Date` and `Server` are excluded as transport metadata.
The generator connects only to a freshly allocated loopback port that is
never recorded. The Host header is `localhost` except in exchange 34, which
sends `planner.invalid` to exercise the Host check.

The fixture process supplies monotonically increasing 16-digit hexadecimal
IDs and fixes store timestamps to `2026-01-15T12:00:00Z`. Those are the only
controlled application values. No response status, error, revision, state
version, position, target, body or replay result is rewritten. Field validation
returns HTTP 400. A malformed import preview and request-ID reuse return HTTP 422.

The captures cover reads, all item mutations, settings, atomic batch and dry
run, exact-byte repeat, revision/order conflicts, a malformed HQ reference,
an invalid import, retained replay, safe resend, and an indeterminate replay
with no baseline. Exchanges 15 and 16 send the same two items and request ID,
as the CLI does. The dry run leaves that ID available for the atomic write.

After the state, version and export reads, the remaining captures cover
these cases.

| Exchanges | Planner behavior |
| --- | --- |
| 28–31 | A missing item returns 404 on read and archive. Invalid reference targets and settings return 400. |
| 32–35 | The service rejects a missing planning header (403), non-JSON content type (415), unknown Host (421) and excessive declared length (413). The last request sends no body. |
| 36–38 | Replay rejects a read target and an unobserved baseline (400), then a reused request ID with different bytes (422). |
| 39–40 | Replacing without confirmation fails (400). Merging the export skips all four existing items and writes no backup. |
| 41–42 | Loading examples succeeds (201). A second load returns `examples_present` (409). |

Example dates depend on the day, so the capture records the creation count
and state version without fetching the new items. Store tests cover retention
eviction, rollback and replacement backups whose names depend on the clock.

From `services/planner`, after admission to one serial test process:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 contract/generate.py --check
```

`--check` names any drifted, missing or unexpected exchange files and fails
on them or on a `SHA256SUMS` mismatch.

Work keeps byte-identical copies in `modules/work/live/test/contract/`.
To update captures after reviewing a contract change, run
`python3 -B contract/generate.py`. This rewrites the
exchanges, removes stale exchange files and refreshes `SHA256SUMS`. If the
reference vectors also change, run `python3 -B contract/build_vectors.py`
first and update the CLI vector pin. Inspect the diff and update the Work
copies, provenance table and manifest pin together.

The `planner-service` group in `tests/check-groups.json` checks byte-exact
regeneration drift and hashes through `tests/test_contract.py`. It retains
every existing Python and Node regression test.

The generator owns `tests/.scratch/wire-*`, its disposable SQLite database,
and its server subprocess. Context cleanup closes connections, terminates and
waits for the child (with a bounded kill fallback), and removes scratch after
success, exceptions and interrupt cancellation. It never launches an installed
service, reads endpoint configuration, or connects to a live store. It is a
real loopback HTTP test; the other HTTP unit tests remain socket-free.
