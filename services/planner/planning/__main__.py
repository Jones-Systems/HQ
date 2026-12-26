"""Run the planning hub: ``python3 -m planning --data /path/outside/source/planning.sqlite3``."""

from __future__ import annotations

import argparse
import ipaddress
import signal
import socket
import sys
import threading
from contextlib import ExitStack
from pathlib import Path

from .server import PUBLIC_DIR, PlanningApp, ThreadingHTTPServer, is_loopback_host, make_handler
from .store import Store


def port_number(value: str) -> int:
    port = int(value)
    if not 0 <= port <= 65535:
        raise argparse.ArgumentTypeError("must be between 0 and 65535")
    return port


def host_header(host: str, port: int) -> str:
    """The Host header a browser sends for ``host:port`` (IPv6 compressed and bracketed)."""
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        return f"{host.lower()}:{port}"
    return f"[{address.compressed}]:{port}" if address.version == 6 else f"{address}:{port}"


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="planning", description="Manual planning hub (loopback only).")
    parser.add_argument("--data", required=True,
                        help="SQLite store path. Must be outside the public/ directory; backups go beside it.")
    parser.add_argument("--host", default="127.0.0.1", help="Loopback address to bind (default 127.0.0.1).")
    parser.add_argument("--port", type=port_number, default=8765, help="Port (default 8765).")
    parser.add_argument("--allowed-host", action="append", default=[], metavar="HOST[:PORT]",
                        help="Extra Host header value to accept, e.g. when a private proxy fronts loopback.")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if not is_loopback_host(args.host):
        print("Refusing to bind a non-loopback address; private hosting needs its own setup.", file=sys.stderr)
        return 2
    data = Path(args.data).expanduser().resolve()
    project_root = PUBLIC_DIR.parent
    if data == PUBLIC_DIR or PUBLIC_DIR in data.parents:
        print("The data file must not live inside public/.", file=sys.stderr)
        return 2
    if project_root in data.parents:
        print(f"Warning: {data} is inside the website source tree; prefer a separate data directory.",
              file=sys.stderr)
    if not data.parent.is_dir():
        print(f"Data directory {data.parent} does not exist.", file=sys.stderr)
        return 2
    server_class = ThreadingHTTPServer
    if ":" in args.host:
        server_class = type("ThreadingHTTPServerV6", (ThreadingHTTPServer,), {"address_family": socket.AF_INET6})
    with ExitStack() as signals, ExitStack() as cleanup:
        store = Store(data)
        cleanup.callback(store.close)
        server = server_class((args.host, args.port), None)
        cleanup.callback(server.server_close)
        port = server.server_address[1]
        bound = host_header(args.host, port)
        app = PlanningApp(store, port=port, extra_hosts=(bound, *args.allowed_host))
        cleanup.callback(app.stop)
        server.RequestHandlerClass = make_handler(app)
        stopping = False

        def stop(signum, frame):
            nonlocal stopping
            if not stopping:
                stopping = True
                # shutdown waits for serve_forever to return on the main thread.
                threading.Thread(target=server.shutdown, daemon=True).start()

        if threading.current_thread() is threading.main_thread():
            for sig in (signal.SIGTERM, signal.SIGINT):
                previous = signal.signal(sig, stop)
                signals.callback(signal.signal, sig, previous)
        print(f"Planning hub on http://{bound}/  (data: {data})", flush=True)
        try:
            server.serve_forever(poll_interval=0.05)
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
