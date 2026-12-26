"""Store behaviour: validation, typed dates, ordering, revisions, idempotency,
archive, persistence, export/import/restore and example data."""

from __future__ import annotations

import json
import os
import sqlite3
import stat
import unittest
from unittest.mock import patch

from support import StoreTestCase

from planning.server import PlanningApp
from planning.store import MAX_HISTORY_PER_ITEM, POSITION_STEP, Store, StoreError, _MutationCursor
from planning.validation import ValidationError


class ConsistentReads(StoreTestCase):
    def read_across_commit(self, read):
        writer = Store(self.db_path)
        self.addCleanup(writer.close)
        writer.create_item({"title": "First"}, request_id="first-request")
        selects = 0

        def interleave(sql):
            nonlocal selects
            if sql.startswith("SELECT"):
                selects += 1
                if selects == 2:
                    writer.create_item({"title": "Second"}, request_id="second-request")

        self.store._conn.set_trace_callback(interleave)
        try:
            result = read()
        finally:
            self.store._conn.set_trace_callback(None)
        self.assertEqual(self.store.version(), 2)
        return result

    def test_snapshot_keeps_items_and_version_together(self):
        snapshot = self.read_across_commit(self.store.snapshot)
        self.assertEqual([item["title"] for item in snapshot["items"]], ["First"])
        self.assertEqual(snapshot["state_version"], 1)
        self.assertEqual(len(self.store.snapshot()["items"]), 2)

    def test_export_does_not_include_history_for_later_items(self):
        data = self.read_across_commit(self.store.export)
        self.assertTrue(self.store.preview_import(data)["valid"])
        self.assertEqual((data["state_version"], len(data["items"]), len(data["history"])), (1, 1, 1))
        target = Store(self.db_path.with_name("import.sqlite3"))
        self.addCleanup(target.close)
        self.assertEqual(target.import_data(data, "merge")[1]["imported"], 1)

    def test_api_version_keeps_retention_floor_with_version(self):
        with patch("planning.store.MAX_REMEMBERED_REQUESTS", 1):
            result = self.read_across_commit(self.store.api_version)
            self.assertEqual(result["state_version"], 1)
            self.assertEqual(result["request_retention"]["evicted_through_version"], 0)
            self.assertEqual(self.store.api_version()["request_retention"]["evicted_through_version"], 1)

    def test_read_error_releases_own_transaction_only(self):
        with patch.object(self.store, "_settings", side_effect=RuntimeError("read failed")):
            with self.assertRaisesRegex(RuntimeError, "read failed"):
                self.store.snapshot()
        self.assertFalse(self.store._conn.in_transaction)
        self.store._conn.execute("BEGIN IMMEDIATE")
        try:
            self.store.export()
            self.assertTrue(self.store._conn.in_transaction)
        finally:
            self.store._conn.rollback()


class CreateAndValidate(StoreTestCase):
    def test_new_store_is_empty_without_examples(self):
        snap = self.store.snapshot()
        self.assertEqual(snap["items"], [])
        self.assertEqual(snap["settings"]["default_tz"], "America/New_York")

    def test_title_only_capture_gets_safe_defaults(self):
        item = self.create(title="  Learn   piano ")
        self.assertEqual(item["title"], "Learn piano")
        self.assertEqual((item["status"], item["kind"], item["revision"]), ("inbox", "idea", 1))
        self.assertIsNone(item["motivation"])
        self.assertEqual(item["dates"], [])
        self.assertFalse(item["is_example"])

    def test_rejects_bad_fields_without_writing(self):
        bad = [
            {"title": ""},
            {"title": "x", "status": "launched"},
            {"title": "x", "motivation": "must"},
            {"title": "x", "unknown": 1},
            {"title": "a\x07b"},
            {"title": "x", "references": [{"label": "bad", "url": "javascript:alert(1)"}]},
            {"title": "x", "references": [{"label": "bad", "url": "file:///etc/passwd"}]},
            {"title": "x", "notes": "y" * 20001},
            {"title": "x", "next_steps": [{"text": ""}]},
        ]
        for fields in bad:
            with self.subTest(fields=str(fields)[:60]):
                with self.assertRaises(ValidationError):
                    self.store.create_item(fields)
        self.assertEqual(self.store.snapshot()["items"], [])

    def test_reference_label_defaults_to_url(self):
        item = self.create(references=[{"kind": "doc", "url": "https://example.com/a"}])
        self.assertEqual(item["references"][0]["label"], "https://example.com/a")


class BatchCreate(StoreTestCase):
    def test_order_history_and_one_transaction(self):
        self.create(title="old", status="next")
        before = self.store.version()
        statements = []
        self.store._conn.set_trace_callback(statements.append)
        status, result, replayed = self.store.create_batch({"items": [
            {"title": "A", "status": "next"}, {"title": "B"}, {"title": "C", "status": "next"}]},
            "batch-0001", "bytes")
        self.store._conn.set_trace_callback(None)
        self.assertEqual((status, replayed, result["state_version"]), (201, False, before + 1))
        self.assertNotIn("positions_rebalanced", result)
        self.assertEqual([i["title"] for i in result["items"]], ["A", "B", "C"])
        self.assertEqual(self.column("next"), ["A", "C", "old"])
        self.assertEqual(statements.count("BEGIN IMMEDIATE"), 1)
        self.assertEqual(statements.count("COMMIT"), 1)
        for item in result["items"]:
            self.assertEqual([h["action"] for h in self.store.history(item["id"])], ["created"])
        self.reopen()
        self.assertEqual(self.column("next"), ["A", "C", "old"])

    def test_aggregate_validation_before_transaction_and_dry_run_no_effect(self):
        before = self.store._conn.total_changes
        with patch.object(self.store, "_mutate", side_effect=AssertionError("must not transact")):
            with self.assertRaises(ValidationError) as caught:
                self.store.create_batch({"items": [{"title": ""}, {"title": "X", "status": "bad"},
                    {"title": "D", "dates": [{"kind": "target", "precision": "day", "value": "bad"}]}]})
            self.assertEqual({e["field"] for e in caught.exception.errors},
                             {"items[0].title", "items[1].status", "items[2].dates.value"})
            status, result, replayed = self.store.create_batch(
                {"items": [{"title": "Valid"}], "dry_run": True}, "batch-0001", "dry")
        self.assertEqual((status, result, replayed),
                         (200, {"valid": True, "count": 1, "dry_run": True, "state_version": 0}, False))
        self.assertEqual(self.store._conn.total_changes, before)
        self.assertEqual(self.store.version(), 0)
        self.assertEqual(self.store._conn.execute("SELECT COUNT(*) FROM requests").fetchone()[0], 0)
        self.assertEqual(self.store.create_batch({"items": [{"title": "Valid"}]}, "batch-0001", "commit")[0], 201)

    def test_insert_failure_rolls_back_everything(self):
        before = self.store.version()
        original = self.store._log
        count = 0
        def fail_second(*args):
            nonlocal count
            count += 1
            if count == 2:
                raise RuntimeError("synthetic insert failure")
            return original(*args)
        with patch.object(self.store, "_log", side_effect=fail_second):
            with self.assertRaisesRegex(RuntimeError, "synthetic"):
                self.store.create_batch({"items": [{"title": "A"}, {"title": "B"}]}, "batch-0001", "bytes")
        self.assertEqual(self.store.version(), before)
        for table in ("items", "history", "requests"):
            self.assertEqual(self.store._conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0], 0)


class RetentionReplay(StoreTestCase):
    def floor(self):
        return self.store.api_version()["request_retention"]["evicted_through_version"]

    def test_missing_resend_replay_and_changed_fingerprint(self):
        apply = lambda: self.store.create_item({"title": "Once"}, "request-01", "bytes")
        self.assertEqual(self.store.replay_request("request-01", "bytes", 0, "lookup", apply)[1],
                         {"outcome": "not_applied"})
        first = self.store.replay_request("request-01", "bytes", 0, "resend", apply)
        self.assertEqual(first[1]["outcome"], "applied_now")
        again = self.store.replay_request("request-01", "bytes", 0, "resend", apply)
        self.assertEqual((again[1]["outcome"], again[2]), ("replayed", True))
        self.assertEqual(first[1]["response"], again[1]["response"])
        self.assertEqual((len(self.store.snapshot()["items"]), self.store.version()), (1, 1))
        with self.assertRaises(StoreError) as caught:
            self.store.replay_request("request-01", "changed", 0, "resend", apply)
        self.assertEqual((caught.exception.status, caught.exception.code), (422, "request_id_reused"))

    def test_eviction_floor_and_indeterminate_do_not_write(self):
        with patch("planning.store.MAX_REMEMBERED_REQUESTS", 3):
            for i in range(6):
                self.store.create_item({"title": str(i)}, f"request-{i}", str(i))
            self.assertEqual(self.floor(), 3)
            before = self.store._conn.total_changes
            with self.assertRaises(StoreError) as caught:
                self.store.replay_request("request-0", "0", 0, "resend", lambda: self.fail("unsafe apply"))
            self.assertEqual((caught.exception.status, caught.exception.code), (409, "replay_indeterminate"))
            self.assertEqual(self.store._conn.total_changes, before)
            self.assertEqual(self.store.version(), 6)
            self.assertEqual(len(self.store.snapshot()["items"]), 6)
            self.assertEqual(self.store.replay_request("new-request", "new", 3, "lookup", None)[1],
                             {"outcome": "not_applied"})
            self.reopen()
            self.assertEqual(self.floor(), 3)

    def test_newest_request_is_retained_when_the_clock_steps_back(self):
        stamps = iter(f"2026-01-01T00:00:{59 - i:02d}.000Z" for i in range(100))
        with patch("planning.store.MAX_REMEMBERED_REQUESTS", 3), \
                patch("planning.store.utc_now", lambda: next(stamps)):
            for i in range(4):
                self.store.create_item({"title": str(i)}, f"request-{i}", str(i))
            _, _, replayed = self.store.create_item({"title": "3"}, "request-3", "3")
        self.assertTrue(replayed)
        self.assertEqual(len(self.store.snapshot()["items"]), 4)
        self.assertEqual(self.floor(), 1)

    def test_upgrade_initialization_and_import_preserve_floor(self):
        with patch("planning.store.MAX_REMEMBERED_REQUESTS", 3):
            self.create()
            self.store._conn.execute("DELETE FROM meta WHERE key='request_evicted_through_version'")
            self.reopen()
            self.assertEqual(self.floor(), 0)
            for i in range(3):
                self.store.create_item({"title": str(i)}, f"request-{i}", str(i))
            self.store._conn.execute("DELETE FROM meta WHERE key='request_evicted_through_version'")
            self.reopen()
            self.assertEqual(self.floor(), 4)
            before = self.store.version()
            _, imported, _ = self.store.import_data(self.store.export(), "replace", "replace")
            self.assertEqual(self.floor(), 4)
            self.assertEqual(self.store._conn.execute("SELECT COUNT(*) FROM requests").fetchone()[0], 3)
            self.store.restore_backup(imported["backup"], "replace")
            self.assertEqual(self.floor(), 4)
            self.assertEqual(self.store.version(), before + 2)

    def test_invalid_or_missing_baseline_and_failed_apply(self):
        for version in (-1, True, 1, "0"):
            with self.subTest(version=version), self.assertRaises(StoreError) as caught:
                self.store.replay_request("request-01", "bytes", version, "resend", None)
            self.assertEqual(caught.exception.status, 400)
        with self.assertRaises(StoreError) as caught:
            self.store.replay_request("request-01", "bytes", None, "resend", None)
        self.assertEqual(caught.exception.code, "replay_indeterminate")
        with self.assertRaises(ValidationError):
            self.store.replay_request("request-01", "bytes", 0, "resend",
                                     lambda: self.store.create_item({"title": ""}, "request-01", "bytes"))
        self.assertEqual(self.store.version(), 0)


class TypedDates(StoreTestCase):
    def dates(self, *entries):
        return self.create(dates=list(entries))["dates"]

    def test_each_precision_keeps_its_meaning(self):
        got = self.dates(
            {"kind": "deadline", "precision": "day", "value": "2026-11-14"},
            {"kind": "target", "precision": "week", "value": "2026-W53"},
            {"kind": "target", "precision": "month", "value": "2026-11"},
            {"kind": "start", "precision": "quarter", "value": "2027-Q2"},
            {"kind": "target", "precision": "year", "value": "2029"},
        )
        self.assertEqual([d["value"] for d in got], ["2026-11-14", "2026-W53", "2026-11", "2027-Q2", "2029"])
        self.assertTrue(all(d["time"] is None and d["tz"] is None for d in got))

    def test_invalid_dates_rejected(self):
        bad = [
            {"kind": "target", "precision": "day", "value": "2026-02-30"},
            {"kind": "target", "precision": "week", "value": "2025-W53"},
            {"kind": "target", "precision": "month", "value": "2026-13"},
            {"kind": "target", "precision": "quarter", "value": "2026-Q5"},
            {"kind": "due", "precision": "day", "value": "2026-01-01"},
            {"kind": "event", "precision": "month", "value": "2026-11", "time": "09:00", "tz": "UTC"},
            {"kind": "event", "precision": "day", "value": "2026-11-14", "time": "09:00"},
            {"kind": "event", "precision": "day", "value": "2026-11-14", "time": "09:00", "tz": "Mars/Base"},
            {"kind": "event", "precision": "day", "value": "2026-11-14", "time": "10:00", "end_time": "09:00", "tz": "UTC"},
            # 02:30 does not exist when New York springs forward.
            {"kind": "event", "precision": "day", "value": "2027-03-14", "time": "02:30", "tz": "America/New_York"},
        ]
        for entry in bad:
            with self.subTest(entry=entry):
                with self.assertRaises(ValidationError):
                    self.store.create_item({"title": "x", "dates": [entry]})

    def test_timed_event_derives_instant_and_zone_abbreviation(self):
        winter, summer = self.dates(
            {"kind": "event", "precision": "day", "value": "2026-11-14", "time": "09:30", "end_time": "10:15",
             "tz": "America/New_York"},
            {"kind": "event", "precision": "day", "value": "2026-07-01", "time": "09:30", "tz": "America/New_York"},
        )
        self.assertEqual((winter["instant"], winter["tz_abbr"], winter["end_instant"]),
                         ("2026-11-14T14:30:00Z", "EST", "2026-11-14T15:15:00Z"))
        self.assertEqual((summer["instant"], summer["tz_abbr"]), ("2026-07-01T13:30:00Z", "EDT"))

    def test_zone_without_time_is_dropped(self):
        (entry,) = self.dates({"kind": "target", "precision": "day", "value": "2026-11-14", "tz": "UTC"})
        self.assertIsNone(entry["tz"])

    def test_reschedule_preserves_kind_time_zone_note_and_id(self):
        item = self.create(dates=[{"kind": "event", "precision": "day", "value": "2026-11-14", "time": "09:30",
                                   "tz": "America/New_York", "note": "dentist"}])
        entry = {k: v for k, v in item["dates"][0].items() if k not in ("instant", "end_instant", "tz_abbr")}
        moved = dict(entry, value="2026-11-16")
        _, payload, _ = self.store.update_item(item["id"], item["revision"], {"dates": [moved]})
        (after,) = payload["item"]["dates"]
        self.assertEqual({k: after[k] for k in ("id", "kind", "time", "tz", "note", "value")},
                         {"id": entry["id"], "kind": "event", "time": "09:30", "tz": "America/New_York",
                          "note": "dentist", "value": "2026-11-16"})
        history = self.store.history(item["id"])
        self.assertIn("→", history[0]["detail"]["dates"][0])


class RevisionsAndIdempotency(StoreTestCase):
    def test_stale_revision_is_rejected_with_current_item(self):
        item = self.create(title="A")
        self.store.update_item(item["id"], 1, {"notes": "first"})
        with self.assertRaises(StoreError) as caught:
            self.store.update_item(item["id"], 1, {"notes": "second"})
        self.assertEqual(caught.exception.status, 409)
        self.assertEqual(caught.exception.extra["current"]["notes"], "first")

    def test_legacy_real_revision_conflicts_even_with_equal_integer(self):
        item = self.create()
        overflowed = 2**63
        self.store._conn.execute("UPDATE items SET revision=? WHERE id=?", (float(overflowed), item["id"]))

        with self.assertRaises(StoreError) as caught:
            self.store.update_item(item["id"], overflowed, {"title": item["title"]})

        self.assertEqual((caught.exception.status, caught.exception.code), (409, "revision_conflict"))

    def test_noop_update_keeps_revision(self):
        item = self.create(title="A", horizon="soon")
        _, payload, _ = self.store.update_item(item["id"], 1, {"horizon": "soon"})
        self.assertEqual((payload["item"]["revision"], payload["changed"]), (1, []))

    def test_resending_unchanged_timed_dates_keeps_revision(self):
        item = self.create(dates=[{"kind": "event", "precision": "day", "value": "2026-11-14",
                                   "time": "09:30", "tz": "America/New_York"}])
        dates = [{k: v for k, v in d.items() if k not in ("instant", "end_instant", "tz_abbr")}
                 for d in item["dates"]]
        _, payload, _ = self.store.update_item(item["id"], 1, {"dates": dates})
        self.assertEqual((payload["item"]["revision"], payload["changed"]), (1, []))
        self.assertEqual(payload["item"]["dates"], item["dates"])
        self.assertEqual([h["action"] for h in self.store.history(item["id"])], ["created"])

    def test_missing_or_bool_revision_rejected(self):
        item = self.create()
        for revision in (None, True, "1"):
            with self.subTest(revision=revision), self.assertRaises(StoreError):
                self.store.update_item(item["id"], revision, {"title": "B"})

    def test_replayed_request_is_applied_once(self):
        first = self.store.create_item({"title": "Once"}, request_id="req-abcdef12", fingerprint="fp1")
        again = self.store.create_item({"title": "Once"}, request_id="req-abcdef12", fingerprint="fp1")
        self.assertEqual(first[1]["item"]["id"], again[1]["item"]["id"])
        self.assertTrue(again[2])
        self.assertEqual(len(self.store.snapshot()["items"]), 1)
        with self.assertRaises(StoreError) as caught:
            self.store.create_item({"title": "Other"}, request_id="req-abcdef12", fingerprint="fp2")
        self.assertEqual(caught.exception.status, 422)

    def test_auto_rolled_back_failure_keeps_original_error(self):
        conn = self.store._conn
        conn.create_function("halt", 0, lambda: (conn.interrupt(), 1)[1])

        def apply(cur):
            cur.execute("UPDATE meta SET value=value WHERE halt()")
            return 200, {}

        with self.assertRaisesRegex(sqlite3.OperationalError, "interrupted"):
            self.store._mutate("req-halted01", "f", apply)
        self.assertFalse(conn.in_transaction)
        self.assertEqual(self.store.version(), 0)
        self.create()
        self.assertEqual(self.store.version(), 1)

    def test_failed_mutation_is_not_remembered(self):
        item = self.create()
        with self.assertRaises(StoreError):
            self.store.update_item(item["id"], 99, {"title": "B"}, request_id="req-retry001", fingerprint="f")
        _, payload, replayed = self.store.update_item(item["id"], 1, {"title": "B"}, request_id="req-retry001", fingerprint="f")
        self.assertFalse(replayed)
        self.assertEqual(payload["item"]["title"], "B")

    def test_state_version_advances_per_mutation(self):
        v0 = self.store.version()
        self.create()
        self.assertEqual(self.store.version(), v0 + 1)

    def test_exhausted_state_version_is_preserved_as_decimal_text(self):
        item = self.create()
        item_id = item["id"]
        conn = self.store._conn
        max_version = 2**53 - 1
        conn.execute("UPDATE meta SET value=? WHERE key='state_version'", (str(max_version - 1),))

        status, last, _ = self.store.update_item(item_id, item["revision"], {"title": "Final edit"})
        self.assertEqual((status, last["state_version"]), (200, max_version))

        for title in ("Rejected edit", "Final edit"):
            with self.subTest(title=title):
                with self.assertRaises(StoreError) as caught:
                    self.store.update_item(item_id, last["item"]["revision"], {"title": title})

                self.assertEqual((caught.exception.status, caught.exception.code), (500, "counter_exhausted"))
                stored = conn.execute("SELECT value, typeof(value) FROM meta WHERE key='state_version'").fetchone()
                self.assertEqual(tuple(stored), (str(max_version), "text"))
                self.assertEqual(self.store.get_item(item_id), last["item"])


class Ordering(StoreTestCase):
    def setUp(self):
        super().setUp()
        # New items go to the top, so create in reverse to read A, B, C, D.
        self.ids = {}
        for title in "DCBA":
            self.ids[title] = self.create(title=title, status="next")["id"]

    def move(self, title, status, **anchors):
        item = self.store.get_item(self.ids[title])
        return self.store.move_item(item["id"], item["revision"], status, **anchors)

    def test_new_items_land_on_top(self):
        self.assertEqual(self.column("next"), ["A", "B", "C", "D"])

    def test_reorder_within_column(self):
        self.move("D", "next", after_id=self.ids["A"])
        self.assertEqual(self.column("next"), ["A", "D", "B", "C"])
        self.move("A", "next", place="bottom")
        self.assertEqual(self.column("next"), ["D", "B", "C", "A"])
        self.move("A", "next", before_id=self.ids["D"])
        self.assertEqual(self.column("next"), ["A", "D", "B", "C"])

    def test_tail_swap_updates_only_two_positions(self):
        for start in range(0, 200, 50):
            self.store.create_batch({"items": [{"title": str(i)} for i in range(start, start + 50)]})
        # Moving the top card to the bottom normalizes the whole column.
        first = next(item for item in self.store.snapshot()["items"] if item["status"] == "inbox")
        self.store.move_item(first["id"], first["revision"], "inbox", place="bottom")
        cards = [item for item in self.store.snapshot()["items"] if item["status"] == "inbox"]
        self.assertEqual([item["position"] for item in cards], [i * POSITION_STEP for i in range(1, 201)])
        last = cards[-1]
        statements = []
        self.store._conn.set_trace_callback(statements.append)
        try:
            self.store.move_item(last["id"], last["revision"], "inbox", before_id=cards[-2]["id"])
        finally:
            self.store._conn.set_trace_callback(None)
        self.reopen()
        cards[-2], cards[-1] = cards[-1], cards[-2]
        self.assertEqual(self.column("inbox"), [item["title"] for item in cards])
        self.assertEqual(self.store.history(last["id"])[0]["action"], "reordered")
        self.assertEqual(sum(sql.startswith("UPDATE items SET position=") for sql in statements), 2)

    def test_move_across_columns_with_anchor(self):
        x = self.create(title="X", status="active")
        statements = []
        self.store._conn.set_trace_callback(statements.append)
        try:
            _, payload, _ = self.store.move_item(x["id"], x["revision"], "next", after_id=self.ids["B"])
        finally:
            self.store._conn.set_trace_callback(None)
        self.assertEqual(sum("ORDER BY position" in sql for sql in statements), 1)
        self.assertEqual(payload["item"]["status"], "next")
        self.assertEqual(payload["item"]["revision"], 2)
        self.assertEqual(self.column("next"), ["A", "B", "X", "C", "D"])
        self.assertEqual(self.store.history(x["id"])[0]["action"], "moved")

    def test_filtered_drop_lands_beside_visible_neighbour(self):
        # A filter hides B and C; the owner drops X between visible A and D.
        x = self.create(title="X", status="inbox")
        self.store.move_item(x["id"], 1, "next", after_id=self.ids["A"])
        self.assertEqual(self.column("next"), ["A", "X", "B", "C", "D"])
        # Dropping at the top of a filtered view anchors before the first visible card.
        y = self.create(title="Y", status="inbox")
        self.store.move_item(y["id"], 1, "next", before_id=self.ids["C"])
        self.assertEqual(self.column("next"), ["A", "X", "B", "Y", "C", "D"])

    def test_stale_anchor_is_an_order_conflict(self):
        other = self.create(title="Z", status="done")
        with self.assertRaises(StoreError) as caught:
            self.move("A", "next", after_id=other["id"])
        self.assertEqual((caught.exception.status, caught.exception.code), (409, "order_conflict"))
        self.assertEqual(self.column("next"), ["A", "B", "C", "D"])

    def test_moving_to_same_place_does_not_bump_revision(self):
        positions = [i["position"] for i in self.store.snapshot()["items"]]
        _, payload, _ = self.move("B", "next", after_id=self.ids["A"])
        self.assertEqual(payload["item"]["revision"], 1)
        self.assertEqual([i["position"] for i in self.store.snapshot()["items"]], positions)

    def test_status_change_through_patch_goes_to_top(self):
        x = self.create(title="X", status="inbox")
        self.store.update_item(x["id"], 1, {"status": "next"})
        self.assertEqual(self.column("next")[0], "X")


class ArchiveAndPersistence(StoreTestCase):
    def test_archive_restore_keeps_status_and_order(self):
        a = self.create(title="A", status="active")
        self.create(title="B", status="active")
        _, payload, _ = self.store.set_archived(a["id"], 1, True)
        self.assertIsNotNone(payload["item"]["archived_at"])
        self.assertEqual(payload["item"]["status"], "active")
        _, payload, _ = self.store.set_archived(a["id"], 2, False)
        self.assertIsNone(payload["item"]["archived_at"])
        self.assertEqual(self.column("active"), ["B", "A"])

    def test_interrupted_first_open_leaves_a_store_that_opens(self):
        from planning.store import Store

        self.store.close()
        self.db_path.unlink()
        opened, meta_inserts = [], []
        real_connect = sqlite3.connect

        def deny_second_meta_insert(action, table, *_):
            if action == sqlite3.SQLITE_INSERT and table == "meta":
                meta_inserts.append(table)
                if len(meta_inserts) == 2:
                    return sqlite3.SQLITE_DENY
            return sqlite3.SQLITE_OK

        def connect(*args, **kwargs):
            conn = real_connect(*args, **kwargs)
            conn.set_authorizer(deny_second_meta_insert)
            opened.append(conn)
            return conn

        with patch.object(sqlite3, "connect", connect), self.assertRaises(sqlite3.DatabaseError):
            Store(self.db_path)
        opened[0].close()
        store = self.reopen()
        self.assertEqual((store.version(), store.snapshot()["items"]), (0, []))

    def test_new_store_and_backup_files_are_private(self):
        def private(path):
            return stat.S_IMODE(os.stat(path).st_mode) & 0o077 == 0

        self.create()
        self.assertTrue(private(self.db_path))
        self.assertTrue(private(f"{self.db_path}-wal"))
        _, payload, _ = self.store.import_data(self.store.export(), "replace", "replace")
        self.assertTrue(private(self.store.backup_dir))
        self.assertTrue(private(self.store.backup_dir / payload["backup"]))

    def test_acknowledged_changes_survive_restart(self):
        item = self.create(title="Durable", notes="keep me")
        self.store.update_item(item["id"], 1, {"horizon": "later"})
        store = self.reopen()
        again = store.get_item(item["id"])
        self.assertEqual((again["notes"], again["horizon"], again["revision"]), ("keep me", "later", 2))


class ExportImport(StoreTestCase):
    def seed(self):
        self.create(title="One", motivation="need", dates=[{"kind": "deadline", "precision": "day", "value": "2026-11-14"}],
                    next_steps=[{"text": "step", "done": True}], references=[{"kind": "pr", "label": "PR 1", "url": "https://example.com/pr/1"}])
        two = self.create(title="Two", status="considering")
        self.store.set_archived(two["id"], 1, True)
        self.store.update_settings({"week_start": "mon"})

    def test_round_trip_replace_restores_everything(self):
        self.seed()
        exported = self.store.export()
        self.assertEqual(exported["format"], "jones-planning-export")
        self.assertNotIn("instant", json.dumps(exported["items"]))
        self.create(title="Later addition")
        status, payload, _ = self.store.import_data(json.loads(json.dumps(exported)), "replace", "replace")
        self.assertEqual(status, 200)
        self.assertTrue(payload["backup"].startswith("backup-"))
        after = self.store.export()
        # Surviving ids move one revision forward; everything else is restored exactly.
        self.assertEqual([i["revision"] for i in after["items"]], [i["revision"] + 1 for i in exported["items"]])
        self.assertEqual([dict(i, revision=0) for i in after["items"]],
                         [dict(i, revision=0) for i in exported["items"]])
        self.assertEqual(after["settings"]["week_start"], "mon")
        self.assertEqual(len(after["history"]), len(exported["history"]))
        backup = json.loads((self.store.backup_dir / payload["backup"]).read_text())
        self.assertIn("Later addition", [i["title"] for i in backup["items"]])

    def test_replace_and_restore_never_move_a_revision_backwards(self):
        item = self.create(title="Base")
        exported = self.store.export()
        for revision in (1, 2):
            self.store.update_item(item["id"], revision, {"notes": f"edit {revision}"})
        _, payload, _ = self.store.import_data(exported, "replace", "replace")
        self.assertEqual(self.store.get_item(item["id"])["revision"], 4)
        with self.assertRaises(StoreError) as caught:
            self.store.update_item(item["id"], 1, {"notes": "stale writer"})
        self.assertEqual(caught.exception.code, "revision_conflict")
        self.store.restore_backup(payload["backup"], "replace")
        restored = self.store.get_item(item["id"])
        self.assertEqual((restored["notes"], restored["revision"]), ("edit 2", 5))

    def test_replace_advances_past_an_edit_committed_before_its_write_lock(self):
        item = self.create(title="Original")
        item_id = item["id"]
        original = self.store.export()
        other = Store(self.db_path)
        self.addCleanup(other.close)
        mutate = self.store._mutate

        def edit_before_begin(*args):
            _, edited, _ = other.update_item(item_id, item["revision"], {"title": "Concurrent edit"})
            self.assertEqual(edited["item"]["revision"], 2)
            return mutate(*args)

        with patch.object(self.store, "_mutate", side_effect=edit_before_begin):
            status, replaced, _ = self.store.import_data(original, "replace", "replace")

        self.assertEqual((status, replaced["state_version"]), (200, 3))
        restored = self.store.get_item(item_id)
        self.assertEqual((restored["title"], restored["revision"]), ("Original", 3))
        backup = json.loads((self.store.backup_dir / replaced["backup"]).read_text(encoding="utf-8"))
        self.assertEqual((backup["state_version"], backup["items"][0]["title"], backup["items"][0]["revision"]),
                         (2, "Concurrent edit", 2))
        with self.assertRaises(StoreError) as caught:
            other.update_item(item_id, 2, {"title": "Stale edit"})
        self.assertEqual((caught.exception.status, caught.exception.code), (409, "revision_conflict"))

    def test_replace_insert_failure_rolls_back_and_keeps_the_safety_backup(self):
        self.create(title="Original")
        before = self.store.export()
        replacement = dict(before, items=[dict(before["items"][0], title="Replacement")],
                           settings={"week_start": "mon"})

        with patch.object(self.store, "_insert_full", side_effect=sqlite3.IntegrityError("synthetic insert failure")):
            with self.assertRaisesRegex(sqlite3.IntegrityError, "synthetic insert failure"):
                self.store.import_data(replacement, "replace", "replace")

        self.assertFalse(self.store._conn.in_transaction)
        after = self.store.export()
        self.assertEqual(after, dict(before, exported_at=after["exported_at"]))
        backup, = self.store.list_backups()
        saved = json.loads((self.store.backup_dir / backup["name"]).read_text(encoding="utf-8"))
        self.assertEqual(saved, dict(before, exported_at=saved["exported_at"]))

    def test_safety_backup_restores_a_workspace_above_the_import_limit(self):
        self.seed()
        seed = self.store.export()
        survivor = next(item for item in seed["items"] if item["title"] == "One")
        stamp = survivor["created_at"]
        bulk = [{"id": f"bulk-{i:04d}", "title": f"Card {i}", "revision": 1, "position": i,
                 "created_at": stamp, "updated_at": stamp} for i in range(4_999)]
        self.store.import_data({**seed, "items": bulk, "history": []}, "merge")
        original = self.store.export()
        self.assertEqual(len(original["items"]), 5_001)

        with self.assertRaises(StoreError) as caught:
            self.store.preview_import(original)
        self.assertEqual((caught.exception.status, caught.exception.code), (422, "invalid_import"))
        with self.assertRaises(StoreError) as caught:
            self.store.import_data(original, "replace", "replace")
        self.assertEqual((caught.exception.status, caught.exception.code), (422, "invalid_import"))
        self.assertEqual(self.store.list_backups(), [])

        replacement = {**seed, "items": [dict(survivor, title="Replacement")], "history": [],
                       "settings": {"week_start": "sun"}}
        _, replaced, _ = self.store.import_data(replacement, "replace", "replace")
        name = replaced["backup"]
        displaced = self.store.export()
        self.assertEqual(len(displaced["items"]), 1)
        self.assertEqual([entry["name"] for entry in self.store.list_backups()], [name])
        with self.assertRaises(StoreError) as caught:
            self.store.restore_backup(name, None)
        self.assertEqual((caught.exception.status, caught.exception.code), (400, "confirmation_required"))

        status, restored, replayed = self.store.restore_backup(name, "replace", "restore-large", "bytes")
        self.assertEqual((status, restored["imported"], replayed), (200, 5_001, False))
        after = self.store.export()
        self.assertEqual(after["items"], [dict(item, revision=item["revision"] + 2)
                                         if item["id"] == survivor["id"] else item for item in original["items"]])
        self.assertEqual(after["settings"], original["settings"])
        self.assertEqual(after["history"], original["history"])
        self.assertEqual(after["state_version"], displaced["state_version"] + 1)

        undo = json.loads((self.store.backup_dir / restored["backup"]).read_text(encoding="utf-8"))
        self.assertEqual(undo, {**displaced, "exported_at": undo["exported_at"]})
        self.assertEqual(self.store.restore_backup(name, "replace", "restore-large", "bytes"), (200, restored, True))
        with self.assertRaises(StoreError) as caught:
            self.store.restore_backup(name, "replace", "restore-large", "changed")
        self.assertEqual((caught.exception.status, caught.exception.code), (422, "request_id_reused"))
        self.assertEqual(self.store.version(), after["state_version"])
        self.assertEqual(len(self.store.list_backups()), 2)

    def test_replace_requires_confirmation(self):
        self.seed()
        with self.assertRaises(StoreError) as caught:
            self.store.import_data(self.store.export(), "replace")
        self.assertEqual(caught.exception.code, "confirmation_required")

    def test_invalid_import_changes_nothing(self):
        self.seed()
        before = self.store.export()
        data = json.loads(json.dumps(before))
        data["items"][0]["status"] = "launched"
        data["items"].append({"id": data["items"][1]["id"]})
        with self.assertRaises(StoreError) as caught:
            self.store.import_data(data, "replace", "replace")
        self.assertEqual(caught.exception.status, 422)
        self.assertGreaterEqual(len(caught.exception.extra["problems"]), 1)
        self.assertEqual(self.store.export()["items"], before["items"])
        self.assertEqual(self.store.list_backups(), [])

    def test_each_invalid_item_alone_is_reported_and_changes_nothing(self):
        # One defect per file, so a check that stops recording its problem
        # cannot hide behind another defect in the same import.
        self.seed()
        before = self.store.export()
        valid = before["items"][0]
        integer_problem = "Item 1: revision/position must be whole numbers."
        cases = {
            "not an object": (["not an item"], "Item 1: not an object."),
            "unknown field": ([{**valid, "x": 1}], "Item 1: unknown field(s) x."),
            "invalid status": ([{**valid, "status": "launched"}], "Item 1: "),
            "malformed id": ([{**valid, "id": "bad id"}], "Item 1: missing, malformed or duplicate id."),
            "missing id": ([{k: v for k, v in valid.items() if k != "id"}],
                           "Item 1: missing, malformed or duplicate id."),
            "duplicate id": ([valid, {**valid, "title": "Copy"}], "Item 2: missing, malformed or duplicate id."),
            "revision at 2**53": ([{**valid, "revision": 2**53}], integer_problem),
            "revision above 2**53": ([{**valid, "revision": 2**53 + 1}], integer_problem),
            "position at 2**53": ([{**valid, "position": 2**53}], integer_problem),
            "position above 2**53": ([{**valid, "position": 2**53 + 1}], integer_problem),
            "position at -2**53": ([{**valid, "position": -(2**53)}], integer_problem),
            "position below -2**53": ([{**valid, "position": -(2**53) - 1}], integer_problem),
            "created_at": ([{**valid, "created_at": "yesterday"}],
                           "Item 1: created_at/updated_at must be UTC timestamps."),
            "archived_at": ([{**valid, "archived_at": "yesterday"}],
                            "Item 1: archived_at/reviewed_at must be UTC timestamps or null."),
            "is_example": ([{**valid, "is_example": "yes"}], "Item 1: is_example must be true or false."),
        }
        operations = (
            ("preview", self.store.preview_import, ()),
            ("merge", self.store.import_data, ("merge",)),
            ("replace", self.store.import_data, ("replace", "replace")),
        )
        changes = self.store._conn.total_changes
        for label, (items, problem) in cases.items():
            for mode, operation, args in operations:
                with self.subTest(defect=label, mode=mode):
                    data = json.loads(json.dumps({**before, "items": items, "history": []}))
                    with self.assertRaises(StoreError) as caught:
                        operation(data, *args)
                    self.assertEqual((caught.exception.status, caught.exception.code), (422, "invalid_import"))
                    problems = caught.exception.extra["problems"]
                    self.assertEqual(len(problems), 1, problems)
                    self.assertTrue(problems[0].startswith(problem), problems)
        after = self.store.export()
        self.assertEqual(after, dict(before, exported_at=after["exported_at"]))
        self.assertEqual(self.store._conn.total_changes, changes)
        self.assertEqual(self.store.list_backups(), [])

    def test_each_invalid_item_reports_only_its_first_problem(self):
        self.seed()
        before = self.store.export()
        valid = before["items"][0]
        cases = {
            "unknown field before status": ({**valid, "x": 1, "status": "launched"}, "unknown field(s) x."),
            "unhashable id before revision": ({**valid, "id": ["not", "hashable"], "revision": 0},
                                              "missing, malformed or duplicate id."),
            "revision before timestamps": ({**valid, "revision": 0, "created_at": "yesterday"},
                                           "revision/position must be whole numbers."),
            "archived_at before is_example": ({**valid, "archived_at": "yesterday", "is_example": "yes"},
                                              "archived_at/reviewed_at must be UTC timestamps or null."),
        }
        for label, (item, problem) in cases.items():
            with self.subTest(label):
                data = json.loads(json.dumps({**before, "items": [item], "history": []}))
                with self.assertRaises(StoreError) as caught:
                    self.store.import_data(data, "replace", "replace")
                self.assertEqual(caught.exception.extra["problems"], [f"Item 1: {problem}"])
        self.assertEqual(self.store.export()["items"], before["items"])

    def test_revision_and_position_bounds_are_inclusive(self):
        self.seed()
        original = self.store.export()
        safe = 2**53 - 1
        items = [dict(item, id=f"{index:016x}", revision=safe, position=position)
                 for index, (item, position) in enumerate(zip(original["items"], (-safe, safe)), start=1)]
        data = dict(original, items=items, history=[])
        preview = self.store.preview_import(data)
        self.assertEqual((preview["valid"], preview["new_ids"]), (True, 2))

        status, merged, _ = self.store.import_data(data, "merge")
        self.assertEqual((status, merged["imported"], merged["skipped"]), (200, 2, 0))
        before = self.store.export()
        by_id = {item["id"]: item for item in before["items"]}
        for item in items:
            self.assertEqual(by_id[item["id"]], dict(item, position=2 * POSITION_STEP))

        # Use new ids so the maximum revision can be stored without a survivor bump.
        replacement_items = [dict(item, id=f"{index:016x}") for index, item in enumerate(items, start=3)]
        status, replaced, _ = self.store.import_data(dict(data, items=replacement_items), "replace", "replace")
        self.assertEqual((status, replaced["imported"]), (200, 2))
        replacement = self.store.export()
        self.assertEqual(replacement["items"], replacement_items)

        status, restored, _ = self.store.restore_backup(replaced["backup"], "replace")
        self.assertEqual((status, restored["imported"]), (200, 4))
        after = self.store.export()
        self.assertEqual(after, dict(before, exported_at=after["exported_at"], state_version=before["state_version"] + 2))

        status, _, _ = self.store.restore_backup(restored["backup"], "replace")
        self.assertEqual(status, 200)
        after = self.store.export()
        self.assertEqual(after, dict(replacement, exported_at=after["exported_at"],
                                     state_version=replacement["state_version"] + 2))

    def test_items_imported_without_an_example_flag_are_not_examples(self):
        self.seed()
        data = self.store.export()
        for item in data["items"]:
            del item["is_example"]
        self.store.import_data(data, "replace", "replace")
        self.assertEqual([i["is_example"] for i in self.store.export()["items"]], [False, False])

    def test_a_replayed_import_returns_the_first_answer_without_another_backup(self):
        self.seed()
        data = self.store.export()
        first = self.store.import_data(data, "replace", "replace", "import-request-01", "bytes")
        self.assertFalse(first[2])
        again = self.store.import_data(data, "replace", "replace", "import-request-01", "bytes")
        self.assertEqual((again[1], again[2]), (first[1], True))
        self.assertEqual(len(self.store.list_backups()), 1)

    def test_concurrent_replacement_checks_the_request_before_writing_a_backup(self):
        self.create(title="Original")
        data = self.store.export()
        other = Store(self.db_path)
        self.addCleanup(other.close)
        execute = _MutationCursor.execute

        for fingerprint in ("bytes", "changed"):
            with self.subTest(fingerprint=fingerprint):
                request_id = f"replace-{fingerprint}"
                version = self.store.version()
                backups = {entry["name"] for entry in self.store.list_backups()}
                first = None

                def commit_before_begin(cursor, sql, *parameters):
                    nonlocal first
                    if cursor.connection is self.store._conn and sql == "BEGIN IMMEDIATE":
                        first = other.import_data(data, "replace", "replace", request_id, "bytes")
                    return execute(cursor, sql, *parameters)

                with patch.object(_MutationCursor, "execute", commit_before_begin):
                    if fingerprint == "bytes":
                        again = self.store.import_data(data, "replace", "replace", request_id, fingerprint)
                        self.assertEqual(again, (first[0], first[1], True))
                    else:
                        with self.assertRaises(StoreError) as caught:
                            self.store.import_data(data, "replace", "replace", request_id, fingerprint)
                        self.assertEqual((caught.exception.status, caught.exception.code), (422, "request_id_reused"))

                self.assertFalse(first[2])
                self.assertFalse(self.store._conn.in_transaction)
                self.assertEqual(self.store.version(), version + 1)
                self.assertEqual({entry["name"] for entry in self.store.list_backups()}, backups | {first[1]["backup"]})

    def test_malformed_history_id_and_huge_revision_are_rejected_cleanly(self):
        self.seed()
        before = self.store.export()
        bad_history = json.loads(json.dumps(before))
        bad_history["history"][0]["item_id"] = ["not", "hashable"]
        huge_revision = json.loads(json.dumps(before))
        huge_revision["items"][0]["revision"] = 2**64
        for label, data in (("history id", bad_history), ("revision", huge_revision)):
            with self.subTest(label):
                with self.assertRaises(StoreError) as caught:
                    self.store.import_data(data, "replace", "replace")
                self.assertEqual((caught.exception.status, caught.exception.code), (422, "invalid_import"))
        self.assertEqual(self.store.export()["items"], before["items"])
        self.assertEqual(self.store.list_backups(), [])

    def test_imported_history_is_capped_per_item(self):
        self.seed()
        data = self.store.export()
        item_id = data["items"][0]["id"]
        data["history"] = [{"item_id": item_id, "at": "2026-01-01T00:00:00Z", "action": "updated",
                            "detail": {"n": n}} for n in range(MAX_HISTORY_PER_ITEM + 5)]
        self.store.import_data(data, "replace", "replace")
        kept = self.store.history(item_id, limit=MAX_HISTORY_PER_ITEM + 10)
        self.assertEqual(len(kept), MAX_HISTORY_PER_ITEM)
        self.assertEqual((kept[0]["detail"]["n"], kept[-1]["detail"]["n"]), (MAX_HISTORY_PER_ITEM + 4, 5))

    def test_wrong_format_rejected(self):
        for data in ({}, {"format": "other", "version": 1, "items": []}, [], "x"):
            with self.subTest(data=data), self.assertRaises(StoreError):
                self.store.preview_import(data)

    def test_merge_adds_only_new_ids(self):
        self.seed()
        exported = self.store.export()
        fresh = json.loads(json.dumps(exported["items"][0]))
        fresh["id"] = "abcdef0123456789"
        fresh["title"] = "Imported"
        exported["items"].append(fresh)
        preview = self.store.preview_import(exported)
        self.assertEqual((preview["new_ids"], preview["existing_ids"]), (1, 2))
        _, payload, _ = self.store.import_data(exported, "merge")
        self.assertEqual((payload["imported"], payload["skipped"]), (1, 2))
        self.assertNotIn("positions_rebalanced", payload)
        self.assertIn("Imported", [i["title"] for i in self.store.snapshot()["items"]])

    def test_retained_merge_replays_an_import_accepted_before_position_validation(self):
        self.create(title="Imported card")
        stored = self.store.export()
        legacy = dict(stored, items=[dict(stored["items"][0], position=2**53)])
        payload = {"mode": "merge", "imported": 1, "skipped": 0, "backup": None,
                   "state_version": stored["state_version"]}
        request_id, fingerprint = "legacy-merge", "original bytes"
        self.store._conn.execute("INSERT INTO requests VALUES (?,?,?,?,?)",
                                 (request_id, fingerprint, 200, json.dumps(payload), stored["exported_at"]))
        self.reopen()
        changes = self.store._conn.total_changes

        self.assertEqual(self.store.import_data(legacy, "merge", request_id=request_id,
                                                fingerprint=fingerprint), (200, payload, True))
        for data, code in ((legacy, "invalid_import"), (stored, "request_id_reused")):
            with self.subTest(code=code):
                with self.assertRaises(StoreError) as caught:
                    self.store.import_data(data, "merge", request_id=request_id, fingerprint="different bytes")
                self.assertEqual((caught.exception.status, caught.exception.code), (422, code))
        self.assertEqual(self.store._conn.total_changes, changes)
        self.assertEqual(self.store.version(), stored["state_version"])

    def test_restore_backup_and_reject_unsafe_names(self):
        self.seed()
        _, payload, _ = self.store.import_data(self.store.export(), "replace", "replace")
        name = payload["backup"]
        self.create(title="After backup")
        _, restored, _ = self.store.restore_backup(name, "replace")
        titles = [i["title"] for i in self.store.snapshot()["items"]]
        self.assertNotIn("After backup", titles)
        self.assertEqual(len(self.store.list_backups()), 2)
        for unsafe in ("../planning.sqlite3", "backup-x.json", "/etc/passwd", None, name + "\n"):
            with self.subTest(name=unsafe), self.assertRaises(StoreError) as caught:
                self.store.restore_backup(unsafe, "replace")
            self.assertEqual((caught.exception.status, caught.exception.code), (400, "invalid"))
        self.assertTrue(restored["backup"].startswith("backup-"))

    def test_restore_validates_local_backup_contents(self):
        self.seed()
        original = self.store.export()
        _, replaced, _ = self.store.import_data(original, "replace", "replace")
        path = self.store.backup_dir / replaced["backup"]
        cases = [
            ("items", [dict(original["items"][0], revision=revision), *original["items"][1:]],
             "Item 1: revision/position")
            for revision in (0, 2**53, 2**53 + 1)
        ] + [
            ("history", [dict(original["history"][0], action="invalid")], "History entry 1 is malformed."),
            ("settings", {"week_start": "tue"}, "settings:"),
        ]
        changes = self.store._conn.total_changes
        for key, value, problem in cases:
            with self.subTest(key=key):
                path.write_text(json.dumps({**original, key: value}), encoding="utf-8")
                with self.assertRaises(StoreError) as caught:
                    self.store.restore_backup(path.name, "replace")
                self.assertEqual((caught.exception.status, caught.exception.code), (422, "invalid_import"))
                self.assertTrue(caught.exception.extra["problems"][0].startswith(problem), caught.exception.extra)
        self.assertEqual(self.store.version(), replaced["state_version"])
        self.assertEqual(self.store._conn.total_changes, changes)
        self.assertEqual([entry["name"] for entry in self.store.list_backups()], [path.name])

    def test_replace_and_restore_abort_if_the_safety_backup_would_be_too_large(self):
        empty = self.store.export()
        self.create()
        _, replaced, _ = self.store.import_data(empty, "replace", "replace")
        name = replaced["backup"]
        backups = self.store.list_backups()
        size = backups[0]["bytes"]
        item = self.create(notes="n" * 2_000)
        version = self.store.version()

        with patch("planning.store.MAX_BACKUP_BYTES", size - 1):
            with self.assertRaises(StoreError) as caught:
                self.store.restore_backup(name, "replace")
            self.assertEqual((caught.exception.status, caught.exception.code), (404, "not_found"))
        with patch("planning.store.MAX_BACKUP_BYTES", size):
            with self.assertRaises(StoreError) as caught:
                self.store.import_data(empty, "replace", "replace")
            self.assertEqual((caught.exception.status, caught.exception.code), (500, "backup_failed"))
            with self.assertRaises(StoreError) as caught:
                self.store.restore_backup(name, "replace")
            self.assertEqual((caught.exception.status, caught.exception.code), (500, "backup_failed"))
        self.assertEqual(self.store.get_item(item["id"]), item)
        self.assertEqual((self.store.version(), self.store.list_backups()), (version, backups))

    def near_limit_replacement(self):
        notes = "é" * 200
        item = self.create(title="Original", notes=notes)
        for revision in range(1, 8):
            self.store.update_item(item["id"], revision, {"notes": notes + str(revision)})
        original = self.store.export()
        self.assertEqual((original["state_version"], original["items"][0]["revision"]), (8, 8))
        replacement = {**original, "items": [dict(original["items"][0], title="Displaced", notes="")],
                       "history": [], "settings": {"week_start": "mon"}}
        return original, replacement

    @staticmethod
    def backup_size_with_widest_counters(data):
        max_counter = 2**53 - 1
        widest = dict(data, state_version=max_counter,
                      items=[dict(item, revision=max_counter) for item in data["items"]])
        return len(json.dumps(widest, indent=1).encode("utf-8"))

    def test_replace_refuses_a_workspace_that_would_exceed_the_backup_budget(self):
        self.create()
        before = self.store.export()
        replacement = dict(before, items=[dict(before["items"][0], notes="é" * 200)])
        cap = self.backup_size_with_widest_counters(before) + 800
        self.assertLess(len(json.dumps(replacement, ensure_ascii=False).encode("utf-8")), cap)
        self.assertGreater(self.backup_size_with_widest_counters(replacement), cap)
        changes = self.store._conn.total_changes

        with patch("planning.store.MAX_BACKUP_BYTES", cap), self.assertRaises(StoreError) as caught:
            self.store.import_data(replacement, "replace", "replace", "replace-near-limit", "bytes")

        self.assertEqual((caught.exception.status, caught.exception.code), (500, "backup_failed"))
        self.assertEqual(self.store._conn.total_changes, changes)
        self.assertFalse(self.store.backup_dir.exists())
        after = self.store.export()
        self.assertEqual(after, dict(before, exported_at=after["exported_at"]))

    def test_replace_leaves_a_revision_and_state_version_increment_for_undo(self):
        item = self.create(title="Original")
        exported = self.store.export()
        replacement = dict(exported, items=[dict(exported["items"][0], title="Replacement")])
        conn = self.store._conn
        max_counter = 2**53 - 1
        for revision, version in ((max_counter - 1, 1), (max_counter, 1), (2**63 - 1, 1),
                                  (1, max_counter - 1), (1, max_counter)):
            with self.subTest(revision=revision, state_version=version):
                conn.execute("UPDATE items SET revision=? WHERE id=?", (revision, item["id"]))
                conn.execute("UPDATE meta SET value=? WHERE key='state_version'", (str(version),))
                before = self.store.export()
                changes = conn.total_changes

                with self.assertRaises(StoreError) as caught:
                    self.store.import_data(replacement, "replace", "replace")

                self.assertEqual((caught.exception.status, caught.exception.code), (500, "backup_failed"))
                self.assertEqual(conn.total_changes, changes)
                self.assertFalse(self.store.backup_dir.exists())
                after = self.store.export()
                self.assertEqual(after, dict(before, exported_at=after["exported_at"]))

    def test_replace_refuses_to_back_up_unrestorable_stored_counters(self):
        cases = [
            ("legacy-revision", 2**53, POSITION_STEP, 1),
            ("real-revision", 1.5, POSITION_STEP, 1),
            ("real-position", 1, float(2**63), 1),
            ("negative-version", 1, POSITION_STEP, -1),
        ]
        for name, revision, position, state_version in cases:
            with self.subTest(counter=name):
                store = Store(self.db_path.with_name(f"{name}.sqlite3"))
                self.addCleanup(store.close)
                empty = store.export()
                store.create_item({"title": "Current item"})
                conn = store._conn
                conn.execute("UPDATE items SET revision=?, position=?", (revision, position))
                conn.execute("UPDATE meta SET value=? WHERE key='state_version'", (str(state_version),))
                before = store.export()
                changes = conn.total_changes

                with self.assertRaises(StoreError) as caught:
                    store.import_data(empty, "replace", "replace")

                self.assertEqual((caught.exception.status, caught.exception.code), (500, "backup_failed"))
                self.assertEqual(caught.exception.message, "The current workspace contains an out-of-range counter "
                                 "and cannot be safely backed up. Nothing was replaced.")
                self.assertEqual(conn.total_changes, changes)
                self.assertFalse(store.backup_dir.exists())
                after = store.export()
                self.assertEqual(after, dict(before, exported_at=after["exported_at"]))

    def test_replace_can_be_undone_using_the_final_counter_values(self):
        item = self.create(title="Original")
        original = self.store.export()
        replacement = dict(original, items=[dict(original["items"][0], title="Replacement")])
        conn = self.store._conn
        max_counter = 2**53 - 1
        conn.execute("UPDATE items SET revision=? WHERE id=?", (max_counter - 2, item["id"]))
        conn.execute("UPDATE meta SET value=? WHERE key='state_version'", (str(max_counter - 2),))

        status, replaced, _ = self.store.import_data(replacement, "replace", "replace")
        self.assertEqual((status, replaced["state_version"]), (200, max_counter - 1))
        self.assertNotIn("positions_rebalanced", replaced)
        displaced = self.store.get_item(item["id"])
        self.assertEqual((displaced["title"], displaced["revision"]), ("Replacement", max_counter - 1))

        status, restored, _ = self.store.restore_backup(replaced["backup"], "replace")
        self.assertEqual((status, restored["state_version"]), (200, max_counter))
        self.assertNotIn("positions_rebalanced", restored)
        self.assertEqual(self.store.get_item(item["id"]), dict(item, revision=max_counter))
        self.assertEqual(self.store.version(), max_counter)

        changes = conn.total_changes
        backups = self.store.list_backups()
        with self.assertRaises(StoreError) as caught:
            self.store.restore_backup(restored["backup"], "replace")
        self.assertEqual((caught.exception.status, caught.exception.code), (500, "backup_failed"))
        self.assertEqual(conn.total_changes, changes)
        self.assertEqual(self.store.list_backups(), backups)

    def test_exhausted_item_revision_keeps_safety_backup_restorable(self):
        empty = self.store.export()
        item = self.create(title="Original")
        item_id = item["id"]
        original = self.store.export()
        conn = self.store._conn
        max_revision = 2**53 - 1
        conn.execute("UPDATE items SET revision=? WHERE id=?", (max_revision - 2, item_id))
        status, replaced, _ = self.store.import_data(original, "replace", "replace")
        self.assertEqual(status, 200)

        status, restored, _ = self.store.restore_backup(replaced["backup"], "replace")
        version = restored["state_version"]
        self.assertEqual(status, 200)
        self.assertLess(version, max_revision)
        revision_query = "SELECT revision, typeof(revision) FROM items WHERE id=?"
        self.assertEqual(tuple(conn.execute(revision_query, (item_id,)).fetchone()), (max_revision, "integer"))

        unchanged_item = dict(item, revision=max_revision)
        for mutate, args in (
            (self.store.update_item, ({"title": item["title"]},)),
            (self.store.move_item, (item["status"],)),
            (self.store.set_archived, (False,)),
        ):
            with self.subTest(noop=mutate.__name__):
                status, payload, _ = mutate(item_id, max_revision, *args)
                version += 1
                self.assertEqual((status, payload["item"], payload["changed"], payload["state_version"]),
                                 (200, unchanged_item, [], version))

        for mutate, args in (
            (self.store.update_item, ({"title": "Edited"},)),
            (self.store.move_item, ("next",)),
            (self.store.set_archived, (True,)),
            (self.store.mark_reviewed, ()),
        ):
            with self.subTest(mutation=mutate.__name__):
                with self.assertRaises(StoreError) as caught:
                    mutate(item_id, max_revision, *args)

                self.assertEqual((caught.exception.status, caught.exception.code), (500, "counter_exhausted"))
                self.assertEqual(tuple(conn.execute(revision_query, (item_id,)).fetchone()), (max_revision, "integer"))
                self.assertEqual(self.store.version(), version)

        status, removed, _ = self.store.import_data(empty, "replace", "replace")
        self.assertEqual((status, self.store.snapshot()["items"]), (200, []))
        status, restored, _ = self.store.restore_backup(removed["backup"], "replace")
        self.assertEqual((status, restored["imported"]), (200, 1))
        self.assertEqual(self.store.get_item(item_id), unchanged_item)
        self.assertEqual(tuple(conn.execute(revision_query, (item_id,)).fetchone()), (max_revision, "integer"))

    def test_restore_refuses_a_revision_bump_above_the_safe_limit(self):
        item = self.create(title="Original")
        original = self.store.export()
        _, replaced, _ = self.store.import_data(original, "replace", "replace")
        backups = self.store.list_backups()
        conn = self.store._conn
        for revision in (2**53 - 1, 2**53):
            with self.subTest(current_revision=revision):
                conn.execute("UPDATE items SET revision=? WHERE id=?", (revision, item["id"]))
                before = self.store.export()
                changes = conn.total_changes

                with self.assertRaises(StoreError) as caught:
                    self.store.restore_backup(replaced["backup"], "replace")

                self.assertEqual((caught.exception.status, caught.exception.code), (500, "backup_failed"))
                self.assertEqual(conn.total_changes, changes)
                self.assertEqual(self.store.list_backups(), backups)
                after = self.store.export()
                self.assertEqual(after, dict(before, exported_at=after["exported_at"]))

    def test_restore_refuses_a_backup_that_would_grow_past_the_limit(self):
        original, replacement = self.near_limit_replacement()
        _, replaced, _ = self.store.import_data(replacement, "replace", "replace")
        name = replaced["backup"]
        backup = self.store.backup_dir / name
        cap = backup.stat().st_size + 1
        displaced = self.store.export()
        self.assertEqual((displaced["state_version"], displaced["items"][0]["revision"]), (9, 9))
        projected = dict(original, state_version=10, items=[dict(original["items"][0], revision=10)])
        self.assertEqual(len(json.dumps(projected, indent=1).encode("utf-8")), cap + 1)
        changes = self.store._conn.total_changes

        with patch("planning.store.MAX_BACKUP_BYTES", cap), self.assertRaises(StoreError) as caught:
            self.store.restore_backup(name, "replace", "restore-near-limit", "bytes")

        self.assertEqual((caught.exception.status, caught.exception.code), (500, "backup_failed"))
        self.assertEqual(list(self.store.backup_dir.iterdir()), [backup])
        self.assertEqual(self.store._conn.total_changes, changes)
        after = self.store.export()
        self.assertEqual(after, dict(displaced, exported_at=after["exported_at"]))

    def test_restore_budget_counts_only_retained_history(self):
        self.create(title="First")
        self.create(title="Second")
        original = self.store.export()
        first, second = original["history"]
        history = [dict(first, detail={"n": n}) for n in range(MAX_HISTORY_PER_ITEM + 1)]
        history.insert(2, second)
        # Retention follows insertion order, even when the oldest entry has a later timestamp.
        history[0]["at"] = "2099-01-01T00:00:00Z"
        retained = history[1:]
        data = dict(original, history=history)
        cap = self.backup_size_with_widest_counters(dict(original, history=retained))
        raw = json.dumps(data, separators=(",", ":")).encode("utf-8")
        self.assertLessEqual(len(raw), cap)
        self.assertGreater(self.backup_size_with_widest_counters(data), cap)
        self.store.backup_dir.mkdir()
        backup = self.store.backup_dir / "backup-20260101T000000Z.json"
        backup.write_bytes(raw)

        with patch("planning.store.MAX_BACKUP_BYTES", cap):
            status, _, _ = self.store.restore_backup(backup.name, "replace")

        self.assertEqual(status, 200)
        self.assertEqual(self.store.export()["history"], retained)

    def test_safety_backup_at_exact_budget_can_be_restored_and_undone(self):
        original, replacement = self.near_limit_replacement()
        cap = self.backup_size_with_widest_counters(original)

        with patch("planning.store.MAX_BACKUP_BYTES", cap - 1), self.assertRaises(StoreError) as caught:
            self.store.import_data(replacement, "replace", "replace")
        self.assertEqual((caught.exception.status, caught.exception.code), (500, "backup_failed"))
        self.assertEqual(self.store.list_backups(), [])
        self.assertEqual(self.store.version(), 8)

        with patch("planning.store.MAX_BACKUP_BYTES", cap):
            _, replaced, _ = self.store.import_data(replacement, "replace", "replace")
            displaced = self.store.export()
            status, restored, replayed = self.store.restore_backup(replaced["backup"], "replace",
                                                                  "restore-at-limit", "bytes")
            self.assertEqual((status, replayed), (200, False))
            after = self.store.export()
            self.assertEqual(after, dict(original, exported_at=after["exported_at"], state_version=10,
                                         items=[dict(original["items"][0], revision=10)]))
            self.assertEqual(self.store.restore_backup(replaced["backup"], "replace", "restore-at-limit", "bytes"),
                             (200, restored, True))
            self.assertEqual(len(self.store.list_backups()), 2)

            status, _, _ = self.store.restore_backup(restored["backup"], "replace")
            self.assertEqual(status, 200)
            undone = self.store.export()
            self.assertEqual(undone, dict(displaced, exported_at=undone["exported_at"], state_version=11,
                                          items=[dict(displaced["items"][0], revision=11)]))

    def test_safety_backup_budgets_legacy_positions_after_renumbering(self):
        empty = self.store.export()
        first = self.create(title="First legacy item", status="next")
        for _ in range(29):
            self.create(title="Legacy item", status="next")
        conn = self.store._conn
        conn.execute("UPDATE items SET position=CASE WHEN id=? THEN ? ELSE 0 END", (first["id"], -(2**53)))
        original = self.store.export()
        renumbered = dict(original, items=[dict(item, position=index * POSITION_STEP)
                                          for index, item in enumerate(original["items"], start=1)])
        cap = self.backup_size_with_widest_counters(renumbered)
        self.assertLess(self.backup_size_with_widest_counters(original), cap - 1)
        changes = conn.total_changes

        with patch("planning.store.MAX_BACKUP_BYTES", cap - 1), self.assertRaises(StoreError) as caught:
            self.store.import_data(empty, "replace", "replace")
        self.assertEqual((caught.exception.status, caught.exception.code), (500, "backup_failed"))
        self.assertEqual(conn.total_changes, changes)
        self.assertEqual(self.store.list_backups(), [])
        after = self.store.export()
        self.assertEqual(after, dict(original, exported_at=after["exported_at"]))

        with patch("planning.store.MAX_BACKUP_BYTES", cap):
            status, replaced, _ = self.store.import_data(empty, "replace", "replace")
            self.assertEqual((status, replaced["imported"]), (200, 0))
            path = self.store.backup_dir / replaced["backup"]
            backup = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(backup, dict(original, exported_at=backup["exported_at"]))

            status, restored, _ = self.store.restore_backup(replaced["backup"], "replace")
            self.assertEqual((status, restored["imported"]), (200, 30))
            after = self.store.export()
            self.assertEqual(after, dict(renumbered, exported_at=after["exported_at"],
                                         state_version=original["state_version"] + 2))

            status, undone, _ = self.store.restore_backup(restored["backup"], "replace")
            self.assertEqual((status, undone["imported"]), (200, 0))
            after = self.store.export()
            self.assertEqual(after, dict(empty, exported_at=after["exported_at"],
                                         state_version=original["state_version"] + 3))

    def test_restore_budget_includes_settings_retained_from_the_workspace(self):
        original, replacement = self.near_limit_replacement()
        _, replaced, _ = self.store.import_data(replacement, "replace", "replace")
        backup = self.store.backup_dir / replaced["backup"]
        legacy = dict(original, settings=None)
        backup.write_text(json.dumps(legacy, indent=1), encoding="utf-8")
        retained = self.store.export()["settings"]

        cap = self.backup_size_with_widest_counters(legacy)
        with patch("planning.store.MAX_BACKUP_BYTES", cap), self.assertRaises(StoreError) as caught:
            self.store.restore_backup(backup.name, "replace")
        self.assertEqual((caught.exception.status, caught.exception.code), (500, "backup_failed"))
        self.assertEqual(list(self.store.backup_dir.iterdir()), [backup])
        self.assertEqual(self.store.version(), 9)

        cap = self.backup_size_with_widest_counters(dict(legacy, settings=retained))
        with patch("planning.store.MAX_BACKUP_BYTES", cap):
            self.assertEqual(self.store.restore_backup(backup.name, "replace")[0], 200)
        self.assertEqual(self.store.export()["settings"], retained)

    def test_restore_renumbers_legacy_columns_before_checking_the_backup_budget(self):
        self.create(title="Current")
        original = self.store.export()
        template = original["items"][0]
        safe = 2**53 - 1
        # List cards in expected column order, including ties on position and creation time.
        fixtures = [
            (1, "next", -(2**63), 1, 1024),
            (2, "next", -(2**53) - POSITION_STEP, 1, 2048),
            (4, "next", -(2**53), 1, 3072),
            (5, "next", -(2**53), 1, 4096),
            (3, "next", -(2**53), 2, 5120),
            (6, "active", 0, 1, 1024),
            (7, "active", 2**53, 1, 2048),
            (8, "active", 2**63 - 1, 1, 3072),
            (9, "inbox", -safe, 1, -safe),
            (10, "inbox", safe, 1, safe),
        ]
        items = [dict(template, id=f"{index:016x}", status=status, position=position,
                      created_at=f"2026-01-0{day}T00:00:00.000Z")
                 for index, status, position, day, _ in fixtures]
        legacy = dict(original, items=list(reversed(items)), history=[])
        expected = [dict(item, position=fixture[-1]) for item, fixture in zip(items, fixtures)]
        cap = self.backup_size_with_widest_counters(dict(legacy, items=expected))
        self.assertGreater(self.backup_size_with_widest_counters(legacy), cap)
        self.store.backup_dir.mkdir()
        backup = self.store.backup_dir / "backup-20260101T000000Z.json"
        backup.write_text(json.dumps(legacy, indent=1), encoding="utf-8")
        self.assertLess(backup.stat().st_size, cap)

        app = PlanningApp(self.store, port=8765)
        with patch("planning.store.MAX_BACKUP_BYTES", cap):
            restored = app.handle("POST", "/api/backups/restore", {
                "host": "127.0.0.1:8765", "content-type": "application/json", "x-planning-request": "1",
            }, json.dumps({"name": backup.name, "confirm": "replace"}).encode())
        self.assertEqual(restored.status, 200, restored.body)
        self.assertEqual(json.loads(restored.body)["imported"], len(items))
        snapshot = self.store.snapshot()["items"]
        self.assertTrue(all(-safe <= item["position"] <= safe for item in snapshot))
        for status in ("next", "active", "inbox"):
            self.assertEqual([item for item in snapshot if item["status"] == status],
                             [item for item in expected if item["status"] == status])

    def test_backups_list_newest_first_within_one_second(self):
        self.store.backup_dir.mkdir()
        names = ["backup-20261020T120000Z.json", "backup-20261020T120000Z-1.json",
                 "backup-20261020T120000Z-2.json", "backup-20261020T120000Z-10.json",
                 "backup-20261020T120001Z.json"]
        for name in names:
            (self.store.backup_dir / name).write_text("{}")
        self.assertEqual([b["name"] for b in self.store.list_backups()],
                         [names[4], names[3], names[2], names[1], names[0]])

    def test_markdown_export_is_readable(self):
        self.seed()
        text = self.store.export_markdown()
        self.assertIn("### One", text)
        self.assertIn("- [x] step", text)
        self.assertIn("## Archived (1)", text)


class RestoredPositionLimits(StoreTestCase):
    MAX_POSITION = 2**53 - 1
    MIN_POSITION = -MAX_POSITION

    def restore_columns(self, columns):
        empty = self.store.export()
        positions = []
        for status, column_positions in columns.items():
            for index, position in enumerate(column_positions, start=1):
                item = self.create(title=f"{status} {index}", status=status)
                positions.append((position, item["id"]))
        self.store._conn.executemany("UPDATE items SET position=? WHERE id=?", positions)
        original = self.store.export()["items"]
        code, replaced, _ = self.store.import_data(empty, "replace", "replace")
        self.assertEqual(code, 200)
        self.assertEqual(self.store.restore_backup(replaced["backup"], "replace")[0], 200)
        self.assertEqual(self.store.export()["items"], original)
        return original

    def assert_column_order(self, status, titles):
        column = [item for item in self.store.snapshot()["items"] if item["status"] == status]
        self.assertEqual([item["title"] for item in column], titles)
        for item in column:
            self.assertIs(type(item["position"]), int)
            self.assertGreaterEqual(item["position"], self.MIN_POSITION)
            self.assertLessEqual(item["position"], self.MAX_POSITION)
        return column

    def test_capture_after_restoring_position_limits(self):
        near_min = self.MIN_POSITION + POSITION_STEP - 1
        original = self.restore_columns({"next": [near_min, near_min + 1],
                                         "active": [self.MAX_POSITION - 1, self.MAX_POSITION]})
        for status, rebalanced in (("next", True), ("active", False)):
            with self.subTest(status=status):
                before = self.store.version()
                code, result, _ = self.store.create_item({"title": "Captured", "status": status})
                self.assertEqual((code, result["state_version"]), (201, before + 1))
                self.assertIs(result.get("positions_rebalanced", False), rebalanced)
                restored = [item for item in original if item["status"] == status]
                column = self.assert_column_order(status, ["Captured", *(item["title"] for item in restored)])
                self.assertEqual([item["revision"] for item in column[1:]],
                                 [item["revision"] for item in restored])

    def test_capture_and_merge_rebalance_existing_legacy_positions(self):
        for status, position in (("next", -(2**63) + 2560), ("active", 2**63 - 2560)):
            item = self.create(title=f"{status} 1", status=status)
            self.store._conn.execute("UPDATE items SET position=? WHERE id=?", (position, item["id"]))

        with self.subTest(operation="capture"):
            code, result, _ = self.store.create_item({"title": "Captured", "status": "next"})
            self.assertEqual((code, result.get("positions_rebalanced")), (201, True))
            column = self.assert_column_order("next", ["Captured", "next 1"])
            self.assertEqual([item["position"] for item in column], [1024, 2048])
            self.assertEqual(result["item"], column[0])

        with self.subTest(operation="merge"):
            data = self.store.export()
            restored = next(item for item in data["items"] if item["status"] == "active")
            incoming = dict(restored, id="abcdef0123456789", title="Imported", position=0)
            code, result, _ = self.store.import_data(dict(data, items=[incoming], history=[]), "merge")
            self.assertEqual((code, result.get("positions_rebalanced")), (200, True))
            column = self.assert_column_order("active", ["active 1", "Imported"])
            self.assertEqual([item["position"] for item in column], [1024, 2048])

    def test_renumbered_capture_replays_its_response_until_evicted(self):
        self.restore_columns({"next": [self.MIN_POSITION]})
        before = self.store.version()
        with patch("planning.store.MAX_REMEMBERED_REQUESTS", 1):
            _, result, _ = self.store.create_item({"title": "Captured", "status": "next"}, "capture-01", "bytes")
            replay = self.store.replay_request("capture-01", "bytes", before, "resend",
                                               lambda: self.fail("replayed capture was applied again"))
            self.assertEqual(replay, (200, {"outcome": "replayed", "status": 201, "response": result}, True))
            self.assertEqual((result["state_version"], self.store.version()), (before + 1, before + 1))
            self.assertIs(result.get("positions_rebalanced"), True)

            self.store.create_item({"title": "Later"}, "capture-02", "later")
            floor = self.store.api_version()["request_retention"]["evicted_through_version"]
            self.assertEqual(floor, before + 1)
            with self.assertRaises(StoreError) as caught:
                self.store.replay_request("capture-01", "bytes", before, "resend",
                                          lambda: self.fail("evicted capture was applied again"))
            self.assertEqual((caught.exception.status, caught.exception.code), (409, "replay_indeterminate"))

    def test_renumbering_at_the_state_version_limit(self):
        self.restore_columns({"next": [self.MIN_POSITION, 0], "active": [self.MIN_POSITION]})
        max_version = 2**53 - 1
        conn = self.store._conn
        conn.execute("UPDATE meta SET value=? WHERE key='state_version'", (str(max_version - 1),))

        code, result, _ = self.store.create_item({"title": "Allowed", "status": "next"})
        self.assertEqual((code, result["state_version"], self.store.version()), (201, max_version, max_version))
        self.assertIs(result.get("positions_rebalanced"), True)
        self.assert_column_order("next", ["Allowed", "next 1", "next 2"])

        before = self.store.export()
        changes = conn.total_changes
        with self.assertRaises(StoreError) as caught:
            self.store.create_item({"title": "Rejected", "status": "active"}, "capture-01", "bytes")

        self.assertEqual((caught.exception.status, caught.exception.code), (500, "counter_exhausted"))
        self.assertEqual(conn.total_changes, changes)
        self.assertFalse(conn.in_transaction)
        after = self.store.export()
        self.assertEqual(after, dict(before, exported_at=after["exported_at"]))
        self.assertEqual(self.store.replay_request("capture-01", "bytes", max_version, "lookup", None),
                         (200, {"outcome": "not_applied"}, False))

    def test_batch_capture_reserves_positions_for_the_whole_column(self):
        self.restore_columns({"next": [self.MIN_POSITION + POSITION_STEP, 0],
                              "active": [self.MAX_POSITION]})
        before = self.store.version()
        code, result, _ = self.store.create_batch({"items": [
            {"title": "First", "status": "next"}, {"title": "Active capture", "status": "active"},
            {"title": "Second", "status": "next"},
        ]})
        self.assertEqual((code, result["state_version"]), (201, before + 1))
        self.assertIs(result.get("positions_rebalanced"), True)
        self.assert_column_order("next", ["First", "Second", "next 1", "next 2"])
        self.assert_column_order("active", ["Active capture", "active 1"])
        self.assertEqual(result["items"], [self.store.get_item(item["id"]) for item in result["items"]])

    def test_status_change_after_restoring_position_limits(self):
        self.restore_columns({"next": [self.MIN_POSITION],
                              "active": [self.MIN_POSITION + POSITION_STEP - 1]})
        for status in ("next", "active"):
            with self.subTest(status=status):
                item = self.create(title="Moved")
                before = self.store.version()
                code, result, _ = self.store.update_item(item["id"], item["revision"], {"status": status})
                self.assertEqual((code, result["state_version"]), (200, before + 1))
                self.assertIs(result.get("positions_rebalanced"), True)
                self.assert_column_order(status, ["Moved", f"{status} 1"])

    def test_merge_reserves_positions_at_and_near_the_maximum(self):
        columns = {"next": [0, self.MAX_POSITION], "active": [0, self.MAX_POSITION - POSITION_STEP],
                   "inbox": [self.MIN_POSITION]}
        original = self.restore_columns(columns)
        incoming = [dict(item, id=f"{index:016x}", title=f"Imported {item['title']}", position=0)
                    for index, item in enumerate(original, start=1)]
        before = self.store.version()
        code, result, _ = self.store.import_data(dict(self.store.export(), items=incoming, history=[]), "merge")
        self.assertEqual((code, result["imported"], result["state_version"]), (200, len(incoming), before + 1))
        self.assertIs(result.get("positions_rebalanced"), True)
        for status in columns:
            self.assert_column_order(status, [item["title"] for item in original + incoming if item["status"] == status])

    def test_examples_append_after_restoring_position_limits(self):
        near_max = self.MAX_POSITION + 1 - 2 * POSITION_STEP
        self.restore_columns({"next": [0, near_max], "inbox": [self.MIN_POSITION]})
        before = self.store.version()
        examples = [{"title": "First example", "status": "next"},
                    {"title": "Second example", "status": "next"},
                    {"title": "Inbox example", "status": "inbox"}]
        with patch("planning.store._examples.build", return_value=examples):
            code, result, _ = self.store.load_examples()
        self.assertEqual((code, result["created"], result["state_version"]), (201, 3, before + 1))
        self.assertIs(result.get("positions_rebalanced"), True)
        self.assert_column_order("next", ["next 1", "next 2", "First example", "Second example"])
        self.assert_column_order("inbox", ["inbox 1", "Inbox example"])


class Examples(StoreTestCase):
    def test_examples_are_opt_in_flagged_and_removable(self):
        own = self.create(title="Mine")
        status, payload, _ = self.store.load_examples()
        self.assertEqual(status, 201)
        self.assertNotIn("positions_rebalanced", payload)
        items = self.store.snapshot()["items"]
        examples = [i for i in items if i["is_example"]]
        self.assertEqual(len(examples), payload["created"])
        self.assertTrue(all(i["title"].startswith("Example:") for i in examples))
        with self.assertRaises(StoreError):
            self.store.load_examples()
        self.store.remove_examples()
        self.assertEqual([i["id"] for i in self.store.snapshot()["items"]], [own["id"]])


if __name__ == "__main__":
    unittest.main()
