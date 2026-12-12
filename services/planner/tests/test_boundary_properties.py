"""Seeded property suite for the Planner's HTTP boundary: request parsing,
field and file validation, and fail-closed refusal.

Four properties hold for every request, however malformed:

1. the service answers; it never raises and never answers 5xx;
2. the answer is strict JSON (no ``NaN``/``Infinity``, valid UTF-8);
3. a refusal (4xx) leaves every stored byte as it was;
4. an accepted write leaves every read working, and everything stored still
   satisfies the documented limits, checked here by an independent validator.

The requests come from three generators: single faults planted at every
position of a valid body (exhaustive for the values that are hardest to
carry, sampled by seed for the rest), header and target combinations checked
against the documented guard order, and raw HTTP framing sent to the real
request handler over an in-memory connection. No socket is opened.
"""

from __future__ import annotations

import base64
import copy
import json
import re
from pathlib import Path

from property_support import Coverage, Rng, answers, exchange, seeds_under_test, strict_json
from support import StoreTestCase

from planning.server import MAX_BODY, MAX_IMPORT_BODY, REPLAY_MAX_BODY, SECURITY_HEADERS, PlanningApp, make_handler
from planning.store import MAX_IMPORT_ITEMS

PORT = 8765
HOST = f"127.0.0.1:{PORT}"
STATUSES = ("inbox", "considering", "next", "active", "on_hold", "done", "dropped")
KINDS = ("project", "idea", "goal", "chore")
REFERENCE_KINDS = ("url", "doc", "repo", "pr", "project", "workstream", "other")
ITEM_KEYS = {"id", "revision", "title", "kind", "status", "motivation", "horizon", "priority", "area", "notes",
             "next_steps", "references", "dates", "position", "is_example", "created_at", "updated_at",
             "archived_at", "reviewed_at"}
ID = re.compile(r"[A-Za-z0-9_-]{6,40}")
STAMP = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z")
VALUE = {"day": r"[0-9]{4}-[0-9]{2}-[0-9]{2}", "week": r"[0-9]{4}-W[0-9]{2}", "month": r"[0-9]{4}-[0-9]{2}",
         "quarter": r"[0-9]{4}-Q[1-4]", "year": r"[0-9]{4}"}
TIME = re.compile(r"([01][0-9]|2[0-3]):[0-5][0-9]")
HQ_TARGET = {"version": 1, "domain": "work", "projectId": "p1", "kind": "task", "entityId": "e1",
             "title": "Target", "returnDestination": {"domain": "work", "destination": "/tasks/e1"}}
# Values no field accepts as they are, or accepts only in one documented way.
HOSTILE = (None, True, False, 0, -1, 1.5, 2 ** 53 + 1, 10 ** 30, "", " ", "0", "x" * 301, "a\nb", "bad\x00",
           [], {}, [[]], [None], {"a": 1}, "replace", "inbox", "backup-20200101T000000Z.json")
# Values that are hard to carry: exhaustively planted at every position of every body.
UNSERVABLE = (float("nan"), float("inf"), "lone\ud800surrogate")
HOSTILE_KEYS = ("extra", "", "bad\udfffkey", "__proto__", "id ")
# What a route answers to an empty body (read as {}), where that is not a field refusal.
EMPTY_BODY = {"/api/examples/remove": (200, None), "/api/import/preview": (422, "invalid_import")}


def text_problem(value, limit: int, *, multiline: bool = False, required: bool = False) -> str | None:
    if not isinstance(value, str):
        return "is not text"
    if len(value) > limit:
        return f"is longer than {limit}"
    if required and not value:
        return "is empty"
    allowed = "\n\t" if multiline else ""
    if any((ord(c) < 32 and c not in allowed) or ord(c) == 127 or 0xD800 <= ord(c) <= 0xDFFF for c in value):
        return "has control characters or lone surrogates"
    if multiline:
        return "keeps a carriage return" if "\r" in value else None
    return None if value == " ".join(value.split()) else "is not single-spaced"


def item_problems(item) -> list[str]:
    """Why a stored item breaks the documented field rules (README "Fields"); empty when it does not."""
    out: list[str] = []
    if not isinstance(item, dict) or set(item) != ITEM_KEYS:
        return [f"unexpected item shape {sorted(item) if isinstance(item, dict) else item!r}"]

    def need(ok: bool, message: str) -> None:
        if not ok:
            out.append(message)

    def text(name, value, limit, **options) -> None:
        problem = text_problem(value, limit, **options)
        need(problem is None, f"{name} {problem}")

    need(isinstance(item["id"], str) and bool(ID.fullmatch(item["id"])), "id is malformed")
    need(type(item["revision"]) is int and item["revision"] >= 1, "revision is not a positive whole number")
    need(type(item["position"]) is int, "position is not a whole number")
    need(type(item["is_example"]) is bool, "is_example is not a boolean")
    text("title", item["title"], 200, required=True)
    need(item["kind"] in KINDS, "kind is unknown")
    need(item["status"] in STATUSES, "status is unknown")
    for name, options in (("motivation", ("need", "want", "exploring")), ("horizon", ("now", "soon", "later", "someday")),
                          ("priority", ("high", "normal", "low"))):
        need(item[name] is None or (isinstance(item[name], str) and item[name] in options), f"{name} is unknown")
    if item["area"] is not None:
        text("area", item["area"], 40, required=True)
    text("notes", item["notes"], 20000, multiline=True)
    for name in ("created_at", "updated_at"):
        need(isinstance(item[name], str) and bool(STAMP.fullmatch(item[name])), f"{name} is not a UTC timestamp")
    for name in ("archived_at", "reviewed_at"):
        need(item[name] is None or (isinstance(item[name], str) and bool(STAMP.fullmatch(item[name]))),
             f"{name} is not a UTC timestamp or null")
    for name, limit in (("next_steps", 100), ("references", 30), ("dates", 20)):
        entries = item[name]
        if not isinstance(entries, list) or len(entries) > limit or not all(isinstance(e, dict) for e in entries):
            out.append(f"{name} is not a list of at most {limit} entries")
            continue
        ids = [e.get("id") for e in entries]
        need(all(isinstance(i, str) and ID.fullmatch(i) for i in ids) and len(set(ids)) == len(ids),
             f"{name} ids are malformed or repeated")
    if out:
        return out
    for step in item["next_steps"]:
        need(set(step) == {"id", "text", "done"} and type(step["done"]) is bool, "a step has the wrong shape")
        text("step text", step.get("text"), 300, required=True)
    for ref in item["references"]:
        if ref.get("kind") == "hq":
            need(set(ref) == {"id", "kind", "label", "target"} and isinstance(ref["target"], dict)
                 and ref["target"].get("version") == 1, "an HQ reference has the wrong shape")
            text("reference label", ref.get("label"), 200, required=True)
            continue
        need(set(ref) == {"id", "kind", "label", "url"} and ref["kind"] in REFERENCE_KINDS,
             "a reference has the wrong shape")
        url = ref.get("url")
        need(isinstance(url, str) and len(url) <= 2000 and (url == "" or re.match(r"https?://[^/\s]", url, re.I))
             and not re.search(r"[\s\x00-\x1f\x7f\ud800-\udfff]", url or ""), "a reference link is not http(s)")
        text("reference label", ref.get("label"), 2000, required=True)
    for date in item["dates"]:
        allowed = {"id", "kind", "precision", "value", "time", "end_time", "tz", "note"}
        need(allowed <= set(date) <= allowed | {"instant", "end_instant", "tz_abbr"}, "a date has the wrong shape")
        if out:
            return out
        need(date["kind"] in ("target", "deadline", "start", "event"), "a date kind is unknown")
        need(date["precision"] in VALUE and isinstance(date["value"], str)
             and bool(re.fullmatch(VALUE.get(date["precision"], "x"), date["value"])), "a date value does not fit")
        text("date note", date["note"], 120)
        if date["time"] is None:
            need(date["end_time"] is None and date["tz"] is None and "instant" not in date,
                 "an untimed date carries time fields")
        else:
            need(date["precision"] == "day" and isinstance(date["time"], str) and bool(TIME.fullmatch(date["time"]))
                 and isinstance(date["tz"], str) and bool(date["tz"]) and bool(STAMP.fullmatch(date.get("instant", "")))
                 and isinstance(date.get("tz_abbr"), str), "a timed date is incomplete")
            need(date["end_time"] is None or (isinstance(date["end_time"], str) and TIME.fullmatch(date["end_time"])
                                              and date["end_time"] > date["time"] and "end_instant" in date),
                 "a date end time is malformed")
    return out


def positions(value, path=()):
    """Every position in a JSON document: the path to each value, parents before children."""
    yield path
    if isinstance(value, dict):
        for key in value:
            yield from positions(value[key], (*path, key))
    elif isinstance(value, list):
        for index in range(len(value)):
            yield from positions(value[index], (*path, index))


def planted(document, path, value):
    """A copy of ``document`` with ``value`` at ``path``."""
    if not path:
        return value
    out = copy.deepcopy(document)
    node = out
    for key in path[:-1]:
        node = node[key]
    node[path[-1]] = value
    return out


def at(document, path):
    for key in path:
        document = document[key]
    return document


class BoundaryCase(StoreTestCase):
    maxDiff = None

    def setUp(self):
        super().setUp()
        self.coverage = Coverage()
        self.failures: list[str] = []
        self.serial = 0
        self.stores = 0
        self.unchanged = None  # what stored() last returned, while nothing has been accepted since
        self.target = None  # the item (and backup) the next damaged request names
        self.serve()

    def serve(self) -> None:
        # Durability is the stateful suite's subject. These checks only read answers, so they skip WAL disk writes and fsyncs.
        self.store._conn.execute("PRAGMA journal_mode=MEMORY")
        self.store._conn.execute("PRAGMA synchronous=OFF")
        self.app = PlanningApp(self.store, port=PORT)
        self.handler = make_handler(self.app)
        self.handler.log_message = lambda *args, **kwargs: None

    def fresh_store(self) -> None:
        """Start again on an empty store, so what one broken request left behind cannot hide the next."""
        from planning.store import Store

        self.store.close()
        self.stores += 1
        self.db_path = Path(self._tmp.name) / f"store-{self.stores}" / "planning.sqlite3"
        self.db_path.parent.mkdir()
        self.store = Store(self.db_path)
        self.unchanged = self.target = None
        self.serve()

    def attempt(self, check, *args) -> None:
        """Run one check; record a broken property and carry on, so one run reports every distinct fault."""
        try:
            check(*args)
        except AssertionError as error:
            self.failures.append(str(error))
            self.fresh_store()

    def assert_no_failures(self) -> None:
        if self.failures:
            shown = "\n\n".join(message[:1200] for message in self.failures[:8])
            self.fail(f"{len(self.failures)} request(s) broke a property; the first {min(8, len(self.failures))}:\n\n{shown}")

    # ---------------------------------------------------------------- helpers

    def headers(self, method: str, **extra) -> dict:
        out = {"host": HOST}
        if method not in ("GET", "HEAD"):
            out.update({"content-type": "application/json", "x-planning-request": "1"})
        out.update(extra)
        return {k: v for k, v in out.items() if v is not None}

    def call(self, method: str, path: str, body=None, raw: bytes | None = None, headers: dict | None = None):
        """One request through the transport-independent app. Returns (status, strict payload, headers)."""
        data = raw if raw is not None else b"" if body is None else json.dumps(body).encode()
        response = self.app.handle(method, path, self.headers(method) if headers is None else headers, data)
        self.assertNotEqual(response.status // 100, 5, f"{method} {path} answered {response.status}: {response.body[:200]!r}")
        if method not in ("GET", "HEAD") and response.status < 400:
            self.unchanged = self.target = None  # something was accepted: compare and aim afresh
        if response.headers["Content-Type"].startswith("application/json"):
            return response.status, strict_json(response.body), response.headers
        return response.status, response.body, response.headers

    def _state_signature(self):
        """Cheap mutation detector; any SQLite row/schema/transaction or backup change triggers a full stored() check."""
        try:
            st = self.store.backup_dir.stat()
            backups = (st.st_mtime_ns, st.st_size)
        except FileNotFoundError:
            backups = None
        schema_ver = self.store._conn.execute("PRAGMA schema_version").fetchone()[0]
        return (self.store._conn.total_changes, schema_ver, self.store._conn.in_transaction, backups)

    def stored(self) -> str:
        """Every stored byte that a request could change, as one comparable string."""
        export = self.store.export()
        rows = self.store._conn.execute("SELECT request_id, fingerprint, status, response FROM requests ORDER BY rowid")
        backups = sorted(p.name for p in self.store.backup_dir.iterdir()) if self.store.backup_dir.is_dir() else []
        return json.dumps([export["state_version"], export["settings"], export["items"], export["history"],
                           [tuple(r) for r in rows], self.store.api_version()["request_retention"], backups],
                          sort_keys=True)

    def assert_reads_work(self, why: str) -> None:
        """Every read endpoint answers 200 with strict JSON, and what is stored obeys the field rules."""
        status, state, _ = self.call("GET", "/api/state")
        self.assertEqual(status, 200, why)
        for item in state["items"]:
            self.assertEqual(item_problems(item), [], f"{why}: stored item {item.get('id')}")
            for path in (f"/api/items/{item['id']}", f"/api/items/{item['id']}/history"):
                self.assertEqual(self.call("GET", path)[0], 200, why)
        settings = state["settings"]
        self.assertEqual(set(settings), {"default_tz", "week_start", "stale_days"}, why)
        self.assertTrue(isinstance(settings["default_tz"], str) and 0 < len(settings["default_tz"]) <= 64, why)
        self.assertIn(settings["week_start"], ("sun", "mon"), why)
        self.assertTrue(type(settings["stale_days"]) is int and 1 <= settings["stale_days"] <= 365, why)
        for path in ("/api/export", "/api/version", "/api/backups"):
            self.assertEqual(self.call("GET", path)[0], 200, why)
        status, markdown, _ = self.call("GET", "/api/export.md")
        self.assertEqual(status, 200, why)
        markdown.decode("utf-8")
        # An item that does not exist has no page and no history, and a read is not answered by another route.
        for path in ("/api/items/no-such-item", "/api/items/no-such-item/history", "/api/items/no-such-item/archive",
                     "/api/items", "/api/state/", "/api/nothing"):
            status, payload, _ = self.call("GET", path)
            self.assertEqual((status, payload.get("error")), (404, "not_found"), f"{why}: GET {path}")

    def reset(self) -> None:
        """Empty the store between test cases without writing and fsyncing a backup file each time."""
        conn = self.store._conn
        conn.execute("BEGIN IMMEDIATE")
        try:
            conn.execute("DELETE FROM items")
            conn.execute("DELETE FROM history")
            conn.execute("DELETE FROM requests")
            conn.execute("DELETE FROM settings")
            conn.execute("COMMIT")
        except BaseException:
            if conn.in_transaction:
                conn.execute("ROLLBACK")
            raise
        self.unchanged = self.target = None

    def request_id(self) -> str:
        self.serial += 1
        return f"boundary-{self.serial:06d}"

    def seed_item(self, **fields) -> dict:
        status, payload, _ = self.call("POST", "/api/items", {"fields": {"title": "Seeded", **fields}})
        self.assertEqual(status, 201, payload)
        return payload["item"]

    def export_file(self, count: int = 2) -> dict:
        """A small valid import file with fresh ids, so a merge inserts every item and its history."""
        items, history = [], []
        for _ in range(count):
            self.serial += 1
            item_id = f"file-item-{self.serial:06d}"
            items.append({
                "id": item_id, "revision": 2, "title": f"Filed {self.serial}", "kind": "project", "status": "next",
                "motivation": "need", "horizon": "soon", "priority": "high", "area": "Home", "notes": "two\nlines",
                "next_steps": [{"id": f"step-{self.serial:06d}", "text": "First", "done": True}],
                "references": [{"id": f"ref-{self.serial:06d}", "kind": "doc", "label": "Doc", "url": ""},
                               {"id": f"hqr-{self.serial:06d}", "kind": "hq", "label": "Linked",
                                "target": copy.deepcopy(HQ_TARGET)}],
                "dates": [{"id": f"date-{self.serial:06d}", "kind": "event", "precision": "day", "value": "2027-01-15",
                           "time": "09:30", "end_time": "10:45", "tz": "America/New_York", "note": "kickoff"}],
                "position": 1024, "is_example": False, "created_at": "2026-05-01T10:00:00.000Z",
                "updated_at": "2026-05-02T10:00:00Z", "archived_at": None, "reviewed_at": "2026-05-03T10:00:00.5Z"})
            history.append({"item_id": item_id, "at": "2026-05-01T10:00:00.000Z", "action": "created",
                            "detail": {"fields": [], "changes": {"status": [None, "next"]}, "n": 1}})
        return {"format": "jones-planning-export", "version": 1, "exported_at": "2026-05-04T00:00:00.000Z",
                "state_version": 9, "settings": {"default_tz": "UTC", "week_start": "mon", "stale_days": 30},
                "items": items, "history": history}

    # ------------------------------------------------------- planted faults

    def bodies(self) -> list:
        """(label, method, path factory, valid body factory) for every write route."""
        fields = {"title": "Whole item", "kind": "goal", "status": "active", "motivation": "want", "horizon": "later",
                  "priority": "low", "area": "Deep Work", "notes": "n",
                  "next_steps": [{"id": "step-aaaa", "text": "One", "done": False}],
                  "references": [{"id": "ref-aaaa", "kind": "repo", "label": "Repo", "url": "https://example.com/r"},
                                 {"kind": "hq", "target": copy.deepcopy(HQ_TARGET)}],
                  "dates": [{"id": "date-aaaa", "kind": "deadline", "precision": "week", "value": "2027-W10", "note": "x"},
                            {"kind": "event", "precision": "day", "value": "2027-07-15", "time": "09:30",
                             "end_time": "10:00", "tz": "America/New_York"}]}

        def target():
            return self.seed_item(status="next")

        def replay():
            inner = json.dumps({"fields": {"title": f"Replayed {self.request_id()}"}}).encode()
            return {"mode": "resend", "request_id": self.request_id(), "method": "POST", "path": "/api/items",
                    "body_b64": base64.b64encode(inner).decode(), "sent_after_version": self.store.version()}

        return [
            ("create", "POST", lambda t: "/api/items", lambda t: {"fields": copy.deepcopy(fields)}),
            ("batch", "POST", lambda t: "/api/items/batch",
             lambda t: {"items": [copy.deepcopy(fields), {"title": "Second"}], "dry_run": False}),
            ("update", "PATCH", lambda t: f"/api/items/{t['id']}",
             lambda t: {"revision": t["revision"], "patch": copy.deepcopy(fields)}),
            ("move", "POST", lambda t: f"/api/items/{t['id']}/move",
             lambda t: {"revision": t["revision"], "status": "done", "place": "top"}),
            ("archive", "POST", lambda t: f"/api/items/{t['id']}/archive", lambda t: {"revision": t["revision"]}),
            ("reviewed", "POST", lambda t: f"/api/items/{t['id']}/reviewed", lambda t: {"revision": t["revision"]}),
            ("settings", "PUT", lambda t: "/api/settings",
             lambda t: {"settings": {"default_tz": "Europe/Paris", "week_start": "mon", "stale_days": 30}}),
            ("import", "POST", lambda t: "/api/import", lambda t: {"mode": "merge", "data": self.export_file(1)}),
            ("replace", "POST", lambda t: "/api/import",
             lambda t: {"mode": "replace", "confirm": "replace", "data": self.export_file(1)}),
            ("preview", "POST", lambda t: "/api/import/preview", lambda t: {"data": self.export_file(1)}),
            ("replay", "POST", lambda t: "/api/requests/replay", lambda t: replay()),
            ("restore", "POST", lambda t: "/api/backups/restore", lambda t: {"name": t["backup"], "confirm": "replace"}),
        ], target

    def plant(self, label: str, method: str, path: str, body, fault: str, why: str) -> None:
        """Send one damaged body and hold the service to the four properties."""
        before = self.stored() if self.unchanged is None else self.unchanged
        sig = self._state_signature()
        raw = json.dumps(body).encode()
        try:
            status, payload, _ = self.call(method, path, raw=raw)
        except Exception as error:  # noqa: BLE001 - reported with the request that caused it
            raise AssertionError(f"{why}\n{method} {path} {raw[:400]!r}\nraised {type(error).__name__}: {error}") from error
        self.assertIn(status, (200, 201, 400, 404, 409, 413, 422), f"{why}: {payload}")
        if status >= 400:
            self.assertIsInstance(payload.get("error"), str, why)
            if self._state_signature() != sig:
                after = self.stored()
                self.assertEqual(after, before, f"{why}\na refusal ({status} {payload.get('error')}) changed stored state")
                self.unchanged = after
            else:
                self.unchanged = before
            self.coverage.hit(f"{label}:{fault}:refused")
            self.coverage.hit(f"refused:{payload['error']}")
            return
        try:
            self.assert_reads_work(why)
        except Exception as error:  # noqa: BLE001
            raise AssertionError(f"{why}\naccepted ({status}) {raw[:400]!r}\nthen: {type(error).__name__}: {error}") from error
        self.coverage.hit(f"{label}:{fault}:accepted")

    def aim(self, label: str, target_for) -> dict:
        """The item the next request names. A refusal changes nothing, so it serves until a request is accepted."""
        if self.target is None:
            if self.store._conn.execute("SELECT COUNT(*) FROM items").fetchone()[0] > 10:
                self.reset()
            target = target_for()
            if label == "restore":
                backups = self.store.list_backups()
                if not backups:
                    empty = {"format": "jones-planning-export", "version": 1, "items": [], "history": [],
                             "settings": {"default_tz": "America/New_York", "week_start": "sun", "stale_days": 21}}
                    status, payload, _ = self.call("POST", "/api/import",
                                                   {"mode": "replace", "confirm": "replace", "data": empty})
                    self.assertEqual(status, 200, payload)
                    backups = self.store.list_backups()
                target["backup"] = backups[0]["name"]
            self.target = target
        return self.target

    def exhaust(self, label: str, method: str, path_for, body_for, target_for) -> None:
        """The values that are hardest to carry at every position, and a hostile key in every object."""
        self.target = None
        shape = body_for(self.aim(label, target_for))
        for path in positions(shape):
            where = "/".join(map(str, path)) or "(body)"
            for value in UNSERVABLE:
                target = self.aim(label, target_for)
                self.attempt(self.plant, label, method, path_for(target), planted(body_for(target), path, value),
                             "unservable", f"{label}: {value!r} planted at {where}")
            if isinstance(at(shape, path), dict):
                for key in HOSTILE_KEYS:
                    target = self.aim(label, target_for)
                    self.attempt(self.plant, label, method, path_for(target), planted(body_for(target), (*path, key), 1),
                                 "hostile_key", f"{label}: key {key!r} added at {where}")

    def sample(self, rng: Rng, label: str, method: str, path_for, body_for, target_for, count: int) -> None:
        """By seed: any hostile value at any position, or any one key or entry removed."""
        self.target = None
        every = list(positions(body_for(self.aim(label, target_for))))
        for _ in range(count):
            target = self.aim(label, target_for)
            body, path = body_for(target), rng.pick(every)
            where = "/".join(map(str, path)) or "(body)"
            if not path or rng.chance(0.7):
                value = rng.pick(HOSTILE)
                damaged, fault, why = planted(body, path, value), "wrong_value", f"{label}: {value!r} planted at {where}"
            else:
                damaged, fault, why = body, "missing", f"{label}: {where} removed"
                parent = at(damaged, path[:-1])
                if isinstance(parent, dict):
                    del parent[path[-1]]
                else:
                    parent.pop(path[-1])
            self.attempt(self.plant, label, method, path_for(target), damaged, fault, why)

    def test_single_faults_in_every_write_body_are_refused_or_stored_valid(self):
        routes, target_for = self.bodies()
        for label, method, path_for, body_for in routes:
            self.exhaust(label, method, path_for, body_for, target_for)
        for seed in seeds_under_test()[:2]:
            rng = Rng(seed)
            for label, method, path_for, body_for in routes:
                self.sample(rng, label, method, path_for, body_for, target_for, count=30)
        self.assert_no_failures()
        required = [f"{label}:{fault}:refused" for label, *_ in routes for fault in ("unservable", "wrong_value")]
        required += [f"{label}:hostile_key:refused" for label in ("batch", "settings", "import", "replace", "preview",
                                                                    "replay", "create", "update")]
        required += ["create:wrong_value:accepted", "update:wrong_value:accepted", "import:wrong_value:accepted",
                     "replace:wrong_value:accepted", "import:missing:accepted", "refused:invalid", "refused:invalid_import",
                     "refused:not_found", "refused:revision_conflict", "refused:confirmation_required",
                     "refused:not_replayable", "refused:bad_json"]
        self.assertEqual(self.coverage.missing(required), [], json.dumps(self.coverage.counts, indent=1, sort_keys=True))

    def test_bodies_that_are_not_json_objects_are_refused_before_any_route(self):
        target = self.seed_item()
        routes = [("POST", "/api/items"), ("POST", "/api/items/batch"), ("PATCH", f"/api/items/{target['id']}"),
                  ("POST", f"/api/items/{target['id']}/move"), ("PUT", "/api/settings"), ("POST", "/api/import"),
                  ("POST", "/api/import/preview"), ("POST", "/api/requests/replay"), ("POST", "/api/backups/restore"),
                  ("POST", "/api/examples"), ("POST", "/api/nowhere")]
        bodies = [b"{", b"[]", b"[1]", b'"text"', b"7", b"null", b"true", b"{'fields': {}}", b"\xff\xfe{}", b"\xef\xbb\xbf{}",
                  b'{"fields": {"title": "x"}} trailing', b'{"a": 1}{"b": 2}', b"{" * 100_000, b"[" * 100_000,
                  b'{"fields": {"title": "\xed\xa0\x80"}}', b'{"n": 1' + b"0" * 5000 + b"}"[:0], b" ", b"\x00"]
        before = self.stored()
        for method, path in routes:
            for body in bodies:
                with self.subTest(route=f"{method} {path}", body=body[:24]):
                    status, payload, _ = self.call(method, path, raw=body)
                    self.assertEqual((status, payload["error"]), (400, "bad_json"), payload)
        self.assertEqual(self.stored(), before)

    # ------------------------------------------------------------ guard order

    @staticmethod
    def target_path(target: str) -> str | None:
        """The path of a request target (RFC 3986 appendix B); None when its authority is malformed."""
        found = re.fullmatch(r"(?:[A-Za-z][A-Za-z0-9+.-]*:)?(?://([^/?#]*))?([^?#]*)(?:\?[^#]*)?(?:#.*)?", target)
        if found is None or (found.group(1) is not None and ("[" in found.group(1)) != ("]" in found.group(1))):
            return None
        return found.group(2)

    def predicted_refusal(self, method: str, target: str, headers: dict, body: bytes):
        """The first guard a request trips, in the order README "Security" gives; None when it passes."""
        if headers.get("host", "").lower() not in (HOST, f"localhost:{PORT}", f"[::1]:{PORT}"):
            return 421, "bad_host"
        path = self.target_path(target)
        if path is None:
            return 400, "bad_request"
        if not path.startswith("/api/"):
            return 405, "method_not_allowed"
        if method not in ("POST", "PATCH", "PUT"):
            return 405, "method_not_allowed"
        if headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
            return 415, "unsupported_media_type"
        if headers.get("x-planning-request") != "1":
            return 403, "forbidden"
        if "origin" in headers:
            origin = re.fullmatch(r"(?i)https?://([^/?#]*)(?:[/?#].*)?", headers["origin"])
            if origin is None or origin.group(1).lower() != headers["host"].lower():
                return 403, "forbidden"
        if headers.get("sec-fetch-site") not in (None, "same-origin", "none"):
            return 403, "forbidden"
        limit = (REPLAY_MAX_BODY if path == "/api/requests/replay"
                 else MAX_IMPORT_BODY if path in ("/api/import", "/api/import/preview") else MAX_BODY)
        if len(body) > limit:
            return 413, "too_large"
        try:
            if not isinstance(json.loads(body.decode("utf-8")) if body else {}, dict):
                return 400, "bad_json"
        except ValueError:
            return 400, "bad_json"
        request_id = headers.get("x-request-id")
        if path == "/api/requests/replay" and request_id is not None:
            return 400, "bad_request_id"
        if request_id is not None and not re.fullmatch(r"[A-Za-z0-9-]{8,64}", request_id):
            return 400, "bad_request_id"  # an empty ID is malformed too: it must not pass as "no ID"
        return None

    def guarded(self, step: int, method: str, path: str, target: str, headers: dict, raw: bytes, success: int) -> None:
        """One request against the guard order: the predicted refusal, or the route's own answer."""
        why = f"step {step}: {method} {target} {headers} body {raw[:60]!r} ({len(raw)} bytes)"
        before = self.stored() if self.unchanged is None else self.unchanged
        sig = self._state_signature()
        expected = self.predicted_refusal(method, target, headers, raw)
        if expected is None and self.target_path(target) != path:
            expected = (404, "not_found")  # every guard passed, and then there is no such route
        elif expected is None and raw == b"" and success != 404:
            expected = EMPTY_BODY.get(path, (400, "invalid"))
        try:
            status, payload, _ = self.call(method, target, raw=raw, headers=headers)
        except Exception as error:  # noqa: BLE001 - reported with the request that caused it
            raise AssertionError(f"{why}\nraised {type(error).__name__}: {error}") from error
        if expected is None:
            self.assertEqual(status, success, f"{why}: {payload}")
            self.coverage.hit("passed" if status < 400 else "unknown_route")
        else:
            self.assertEqual((status, payload.get("error")), expected, why)
            self.coverage.hit(f"{expected[0]}:{expected[1]}")
        if status >= 400:
            if self._state_signature() != sig:
                after = self.stored()
                self.assertEqual(after, before, f"{why}\na refusal changed stored state")
                self.unchanged = after
            else:
                self.unchanged = before

    def test_guards_refuse_in_the_documented_order_and_never_apply(self):
        lookup = {"mode": "lookup", "request_id": "never-sent-0001", "method": "POST", "path": "/api/items",
                  "body_b64": base64.b64encode(b'{"fields":{"title":"x"}}').decode(), "sent_after_version": 0}
        routes = [("POST", "/api/items", {"fields": {"title": "Guarded"}}, 201),
                  ("PUT", "/api/settings", {"settings": {"stale_days": 30}}, 200),
                  ("POST", "/api/items/batch", {"items": [{"title": "B"}], "dry_run": True}, 200),
                  ("POST", "/api/import/preview", {"data": self.export_file()}, 200),
                  ("POST", "/api/requests/replay", lookup, 200),
                  ("POST", "/api/examples/remove", {}, 200),
                  ("POST", "/api/nowhere", {}, 404), ("PUT", "/api/items", {"fields": {"title": "x"}}, 404)]
        pools = {
            "host": (HOST,) * 8 + (f"LOCALHOST:{PORT}", f"[::1]:{PORT}", "evil.example", "127.0.0.1", f"127.0.0.1:{PORT + 1}",
                                   "", None, f"{HOST} ", f"{HOST}.evil.example"),
            "content-type": ("application/json",) * 6 + ("application/json; charset=utf-8", "Application/JSON",
                                                         " application/json ;x", "text/plain", "", None,
                                                         "application/x-www-form-urlencoded", "application/jsonx",
                                                         "application/json-patch+json", "multipart/form-data"),
            "x-planning-request": ("1",) * 8 + ("0", "true", "", " 1", "11", None),
            "origin": (None,) * 6 + (f"http://{HOST}", f"https://{HOST}", f"HTTP://{HOST}", f"http://{HOST}/path",
                                     "http://evil.example", f"http://127.0.0.1:{PORT + 1}", "null", "", HOST,
                                     f"ftp://{HOST}", f"http://user@{HOST}", "http://[", "http://[::1", "https://]",
                                     "//", "http://"),
            "sec-fetch-site": (None,) * 6 + ("same-origin", "none", "cross-site", "same-site", "", "SAME-ORIGIN"),
            "x-request-id": (None,) * 5 + ("VALID", "VALID", "", "short", "x" * 65, "has space 123", "under_score_1",
                                           "trailing-newline-1\n", "ünïcode-request-1"),
        }
        methods = ("ROUTE",) * 10 + ("DELETE", "OPTIONS", "TRACE", "", "post")
        targets = ("{path}",) * 10 + ("{path}?x=1", "{path}#frag", "http://" + HOST + "{path}", "https://other.example{path}",
                                      "//[", "http://[{path}", "http://[::1{path}", "http://a]{path}", "/elsewhere", "{path}/")
        rng = Rng(seeds_under_test()[0])
        for step in range(1200):
            method, path, body, success = rng.pick(routes)
            if rng.chance(0.75):  # mostly one deviation from a valid request, sometimes several
                keys = [rng.pick((*pools, "method", "target", "body"))]
            else:
                keys = rng.sample((*pools, "method", "target", "body"), rng.between(2, 4))
            headers = self.headers("POST")
            raw = json.dumps(body).encode()
            target = path
            for key in keys:
                if key == "method":
                    choice = rng.pick(methods)
                    method = method if choice == "ROUTE" else choice
                elif key == "target":
                    target = rng.pick(targets).replace("{path}", path)
                elif key == "body":
                    limit = (REPLAY_MAX_BODY if path == "/api/requests/replay"
                             else MAX_IMPORT_BODY if path in ("/api/import", "/api/import/preview") else MAX_BODY)
                    raw = rng.pick((raw, raw + b" " * (limit - len(raw)), raw + b" " * (limit + 1 - len(raw)),
                                    b"{not json", b"[]", b""))
                else:
                    value = rng.pick(pools[key])
                    value = self.request_id() if value == "VALID" else value
                    headers.pop(key, None)
                    if value is not None:
                        headers[key] = value
            self.attempt(self.guarded, step, method, path, target, headers, raw, success)
        self.assert_no_failures()
        self.assertEqual(self.coverage.missing((
            "passed", "unknown_route", "421:bad_host", "400:bad_request", "405:method_not_allowed",
            "415:unsupported_media_type", "403:forbidden", "413:too_large", "400:bad_json", "400:bad_request_id",
            "404:not_found", "400:invalid")), [], self.coverage.counts)

    # ----------------------------------------------------------------- limits

    def test_every_documented_limit_accepts_the_edge_and_refuses_one_past_it(self):
        def steps(count, text="s"):
            return [{"text": text} for _ in range(count)]

        def refs(count):
            return [{"label": f"r{i}"} for i in range(count)]

        def dates(count):
            return [{"kind": "target", "precision": "year", "value": "2027"} for _ in range(count)]

        def hq(**target):
            return [{"kind": "hq", "target": {**HQ_TARGET, **target}}]

        url = "https://example.com/" + "a" * 1980
        astral = "\U0001f600"
        cases = [  # (field the refusal names, fields at the limit, fields one past it)
            ("title", {"title": "t" * 200}, {"title": "t" * 201}),
            ("title", {"title": astral * 200}, {"title": astral * 201}),
            ("area", {"area": "a" * 40}, {"area": "a" * 41}),
            ("notes", {"notes": "n" * 20_000}, {"notes": "n" * 20_001}),
            ("next_steps", {"next_steps": steps(100)}, {"next_steps": steps(101)}),
            ("next_steps", {"next_steps": steps(1, "s" * 300)}, {"next_steps": steps(1, "s" * 301)}),
            ("next_steps", {"next_steps": [{"id": "i" * 40, "text": "s"}]}, {"next_steps": [{"id": "i" * 41, "text": "s"}]}),
            ("next_steps", {"next_steps": [{"id": "i" * 6, "text": "s"}]}, {"next_steps": [{"id": "i" * 5, "text": "s"}]}),
            ("references", {"references": refs(30)}, {"references": refs(31)}),
            ("references", {"references": [{"label": "l" * 200}]}, {"references": [{"label": "l" * 201}]}),
            ("references", {"references": [{"url": url}]}, {"references": [{"url": url + "a"}]}),
            ("references", {"references": hq(projectId="p" * 160)}, {"references": hq(projectId="p" * 161)}),
            ("references", {"references": hq(entityId=astral * 80)}, {"references": hq(entityId=astral * 80 + "x")}),
            ("references", {"references": hq(title="t" * 200)}, {"references": hq(title="t" * 201)}),
            ("references", {"references": hq(sourceRevision="r" * 300)}, {"references": hq(sourceRevision="r" * 301)}),
            ("references", {"references": hq(returnDestination={"domain": "work", "destination": "/" + "d" * 511})},
             {"references": hq(returnDestination={"domain": "work", "destination": "/" + "d" * 512})}),
            ("dates", {"dates": dates(20)}, {"dates": dates(21)}),
            ("dates.note", {"dates": [{**dates(1)[0], "note": "n" * 120}]}, {"dates": [{**dates(1)[0], "note": "n" * 121}]}),
            ("dates.value", {"dates": [{**dates(1)[0], "value": "1900"}]}, {"dates": [{**dates(1)[0], "value": "1899"}]}),
            ("dates.value", {"dates": [{**dates(1)[0], "value": "2200"}]}, {"dates": [{**dates(1)[0], "value": "2201"}]}),
            ("dates.value", {"dates": [{"kind": "event", "precision": "week", "value": "2026-W53"}]},
             {"dates": [{"kind": "event", "precision": "week", "value": "2027-W53"}]}),
            ("dates.value", {"dates": [{"kind": "event", "precision": "day", "value": "2028-02-29"}]},
             {"dates": [{"kind": "event", "precision": "day", "value": "2027-02-29"}]}),
            ("dates.end_time", {"dates": [{"kind": "event", "precision": "day", "value": "2027-05-05", "time": "09:00",
                                           "end_time": "09:01", "tz": "UTC"}]},
             {"dates": [{"kind": "event", "precision": "day", "value": "2027-05-05", "time": "09:00",
                         "end_time": "09:00", "tz": "UTC"}]}),
        ]
        for index, (field, edge, past) in enumerate(cases):
            with self.subTest(case=index, field=field):
                status, payload, _ = self.call("POST", "/api/items", {"fields": {"title": "Edge", **edge}})
                self.assertEqual(status, 201, payload)
                self.assertEqual(item_problems(payload["item"]), [])
                item = payload["item"]
                # The stored form is a fixed point: sending it back changes nothing.
                echo = {key: item[key] for key in ("title", "area", "notes", "next_steps", "references", "dates")}
                status, again, _ = self.call("PATCH", f"/api/items/{item['id']}", {"revision": 1, "patch": echo})
                self.assertEqual((status, again.get("changed")), (200, []), again)
                before = self.stored()
                status, payload, _ = self.call("POST", "/api/items", {"fields": {"title": "Past", **past}})
                self.assertEqual((status, payload["error"]), (400, "invalid"), payload)
                self.assertIn(field, [e["field"] for e in payload["errors"]])
                # The same refusal as a patch, inside a batch and inside an import file.
                status, payload, _ = self.call("PATCH", f"/api/items/{item['id']}", {"revision": 1, "patch": past})
                self.assertEqual((status, payload["error"]), (400, "invalid"), payload)
                status, payload, _ = self.call("POST", "/api/items/batch", {"items": [{"title": "ok"}, {"title": "P", **past}]})
                self.assertEqual((status, payload["error"]), (400, "invalid"), payload)
                self.assertIn(f"items[1].{field}", [e["field"] for e in payload["errors"]])
                file = self.export_file(1)
                file["items"][0].update(past)
                status, payload, _ = self.call("POST", "/api/import", {"mode": "merge", "data": file})
                self.assertEqual((status, payload["error"]), (422, "invalid_import"), payload)
                self.assertEqual(self.stored(), before)
                self.reset()
        self.assert_reads_work("after the limit cases")

    def test_counted_limits_for_batches_imports_settings_revisions_and_request_ids(self):
        fifty = [{"title": f"T{i}"} for i in range(50)]
        status, payload, _ = self.call("POST", "/api/items/batch", {"items": fifty})
        self.assertEqual((status, len(payload["items"])), (201, 50))
        self.assertEqual([i["title"] for i in payload["items"]], [f"T{i}" for i in range(50)])
        board = [i["title"] for i in self.call("GET", "/api/state")[1]["items"]]
        self.assertEqual(board, [f"T{i}" for i in range(50)], "a batch keeps input order at the top of its column")
        before = self.stored()
        for count in (0, 51):
            status, payload, _ = self.call("POST", "/api/items/batch", {"items": fifty[:1] * count})
            self.assertEqual((status, payload["error"]), (400, "invalid"))
        for days, accepted in ((1, True), (365, True), (0, False), (366, False), (-1, False), (1.0, False), ("7", False)):
            status, payload, _ = self.call("PUT", "/api/settings", {"settings": {"stale_days": days}})
            self.assertEqual(status, 200 if accepted else 400, payload)
        for zone, accepted in (("UTC", True), ("America/Indiana/Indianapolis", True), ("Nowhere/City", False),
                               ("U" * 65, False), ("", False), (None, False), ("../UTC", False), (7, False)):
            status, payload, _ = self.call("PUT", "/api/settings", {"settings": {"default_tz": zone}})
            self.assertEqual(status, 200 if accepted else 400, f"{zone!r}: {payload}")
        item = self.seed_item()
        for revision in (0, -1, 2, 2 ** 63, 10 ** 400):
            status, payload, _ = self.call("POST", f"/api/items/{item['id']}/reviewed", {"revision": revision})
            self.assertEqual((status, payload["error"]), (409, "revision_conflict"), revision)
            self.assertEqual(payload["current"]["revision"], 1)
        for revision in (None, "1", 1.0, True, [1], {"n": 1}):
            status, payload, _ = self.call("POST", f"/api/items/{item['id']}/reviewed", {"revision": revision})
            self.assertEqual((status, payload["error"]), (400, "invalid"), revision)
        for request_id, accepted in (("a" * 8, True), ("a" * 64, True), ("A-b-0-9-", True), ("a" * 7, False),
                                     ("a" * 65, False), ("a_b_c_d_e", False), ("abcdefgh\n", False), ("abcdefg ", False)):
            status, payload, _ = self.call("PUT", "/api/settings", {"settings": {"week_start": "mon"}},
                                           headers=self.headers("PUT", **{"x-request-id": request_id}))
            self.assertEqual(status, 200 if accepted else 400, f"{request_id!r}: {payload}")
            if not accepted:
                self.assertEqual(payload["error"], "bad_request_id")
        self.assertEqual(self.call("GET", f"/api/items/{item['id']}")[1]["item"]["revision"], 1)
        self.assertNotEqual(self.stored(), before)  # the accepted settings and item above, nothing else
        # An import file holds at most MAX_IMPORT_ITEMS items: the edge is read, one more is refused whole.
        stamp = "2026-01-01T00:00:00Z"
        entries = [{"id": f"limit-{i:06d}", "revision": 1, "position": i, "title": "T", "created_at": stamp,
                    "updated_at": stamp} for i in range(MAX_IMPORT_ITEMS + 1)]
        held = self.stored()
        for count, path, extra in ((MAX_IMPORT_ITEMS, "/api/import/preview", {}),
                                   (MAX_IMPORT_ITEMS + 1, "/api/import/preview", {}),
                                   (MAX_IMPORT_ITEMS + 1, "/api/import", {"mode": "merge"}),
                                   (MAX_IMPORT_ITEMS + 1, "/api/import", {"mode": "replace", "confirm": "replace"})):
            file = {"format": "jones-planning-export", "version": 1, "items": entries[:count]}
            status, payload, _ = self.call("POST", path, {"data": file, **extra})
            if count == MAX_IMPORT_ITEMS:
                self.assertEqual((status, payload.get("incoming"), payload.get("new_ids")), (200, count, count), payload)
            else:
                self.assertEqual((status, payload.get("error"), payload.get("message")),
                                 (422, "invalid_import", f"Imports are limited to {MAX_IMPORT_ITEMS} items."))
        self.assertEqual(self.stored(), held, "a previewed or refused import changed what is stored")
        self.assert_reads_work("after the counted limits")

    def test_body_size_limits_hold_at_the_edge_for_every_route_class(self):
        item = self.seed_item()
        file = self.export_file(1)
        inner = base64.b64encode(b'{"fields":{"title":"x"}}').decode()
        lookup = {"mode": "lookup", "request_id": "never-sent-0002", "method": "POST", "path": "/api/items",
                  "body_b64": inner, "sent_after_version": 0}
        routes = [("POST", "/api/items", {"fields": {"title": "Sized"}}, MAX_BODY, 201),
                  ("PATCH", f"/api/items/{item['id']}", {"revision": 1, "patch": {"notes": "sized"}}, MAX_BODY, 200),
                  ("PUT", "/api/settings", {"settings": {"stale_days": 9}}, MAX_BODY, 200),
                  ("POST", "/api/items/batch", {"items": [{"title": "S"}], "dry_run": True}, MAX_BODY, 200),
                  ("POST", "/api/backups/restore", {"name": "backup-20200101T000000Z.json", "confirm": "replace"}, MAX_BODY, 404),
                  ("POST", "/api/requests/replay", lookup, REPLAY_MAX_BODY, 200),
                  ("POST", "/api/import/preview", {"data": file}, MAX_IMPORT_BODY, 200),
                  ("POST", "/api/import", {"mode": "merge", "data": file}, MAX_IMPORT_BODY, 200)]
        for method, path, body, limit, success in routes:
            raw = json.dumps(body).encode()
            with self.subTest(route=f"{method} {path}"):
                before = self.stored()
                over = raw + b" " * (limit + 1 - len(raw))
                status, payload, _ = self.call(method, path, raw=over)
                self.assertEqual((status, payload["error"]), (413, "too_large"))
                status_line, headers, answer = self.wire(method, path, over)[0]
                self.assertEqual((status_line, json.loads(answer)["error"]), (413, "too_large"))
                self.assertEqual(headers.get("connection"), "close", "an oversized body is not read; the connection closes")
                self.assertEqual(self.stored(), before)
                status, payload, _ = self.call(method, path, raw=raw + b" " * (limit - len(raw)))
                self.assertEqual(status, success, payload)
        # A replayed request may not smuggle an original body larger than the ordinary limit.
        big = base64.b64encode(json.dumps({"fields": {"title": "x", "notes": ""}}).encode() + b" " * MAX_BODY).decode()
        status, payload, _ = self.call("POST", "/api/requests/replay", {**lookup, "body_b64": big})
        self.assertEqual((status, payload["error"]), (413, "too_large"))

    # ---------------------------------------------------------------- framing

    def wire(self, method: str, target: str, body: bytes = b"", raw: bytes | None = None) -> list:
        """Send bytes to the real request handler. Returns [(status, headers, body)] for each answer."""
        if raw is None:
            raw = (f"{method} {target} HTTP/1.1\r\nHost: {HOST}\r\nContent-Type: application/json\r\n"
                   f"X-Planning-Request: 1\r\nContent-Length: {len(body)}\r\nConnection: close\r\n\r\n").encode("latin-1") + body
        return answers(exchange(self.handler, raw, PORT), head=raw.startswith(b"HEAD "))

    def test_malformed_framing_is_answered_as_json_and_never_applied(self):
        body = json.dumps({"fields": {"title": "Framed"}}).encode()
        n = len(body)
        base = "Content-Type: application/json\r\nX-Planning-Request: 1\r\n"
        # Request lines, Host headers, Content-Length forms and extra headers; the first group of each is well formed.
        # (RFC 9112 section 3 lets a server split the request line on any whitespace, which http.server does.)
        good_lines = ("POST /api/items HTTP/1.1", "POST /api/items HTTP/1.0", f"POST http://{HOST}/api/items HTTP/1.1",
                      "POST /api/items?x=%zz HTTP/1.1", "POST  /api/items HTTP/1.1", "POST /api/items\tHTTP/1.1")
        bad_lines = ("POST /api/items", "POST /api/items HTTP/2.0", "POST /api/items HTTP/1.1 extra",
                     "post /api/items HTTP/1.1", "BREW /api/items HTTP/1.1", "POST http://[/api/items HTTP/1.1",
                     "POST http://[::1/api/items HTTP/1.1", "POST //[ HTTP/1.1", "POST * HTTP/1.1",
                     "POST /api/" + "p" * 70_000 + " HTTP/1.1", "DELETE /api/items HTTP/1.1",
                     "GET /api/state HTTP/1.1", "GET http://[/api/state HTTP/1.1", "GET http://a]b/ HTTP/1.1",
                     "HEAD http://[::1/api/state HTTP/1.1", "OPTIONS * HTTP/1.1", "\x00\x01\x02")
        good_hosts = (f"Host: {HOST}\r\n", f"host: LOCALHOST:{PORT}\r\n", f"Host: [::1]:{PORT}\r\n")
        bad_hosts = ("", "Host: evil.example\r\n", f"Host: {HOST}.evil.example\r\n", "Host: \r\n", f"Host: 127.0.0.1:{PORT + 1}\r\n",
                     f"Host: {HOST}\r\nHost: {HOST}\r\n", f"Host: {HOST}\r\nHost: evil.example\r\n")
        good_lengths = (f"Content-Length: {n}\r\n", f"Content-Length:\t{n} \r\n")
        bad_lengths = ("", f"Content-Length: {n + 5}\r\n", f"Content-Length: {n - 5}\r\n", "Content-Length: -1\r\n",
                       "Content-Length: +5\r\n", "Content-Length: 0x10\r\n", "Content-Length: \r\n",
                       f"Content-Length: {n}\r\nContent-Length: {n}\r\n", f"Content-Length: {n}, {n}\r\n",
                       "Content-Length: 99999999999999999\r\n", f"Content-Length: {n}\r\nTransfer-Encoding: chunked\r\n",
                       "Transfer-Encoding: chunked\r\n", f"Content-Length: {n}.0\r\n", "Content-Length: \xb2\r\n",
                       f"Content-Length: {MAX_BODY + 1}\r\n")
        good_extras = ("", "Expect: 100-continue\r\n", "X-Request-Id: framed-{step:04d}\r\n", "Sec-Fetch-Site: same-origin\r\n")
        bad_extras = ("Origin: http://[\r\n", "Origin: null\r\n", "Origin: http://evil.example\r\n", "X-Request-Id: \r\n",
                      "Sec-Fetch-Site: cross-site\r\n", "X-Filler: " + "f" * 70_000 + "\r\n",
                      "".join(f"X-H{i}: v\r\n" for i in range(120)))
        # Accepted or refused by the header parser's own rules; either way the request is answered.
        odd_extras = ("Broken header line\r\n", ": empty-name\r\n", "X-Obs: a\r\n folded\r\n")
        applied = []

        def framed(step: int, line: str, host: str, length: str, extra: str) -> None:
            # A request ID is new at every step: a repeated one would be answered from memory, not applied.
            raw = f"{line}\r\n{host}{base}{length}{extra.replace('{step:04d}', f'{step:04d}')}\r\n".encode("latin-1") + body
            why = f"step {step}: {raw[:300]!r}"
            version = self.store.version()
            before = self.stored() if self.unchanged is None else self.unchanged
            sig = self._state_signature()
            try:
                found = self.wire("", "", raw=raw)
            except Exception as error:  # noqa: BLE001 - reported with the request that caused it
                raise AssertionError(f"{why}\nthe handler raised {type(error).__name__}: {error}") from error
            self.assertTrue(found, f"{why}\nthe handler closed the connection without answering")
            for status, headers, payload in found:
                if headers is None:  # HTTP/0.9: the request line was refused before any version was read
                    self.assertIsInstance(strict_json(payload).get("error"), str, why)
                    self.coverage.hit("bare")
                    continue
                # 501 is the documented answer to an unimplemented method; 505 is stdlib's answer to HTTP/2.0 on Python >=3.13.15.
                self.assertTrue(status < 500 or status == 501 or (status == 505 and "HTTP/2.0" in line),
                                f"{why}: answered {status} {payload[:200]!r}")
                for key, value in SECURITY_HEADERS.items():
                    self.assertEqual(headers.get(key.lower()), value, f"{why}: security header {key}")
                if status >= 400:
                    self.assertTrue(headers["content-type"].startswith("application/json"), why)
                    if payload:  # a HEAD answer has no body
                        self.assertIsInstance(strict_json(payload).get("error"), str, why)
                self.coverage.hit(str(status))
            well_formed = line in good_lines and host in good_hosts and length in good_lengths
            grew = self.store.version() - version
            self.unchanged = None if grew else self.unchanged
            if well_formed and extra in good_extras:
                self.assertEqual((found[0][0], grew), (201, 1), f"{why}\na well-formed request was not applied")
                applied.append(step)
            elif grew:
                # The header parser may tolerate an odd extra line; nothing else may be applied.
                self.assertTrue(well_formed and extra in odd_extras and (found[0][0], grew) == (201, 1),
                                f"{why}\na malformed request was applied")
            else:
                if self._state_signature() != sig:
                    after = self.stored()
                    self.assertEqual(after, before, f"{why}\nstate changed without an acknowledged write")
                    self.unchanged = after
                else:
                    self.unchanged = before
                if line.startswith("POST"):
                    self.assertNotEqual(found[0][0] // 100, 2, f"{why}\na write was acknowledged but not applied")

        rng = Rng(seeds_under_test()[0])
        pools = {"line": good_lines + bad_lines, "host": good_hosts + bad_hosts, "length": good_lengths + bad_lengths,
                 "extra": good_extras + bad_extras + odd_extras}
        for step in range(700):
            # Mostly one malformed part in an otherwise well-formed request, sometimes several.
            parts = {"line": rng.pick(good_lines), "host": rng.pick(good_hosts), "length": rng.pick(good_lengths),
                     "extra": rng.pick(good_extras)}
            for part in ((rng.pick(tuple(pools)),) if rng.chance(0.7) else tuple(pools)):
                parts[part] = rng.pick(pools[part])
            self.attempt(framed, step, parts["line"], parts["host"], parts["length"], parts["extra"])
        self.assert_no_failures()
        self.assertGreater(len(applied), 20)
        self.assertEqual(self.coverage.missing(("201", "400", "403", "405", "411", "413", "421", "431", "501", "200", "bare")), [],
                         self.coverage.counts)
