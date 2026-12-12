"""Named regression tests for the defects the seeded property suites found.

Each test states one fault and fails on the code as it was before the fix:

- a request target or ``Origin`` that is not a URL made the handler raise, so
  the client got no answer at all (target) or a 500 (``Origin``);
- an import accepted history details that cannot be served again as JSON
  (``NaN``, ``Infinity``, a lone surrogate), after which history and export
  answered with invalid JSON or failed outright;
- an unknown setting or import field named with a lone surrogate could not be
  reported, so a 400/422 became a 500;
- a link-only reference longer than a label may be was stored with the link as
  its label, a form the service then refused on every later save, import and
  backup restore;
- an empty ``X-Request-Id`` passed as "no request ID", so a write the caller
  believed was protected against repeats was applied on every send.
"""

from __future__ import annotations

import copy
import json

from property_support import answers, exchange, strict_json
from support import StoreTestCase

from planning.server import SECURITY_HEADERS, PlanningApp, make_handler

PORT = 8765
HOST = f"127.0.0.1:{PORT}"
WRITE = {"host": HOST, "content-type": "application/json", "x-planning-request": "1"}
LONG_LINK = "https://example.com/" + "a" * 281  # 301 characters: a valid link, longer than a label may be


class RegressionCase(StoreTestCase):
    def setUp(self):
        super().setUp()
        self.app = PlanningApp(self.store, port=PORT)
        self.handler = make_handler(self.app)
        self.handler.log_message = lambda *args, **kwargs: None

    def call(self, method: str, path: str, body=None, raw: bytes | None = None, headers: dict | None = None):
        """One request through the app. Returns (status, strictly parsed JSON payload)."""
        data = raw if raw is not None else b"" if body is None else json.dumps(body).encode()
        response = self.app.handle(method, path, WRITE if headers is None else headers, data)
        return response.status, strict_json(response.body)

    def wire(self, method: str, target: str, body: bytes = b"", extra: str = "") -> list:
        """One request through the real handler. Returns [(status, headers, body)]."""
        raw = (f"{method} {target} HTTP/1.1\r\nHost: {HOST}\r\nContent-Type: application/json\r\n"
               f"X-Planning-Request: 1\r\nContent-Length: {len(body)}\r\n{extra}Connection: close\r\n\r\n").encode() + body
        return answers(exchange(self.handler, raw, PORT), head=method == "HEAD")

    def export_file(self, detail) -> dict:
        return {"format": "jones-planning-export", "version": 1,
                "settings": {"default_tz": "UTC", "week_start": "mon", "stale_days": 30},
                "items": [{"id": "regress-item-1", "revision": 1, "title": "Filed", "kind": "project", "status": "inbox",
                           "motivation": None, "horizon": None, "priority": None, "area": None, "notes": "",
                           "next_steps": [], "references": [], "dates": [], "position": 1024, "is_example": False,
                           "created_at": "2026-05-01T10:00:00.000Z", "updated_at": "2026-05-01T10:00:00.000Z",
                           "archived_at": None, "reviewed_at": None}],
                "history": [{"item_id": "regress-item-1", "at": "2026-05-01T10:00:00.000Z", "action": "created",
                             "detail": detail}]}


class UnparseableTargetAndOrigin(RegressionCase):
    """urlsplit raises ValueError for some targets; that must be a refusal, not an escape."""

    TARGETS = ("http://[/api/state", "http://[::1/api/state", "http://a]b/", "//[")

    def test_request_target_that_is_not_a_url_is_answered_400_through_the_handler(self):
        for method in ("GET", "HEAD", "POST", "DELETE"):
            for target in self.TARGETS[:3]:  # http.server itself rewrites a leading "//" to "/"
                with self.subTest(method=method, target=target):
                    body = json.dumps({"fields": {"title": "Must not be stored"}}).encode() if method == "POST" else b""
                    found = self.wire(method, target, body)
                    self.assertEqual(len(found), 1, "exactly one answer, where there used to be none")
                    status, headers, payload = found[0]
                    self.assertEqual(status, 400)
                    for key, value in SECURITY_HEADERS.items():
                        self.assertEqual(headers[key.lower()], value)
                    if method != "HEAD":
                        self.assertEqual(strict_json(payload).get("error"), "bad_request")
        self.assertEqual(self.store.snapshot()["items"], [])
        self.assertEqual(self.store.version(), 0)

    def test_request_target_that_is_not_a_url_is_refused_by_the_app_after_the_host_check(self):
        for target in self.TARGETS:
            with self.subTest(target=target):
                self.assertEqual(self.call("GET", target)[1].get("error"), "bad_request")
                status, payload = self.call("POST", target, {"fields": {"title": "x"}})
                self.assertEqual((status, payload.get("error")), (400, "bad_request"))
                status, payload = self.call("GET", target, headers={**WRITE, "host": "evil.example"})
                self.assertEqual((status, payload.get("error")), (421, "bad_host"), "the Host guard still comes first")

    def test_origin_that_is_not_a_url_is_refused_as_cross_origin(self):
        for origin in ("http://[", "http://[::1", "https://]", "http://a]b"):
            with self.subTest(origin=origin):
                status, payload = self.call("POST", "/api/items", {"fields": {"title": "x"}}, headers={**WRITE, "origin": origin})
                self.assertEqual((status, payload.get("error")), (403, "forbidden"))
                status, _, payload = self.wire("POST", "/api/items", b'{"fields":{"title":"x"}}', f"Origin: {origin}\r\n")[0]
                self.assertEqual((status, strict_json(payload).get("error")), (403, "forbidden"), "used to be 500 server_error")
        self.assertEqual(self.store.snapshot()["items"], [])

    def test_a_well_formed_absolute_target_is_still_served(self):
        status, _, payload = self.wire("GET", f"http://{HOST}/api/state")[0]
        self.assertEqual((status, strict_json(payload)["items"]), (200, []))
        status, _, payload = self.wire("POST", "http://[::1]:8765/api/items", b'{"fields":{"title":"Bracketed"}}')[0]
        self.assertEqual((status, strict_json(payload)["item"]["title"]), (201, "Bracketed"))


class ImportedHistoryDetail(RegressionCase):
    """A history detail is free-form JSON, so it has to be JSON that can be served again."""

    def assert_refused_and_unchanged(self, raw: bytes, why: str) -> None:
        for path, wrapper in (("/api/import/preview", b'{"data": %s}'), ("/api/import", b'{"mode": "merge", "data": %s}'),
                              ("/api/import", b'{"mode": "replace", "confirm": "replace", "data": %s}')):
            with self.subTest(why=why, route=wrapper[:18]):
                status, payload = self.call("POST", path, raw=wrapper % raw)
                self.assertEqual((status, payload.get("error")), (422, "invalid_import"), payload)
                self.assertEqual(payload["problems"], ["History entry 1 is malformed."])
        self.assertEqual(self.store.snapshot()["items"], [], why)
        self.assertEqual(self.store.version(), 0, why)
        self.assertEqual(self.call("GET", "/api/export")[0], 200)

    def test_import_refuses_history_detail_holding_nan_or_infinity(self):
        template = json.dumps(self.export_file({"fields": [], "weight": "TOKEN"}))
        for token in ("NaN", "Infinity", "-Infinity", "1e999"):
            # Before the fix this was 200, and /api/items/{id}/history and /api/export then sent that token.
            self.assert_refused_and_unchanged(template.replace('"TOKEN"', token).encode(), token)
        nested = template.replace('"TOKEN"', '{"deep": [1, {"deeper": NaN}]}').encode()
        self.assert_refused_and_unchanged(nested, "nested")

    def test_import_refuses_history_detail_holding_a_lone_surrogate(self):
        # Before the fix this was 200, and history and export then failed with 500 until a clean replacement.
        for detail in ({"note": "lone\ud800surrogate"}, {"lone\udfffkey": 1}, {"fields": ["ok", "\udc00"]}):
            self.assert_refused_and_unchanged(json.dumps(self.export_file(detail)).encode(), repr(detail))

    def test_import_still_keeps_any_detail_that_is_strict_json(self):
        detail = {"fields": ["title"], "changes": {"status": [None, "next"]}, "n": 1.5, "big": 10 ** 30,
                  "text": "café \U0001f600", "nested": {"a": [True, None, {"b": []}]}}
        status, payload = self.call("POST", "/api/import", {"mode": "merge", "data": self.export_file(detail)})
        self.assertEqual((status, payload["imported"]), (200, 1), payload)
        status, payload = self.call("GET", "/api/items/regress-item-1/history")
        self.assertEqual((status, payload["history"][0]["detail"]), (200, detail))


class UnknownKeysNamedWithLoneSurrogates(RegressionCase):
    """A refusal has to be reportable: the offending key is shown escaped, not sent raw."""

    def test_unknown_setting_named_with_a_lone_surrogate_is_refused_400(self):
        before = self.store.snapshot()["settings"]
        for key in ("\ud800", "bad\udfffkey", "stale_days\udc00"):
            with self.subTest(key=ascii(key)):
                status, payload = self.call("PUT", "/api/settings", {"settings": {key: 1}})
                self.assertEqual((status, payload.get("error")), (400, "invalid"))
                self.assertEqual([e["message"] for e in payload["errors"]], ["Unknown setting."])
                status, _, raw = self.wire("PUT", "/api/settings", json.dumps({"settings": {key: 1}}).encode())[0]
                self.assertEqual((status, strict_json(raw).get("error")), (400, "invalid"), "used to be 500 server_error")
        self.assertEqual(self.store.snapshot()["settings"], before)

    def test_import_file_with_a_field_named_with_a_lone_surrogate_is_refused_422(self):
        file = self.export_file({"fields": []})
        item = copy.deepcopy(file)
        item["items"][0]["bad\udfffkey"] = 1
        settings = copy.deepcopy(file)
        settings["settings"]["\ud800"] = 1
        for why, damaged in (("item field", item), ("settings key", settings)):
            for path, body in (("/api/import/preview", {"data": damaged}), ("/api/import", {"mode": "merge", "data": damaged}),
                               ("/api/import", {"mode": "replace", "confirm": "replace", "data": damaged})):
                with self.subTest(why=why, path=path, mode=body.get("mode")):
                    status, payload = self.call("POST", path, body)
                    self.assertEqual((status, payload.get("error")), (422, "invalid_import"), payload)
                    self.assertTrue(payload["problems"])
        self.assertEqual((self.store.snapshot()["items"], self.store.version()), ([], 0))


class LinkOnlyReferenceLongerThanALabel(RegressionCase):
    """The stored form of a reference must be a form the service accepts back."""

    def make(self) -> dict:
        status, payload = self.call("POST", "/api/items", {"fields": {"title": "Long link", "references": [{"url": LONG_LINK}]}})
        self.assertEqual(status, 201, payload)
        self.assertEqual(payload["item"]["references"][0]["label"], LONG_LINK, "a link-only reference is labelled by its link")
        return payload["item"]

    def test_item_with_a_long_link_only_reference_can_be_saved_again(self):
        item = self.make()
        path = f"/api/items/{item['id']}"
        # Before the fix: 400 invalid, "references: Limited to 200 characters."
        status, payload = self.call("PATCH", path, {"revision": 1, "patch": {"references": item["references"]}})
        self.assertEqual((status, payload.get("changed")), (200, []), payload)
        more = item["references"] + [{"label": "Second"}]
        status, payload = self.call("PATCH", path, {"revision": 1, "patch": {"references": more}})
        self.assertEqual(status, 200, payload)
        self.assertEqual([r["label"] for r in payload["item"]["references"]], [LONG_LINK, "Second"])

    def test_export_holding_a_long_link_only_reference_imports_again(self):
        item = self.make()
        exported = self.call("GET", "/api/export")[1]
        # Before the fix all three were 422 invalid_import: the service refused its own export.
        status, payload = self.call("POST", "/api/import/preview", {"data": exported})
        self.assertEqual(status, 200, payload)
        status, payload = self.call("POST", "/api/import", {"mode": "merge", "data": exported})
        self.assertEqual((status, payload["skipped"]), (200, 1), payload)
        status, payload = self.call("POST", "/api/import", {"mode": "replace", "confirm": "replace", "data": exported})
        self.assertEqual(status, 200, payload)
        self.assertEqual(self.call("GET", f"/api/items/{item['id']}")[1]["item"]["references"], item["references"])

    def test_backup_holding_a_long_link_only_reference_can_be_restored(self):
        item = self.make()
        empty = {"format": "jones-planning-export", "version": 1, "items": [], "history": [],
                 "settings": self.store.snapshot()["settings"]}
        status, payload = self.call("POST", "/api/import", {"mode": "replace", "confirm": "replace", "data": empty})
        self.assertEqual(status, 200, payload)
        self.assertEqual(self.store.snapshot()["items"], [])
        # Before the fix: 422 invalid_import, so the safety copy of the replaced data could not be brought back.
        status, payload = self.call("POST", "/api/backups/restore", {"name": payload["backup"], "confirm": "replace"})
        self.assertEqual(status, 200, payload)
        restored = self.call("GET", f"/api/items/{item['id']}")[1]["item"]
        self.assertEqual((restored["title"], restored["references"]), ("Long link", item["references"]))

    def test_label_equal_to_its_long_link_is_the_link_only_form_and_any_other_label_keeps_its_limit(self):
        # What the browser sends for a link typed without a label.
        status, payload = self.call("POST", "/api/items", {"fields": {"title": "Typed", "references": [
            {"kind": "doc", "label": LONG_LINK, "url": f"  {LONG_LINK}  "}]}})
        self.assertEqual(status, 201, payload)
        self.assertEqual(payload["item"]["references"][0], {**payload["item"]["references"][0], "label": LONG_LINK, "url": LONG_LINK})
        for label in ("L" * 201, LONG_LINK + "x", LONG_LINK[:-1]):
            with self.subTest(label=label[:12], length=len(label)):
                status, payload = self.call("POST", "/api/items", {"fields": {"title": "Typed", "references": [
                    {"label": label, "url": LONG_LINK}]}})
                self.assertEqual((status, payload.get("error")), (400, "invalid"), payload)
                self.assertEqual(payload["errors"], [{"field": "references", "message": "Limited to 200 characters."}])
        status, payload = self.call("POST", "/api/items", {"fields": {"title": "Typed", "references": [
            {"label": "L" * 200, "url": LONG_LINK}]}})
        self.assertEqual(status, 201, payload)


class EmptyRequestId(RegressionCase):
    """A request ID matches [A-Za-z0-9-]{8,64}. An empty one is malformed, not absent."""

    BODY = {"settings": {"stale_days": 9}}

    def test_an_empty_request_id_is_refused_400_and_nothing_is_applied(self):
        for _ in range(2):  # the second send used to be applied a second time
            status, payload = self.call("PUT", "/api/settings", self.BODY, headers={**WRITE, "x-request-id": ""})
            self.assertEqual((status, payload.get("error")), (400, "bad_request_id"))
        self.assertEqual(self.store.version(), 0, "a write with a malformed request ID was applied")
        self.assertEqual(self.store.snapshot()["settings"]["stale_days"], 21)

    def test_an_empty_request_id_is_refused_through_the_handler(self):
        body = json.dumps({"fields": {"title": "Must not be stored"}}).encode()
        for header in ("X-Request-Id:\r\n", "X-Request-Id: \r\n", "X-Request-Id:\t \r\n"):
            with self.subTest(header=header):
                status, _, payload = self.wire("POST", "/api/items", body, header)[0]
                self.assertEqual((status, strict_json(payload).get("error")), (400, "bad_request_id"))
        self.assertEqual(self.store.snapshot()["items"], [])

    def test_a_write_without_the_header_and_a_write_with_a_valid_id_are_still_accepted(self):
        status, payload = self.call("PUT", "/api/settings", self.BODY)
        self.assertEqual((status, payload["settings"]["stale_days"], payload["state_version"]), (200, 9, 1))
        for expected in (2, 2):  # the same ID and bytes: applied once, then answered from memory
            status, payload = self.call("PUT", "/api/settings", self.BODY, headers={**WRITE, "x-request-id": "request-0001"})
            self.assertEqual((status, payload["state_version"]), (200, expected))
        self.assertEqual(self.store.version(), 2)
