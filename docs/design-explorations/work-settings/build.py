#!/usr/bin/env python3
"""Build the self-contained Work › Planner settings layout comparison.

Inlines the current `@hq/ui` tokens, the shared kit stylesheet and the Warm Graphite dark palette into
`src/prototype.html`, so every option is skinned by the same existing system and only layout differs.
Standard library only; reads repository files and writes one HTML file beside this script.
"""
from __future__ import annotations

import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
TOKENS = ROOT / "packages/hq-ui/src/tokens/hq-tokens.css"
KIT = ROOT / "packages/hq-ui/src/components/hq-ui.css"
PALETTES = ROOT / "packages/hq-ui/src/palettes.ts"
SOURCE = HERE / "src/prototype.html"
OUTPUT = HERE / "work-settings-options.html"


def alpha(hex_color: str, a: float) -> str:
    r, g, b = (int(hex_color[i:i + 2], 16) for i in (1, 3, 5))
    return f"rgba({r}, {g}, {b}, {a})"


def graphite_css() -> str:
    """Warm Graphite through the same role mapping as `paletteTokens` in palettes.ts."""
    text = PALETTES.read_text(encoding="utf-8")
    block = re.search(r"graphite:\s*\{.*?colors:\s*\{(.*?)\}", text, re.S)
    if not block:
        sys.exit("Warm Graphite palette not found in palettes.ts")
    c = dict(re.findall(r"(\w+):\s*'(#[0-9A-Fa-f]{6})'", block.group(1)))
    roles = {
        "canvas": c["canvas"], "nav": c["nav"], "surface": c["surface"],
        "surface-raised": c["raised"], "surface-overlay": c["raised"], "surface-sunken": c["sunken"],
        "surface-hover": alpha(c["text"], 0.07), "surface-pressed": alpha(c["text"], 0.12),
        "surface-selected": c["selected"], "border": c["border"], "border-strong": c["border"],
        "border-control": c["controlBorder"], "border-control-hover": c["controlBorderHover"],
        "control": c["control"], "control-hover": c["controlHover"], "control-pressed": c["controlPressed"],
        "control-disabled": c["disabledFill"], "text": c["text"], "text-muted": c["muted"],
        "text-subtle": c["subtle"], "text-disabled": c["disabled"], "text-selected": c["selectedText"],
        "accent": c["accent"], "accent-hover": c["accentHover"], "accent-pressed": c["accentPressed"],
        "accent-edge": alpha(c["accent"], 0), "on-accent": c["onAccent"], "accent-text": c["accentText"],
        "accent-strong": c["accent"], "accent-soft": alpha(c["accent"], 0.14), "focus": c["focus"],
        "selection": alpha(c["accent"], 0.3), "success": c["success"], "success-soft": alpha(c["success"], 0.14),
        "warning": c["warning"], "warning-soft": alpha(c["warning"], 0.14), "danger": c["danger"],
        "danger-soft": alpha(c["danger"], 0.14), "danger-fill": c["dangerFill"], "on-danger": "#FFFFFF",
        "info": c["info"], "info-soft": alpha(c["info"], 0.14), "skeleton": alpha(c["text"], 0.07),
        "skeleton-sheen": alpha(c["text"], 0.12), "scrim": "rgba(0, 0, 0, 0.5)",
    }
    body = " ".join(f"--hq-{k}: {v};" for k, v in roles.items())
    return f'.frame[data-theme="dark"][data-palette="graphite"] {{ {body} }}'


def main() -> None:
    html = SOURCE.read_text(encoding="utf-8")
    for marker, content in (
        ("/*@@HQ_TOKENS@@*/", TOKENS.read_text(encoding="utf-8")),
        ("/*@@HQ_UI@@*/", KIT.read_text(encoding="utf-8")),
        ("/*@@GRAPHITE@@*/", graphite_css()),
    ):
        if marker not in html:
            sys.exit(f"missing marker {marker}")
        html = html.replace(marker, content)
    OUTPUT.write_text(html, encoding="utf-8")
    print(f"wrote {OUTPUT.relative_to(ROOT)} ({len(html.encode())} bytes)")


if __name__ == "__main__":
    main()
