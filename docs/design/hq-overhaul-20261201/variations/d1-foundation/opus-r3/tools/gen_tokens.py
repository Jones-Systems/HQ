#!/usr/bin/env python3
"""Round-2 D1 generator (gallery scaffolding, not the HQ generator).

Computes, from the build spec (critique/r1-d1-build-spec.md) and today's presets (packages/hq-ui/src/palettes.ts):
  * every palette-emitted role for Slate, Warm Graphite, Harbor and Sage, including the new derived roles and the
    ten kit hues (OKLCH algorithm of spec section 1.4);
  * the WCAG 2.x contrast of every pair in spec section 1.6, plus the decision-board pairs.
Writes ../palettes.css (one class per preset, as paletteTokens() would write inline on <html>) and
../gen/measurements.md. Run: python3 -I tools/gen_tokens.py (from the opus-r2 directory).
"""
import math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(HERE)

PRESETS = {
  'slate': dict(name='Slate', canvas='#2C3038', nav='#30353E', surface='#363C46', raised='#414854', accent='#86B6FF', onAccent='#0D1D36', control='#454D5A', controlBorder='#8D97A6', selected='#3D4C64', selectedText='#FFFFFF', text='#F3F5F8', muted='#C9D0DA', accentText='#A6C9FF', sunken='#282C33', border='#4E5664', controlHover='#505968', controlPressed='#5A6474', controlBorderHover='#A3ACBA', disabledFill='#3A404A', disabled='#7F8794', subtle='#B3BBC7', accentHover='#A3C7FF', accentPressed='#6FA3F2', focus='#A6C9FF', success='#7CD9A8', warning='#F2C063', danger='#FF9E92', dangerFill='#C43C2C', info='#8DBBFF'),
  'graphite': dict(name='Warm Graphite', canvas='#33302D', nav='#383431', surface='#3E3A36', raised='#4A4540', accent='#F2A27C', onAccent='#2E1408', control='#4E4843', controlBorder='#9C9389', selected='#614A3D', selectedText='#FFF6EC', text='#F7F2EC', muted='#D6CCC1', accentText='#F5B494', sunken='#2E2B28', border='#59524B', controlHover='#5A534D', controlPressed='#665E57', controlBorderHover='#B3AA9F', disabledFill='#433F3B', disabled='#8A8075', subtle='#C3B8AC', accentHover='#F6B697', accentPressed='#E48D65', focus='#F5B494', success='#9AD6A0', warning='#EBCB6B', danger='#FF9A8E', dangerFill='#C43C2C', info='#8DBBFF'),
  'harbor': dict(name='Harbor', canvas='#273241', nav='#2B3747', surface='#313E4F', raised='#3A495C', accent='#5ED3C6', onAccent='#062B27', control='#3E4E63', controlBorder='#8396AE', selected='#2F5458', selectedText='#F2FFFD', text='#EEF4FB', muted='#C4D2E2', accentText='#73DDD1', sunken='#232D3A', border='#495A70', controlHover='#485A71', controlPressed='#53667F', controlBorderHover='#9AACC2', disabledFill='#344253', disabled='#75859D', subtle='#ABBBCE', accentHover='#7FE0D5', accentPressed='#47BFB2', focus='#73DDD1', success='#8FE0B0', warning='#F0C46A', danger='#FF9E92', dangerFill='#C43C2C', info='#8DBBFF'),
  'sage': dict(name='Sage', canvas='#363C35', nav='#3B4139', surface='#41483F', raised='#4B5348', accent='#BFDB86', onAccent='#1F2A0B', control='#4F584C', controlBorder='#9AA593', selected='#515E3B', selectedText='#FAFFF0', text='#F3F6EE', muted='#D1D9C8', accentText='#C8E295', sunken='#30352F', border='#5A6356', controlHover='#5A6456', controlPressed='#667162', controlBorderHover='#B0BAA8', disabledFill='#454C43', disabled='#858F7D', subtle='#BEC8B3', accentHover='#D0E8A0', accentPressed='#AACB6D', focus='#C8E295', success='#A8DDB0', warning='#F2C46B', danger='#FFB1A8', dangerFill='#C43C2C', info='#A0C7FF'),
}
HUES_BASE_DARK = dict(coral='#C96340', amber='#B8732D', lime='#648E39', green='#39945E', teal='#089387', cyan='#088EB2', blue='#4A7EE9', violet='#8F69F1', pink='#D54E87', grey='#7B8491')
HUES_LIGHT = dict(coral='#A4421D', amber='#8D520F', lime='#456D13', green='#187040', teal='#0B6B62', cyan='#0F6984', blue='#2B5CC4', violet='#6A3FC4', pink='#B02A68', grey='#5B6470')
SPEC_GRAPHITE_HUES = dict(coral='#F48A66', amber='#E09855', lime='#87B45F', green='#61BA81', teal='#1DB8A9', cyan='#34B1D9', blue='#7AA7FF', violet='#B09AFE', pink='#FE79AD', grey='#9FA9B6')

# Light and base-dark values (today's JSON plus the spec's new JSON literals) for the measured pairs.
LIGHT = dict(canvas='#ECEFF4', surface='#FAFBFD', raised='#FFFFFF', sunken='#F0F3F8', nav='#F6F8FB', text='#202A3A', muted='#526078', subtle='#606D82', selected='#D7E2F5', selectedText='#172234', control='#EEF1F6', controlHover='#E3E8F0', border='#DFE4ED', borderStrong='#C9D1DE', controlBorder='#7A889E', controlBorderToday='#8290A5', canvasToday='#F3F5F9', controlBorderHover='#6B7A91', accent='#285BB5', onAccent='#FFFFFF', accentText='#285BB5', focus='#285BB5', danger='#BB2E1D', success='#16754B', warning='#8A5500', info='#2156B5', field='#FFFFFF', key='#FFFFFF', keyHover='#F6F8FB', keyPressed='#ECF0F5', keyEdge='#C3CBD8', keyEdgeHover='#A9B3C3', selectedHover='#CCD9F0', tooltipBg='#1D2532', tooltipFg='#F3F6FA', tooltipMuted='#AEB8C8', successOnSoft='#16754B', warningOnSoft='#8A5500', dangerOnSoft='#BB2E1D', infoOnSoft='#2156B5', accentOnSoft='#285BB5', successSoft=('#16754B', .11), warningSoft=('#B07000', .12), dangerSoft=('#BB2E1D', .10), infoSoft=('#2156B5', .10), accentSoft=('#285BB5', .09), accentSoftHover=('#285BB5', .14), borderSubtle='#E9EDF3', disabledFill='#EEF0F3', disabled='#94A0B2')
BASE_DARK = dict(canvas='#11151D', surface='#1B212C', raised='#222A37', sunken='#151A23', nav='#161B24', text='#EDF2FA', muted='#BBC5D5', subtle='#A9B5C8', selected='#2B3A55', selectedText='#FFFFFF', control='#2A3444', controlHover='#333E50', border='#343E4E', borderStrong='#465268', controlBorder='#7D8AA1', controlBorderHover='#97A3B8', accent='#A6C7FF', onAccent='#142541', accentText='#A6C7FF', focus='#A6C7FF', danger='#FF7D6E', success='#5DD39E', warning='#F0B54F', info='#8DBBFF', field='#151A23', key='#2A3444', keyHover='#333E50', keyPressed='#3C495D', keyEdge='#7D8AA1', keyEdgeHover='#97A3B8', selectedHover='#394761', tooltipBg='#3C4554', tooltipFg='#EDF2FA', tooltipMuted='#D4DCE8', successOnSoft='#A1E5C7', warningOnSoft='#F6D499', dangerOnSoft='#FFB4AB', infoOnSoft='#BDD8FF', accentOnSoft='#CBDFFF', successSoft=('#5DD39E', .13), warningSoft=('#F0B54F', .13), dangerSoft=('#FF7D6E', .13), infoSoft=('#8DBBFF', .13), accentSoft=('#A6C7FF', .10), accentSoftHover=('#A6C7FF', .18), borderSubtle='#2C3544', disabledFill='#1F2632', disabled='#69758A')

# ---------------------------------------------------------------- colour maths
def hx(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def tohex(c):
    return '#' + ''.join('%02X' % max(0, min(255, round(v))) for v in c)
def mix(a, b, p):
    a, b = hx(a), hx(b); return tohex([a[i] + (b[i] - a[i]) * p for i in range(3)])
def over(fg, a, bg):
    f, b = hx(fg), hx(bg); return tohex([f[i] * a + b[i] * (1 - a) for i in range(3)])
def rgba(h, a):
    r, g, b = hx(h); return 'rgba(%d, %d, %d, %s)' % (r, g, b, ('%g' % a))
def lin(v):
    v /= 255; return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
def lum(h):
    r, g, b = (lin(v) for v in hx(h)); return 0.2126 * r + 0.7152 * g + 0.0722 * b
def cr(a, b):
    x, y = lum(a), lum(b); return (max(x, y) + 0.05) / (min(x, y) + 0.05)
def solid(v, on):
    return over(v[0], v[1], on) if isinstance(v, tuple) else v

def to_oklab(h):
    r, g, b = (lin(v) for v in hx(h))
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l, m, s = (math.copysign(abs(x) ** (1 / 3), x) for x in (l, m, s))
    return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)
def oklab_to_lin(L, a, b):
    l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
    return (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)
def enc(v):
    return 255 * (12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055)
def oklch_hex(L, C, H):
    """Clamp chroma into sRGB by bisection, then encode."""
    def rgb(c):
        return oklab_to_lin(L, c * math.cos(H), c * math.sin(H))
    lo, hi = 0.0, C
    if all(-1e-6 <= v <= 1 + 1e-6 for v in rgb(C)):
        lo = C
    else:
        for _ in range(30):
            mid = (lo + hi) / 2
            if all(-1e-6 <= v <= 1 + 1e-6 for v in rgb(mid)): lo = mid
            else: hi = mid
    return tohex([enc(max(0, min(1, v))) for v in rgb(lo)])
def oklch(h):
    L, a, b = to_oklab(h); return L, math.hypot(a, b), math.atan2(b, a)
def de(h1, h2):
    a, b = to_oklab(h1), to_oklab(h2); return math.dist(a, b)

def derive_hue(name, base, raised, surface):
    L, C, H = oklch(base)
    if name != 'grey': C = max(C, 0.12)
    while L <= 1.0:
        h = oklch_hex(L, C, H)
        tint = over(h, 0.18, raised)
        if cr(h, raised) >= 3 and cr(h, surface) >= 3 and cr(h, tint) >= 3:
            return h
        L += 0.005
    return '#FFFFFF'

# ---------------------------------------------------------------- palette tokens (spec section 1)
def palette_tokens(p):
    t = {}
    t['canvas'] = p['canvas']; t['nav'] = p['nav']; t['surface'] = p['surface']; t['surface-raised'] = p['raised']
    t['surface-overlay'] = p['raised']  # [OWNER D7] unchanged: floats keep raised
    t['surface-sunken'] = p['sunken']; t['surface-hover'] = rgba(p['text'], .07); t['surface-pressed'] = rgba(p['text'], .12)
    t['surface-selected'] = p['selected']; t['border'] = p['border']
    t['border-strong'] = mix(p['border'], p['text'], .14)
    t['border-control'] = p['controlBorder']; t['border-control-hover'] = p['controlBorderHover']
    t['control'] = p['control']; t['control-hover'] = p['controlHover']; t['control-pressed'] = p['controlPressed']; t['control-disabled'] = p['disabledFill']
    t['text'] = p['text']; t['text-muted'] = p['muted']; t['text-subtle'] = p['subtle']; t['text-disabled'] = p['disabled']; t['text-selected'] = p['selectedText']
    t['accent'] = p['accent']; t['accent-hover'] = p['accentHover']; t['accent-pressed'] = p['accentPressed']; t['accent-edge'] = rgba(p['accent'], 0)
    t['on-accent'] = p['onAccent']; t['accent-text'] = p['accentText']; t['accent-strong'] = p['accent']; t['accent-soft'] = rgba(p['accent'], .14)
    t['focus'] = p['focus']; t['selection'] = rgba(p['accent'], .3)
    for s in ('success', 'warning', 'danger', 'info'):
        t[s] = p[s]; t[s + '-soft'] = rgba(p[s], .14)
    t['danger-fill'] = p['dangerFill']; t['on-danger'] = '#FFFFFF'
    t['skeleton'] = rgba(p['text'], .07); t['skeleton-sheen'] = rgba(p['text'], .12)
    ink = mix(p['canvas'], '#000000', .74)
    t['scrim'] = rgba(ink, .62)
    # New roles (spec 1.2, 1.3)
    t['border-subtle'] = mix(p['border'], p['raised'], .45)
    t['selected-hover'] = mix(p['selected'], p['text'], .07)
    t['shadow-ink'] = ink
    t['rim'] = rgba(p['text'], .07)
    t['ring-float'] = rgba(p['text'], .18)
    t['field'] = p['sunken']
    t['key'] = p['control']; t['key-hover'] = p['controlHover']; t['key-pressed'] = p['controlPressed']
    t['key-edge'] = p['controlBorder']; t['key-edge-hover'] = p['controlBorderHover']  # N2 (R2): exempt edge in light only
    t['tooltip-bg'] = mix(p['raised'], p['text'], .10); t['tooltip-fg'] = p['text']; t['tooltip-muted'] = mix(p['muted'], p['text'], .5)
    for s in ('success', 'warning', 'danger', 'info'):
        t[s + '-on-soft'] = mix(p[s], '#FFFFFF', .42)
    t['accent-on-soft'] = mix(p['accentText'], '#FFFFFF', .42)
    for s, a in (('success', .34), ('warning', .38), ('danger', .36), ('info', .34)):
        t[s + '-edge'] = rgba(p[s], a)
    t['accent-soft-hover'] = rgba(p['accent'], .18)
    for n, b in HUES_BASE_DARK.items():
        h = derive_hue(n, b, p['raised'], p['surface'])
        t['hue-' + n] = h; t['hue-' + n + '-soft'] = rgba(h, .18)
    return t

def main():
    css = ['/* Generated by tools/gen_tokens.py from today\'s presets and the build spec. One class per dark preset;',
           '   in HQ, paletteTokens() writes the same values inline on <html>. Apply with data-theme="dark" and',
           '   data-hq-token-scope so component roles and elevation re-resolve locally. */']
    toks = {}
    for pid, p in PRESETS.items():
        t = palette_tokens(p); toks[pid] = t
        css.append('.hq-pal-%s {' % pid)
        css.append('  color-scheme: dark;')
        css += ['  --hq-%s: %s;' % (k, v) for k, v in t.items()]
        css.append('}')
    open(os.path.join(OUT, 'palettes.css'), 'w').write('\n'.join(css) + '\n')

    md = ['# Measurements (generated by `tools/gen_tokens.py`)', '',
          'WCAG 2.x contrast ratios, two decimals. Translucent roles are composited over the named surface first.',
          '"Light" uses the spec light values with the D4 default canvas `#ECEFF4` and `border-control` `#7A889E`.', '']
    # Hues
    md += ['## Generated palette hues (spec section 1.4 algorithm)', '',
           '| Hue | Light | Base dark | Slate | Warm Graphite | Harbor | Sage | Spec example (Warm Graphite) |', '| --- | --- | --- | --- | --- | --- | --- | --- |']
    for n in HUES_BASE_DARK:
        md.append('| %s | `%s` | `%s` | %s | `%s` |' % (n, HUES_LIGHT[n], HUES_BASE_DARK[n], ' | '.join('`%s`' % toks[p]['hue-' + n] for p in PRESETS), SPEC_GRAPHITE_HUES[n]))
    md.append('')
    # Pair table across themes
    def themes():
        L = dict(LIGHT); D = dict(BASE_DARK)
        yield 'Light', L
        yield 'Base dark', D
        for pid, p in PRESETS.items():
            t = toks[pid]
            yield p['name'], dict(canvas=p['canvas'], surface=p['surface'], raised=p['raised'], sunken=p['sunken'], nav=p['nav'], text=p['text'], muted=p['muted'], subtle=p['subtle'], selected=p['selected'], selectedText=p['selectedText'], control=p['control'], controlHover=p['controlHover'], border=p['border'], borderStrong=t['border-strong'], controlBorder=p['controlBorder'], controlBorderHover=p['controlBorderHover'], accent=p['accent'], onAccent=p['onAccent'], accentText=p['accentText'], focus=p['focus'], danger=p['danger'], success=p['success'], warning=p['warning'], info=p['info'], field=t['field'], key=t['key'], keyHover=t['key-hover'], keyPressed=t['key-pressed'], keyEdge=p['controlBorder'], keyEdgeHover=t['key-edge-hover'], selectedHover=t['selected-hover'], tooltipBg=t['tooltip-bg'], tooltipFg=t['tooltip-fg'], tooltipMuted=t['tooltip-muted'], successOnSoft=t['success-on-soft'], warningOnSoft=t['warning-on-soft'], dangerOnSoft=t['danger-on-soft'], infoOnSoft=t['info-on-soft'], accentOnSoft=t['accent-on-soft'], successSoft=(p['success'], .14), warningSoft=(p['warning'], .14), dangerSoft=(p['danger'], .14), infoSoft=(p['info'], .14), accentSoft=(p['accent'], .14), accentSoftHover=(p['accent'], .18), borderSubtle=t['border-subtle'], disabledFill=p['disabledFill'], disabled=p['disabled'], _pid=pid)
    TH = list(themes())
    rows = [
      ('success-on-soft on success-soft@raised', 4.5, lambda c: cr(c['successOnSoft'], solid(c['successSoft'], c['raised']))),
      ('warning-on-soft on warning-soft@raised', 4.5, lambda c: cr(c['warningOnSoft'], solid(c['warningSoft'], c['raised']))),
      ('danger-on-soft on danger-soft@raised', 4.5, lambda c: cr(c['dangerOnSoft'], solid(c['dangerSoft'], c['raised']))),
      ('info-on-soft on info-soft@raised', 4.5, lambda c: cr(c['infoOnSoft'], solid(c['infoSoft'], c['raised']))),
      ('accent-on-soft on accent-soft@raised', 4.5, lambda c: cr(c['accentOnSoft'], solid(c['accentSoft'], c['raised']))),
      ('accent-on-soft on accent-soft-hover@raised', 4.5, lambda c: cr(c['accentOnSoft'], solid(c['accentSoftHover'], c['raised']))),
      ('tooltip-fg on tooltip-bg', 4.5, lambda c: cr(c['tooltipFg'], c['tooltipBg'])),
      ('tooltip-muted on tooltip-bg', 4.5, lambda c: cr(c['tooltipMuted'], c['tooltipBg'])),
      ('text on field', 4.5, lambda c: cr(c['text'], c['field'])),
      ('text-subtle on field', 4.5, lambda c: cr(c['subtle'], c['field'])),
      ('text on key', 4.5, lambda c: cr(c['text'], c['key'])),
      ('text on key-hover', 4.5, lambda c: cr(c['text'], c['keyHover'])),
      ('text on key-pressed', 4.5, lambda c: cr(c['text'], c['keyPressed'])),
      ('text-selected on selected', 4.5, lambda c: cr(c['selectedText'], c['selected'])),
      ('text-selected on selected-hover', 4.5, lambda c: cr(c['selectedText'], c['selectedHover'])),
      ('text-muted on control (segment rest)', 4.5, lambda c: cr(c['muted'], c['control'])),
      ('danger on surface', 4.5, lambda c: cr(c['danger'], c['surface'])),
      ('danger on raised', 4.5, lambda c: cr(c['danger'], c['raised'])),
      ('border-control on field', 3, lambda c: cr(c['controlBorder'], c['field'])),
      ('border-control on canvas', 3, lambda c: cr(c['controlBorder'], c['canvas'])),
      ('border-control on surface', 3, lambda c: cr(c['controlBorder'], c['surface'])),
      ('border-control on raised', 3, lambda c: cr(c['controlBorder'], c['raised'])),
      ('on-accent on border-control (switch thumb, off)', 3, lambda c: cr(c['onAccent'], c['controlBorder'])),
      ('on-accent on accent (switch thumb, on)', 3, lambda c: cr(c['onAccent'], c['accent'])),
      ('focus on canvas', 3, lambda c: cr(c['focus'], c['canvas'])),
      ('focus on raised', 3, lambda c: cr(c['focus'], c['raised'])),
      ('focus on selected (focused selected item)', 3, lambda c: cr(c['focus'], c['selected'])),
      ('[exempt] key-edge on raised', 0, lambda c: cr(solid(c['keyEdge'], c['raised']), c['raised'])),
      ('[exempt] key-edge on surface', 0, lambda c: cr(solid(c['keyEdge'], c['surface']), c['surface'])),
      ('[D1 alt] border-control on raised', 3, lambda c: cr(c['controlBorder'], c['raised'])),
      ('[D5] selected thumb vs control track', 0, lambda c: cr(c['selected'], c['control'])),
      ('[D5 alt] key thumb vs control track', 0, lambda c: cr(c['key'], c['control'])),
      ('[exempt] border-subtle on raised', 0, lambda c: cr(c['borderSubtle'], c['raised'])),
    ]
    md += ['## Spec section 1.6 pairs and decision-board pairs', '', 'Bold = below its minimum. Rows marked [exempt] are below 3:1 by policy (decorative or labelled-control edges).', '',
           '| Pair | Min | ' + ' | '.join(n for n, _ in TH) + ' |', '| --- | --- | ' + ' | '.join('---' for _ in TH) + ' |']
    fails = []
    for label, mn, f in rows:
        cells = []
        for n, c in TH:
            v = f(c)
            bad = mn and v + 1e-9 < mn
            if bad: fails.append((label, n, v))
            cells.append(('**%.2f**' if bad else '%.2f') % v)
        md.append('| %s | %s | %s |' % (label, mn or '–', ' | '.join(cells)))
    md.append('')
    # Hue rows per palette
    md += ['## Hue graphic contrast (3:1 minimum) and label on tint (4.5:1 minimum)', '',
           '| Palette | min hue:raised | min hue:surface | min hue:own tint@raised | min text:tint@raised | min ΔE between hues (grey excluded) | blue vs violet ΔE |', '| --- | --- | --- | --- | --- | --- | --- |']
    for pid, p in PRESETS.items():
        t = toks[pid]
        hs = {n: t['hue-' + n] for n in HUES_BASE_DARK}
        a = min(cr(h, p['raised']) for h in hs.values()); b = min(cr(h, p['surface']) for h in hs.values())
        c = min(cr(h, over(h, .18, p['raised'])) for h in hs.values()); d = min(cr(p['text'], over(h, .18, p['raised'])) for h in hs.values())
        names = [n for n in hs if n != 'grey']
        e = min(de(hs[x], hs[y]) for i, x in enumerate(names) for y in names[i + 1:])
        md.append('| %s | %.2f | %.2f | %.2f | %.2f | %.3f | %.3f |' % (p['name'], a, b, c, d, e, de(hs['blue'], hs['violet'])))
    lh = HUES_LIGHT
    md.append('| Light (12%% tint) | %.2f | %.2f | %.2f | %.2f | – | %.3f |' % (min(cr(h, '#FFFFFF') for h in lh.values()), min(cr(h, '#FAFBFD') for h in lh.values()), min(cr(h, over(h, .12, '#FFFFFF')) for h in lh.values()), min(cr('#202A3A', over(h, .12, '#FFFFFF')) for h in lh.values()), de(lh['blue'], lh['violet'])))
    md.append('')
    # Light canvas (D4 default) facts used here
    md += ['## Light canvas facts used on the boards', '',
           '| Pair | `#ECEFF4` (D4 default) | `#F3F5F9` (today) |', '| --- | --- | --- |',
           '| canvas : surface | %.3f | %.3f |' % (cr('#ECEFF4', '#FAFBFD'), cr('#F3F5F9', '#FAFBFD')),
           '| text-subtle on canvas | %.2f | %.2f |' % (cr('#606D82', '#ECEFF4'), cr('#606D82', '#F3F5F9')),
           '| border-control on canvas (`#7A889E` / `#8290A5`) | %.2f | %.2f |' % (cr('#7A889E', '#ECEFF4'), cr('#8290A5', '#F3F5F9')), '']
    md += ['## Failures', ''] + (['- %s, %s: %.2f' % f for f in fails] or ['None.']) + ['']
    open(os.path.join(OUT, 'gen', 'measurements.md'), 'w').write('\n'.join(md))
    print('\n'.join(md[-(len(fails) + 3):]))

if __name__ == '__main__':
    main()
