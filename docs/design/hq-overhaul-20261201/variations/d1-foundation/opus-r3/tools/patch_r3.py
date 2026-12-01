#!/usr/bin/env python3
"""One-off round-3 patch of the copied r2 gallery: base-dark support, R11 caption/count fixes, N6 frames, r3 includes.
Usage: python3 -I tools/patch_r3.py (idempotent: reports MISS for replacements already applied)."""
import os
OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def patch(name, reps):
    p = os.path.join(OUT, name)
    s = open(p).read()
    for a, b in reps:
        if a not in s:
            print('MISS', name, a[:70])
        s = s.replace(a, b)
    open(p, 'w').write(s)

patch('gallery.js', [
    ("const palette = PALS[q.get('palette')] ? q.get('palette') : 'graphite';", "const palette = q.get('palette') === 'base' ? 'base' : (PALS[q.get('palette')] ? q.get('palette') : 'graphite');"),
    ("if (theme === 'dark') root.classList.add('hq-pal-' + palette);", "if (theme === 'dark' && palette !== 'base') root.classList.add('hq-pal-' + palette);"),
    ("const themeLabel = theme === 'light' ? 'Light' : PALS[palette] + ' (dark)';", "const themeLabel = theme === 'light' ? 'Light' : palette === 'base' ? 'Base dark' : PALS[palette] + ' (dark)';"),
    ('Board<span class="c">14</span>', 'Board<span class="c">10</span>'),
    ('List<span class="c">14</span>', 'List<span class="c">10</span>'),
    ("${status('info', '14 items')}", "${status('info', '10 items')}"),
    ('<header>Inbox <span class="n">4</span></header>${card(\'Order tea samples for', '<header>Inbox <span class="n">3</span></header>${card(\'Order tea samples for'),
    ('<header>Next <span class="n">5</span></header>${card(\'Draft the spring market stall list\', \'Market prep\', \'teal\', \'12 Dec\', { sel: true })}', '<header>Next <span class="n">3</span></header>${card(\'Draft the spring market stall list\', \'Market prep\', \'teal\', \'12 Dec\', { sel: true })}'),
    ('<header>Done <span class="n">3</span></header>', '<header>Done <span class="n">2</span></header>'),
    ('<header>Inbox <span class="n">4</span></header>${card(\'Order tea samples\', ', '<header>Inbox <span class="n">2</span></header>${card(\'Order tea samples\', '),
    ('<header>Next <span class="n">5</span></header>${card(\'Draft the spring market stall list\', \'Market prep\', \'teal\', \'12 Dec\')}', '<header>Next <span class="n">2</span></header>${card(\'Draft the spring market stall list\', \'Market prep\', \'teal\', \'12 Dec\')}'),
    ('<header>Waiting <span class="n">2</span></header>${card(\'Hear back about the awning\', \'Market prep\', \'teal\', \'\')}</div></div>`;', '<header>Waiting <span class="n">1</span></header>${card(\'Hear back about the awning\', \'Market prep\', \'teal\', \'\')}</div></div>`;'),
    ('its 14 items', 'its 10 items'),
    ('SaveIndicator · six states in one fixed slot', 'SaveIndicator · seven states in one fixed slot'),
    ('toasts bottom-end, at most 3 + “+N earlier”, non-expiring ones have × · offline keeps content', 'toasts bottom-end; a column shows at most 3 + “+N earlier” · non-expiring ones have ×'),
    ('Toast column (360, e3, drain bar keeps running under reduced motion)', 'Two separate moments: column A is 3 toasts + “+2 earlier”; column B is 2 toasts · 360 wide, e3'),
    ('flips up and to the left (flip + shift, 4px from the anchor, 8px from the window edge).', 'flips up and to the left, end-aligned 4px from the anchor. Shift engages only within 8px of the window edge; here the menu’s right edge is <span data-gap=".nm-menu"></span> px from it, so no shift.'),
    ('Sheet ≥ 960px: non-modal, no scrim, 380 wide, e3, leading radius 12', 'Sheet ≥ 960px: non-modal, no scrim, e3, leading radius 12 · drawn <span data-w=".ovl-frame .hq-sheet"></span> px wide in this frame (380 in the app)'),
    ("  ['Saving… → Saved', 'cross-fade max(fast, floor)', saveFrame]];", "  ['Saving… → Saved', 'old word hidden at once; new word fades max(fast, floor) (N6)', saveFrame]];"),
    ("['Save word swap', 'cross-fade 90', saveFrame]", "['Save word swap', 'hide old at once, fade new 90 (N6)', saveFrame]"),
    ("['Skeleton → content, save word swap', 'opacity', 'max(fast, fade-floor)', 'standard', '–', '90 ms fade']", "['Skeleton → content; save word swap (old word hidden at once, new word fades in)', 'opacity (incoming only)', 'max(fast, fade-floor)', 'standard', '–', '90 ms fade']"),
    ("  /* ---------------------------------------------------------------- mount */", "  if (window.R3SCREENS) S.push(...window.R3SCREENS({ btn, iconBtn, field, tf, check, radio, sw, swRow, seg, chip, status, menu, listbox, tooltip, save, toast, ico, pane, mx, section, readout, titlebar, rail, card, workScreen, secnavWork, strip, F, bl, theme, palette, themeLabel, hues, spin }));\n  /* ---------------------------------------------------------------- mount */"),
    ("  $$('[data-readout]').forEach((el) => { const f = readouts[el.dataset.readout]; if (f) el.textContent = 'Measured: ' + f(el); });",
     "  if (window.R3MEASURE) window.R3MEASURE({ $, $$, R, edgeRatio, col, hex, readouts, theme, palette });\n  $$('[data-readout]').forEach((el) => { const f = readouts[el.dataset.readout]; if (f) el.textContent = 'Measured: ' + f(el); });\n  $$('[data-gap]').forEach((el) => { const m = $(el.dataset.gap); const app = m && m.closest('.app'); if (m && app) el.textContent = Math.round(app.getBoundingClientRect().right - m.getBoundingClientRect().right); });\n  $$('[data-w]').forEach((el) => { const m = $(el.dataset.w); if (m) el.textContent = Math.round(m.getBoundingClientRect().width); });"),
])
patch('gen/frames.css', [
    ('.m-word-out { animation: hq-fade-out max(var(--hq-duration-fast), var(--hq-duration-fade-floor)) var(--hq-ease-standard) both; }',
     '.m-word-out { visibility: hidden; animation: none; } /* N6 (R6): the outgoing word hides at once */\n.m-word-out-r2 { animation: hq-fade-out max(var(--hq-duration-fast), var(--hq-duration-fade-floor)) var(--hq-ease-standard) both; } /* r2 cross-fade, for comparison only */'),
])
patch('gallery-layout.css', [('.ovl-frame .hq-sheet { width: 340px; }', '.ovl-frame .hq-sheet { width: var(--hq-size-sheet, 380px); }')])
patch('index.html', [
    ('<title>Tempered Kit · round 2</title>', '<title>Tempered Kit · round 3</title>'),
    ('<link rel="stylesheet" href="gen/frames.css">', '<link rel="stylesheet" href="gen/frames.css">\n<link rel="stylesheet" href="gen/r3-hues.css">\n<link rel="stylesheet" href="r3.css">\n<link rel="stylesheet" href="r3-gallery.css">'),
    ('<script src="gallery.js"></script>', '<script src="gen/r3-data.js"></script>\n<script src="gallery-r3.js"></script>\n<script src="gallery.js"></script>'),
    ('<h1>Tempered Kit · D1 Foundation, round 2</h1>', '<h1>Tempered Kit · D1 Foundation, round 3</h1>\n  <p>Round 3 closes the round-2 findings R1, R2, R4, R5, R6, R9, R11, R13 and R14 on top of the build delta N1–N8, and draws the boards that were owed: D4 (light canvas on Design, Work, Social and Settings), D6 (hue graphic against coloured label text, in base dark and all four palettes), D7 (raised floats with a new shadow-ink keyline against a lifted fill, in Sage and Harbor) and the drop-spring test. Every number on a board is measured live or comes from <code>gen/r3-measurements.md</code>.</p>'),
])
print('patched')
