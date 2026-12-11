"""Deterministic support for the Planner property suites.

A small seeded generator (mulberry32, the same one the CLI property suites
use), an operation-class coverage tally, the fixed seed list, and an in-memory
connection for sending raw bytes to the real request handler. Nothing here is
random at run time: every sequence is a pure function of its seed, so a
failure names the seed and step that reproduce it.

``HQ_PLANNER_PROPERTY_SEEDS`` (comma-separated non-negative integers) adds
exploratory seeds for a local run only; the fixed list is what CI runs.
"""

from __future__ import annotations

import io
import json
import os

PROPERTY_SEEDS = (1, 7, 42, 1337, 20261211)
_MASK = 0xFFFFFFFF


def seeds_under_test() -> list[int]:
    extra = []
    for part in os.environ.get("HQ_PLANNER_PROPERTY_SEEDS", "").split(","):
        part = part.strip()
        if part.isascii() and part.isdigit():
            extra.append(int(part))
    return [*PROPERTY_SEEDS, *extra]


class Rng:
    """mulberry32: 32 bits of state, identical output in Python and JavaScript."""

    def __init__(self, seed: int):
        self._a = seed & _MASK

    def next(self) -> float:
        """A float in [0, 1)."""
        self._a = (self._a + 0x6D2B79F5) & _MASK
        t = self._a
        t = ((t ^ (t >> 15)) * (t | 1)) & _MASK
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & _MASK)) & _MASK
        return (t ^ (t >> 14)) / 4294967296

    def int(self, n: int) -> int:
        """An integer in [0, n)."""
        return int(self.next() * n)

    def between(self, low: int, high: int) -> int:
        """An integer in [low, high]."""
        return low + self.int(high - low + 1)

    def chance(self, p: float) -> bool:
        return self.next() < p

    def pick(self, options):
        if not options:
            raise IndexError("pick from an empty sequence")
        return options[self.int(len(options))]

    def weighted(self, weights: dict):
        """A key chosen in proportion to its weight."""
        total = sum(weights.values())
        roll = self.next() * total
        last = None
        for key, weight in weights.items():
            last = key
            roll -= weight
            if roll < 0:
                return key
        return last

    def shuffled(self, options) -> list:
        out = list(options)
        for i in range(len(out) - 1, 0, -1):
            j = self.int(i + 1)
            out[i], out[j] = out[j], out[i]
        return out

    def sample(self, options, count: int) -> list:
        return self.shuffled(options)[:count]


class Coverage:
    """Counts how often each operation class and outcome path ran, across seeds."""

    def __init__(self):
        self.counts: dict[str, int] = {}

    def hit(self, key: str) -> None:
        self.counts[key] = self.counts.get(key, 0) + 1

    def missing(self, required) -> list[str]:
        return [key for key in required if not self.counts.get(key)]


def context(seed: int, step: int, trace: list[str]) -> str:
    """Failure prefix naming the seed, the step and the most recent operations."""
    recent = "\n  ".join(trace[-12:])
    return f"seed {seed}, step {step}\nlast operations:\n  {recent}\n"


def strict_json(body: bytes):
    """Parse a response the way a browser does: UTF-8 only, and no NaN or Infinity."""
    def refuse(token):
        raise ValueError(f"non-standard JSON token {token}")
    return json.loads(body.decode("utf-8"), parse_constant=refuse)


class Connection:
    """Socket stand-in: the handler reads the request from it and writes its answer to it."""

    def __init__(self, raw: bytes):
        self.rfile = io.BytesIO(raw)
        self.wfile = io.BytesIO()

    def makefile(self, mode, *args, **kwargs):
        return self.rfile if "r" in mode else self.wfile

    def settimeout(self, value):
        pass

    def sendall(self, data):
        self.wfile.write(data)


class Listener:
    """Server stand-in: the handler only asks it for a name and a port."""

    server_name = "test"

    def __init__(self, port: int):
        self.server_port = port


def exchange(handler, raw: bytes, port: int) -> bytes:
    """Everything the real request handler writes in answer to ``raw``. No socket is opened."""
    connection = Connection(raw)
    handler(connection, ("127.0.0.1", 50000), Listener(port))
    return connection.wfile.getvalue()


def answers(out: bytes, head: bool = False) -> list:
    """Split handler output into ``(status, headers, body)`` answers.

    A request line refused before its version was read is answered HTTP/0.9
    style, as a bare body with no status line; that answer, and the one given
    to bytes left over after a short body, comes back as ``(0, None, body)``.
    """
    found = []
    while out:
        if not out.startswith(b"HTTP/"):
            found.append((0, None, out))
            break
        top, separator, rest = out.partition(b"\r\n\r\n")
        if not separator:
            raise AssertionError(f"incomplete response {out[:200]!r}")
        lines = top.decode("latin-1").split("\r\n")
        status = int(lines[0].split(" ")[1])
        if status == 100:  # the interim answer to "Expect: 100-continue"
            out = rest
            continue
        headers = {key.lower(): value for key, value in (line.split(": ", 1) for line in lines[1:])}
        length = 0 if head else int(headers["content-length"])
        found.append((status, headers, rest[:length]))
        out = rest[length:]
    return found
