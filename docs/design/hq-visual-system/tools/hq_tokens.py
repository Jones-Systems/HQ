#!/usr/bin/env python3
"""Build and check the HQ visual-system token artifacts.

    python3 -I tools/hq_tokens.py build   # rewrite tokens/hq-tokens.css and tokens/contrast-report.md
    python3 -I tools/hq_tokens.py check   # fail unless both outputs are current and every contrast pair passes

Run from docs/design/hq-visual-system. Standard library only.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "tokens" / "hq-tokens.json"
CSS_OUT = ROOT / "tokens" / "hq-tokens.css"
REPORT_OUT = ROOT / "tokens" / "contrast-report.md"
MODES = ("light", "dark")
REF = re.compile(r"^\{([a-z0-9-]+)\}$")
HEX = re.compile(r"^#([0-9a-fA-F]{6})$")
RGBA = re.compile(r"^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([0-9.]+)\s*\)$")


class TokenError(Exception):
    pass


def parse_color(value: str) -> tuple[float, float, float, float]:
    if m := HEX.match(value):
        h = m.group(1)
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 1.0)
    if m := RGBA.match(value):
        r, g, b, a = (float(x) for x in m.groups())
        if not (0 <= a <= 1 and all(0 <= c <= 255 for c in (r, g, b))):
            raise TokenError(f"colour out of range: {value}")
        return (r, g, b, a)
    raise TokenError(f"unsupported colour syntax: {value}")


def composite(top, bottom):
    if bottom[3] != 1.0:
        raise TokenError("composite base must be opaque")
    a = top[3]
    return tuple(top[i] * a + bottom[i] * (1 - a) for i in range(3)) + (1.0,)


def luminance(rgb) -> float:
    def channel(c: float) -> float:
        c = c / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (channel(c) for c in rgb[:3])
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ratio(fg, bg) -> float:
    l1, l2 = sorted((luminance(fg), luminance(bg)), reverse=True)
    return (l1 + 0.05) / (l2 + 0.05)


ELEV = re.compile(r"^elev-[0-9]+$")
ELEV_REF = re.compile(r"^var\(--hq-(elev-[0-9]+)\)$")


def split_layers(value: str) -> list[str]:
    """Split a CSS shadow list on its top-level commas, so each layer prints on its own line."""
    layers, depth, start = [], 0, 0
    for i, ch in enumerate(value):
        depth += (ch == "(") - (ch == ")")
        if ch == "," and depth == 0:
            layers.append(value[start:i].strip())
            start = i + 1
    layers.append(value[start:].strip())
    return layers


def load() -> dict:
    data = json.loads(SOURCE.read_text(encoding="utf-8"))
    for name, token in data["color"].items():
        missing = [m for m in MODES if m not in token]
        if missing:
            raise TokenError(f"color.{name} lacks modes {missing}")
        for m in MODES:
            parse_color(token[m])
    for name, token in data["shadow"].items():
        if any(m not in token for m in MODES):
            raise TokenError(f"shadow.{name} lacks a mode")
    for name, token in data.get("elevation", {}).items():
        if not ELEV.match(name):
            raise TokenError(f"elevation.{name} must be named elev-N")
        if set(token) - {"value", "use"} or not str(token.get("value", "")).strip():
            raise TokenError(f"elevation.{name} needs a non-empty value (and optionally a use)")
    for name, token in data["shadow"].items():
        for m in MODES:
            ref = ELEV_REF.match(token[m])
            if ref and ref.group(1) not in data.get("elevation", {}):
                raise TokenError(f"shadow.{name} points at unknown elevation {ref.group(1)}")
    for group, unit in (("layout", "px"), ("delay", "ms")):
        for name, token in data.get(group, {}).items():
            value = token.get("value", "") if isinstance(token, dict) else ""
            if not re.fullmatch(rf"-?[0-9]+(\.[0-9]+)?{unit}", value):
                raise TokenError(f"{group}.{name} must be a number ending in {unit}, got {value!r}")
            if group == "delay" and not name.startswith("delay-"):
                raise TokenError(f"delay.{name} must be named delay-*")
    for name, token in data["invariant"].items():
        if set(token) - {"value", "use"} or "value" not in token:
            raise TokenError(f"invariant.{name} must have exactly one value for every mode")
    for name, ref in data["component"].items():
        m = REF.match(ref)
        if not m or m.group(1) not in data["color"]:
            raise TokenError(f"component.{name} references unknown colour role {ref}")
    layout_and_size = {f"size-{n}" for n in data["size"]} | set(data.get("layout", {}))
    for name, value in data.get("density-compact", {}).items():
        if name not in layout_and_size:
            raise TokenError(f"density-compact.{name} overrides no size or layout token")
        if not re.fullmatch(r"[0-9]+(\.[0-9]+)?px", value):
            raise TokenError(f"density-compact.{name} must be a px value, got {value!r}")
    for name, ref in data.get("component-more-contrast", {}).items():
        if name not in data["component"]:
            raise TokenError(f"component-more-contrast.{name} overrides no component role")
        m = REF.match(ref)
        if not m or m.group(1) not in data["color"]:
            raise TokenError(f"component-more-contrast.{name} references unknown colour role {ref}")
    for name in data["motion-reduced"]["values"]:
        if name not in data["motion"]:
            raise TokenError(f"motion-reduced.{name} overrides no motion token")
    return data


def resolve(data: dict, expr: str, mode: str):
    """Resolve 'role' or 'role@base' (role composited over an opaque base)."""
    top, _, base = expr.partition("@")
    colour = parse_color(data["color"][top][mode])
    if base:
        colour = composite(colour, resolve(data, base, mode))
    elif colour[3] != 1.0:
        raise TokenError(f"translucent role {top} needs an explicit @base in contrast pairs")
    return colour


def contrast_rows(data: dict):
    rows = []
    for pair in data["contrast"]:
        for on in pair["on"]:
            for mode in MODES:
                fg = resolve(data, pair["fg"], mode) if "@" in pair["fg"] else composite(parse_color(data["color"][pair["fg"]][mode]), resolve(data, on, mode))
                bg = resolve(data, on, mode)
                value = ratio(fg, bg)
                rows.append((pair["fg"], on, mode, value, pair["min"], value + 1e-9 >= pair["min"]))
    return rows


def elevation_lines(data: dict, indent: str) -> list[str]:
    p = data["meta"]["cssPrefix"]
    lines = []
    for name, t in data.get("elevation", {}).items():
        layers = split_layers(t["value"])
        if len(layers) == 1:
            lines.append(f"{indent}--{p}-{name}: {layers[0]};")
        else:
            lines.append(f"{indent}--{p}-{name}:")
            lines += [f"{indent}  {layer}{',' if i < len(layers) - 1 else ';'}" for i, layer in enumerate(layers)]
    return lines


def css(data: dict) -> str:
    p = data["meta"]["cssPrefix"]
    out = [
        "/* HQ visual-system tokens. Generated from hq-tokens.json by tools/hq_tokens.py build; edit the JSON, not this file.",
        "   Scheme: the shell writes its resolved theme to <html data-theme=\"light|dark\">. Without the attribute the OS preference",
        "   applies. Colour roles are light-dark() pairs, so a [data-theme] subtree resolves its own scheme. */",
        "",
        ":root { color-scheme: light dark; }",
        "[data-theme=\"light\"] { color-scheme: light; }",
        "[data-theme=\"dark\"] { color-scheme: dark; }",
        "",
        ":root {",
    ]
    out.append("  /* Colour roles: light-dark(light, dark) */")
    for name, t in data["color"].items():
        out.append(f"  --{p}-{name}: light-dark({t['light']}, {t['dark']});")
    out.append("")
    out.append("  /* Invariant: identical in every chrome theme. Never wrap these in light-dark(). */")
    for name, t in data["invariant"].items():
        out.append(f"  --{p}-{name}: {t['value']};")
    out.append("")
    out.append("  /* Typography */")
    for name, t in data["font"].items():
        out.append(f"  --{p}-font-{name}: {t['value']};")
    for name, t in data["type"].items():
        fam = f"var(--{p}-font-family-{t['family']})"
        out.append(f"  --{p}-type-{name}: {t['weight']} {t['size']}/{t['line']} {fam};")
        out.append(f"  --{p}-type-{name}-tracking: {t['tracking']};")
    out.append("")
    out.append("  /* Space, radius, size */")
    for name, v in data["space"].items():
        out.append(f"  --{p}-space-{name}: {v};")
    for name, v in data["radius"].items():
        out.append(f"  --{p}-radius-{name}: {v};")
    for name, v in data["size"].items():
        out.append(f"  --{p}-size-{name}: {v};")
    for name, t in data.get("layout", {}).items():
        out.append(f"  --{p}-{name}: {t['value']};")
    out.append("")
    out.append("  /* Motion and layering */")
    for name, v in data["motion"].items():
        out.append(f"  --{p}-{name}: {v};")
    for name, t in data.get("delay", {}).items():
        out.append(f"  --{p}-{name}: {t['value']};")
    for name, v in data["z"].items():
        out.append(f"  --{p}-z-{name}: {v};")
    out.append("")
    out.append("  /* Elevation: e0 flat, e1 cards and keys, e2 menus, popovers and tooltips, e3 dialogs, sheets and toasts, e4 drag.")
    out.append("     light-dark() sits inside the shadow colours, so one declaration serves both schemes. */")
    out += elevation_lines(data, "  ")
    out.append("")
    out.append("  /* Component roles */")
    for name, ref in data["component"].items():
        out.append(f"  --{p}-{name}: var(--{p}-{REF.match(ref).group(1)});")
    out.append("}")
    out.append("")
    out.append("/* Component roles resolve where they are declared. A [data-hq-token-scope] subtree that sets its own colour roles,")
    out.append("   such as a palette preview, re-declares them so its buttons and selection use the local colours. */")
    out.append("[data-hq-token-scope] {")
    for name, ref in data["component"].items():
        out.append(f"  --{p}-{name}: var(--{p}-{REF.match(ref).group(1)});")
    out.append("  /* Elevation reads the subtree's own shadow ink, rim and float ring. */")
    out += elevation_lines(data, "  ")
    out.append("}")
    out.append("")
    out.append("/* Shadows cannot use light-dark(); they follow the same scheme selection explicitly. */")

    def shadows(mode: str) -> list[str]:
        return [f"  --{p}-shadow-{n}: {t[mode]};" for n, t in data["shadow"].items()]

    out += [":root, [data-theme=\"light\"] {", *shadows("light"), "}"]
    out += ["@media (prefers-color-scheme: dark) {", "  :root:not([data-theme=\"light\"]) {",
            *("  " + line for line in shadows("dark")), "  }", "}"]
    out += ["[data-theme=\"dark\"] {", *shadows("dark"), "}"]
    if data.get("density-compact"):
        out += ["", "/* Compact density. The shell sets data-hq-density=\"compact\" on <html> or a subtree; the kit only honours it. Type does not change. */",
                "[data-hq-density=\"compact\"] {",
                *(f"  --{p}-{name}: {v};" for name, v in data["density-compact"].items()), "}"]
    if data.get("component-more-contrast"):
        decls = [f"--{p}-{name}: var(--{p}-{REF.match(ref).group(1)});" for name, ref in data["component-more-contrast"].items()]
        out += ["", "/* More contrast: component roles are re-pointed at the stronger colour roles, because a palette writes colour roles inline on",
                "   <html> and an inline value outranks any stylesheet override of a role. The OS preference and the shell's",
                "   <html data-hq-contrast=\"more\"> override behave the same. */",
                "@media (prefers-contrast: more) {", "  :root, [data-hq-token-scope] {", *(f"    {d}" for d in decls), "  }", "}",
                ":root[data-hq-contrast=\"more\"], :root[data-hq-contrast=\"more\"] [data-hq-token-scope] {", *(f"  {d}" for d in decls), "}"]
    out += [
        "",
        "/* Reduced motion: the OS preference, or the shell's explicit <html data-hq-motion=\"reduce\"> override. */",
        "@media (prefers-reduced-motion: reduce) {",
        "  :root {",
        *(f"    --{p}-{name}: {v};" for name, v in data["motion-reduced"]["values"].items()),
        "  }",
        "}",
        ":root[data-hq-motion=\"reduce\"] {",
        *(f"  --{p}-{name}: {v};" for name, v in data["motion-reduced"]["values"].items()),
        "}",
        "",
        "/* Preserved content (spec RS-2 marker data-hq-content=\"captured\" | \"producer\" | \"export\"): captured screenshots,",
        "   exported evidence, artwork and producer previews. Chrome theme must not reach these pixels. The owner sets",
        "   --hq-content-scheme from the content's recorded theme (light | dark); the default 'normal' keeps the HQ chrome",
        "   theme from reaching an embedded document. data-hq-matte=\"checker\" shows transparency on a fixed grid. */",
        "[data-hq-content] {",
        f"  color-scheme: var(--{p}-content-scheme, normal);",
        f"  background: var(--{p}-artwork-matte);",
        "  forced-color-adjust: none;",
        "  filter: none;",
        "  mix-blend-mode: normal;",
        "  opacity: 1;",
        "}",
        "[data-hq-content] > img, [data-hq-content] > iframe, [data-hq-content] > canvas, [data-hq-content] > video {",
        "  display: block; filter: none; mix-blend-mode: normal; opacity: 1;",
        "}",
        "[data-hq-content][data-hq-matte=\"checker\"] {",
        f"  background-color: var(--{p}-artwork-checker-b);",
        f"  background-image: conic-gradient(var(--{p}-artwork-checker-a) 25%, var(--{p}-artwork-checker-b) 0 50%, var(--{p}-artwork-checker-a) 0 75%, var(--{p}-artwork-checker-b) 0);",
        f"  background-size: calc(2 * var(--{p}-artwork-checker-size)) calc(2 * var(--{p}-artwork-checker-size));",
        "}",
        "",
    ]
    return "\n".join(out)


def report(data: dict, rows) -> str:
    lines = [
        "# HQ token contrast report",
        "",
        "Generated by `tools/hq_tokens.py build` from `hq-tokens.json`. WCAG 2.x relative-luminance ratios;",
        "`role@base` means a translucent role composited over an opaque base. Text pairs require 4.5:1,",
        "focus rings, indicators and control boundaries 3:1. `text-disabled` is intentionally exempt.",
        "",
        "| Foreground | Background | Mode | Ratio | Minimum | Result |",
        "| --- | --- | --- | ---: | ---: | --- |",
    ]
    for fg, on, mode, value, minimum, ok in rows:
        lines.append(f"| `{fg}` | `{on}` | {mode} | {value:.2f} | {minimum:.1f} | {'pass' if ok else 'FAIL'} |")
    failures = sum(1 for r in rows if not r[5])
    lines += ["", f"{len(rows)} pairs checked, {failures} below minimum.", ""]
    return "\n".join(lines)


def main(argv: list[str]) -> int:
    if len(argv) != 2 or argv[1] not in {"build", "check"}:
        print(__doc__.strip(), file=sys.stderr)
        return 2
    try:
        data = load()
        rows = contrast_rows(data)
    except (TokenError, KeyError, ValueError) as exc:
        print(f"token error: {exc}", file=sys.stderr)
        return 1
    expected_css, expected_report = css(data), report(data, rows)
    failures = [r for r in rows if not r[5]]
    if argv[1] == "build":
        CSS_OUT.write_text(expected_css, encoding="utf-8")
        REPORT_OUT.write_text(expected_report, encoding="utf-8")
        print(f"wrote {CSS_OUT.name} and {REPORT_OUT.name}; {len(rows)} contrast pairs, {len(failures)} failing")
        for fg, on, mode, value, minimum, _ in failures:
            print(f"  FAIL {fg} on {on} ({mode}): {value:.2f} < {minimum}")
        return 1 if failures else 0
    stale = [p.name for p, text in ((CSS_OUT, expected_css), (REPORT_OUT, expected_report))
             if not p.exists() or p.read_text(encoding="utf-8") != text]
    for name in stale:
        print(f"stale generated file: {name} (run build)", file=sys.stderr)
    for fg, on, mode, value, minimum, _ in failures:
        print(f"contrast FAIL {fg} on {on} ({mode}): {value:.2f} < {minimum}", file=sys.stderr)
    if stale or failures:
        return 1
    print(f"ok: {len(data['color'])} colour roles x {len(MODES)} modes, {len(data['invariant'])} invariants, "
          f"{len(data['component'])} component roles, {len(rows)} contrast pairs pass; generated files current")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
