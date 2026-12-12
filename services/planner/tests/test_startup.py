"""Binding must not wait for reverse DNS before Planner reports readiness,
and reopening a read-only or query-only store must fail closed at startup."""

import os
import socket
import sqlite3
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from support import StoreTestCase

from planning.server import ThreadingHTTPServer
from planning.store import Store


class StartupTests(unittest.TestCase):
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
