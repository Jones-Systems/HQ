#!/usr/bin/env python3
"""Strata (fable-r1) token derivation. Standard library only; run from the producer directory:

    python3 gen/derive.py

Writes generated.css (spring easings, the four dark palettes with every derived role) and gen/contrast-report.md.
The palette role values are copied from packages/hq-ui/src/palettes.ts; nothing here edits them. Each formula in
`derive()` is what `paletteTokens()` would compute in production with the helpers already in contrast.ts.
"""
import math, pathlib

HERE = pathlib.Path(__file__).resolve().parent.parent

def rgb(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def hexs(c): return '#%02X%02X%02X' % tuple(max(0, min(255, round(v))) for v in c)
def mix(a, b, t): return tuple(a[i] * (1 - t) + b[i] * t for i in range(3))
def lum(c):
    def ch(v):
        s = v / 255; return s / 12.92 if s <= 0.04045 else ((s + 0.055) / 1.055) ** 2.4
    return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2])
def cr(a, b):
    la, lb = lum(a), lum(b); hi, lo = max(la, lb), min(la, lb); return (hi + 0.05) / (lo + 0.05)
def over(top, a, base): return mix(base, top, a)
def rgba(c, a): return 'rgb(%d %d %d / %s)' % (round(c[0]), round(c[1]), round(c[2]), ('%.2f' % a).rstrip('0').rstrip('.'))
def trip(c): return '%d %d %d' % tuple(round(v) for v in c)

# ---------------------------------------------------------------- springs
def spring(zeta, settle=0.002, n=26):
    """Unit step response of a damped spring, time-normalised so the envelope reaches `settle` at t = 1."""
    w = -math.log(settle) / zeta
    pts = []
    for i in range(n + 1):
        t = i / n
        if zeta < 1:
            wd = w * math.sqrt(1 - zeta * zeta)
            x = 1 - math.exp(-zeta * w * t) * (math.cos(wd * t) + (zeta * w / wd) * math.sin(wd * t))
        else:
            x = 1 - math.exp(-w * t) * (1 + w * t)
        pts.append(x)
    pts[0], pts[-1] = 0.0, 1.0
    return w, pts
def linear(pts):
    n = len(pts) - 1
    out = []
    for i, x in enumerate(pts):
        v = ('%.3f' % x).rstrip('0').rstrip('.')
        out.append(v if i in (0, n) else '%s %s%%' % (v, ('%.1f' % (100 * i / n)).rstrip('0').rstrip('.')))
    return 'linear(' + ', '.join(out) + ')'

SPRINGS = {  # name: (damping ratio, duration ms, use)
    'snappy': (0.78, 280, 'selection glide, press release, menus, toasts'),
    'smooth': (1.00, 380, 'dialogs, sheets, panels, layout'),
    'bouncy': (0.62, 460, 'switch thumb, check, radio dot, drop settle'),
}

# ---------------------------------------------------------------- light roles (proposed values marked *)
LIGHT = dict(
    canvas='#E9EDF3', nav='#F2F4F8', surface='#FBFCFE', raised='#FFFFFF', overlay='#FFFFFF', sunken='#EEF1F6',
    text='#202A3A', muted='#526078', subtle='#566378', disabled='#94A0B2',
    accent='#285BB5', accentHover='#224F9F', accentPressed='#1C438B', onAccent='#FFFFFF', accentText='#285BB5', focus='#285BB5',
    selected='#D7E2F5', selectedText='#172234',
    border='#DDE2EB', borderStrong='#C6CEDC', controlBorder='#76849A', controlBorderHover='#5F6E86',
    control='#E8ECF2', controlHover='#DEE3EB', controlPressed='#D3D9E3', key='#FFFFFF', keyHover='#F5F7FA', keyPressed='#E9EDF3',
    success='#16754B', warning='#8A5500', danger='#BB2E1D', dangerFill='#BB2E1D', info='#2156B5',
)
LIGHT_HUES = dict(coral='#B0441A', amber='#8D520F', lime='#4A760E', green='#177A41', teal='#0B6B62', cyan='#0E6F8A',
                  blue='#2B5CC4', violet='#6A3FC4', pink='#B02A68', grey='#5D6672')
DARK_HUE_SEEDS = dict(coral='#FF9466', amber='#E3A84F', lime='#9BD35A', green='#4CC985', teal='#4FD1C0', cyan='#4FC3DC',
                      blue='#6E9BFF', violet='#B99BFF', pink='#F07FB0', grey='#8F96A3')

PALETTES = {
 'slate': dict(name='Slate', canvas='#2C3038', nav='#30353E', surface='#363C46', raised='#414854', accent='#86B6FF', onAccent='#0D1D36', control='#454D5A', controlBorder='#8D97A6', selected='#3D4C64', selectedText='#FFFFFF', text='#F3F5F8', muted='#C9D0DA', accentText='#A6C9FF', sunken='#282C33', border='#4E5664', controlHover='#505968', controlPressed='#5A6474', controlBorderHover='#A3ACBA', disabledFill='#3A404A', disabled='#7F8794', subtle='#B3BBC7', accentHover='#A3C7FF', accentPressed='#6FA3F2', focus='#A6C9FF', success='#7CD9A8', warning='#F2C063', danger='#FF9E92', dangerFill='#C43C2C', info='#8DBBFF'),
 'graphite': dict(name='Warm Graphite', canvas='#33302D', nav='#383431', surface='#3E3A36', raised='#4A4540', accent='#F2A27C', onAccent='#2E1408', control='#4E4843', controlBorder='#9C9389', selected='#614A3D', selectedText='#FFF6EC', text='#F7F2EC', muted='#D6CCC1', accentText='#F5B494', sunken='#2E2B28', border='#59524B', controlHover='#5A534D', controlPressed='#665E57', controlBorderHover='#B3AA9F', disabledFill='#433F3B', disabled='#8A8075', subtle='#C3B8AC', accentHover='#F6B697', accentPressed='#E48D65', focus='#F5B494', success='#9AD6A0', warning='#EBCB6B', danger='#FF9A8E', dangerFill='#C43C2C', info='#8DBBFF'),
 'harbor': dict(name='Harbor', canvas='#273241', nav='#2B3747', surface='#313E4F', raised='#3A495C', accent='#5ED3C6', onAccent='#062B27', control='#3E4E63', controlBorder='#8396AE', selected='#2F5458', selectedText='#F2FFFD', text='#EEF4FB', muted='#C4D2E2', accentText='#73DDD1', sunken='#232D3A', border='#495A70', controlHover='#485A71', controlPressed='#53667F', controlBorderHover='#9AACC2', disabledFill='#344253', disabled='#75859D', subtle='#ABBBCE', accentHover='#7FE0D5', accentPressed='#47BFB2', focus='#73DDD1', success='#8FE0B0', warning='#F0C46A', danger='#FF9E92', dangerFill='#C43C2C', info='#8DBBFF'),
 'sage': dict(name='Sage', canvas='#363C35', nav='#3B4139', surface='#41483F', raised='#4B5348', accent='#BFDB86', onAccent='#1F2A0B', control='#4F584C', controlBorder='#9AA593', selected='#515E3B', selectedText='#FAFFF0', text='#F3F6EE', muted='#D1D9C8', accentText='#C8E295', sunken='#30352F', border='#5A6356', controlHover='#5A6456', controlPressed='#667162', controlBorderHover='#B0BAA8', disabledFill='#454C43', disabled='#858F7D', subtle='#BEC8B3', accentHover='#D0E8A0', accentPressed='#AACB6D', focus='#C8E295', success='#A8DDB0', warning='#F2C46B', danger='#FFB1A8', dangerFill='#C43C2C', info='#A0C7FF'),
}

def lift_to(fg, bgs, target, toward, soft):
    """Smallest 2% step of `fg` mixed toward `toward` that reaches `target` contrast on every background, both
    directly and on its own soft tint (alpha `soft`) over that background."""
    for i in range(0, 51):
        c = mix(fg, toward, i * 0.02)
        if all(cr(c, b) >= target and cr(c, over(c, soft, b)) >= target for b in bgs): return c, i * 0.02
    return toward, 1.0

LIGHT_MAP = dict(canvas='canvas', nav='nav', surface='surface', raised='surface-raised', overlay='surface-overlay', sunken='surface-sunken',
                 text='text', muted='text-muted', subtle='text-subtle', border='border', borderStrong='border-strong',
                 controlBorder='border-control', controlBorderHover='border-control-hover', control='control',
                 controlHover='control-hover', controlPressed='control-pressed')

def light_css():
    """Every colour role for light as explicit values: the light half of each light-dark() pair in hq-tokens.css,
    with the proposed changes applied, then the proposed derived roles. Also usable as a scoped light preview."""
    import re
    src = (HERE / 'hq-tokens.css').read_text()
    cur = dict(re.findall(r'--hq-([a-z-]+): light-dark\((#[0-9A-Fa-f]{6}|rgba\([^)]*\)), ', src))
    changed = []
    for k, tok in LIGHT_MAP.items():
        if cur.get(tok, '').upper() != LIGHT[k].upper(): changed.append((tok, cur.get(tok), LIGHT[k]))
        cur[tok] = LIGHT[k]
    L = ['  --hq-%s: %s;' % kv for kv in cur.items()]
    L.append('  /* proposed, derived */')
    S = (22, 32, 54); A = rgb(LIGHT['accent'])
    extra = [('key', LIGHT['key']), ('key-hover', LIGHT['keyHover']), ('key-pressed', LIGHT['keyPressed']), ('key-edge', rgba(S, 0.17)),
             ('control-track', rgba(S, 0.06)), ('shadow-rgb', trip(S)), ('shadow-k', '1'), ('edge-ring', rgba(S, 0.09)),
             ('edge-ring-float', rgba(S, 0.10)), ('lip', rgba((255, 255, 255), 0.9)), ('scrim', rgba(S, 0.36)),
             ('accent-tint', rgba(A, 0.05)), ('accent-border', rgba(A, 0.42)), ('accent-glow', rgba(A, 0.22)),
             ('accent-lip', rgba((255, 255, 255), 0.24)), ('accent-edge', rgba((12, 34, 80), 0.32)),
             ('selected-ring', rgba(A, 0.22)), ('surface-selected-hover', hexs(mix(rgb(LIGHT['selected']), rgb(LIGHT['text']), 0.06))),
             ('tooltip-bg', '#232D3E'), ('tooltip-fg', '#F4F6FA')]
    for s_ in ('success', 'warning', 'danger', 'info'): extra.append((s_ + '-border', rgba(rgb(LIGHT[s_]), 0.32)))
    for n, (c, t) in light_hues().items(): extra += [('hue-' + n, hexs(c)), ('hue-%s-soft' % n, rgba(c, 0.12))]
    L += ['  --hq-%s: %s;' % kv for kv in extra]
    return ':root:not([data-palette]), [data-palette="light"] {\n%s\n}\n' % '\n'.join(L), changed

def light_hues():
    Lc = {k: rgb(v) for k, v in LIGHT.items()}
    return {n: lift_to(rgb(h), [Lc['surface'], Lc['raised'], Lc['sunken']], 4.55, Lc['text'], 0.12) for n, h in LIGHT_HUES.items()}

def derive(p):
    c = {k: rgb(v) for k, v in p.items() if k != 'name'}
    d = {}
    # Finding: subtle text, control borders, danger and info sit at their minimum on `raised` in every preset, so a
    # lighter overlay fill fails them. Floats keep the raised fill and separate by shadow, edge ring and lip instead.
    d['overlay'] = c['raised']
    d['borderStrong'] = mix(c['border'], c['text'], 0.14)       # today borderStrong == border
    d['shadow'] = mix(c['canvas'], (0, 0, 0), 0.72)             # shadows carry the palette hue, never neutral black
    d['hues'] = {}
    for name, seed in DARK_HUE_SEEDS.items():
        col, t = lift_to(rgb(seed), [c['surface'], c['raised']], 4.55, c['text'], 0.15)
        d['hues'][name] = (col, t)
    return c, d

def palette_css(pid, p):
    c, d = derive(p)
    t = c['text']
    L = []
    def put(k, v): L.append('  --hq-%s: %s;' % (k, v))
    # --- existing roles, exactly as paletteTokens() sets them today (overlay and border-strong are the two changes)
    put('canvas', p['canvas']); put('nav', p['nav']); put('surface', p['surface']); put('surface-raised', p['raised'])
    put('surface-overlay', hexs(d['overlay'])); put('surface-sunken', p['sunken'])
    put('surface-hover', rgba(t, 0.07)); put('surface-pressed', rgba(t, 0.12)); put('surface-selected', p['selected'])
    put('border', p['border']); put('border-strong', hexs(d['borderStrong'])); put('border-control', p['controlBorder'])
    put('border-control-hover', p['controlBorderHover'])
    put('control', p['control']); put('control-hover', p['controlHover']); put('control-pressed', p['controlPressed'])
    put('control-disabled', p['disabledFill'])
    put('text', p['text']); put('text-muted', p['muted']); put('text-subtle', p['subtle']); put('text-disabled', p['disabled'])
    put('text-selected', p['selectedText'])
    put('accent', p['accent']); put('accent-hover', p['accentHover']); put('accent-pressed', p['accentPressed'])
    put('accent-edge', rgba(c['accent'], 0)); put('on-accent', p['onAccent']); put('accent-text', p['accentText'])
    put('accent-strong', p['accent']); put('accent-soft', rgba(c['accent'], 0.14)); put('focus', p['focus'])
    put('selection', rgba(c['accent'], 0.3))
    for s in ('success', 'warning', 'danger', 'info'):
        put(s, p[s]); put(s + '-soft', rgba(c[s], 0.14))
    put('danger-fill', p['dangerFill']); put('on-danger', '#FFFFFF')
    put('skeleton', rgba(t, 0.07)); put('skeleton-sheen', rgba(t, 0.12))
    # --- proposed derived roles
    L.append('  /* proposed, derived */')
    put('key', p['control']); put('key-hover', p['controlHover']); put('key-pressed', p['controlPressed'])
    put('key-edge', rgba(t, 0.13)); put('control-track', rgba(t, 0.07))
    put('shadow-rgb', trip(d['shadow'])); put('shadow-k', '2.6'); put('edge-ring', rgba(t, 0.11)); put('edge-ring-float', rgba(t, 0.18)); put('lip', rgba(t, 0.09))
    put('scrim', rgba(d['shadow'], 0.56))
    put('accent-tint', rgba(c['accent'], 0.07)); put('accent-border', rgba(c['accent'], 0.46)); put('accent-glow', rgba(c['focus'], 0.30))
    put('accent-lip', rgba((255, 255, 255), 0.34)); put('accent-edge', rgba((0, 0, 0), 0.18))
    put('selected-ring', rgba(c['accent'], 0.30)); put('surface-selected-hover', hexs(mix(c['selected'], t, 0.07)))
    for s in ('success', 'warning', 'danger', 'info'):
        put(s + '-border', rgba(c[s], 0.38))
    put('tooltip-bg', hexs(mix(c['text'], c['canvas'], 0.06))); put('tooltip-fg', p['canvas'])
    for name, (col, _) in d['hues'].items():
        put('hue-' + name, hexs(col)); put('hue-%s-soft' % name, rgba(col, 0.15))
    return '[data-palette="%s"] {\n%s\n}\n' % (pid, '\n'.join(L))

# ---------------------------------------------------------------- contrast report
def report():
    rows = ['# Contrast report (generated by gen/derive.py)', '',
            'WCAG 2.x ratios. Translucent roles are composited over the named base first, as `contrast.ts` does.', '']
    def table(title, pairs):
        rows.append('## ' + title); rows.append(''); rows.append('| Foreground | On | Ratio | Min | |'); rows.append('| --- | --- | --- | --- | --- |')
        ok = True
        for fg, bg, a, b, m in pairs:
            r = cr(a, b); good = r + 1e-9 >= m; ok = ok and good
            rows.append('| %s | %s | %.2f | %s | %s |' % (fg, bg, r, m, 'pass' if good else '**FAIL**'))
        rows.append(''); return ok
    Lc = {k: rgb(v) for k, v in LIGHT.items()}
    lp = []
    lh = light_hues()
    for fg in ('text', 'muted'):
        for bg in ('canvas', 'nav', 'surface', 'raised', 'sunken', 'control', 'key', 'keyPressed'): lp.append((fg, bg, Lc[fg], Lc[bg], 4.5))
    for bg in ('canvas', 'nav', 'surface', 'raised', 'sunken'): lp.append(('subtle', bg, Lc['subtle'], Lc[bg], 4.5))
    for bg in ('canvas', 'nav', 'surface', 'raised'): lp.append(('accentText', bg, Lc['accentText'], Lc[bg], 4.5))
    lp.append(('accentText', 'accent-soft@raised', Lc['accentText'], over(Lc['accent'], 0.09, Lc['raised']), 4.5))
    for bg in ('accent', 'accentHover', 'accentPressed'): lp.append(('onAccent', bg, Lc['onAccent'], Lc[bg], 4.5))
    lp.append(('selectedText', 'selected', Lc['selectedText'], Lc['selected'], 4.5)); lp.append(('muted', 'selected', Lc['muted'], Lc['selected'], 4.5))
    for s in ('success', 'warning', 'danger', 'info'):
        for bg in ('surface', 'raised'): lp.append((s, bg, Lc[s], Lc[bg], 4.5))
        lp.append((s, s + '-soft@raised', Lc[s], over(Lc[s], 0.11, Lc['raised']), 4.5))
    for bg in ('canvas', 'nav', 'surface', 'raised'):
        lp.append(('focus', bg, Lc['focus'], Lc[bg], 3)); lp.append(('controlBorder', bg, Lc['controlBorder'], Lc[bg], 3))
    for n, (c, _) in lh.items():
        lp.append(('hue-' + n, 'raised', c, Lc['raised'], 4.5)); lp.append(('hue-' + n, 'own soft@raised', c, over(c, 0.12, Lc['raised']), 4.5))
        lp.append(('hue-' + n, 'own soft@sunken', c, over(c, 0.12, Lc['sunken']), 4.5))
    allok = table('Light (proposed surface values)', lp)
    for pid, p in PALETTES.items():
        c, d = derive(p); pp = []
        for fg in ('text', 'muted'):
            pp.append((fg, 'overlay (derived)', c[fg], d['overlay'], 4.5))
        pp.append(('subtle', 'overlay (derived)', c['subtle'], d['overlay'], 4.5))
        pp.append(('accentText', 'overlay (derived)', c['accentText'], d['overlay'], 4.5))
        pp.append(('focus', 'overlay (derived)', c['focus'], d['overlay'], 3))
        pp.append(('controlBorder', 'overlay (derived)', c['controlBorder'], d['overlay'], 3))
        for s in ('success', 'warning', 'danger', 'info'): pp.append((s, 'overlay (derived)', c[s], d['overlay'], 4.5))
        pp.append(('selectedText', 'selected-hover (derived)', c['selectedText'], mix(c['selected'], c['text'], 0.07), 4.5))
        pp.append(('tooltip-fg', 'tooltip-bg', c['canvas'], mix(c['text'], c['canvas'], 0.06), 4.5))
        for n, (col, t) in d['hues'].items():
            seed = rgb(DARK_HUE_SEEDS[n])
            worst_seed = min(cr(seed, c['raised']), cr(seed, d['overlay']))
            pp.append(('hue-%s (seed %s was %.2f, lifted %d%%)' % (n, DARK_HUE_SEEDS[n], worst_seed, round(t * 100)), 'raised', col, c['raised'], 4.5))
            pp.append(('hue-' + n, 'own soft@raised', col, over(col, 0.15, c['raised']), 4.5))
        allok = table('%s (derived roles only; the 29 preset roles are unchanged and already tested)' % p['name'], pp) and allok
    rows.append('Overall: ' + ('all pairs pass' if allok else 'FAILURES PRESENT'))
    (HERE / 'gen' / 'contrast-report.md').write_text('\n'.join(rows) + '\n')
    return allok

def main():
    out = ['/* GENERATED by gen/derive.py. Do not edit by hand. */', '', ':root {']
    for name, (z, ms, use) in SPRINGS.items():
        w, pts = spring(z)
        wr = w / (ms / 1000)
        out.append('  /* %s: damping ratio %.2f, %dms. WAAPI/JS parity: mass 1, stiffness %d, damping %.1f. Use: %s. */' % (name, z, ms, round(wr * wr), 2 * z * wr, use))
        out.append('  --hq-spring-%s: %s;' % (name, linear(pts)))
        out.append('  --hq-spring-%s-duration: %dms;' % (name, ms))
    out.append('}'); out.append('')
    css, changed = light_css()
    out.append('/* Light. Changed from hq-tokens.css: ' + '; '.join('%s %s to %s' % c for c in changed) + ' */')
    out.append(css)
    for pid, p in PALETTES.items(): out.append(palette_css(pid, p))
    (HERE / 'generated.css').write_text('\n'.join(out))
    ok = report()
    print('generated.css and gen/contrast-report.md written;', 'all contrast pairs pass' if ok else 'CONTRAST FAILURES')
    for name, (z, ms, use) in SPRINGS.items():
        w, pts = spring(z); print(name, 'peak %.3f' % max(pts))

if __name__ == '__main__': main()
