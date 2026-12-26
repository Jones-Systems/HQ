"""Binding must not wait for reverse DNS before Planner reports readiness,
and reopening a read-only or query-only store must fail closed at startup."""

import http.client
import os
import select
import signal
import socket
import sqlite3
import subprocess
import sys
import time
import unittest
from contextlib import closing
from types import SimpleNamespace
from unittest.mock import patch

from support import ROOT, StoreTestCase

from planning.server import ThreadingHTTPServer
from planning.store import Store


class StartupTests(unittest.TestCase):
    def test_request_threads_and_backlog(self):
        self.assertTrue(ThreadingHTTPServer.daemon_threads)
        self.assertEqual(ThreadingHTTPServer.request_queue_size, 128)

    def assert_bind_without_reverse_dns(self, server_type, bound_address):
        server = SimpleNamespace(server_address=(bound_address[0], 0))

        def bind(instance):
            instance.server_address = bound_address

        with patch("socketserver.TCPServer.server_bind", autospec=True, side_effect=bind) as tcp_bind:
            with patch("socket.getfqdn", side_effect=AssertionError("startup attempted reverse DNS")) as lookup:
                server_type.server_bind(server)

        tcp_bind.assert_called_once_with(server)
        lookup.assert_not_called()
        self.assertEqual(server.server_name, bound_address[0])
        self.assertEqual(server.server_port, bound_address[1])

    def test_ipv4_bind_preserves_assigned_port_without_reverse_dns(self):
        self.assert_bind_without_reverse_dns(ThreadingHTTPServer, ("127.0.0.1", 43210))

    def test_ipv6_subclass_inherits_bind_without_reverse_dns(self):
        server_type = type("ThreadingHTTPServerV6", (ThreadingHTTPServer,), {"address_family": socket.AF_INET6})
        self.assert_bind_without_reverse_dns(server_type, ("::1", 43211, 0, 0))


class StoreStartupTests(StoreTestCase):
    def test_signals_exit_cleanly_with_idle_keep_alive(self):
        self.store.close()
        for sig in (signal.SIGTERM, signal.SIGINT):
            with self.subTest(signal=sig), subprocess.Popen(
                [sys.executable, "-m", "planning", "--data", str(self.db_path), "--port", "0"],
                cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
            ) as process:
                try:
                    self.assertTrue(select.select([process.stdout], [], [], 5)[0], "startup timed out")
                    ready = process.stdout.readline()
                    self.assertIn("Planning hub on http://", ready)
                    host = ready.split("http://")[1].split("/")[0]
                    with closing(http.client.HTTPConnection(host, timeout=3)) as client:
                        client.request("GET", "/api/health")
                        client.getresponse().read()
                        connection = client.sock
                        client.request("GET", "/api/version")
                        response = client.getresponse()
                        response.read()
                        self.assertEqual(response.status, 200)
                        self.assertIsNotNone(connection)
                        self.assertIs(client.sock, connection)
                        start = time.monotonic()
                        process.send_signal(sig)
                        self.assertEqual(process.wait(timeout=3), 0, process.stderr.read())
                        self.assertLess(time.monotonic() - start, 3)
                    self.assertFalse(self.db_path.with_suffix(".sqlite3-wal").exists())
                finally:
                    if process.poll() is None:
                        process.kill()

    def test_reopen_fails_closed_on_readonly_or_query_only_store(self):
        self.store.close()
        real_connect = sqlite3.connect

        with self.subTest(mode="query_only"):
            opened = []

            def connect_query_only(*args, **kwargs):
                conn = real_connect(*args, **kwargs)
                conn.execute("PRAGMA query_only=ON")
                opened.append(conn)
                return conn

            try:
                with patch.object(sqlite3, "connect", connect_query_only), self.assertRaises(sqlite3.OperationalError):
                    Store(self.db_path)
            finally:
                for conn in opened:
                    conn.close()

        with self.subTest(mode="readonly_file"):
            opened = []

            def track_connect(*args, **kwargs):
                conn = real_connect(*args, **kwargs)
                opened.append(conn)
                return conn

            os.chmod(self.db_path, 0o444)
            try:
                with patch.object(sqlite3, "connect", track_connect), self.assertRaises(sqlite3.OperationalError):
                    Store(self.db_path)
            finally:
                for conn in opened:
                    conn.close()
                os.chmod(self.db_path, 0o600)

    def test_reopen_recreates_missing_requests_table_and_rejects_schema_version_change(self):
        self.store.close()
        raw = sqlite3.connect(str(self.db_path), isolation_level=None)
        try:
            raw.execute("DROP TABLE requests")
        finally:
            raw.close()

        reopened = Store(self.db_path)
        try:
            tables = {row[0] for row in reopened._conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            ).fetchall()}
            self.assertIn("requests", tables)
            status, payload, _ = reopened.create_item({"title": "After repair"}, request_id="repair-req-1", fingerprint="fp1")
            self.assertEqual(status, 201)
            self.assertEqual(payload["item"]["title"], "After repair")
        finally:
            reopened.close()

        # Simulate an intervening schema_version change on a concurrent connection before BEGIN IMMEDIATE commits.
        real_connect = sqlite3.connect
        opened = []

        class InterveningConnection:
            def __init__(self, conn, path):
                self._conn = conn
                self._path = path
                self._bumped = False

            def execute(self, sql, *args, **kwargs):
                if sql == "BEGIN IMMEDIATE" and not self._bumped:
                    self._bumped = True
                    other = real_connect(str(self._path), isolation_level=None)
                    try:
                        other.execute("UPDATE meta SET value='99' WHERE key='schema_version'")
                    finally:
                        other.close()
                return self._conn.execute(sql, *args, **kwargs)

            def __getattr__(self, name):
                return getattr(self._conn, name)

        def connect_with_bump(*args, **kwargs):
            conn = real_connect(*args, **kwargs)
            opened.append(conn)
            return InterveningConnection(conn, self.db_path)

        try:
            with patch.object(sqlite3, "connect", connect_with_bump), self.assertRaisesRegex(RuntimeError, "Unsupported planning store schema 99"):
                Store(self.db_path)
        finally:
            for conn in opened:
                conn.close()

    def test_reopen_does_not_conflate_index_name_with_missing_table(self):
        self.store.close()
        raw = sqlite3.connect(str(self.db_path), isolation_level=None)
        try:
            raw.execute("DROP TABLE requests")
            raw.execute("CREATE INDEX requests ON items (id)")
        finally:
            raw.close()

        real_connect = sqlite3.connect
        opened = []

        def track_connect(*args, **kwargs):
            conn = real_connect(*args, **kwargs)
            opened.append(conn)
            return conn

        try:
            with patch.object(sqlite3, "connect", track_connect), self.assertRaises(sqlite3.OperationalError):
                Store(self.db_path)
        finally:
            for conn in opened:
                conn.close()
