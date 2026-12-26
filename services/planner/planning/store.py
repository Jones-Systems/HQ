"""SQLite-backed authoritative planning store.

Concurrency and durability contract:
- Every mutation runs in one ``BEGIN IMMEDIATE`` transaction under a process
  lock, with ``synchronous=FULL``, so an acknowledged change survives restart.
- Items carry a ``revision``; a mutation must name the revision it was based
  on and is rejected with 409 when stale. Board order (``position``) is
  owned by the store and renumbered inside the same transaction as a move.
- A mutation may carry a client ``request_id``. Replaying the same id with
  the same body returns the recorded response instead of applying twice, so a
  retained response can be recovered; a different body under a known id is
  rejected. Unknown outcomes use replay_request to check the eviction floor
  before any resend, under this single-process store lock.
- Replacement imports write a full backup under the transaction's write lock
  before changing any rows, and abort if the backup cannot be written.
"""

from __future__ import annotations

import datetime as _dt
import json
import os
import re
import sqlite3
import threading
from collections import Counter
from contextlib import contextmanager
from pathlib import Path

from . import examples as _examples
from .dates import describe as describe_date
from .dates import new_id, shown_key, with_derived
from .validation import (
    DEFAULT_SETTINGS,
    EDITABLE_FIELDS,
    STATUSES,
    ValidationError,
    is_item_id,
    is_timestamp,
    normalize_batch,
    normalize_fields,
    normalize_settings,
)

SCHEMA_VERSION = 1
EXPORT_FORMAT = "jones-planning-export"
EXPORT_VERSION = 1
MAX_IMPORT_ITEMS = 5_000
MAX_HISTORY_PER_ITEM = 200
MAX_REMEMBERED_REQUESTS = 2_000
POSITION_STEP = 1024
HISTORY_ACTIONS = ("created", "updated", "moved", "reordered", "archived", "restored",
                   "reviewed", "imported")
BACKUP_RE = re.compile(r"backup-\d{8}T\d{6}Z(?:-(\d{1,3}))?\.json")
MAX_BACKUP_BYTES = 50 * 1024 * 1024
_SQLITE_MAX_INTEGER = 2**63 - 1
_SQLITE_MIN_INTEGER = -_SQLITE_MAX_INTEGER - 1
_JS_MAX_SAFE_INTEGER = 2**53 - 1
_JS_MIN_SAFE_INTEGER = -_JS_MAX_SAFE_INTEGER
_BACKUP_COUNTER_WIDTH = len(str(_JS_MAX_SAFE_INTEGER))
_ENUM_FIELDS = ("title", "kind", "status", "motivation", "horizon", "priority", "area")
_JSON_FIELDS = {"next_steps": "next_steps", "references": "refs", "dates": "dates"}


class StoreError(Exception):
    """An expected request failure with an HTTP-like status and stable code."""

    def __init__(self, status: int, code: str, message: str, **extra):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.extra = extra

    def payload(self) -> dict:
        return {"error": self.code, "message": self.message, **self.extra}


class _MutationCursor(sqlite3.Cursor):
    def __init__(self, connection: sqlite3.Connection):
        super().__init__(connection)
        self.renumbered_positions = False


def _next_revision(revision: int) -> int:
    if not isinstance(revision, int) or isinstance(revision, bool) or revision >= _JS_MAX_SAFE_INTEGER:
        raise StoreError(500, "counter_exhausted", "The item revision cannot be incremented.")
    return revision + 1


def _next_state_version(version: int) -> int:
    next_version = version + 1
    if next_version > _JS_MAX_SAFE_INTEGER:
        raise StoreError(500, "counter_exhausted", "The workspace version cannot be incremented.")
    return next_version


def _strict_json(value: object) -> bool:
    """True if ``value`` can be served again as JSON: no NaN or Infinity, which a
    browser refuses to parse, and no lone surrogate, which cannot be encoded."""
    try:
        json.dumps(value, ensure_ascii=False, allow_nan=False).encode("utf-8")
    except (ValueError, RecursionError):
        return False
    return True


def utc_now() -> str:
    now = _dt.datetime.now(_dt.timezone.utc)
    return now.strftime("%Y-%m-%dT%H:%M:%S.") + f"{now.microsecond // 1000:03d}Z"


def _export_data(state_version: int, settings: dict, items: list[dict], history: list[dict],
                 *, exported_at: str) -> dict:
    return {"format": EXPORT_FORMAT, "version": EXPORT_VERSION, "exported_at": exported_at,
            "state_version": state_version, "settings": settings, "items": items, "history": history}


def _encode_backup(data: dict, size_error: str) -> bytes:
    items = data["items"]
    state_version = data["state_version"]
    if (type(state_version) is not int or not 0 <= state_version <= _JS_MAX_SAFE_INTEGER
            or any(type(item["revision"]) is not int or not 1 <= item["revision"] <= _JS_MAX_SAFE_INTEGER
                   or type(item["position"]) is not int
                   or not _SQLITE_MIN_INTEGER <= item["position"] <= _SQLITE_MAX_INTEGER
                   for item in items)):
        raise StoreError(500, "backup_failed", "The current workspace contains an out-of-range counter "
                         "and cannot be safely backed up. Nothing was replaced.")

    encoded = json.dumps(data, indent=1).encode("utf-8")
    size = len(encoded)
    if any(not _JS_MIN_SAFE_INTEGER <= item["position"] <= _JS_MAX_SAFE_INTEGER for item in items):
        # Legacy positions can grow when the affected columns are renumbered on restore.
        renumbered = [dict(item) for item in items]
        _renumber_unsafe_positions(renumbered)
        renumbered_size = len(json.dumps(dict(data, items=renumbered), indent=1).encode("utf-8"))
        size = max(size, renumbered_size)

    # Reserve the full safe-integer widths so later counter increments fit on undo.
    headroom = max(0, _BACKUP_COUNTER_WIDTH - len(str(state_version)))
    headroom += sum(max(0, _BACKUP_COUNTER_WIDTH - len(str(item["revision"]))) for item in items)
    if size + headroom > MAX_BACKUP_BYTES:
        raise StoreError(500, "backup_failed", size_error)
    return encoded


def _retained_import_history(history: list[dict]) -> list[dict]:
    # Match _trim_history by keeping the last insertions for each item.
    retained = []
    counts: dict[str, int] = {}
    for entry in reversed(history):
        item_id = entry["item_id"]
        count = counts.get(item_id, 0)
        if count < MAX_HISTORY_PER_ITEM:
            retained.append(entry)
            counts[item_id] = count + 1
    retained.reverse()
    return retained


def _renumber_unsafe_positions(items: list[dict]) -> None:
    columns = {item["status"] for item in items
               if not _JS_MIN_SAFE_INTEGER <= item["position"] <= _JS_MAX_SAFE_INTEGER}
    for status in columns:
        # Match the database's _ORDER, including the tie breakers.
        column = sorted((item for item in items if item["status"] == status),
                        key=lambda item: (item["position"], item["created_at"], item["id"]))
        for index, item in enumerate(column, start=1):
            item["position"] = index * POSITION_STEP


_SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,
    revision INTEGER NOT NULL,
    title TEXT NOT NULL,
    kind TEXT NOT NULL,
    status TEXT NOT NULL,
    motivation TEXT,
    horizon TEXT,
    priority TEXT,
    area TEXT,
    notes TEXT NOT NULL DEFAULT '',
    next_steps TEXT NOT NULL DEFAULT '[]',
    refs TEXT NOT NULL DEFAULT '[]',
    dates TEXT NOT NULL DEFAULT '[]',
    position INTEGER NOT NULL,
    is_example INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    archived_at TEXT,
    reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS items_status_position ON items (status, position);
CREATE TABLE IF NOT EXISTS history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id TEXT NOT NULL,
    at TEXT NOT NULL,
    action TEXT NOT NULL,
    detail TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS history_item ON history (item_id, id);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS requests (
    request_id TEXT PRIMARY KEY,
    fingerprint TEXT NOT NULL,
    status INTEGER NOT NULL,
    response TEXT NOT NULL,
    created_at TEXT NOT NULL
);
"""

_SCHEMA_STATEMENTS = tuple(stmt.strip() for stmt in _SCHEMA.split(";") if stmt.strip())
_REQUIRED_SCHEMA_OBJECTS = frozenset({
    ("table", "meta"),
    ("table", "items"),
    ("index", "items_status_position"),
    ("table", "history"),
    ("index", "history_item"),
    ("table", "settings"),
    ("table", "requests"),
})

_ORDER = "ORDER BY position, created_at, id"


class Store:
    def __init__(self, path: str | os.PathLike):
        self.path = Path(path)
        self.backup_dir = self.path.parent / f"{self.path.stem}-backups"
        self._lock = threading.RLock()
        try:
            # Owner-only from the first byte; SQLite gives its -wal/-shm files the same mode.
            os.close(os.open(self.path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600))
        except FileExistsError:
            pass
        self._conn = sqlite3.connect(str(self.path), isolation_level=None, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.execute("PRAGMA synchronous=FULL")
        self._conn.execute("PRAGMA busy_timeout=5000")
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                existing = {
                    (row[0], row[1]) for row in self._conn.execute(
                        "SELECT type, name FROM sqlite_master WHERE type IN ('table', 'index')"
                    ).fetchall()
                }
                initialized = False
                if _REQUIRED_SCHEMA_OBJECTS <= existing:
                    meta = dict(self._conn.execute(
                        "SELECT key, value FROM meta WHERE key IN ('schema_version', 'request_evicted_through_version')"
                    ).fetchall())
                    if "schema_version" in meta:
                        if int(meta["schema_version"]) != SCHEMA_VERSION:
                            raise RuntimeError(f"Unsupported planning store schema {meta['schema_version']}.")
                        if "request_evicted_through_version" in meta:
                            initialized = True
                if not initialized:
                    for stmt in _SCHEMA_STATEMENTS:
                        self._conn.execute(stmt)
                    row = self._conn.execute("SELECT value FROM meta WHERE key='schema_version'").fetchone()
                    if row is None:
                        self._conn.execute("INSERT INTO meta VALUES ('schema_version', ?)", (str(SCHEMA_VERSION),))
                        self._conn.execute("INSERT OR IGNORE INTO meta VALUES ('state_version', '0')")
                    elif int(row["value"]) != SCHEMA_VERSION:
                        raise RuntimeError(f"Unsupported planning store schema {row['value']}.")
                    count = self._conn.execute("SELECT COUNT(*) FROM requests").fetchone()[0]
                    floor = 0 if count < MAX_REMEMBERED_REQUESTS else self._version(self._conn)
                    self._conn.execute("INSERT OR IGNORE INTO meta VALUES ('request_evicted_through_version', ?)",
                                       (str(floor),))
                else:
                    # Fail closed at startup on read-only / query_only databases without dirtying pages on writable reopens.
                    self._conn.execute("INSERT OR IGNORE INTO meta VALUES ('schema_version', ?)",
                                       (str(SCHEMA_VERSION),))
                self._conn.execute("COMMIT")
            except BaseException:
                self._rollback()
                raise

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    # ------------------------------------------------------------------ reads

    @contextmanager
    def _read_transaction(self):
        """Pin one SQLite snapshot across SELECTs, even when another Store commits."""
        with self._lock:
            if self._conn.in_transaction:
                yield
                return
            self._conn.execute("BEGIN DEFERRED")
            try:
                yield
                self._conn.execute("COMMIT")
            except BaseException:
                self._rollback()
                raise

    def version(self) -> int:
        with self._lock:
            return self._version(self._conn)

    def api_version(self) -> dict:
        with self._read_transaction():
            return {"state_version": self._version(self._conn), **self._capabilities(self._conn)}

    def _capabilities(self, conn) -> dict:
        floor = int(conn.execute(
            "SELECT value FROM meta WHERE key='request_evicted_through_version'").fetchone()[0])
        return {"api": 2, "features": ["items.batch_create", "requests.replay", "hq-references-v1"],
                "request_retention": {"max": MAX_REMEMBERED_REQUESTS, "evicted_through_version": floor}}

    def snapshot(self) -> dict:
        with self._read_transaction():
            rows = self._conn.execute(f"SELECT * FROM items {_ORDER}").fetchall()
            return {
                "items": [self._row_to_item(r) for r in rows],
                "settings": self._settings(self._conn),
                "state_version": self._version(self._conn),
                "server_time": utc_now(),
                **self._capabilities(self._conn),
            }

    def get_item(self, item_id: str) -> dict:
        with self._lock:
            row = self._conn.execute("SELECT * FROM items WHERE id=?", (item_id,)).fetchone()
            if row is None:
                raise StoreError(404, "not_found", "That item does not exist.")
            return self._row_to_item(row)

    def item_history(self, item_id: str) -> list[dict]:
        with self._read_transaction():
            self.get_item(item_id)
            return self.history(item_id)

    def history(self, item_id: str, limit: int = 100) -> list[dict]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT at, action, detail FROM history WHERE item_id=? ORDER BY id DESC LIMIT ?",
                (item_id, limit),
            ).fetchall()
        return [{"at": r["at"], "action": r["action"], "detail": json.loads(r["detail"])} for r in rows]

    # -------------------------------------------------------------- mutations

    def create_item(self, fields: object, request_id: str | None = None, fingerprint: str = "") -> tuple:
        values = normalize_fields(fields, creating=True)

        def apply(cur):
            return 201, {"item": self._insert_item(cur, values)}

        return self._mutate(request_id, fingerprint, apply)

    def create_batch(self, body: object, request_id: str | None = None, fingerprint: str = "") -> tuple:
        values, dry_run = normalize_batch(body)
        if dry_run:
            return 200, {"valid": True, "count": len(values), "dry_run": True, "state_version": self.version()}, False

        def apply(cur):
            # Insert from the end so each status retains input order at its top.
            # Reserve the remaining positions so earlier results keep their positions.
            remaining = Counter(fields["status"] for fields in values)
            items = []
            for fields in reversed(values):
                status = fields["status"]
                items.append(self._insert_item(cur, fields, count=remaining[status]))
                remaining[status] -= 1
            return 201, {"items": list(reversed(items))}

        return self._mutate(request_id, fingerprint, apply)

    def _insert_item(self, cur, values: dict, *, count: int = 1) -> dict:
        now = utc_now()
        item_id = new_id()
        position = self._edge_position(cur, values["status"], top=True, count=count)
        cur.execute(
            """INSERT INTO items (id, revision, title, kind, status, motivation, horizon,
               priority, area, notes, next_steps, refs, dates, position, is_example,
               created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?)""",
            (item_id, 1, values["title"], values["kind"], values["status"], values["motivation"],
             values["horizon"], values["priority"], values["area"], values["notes"],
             json.dumps(values["next_steps"]), json.dumps(values["references"]),
             json.dumps(values["dates"]), position, now, now),
        )
        self._log(cur, item_id, "created", {"fields": [], "changes": {"status": [None, values["status"]]}})
        return self._load(cur, item_id)

    def update_item(self, item_id: str, revision: object, patch: object,
                    request_id: str | None = None, fingerprint: str = "") -> tuple:
        values = normalize_fields(patch, creating=False)

        def apply(cur):
            current = self._guard(cur, item_id, revision)
            # Compare with stored values: derived date fields would make every timed date differ.
            stored = self._load(cur, item_id, derived=False)
            changes, fields = {}, []
            for key, new in values.items():
                old = stored[key]
                if old != new:
                    fields.append(key)
                    if key in _ENUM_FIELDS:
                        changes[key] = [old, new]
            if not fields:
                return 200, {"item": current, "changed": []}
            next_revision = _next_revision(current["revision"])
            sets, params = [], []
            for key in fields:
                column = _JSON_FIELDS.get(key, key)
                value = values[key]
                sets.append(f"{column}=?")
                params.append(json.dumps(value) if key in _JSON_FIELDS else value)
            if "status" in fields:
                sets.append("position=?")
                params.append(self._edge_position(cur, values["status"], top=True))
            now = utc_now()
            sets += ["revision=?", "updated_at=?"]
            params += [next_revision, now, item_id]
            cur.execute(f"UPDATE items SET {', '.join(sets)} WHERE id=?", params)
            detail = {"fields": fields, "changes": changes}
            if "dates" in fields:
                detail["dates"] = _date_changes(current["dates"], values["dates"])
            self._log(cur, item_id, "updated", detail)
            return 200, {"item": self._load(cur, item_id), "changed": fields}

        return self._mutate(request_id, fingerprint, apply)

    def move_item(self, item_id: str, revision: object, status: object, *, after_id=None,
                  before_id=None, place: object = "bottom", request_id: str | None = None,
                  fingerprint: str = "") -> tuple:
        """Place an item in ``status`` immediately after/before an anchor or at an edge.

        Anchors refer to the complete stored order of the target status, so a
        drop computed from a filtered view lands next to the visible neighbour
        it was dropped beside while hidden items keep their relative order.
        """
        if status not in STATUSES:
            raise StoreError(400, "invalid", "Unknown status.", errors=[{"field": "status", "message": "Unknown status."}])
        if after_id is not None and before_id is not None:
            raise StoreError(400, "invalid", "Give either after_id or before_id, not both.")
        if place not in ("top", "bottom"):
            raise StoreError(400, "invalid", "place must be top or bottom.")

        def apply(cur):
            current = self._guard(cur, item_id, revision)
            positions = dict(cur.execute(
                f"SELECT id, position FROM items WHERE status=? {_ORDER}", (status,)))
            ids = list(positions)
            old_index = None
            if status == current["status"]:
                old_index = ids.index(item_id)
                ids.pop(old_index)
            anchor = after_id if after_id is not None else before_id
            if anchor is not None:
                if anchor not in ids:
                    raise StoreError(409, "order_conflict",
                                     "The board changed since it was loaded. Refresh and try again.")
                index = ids.index(anchor) + (1 if after_id is not None else 0)
            else:
                index = 0 if place == "top" else len(ids)
            if index == old_index:
                return 200, {"item": current, "changed": []}
            next_revision = _next_revision(current["revision"])
            ids.insert(index, item_id)
            positions[item_id] = current["position"]
            for i, other in enumerate(ids, start=1):
                position = i * POSITION_STEP
                if positions[other] != position:
                    cur.execute("UPDATE items SET position=? WHERE id=?", (position, other))
            now = utc_now()
            cur.execute("UPDATE items SET status=?, revision=?, updated_at=? WHERE id=?",
                        (status, next_revision, now, item_id))
            if status != current["status"]:
                self._log(cur, item_id, "moved", {"fields": ["status"],
                                                   "changes": {"status": [current["status"], status]}})
            else:
                self._log(cur, item_id, "reordered", {"fields": ["position"], "changes": {}})
            return 200, {"item": self._load(cur, item_id), "changed": ["status", "position"]}

        return self._mutate(request_id, fingerprint, apply)

    def set_archived(self, item_id: str, revision: object, archived: bool,
                     request_id: str | None = None, fingerprint: str = "") -> tuple:
        def apply(cur):
            current = self._guard(cur, item_id, revision)
            if bool(current["archived_at"]) == archived:
                return 200, {"item": current, "changed": []}
            next_revision = _next_revision(current["revision"])
            now = utc_now()
            cur.execute("UPDATE items SET archived_at=?, revision=?, updated_at=? WHERE id=?",
                        (now if archived else None, next_revision, now, item_id))
            self._log(cur, item_id, "archived" if archived else "restored", {"fields": ["archived"], "changes": {}})
            return 200, {"item": self._load(cur, item_id), "changed": ["archived"]}

        return self._mutate(request_id, fingerprint, apply)

    def mark_reviewed(self, item_id: str, revision: object, request_id: str | None = None,
                      fingerprint: str = "") -> tuple:
        def apply(cur):
            current = self._guard(cur, item_id, revision)
            next_revision = _next_revision(current["revision"])
            now = utc_now()
            cur.execute("UPDATE items SET reviewed_at=?, revision=? WHERE id=?", (now, next_revision, item_id))
            self._log(cur, item_id, "reviewed", {"fields": [], "changes": {}})
            return 200, {"item": self._load(cur, item_id), "changed": ["reviewed_at"]}

        return self._mutate(request_id, fingerprint, apply)

    def update_settings(self, raw: object, request_id: str | None = None, fingerprint: str = "") -> tuple:
        def apply(cur):
            merged = normalize_settings(raw, self._settings(cur))
            for key, value in merged.items():
                cur.execute("INSERT OR REPLACE INTO settings VALUES (?, ?)", (key, json.dumps(value)))
            return 200, {"settings": merged}

        return self._mutate(request_id, fingerprint, apply)

    def load_examples(self, request_id: str | None = None, fingerprint: str = "") -> tuple:
        def apply(cur):
            if cur.execute("SELECT 1 FROM items WHERE is_example=1 LIMIT 1").fetchone():
                raise StoreError(409, "examples_present", "Example items are already loaded.")
            now = utc_now()
            today = _dt.date.today()
            created = 0
            for raw in _examples.build(today):
                values = normalize_fields(raw, creating=True)
                item_id = new_id()
                position = self._edge_position(cur, values["status"], top=False)
                cur.execute(
                    """INSERT INTO items (id, revision, title, kind, status, motivation, horizon,
                       priority, area, notes, next_steps, refs, dates, position, is_example,
                       created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)""",
                    (item_id, 1, values["title"], values["kind"], values["status"], values["motivation"],
                     values["horizon"], values["priority"], values["area"], values["notes"],
                     json.dumps(values["next_steps"]), json.dumps(values["references"]),
                     json.dumps(values["dates"]), position, now, now),
                )
                self._log(cur, item_id, "created", {"fields": [], "changes": {}, "example": True})
                created += 1
            return 201, {"created": created}

        return self._mutate(request_id, fingerprint, apply)

    def remove_examples(self, request_id: str | None = None, fingerprint: str = "") -> tuple:
        def apply(cur):
            ids = [r["id"] for r in cur.execute("SELECT id FROM items WHERE is_example=1")]
            for item_id in ids:
                cur.execute("DELETE FROM history WHERE item_id=?", (item_id,))
            cur.execute("DELETE FROM items WHERE is_example=1")
            return 200, {"removed": len(ids)}

        return self._mutate(request_id, fingerprint, apply)

    # ------------------------------------------------------- export / import

    def export(self) -> dict:
        with self._read_transaction():
            return self._export(self._conn)

    def _export(self, conn) -> dict:
        rows = conn.execute(f"SELECT * FROM items {_ORDER}").fetchall()
        history = conn.execute("SELECT item_id, at, action, detail FROM history ORDER BY id").fetchall()
        return _export_data(
            self._version(conn), self._settings(conn),
            [self._row_to_item(r, derived=False) for r in rows],
            [{"item_id": h["item_id"], "at": h["at"], "action": h["action"],
              "detail": json.loads(h["detail"])} for h in history],
            exported_at=utc_now(),
        )

    def export_markdown(self) -> str:
        data = self.export()
        labels = {"on_hold": "On hold"}
        lines = ["# Planning export", "", f"Exported {data['exported_at']}. Archived items are listed last.", ""]
        live = [i for i in data["items"] if not i["archived_at"]]
        archived = [i for i in data["items"] if i["archived_at"]]
        for status in STATUSES:
            group = [i for i in live if i["status"] == status]
            if not group:
                continue
            lines += [f"## {labels.get(status, status.capitalize())} ({len(group)})", ""]
            for item in group:
                lines += _markdown_item(item)
        if archived:
            lines += [f"## Archived ({len(archived)})", ""]
            for item in archived:
                lines += _markdown_item(item)
        return "\n".join(lines).rstrip() + "\n"

    def preview_import(self, data: object) -> dict:
        items, _history, settings = self._validate_import(data)
        with self._lock:
            existing = {r["id"] for r in self._conn.execute("SELECT id FROM items")}
            current_count = len(existing)
        incoming = {i["id"] for i in items}
        return {
            "valid": True,
            "incoming": len(items),
            "incoming_archived": sum(1 for i in items if i["archived_at"]),
            "current": current_count,
            "new_ids": len(incoming - existing),
            "existing_ids": len(incoming & existing),
            "has_settings": settings is not None,
        }

    def import_data(self, data: object, mode: object, confirm: object = None,
                    request_id: str | None = None, fingerprint: str = "") -> tuple:
        return self._import_data(data, mode, confirm, request_id, fingerprint)

    def _import_data(self, data: object, mode: object, confirm: object,
                     request_id: str | None, fingerprint: str, *, from_backup: bool = False) -> tuple:
        if mode not in ("merge", "replace"):
            raise StoreError(400, "invalid", "mode must be merge or replace.")
        if mode == "replace" and confirm != "replace":
            raise StoreError(400, "confirmation_required",
                             "Replacing all items requires explicit confirmation.")
        if request_id:
            # Retained successful imports can predate the current validation rules.
            with self._lock:
                replay = self._replay(self._conn, request_id, fingerprint, reject_mismatch=False)
                if replay is not None:
                    return replay
        items, history, settings = self._validate_import(data, from_backup=from_backup)
        if mode == "replace":
            history = _retained_import_history(history)
        workspace = "The restored workspace" if from_backup else "The replacement workspace"
        counter_error = f"{workspace} would exhaust a counter. Nothing was replaced."

        def apply(cur):
            backup = None
            if mode == "replace":
                current = self._export(cur)
                backup_data = _encode_backup(current,
                                             "The safety backup would exceed the size limit. Nothing was replaced.")
                # An external replacement reserves one safe counter increment for undo.
                counter_limit = _JS_MAX_SAFE_INTEGER if from_backup else _JS_MAX_SAFE_INTEGER - 1
                version = current["state_version"] + 1
                if version > counter_limit:
                    raise StoreError(500, "backup_failed", counter_error)
                # A surviving id must not return to an older revision, or a writer still
                # holding that revision would pass _guard and overwrite the restored item.
                current_revisions = {item["id"]: item["revision"] for item in current["items"]}
                to_insert = []
                for item in items:
                    previous_revision = current_revisions.get(item["id"])
                    if previous_revision is not None:
                        revision = max(item["revision"], previous_revision) + 1
                        if revision > counter_limit:
                            raise StoreError(500, "backup_failed", counter_error)
                        item = dict(item, revision=revision)
                    to_insert.append(item)
                if from_backup:
                    _renumber_unsafe_positions(to_insert)
                effective_settings = current["settings"] if settings is None else settings
                # The size estimate only needs a timestamp with the width of utc_now().
                projected = _export_data(version, effective_settings, to_insert, history,
                                         exported_at="2000-01-01T00:00:00.000Z")
                _encode_backup(projected,
                               f"{workspace} would exceed the safety backup size limit. Nothing was replaced.")
                backup = self._write_backup(backup_data)
                cur.execute("DELETE FROM history")
                cur.execute("DELETE FROM items")
                if settings is not None:
                    cur.execute("DELETE FROM settings")
                    for key, value in settings.items():
                        cur.execute("INSERT INTO settings VALUES (?, ?)", (key, json.dumps(value)))
            else:
                existing = {r["id"] for r in cur.execute("SELECT id FROM items")}
                to_insert = [i for i in items if i["id"] not in existing]
                counts = Counter(item["status"] for item in to_insert)
                edges = {}
                for item in to_insert:
                    status = item["status"]
                    if status not in edges:
                        edges[status] = self._edge_position(cur, status, top=False, count=counts[status])
                    else:
                        edges[status] += POSITION_STEP
                    item["position"] = edges[status]
            inserted = {i["id"] for i in to_insert}
            for item in to_insert:
                self._insert_full(cur, item)
            for entry in history:
                if entry["item_id"] in inserted:
                    cur.execute("INSERT INTO history (item_id, at, action, detail) VALUES (?,?,?,?)",
                                (entry["item_id"], entry["at"], entry["action"], json.dumps(entry["detail"])))
            if mode == "merge":
                for item_id in {entry["item_id"] for entry in history} & inserted:
                    self._trim_history(cur, item_id)
            return 200, {"mode": mode, "imported": len(to_insert),
                         "skipped": len(items) - len(to_insert), "backup": backup}

        try:
            return self._mutate(request_id, fingerprint, apply)
        except StoreError as exc:
            # The workspace may already be at the limit when _mutate checks it.
            if mode == "replace" and exc.code == "counter_exhausted":
                raise StoreError(500, "backup_failed", counter_error) from exc
            raise

    def list_backups(self) -> list[dict]:
        if not self.backup_dir.is_dir():
            return []
        entries = [e for e in self.backup_dir.iterdir() if BACKUP_RE.fullmatch(e.name) and e.is_file()]
        # Newest first: by timestamp, then by same-second suffix compared as a number.
        entries.sort(key=lambda e: (e.name[:23], int(BACKUP_RE.fullmatch(e.name).group(1) or 0)), reverse=True)
        return [{"name": e.name, "bytes": e.stat().st_size} for e in entries[:50]]

    def restore_backup(self, name: object, confirm: object, request_id: str | None = None,
                       fingerprint: str = "") -> tuple:
        if not isinstance(name, str) or not BACKUP_RE.fullmatch(name):
            raise StoreError(400, "invalid", "Unknown backup name.")
        path = self.backup_dir / name
        if not path.is_file() or path.stat().st_size > MAX_BACKUP_BYTES:
            raise StoreError(404, "not_found", "That backup does not exist.")
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            raise StoreError(422, "invalid_backup", "That backup could not be read.") from None
        # The byte limit bounds local backups, which can hold more items than a single upload.
        return self._import_data(data, "replace", confirm, request_id, fingerprint, from_backup=True)

    # --------------------------------------------------------------- helpers

    def _mutate(self, request_id, fingerprint, apply) -> tuple:
        """Run ``apply`` atomically; returns (status, payload, replayed)."""
        with self._lock:
            cur = self._conn.cursor(factory=_MutationCursor)
            cur.execute("BEGIN IMMEDIATE")
            try:
                # A second connection may have used this request ID before we took the lock.
                replay = self._replay(cur, request_id, fingerprint)
                if replay is not None:
                    self._rollback()
                    return replay
                next_version = _next_state_version(self._version(cur))
                status, payload = apply(cur)
                cur.execute("UPDATE meta SET value=? WHERE key='state_version'", (str(next_version),))
                payload["state_version"] = next_version
                if cur.renumbered_positions:
                    # Clients need to reload the positions of items missing from the response.
                    payload["positions_rebalanced"] = True
                if request_id:
                    cur.execute("INSERT INTO requests VALUES (?,?,?,?,?)",
                                (request_id, fingerprint, status, json.dumps(payload), utc_now()))
                    # Insertion order, not the wall clock, decides which records are oldest:
                    # rowids only grow because only the lowest ones are ever deleted.
                    cutoff = cur.execute("SELECT rowid FROM requests ORDER BY rowid DESC LIMIT 1 OFFSET ?",
                                         (MAX_REMEMBERED_REQUESTS,)).fetchone()
                    if cutoff is not None:
                        evicted = cur.execute(
                            """SELECT MAX(CAST(json_extract(response, '$.state_version') AS INTEGER))
                               FROM requests WHERE rowid <= ?""", (cutoff[0],)).fetchone()[0]
                        if evicted is not None:
                            cur.execute("""UPDATE meta SET value=MAX(CAST(value AS INTEGER), ?)
                                           WHERE key='request_evicted_through_version'""", (evicted,))
                        cur.execute("DELETE FROM requests WHERE rowid <= ?", (cutoff[0],))
                cur.execute("COMMIT")
            except BaseException:
                self._rollback()
                raise
            return status, payload, False

    def _rollback(self) -> None:
        # SQLite may already have rolled back (for example on SQLITE_INTERRUPT or an I/O
        # error); a second ROLLBACK would then replace the original error.
        if self._conn.in_transaction:
            self._conn.execute("ROLLBACK")

    def replay_request(self, request_id, fingerprint, sent_after_version, mode, apply) -> tuple:
        # Lookup reads one snapshot. Resend holds the same lock through apply(),
        # which must be free to start its own BEGIN IMMEDIATE.
        with self._read_transaction() if mode == "lookup" else self._lock:
            if (sent_after_version is not None and
                    (not isinstance(sent_after_version, int) or isinstance(sent_after_version, bool)
                     or not 0 <= sent_after_version <= self._version(self._conn))):
                raise StoreError(400, "invalid", "sent_after_version must name a nonnegative observed version.")
            if mode not in ("lookup", "resend"):
                raise StoreError(400, "invalid", "mode must be lookup or resend.")
            replay = self._replay(self._conn, request_id, fingerprint)
            if replay is not None:
                status, response, _ = replay
                return 200, {"outcome": "replayed", "status": status, "response": response}, True
            floor = self._capabilities(self._conn)["request_retention"]["evicted_through_version"]
            if sent_after_version is None or floor > sent_after_version:
                raise StoreError(409, "replay_indeterminate", "Read back before attempting another change.",
                                 sent_after_version=sent_after_version, evicted_through_version=floor)
            if mode == "lookup":
                return 200, {"outcome": "not_applied"}, False
            status, response, replayed = apply()
            return 200, {"outcome": "replayed" if replayed else "applied_now",
                         "status": status, "response": response}, replayed

    def _replay(self, conn, request_id, fingerprint, *, reject_mismatch: bool = True):
        if not request_id:
            return None
        row = conn.execute("SELECT fingerprint, status, response FROM requests WHERE request_id=?",
                           (request_id,)).fetchone()
        if row is None:
            return None
        if row["fingerprint"] != fingerprint:
            if reject_mismatch:
                raise StoreError(422, "request_id_reused", "This request id was already used for a different change.")
            return None
        return row["status"], json.loads(row["response"]), True

    def _guard(self, cur, item_id: str, revision: object) -> dict:
        if not isinstance(revision, int) or isinstance(revision, bool):
            raise StoreError(400, "invalid", "A numeric base revision is required.")
        row = cur.execute("SELECT * FROM items WHERE id=?", (item_id,)).fetchone()
        if row is None:
            raise StoreError(404, "not_found", "That item does not exist.")
        current = self._row_to_item(row)
        if type(row["revision"]) is not int or row["revision"] != revision:
            raise StoreError(409, "revision_conflict",
                             "This item changed since you loaded it.", current=current)
        return current

    def _load(self, cur, item_id: str, derived: bool = True) -> dict:
        return self._row_to_item(cur.execute("SELECT * FROM items WHERE id=?", (item_id,)).fetchone(), derived)

    def _edge_position(self, cur: _MutationCursor, status: str, *, top: bool, count: int = 1) -> int:
        fn = "MIN" if top else "MAX"
        position = cur.execute(f"SELECT {fn}(position) FROM items WHERE status=?", (status,)).fetchone()[0]
        if position is None:
            return POSITION_STEP
        span = count * POSITION_STEP
        if top and _JS_MIN_SAFE_INTEGER <= position - span and position <= _JS_MAX_SAFE_INTEGER:
            return position - POSITION_STEP
        if not top and _JS_MIN_SAFE_INTEGER <= position and position + span <= _JS_MAX_SAFE_INTEGER:
            return position + POSITION_STEP

        ids = [row["id"] for row in cur.execute(f"SELECT id FROM items WHERE status=? {_ORDER}", (status,))]
        first = count + 1 if top else 1
        for index, item_id in enumerate(ids, start=first):
            cur.execute("UPDATE items SET position=? WHERE id=?", (index * POSITION_STEP, item_id))
        cur.renumbered_positions = True
        return (count if top else len(ids) + 1) * POSITION_STEP

    def _log(self, cur, item_id: str, action: str, detail: dict) -> None:
        cur.execute("INSERT INTO history (item_id, at, action, detail) VALUES (?,?,?,?)",
                    (item_id, utc_now(), action, json.dumps(detail)))
        self._trim_history(cur, item_id)

    @staticmethod
    def _trim_history(cur, item_id: str) -> None:
        cur.execute(
            """DELETE FROM history WHERE item_id=? AND id NOT IN
               (SELECT id FROM history WHERE item_id=? ORDER BY id DESC LIMIT ?)""",
            (item_id, item_id, MAX_HISTORY_PER_ITEM))

    @staticmethod
    def _version(conn) -> int:
        return int(conn.execute("SELECT value FROM meta WHERE key='state_version'").fetchone()[0])

    @staticmethod
    def _settings(conn) -> dict:
        out = dict(DEFAULT_SETTINGS)
        for row in conn.execute("SELECT key, value FROM settings"):
            if row[0] in out:
                out[row[0]] = json.loads(row[1])
        return out

    @staticmethod
    def _row_to_item(row, derived: bool = True) -> dict:
        dates = json.loads(row["dates"])
        return {
            "id": row["id"],
            "revision": row["revision"],
            "title": row["title"],
            "kind": row["kind"],
            "status": row["status"],
            "motivation": row["motivation"],
            "horizon": row["horizon"],
            "priority": row["priority"],
            "area": row["area"],
            "notes": row["notes"],
            "next_steps": json.loads(row["next_steps"]),
            "references": json.loads(row["refs"]),
            "dates": [with_derived(d) for d in dates] if derived else dates,
            "position": row["position"],
            "is_example": bool(row["is_example"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "archived_at": row["archived_at"],
            "reviewed_at": row["reviewed_at"],
        }

    def _insert_full(self, cur, item: dict) -> None:
        cur.execute(
            """INSERT INTO items (id, revision, title, kind, status, motivation, horizon, priority,
               area, notes, next_steps, refs, dates, position, is_example, created_at, updated_at,
               archived_at, reviewed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (item["id"], item["revision"], item["title"], item["kind"], item["status"],
             item["motivation"], item["horizon"], item["priority"], item["area"], item["notes"],
             json.dumps(item["next_steps"]), json.dumps(item["references"]), json.dumps(item["dates"]),
             item["position"], int(item["is_example"]), item["created_at"], item["updated_at"],
             item["archived_at"], item["reviewed_at"]),
        )

    def _validate_import(self, data: object, *, from_backup: bool = False) -> tuple[list, list, dict | None]:
        """Validate a whole export before anything is written."""
        if not isinstance(data, dict):
            raise StoreError(422, "invalid_import", "The file is not a planning export.")
        if data.get("format") != EXPORT_FORMAT or data.get("version") != EXPORT_VERSION:
            raise StoreError(422, "invalid_import",
                             f"Expected a {EXPORT_FORMAT} version {EXPORT_VERSION} file.")
        raw_items = data.get("items")
        if not isinstance(raw_items, list):
            raise StoreError(422, "invalid_import", "The export has no item list.")
        if not from_backup and len(raw_items) > MAX_IMPORT_ITEMS:
            raise StoreError(422, "invalid_import", f"Imports are limited to {MAX_IMPORT_ITEMS} items.")
        # Backups may carry legacy SQLite positions, which are renumbered on restore.
        min_position = _SQLITE_MIN_INTEGER if from_backup else _JS_MIN_SAFE_INTEGER
        max_position = _SQLITE_MAX_INTEGER if from_backup else _JS_MAX_SAFE_INTEGER
        problems, items, seen = [], [], set()
        meta_keys = {"id", "revision", "position", "is_example", "created_at", "updated_at",
                     "archived_at", "reviewed_at"}
        for index, raw in enumerate(raw_items):
            if len(problems) >= 20:
                break
            label = f"Item {index + 1}"
            if not isinstance(raw, dict):
                problems.append(f"{label}: not an object.")
                continue
            unknown = set(raw) - meta_keys - set(EDITABLE_FIELDS)
            if unknown:
                problems.append(f"{label}: unknown field(s) {', '.join(shown_key(k) for k in sorted(unknown))}.")
                continue
            try:
                values = normalize_fields({k: raw[k] for k in EDITABLE_FIELDS if k in raw}, creating=True)
            except ValidationError as exc:
                problems.append(f"{label}: {exc}")
                continue
            item_id = raw.get("id")
            if not is_item_id(item_id) or item_id in seen:
                problems.append(f"{label}: missing, malformed or duplicate id.")
                continue
            revision, position = raw.get("revision"), raw.get("position")
            if (not isinstance(revision, int) or isinstance(revision, bool)
                    or not 1 <= revision <= _JS_MAX_SAFE_INTEGER
                    or not isinstance(position, int) or isinstance(position, bool)
                    or not min_position <= position <= max_position):
                problems.append(f"{label}: revision/position must be whole numbers.")
                continue
            if not all(is_timestamp(raw.get(k)) for k in ("created_at", "updated_at")):
                problems.append(f"{label}: created_at/updated_at must be UTC timestamps.")
                continue
            if any(raw.get(k) is not None and not is_timestamp(raw.get(k)) for k in ("archived_at", "reviewed_at")):
                problems.append(f"{label}: archived_at/reviewed_at must be UTC timestamps or null.")
                continue
            if not isinstance(raw.get("is_example", False), bool):
                problems.append(f"{label}: is_example must be true or false.")
                continue
            seen.add(item_id)
            values.update(id=item_id, revision=revision, position=position,
                          is_example=raw.get("is_example", False), created_at=raw["created_at"],
                          updated_at=raw["updated_at"], archived_at=raw.get("archived_at"),
                          reviewed_at=raw.get("reviewed_at"))
            items.append(values)
        history = []
        raw_history = data.get("history", [])
        if not isinstance(raw_history, list):
            problems.append("history must be a list.")
        else:
            for index, entry in enumerate(raw_history):
                if (not isinstance(entry, dict) or not is_item_id(entry.get("item_id"))
                        or entry["item_id"] not in seen
                        or entry.get("action") not in HISTORY_ACTIONS
                        or not is_timestamp(entry.get("at")) or not isinstance(entry.get("detail"), dict)
                        or not _strict_json(entry["detail"])):
                    problems.append(f"History entry {index + 1} is malformed.")
                    break
                history.append({k: entry[k] for k in ("item_id", "at", "action", "detail")})
        settings = None
        if data.get("settings") is not None:
            try:
                settings = normalize_settings(data["settings"], dict(DEFAULT_SETTINGS))
            except ValidationError as exc:
                problems.append(f"settings: {exc}")
        if problems:
            raise StoreError(422, "invalid_import", "The file failed validation; nothing was changed.",
                             problems=problems[:20])
        return items, history, settings

    def _write_backup(self, data: bytes) -> str:
        self.backup_dir.mkdir(mode=0o700, exist_ok=True)
        stamp = _dt.datetime.now(_dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        name = f"backup-{stamp}.json"
        suffix = 1
        while (self.backup_dir / name).exists():
            name = f"backup-{stamp}-{suffix}.json"
            suffix += 1
        final = self.backup_dir / name
        temp = self.backup_dir / f".{name}.partial"
        try:
            temp.unlink(missing_ok=True)
            with open(os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as handle:
                handle.write(data)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(temp, final)
            dir_fd = os.open(self.backup_dir, os.O_RDONLY)
            try:
                os.fsync(dir_fd)
            finally:
                os.close(dir_fd)
        except OSError as exc:
            if temp.exists():
                temp.unlink()
            raise StoreError(500, "backup_failed",
                             "Could not write a safety backup; nothing was replaced.") from exc
        return name


def _date_changes(old: list, new: list) -> list[str]:
    old_by_id = {d["id"]: d for d in old}
    new_by_id = {d["id"]: d for d in new}
    out = []

    def strip(d):
        return {k: d.get(k) for k in ("kind", "precision", "value", "time", "end_time", "tz", "note")}

    for entry in new:
        before = old_by_id.get(entry["id"])
        if before is None:
            out.append(f"added {describe_date(entry)}")
        elif strip(before) != strip(entry):
            out.append(f"{describe_date(before)} → {describe_date(entry)}")
    for entry in old:
        if entry["id"] not in new_by_id:
            out.append(f"removed {describe_date(entry)}")
    return out[:10]


def _markdown_item(item: dict) -> list[str]:
    facts = [item["kind"]]
    for key in ("motivation", "horizon", "priority", "area"):
        if item.get(key):
            facts.append(f"{key}: {item[key]}")
    if item["is_example"]:
        facts.append("example item")
    lines = [f"### {item['title']}", "", "- " + " · ".join(facts)]
    for entry in item["dates"]:
        lines.append(f"- {describe_date(entry)}" + (f" — {entry['note']}" if entry.get("note") else ""))
    for step in item["next_steps"]:
        lines.append(f"- [{'x' if step['done'] else ' '}] {step['text']}")
    for ref in item["references"]:
        lines.append(f"- {ref['kind']}: {ref['label']}" + (f" <{ref['url']}>" if ref.get("url") else ""))
    if item["notes"].strip():
        lines += ["", item["notes"].strip()]
    lines.append("")
    return lines
