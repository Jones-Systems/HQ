#!/usr/bin/env python3
"""Serial headless renders of every key screen at 1440x900, light and dark, plus three extra dark palettes.

Usage: python3 render.py [screen ...]   (run from this directory; no arguments renders everything)
"""
import pathlib
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
SCREENS = [
    "social-month", "social-week", "social-day", "social-agenda", "work-month", "work-week", "keyboard", "agenda",
    "day-desk", "recurrence", "recurrence-degraded", "conflicts", "undo", "kanban", "work-card", "work-detail", "timeline",
    "event-states", "motion",
]
# The default dark palette is Warm Graphite. These show the other three on one screen each.
PALETTES = [("social-week", "harbor"), ("day-desk", "sage"), ("kanban", "slate")]


def shot(out: pathlib.Path, query: str) -> bool:
    cmd = [
        "chromium", "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
        "--window-size=1440,900", f"--screenshot={out}", f"file://{HERE}/index.html?{query}",
    ]
    try:
        subprocess.run(cmd, check=True, timeout=90, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return True
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
        return False


def main() -> int:
    wanted = sys.argv[1:] or SCREENS
    jobs = [(f"{s}-{t}.png", f"theme={t}&screen={s}") for s in wanted for t in ("light", "dark")]
    jobs += [(f"{s}-dark-{p}.png", f"theme=dark&palette={p}&screen={s}") for s, p in PALETTES if s in wanted]
    (HERE / "renders").mkdir(exist_ok=True)
    failed = [name for name, query in jobs if not shot(HERE / "renders" / name, query)]
    print(f"rendered {len(jobs) - len(failed)} of {len(jobs)}; failed: {failed or 'none'}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
