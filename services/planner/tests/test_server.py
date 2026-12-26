"""HTTP boundary checks through the transport-independent PlanningApp (no
socket or server process is started)."""

from __future__ import annotations

import base64
import io
import json
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

from support import StoreTestCase

from planning.server import MAX_BODY, REPLAY_MAX_BODY, PlanningApp, ThreadingHTTPServer, is_loopback_host, make_handler

PORT = 8765
HOST = f"127.0.0.1:{PORT}"


class ServerBinding(unittest.TestCase):
    def test_bound_address_metadata_does_not_require_reverse_dns(self):
        for address in (("127.0.0.1", 43210), ("::1", 43211, 0, 0)):
            with self.subTest(address=address):
                server = object.__new__(ThreadingHTTPServer)
                server.server_address = (address[0], 0)

                def bind(instance):
                    instance.server_address = address

                with patch("socketserver.TCPServer.server_bind", autospec=True, side_effect=bind) as binding, \
                     patch("socket.getfqdn", side_effect=AssertionError("reverse DNS must not gate startup")):
                    server.server_bind()
                binding.assert_called_once_with(server)
                self.assertEqual(server.server_address, address)
                self.assertEqual(server.server_name, address[0])
                self.assertEqual(server.server_port, address[1])


class AppTestCase(StoreTestCase):
    def setUp(self):
        super().setUp()
        self.app = PlanningApp(self.store, port=PORT)
        self.counter = 0

    def call(self, method, path, body=None, headers=None, raw=None):
        h = {"host": HOST}
        if method != "GET":
            h.update({"content-type": "application/json", "x-planning-request": "1"})
        h.update(headers or {})
        data = raw if raw is not None else (json.dumps(body).encode() if body is not None else b"")
        resp = self.app.handle(method, path, {k.lower(): v for k, v in h.items() if v is not None}, data)
        try:
            payload = json.loads(resp.body) if resp.headers["Content-Type"].startswith("application/json") else resp.body
        except ValueError:
            payload = resp.body
        return resp, payload


class Shutdown(AppTestCase):
    def test_stalled_response_cannot_hold_shutdown_indefinitely(self):
        with ThreadPoolExecutor(max_workers=1) as pool, self.app.response_slot():
            stopping = pool.submit(self.app.stop, response_timeout=0.01)
            stopping.result(timeout=1)
            self.assertEqual(self.call("GET", "/api/version")[0].status, 503)

    def test_stop_drains_active_calls_and_refuses_late_requests(self):
        reading = threading.Event()
        release = threading.Event()
        draining = threading.Event()
        snapshot = self.store.snapshot
        wait = self.app._requests.wait

        def paused_snapshot():
            reading.set()
            self.assertTrue(release.wait(3))
            return snapshot()

        def wait_for_request(timeout=None):
            draining.set()
            self.assertTrue(wait(timeout=3))

        with ThreadPoolExecutor(max_workers=2) as pool, \
                patch.object(self.store, "snapshot", paused_snapshot), \
                patch.object(self.app._requests, "wait", wait_for_request):
            active = pool.submit(self.call, "GET", "/api/state")
            try:
                self.assertTrue(reading.wait(3))
                stopping = pool.submit(self.app.stop)
                self.assertTrue(draining.wait(3))
                self.assertFalse(stopping.done())
                self.assertEqual(self.call("GET", "/api/version")[0].status, 503)
            finally:
                release.set()
            self.assertEqual(active.result(timeout=3)[0].status, 200)
            stopping.result(timeout=3)
        self.store.close()
        self.assertEqual(self.call("GET", "/api/version")[0].status, 503)


class StaticFiles(AppTestCase):
    def test_index_and_assets_served_with_types(self):
        resp, body = self.call("GET", "/")
        self.assertEqual(resp.status, 200)
        self.assertTrue(resp.headers["Content-Type"].startswith("text/html"))
        self.assertIn(b"/js/app.js", body)
        resp, _ = self.call("GET", "/js/app.js")
        self.assertTrue(resp.headers["Content-Type"].startswith("text/javascript"))

    def test_traversal_hidden_and_source_paths_are_not_served(self):
        for path in ("/../planning/store.py", "/css/../../planning/store.py", "/%2e%2e/planning/store.py",
                     "/.hidden", "/planning.sqlite3", "/planning/server.py", "/js/../../tests/test_store.py",
                     "/js\\..\\..\\planning\\store.py", "/nope.txt"):
            with self.subTest(path=path):
                resp, _ = self.call("GET", path)
                self.assertEqual(resp.status, 404)

    def test_unservable_names_are_not_found_not_server_errors(self):
        # An over-long component makes the filesystem raise ENAMETOOLONG.
        resp, _ = self.call("GET", "/" + "a" * 300 + ".js")
        self.assertEqual(resp.status, 404)

    def test_unknown_host_refused(self):
        resp, _ = self.call("GET", "/", headers={"host": "evil.example:8765"})
        self.assertEqual(resp.status, 421)
        app = PlanningApp(self.store, port=PORT, extra_hosts=("planning.tailnet.example",))
        resp = app.handle("GET", "/api/version", {"host": "planning.tailnet.example"}, b"")
        self.assertEqual(resp.status, 200)

    def test_loopback_detection(self):
        self.assertTrue(all(map(is_loopback_host, ["127.0.0.1", "::1", "localhost", "127.0.0.2"])))
        self.assertFalse(any(map(is_loopback_host, ["0.0.0.0", "192.168.1.5", "example.com", "::"])))


class MutationGuards(AppTestCase):
    def test_https_allowed_host_can_create_update_and_read_back(self):
        host = "planning.tailnet.example:8445"
        self.app = PlanningApp(self.store, port=PORT, extra_hosts=(host,))
        headers = {"host": host, "origin": f"https://{host}", "sec-fetch-site": "same-origin"}
        resp, created = self.call("POST", "/api/items", {"fields": {"title": "HTTPS save"}}, headers=headers)
        self.assertEqual(resp.status, 201)
        item = created["item"]
        resp, updated = self.call("PATCH", f"/api/items/{item['id']}",
                                  {"revision": item["revision"], "patch": {"title": "HTTPS edit"}}, headers=headers)
        self.assertEqual(resp.status, 200)
        resp, snapshot = self.call("GET", "/api/state", headers={"host": host})
        self.assertEqual(resp.status, 200)
        self.assertEqual(snapshot["items"][0]["title"], "HTTPS edit")
        self.assertEqual(snapshot["items"][0]["revision"], updated["item"]["revision"])

    def test_https_preserves_host_origin_and_mutation_guards(self):
        host = "planning.tailnet.example:8445"
        self.app = PlanningApp(self.store, port=PORT, extra_hosts=(host,))
        headers = {"host": host, "origin": f"https://{host}", "sec-fetch-site": "same-origin"}
        cases = [
            ({"host": "unapproved.tailnet.example:8445",
              "origin": "https://unapproved.tailnet.example:8445"}, 421),
            ({"origin": "https://other.tailnet.example:8445"}, 403),
            ({"origin": "https://planning.tailnet.example:8446"}, 403),
            ({"origin": "https://planning.tailnet.example"}, 403),
            ({"origin": f"ftp://{host}"}, 403),
            ({"origin": "null"}, 403),
            ({"x-planning-request": None}, 403),
            ({"content-type": "text/plain"}, 415),
            ({"sec-fetch-site": "cross-site"}, 403),
        ]
        for overrides, status in cases:
            with self.subTest(overrides=overrides):
                resp, _ = self.call("POST", "/api/items", {"fields": {"title": "Rejected"}},
                                    headers={**headers, **overrides})
                self.assertEqual(resp.status, status)
        self.assertEqual(self.store.snapshot()["items"], [])

    def test_requires_custom_header_json_and_same_origin(self):
        body = {"fields": {"title": "x"}}
        cases = [
            ({"x-planning-request": None}, 403),
            ({"content-type": "text/plain"}, 415),
            ({"content-type": "application/x-www-form-urlencoded"}, 415),
            ({"origin": "http://evil.example"}, 403),
            ({"origin": "null"}, 403),
            ({"sec-fetch-site": "cross-site"}, 403),
        ]
        for headers, status in cases:
            with self.subTest(headers=headers):
                resp, _ = self.call("POST", "/api/items", body, headers=headers)
                self.assertEqual(resp.status, status)
        self.assertEqual(self.store.snapshot()["items"], [])
        resp, _ = self.call("POST", "/api/items", body, headers={"origin": f"http://{HOST}", "sec-fetch-site": "same-origin"})
        self.assertEqual(resp.status, 201)

    def test_body_limits_and_bad_json(self):
        resp, _ = self.call("POST", "/api/items", raw=b"{" + b" " * MAX_BODY + b"}")
        self.assertEqual(resp.status, 413)
        resp, _ = self.call("POST", "/api/items", raw=b"{not json")
        self.assertEqual(resp.status, 400)
        resp, _ = self.call("POST", "/api/items", raw=b"[1]")
        self.assertEqual(resp.status, 400)

    def test_deeply_nested_json_is_bad_json_not_server_error(self):
        nested = b"[" * 100_000 + b"]" * 100_000
        self.assertLessEqual(len(nested), MAX_BODY)
        resp, data = self.call("POST", "/api/items", raw=nested)
        self.assertEqual((resp.status, data["error"]), (400, "bad_json"))
        envelope = {"mode": "lookup", "request_id": "request-0001", "method": "POST", "path": "/api/items",
                    "body_b64": base64.b64encode(nested).decode(), "sent_after_version": 0}
        resp, data = self.call("POST", "/api/requests/replay", envelope)
        self.assertEqual((resp.status, data["error"]), (400, "bad_json"))
        self.assertEqual(self.store.version(), 0)

    def test_unsupported_methods(self):
        resp, _ = self.call("DELETE", "/api/items")
        self.assertEqual(resp.status, 405)
        resp, _ = self.call("POST", "/index.html", {})
        self.assertEqual(resp.status, 405)


class ApiFlow(AppTestCase):
    def test_create_patch_move_and_read_back(self):
        resp, created = self.call("POST", "/api/items", {"fields": {"title": "<img src=x onerror=alert(1)>"}},
                                  headers={"x-request-id": "req-00000001"})
        self.assertEqual(resp.status, 201)
        item = created["item"]
        # Owner text is stored verbatim; the client renders it as text.
        self.assertEqual(item["title"], "<img src=x onerror=alert(1)>")
        resp, again = self.call("POST", "/api/items", {"fields": {"title": "<img src=x onerror=alert(1)>"}},
                                headers={"x-request-id": "req-00000001"})
        self.assertEqual((resp.status, resp.headers.get("X-Replayed")), (201, "1"))
        self.assertEqual(again["item"]["id"], item["id"])

        resp, patched = self.call("PATCH", f"/api/items/{item['id']}", {"revision": 1, "patch": {"horizon": "now"}})
        self.assertEqual((resp.status, patched["item"]["horizon"]), (200, "now"))
        resp, conflict = self.call("PATCH", f"/api/items/{item['id']}", {"revision": 1, "patch": {"horizon": "soon"}})
        self.assertEqual((resp.status, conflict["error"]), (409, "revision_conflict"))
        self.assertEqual(conflict["current"]["horizon"], "now")

        resp, moved = self.call("POST", f"/api/items/{item['id']}/move", {"revision": 2, "status": "active", "place": "top"})
        self.assertEqual(moved["item"]["status"], "active")
        resp, snap = self.call("GET", "/api/state")
        self.assertEqual(snap["items"][0]["status"], "active")
        self.assertEqual(snap["state_version"], moved["state_version"])
        resp, hist = self.call("GET", f"/api/items/{item['id']}/history")
        self.assertEqual([h["action"] for h in hist["history"]], ["moved", "updated", "created"])

    def test_validation_errors_are_structured(self):
        resp, payload = self.call("POST", "/api/items", {"fields": {"title": ""}})
        self.assertEqual(resp.status, 400)
        self.assertEqual(payload["errors"][0]["field"], "title")

    def test_export_and_guarded_import(self):
        self.call("POST", "/api/items", {"fields": {"title": "Keep"}})
        resp, exported = self.call("GET", "/api/export")
        self.assertIn("attachment", resp.headers["Content-Disposition"])
        resp, payload = self.call("POST", "/api/import", {"mode": "replace", "data": exported})
        self.assertEqual((resp.status, payload["error"]), (400, "confirmation_required"))
        resp, preview = self.call("POST", "/api/import/preview", {"data": exported})
        self.assertEqual(preview["incoming"], 1)
        resp, done = self.call("POST", "/api/import", {"mode": "replace", "data": exported, "confirm": "replace"})
        self.assertEqual(resp.status, 200)
        resp, backups = self.call("GET", "/api/backups")
        self.assertEqual(backups["backups"][0]["name"], done["backup"])
        resp, md = self.call("GET", "/api/export.md")
        self.assertIn(b"### Keep", md)

    def test_unknown_item_and_endpoint(self):
        resp, _ = self.call("GET", "/api/items/abcdef123456")
        self.assertEqual(resp.status, 404)
        resp, _ = self.call("GET", "/api/nothing")
        self.assertEqual(resp.status, 404)

    def test_request_id_pattern_matches_the_whole_value(self):
        # "$" alone also matches before a trailing newline.
        resp, data = self.call("POST", "/api/items", {"fields": {"title": "Again"}},
                               headers={"x-request-id": "request-0001\n"})
        self.assertEqual((resp.status, data["error"]), (400, "bad_request_id"))

    def test_head_on_api_reads_mirrors_get(self):
        for path in ("/api/state", "/api/version", "/api/export"):
            with self.subTest(path=path):
                get, _ = self.call("GET", path)
                head, _ = self.call("HEAD", path)
                self.assertEqual((head.status, head.headers), (get.status, get.headers))
        resp, _ = self.call("HEAD", "/api/nothing")
        self.assertEqual(resp.status, 404)


class BatchAndReplayApi(AppTestCase):
    def envelope(self, raw=b'{"fields":{"title":"Once"}}', **overrides):
        return {"mode": "resend", "request_id": "request-0001", "method": "POST", "path": "/api/items",
                "body_b64": base64.b64encode(raw).decode(), "sent_after_version": 0, **overrides}

    def test_capabilities_and_batch_replay_exact_bytes(self):
        for path in ("/api/version", "/api/state"):
            resp, data = self.call("GET", path)
            self.assertEqual(data["api"], 2)
            self.assertEqual(data["features"], ["items.batch_create", "requests.replay", "hq-references-v1"])
            self.assertEqual(data["request_retention"], {"max": 2000, "evicted_through_version": 0})
        raw = b'{"items":[{"title":"A"},{"title":"B"}]}'
        headers = {"x-request-id": "request-0001"}
        resp, first = self.call("POST", "/api/items/batch", raw=raw, headers=headers)
        self.assertEqual(resp.status, 201)
        resp, again = self.call("POST", "/api/items/batch", raw=raw, headers=headers)
        self.assertEqual((resp.status, resp.headers["X-Replayed"], again), (201, "1", first))
        resp, data = self.call("POST", "/api/items/batch", raw=raw + b" ", headers=headers)
        self.assertEqual((resp.status, data["error"]), (422, "request_id_reused"))
        resp, data = self.call("POST", "/api/requests/replay", self.envelope(raw, path="/api/items/batch"))
        self.assertEqual((resp.status, data["outcome"], data["response"]), (200, "replayed", first))

    def test_batch_closed_shape_limits_and_validation(self):
        bad = ({}, {"items": []}, {"items": [{"title": "x"}] * 51},
               {"items": [{"title": "x"}], "extra": 1}, {"items": [{"title": "x"}], "dry_run": 1},
               {"items": [None, {"title": "", "kind": "bad"}]})
        for body in bad:
            with self.subTest(body=str(body)[:80]):
                resp, _ = self.call("POST", "/api/items/batch", body)
                self.assertEqual(resp.status, 400)
        resp, _ = self.call("POST", "/api/items/batch", raw=b" " * (MAX_BODY + 1))
        self.assertEqual(resp.status, 413)
        resp, dry = self.call("POST", "/api/items/batch", {"items": [{"title": "A"}] * 50, "dry_run": True})
        self.assertEqual((resp.status, dry["count"], self.store.version()), (200, 50, 0))
        self.assertEqual(self.store.snapshot()["items"], [])
        resp, result = self.call("POST", "/api/items/batch", {"items": [{"title": str(i)} for i in range(50)]})
        self.assertEqual((resp.status, len(result["items"])), (201, 50))

    def test_replay_resend_then_late_original(self):
        raw = b'{ "fields": {"title": "Once"}}'
        envelope = self.envelope(raw)
        resp, data = self.call("POST", "/api/requests/replay", {**envelope, "mode": "lookup"})
        self.assertEqual(data, {"outcome": "not_applied"})
        resp, data = self.call("POST", "/api/requests/replay", envelope)
        self.assertEqual((resp.status, data["outcome"]), (200, "applied_now"))
        resp, original = self.call("POST", "/api/items", raw=raw, headers={"x-request-id": "request-0001"})
        self.assertEqual((resp.status, resp.headers["X-Replayed"], original), (201, "1", data["response"]))
        self.assertEqual((self.store.version(), len(self.store.snapshot()["items"])), (1, 1))
        resp, data = self.call("POST", "/api/requests/replay", self.envelope(raw + b" "))
        self.assertEqual((resp.status, data["error"]), (422, "request_id_reused"))

    def test_replay_envelope_rejections_and_caps(self):
        cases = [(self.envelope(path="/api/examples"), 400, "not_replayable"),
                 (self.envelope(path="/api/items?x=1"), 400, "not_replayable"),
                 (self.envelope(body_b64="%%%"), 400, "invalid"),
                 (self.envelope(b"[]"), 400, "bad_json"),
                 (self.envelope(b"{bad"), 400, "bad_json"),
                 (self.envelope(extra=True), 400, "invalid"),
                 (self.envelope(sent_after_version=True), 400, "invalid"),
                 (self.envelope(sent_after_version=1), 400, "invalid"),
                 (self.envelope(sent_after_version=None), 409, "replay_indeterminate"),
                 (self.envelope(b" " * (MAX_BODY + 1)), 413, "too_large")]
        for body, status, code in cases:
            with self.subTest(code=code, status=status):
                resp, data = self.call("POST", "/api/requests/replay", body)
                self.assertEqual((resp.status, data["error"]), (status, code))
        resp, data = self.call("POST", "/api/requests/replay", self.envelope(), headers={"x-request-id": "request-0002"})
        self.assertEqual((resp.status, data["error"]), (400, "bad_request_id"))
        resp, _ = self.call("POST", "/api/requests/replay", raw=b" " * (REPLAY_MAX_BODY + 1))
        self.assertEqual(resp.status, 413)
        self.assertEqual(self.store.version(), 0)

    def test_new_routes_preserve_all_mutation_guards(self):
        for path, body in (("/api/items/batch", {"items": [{"title": "A"}]}),
                           ("/api/requests/replay", self.envelope())):
            for headers, expected in (({"host": "evil.example"}, 421), ({"origin": "http://evil.example"}, 403),
                                      ({"x-planning-request": None}, 403), ({"content-type": "text/plain"}, 415),
                                      ({"sec-fetch-site": "cross-site"}, 403)):
                with self.subTest(path=path, headers=headers):
                    resp, _ = self.call("POST", path, body, headers=headers)
                    self.assertEqual(resp.status, expected)
        self.assertEqual(self.store.version(), 0)


class _FakeConnection:
    """Socket stand-in: BaseHTTPRequestHandler reads/writes through makefile()."""

    def __init__(self, raw: bytes):
        self.rfile = io.BytesIO(raw)
        self.wfile = io.BytesIO()

    def makefile(self, mode, *args, **kwargs):
        return self.rfile if "r" in mode else self.wfile

    def settimeout(self, value):
        self.timeout = value

    def sendall(self, data):
        self.wfile.write(data)


class _FakeServer:
    server_name = "test"
    server_port = PORT


class HandlerTransport(AppTestCase):
    """Drives the real request handler in-process; no socket is opened."""

    def test_stop_waits_for_export_through_final_flush(self):
        self.create(title="In flight")
        flushing = threading.Event()
        release = threading.Event()
        draining = threading.Event()
        wait = self.app._requests.wait
        conn = _FakeConnection(f"GET /api/export HTTP/1.1\r\nHost: {HOST}\r\nConnection: close\r\n\r\n".encode())
        handler = make_handler(self.app)
        handler.log_message = lambda *args: None
        handler.wbufsize = 8192  # Use the connection's makefile for buffered writes.

        def flush():
            flushing.set()
            self.assertTrue(release.wait(3))

        def wait_for_write(timeout=None):
            draining.set()
            return wait(timeout)

        conn.wfile.flush = flush
        with ThreadPoolExecutor(max_workers=2) as pool, \
                patch.object(self.app._requests, "wait", wait_for_write):
            active = pool.submit(handler, conn, ("127.0.0.1", 50000), _FakeServer())
            try:
                self.assertTrue(flushing.wait(3))
                head, _, body = conn.wfile.getvalue().partition(b"\r\n\r\n")
                self.assertIn(f"Content-Length: {len(body)}".encode(), head)
                self.assertEqual(json.loads(body)["items"][0]["title"], "In flight")
                stopping = pool.submit(self.app.stop)
                stopping.add_done_callback(lambda _: draining.set())
                self.assertTrue(draining.wait(3))
                self.assertFalse(stopping.done(), "shutdown returned before the response flushed")
            finally:
                release.set()
            active.result(timeout=3)
            stopping.result(timeout=3)

    def raw(self, request: bytes) -> tuple[str, dict, bytes]:
        handler_cls = make_handler(self.app)
        conn = _FakeConnection(request)
        handler_cls.log_message = lambda *a, **k: None
        handler_cls(conn, ("127.0.0.1", 50000), _FakeServer())
        head, _, body = conn.wfile.getvalue().partition(b"\r\n\r\n")
        lines = head.decode().split("\r\n")
        headers = {}
        for line in lines[1:]:
            key, _, value = line.partition(": ")
            headers[key.lower()] = value
        return lines[0], headers, body

    def test_security_headers_and_head(self):
        status, headers, body = self.raw(f"GET / HTTP/1.1\r\nHost: {HOST}\r\nConnection: close\r\n\r\n".encode())
        self.assertIn("200", status)
        self.assertIn("default-src 'self'", headers["content-security-policy"])
        self.assertEqual(headers["x-content-type-options"], "nosniff")
        self.assertEqual(headers["x-frame-options"], "DENY")
        self.assertTrue(body.startswith(b"<!doctype html>"))
        status, headers, body = self.raw(f"HEAD / HTTP/1.1\r\nHost: {HOST}\r\nConnection: close\r\n\r\n".encode())
        self.assertIn("200", status)
        self.assertEqual(body, b"")

    def test_unhandled_read_error_stays_opaque_and_is_logged_with_traceback(self):
        from planning.dates import DateError

        def broken_snapshot():
            raise DateError("time", "Synthetic derivation failure.")

        self.store.snapshot = broken_snapshot
        logged = []
        handler_cls = make_handler(self.app)
        handler_cls.log_message = lambda _self, fmt, *args: logged.append(fmt % args)
        conn = _FakeConnection(f"GET /api/state HTTP/1.1\r\nHost: {HOST}\r\nConnection: close\r\n\r\n".encode())
        handler_cls(conn, ("127.0.0.1", 50000), _FakeServer())
        head, _, body = conn.wfile.getvalue().partition(b"\r\n\r\n")
        self.assertIn(b" 500 ", head.split(b"\r\n")[0])
        self.assertEqual(json.loads(body), {"error": "server_error", "message": "The server hit an unexpected error."})
        self.assertNotIn(b"Synthetic", body)
        log = "\n".join(logged)
        self.assertIn("GET /api/state", log)
        self.assertIn("DateError", log)
        self.assertIn("broken_snapshot", log)

    def test_idle_or_stalled_connections_time_out(self):
        handler_cls = make_handler(self.app)
        self.assertEqual(handler_cls.timeout, 30)

        class StalledBody(io.BytesIO):
            def read(self, size=-1):
                raise TimeoutError("timed out")

        payload = b'{"fields": {"title": "Never arrives"}}'
        conn = _FakeConnection(b"")
        conn.rfile = StalledBody(
            (f"POST /api/items HTTP/1.1\r\nHost: {HOST}\r\nContent-Type: application/json\r\n"
             f"X-Planning-Request: 1\r\nContent-Length: {len(payload)}\r\n\r\n").encode())
        handler_cls.log_message = lambda *a, **k: None
        handler = handler_cls(conn, ("127.0.0.1", 50000), _FakeServer())
        self.assertTrue(handler.close_connection)
        self.assertEqual(conn.wfile.getvalue(), b"")
        self.assertEqual(self.store.snapshot()["items"], [])

    def test_replay_handler_outer_limit(self):
        body = json.dumps({"mode": "lookup", "request_id": "request-0001", "method": "POST", "path": "/api/items",
                           "body_b64": base64.b64encode(b" " * (MAX_BODY - 2) + b"{}").decode(),
                           "sent_after_version": 0}).encode()
        self.assertGreater(len(body), MAX_BODY)
        request = (f"POST /api/requests/replay HTTP/1.1\r\nHost: {HOST}\r\nContent-Type: application/json\r\n"
                   f"X-Planning-Request: 1\r\nContent-Length: {len(body)}\r\nConnection: close\r\n\r\n").encode() + body
        status, _, result = self.raw(request)
        self.assertIn("200", status)
        self.assertEqual(json.loads(result), {"outcome": "not_applied"})
        request = (f"POST /api/requests/replay HTTP/1.1\r\nHost: {HOST}\r\n"
                   f"Content-Length: {REPLAY_MAX_BODY + 1}\r\n\r\n").encode()
        self.assertIn("413", self.raw(request)[0])

    def test_post_round_trip_and_length_guards(self):
        payload = json.dumps({"fields": {"title": "Over the wire"}}).encode()
        request = (f"POST /api/items HTTP/1.1\r\nHost: {HOST}\r\nContent-Type: application/json\r\n"
                   f"X-Planning-Request: 1\r\nContent-Length: {len(payload)}\r\nConnection: close\r\n\r\n").encode() + payload
        status, headers, body = self.raw(request)
        self.assertIn("201", status)
        self.assertEqual(headers["cache-control"], "no-store")
        self.assertEqual(json.loads(body)["item"]["title"], "Over the wire")

        too_big = (f"POST /api/items HTTP/1.1\r\nHost: {HOST}\r\nContent-Type: application/json\r\n"
                   f"X-Planning-Request: 1\r\nContent-Length: {MAX_BODY + 1}\r\n\r\n").encode()
        status, _, _ = self.raw(too_big)
        self.assertIn("413", status)
        chunked = (f"POST /api/items HTTP/1.1\r\nHost: {HOST}\r\nContent-Type: application/json\r\n"
                   f"X-Planning-Request: 1\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\n").encode()
        status, _, _ = self.raw(chunked)
        self.assertIn("411", status)
        self.assertEqual(len(self.store.snapshot()["items"]), 1)

    def post(self, payload: bytes, *header_lines: str, target: str = "/api/items") -> tuple[str, dict, bytes]:
        head = "".join(f"{line}\r\n" for line in header_lines)
        return self.raw((f"POST {target} HTTP/1.1\r\nHost: {HOST}\r\nContent-Type: application/json\r\n"
                         f"X-Planning-Request: 1\r\n{head}Connection: close\r\n\r\n").encode() + payload)

    def test_body_shorter_than_content_length_is_not_applied(self):
        # The client stopped early; the bytes that did arrive happen to parse.
        payload = b'{"fields": {"title": "Cut short"}}  '
        status, headers, body = self.post(payload, f"Content-Length: {len(payload) + 20}")
        self.assertIn("400", status)
        self.assertEqual(headers["connection"], "close")
        self.assertEqual(json.loads(body)["error"], "bad_request")
        self.assertEqual(self.store.snapshot()["items"], [])

    def test_malformed_or_repeated_framing_headers_are_refused(self):
        payload = b'{"fields": {"title": "Framed"}}'
        n = len(payload)
        cases = {"abc": [f"Content-Length: {n}x"], "sign": [f"Content-Length: +{n}"],
                 "negative": ["Content-Length: -1"], "underscore": [f"Content-Length: {n // 10}_{n % 10}"],
                 "repeated": [f"Content-Length: {n}", "Content-Length: 0"],
                 "repeated host": [f"Host: {HOST}"]}
        for name, lines in cases.items():
            with self.subTest(name):
                status, headers, body = self.post(payload, *lines)
                self.assertIn("400", status)
                self.assertEqual(headers["connection"], "close")
                self.assertEqual(json.loads(body)["error"], "bad_request")
        self.assertEqual(self.store.snapshot()["items"], [])
        status, _, _ = self.post(payload, f"Content-Length:  {n} ")
        self.assertIn("201", status)

    def test_absolute_form_target_gets_the_route_body_limit(self):
        padded = json.dumps({"data": self.store.export()}).encode() + b" " * MAX_BODY
        status, _, body = self.post(padded, f"Content-Length: {len(padded)}",
                                    target=f"http://{HOST}/api/import/preview")
        self.assertIn("200", status, body[:200])

    def test_protocol_errors_are_json_with_security_headers(self):
        status, headers, body = self.raw(f"OPTIONS /api/items HTTP/1.1\r\nHost: {HOST}\r\n"
                                         f"Origin: http://evil.example\r\n"
                                         f"Access-Control-Request-Method: POST\r\n\r\n".encode())
        self.assertIn("501", status)
        self.assertTrue(headers["content-type"].startswith("application/json"))
        self.assertEqual(headers["x-content-type-options"], "nosniff")
        self.assertIn("default-src 'self'", headers["content-security-policy"])
        self.assertEqual(headers["connection"], "close")
        self.assertFalse(any(k.startswith("access-control-") for k in headers))
        self.assertEqual(json.loads(body)["error"], "not_implemented")
        self.assertNotIn(b"OPTIONS", body)
        status, headers, body = self.raw(f"GET / HTTP/1.1\r\nHost: {HOST}\r\n"
                                         f"X-Filler: {'x' * 70_000}\r\n\r\n".encode())
        self.assertIn("431", status)
        self.assertEqual(headers["x-content-type-options"], "nosniff")
        self.assertEqual(json.loads(body)["error"], "bad_request")


class CliGuards(StoreTestCase):
    """Refusals happen before any socket is bound."""

    def test_refuses_public_dir_and_non_loopback(self):
        import contextlib

        from planning.__main__ import main
        from planning.server import PUBLIC_DIR

        quiet = io.StringIO()
        with contextlib.redirect_stderr(quiet):
            self.assertEqual(main(["--data", str(PUBLIC_DIR / "planning.sqlite3")]), 2)
            self.assertEqual(main(["--data", str(self.db_path), "--host", "0.0.0.0"]), 2)
            self.assertEqual(main(["--data", str(self.db_path.parent / "missing" / "x.sqlite3")]), 2)
        self.assertFalse((PUBLIC_DIR / "planning.sqlite3").exists())

    def test_bound_loopback_host_is_an_allowed_host(self):
        import contextlib
        from unittest import mock

        import planning.__main__ as entry

        apps, statuses, real_app = [], [], entry.PlanningApp

        class FakeServer:
            def __init__(self, address, handler):
                self.server_address = (address[0], 43210)

            def serve_forever(self, poll_interval=0.5):
                statuses.append([apps[-1].handle("GET", "/api/version", {"host": host}, b"").status
                                 for host in (host_header, "127.0.0.3:43210")])
                raise KeyboardInterrupt

            def server_close(self):
                pass

        def capture(*args, **kwargs):
            apps.append(real_app(*args, **kwargs))
            return apps[-1]

        cases = (("127.0.0.2", "127.0.0.2:43210"), ("0:0:0:0:0:0:0:1", "[::1]:43210"),
                 ("localhost", "localhost:43210"))
        for bound, host_header in cases:
            with self.subTest(bound=bound), mock.patch.object(entry, "ThreadingHTTPServer", FakeServer), \
                    mock.patch.object(entry, "PlanningApp", capture), contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(entry.main(["--data", str(self.db_path.parent / "bound.sqlite3"),
                                             "--host", bound, "--port", "0"]), 0)
                self.assertEqual(statuses[-1], [200, 421])

    def test_out_of_range_port_is_a_usage_error_before_the_store_opens(self):
        import contextlib

        from planning.__main__ import main

        data = self.db_path.parent / "unopened.sqlite3"
        for port in ("70000", "-1", "http"):
            with self.subTest(port=port), contextlib.redirect_stderr(io.StringIO()):
                with self.assertRaises(SystemExit) as raised:
                    main(["--data", str(data), "--port", port])
                self.assertEqual(raised.exception.code, 2)
        self.assertFalse(data.exists())


if __name__ == "__main__":
    unittest.main()
