"""Loopback host guard and display helpers shared by the CLI launcher and HTTP server."""

from __future__ import annotations

import ipaddress


def is_loopback_host(host: str) -> bool:
    if host.lower() == 'localhost':
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def display_host(host: str) -> str:
    return f'[{host}]' if ':' in host else host
