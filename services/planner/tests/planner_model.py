"""Reference model of the Planner HTTP contract for the stateful property suite.

The model restates the documented behaviour (README "API", the store
docstring) without importing ``planning``: field defaults, optimistic
revisions, board order, request-id replay with bounded retention, imports,
backups and history. A test sends one request, asks the model what the
service must answer, then compares the whole stored state with the model.

Only values the service is free to choose are learned from its answers: new
item ids, ids generated for steps, references and dates that were sent
without one, example-item content and backup file names. Everything else,
including every timestamp (the suite pins the store clock to one instant per
request), is predicted.
"""

from __future__ import annotations

import base64
import copy
import hashlib
import json
import re

STATUSES = ("inbox", "considering", "next", "active", "on_hold", "done", "dropped")
KINDS = ("project", "idea", "goal", "chore")
MOTIVATIONS = ("need", "want", "exploring")
HORIZONS = ("now", "soon", "later", "someday")
PRIORITIES = ("high", "normal", "low")
REFERENCE_KINDS = ("url", "doc", "repo", "pr", "project", "workstream", "other")
DATE_KINDS = ("target", "deadline", "start", "event")
FIELD_ORDER = ("title", "kind", "status", "motivation", "horizon", "priority", "area",
               "notes", "next_steps", "references", "dates")
LOGGED_CHANGES = ("title", "kind", "status", "motivation", "horizon", "priority", "area")
LIST_FIELDS = ("next_steps", "references", "dates")
DEFAULT_SETTINGS = {"default_tz": "America/New_York", "week_start": "sun", "stale_days": 21}
HISTORY_ACTIONS = ("created", "updated", "moved", "reordered", "archived", "restored", "reviewed", "imported")
FEATURES = ["items.batch_create", "requests.replay", "hq-references-v1"]
EXPORT_FORMAT = "jones-planning-export"
POSITION_STEP = 1024
DERIVED = ("instant", "end_instant", "tz_abbr")
ITEM_ID_RE = re.compile(r"[A-Za-z0-9_-]{6,40}")
NEW_ID_RE = re.compile(r"[0-9a-f]{16}")
BACKUP_RE = re.compile(r"backup-\d{8}T\d{6}Z(?:-\d{1,3})?\.json")
REQUEST_ID_RE = re.compile(r"[A-Za-z0-9-]{8,64}")

# Wall times far from any clock change, with the instants they must derive.
TIMED = (
    {"value": "2027-01-15", "time": "09:30", "end_time": "10:45", "tz": "America/New_York",
     "instant": "2027-01-15T14:30:00Z", "end_instant": "2027-01-15T15:45:00Z", "tz_abbr": "EST"},
    {"value": "2027-07-15", "time": "09:30", "end_time": None, "tz": "America/New_York",
     "instant": "2027-07-15T13:30:00Z", "tz_abbr": "EDT"},
    {"value": "2027-03-01", "time": "08:00", "end_time": "23:59", "tz": "Asia/Tokyo",
     "instant": "2027-02-28T23:00:00Z", "end_instant": "2027-03-01T14:59:00Z", "tz_abbr": "JST"},
    {"value": "2028-02-29", "time": "00:00", "end_time": None, "tz": "UTC",
     "instant": "2028-02-29T00:00:00Z", "tz_abbr": "UTC"},
    {"value": "2027-06-30", "time": "23:15", "end_time": None, "tz": "Europe/London",
     "instant": "2027-06-30T22:15:00Z", "tz_abbr": "BST"},
)
UNTIMED = (("day", "2027-02-28"), ("day", "2028-02-29"), ("week", "2026-W53"), ("week", "2027-W01"),
           ("month", "2027-12"), ("quarter", "2027-Q4"), ("year", "1900"), ("year", "2200"))
HQ_TARGETS = (
    {"version": 1, "domain": "work", "projectId": "p1", "kind": "task", "entityId": "e1",
     "title": "Ship the board", "returnDestination": {"domain": "work", "destination": "/tasks/e1"}},
    {"version": 1, "domain": "design", "projectId": "studio", "kind": "frame", "entityId": "f-2",
     "title": "Frame 2", "returnDestination": {"domain": "design", "destination": "frames/f-2?tab=notes"},
     "sourceRevision": "rev-9"},
    {"version": 1, "domain": "wiki", "projectId": "handbook", "kind": "page", "entityId": "Home Page",
     "title": "Home — café", "returnDestination": {"domain": "wiki", "destination": "/pages/home"},
     "workspaceId": "ws-1"},
)
URLS = ("https://example.com/a?b=1#c", "http://127.0.0.1:8080/x", "https://[::1]/", "https://sub.example.org")
WORDS = ("Plan", "garden", "Renew", "passport", "Café", "résumé", "日本語",
         "\U0001f680", "launch", "budget", "Q3", "review", "naïve", "idea")
AREAS = ("Home", "Deep Work", "Santé", "R&D")
ZONES = ("UTC", "Europe/Paris", "America/New_York", "Asia/Kolkata")

# One fault per body: the field the refusal must name. Valid as a create overlay and as a patch.
INVALID_FIELDS = (
    ({"title": ""}, "title"), ({"title": "x" * 201}, "title"), ({"title": 7}, "title"),
    ({"title": "bad\u0001"}, "title"), ({"title": "lone\ud800"}, "title"),
    ({"kind": "bogus"}, "kind"), ({"status": "archived"}, "status"), ({"motivation": "must"}, "motivation"),
    ({"horizon": 1}, "horizon"), ({"priority": "urgent"}, "priority"), ({"area": "a" * 41}, "area"),
    ({"notes": ["x"]}, "notes"), ({"notes": "n" * 20001}, "notes"),
    ({"next_steps": [{"text": ""}]}, "next_steps"), ({"next_steps": "x"}, "next_steps"),
    ({"next_steps": [{"text": "a", "id": "dup-id-1"}, {"text": "b", "id": "dup-id-1"}]}, "next_steps"),
    ({"references": [{"kind": "url", "url": "ftp://example.com/"}]}, "references"),
    ({"references": [{}]}, "references"),
    ({"references": [{"kind": "hq", "target": {"version": 2}}]}, "references"),
    ({"dates": [{"kind": "target", "precision": "day", "value": "2027-02-30"}]}, "dates.value"),
    ({"dates": [{"kind": "event", "precision": "day", "value": "2027-03-14", "time": "02:30",
                 "tz": "America/New_York"}]}, "dates.time"),
    ({"dates": [{"kind": "event", "precision": "week", "value": "2027-W10", "time": "09:00",
                 "tz": "UTC"}]}, "dates.time"),
    ({"dates": [{"kind": "due", "precision": "day", "value": "2027-01-01"}]}, "dates.kind"),
    ({"dates": [{"kind": "event", "precision": "day", "value": "2027-01-01", "time": "09:00"}]}, "dates.tz"),
    ({"owner": "me"}, "body"),
)
INVALID_SETTINGS = ({}, {"stale_days": 0}, {"stale_days": 366}, {"stale_days": "21"}, {"stale_days": True},
                    {"stale_days": 21.0}, {"week_start": "tue"}, {"default_tz": "Mars/Olympus"},
                    {"default_tz": ""}, {"theme": "dark"}, {"stale_days": 30, "week_start": "tue"})


def fingerprint(method: str, path: str, body: bytes) -> str:
    return hashlib.sha256(f"{method} {path}\n".encode() + body).hexdigest()


def stored(item: dict) -> dict:
    """An item as it is exported: dates without the read-only derived fields. Shares the item's values."""
    return {**item, "dates": [{k: v for k, v in entry.items() if k not in DERIVED} for entry in item["dates"]]}


class Request:
    """One mutation: its exact bytes plus what the generator knows it means."""

    def __init__(self, kind: str, method: str, path: str, body, **meta):
        self.kind = kind
        self.method = method
        self.path = path
        self.payload = body
        self.body = json.dumps(body).encode()
        self.fingerprint = fingerprint(method, path, self.body)
        self.meta = meta

    def __repr__(self) -> str:
        text = self.body.decode()
        return f"{self.kind} {self.method} {self.path} {text if len(text) <= 300 else text[:300] + '...'}"


class Refusal(Exception):
    def __init__(self, status: int, code: str, **details):
        super().__init__(code)
        self.status = status
        self.code = code
        self.details = details


class Expected:
    """The answer the service owes, and how the model changes once it gives it."""

    def __init__(self, status: int, *, code: str | None = None, details: dict | None = None,
                 settle=None, replayed: bool = False, label: str = ""):
        self.status = status
        self.code = code
        self.details = details or {}
        self.settle = settle or (lambda payload, observe: None)
        self.replayed = replayed
        self.label = label


class Model:
    def __init__(self, check, *, max_requests: int, max_history: int):
        self.t = check  # a unittest.TestCase, for readable diffs
        self.max_requests = max_requests
        self.max_history = max_history
        self.items: dict[str, dict] = {}
        self.version = 0
        self.settings = dict(DEFAULT_SETTINGS)
        self.requests: list[dict] = []
        self.floor = 0
        self.history: list[dict] = []
        self.backups: dict[str, dict] = {}
        self.learned_instants: dict[tuple, dict] = {}
        self.met: dict[str, int] = {}  # item id -> the order the model first met it
        self.outcome = ""  # what the last settled write did, for the coverage tally

    # ------------------------------------------------------------- rendering

    def view_dates(self, dates: list) -> list:
        """Dates as the service reads them back: timed entries carry their derived instants."""
        out = []
        for entry in dates:
            entry = dict(entry)
            if entry.get("time") and "instant" not in entry:
                key = tuple(entry[k] for k in ("value", "time", "end_time", "tz"))
                derived = _table_derived(entry) or self.learned_instants.get(key)
                self.t.assertIsNotNone(derived, f"no derived instants are known for {entry!r}")
                entry.update(derived)
            out.append(entry)
        return out

    def view(self, item: dict) -> dict:
        out = copy.deepcopy(item)
        out["dates"] = self.view_dates(out["dates"])
        return out

    def ordered(self) -> list[dict]:
        return sorted(self.items.values(), key=lambda i: (i["position"], i["created_at"], i["id"]))

    def stable(self) -> list[dict]:
        """Items in the order the model first met them. Generators choose from this list: board
        order breaks ties by item id, which the service picks at random, and a seed must not depend on it."""
        return sorted(self.items.values(), key=lambda i: self.met[i["id"]])

    def _keep(self, item: dict) -> None:
        self.met.setdefault(item["id"], len(self.met))
        self.items[item["id"]] = item

    def column(self, status: str, exclude: str | None = None) -> list[str]:
        return [i["id"] for i in self.ordered() if i["status"] == status and i["id"] != exclude]

    def edge(self, status: str, *, top: bool) -> int:
        positions = [i["position"] for i in self.items.values() if i["status"] == status]
        if not positions:
            return POSITION_STEP
        return min(positions) - POSITION_STEP if top else max(positions) + POSITION_STEP

    def export_document(self, at: str) -> dict:
        """The export the service must produce now. A view of the model: compare it, do not keep it."""
        return {"format": EXPORT_FORMAT, "version": 1, "exported_at": at, "state_version": self.version,
                "settings": self.settings, "items": [stored(i) for i in self.ordered()], "history": self.history}

    def kept_export(self, at: str) -> dict:
        """An export to keep (a backup, an import file): detached from later changes to the model."""
        return resolve_notes(self.export_document(at))

    def canonical(self) -> dict:
        """Everything the store persists, in one comparable document (a view, like export_document)."""
        return {"version": self.version, "floor": self.floor, "settings": self.settings,
                "items": [stored(i) for i in self.ordered()], "history": self.history,
                "requests": [[r["id"], r["fingerprint"], r["status"], r["payload"]] for r in self.requests]}

    # ------------------------------------------------------------ bookkeeping

    def recorded(self, rid: str | None) -> dict | None:
        return next((r for r in self.requests if r["id"] == rid), None) if rid else None

    def _record(self, rid: str, print_: str, status: int, payload: dict) -> None:
        self.requests.append({"id": rid, "fingerprint": print_, "status": status, "payload": copy.deepcopy(payload)})
        overflow = len(self.requests) - self.max_requests
        if overflow > 0:
            evicted, self.requests = self.requests[:overflow], self.requests[overflow:]
            self.floor = max([self.floor, *(r["payload"]["state_version"] for r in evicted)])

    def _log(self, item_id: str, at: str, action: str, detail: dict) -> None:
        self.history.append({"item_id": item_id, "at": at, "action": action, "detail": detail})
        self._trim(item_id)

    def _trim(self, item_id: str) -> None:
        mine = [h for h in self.history if h["item_id"] == item_id]
        if len(mine) > self.max_history:
            dropped = {id(h) for h in mine[:-self.max_history]}
            self.history = [h for h in self.history if id(h) not in dropped]

    def _guard(self, item_id: str, revision) -> dict:
        if type(revision) is not int:
            raise Refusal(400, "invalid")
        item = self.items.get(item_id)
        if item is None:
            raise Refusal(404, "not_found")
        if item["revision"] != revision:
            raise Refusal(409, "revision_conflict", current=copy.deepcopy(item))
        return item

    def _learn_entries(self, values: dict, observed: dict) -> dict:
        """Fill the ids the service generated for entries that were sent without one."""
        out = copy.deepcopy(values)
        for field in LIST_FIELDS:
            if field not in out:
                continue
            seen = [e.get("id") for e in observed.get(field, [])]
            self.t.assertEqual(len(seen), len(out[field]), f"{field} length")
            for entry, new_id in zip(out[field], seen):
                if entry["id"] is None:
                    self.t.assertRegex(new_id or "", r"\A[0-9a-f]{16}\Z", f"generated {field} id")
                    entry["id"] = new_id
            ids = [e["id"] for e in out[field]]
            self.t.assertEqual(len(set(ids)), len(ids), f"{field} ids are unique")
        return out

    def _insert(self, values: dict, observed: dict, at: str) -> dict:
        new_id = observed.get("id")
        self.t.assertRegex(new_id or "", r"\A[0-9a-f]{16}\Z", "generated item id")
        self.t.assertNotIn(new_id, self.items, "a new item must get a fresh id")
        item = {"id": new_id, "revision": 1, **self._learn_entries(values, observed),
                "position": self.edge(values["status"], top=True), "is_example": False,
                "created_at": at, "updated_at": at, "archived_at": None, "reviewed_at": None}
        self._keep(item)
        self._log(new_id, at, "created", {"fields": [], "changes": {"status": [None, values["status"]]}})
        return item

    # ---------------------------------------------------------------- answers

    def expect(self, req: Request, rid: str | None, at: str) -> Expected:
        self.outcome = ""
        try:
            return getattr(self, f"_{req.kind}")(req, rid, at)
        except Refusal as refusal:
            return Expected(refusal.status, code=refusal.code, details=refusal.details)

    def _mutation(self, req: Request, rid: str | None, status: int, plan) -> Expected:
        """``plan()`` checks the stored state (raising Refusal) and returns ``apply(payload, observe)``."""
        known = self.recorded(rid)
        if known is not None:
            if known["fingerprint"] != req.fingerprint:
                raise Refusal(422, "request_id_reused")
            payload = copy.deepcopy(known["payload"])
            return Expected(known["status"], replayed=True, label="replayed",
                            settle=lambda got, observe: self.t.assertEqual(got, payload, "replayed response"))
        apply = plan()

        def settle(payload, observe):
            apply(payload, observe)
            self.version += 1
            self.t.assertEqual(payload.get("state_version"), self.version, "state_version in the response")
            if rid:
                self._record(rid, req.fingerprint, status, payload)

        return Expected(status, settle=settle, label="applied")

    def _create(self, req, rid, at):
        if req.meta.get("invalid"):
            raise Refusal(400, "invalid", field=req.meta["invalid"])

        def plan():
            def apply(payload, observe):
                item = self._insert(req.meta["values"], payload.get("item", {}), at)
                self.t.assertEqual({k: v for k, v in payload.items() if k != "state_version"}, {"item": item})
            return apply

        return self._mutation(req, rid, 201, plan)

    def _batch(self, req, rid, at):
        if req.meta.get("invalid"):
            raise Refusal(400, "invalid", field=req.meta["invalid"])
        values = req.meta["values"]
        if req.payload.get("dry_run"):
            want = {"valid": True, "count": len(values), "dry_run": True, "state_version": self.version}
            return Expected(200, label="dry_run", settle=lambda got, observe: self.t.assertEqual(got, want))

        def plan():
            def apply(payload, observe):
                observed = payload.get("items", [])
                self.t.assertEqual(len(observed), len(values), "one created item per batch entry")
                # The service inserts from the end so each status keeps input order at its top.
                made = [self._insert(v, o, at) for v, o in reversed(list(zip(values, observed)))]
                self.t.assertEqual(observed, list(reversed(made)))
                self.t.assertEqual(set(payload), {"items", "state_version"})
            return apply

        return self._mutation(req, rid, 201, plan)

    def _update(self, req, rid, at):
        if req.meta.get("invalid"):
            raise Refusal(400, "invalid", field=req.meta["invalid"])
        item_id, revision, values = req.meta["id"], req.payload.get("revision"), req.meta["values"]

        def plan():
            item = self._guard(item_id, revision)

            def apply(payload, observe):
                before = copy.deepcopy(stored(item))
                learned = self._learn_entries(values, payload.get("item", {}))
                fields = [key for key in FIELD_ORDER if key in learned and self._differs(before[key], learned[key])]
                if fields:
                    changes = {key: [before[key], learned[key]] for key in fields if key in LOGGED_CHANGES}
                    detail = {"fields": fields, "changes": changes}
                    if "dates" in fields:
                        detail["dates"] = DateNotes(_date_change_count(before["dates"], learned["dates"]))
                    if "status" in fields:
                        item["position"] = self.edge(learned["status"], top=True)
                    for key in fields:
                        item[key] = self.view_dates(learned[key]) if key == "dates" else learned[key]
                    item["revision"] += 1
                    item["updated_at"] = at
                    self._log(item_id, at, "updated", detail)
                self.outcome = "changed" if fields else "noop"
                self.t.assertEqual({k: v for k, v in payload.items() if k != "state_version"},
                                   {"item": item, "changed": fields})
            return apply

        return self._mutation(req, rid, 200, plan)

    @staticmethod
    def _differs(old, new) -> bool:
        if isinstance(new, list):
            return [_strip(e) for e in old] != [_strip(e) for e in new]
        return old != new

    def _move(self, req, rid, at):
        body = req.payload
        item_id, status = req.meta["id"], body.get("status")
        after, before = body.get("after_id"), body.get("before_id")
        place = body.get("place", "bottom")
        if not isinstance(status, str) or status not in STATUSES:
            raise Refusal(400, "invalid")
        if after is not None and before is not None:
            raise Refusal(400, "invalid")
        if not isinstance(place, str) or place not in ("top", "bottom"):
            raise Refusal(400, "invalid")

        def plan():
            item = self._guard(item_id, body.get("revision"))
            ids = self.column(status, exclude=item_id)
            anchor = after if after is not None else before
            if anchor is not None:
                if not isinstance(anchor, str) or anchor not in ids:
                    raise Refusal(409, "order_conflict")
                index = ids.index(anchor) + (1 if after is not None else 0)
            else:
                index = 0 if place == "top" else len(ids)

            def apply(payload, observe):
                old_status = item["status"]
                unchanged = self.column(old_status)
                ids.insert(index, item_id)
                changed = []
                if status != old_status or unchanged != ids:
                    for i, other in enumerate(ids):
                        self.items[other]["position"] = (i + 1) * POSITION_STEP
                    item["status"] = status
                    item["revision"] += 1
                    item["updated_at"] = at
                    if status != old_status:
                        self._log(item_id, at, "moved", {"fields": ["status"],
                                                          "changes": {"status": [old_status, status]}})
                    else:
                        self._log(item_id, at, "reordered", {"fields": ["position"], "changes": {}})
                    changed = ["status", "position"]
                self.outcome = "noop" if not changed else "moved" if status != old_status else "reordered"
                self.t.assertEqual({k: v for k, v in payload.items() if k != "state_version"},
                                   {"item": item, "changed": changed})
            return apply

        return self._mutation(req, rid, 200, plan)

    def _archive(self, req, rid, at):
        return self._set_archived(req, rid, at, True)

    def _restore(self, req, rid, at):
        return self._set_archived(req, rid, at, False)

    def _set_archived(self, req, rid, at, archived: bool):
        def plan():
            item = self._guard(req.meta["id"], req.payload.get("revision"))

            def apply(payload, observe):
                changed = []
                if (item["archived_at"] is not None) != archived:
                    item["archived_at"] = at if archived else None
                    item["revision"] += 1
                    item["updated_at"] = at
                    self._log(item["id"], at, "archived" if archived else "restored",
                              {"fields": ["archived"], "changes": {}})
                    changed = ["archived"]
                self.outcome = "changed" if changed else "noop"
                self.t.assertEqual({k: v for k, v in payload.items() if k != "state_version"},
                                   {"item": item, "changed": changed})
            return apply

        return self._mutation(req, rid, 200, plan)

    def _reviewed(self, req, rid, at):
        def plan():
            item = self._guard(req.meta["id"], req.payload.get("revision"))

            def apply(payload, observe):
                item["reviewed_at"] = at
                item["revision"] += 1
                self._log(item["id"], at, "reviewed", {"fields": [], "changes": {}})
                self.t.assertEqual({k: v for k, v in payload.items() if k != "state_version"},
                                   {"item": item, "changed": ["reviewed_at"]})
            return apply

        return self._mutation(req, rid, 200, plan)

    def _settings(self, req, rid, at):
        def plan():
            # Settings are validated inside the write, after the request-id check.
            if req.meta.get("invalid"):
                raise Refusal(400, "invalid")

            def apply(payload, observe):
                self.settings.update(req.meta["values"])
                self.t.assertEqual({k: v for k, v in payload.items() if k != "state_version"},
                                   {"settings": self.settings})
            return apply

        return self._mutation(req, rid, 200, plan)

    def _examples_load(self, req, rid, at):
        def plan():
            if any(i["is_example"] for i in self.items.values()):
                raise Refusal(409, "examples_present")

            def apply(payload, observe):
                fresh = [i for i in observe.snapshot()["items"] if i["id"] not in self.items]
                self.t.assertTrue(fresh, "loading examples adds items")
                self.t.assertEqual({k: v for k, v in payload.items() if k != "state_version"},
                                   {"created": len(fresh)})
                tail = observe.export()["history"][-len(fresh):]
                self.t.assertEqual(sorted(h["item_id"] for h in tail), sorted(i["id"] for i in fresh))
                by_id = {i["id"]: i for i in fresh}
                for entry in tail:  # insertion order: each example joins the bottom of its column
                    item = by_id[entry["item_id"]]
                    self.t.assertEqual(
                        {k: item[k] for k in ("revision", "is_example", "created_at", "updated_at",
                                              "archived_at", "reviewed_at", "position")},
                        {"revision": 1, "is_example": True, "created_at": at, "updated_at": at,
                         "archived_at": None, "reviewed_at": None,
                         "position": self.edge(item["status"], top=False)})
                    self._keep(copy.deepcopy(item))
                    for entry in item["dates"]:  # example dates follow today's date: their instants are learned
                        if entry.get("time"):
                            key = tuple(entry[k] for k in ("value", "time", "end_time", "tz"))
                            self.learned_instants[key] = {k: entry[k] for k in DERIVED if k in entry}
                    self._log(item["id"], at, "created", {"fields": [], "changes": {}, "example": True})
            return apply

        return self._mutation(req, rid, 201, plan)

    def _examples_remove(self, req, rid, at):
        def plan():
            def apply(payload, observe):
                gone = {i["id"] for i in self.items.values() if i["is_example"]}
                for item_id in gone:
                    del self.items[item_id]
                self.history = [h for h in self.history if h["item_id"] not in gone]
                self.t.assertEqual({k: v for k, v in payload.items() if k != "state_version"},
                                   {"removed": len(gone)})
            return apply

        return self._mutation(req, rid, 200, plan)

    def _import(self, req, rid, at):
        body = req.payload
        mode = body.get("mode")
        if mode not in ("merge", "replace"):
            raise Refusal(400, "invalid")
        if mode == "replace" and body.get("confirm") != "replace":
            raise Refusal(400, "confirmation_required")
        if req.meta.get("invalid"):
            raise Refusal(422, "invalid_import")
        return self._mutation(req, rid, 200, lambda: self._import_plan(mode, req.meta["data"], at))

    def _restore_backup(self, req, rid, at):
        name = req.payload.get("name")
        if not isinstance(name, str) or not BACKUP_RE.fullmatch(name):
            raise Refusal(400, "invalid")
        if name not in self.backups:
            raise Refusal(404, "not_found")
        if req.payload.get("confirm") != "replace":
            raise Refusal(400, "confirmation_required")
        return self._mutation(req, rid, 200, lambda: self._import_plan("replace", self.backups[name], at))

    def _import_plan(self, mode: str, data: dict, at: str):
        incoming = [self.view(i) for i in data["items"]]
        history = copy.deepcopy(data.get("history") or [])

        def apply(payload, observe):
            backup = None
            if mode == "replace":
                backup = payload.get("backup")
                self.t.assertRegex(backup or "", r"\Abackup-\d{8}T\d{6}Z(-\d{1,3})?\.json\Z", "backup name")
                self.t.assertNotIn(backup, self.backups, "each replacement writes a new backup file")
                # The backup holds the state the replacement is about to remove.
                self.backups[backup] = self.kept_export(at)
                current = {i["id"]: i["revision"] for i in self.items.values()}
                for item in incoming:
                    if item["id"] in current:
                        item["revision"] = max(item["revision"], current[item["id"]]) + 1
                self.items = {}
                for item in incoming:
                    self._keep(item)
                self.history = []
                if data.get("settings") is not None:
                    self.settings = {**DEFAULT_SETTINGS, **data["settings"]}
                inserted = incoming
            else:
                inserted = [i for i in incoming if i["id"] not in self.items]
                for item in inserted:  # appended at the bottom of each column, in file order
                    item["position"] = self.edge(item["status"], top=False)
                    self._keep(item)
            ids = {i["id"] for i in inserted}
            for entry in history:
                if entry["item_id"] in ids:
                    self.history.append(entry)
            for item_id in ids:
                self._trim(item_id)
            self.outcome = mode
            self.t.assertEqual({k: v for k, v in payload.items() if k != "state_version"},
                               {"mode": mode, "imported": len(inserted),
                                "skipped": len(incoming) - len(inserted), "backup": backup})

        return apply

    def _replay(self, req, rid, at):
        if req.meta.get("envelope_error"):
            raise Refusal(*req.meta["envelope_error"])
        envelope, inner, inner_rid = req.payload, req.meta["inner"], req.payload["request_id"]
        sent_after = envelope.get("sent_after_version")
        if sent_after is not None and (type(sent_after) is not int or not 0 <= sent_after <= self.version):
            raise Refusal(400, "invalid")
        if envelope["mode"] not in ("lookup", "resend"):
            raise Refusal(400, "invalid")
        known = self.recorded(inner_rid)
        if known is not None:
            if known["fingerprint"] != inner.fingerprint:
                raise Refusal(422, "request_id_reused")
            want = {"outcome": "replayed", "status": known["status"], "response": copy.deepcopy(known["payload"])}
            return Expected(200, replayed=True, label="replay.replayed",
                            settle=lambda got, observe: self.t.assertEqual(got, want))
        if sent_after is None or self.floor > sent_after:
            raise Refusal(409, "replay_indeterminate", sent_after_version=sent_after,
                          evicted_through_version=self.floor)
        if envelope["mode"] == "lookup":
            return Expected(200, label="replay.not_applied",
                            settle=lambda got, observe: self.t.assertEqual(got, {"outcome": "not_applied"}))
        applied = self.expect(inner, inner_rid, at)
        if applied.code is not None:
            return applied

        def settle(payload, observe):
            self.t.assertEqual({k: v for k, v in payload.items() if k != "response"},
                               {"outcome": "applied_now", "status": applied.status})
            applied.settle(payload.get("response"), observe)

        return Expected(200, settle=settle, label="replay.applied_now")


class DateNotes:
    """Human-readable date change lines in an update's history: only their count is predicted."""

    def __init__(self, count: int):
        self.count = count
        self.seen: list[str] | None = None

    def __eq__(self, other):
        if isinstance(other, DateNotes):
            return other is self
        if not (isinstance(other, list) and len(other) == self.count and all(isinstance(x, str) and x for x in other)):
            return False
        if self.seen is None:
            self.seen = list(other)
        return self.seen == other

    __hash__ = None

    def __deepcopy__(self, memo):
        return self

    def __repr__(self):
        return f"<{self.count} date change line(s): {self.seen!r}>"


def resolve_notes(value):
    """Replace learned DateNotes with the lines the service reported, for serialisation."""
    if isinstance(value, DateNotes):
        return value.seen if value.seen is not None else ["?"] * value.count
    if isinstance(value, dict):
        return {k: resolve_notes(v) for k, v in value.items()}
    if isinstance(value, list):
        return [resolve_notes(v) for v in value]
    return value


def _strip(entry):
    return {k: v for k, v in entry.items() if k not in DERIVED} if isinstance(entry, dict) else entry


def _date_change_count(old: list, new: list) -> int:
    old_by_id = {d["id"]: _strip(d) for d in old}
    new_ids = {d["id"] for d in new}
    count = sum(1 for d in new if d["id"] not in old_by_id or old_by_id[d["id"]] != _strip(d))
    count += sum(1 for d in old if d["id"] not in new_ids)
    return min(count, 10)


def _table_derived(entry: dict) -> dict | None:
    for row in TIMED:
        if all(row[k] == entry[k] for k in ("value", "time", "end_time", "tz")):
            return {k: row[k] for k in DERIVED if k in row}
    return None


class Gen:
    """Seeded request generator. Every request carries what it is expected to mean."""

    def __init__(self, rng):
        self.rng = rng
        self.count = 0

    def serial(self) -> int:
        self.count += 1
        return self.count

    def entry_id(self, prefix: str) -> str:
        return f"{prefix}-{self.serial():05d}"

    def request_id(self) -> str:
        return f"prop-{self.serial():06d}-{self.rng.int(1 << 30):08x}"

    def unknown_id(self) -> str:
        return f"missing{self.serial():05d}"

    # ---------------------------------------------------------------- fields

    def _spaced(self, text: str) -> str:
        """A raw single-line value whose whitespace must collapse back to ``text``."""
        return "  " + text.replace(" ", " \t ") + "\n" if self.rng.chance(0.3) else text

    def title(self) -> tuple[str, str]:
        words = [self.rng.pick(WORDS) for _ in range(self.rng.between(1, 3))]
        text = " ".join(words) + f" #{self.serial()}"
        return self._spaced(text), text

    def _nullable(self, raw: dict, values: dict, key: str, options) -> None:
        roll = self.rng.int(5)
        if roll == 0:
            values[key] = None  # absent
        elif roll == 1:
            raw[key], values[key] = None, None
        elif roll == 2:
            raw[key], values[key] = "", None
        else:
            raw[key] = values[key] = self.rng.pick(options)

    def step(self, explicit: bool) -> tuple[dict, dict]:
        text = f"{self.rng.pick(WORDS)} step {self.serial()}"
        raw, done = {"text": self._spaced(text)}, self.rng.chance(0.4)
        if done or self.rng.chance(0.5):
            raw["done"] = done
        entry_id = self.entry_id("step") if explicit else None
        if explicit:
            raw["id"] = entry_id
        elif self.rng.chance(0.3):
            raw["id"] = self.rng.pick((None, ""))
        return raw, {"id": entry_id, "text": text, "done": done}

    def reference(self, explicit: bool, used: set) -> tuple[dict, dict]:
        entry_id = self.entry_id("ref") if explicit else None
        raw = {"id": entry_id} if explicit else {}
        targets = [t for t in HQ_TARGETS if t["entityId"] not in used]
        if targets and self.rng.chance(0.3):
            target = self.rng.pick(targets)
            used.add(target["entityId"])
            raw.update(kind="hq", target=copy.deepcopy(target))
            label = target["title"]
            if self.rng.chance(0.5):
                label = f"Linked {self.serial()}"
                raw["label"] = self._spaced(label)
            return raw, {"id": entry_id, "kind": "hq", "label": label, "target": copy.deepcopy(target)}
        kind = self.rng.pick(REFERENCE_KINDS)
        if kind == "url" and self.rng.chance(0.5):
            if self.rng.chance(0.5):
                raw["kind"] = self.rng.pick((None, ""))
        else:
            raw["kind"] = kind
        shape = self.rng.int(3)
        label = f"Ref {self.serial()}" if shape != 1 else ""
        url = self.rng.pick(URLS) if shape != 0 else ""
        if label:
            raw["label"] = self._spaced(label)
        if url:
            raw["url"] = f"  {url} " if self.rng.chance(0.3) else url
        return raw, {"id": entry_id, "kind": kind, "label": label or url, "url": url}

    def date(self, explicit: bool) -> tuple[dict, dict]:
        entry_id = self.entry_id("date") if explicit else None
        raw = {"id": entry_id} if explicit else {}
        kind = self.rng.pick(DATE_KINDS)
        note = f"note {self.serial()}" if self.rng.chance(0.4) else ""
        raw["kind"] = kind
        if note:
            raw["note"] = f"  {note} " if self.rng.chance(0.3) else note
        if self.rng.chance(0.35):
            row = self.rng.pick(TIMED)
            raw.update(precision="day", value=row["value"], time=row["time"], tz=row["tz"])
            if row["end_time"]:
                raw["end_time"] = row["end_time"]
            if self.rng.chance(0.3):
                raw["instant"] = "1999-01-01T00:00:00Z"  # derived fields are accepted and ignored
            canonical = {"id": entry_id, "kind": kind, "precision": "day", "value": row["value"],
                         "time": row["time"], "end_time": row["end_time"], "tz": row["tz"], "note": note}
            canonical.update({k: row[k] for k in DERIVED if k in row})
            return raw, canonical
        precision, value = self.rng.pick(UNTIMED)
        raw.update(precision=precision, value=f" {value} " if self.rng.chance(0.2) else value)
        roll = self.rng.int(4)
        if roll == 0:
            raw["time"] = None
        elif roll == 1:
            raw.update(time="", tz="Europe/Paris")  # a zone without a time is dropped
        return raw, {"id": entry_id, "kind": kind, "precision": precision, "value": value,
                     "time": None, "end_time": None, "tz": None, "note": note}

    def _list(self, key: str, explicit: bool, maximum: int = 3) -> tuple[list, list]:
        used: set = set()
        make = {"next_steps": lambda: self.step(explicit), "references": lambda: self.reference(explicit, used),
                "dates": lambda: self.date(explicit)}[key]
        pairs = [make() for _ in range(self.rng.int(maximum + 1))]
        return [raw for raw, _ in pairs], [value for _, value in pairs]

    def create_fields(self, rich: float = 0.5) -> tuple[dict, dict]:
        raw: dict = {}
        values = {"title": None, "kind": "idea", "status": "inbox", "motivation": None, "horizon": None,
                  "priority": None, "area": None, "notes": "", "next_steps": [], "references": [], "dates": []}
        raw["title"], values["title"] = self.title()
        if self.rng.chance(0.6):
            raw["kind"] = values["kind"] = self.rng.pick(KINDS)
        if self.rng.chance(0.7):
            raw["status"] = values["status"] = self.rng.pick(STATUSES)
        self._nullable(raw, values, "motivation", MOTIVATIONS)
        self._nullable(raw, values, "horizon", HORIZONS)
        self._nullable(raw, values, "priority", PRIORITIES)
        self._area(raw, values)
        self._notes(raw, values)
        for key in LIST_FIELDS:
            if self.rng.chance(rich):
                raw[key], values[key] = self._list(key, self.rng.chance(0.4))
            elif self.rng.chance(0.2):
                raw[key] = None
        return raw, values

    def _area(self, raw: dict, values: dict) -> None:
        roll = self.rng.int(5)
        if roll == 0:
            values["area"] = None
        elif roll == 1:
            raw["area"], values["area"] = self.rng.pick((None, "", "   ")), None
        else:
            values["area"] = self.rng.pick(AREAS)
            raw["area"] = self._spaced(values["area"])

    def _notes(self, raw: dict, values: dict) -> None:
        roll = self.rng.int(4)
        if roll == 0:
            values["notes"] = ""
        elif roll == 1:
            raw["notes"], values["notes"] = self.rng.pick((None, "")), ""
        else:
            lines = [f"{self.rng.pick(WORDS)} line {self.serial()}" for _ in range(self.rng.between(1, 3))]
            values["notes"] = "\n".join(lines) + ("\n\tindented " if self.rng.chance(0.3) else "")
            raw["notes"] = values["notes"].replace("\n", self.rng.pick(("\n", "\r\n", "\r")))

    def patch(self, item: dict) -> tuple[dict, dict]:
        """A valid patch for ``item``: fresh values, echoes of the stored ones, or edited lists."""
        raw: dict = {}
        values: dict = {}
        for key in self.rng.sample(FIELD_ORDER, self.rng.between(1, 3)):
            echo = self.rng.chance(0.3)
            if key == "title":
                raw[key], values[key] = (self._spaced(item[key]), item[key]) if echo else self.title()
            elif key in ("kind", "status"):
                options = KINDS if key == "kind" else STATUSES
                raw[key] = values[key] = item[key] if echo else self.rng.pick(options)
            elif key in ("motivation", "horizon", "priority"):
                self._nullable(raw, values, key, {"motivation": MOTIVATIONS, "horizon": HORIZONS,
                                                   "priority": PRIORITIES}[key])
                if key not in raw:  # a patch only names what it sends
                    raw[key] = None
            elif key == "area":
                self._area(raw, values)
                raw.setdefault("area", None)
            elif key == "notes":
                self._notes(raw, values)
                raw.setdefault("notes", None)
            else:
                current = [_strip(e) for e in item[key]]
                if echo:
                    raw[key], values[key] = copy.deepcopy(current), copy.deepcopy(item[key])
                elif current and self.rng.chance(0.4):
                    kept = self.rng.sample(current, self.rng.between(0, len(current)))
                    kept_ids = {e["id"] for e in kept}
                    raw[key] = copy.deepcopy(kept)
                    values[key] = [copy.deepcopy(e) for e in item[key] if e["id"] in kept_ids]
                    values[key].sort(key=lambda e: [k["id"] for k in kept].index(e["id"]))
                    if key == "next_steps" and kept:
                        raw[key][0]["done"] = values[key][0]["done"] = not kept[0]["done"]
                else:
                    raw[key], values[key] = self._list(key, self.rng.chance(0.4))
        return raw, values

    def invalid_fields(self) -> tuple[dict, str]:
        overlay, field = self.rng.pick(INVALID_FIELDS)
        return copy.deepcopy(overlay), field

    # --------------------------------------------------------------- requests

    def create(self) -> Request:
        if self.rng.chance(0.12):
            overlay, field = self.invalid_fields()
            body = {"fields": {"title": "Valid", **overlay}}
            if self.rng.chance(0.15):
                body, field = self.rng.pick((({}, "body"), ({"fields": None}, "body"), ({"fields": []}, "body"),
                                             ({"fields": {}}, "title"), ({"fields": {"title": None}}, "title")))
            return Request("create", "POST", "/api/items", body, invalid=field)
        raw, values = self.create_fields()
        return Request("create", "POST", "/api/items", {"fields": raw}, values=values)

    def batch(self) -> Request:
        roll = self.rng.int(10)
        if roll == 0:
            overlay, field = self.invalid_fields()
            good, _ = self.create_fields(rich=0.2)
            body = {"items": [good, {"title": "Valid", **overlay}]}
            return Request("batch", "POST", "/api/items/batch", body, invalid=f"items[1].{field}")
        if roll == 1:
            good, _ = self.create_fields(rich=0.0)
            body, field = self.rng.pick((
                ({"items": []}, "items"), ({"items": [{"title": f"T{i}"} for i in range(51)]}, "items"),
                ({"items": [good], "mode": "atomic"}, "body"), ({"items": [good], "dry_run": "yes"}, "dry_run"),
                ({"items": {"0": good}}, "items"), ({}, "items"), ({"items": [good, None]}, "items[1].body")))
            return Request("batch", "POST", "/api/items/batch", body, invalid=field)
        pairs = [self.create_fields(rich=0.3) for _ in range(self.rng.between(1, 4))]
        body: dict = {"items": [raw for raw, _ in pairs]}
        if self.rng.chance(0.25):
            body["dry_run"] = True
        elif self.rng.chance(0.2):
            body["dry_run"] = False
        return Request("batch", "POST", "/api/items/batch", body, values=[values for _, values in pairs])

    def _target(self, model: Model) -> tuple[str, dict | None]:
        if model.items and not self.rng.chance(0.08):
            item = self.rng.pick(model.stable())
            return item["id"], item
        return self.unknown_id(), None

    def _revision(self, item: dict | None):
        current = item["revision"] if item else 1
        roll = self.rng.int(20)
        if roll < 14:
            return current
        if roll < 17:
            return self.rng.pick((current + 1, current - 1, 0, -1, current + 1000))
        return self.rng.pick((str(current), float(current), True, None, [current]))

    def update(self, model: Model) -> Request:
        item_id, item = self._target(model)
        revision = self._revision(item)
        if self.rng.chance(0.12):
            overlay, field = self.invalid_fields()
            if self.rng.chance(0.2):
                overlay, field = {}, "body"
            return Request("update", "PATCH", f"/api/items/{item_id}", {"revision": revision, "patch": overlay},
                           id=item_id, invalid=field)
        raw, values = self.patch(item) if item else ({"title": "Ghost"}, {"title": "Ghost"})
        body = {"revision": revision, "patch": raw}
        if revision is None and self.rng.chance(0.5):
            del body["revision"]
        return Request("update", "PATCH", f"/api/items/{item_id}", body, id=item_id, values=values)

    def move(self, model: Model) -> Request:
        item_id, item = self._target(model)
        body: dict = {"revision": self._revision(item)}
        roll = self.rng.int(20)
        if roll == 0:
            body["status"] = self.rng.pick(("archived", 5, None, ["next"], ""))
        elif roll == 1:
            pass  # status missing
        else:
            body["status"] = item["status"] if item and self.rng.chance(0.45) else self.rng.pick(STATUSES)
        column = model.column(body["status"], exclude=item_id) if body.get("status") in STATUSES else []
        elsewhere = [i for i in model.items if i not in column]
        roll = self.rng.int(20)
        if roll < 6 and column:
            body[self.rng.pick(("after_id", "before_id"))] = self.rng.pick(column)
        elif roll < 8:
            body["place"] = "top"
        elif roll < 10:
            body["place"] = self.rng.pick(("bottom", "bottom", "middle", None, 1))
        elif roll == 10 and elsewhere:
            body[self.rng.pick(("after_id", "before_id"))] = self.rng.pick(elsewhere)  # stale or own anchor
        elif roll == 11:
            body[self.rng.pick(("after_id", "before_id"))] = self.rng.pick((self.unknown_id(), 7, ["x"], ""))
        elif roll == 12 and column:
            body.update(after_id=self.rng.pick(column), before_id=self.rng.pick(column))
        elif roll == 13 and column:
            body.update(after_id=self.rng.pick(column), place="top")  # an anchor wins over place
        elif roll == 14:
            body["after_id"] = None
        return Request("move", "POST", f"/api/items/{item_id}/move", body, id=item_id)

    def action(self, model: Model, kind: str) -> Request:
        item_id, item = self._target(model)
        # Mostly aim at items the action will change: archived ones to restore, live ones to archive.
        fitting = [i for i in model.stable() if (i["archived_at"] is not None) == (kind == "restore")]
        if item and fitting and kind != "reviewed" and self.rng.chance(0.6):
            item = self.rng.pick(fitting)
            item_id = item["id"]
        body: dict = {"revision": self._revision(item)}
        if body["revision"] is None and self.rng.chance(0.5):
            body = {}
        return Request(kind, "POST", f"/api/items/{item_id}/{kind}", body, id=item_id)

    def settings(self) -> Request:
        if self.rng.chance(0.3):
            raw = self.rng.pick((*INVALID_SETTINGS, None, ["stale_days"]))
            body = {} if raw is None and self.rng.chance(0.5) else {"settings": raw}
            return Request("settings", "PUT", "/api/settings", body, invalid=True)
        values: dict = {}
        for key in self.rng.sample(("default_tz", "week_start", "stale_days"), self.rng.between(1, 3)):
            values[key] = {"default_tz": self.rng.pick(ZONES), "week_start": self.rng.pick(("sun", "mon")),
                           "stale_days": self.rng.pick((1, 21, 365, self.rng.between(2, 364)))}[key]
        return Request("settings", "PUT", "/api/settings", {"settings": values}, values=values)

    def examples(self, load: bool) -> Request:
        return (Request("examples_load", "POST", "/api/examples", {}) if load
                else Request("examples_remove", "POST", "/api/examples/remove", {}))

    def imported_item(self) -> dict:
        _, values = self.create_fields(rich=0.3)
        for key in LIST_FIELDS:
            for entry in values[key]:
                entry["id"] = entry["id"] or self.entry_id("imp")
        stamp = f"2026-0{self.rng.between(1, 9)}-1{self.rng.int(10)}T0{self.rng.int(10)}:00:00.{self.rng.int(1000):03d}Z"
        return stored({"id": self.entry_id("item"), "revision": self.rng.pick((1, 2, 7, 40)), **values,
                       "position": self.rng.pick((-2048, 0, 512, 1024, 1024, 4096)),
                       "is_example": self.rng.chance(0.15), "created_at": stamp, "updated_at": stamp,
                       "archived_at": stamp if self.rng.chance(0.2) else None, "reviewed_at": None})

    def import_data(self, model: Model, at: str, saved: list, damage: str | None = None) -> Request:
        """An import file built from the model's own export (or an earlier one), edited but still valid
        unless ``damage`` names what to break: the ``mode``, the ``confirm`` flag or the ``file``."""
        # resolve_notes rebuilds every container, so editing the file never touches the model or the saved copy.
        data = resolve_notes(self.rng.pick(saved) if saved and self.rng.chance(0.4) else model.export_document(at))
        data["items"].sort(key=lambda i: model.met[i["id"]])  # export order breaks ties by random item id
        mode = self.rng.pick(("merge", "replace", "replace"))
        # Valid edits: the file still describes whole items, history only for items it carries.
        if data["items"] and self.rng.chance(0.4):
            dropped = {i["id"] for i in self.rng.sample(data["items"], self.rng.between(1, len(data["items"])))}
            data["items"] = [i for i in data["items"] if i["id"] not in dropped]
            data["history"] = [h for h in data["history"] if h["item_id"] not in dropped]
        for item in data["items"]:
            if self.rng.chance(0.2):
                item["title"] = f"Imported {self.serial()}"
            if self.rng.chance(0.15):
                item["revision"] = self.rng.pick((1, item["revision"] + 3))
            if self.rng.chance(0.1):  # a new column, at a position nothing else holds there
                item.update(status=self.rng.pick(STATUSES), position=-100_000 - 7 * self.serial())
        for _ in range(self.rng.int(3)):
            item = self.imported_item()
            data["items"].append(item)
            if self.rng.chance(0.7):
                data["history"].append({"item_id": item["id"], "at": item["created_at"],
                                        "action": self.rng.pick(HISTORY_ACTIONS),
                                        "detail": self.rng.pick(({}, {"fields": [], "changes": {}},
                                                                 {"note": "kept as written", "n": [1, 2.5, None]}))})
        roll = self.rng.int(6)
        if roll == 0:
            del data["settings"]
        elif roll == 1:
            data["settings"] = None
        elif roll == 2:
            data["settings"] = {"stale_days": self.rng.between(1, 365)}  # the rest fall back to defaults
        if self.rng.chance(0.1):
            del data["history"]
        body: dict = {"mode": mode, "data": data}
        if mode == "replace":
            body["confirm"] = "replace"
        if damage == "mode":
            body["mode"] = self.rng.pick(("overwrite", None, 1))
        elif damage == "confirm":
            body.update(mode="replace", confirm=self.rng.pick((None, "yes", True, "REPLACE")))
            if body["confirm"] is None and self.rng.chance(0.5):
                del body["confirm"]
        elif damage == "file":
            self._break_file(data)
        return Request("import", "POST", "/api/import", body, data=data, invalid=damage == "file")

    def _break_file(self, data: dict) -> None:
        """Damage the import file in one way; the whole file must then be refused."""
        roll = self.rng.between(2, 13)
        if roll == 2:
            data["format"] = "someone-elses-export"
        elif roll == 3:
            data["version"] = 2
        elif roll == 4:
            data["items"] = {"0": "x"}
        elif roll == 5:
            data["history"] = (data.get("history") or []) + [{"item_id": self.unknown_id(), "at": "2026-01-01T00:00:00Z",
                                                              "action": "created", "detail": {}}]
        elif roll == 6:
            data["settings"] = self.rng.pick(INVALID_SETTINGS)
        elif roll == 7:
            data["history"] = "none"
        else:
            if not data["items"]:
                data["items"].append(self.imported_item())
            item = self.rng.pick(data["items"])
            damage = self.rng.pick((
                {"owner": "me"}, {"id": "short"}, {"id": None}, {"revision": 0}, {"revision": True},
                {"revision": "3"}, {"revision": 2 ** 53 + 1}, {"position": 1.5}, {"position": None},
                {"created_at": "yesterday"}, {"updated_at": None}, {"archived_at": "2026-13-01T00:00:00Z"},
                {"is_example": "no"}, {"title": ""}, {"status": "archived"}, {"reviewed_at": 5},
                {"id": data["items"][0]["id"]} if len(data["items"]) > 1 and item is not data["items"][0]
                else {"title": None},
            ))
            item.update(damage)

    def restore_backup(self, model: Model, variant: str) -> Request:
        """``variant``: restore a known backup (``ok``), forget to ``confirm``, name one that is
        ``missing``, or send a ``malformed`` name."""
        if variant == "missing":
            name = "backup-20200101T000000Z.json"
        elif variant == "malformed":
            name = self.rng.pick(("../planning.sqlite3", "backup.json", None, 7,
                                  "backup-20200101T000000Z-1234.json", "backup-20200101T000000Z.json\n"))
        else:
            name = self.rng.pick(list(model.backups))
        body = {"name": name, "confirm": "replace"}
        if variant == "confirm":
            body["confirm"] = self.rng.pick((None, "merge", True))
            if body["confirm"] is None and self.rng.chance(0.5):
                del body["confirm"]
        return Request("restore_backup", "POST", "/api/backups/restore", body)

    def replay(self, model: Model, sent: list, fresh: Request) -> Request:
        """Reconcile an earlier request, or an intent that was never delivered (``fresh``)."""
        roll = self.rng.int(10)
        if roll == 0 and model.requests:  # a remembered id presented with different bytes
            inner, rid, seen_version = fresh, self.rng.pick(model.requests)["id"], model.version
        elif roll < 7 and sent:
            inner, rid, seen_version = self.rng.pick(sent[-12:])
        else:
            inner, rid, seen_version = fresh, self.request_id(), model.version
        envelope = {"mode": self.rng.pick(("lookup", "resend", "resend")), "request_id": rid,
                    "method": inner.method, "path": inner.path,
                    "body_b64": base64.b64encode(inner.body).decode()}
        roll = self.rng.int(20)
        if roll < 11:
            envelope["sent_after_version"] = seen_version
        elif roll < 13:
            envelope["sent_after_version"] = self.rng.pick((0, model.version))
        elif roll < 15:
            envelope["sent_after_version"] = self.rng.pick((model.version + 1, -1, True, "3", 1.0))
        elif roll == 15:
            envelope["sent_after_version"] = None
        elif roll == 16:
            pass  # omitted: the outcome cannot be proven
        else:
            envelope["sent_after_version"] = seen_version
        error = None
        roll = self.rng.int(24)
        if roll == 0:
            envelope["mode"] = self.rng.pick(("retry", None, 1))
            # mode is checked by the store after sent_after_version
        elif roll == 1:
            del envelope[self.rng.pick(("mode", "request_id", "method", "path", "body_b64"))]
            error = (400, "invalid")
        elif roll == 2:
            envelope["extra"] = 1
            error = (400, "invalid")
        elif roll == 3:
            envelope["request_id"] = self.rng.pick(("short", "has space 12", 12345678, None))
            error = (400, "invalid")
        elif roll == 4:
            envelope.update(self.rng.pick(({"method": "DELETE"}, {"path": "/api/import"}, {"path": "/api/examples"},
                                           {"method": "GET", "path": "/api/state"}, {"method": 5},
                                           {"path": None}, {"path": "/api/items/short/move"})))
            error = (400, "not_replayable")
        elif roll == 5:
            envelope["body_b64"] = self.rng.pick(("not base64!", 5, None, "abc"))
            error = (400, "invalid")
        elif roll == 6:
            envelope["body_b64"] = base64.b64encode(self.rng.pick((b"{broken", b"[1]", b'"text"', b"\xff\xfe"))).decode()
            error = (400, "bad_json")
        return Request("replay", "POST", "/api/requests/replay", envelope, inner=inner, envelope_error=error)
