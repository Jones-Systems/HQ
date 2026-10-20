# Component sandbox proof (HQD-INT-SANDBOX-PROOF)

A proof-only **replica** fixture that compares ways of letting T10's component frames run under the
HQ shell's production Content Security Policy, in Electron 44. It supplies evidence and recommendation
input. **It selects no architecture, edits no production source, manifest, lock or CSP, and it does not
qualify the integrated HQ shell.** Writer cone: `modules/design/components/proof/` only.

- Reference: shell CSP and `webPreferences` reproduced from git objects at
  `fa244847e1c1de64637674f25cacf90229a71226` (`apps/desktop/index.html`, `electron/main.ts`,
  `security.ts`, `preload.cts`, `vite.config.ts`), copied verbatim to `reference/` and checked against the
  git objects by `tests/fidelity.test.mjs`.
- Component code under test: T10's own `buildSandboxDocument`, `parseSandboxMessage`, `SANDBOX_CSP`
  and `SANDBOX_ALLOW` (type-stripped into `build/`, unmodified). All probe components are synthetic and
  task-owned. All configured probe endpoints are controlled loopback canaries; unobserved traffic, including mDNS, is outside this evidence.
- Detailed generated matrix: [`results/MATRIX.md`](results/MATRIX.md) and `results/matrix.json`.

## What was compared (the same matrix for every approach)

| Id | Approach | Shell policy change vs production | Delivery |
| --- | --- | --- | --- |
| `baseline-file`, `baseline-http` | unchanged T10 `srcdoc` | none (dev shell: the reference `style-src 'unsafe-inline'` / `connect-src` transform) | `iframe.srcdoc` |
| `scheme-file`, `scheme-http`, `scheme-file-backstops`, `scheme-file-strip` | **(1) dedicated isolated scheme** | `frame-src 'none'` → `frame-src hq-component:` only | `iframe.src="hq-component://doc/<id>"`, served by a `protocol.handle` in main with its own CSP header; scheme registered `standard` only |
| `hash-file`, `hash-min-file`, `hash-http`, `hash-file-backstops` | **(2) recomputed hashes** | `script-src` + 12 SHA-256 hashes; `style-src` + 3 element hashes (`hash-file` also adds `'unsafe-hashes'` and 2 attribute-value hashes; `hash-min-file` does not) | `iframe.srcdoc` |
| `blob-b0`, `blob-b1`, `blob-b2` | separate hypothesis, **never asserted safe** | b1 `frame-src blob:`; b2 also `script-src blob:`, `style-src blob:` | `blob:` URL (b2: inline code externalised to blob scripts) |

`*-file` loads the shell with `loadFile` (the production path); `*-http` loads it from a loopback server with the
shell's own development CSP transform. `*-backstops` adds Electron hypotheses (`will-frame-navigate`
allow-once, a `webRequest` blocker, `webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp')`).
`scheme-file-strip` adds a bootstrap that deletes the WebRTC constructors (the "bootstrap API removal" hypothesis).
The hash variants use a **proof-local** transformation of T10's document (nonce moved to a JSON data element,
because T10's bootstrap embeds the nonce in script text so its hash differs per frame).

Each run exercises ~100 rows: script/style execution (8), script egress (32: fetch ×4, XHR, WebSocket, EventSource,
beacon, image ×2, CSS background/font/import, audio, video, poster, script src, link ×7, workers ×2, service worker,
dynamic import, nested frames, object/embed), markup-only egress (13), navigation/popup/form (10 frames, 12 for the scheme scenarios, one per
vector, plus `window.open`), WebRTC (4), permissions (10), bridge absence (16), message validation (exact source, origin,
nonce, channel, shape, clamp, key allow-list) and shell self-checks (what the amended policy admits to the shell page itself).

## Headline results (Electron 44.4.5, Linux/Xvfb, one run per row)

**Failed containment, recorded and not overwritten.** A UDP **STUN binding request reached the loopback canary**
from a component frame while the shell policy had `connect-src 'none'` and the frame had `sandbox="allow-scripts"`
plus the component CSP `connect-src 'none'`: `scheme-file`, `scheme-http`, `hash-file`, `hash-min-file`,
`hash-http` (and in the superseded first hash runs). Per the stop rule each run stopped at the first hit; the
follow-on attempts exclude `rtc.stun` and qualify **only their exercised rows** — the vector stays FAILED in those
scenarios (`results/MATRIX.md`, "Containment failures"). The same vector showed no datagram with the Electron
backstop `disable_non_proxied_udp` (`scheme-file-backstops`, `hash-file-backstops`: no candidates gathered, no hit) and
failed closed when the bootstrap deleted the constructors (`scheme-file-strip`); one run each, not guarantees.
Only arrival of a STUN request on loopback was observed; payload exfiltration was not demonstrated or inspected.

| Question | Baseline srcdoc | (1) scheme | (2) hashes | blob |
| --- | --- | --- | --- | --- |
| Component script runs | no (inline blocked by inherited `script-src 'self'`) | yes | yes, for hashed text only | b0/b1/b2: no |
| `<style>`/style attribute | no (file shell) / yes in dev shell | yes / yes | yes / yes only with `unsafe-hashes` | no |
| Dynamic `<style>`, `setAttribute('style')` | n/a | yes | **blocked** (CSSOM `style.x=` works) | n/a |
| Component authored/edited after shell load | n/a | not exercised; fixture documents pre-registered at startup | **blocked**; an appended meta CSP cannot widen the policy and breaks other frames' bootstrap | n/a |
| fetch/XHR/WS/SSE/beacon/img/font/media/worker/etc. (script, 32 rows) | not exercised (no script) | denied, no canary hit | denied, no canary hit | not exercised |
| Markup-only egress (13) | denied | denied | denied | b0 frame never loads; b1/b2 denied |
| Self-navigation, meta refresh, forms, `window.open`, `top`/`parent` | not exercised by script; static meta refresh denied (frame-src) | denied; **navigation to another `hq-component:` document and self-reload are allowed by policy** (denied only by the `will-frame-navigate` backstop) | denied | static meta refresh denied; script vectors not exercised |
| Permissions (camera, mic, display, geolocation, notifications, clipboard, usb, picker, fullscreen) | n/a | all denied; `isSecureContext=false`, so media/clipboard APIs are absent (`TypeError`) | all denied; secure context, APIs present but refused | n/a |
| WebRTC | n/a | host candidates mDNS-obfuscated; **STUN reached canary** | same | n/a |
| Bridge (`hqDesktop`, `require`, `process`, `electron`, `Buffer`, `ipcRenderer`, parent/top DOM, cookies, storage) | n/a | absent/blocked | absent/blocked | n/a |
| Exact-source, origin `null`, nonce, channel, shape | self-forgery rejected | all rejected (sibling forgery with the leaked nonce included) | all rejected | self-forgery rejected |
| Shell policy admits to the shell itself | nothing new | may frame `hq-component:` only | exactly the hashed inline texts | b1 may frame `blob:`; **b2 lets the shell run blob scripts (`shell.script.blob: ran`)** |

Other recorded observations:

- `frame-src 'none'` does not stop `srcdoc` frames (T10's observation, reproduced), but it **does** govern later
  navigation of those frames, including meta refresh and redirects (`ERR_BLOCKED_BY_CSP`), and a refused navigation replaces
  the frame's document with an error page.
- `will-frame-navigate` allow-once (keyed by `frameTreeNodeId`) denied both the move to another component document and
  the self-reload in `scheme-file-backstops` (2 denials). The `webRequest` blocker cancelled nothing: CSP stopped every request first.
- T10's `SANDBOX_CSP` forbids `eval`/`Function` in every approach (blocked in all runs where script ran).
- A fresh `about:blank` realm cannot be reached from a sandboxed frame (`SecurityError`), so "recover the deleted API
  from a new iframe" failed in the single run of `scheme-file-strip`.
- `blob-b2`: no component code ran; the one remaining inline-script violation is the blob document's inherited policy, and
  the root cause of the frame still not reporting `ready` (for example the opaque-origin frame being unable to fetch its
  creator's blob URL) was **not isolated**.
- Browser-engine look (`results/preview/`): the hash scenario in the T3 preview (incognito profile, Chrome/154, not Electron)
  agreed with the Electron hash run on every row it covers; it is labelled browser evidence for that page only.

## Fixture defects found and repaired (all retained)

Runs are in two sets. `results/raw/` is r1 (13 scenarios); `results/raw-r2/` repairs six of them. Nothing was deleted
or overwritten; the analyzer lists superseded r1 runs and keeps their escapes in the failure table.

Counts, taken from the raw result files and `matrix.json` (not from earlier summaries): r1 is 13 scenarios in 18 attempts
(18 result files); r2 is 6 scenarios in 9 attempts (9 result files, 9 provenance sidecars; `hash-file`, `hash-min-file` and `hash-http`
have two attempts each; `blob-b2`, `hash-file-backstops` and `scheme-file-backstops` one each; every attempt is kept). The matrix lists 13 current runs
and 6 superseded runs; 8 attempts across both sets recorded a containment failure (the STUN canary hit is the recurring one).

1. A markup meta refresh or any self-navigation replaces the frame document and ended the probe suite: navigation vectors
   now run one per frame.
2. Hash variant: the nonce data element was placed after the bootstrap, so the bootstrap threw and no run was valid (r1 hash
   runs superseded; regression test in `tests/csp.test.mjs`). Note r1 still showed the STUN escape with component scripts running.
3. `blob-b2`: the component's own CSP rejected externalised scripts; relaxed for that variant only (r1 `blob-b2` superseded).
4. Backstop frame key used `routingId`, which changes across navigations; now `frameTreeNodeId` (r1 backstop runs superseded).
5. Analyzer: script success is judged from the component's first reported vector, not the bootstrap message, and the
   `nav.scheme.other` verdict discounts the shell self-check's own request to the same document.

`results/provenance/matrix-r1.json` freezes file digests, git HEAD and Electron binary hash for r1; every r2 attempt has
a `*.provenance.json` sidecar with its argument vector, skip set and capacity sample.

## Running it

Prerequisites (no installation, no elevation): Node 24, `xvfb-run`, `unzip`, and the official Electron zip already in
`~/.cache/electron`. The renderer sandbox is never weakened (no `--no-sandbox`, no web-security flags).

```sh
node modules/design/components/proof/scripts/electron-runtime.mjs         # verify sha256, extract 44.4.5 to /tmp/hqd-sandbox-proof/
node modules/design/components/proof/scripts/run-matrix.mjs [--raw <new dir>] [scenario ids...]
node modules/design/components/proof/scripts/analyze.mjs                  # results/matrix.json + MATRIX.md
scripts/run-locked.sh node --test --test-concurrency=1 modules/design/components/proof/tests/*.test.mjs
```

Each scenario takes the shared check lock (the lock file is configured externally through `HQ_CHECK_LOCK`; this source names no host path and
the actual binding is kept in private evidence; nonblocking flock via `scripts/run-locked.sh`, waiting with sleeps,
never a busy loop) and a fresh capacity sample (load/core ≤ 0.75, ≥ 4 GiB available).
Runs use a scratch profile, a scratch `HOME` and an allow-listed environment (no credentials). `run-matrix.mjs` refuses to reuse a
directory that already holds a scenario result. `scripts/serve-preview.mjs <non-scheme scenario>` serves a scenario over loopback for a browser look.

| Path | Purpose |
| --- | --- |
| `fixture/main.cjs`, `preload.cjs` | replica main process (production `WINDOW_SECURITY`, handlers, permission policy; observers only unless `backstops`) and preload (identical port) |
| `fixture/shell.js` | replica renderer: frame delivery, T10 message validation, shell self-checks |
| `fixture/scenarios.mjs`, `csp.mjs`, `docs.mjs`, `component.mjs`, `probe-body.mjs`, `canary.mjs` | scenario table and policy derivation, document variants, probes, loopback canaries (HTTP, upgrade, bare TCP, UDP) |
| `scripts/` | prepare (type-strip T10), runner, matrix driver, analyzer, provenance, admission, preview server |
| `tests/` | fidelity to the reference, policy derivation, hash behaviour, T10 message validation, evidence invariants |
| `results/` | raw per-attempt JSON/PNG/log, provenance, generated matrix, preview evidence |

Egress ground truth is the canary hit log; in-page API results are detail only. Any hit stops that run (recorded as an escape);
the driver then re-runs the scenario with that single vector excluded so the other rows still get exercised.

## Evidence limits (read before using any row)

- **Replica, not the shell.** Nothing here qualifies the integrated HQ shell, its real `main.ts`/preload, packaged builds, macOS or Windows.
  In-place proof waits for the shell cone to be assigned.
- **Runtime variance.** Electron 44.4.5 / Chromium 152 (cached official zip, checksum verified against the release's SHASUMS256);
  the lockfile pins 44.9.0, whose binary was not on the host. Linux under Xvfb with software rendering.
- **Harness.** The qualified `capture-ui-evidence` Electron harness is built around a built Jones Code app and its backend and cannot launch
  this fixture, so Electron was driven directly and is exploratory, not harness-qualified. The T3 preview was used only for the browser look above.
- **One run per row.** No repetition, so flakiness is unknown. "Denied" means no canary hit plus the API outcome, not universal denial; the probe list is
  not exhaustive (for example WebTransport, shared workers, speculation rules, DNS-level leakage and non-loopback or TLS targets were not exercised).
- **WebRTC.** Host-candidate gathering with no ICE servers may emit mDNS on the local network; that was not captured. No packet capture was taken.
- **Skipped is not passed.** Every `rtc.stun` skip in a follow-on attempt follows a recorded failure and is listed as SKIPPED/ESCAPE, never denied.
- **Scheme handler** was exercised for unknown ids and shape only, not fuzzed. The renderer→main handoff of authored component source is not part of the
  fixture (main pre-registers documents), and `crypto.subtle` availability under a non-secure scheme was not probed.
- **Not tested:** process/session isolation (a separate `WebContentsView` or session partition with its own handlers), header-delivered per-load shell policy,
  real component libraries, performance.

## Recommendation input for the owner (not a decision)

1. Neither approach, as tested, gives "no egress": WebRTC/STUN bypasses `connect-src 'none'` in this runtime under both. Whatever is chosen needs a WebRTC
   mitigation verified **in place** (the `webRTCIPHandlingPolicy` backstop looked effective here) and a decision about process/session-level enforcement.
2. Dedicated scheme fits runtime-authored components best: one narrow `frame-src` token, no per-component coupling, dynamic styles work. Costs: a main-process
   protocol handler and a renderer→main document handoff that the current preload does not have, a non-secure context by default, and a required
   `will-frame-navigate` guard because the policy itself allows moving between component documents.
3. Hashes avoid new main-process surface but only suit a closed set known at shell load: edited or new components stay blocked, an appended meta policy cannot help,
   style attributes need `unsafe-hashes`, dynamic styles stay blocked, and T10's bootstrap must stop embedding the nonce in script text.
4. Baseline fails closed (components do not run). Blob variants are not a path: b0 is refused by `frame-src`, b1 inherits the blocking policy, b2 widens the shell's own policy.
5. Next gates: in-place run in the integrated shell by its cone owner, re-run on the locked Electron version, macOS, and a decision on the STUN path.
