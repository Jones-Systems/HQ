"""Seeded stateful property suite: the Planner service against a reference model.

Each fixed seed drives a few hundred requests through the real HTTP boundary
(``PlanningApp.handle``, or the real request handler over an in-memory
connection; no socket is opened) and, after every one, compares everything
the store persists with ``planner_model.Model``: items, board order,
revisions, history, settings, remembered request ids and their eviction
floor, and backup files.

Three kinds of step go beyond request/response:

- ``reopen`` closes and reopens the store (a clean restart);
- ``crash`` continues on a copy of the database and its write-ahead log taken
  while the store is open (a power cut after the last acknowledged write);
- ``crash_points`` rebuilds the store as it would be found after a power cut
  at every earlier commit, and inside a commit: each image must hold exactly
  the state acknowledged up to that instant, one acknowledged write at a time.

A fourth, ``fault``, makes the store clock raise part-way through a write, so
the transaction is abandoned at different points; nothing of it may remain.

A failure names the seed, the step and the last operations. Add a seed to a
local run with ``HQ_PLANNER_PROPERTY_SEEDS=<seed>``.
"""

from __future__ import annotations

import datetime as _dt
import json
import shutil
import tempfile
from pathlib import Path
from unittest.mock import patch

from planner_model import FEATURES, Gen, Model, Request, resolve_notes
from property_support import PROPERTY_SEEDS, Coverage, Rng, context, exchange, seeds_under_test
from support import StoreTestCase

import planning.store
from planning.server import SECURITY_HEADERS, PlanningApp, make_handler
from planning.store import Store

PORT = 8765
HOST = f"127.0.0.1:{PORT}"
STEPS = 180
REPLAYABLE = ("create", "batch", "update", "move", "archive", "restore", "reviewed", "settings")
# Writes that read the clock once before changing a row, once for history, once to remember the request.
SINGLE_ITEM = ("create", "update", "move", "archive", "restore", "reviewed")
WEIGHTS = {
    "create": 13, "batch": 6, "update": 16, "move": 17, "archive": 5, "restore": 4, "reviewed": 4,
    "settings": 5, "examples_load": 2, "examples_remove": 2, "import": 7, "restore_backup": 3,
    "retry": 6, "reuse": 3, "replay": 10, "reopen": 2, "crash": 2, "crash_points": 3,
}
# Every operation class and refusal the fixed seeds must reach (see the coverage guard).
REQUIRED = (
    "create:applied", "create:replayed", "create:refused:invalid", "create:refused:request_id_reused",
    "batch:applied", "batch:dry_run", "batch:replayed", "batch:refused:invalid",
    "batch:refused:request_id_reused",
    "update:changed", "update:noop", "update:replayed", "update:refused:invalid", "update:refused:not_found",
    "update:refused:revision_conflict", "update:refused:request_id_reused",
    "move:moved", "move:reordered", "move:noop", "move:replayed", "move:refused:invalid",
    "move:refused:order_conflict", "move:refused:revision_conflict", "move:refused:not_found",
    "move:refused:request_id_reused",
    "archive:changed", "archive:noop", "archive:replayed", "archive:refused:revision_conflict",
    "archive:refused:invalid", "archive:refused:not_found", "archive:refused:request_id_reused",
    "restore:changed", "restore:noop", "restore:replayed", "restore:refused:revision_conflict",
    "restore:refused:invalid", "restore:refused:not_found", "restore:refused:request_id_reused",
    "reviewed:applied", "reviewed:replayed", "reviewed:refused:revision_conflict", "reviewed:refused:not_found",
    "reviewed:refused:invalid", "reviewed:refused:request_id_reused",
    "settings:applied", "settings:refused:invalid", "settings:replayed", "settings:refused:request_id_reused",
    "examples_load:applied", "examples_load:refused:examples_present", "examples_remove:applied",
    "import:merge", "import:replace", "import:refused:invalid_import", "import:refused:confirmation_required",
    "import:refused:invalid",
    "restore_backup:replace", "restore_backup:refused:invalid", "restore_backup:refused:not_found",
    "restore_backup:refused:confirmation_required",
    "replay:replayed", "replay:not_applied", "replay:applied_now", "replay:refused:replay_indeterminate",
    "replay:refused:invalid", "replay:refused:not_replayable", "replay:refused:bad_json",
    "replay:refused:request_id_reused", "replay:refused:revision_conflict", "replay:refused:not_found",
    "retention:evicted", "retention:applied_again_after_eviction", "history:trimmed",
    "fault:before_write", "fault:after_write", "fault:after_version_bump", "fault:other", "fault:backup_kept",
    "reopen", "crash", "crash_points:commit", "crash_points:torn_frame", "transport:direct", "transport:wire",
)


class InjectedFault(Exception):
    """Raised by the pinned clock to abandon a write part-way through."""


class Clock:
    """The store clock, pinned to one instant per request; can fail on its n-th reading."""

    def __init__(self):
        self.tick = 0
        self.calls = 0
        self.fail_at = None
        self.fired = False

    @property
    def stamp(self) -> str:
        moment = _dt.datetime(2027, 1, 1, tzinfo=_dt.timezone.utc) + _dt.timedelta(milliseconds=self.tick * 61_007)
        return moment.strftime("%Y-%m-%dT%H:%M:%S.") + f"{moment.microsecond // 1000:03d}Z"

    def advance(self) -> str:
        self.tick += 1
        self.calls = 0
        self.fail_at = None
        self.fired = False
        return self.stamp

    def __call__(self) -> str:
        self.calls += 1
        if self.fail_at == self.calls:
            self.fired = True
            raise InjectedFault(f"injected failure at clock reading {self.calls}")
        return self.stamp


class Answer:
    def __init__(self, status: int, headers: dict, body: bytes):
        self.status = status
        self.headers = {k.lower(): v for k, v in headers.items()}
        self.body = body

    def json(self):
        return json.loads(self.body)


class StatefulContract(StoreTestCase):
    maxDiff = None

    def setUp(self):
        super().setUp()
        self.clock = Clock()
        self.coverage = Coverage()
        clock = patch.object(planning.store, "utc_now", self.clock)
        clock.start()
        self.addCleanup(clock.stop)

    # ------------------------------------------------------------- transport

    def open_app(self) -> None:
        # Verify production Store opens with synchronous=FULL, then skip per-commit fsyncs during the
        # in-process WAL simulation (WAL frames, checksums, and crash-point prefixes are byte-identical).
        self.assertEqual(self.store._conn.execute("PRAGMA synchronous").fetchone()[0], 2)
        self.store._conn.execute("PRAGMA synchronous=OFF")
        # Keep every frame in the log between the suite's own checkpoints, so each
        # earlier crash instant can be rebuilt from a prefix of it.
        self.store._conn.execute("PRAGMA wal_autocheckpoint=0")
        self.store._conn.execute("PRAGMA wal_checkpoint(TRUNCATE)").fetchall()
        self.app = PlanningApp(self.store, port=PORT)
        self.handler = make_handler(self.app)
        self.handler.log_message = lambda *args, **kwargs: None

    def send(self, method: str, path: str, body: bytes = b"", request_id: str | None = None) -> Answer:
        headers = {"host": HOST}
        if method != "GET":
            headers.update({"content-type": "application/json", "x-planning-request": "1"})
        if request_id is not None:
            headers["x-request-id"] = request_id
        if not self.wire:
            response = self.app.handle(method, path, headers, body)
            return Answer(response.status, response.headers, response.body)
        head = "".join(f"{key}: {value}\r\n" for key, value in headers.items())
        raw = (f"{method} {path} HTTP/1.1\r\n{head}Content-Length: {len(body)}\r\n"
               f"Connection: close\r\n\r\n").encode() + body
        head, _, payload = exchange(self.handler, raw, PORT).partition(b"\r\n\r\n")
        lines = head.decode().split("\r\n")
        seen = dict(line.split(": ", 1) for line in lines[1:])
        answer = Answer(int(lines[0].split(" ")[1]), seen, payload)
        self.assertEqual(int(answer.headers["content-length"]), len(payload), "framed length")
        for key, value in SECURITY_HEADERS.items():
            self.assertEqual(answer.headers.get(key.lower()), value, f"security header {key}")
        if answer.status == 500 and self.clock.fired:
            raise InjectedFault("the handler answered 500 for the injected failure")
        return answer

    def read(self, path: str):
        answer = self.send("GET", path)
        self.assertEqual(answer.status, 200, f"GET {path}: {answer.body[:300]!r}")
        return answer.json()

    def snapshot(self):
        return self.read("/api/state")

    def export(self):
        return self.read("/api/export")

    # ----------------------------------------------------------- comparisons

    @staticmethod
    def remembered(store: Store) -> list:
        rows = store._conn.execute(
            "SELECT request_id, fingerprint, status, response FROM requests ORDER BY rowid").fetchall()
        return [[r[0], r[1], r[2], json.loads(r[3])] for r in rows]

    def persisted(self, store: Store) -> dict:
        """Everything a store holds, read below the HTTP layer."""
        export = store.export()
        return {"version": export["state_version"],
                "floor": store.api_version()["request_retention"]["evicted_through_version"],
                "settings": export["settings"], "items": export["items"], "history": export["history"],
                "requests": self.remembered(store)}

    def check_state(self, model: Model, rng: Rng, step: int) -> None:
        at = self.clock.stamp
        retention = {"max": planning.store.MAX_REMEMBERED_REQUESTS, "evicted_through_version": model.floor}
        self.assertEqual(self.snapshot(), {
            "items": model.ordered(), "settings": model.settings, "state_version": model.version,
            "server_time": at, "api": 2, "features": FEATURES, "request_retention": retention})
        self.assertEqual(self.export(), model.export_document(at))
        self.assertEqual(self.read("/api/version"), {
            "state_version": model.version, "api": 2, "features": FEATURES, "request_retention": retention})
        self.assertEqual(self.remembered(self.store), model.canonical()["requests"])
        self.assertFalse(self.store._conn.in_transaction, "no transaction may stay open between requests")
        listed = [b["name"] for b in self.read("/api/backups")["backups"]]
        self.assertEqual(sorted(listed), sorted(model.backups))
        self.assertEqual(listed, sorted(listed, key=lambda n: (n[:23], int(n[24:-5] or 0)), reverse=True),
                         "backups are listed newest first")
        if model.items:
            item = rng.pick(model.stable())
            self.assertEqual(self.read(f"/api/items/{item['id']}"), {"item": item})
            mine = [{k: h[k] for k in ("at", "action", "detail")} for h in model.history if h["item_id"] == item["id"]]
            self.assertEqual(self.read(f"/api/items/{item['id']}/history"), {"history": mine[::-1][:100]})
        if step % 8 == 0:
            markdown = self.send("GET", "/api/export.md")
            self.assertEqual(markdown.status, 200)
            text = markdown.body.decode("utf-8")
            for item in model.items.values():
                self.assertIn(f"### {item['title']}\n", text)

    def remember(self, model: Model) -> None:
        # Every acknowledged write raises the version by one, so a version names one state for good.
        if model.version not in self.states:
            self.states[model.version] = resolve_notes(model.canonical())

    # ------------------------------------------------------- restart and crash

    def fresh_store(self) -> None:
        self.store.close()
        self.db_path = Path(tempfile.mkdtemp(dir=self._tmp.name, prefix="seed-")) / "planning.sqlite3"
        self.store = Store(self.db_path)
        self.open_app()

    def restart(self) -> None:
        self.reopen()
        self.open_app()

    def _image(self, wal: bytes | None, backups: bool = False) -> Path:
        """A copy of the database as a power cut would leave it: the main file plus a log prefix."""
        folder = Path(tempfile.mkdtemp(dir=self._tmp.name, prefix="image-"))
        shutil.copyfile(self.db_path, folder / self.db_path.name)
        log = Path(f"{self.db_path}-wal")
        if wal is None and log.exists():
            shutil.copyfile(log, folder / log.name)
        elif wal:
            (folder / log.name).write_bytes(wal)
        if backups and self.store.backup_dir.is_dir():
            shutil.copytree(self.store.backup_dir, folder / self.store.backup_dir.name)
        return folder / self.db_path.name

    def crash(self) -> None:
        image = self._image(None, backups=True)
        self.store.close()
        self.db_path = image
        self.store = Store(image)
        self.open_app()

    def crash_points(self, model: Model, rng: Rng) -> None:
        log = Path(f"{self.db_path}-wal")
        data = log.read_bytes() if log.exists() else b""
        if len(data) > 32:
            frame = 24 + int.from_bytes(data[8:12], "big")
            ends = range(32 + frame, len(data) + 1, frame)
            commits = [end for end in ends if int.from_bytes(data[end - frame + 4:end - frame + 8], "big")]
            # With no checkpoint since the last check, the log holds one commit per acknowledged write.
            first = model.version - len(commits)
            self.assertIn(first, self.states, "more commits in the log than acknowledged writes")
            points = [(0, first)] + [(end, first + n + 1) for n, end in enumerate(commits)]
            torn = [(end - rng.between(1, frame - 1), version - 1) for end, version in rng.sample(points[1:], 3)]
            db_bytes = self.db_path.read_bytes()
            folder = Path(tempfile.mkdtemp(dir=self._tmp.name, prefix="image-"))
            image = folder / self.db_path.name
            image_wal = folder / log.name
            image_shm = Path(f"{image}-shm")
            try:
                for cut, version in points + torn:
                    image.write_bytes(db_bytes)
                    if cut:
                        image_wal.write_bytes(data[:cut])
                    elif image_wal.exists():
                        image_wal.unlink()
                    if image_shm.exists():
                        image_shm.unlink()
                    recovered = Store(image)
                    try:
                        found = self.persisted(recovered)
                    finally:
                        # Disposable crash-recovery image is overwritten/deleted immediately; skip close fsync.
                        recovered._conn.execute("PRAGMA synchronous=OFF")
                        recovered.close()
                    self.assertEqual(found, self.states[version],
                                     f"a power cut {cut} bytes into the log must leave exactly the state "
                                     f"acknowledged as version {version}")
                    self.coverage.hit("crash_points:commit" if (cut, version) in points else "crash_points:torn_frame")
            finally:
                shutil.rmtree(folder)
        self.store._conn.execute("PRAGMA wal_checkpoint(TRUNCATE)").fetchall()

    # ------------------------------------------------------------------ steps

    def next_request(self, kind: str, gen: Gen, model: Model, at: str, saved: list) -> Request:
        if kind == "create":
            return gen.create()
        if kind == "batch":
            return gen.batch()
        if kind == "update":
            return gen.update(model)
        if kind == "move":
            return gen.move(model)
        if kind in ("archive", "restore", "reviewed"):
            return gen.action(model, kind)
        if kind == "settings":
            return gen.settings()
        if kind in ("examples_load", "examples_remove"):
            return gen.examples(kind == "examples_load")
        if kind == "import":
            damage = None
            if gen.rng.chance(0.45):  # the refusal reached least so far; a damaged file counts for less
                damage = self.least({"mode": "import:refused:invalid", "confirm": "import:refused:confirmation_required",
                                     "file": "import:refused:invalid_import"}, scale={"file": 4})
            return gen.import_data(model, at, saved, damage)
        variants = {"missing": "restore_backup:refused:not_found", "malformed": "restore_backup:refused:invalid"}
        if model.backups:
            variants.update(ok="restore_backup:replace", confirm="restore_backup:refused:confirmation_required")
        return gen.restore_backup(model, self.least(variants, scale={"ok": 4}))

    def least(self, options: dict, scale: dict | None = None) -> str:
        """The option whose coverage class has run least so far (first wins a tie). Coverage is a
        pure function of the seeds already run, so this choice is as repeatable as a seeded one."""
        scale = scale or {}
        return min(options, key=lambda option: self.coverage.counts.get(options[option], 0) / scale.get(option, 1))

    def run_seed(self, seed: int, index: int, steps: int = STEPS) -> None:
        rng = Rng(seed)
        gen = Gen(rng)
        # Alternate small and default limits so eviction and trimming run, and so do the shipped values.
        small = index % 3 != 1
        limits = {"MAX_REMEMBERED_REQUESTS": 4 if small else 2000, "MAX_HISTORY_PER_ITEM": 3 if small else 200}
        self.wire = index % 2 == 1
        self.coverage.hit("transport:wire" if self.wire else "transport:direct")
        with patch.multiple(planning.store, **limits):
            self.fresh_store()
            model = Model(self, max_requests=limits["MAX_REMEMBERED_REQUESTS"],
                          max_history=limits["MAX_HISTORY_PER_ITEM"])
            self.states = {}
            self.remember(model)
            sent: list = []     # (request, request id, state version seen before sending)
            saved: list = []    # earlier exports, used as import files
            evicted: set = set()
            trace: list[str] = []
            self.outline: list[str] = []
            for step in range(1, steps + 1):
                try:
                    self.step(rng, gen, model, sent, saved, evicted, trace)
                    self.check_state(model, rng, step)
                    self.remember(model)
                    if step == steps:
                        self.crash_points(model, rng)
                except Exception as error:  # noqa: BLE001 - re-raised with the seed and step
                    raise AssertionError(f"{context(seed, step, trace)}{type(error).__name__}: {error}") from error

    def step(self, rng, gen, model, sent, saved, evicted, trace) -> None:
        kind = rng.weighted(WEIGHTS)
        at = self.clock.advance()
        if kind in ("reopen", "crash", "crash_points"):
            trace.append(kind)
            self.outline.append(kind)
            if kind == "crash_points":
                self.crash_points(model, rng)
            else:
                self.restart() if kind == "reopen" else self.crash()
                self.coverage.hit(kind)
            return
        request_id = gen.request_id() if rng.chance(0.7) else None
        again = False
        forgotten = [entry for entry in sent if entry[1] in evicted]
        if kind == "retry" and sent:
            # A request the service still remembers (each kind in turn), one whose record was
            # evicted, or any recent one.
            remembered = sorted((entry for entry in sent if model.recorded(entry[1]) is not None
                                 and model.recorded(entry[1])["fingerprint"] == entry[0].fingerprint),
                                key=lambda entry: self.coverage.counts.get(f"{entry[0].kind}:replayed", 0))
            roll = rng.int(4)
            request, request_id, _ = (remembered[0] if roll < 2 and remembered
                                      else rng.pick(forgotten) if roll == 2 and forgotten
                                      else rng.pick(sent[-10:]))
            again = request_id in evicted
        elif kind == "reuse" and model.requests:
            request_id = rng.pick(model.requests)["id"]  # a remembered id, now with a different body
            again_kind = self.least({k: f"{k}:refused:request_id_reused" for k in REPLAYABLE})
            request = self.next_request(again_kind, gen, model, at, saved)
        elif kind == "replay":
            fresh = self.next_request(rng.pick(REPLAYABLE), gen, model, at, saved)
            request, request_id = gen.replay(model, sent, fresh), None
        else:
            kind = kind if kind not in ("retry", "reuse") else "create"
            request = self.next_request(kind, gen, model, at, saved)
        trace.append(f"{request!r} [request id {request_id}]")
        if request.kind in REPLAYABLE and request_id:
            sent.append((request, request_id, model.version))
        expected = model.expect(request, request_id, at)
        before = {r["id"] for r in model.requests}
        history = len(model.history)
        replacing = request.kind in ("import", "restore_backup")
        if expected.code is None and not expected.replayed and rng.chance(0.3 if replacing else 0.07):
            # A replacement reads the clock for its backup first; with a request id, the second reading
            # (remembering the request) comes after the backup file and the whole replacement were written.
            self.clock.fail_at = 2 if replacing and request_id else rng.between(1, 3)
        try:
            answer = self.send(request.method, request.path, request.body, request_id)
        except InjectedFault:
            self.assertTrue(self.clock.fired)
            self.clock.fail_at = None
            trace.append(f"  -> injected failure at clock reading {self.clock.calls}: nothing may remain")
            self.outline.append(f"{request.kind} fault {self.clock.calls}")
            stages = ("before_write", "after_write", "after_version_bump")
            self.coverage.hit(f"fault:{stages[self.clock.calls - 1] if request.kind in SINGLE_ITEM else 'other'}")
            if self.store.backup_dir.is_dir():
                for entry in self.store.backup_dir.iterdir():  # written before the abandoned replacement
                    if entry.name not in model.backups:
                        model.backups[entry.name] = model.kept_export(at)
                        self.check_backup(model, entry.name)
                        self.coverage.hit("fault:backup_kept")
            return
        self.clock.fail_at = None
        payload = answer.json()
        trace.append(f"  -> {answer.status} {json.dumps(payload)[:240]}")
        self.outline.append(f"{request.kind} {request.method} {answer.status} {payload.get('error', expected.label)}")
        self.assertEqual(answer.headers["content-type"], "application/json; charset=utf-8")
        self.assertEqual(answer.status, expected.status, payload)
        self.assertEqual(answer.headers.get("x-replayed"), "1" if expected.replayed else None)
        if expected.code is not None:
            self.assertEqual(payload.get("error"), expected.code, payload)
            self.assertIsInstance(payload.get("message"), str)
            details = dict(expected.details)
            field = details.pop("field", None)
            if field is not None:
                self.assertIn(field, [e["field"] for e in payload["errors"]], payload)
            for key, value in details.items():  # the current item of a conflict, the replay floor
                self.assertEqual(payload.get(key), value, f"refusal detail {key}")
            self.coverage.hit(f"{request.kind}:refused:{expected.code}")
            return
        known = set(model.backups)
        expected.settle(payload, self)
        for name in set(model.backups) - known:
            self.check_backup(model, name)
        gone = before - {r["id"] for r in model.requests}
        if gone:
            evicted.update(gone)
            self.coverage.hit("retention:evicted")
        if again and expected.label == "applied":
            self.coverage.hit("retention:applied_again_after_eviction")
        if len(model.history) <= history and expected.label == "applied" and payload.get("changed"):
            self.coverage.hit("history:trimmed")
        if rng.chance(0.08):
            saved.append(model.kept_export(at))
            del saved[:-3]
        outcome = expected.label if request.kind == "replay" else model.outcome or expected.label
        self.coverage.hit(f"{request.kind}:{outcome.replace('replay.', '')}")

    def check_backup(self, model: Model, name: str) -> None:
        on_disk = json.loads((self.store.backup_dir / name).read_text(encoding="utf-8"))
        self.assertEqual(on_disk, resolve_notes(model.backups[name]), f"backup {name} holds the replaced state")

    def test_a_seed_always_produces_the_same_operations(self):
        """Item ids are random, so a seed must never branch on them: two runs send the same kinds
        of request in the same order and get the same outcomes."""
        outlines = []
        for _ in range(2):
            self.coverage = Coverage()
            self.run_seed(PROPERTY_SEEDS[-1], 0, steps=70)
            outlines.append(self.outline)
        self.assertEqual(outlines[0], outlines[1])
        self.assertGreater(len(set(outlines[0])), 12, "the outline must tell operations apart")

    def test_fixed_seeds_agree_with_the_reference_model_and_reach_every_operation_class(self):
        completed = []
        for index, seed in enumerate(PROPERTY_SEEDS):
            with self.subTest(seed=seed):
                self.run_seed(seed, index)
                completed.append(seed)
        if len(completed) == len(PROPERTY_SEEDS):  # a failed seed already says what broke
            missing = self.coverage.missing(REQUIRED)
            self.assertEqual(missing, [], f"the fixed seeds no longer reach: {missing}\nreached: "
                                          f"{json.dumps(self.coverage.counts, indent=1, sort_keys=True)}")
        for index, seed in enumerate(seeds_under_test()[len(PROPERTY_SEEDS):]):  # exploratory seeds, if any
            with self.subTest(seed=seed):
                self.run_seed(seed, len(PROPERTY_SEEDS) + index)
