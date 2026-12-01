#!/usr/bin/env python3
"""Writes render job lists for tools/render.mjs. Usage: python3 -I tools/jobs.py <group> > jobs.json
Groups: sheets, palettes, narrow, forced, boards, d2parts, d2compose, all."""
import json, sys

SHEETS = ['tokens-color', 'tokens-scale', 'elevation', 'buttons', 'fields', 'choices', 'chips', 'overlays', 'feedback', 'work', 'motion']
NARROW = [('narrow-button', 'button'), ('narrow-field', 'field'), ('narrow-segmented', 'segmented'), ('narrow-menu', 'menu'), ('narrow-dialog', 'dialog'), ('narrow-sheet', 'sheet'), ('narrow-toast', 'toast')]
RM = [{'name': 'prefers-reduced-motion', 'value': 'reduce'}]

def j(url, out, w=1440, h=900, media=None):
    d = {'url': url, 'out': 'renders/' + out, 'w': w, 'h': h}
    if media: d['media'] = media
    return d

def group(g):
    out = []
    if g in ('sheets', 'all'):
        for s in SHEETS:
            h = 1240 if s == 'motion' else 900
            out.append(j(f'index.html?screen={s}&theme=light', f'{s}-light.png', 1440, h))
            out.append(j(f'index.html?screen={s}&theme=dark&palette=graphite', f'{s}-dark.png', 1440, h))
    if g in ('palettes', 'all'):
        for s in SHEETS:
            if s in ('motion',): continue
            for p in ('slate', 'harbor', 'sage'):
                out.append(j(f'index.html?screen={s}&theme=dark&palette={p}', f'{s}-dark-{p}.png'))
    if g in ('narrow', 'all'):
        for s, n in NARROW:
            out.append(j(f'index.html?screen={s}&theme=light', f'{n}-narrow-light.png', 760, 560))
            out.append(j(f'index.html?screen={s}&theme=dark&palette=graphite', f'{n}-narrow-dark.png', 760, 560))
    if g in ('forced', 'all'):
        out.append(j('index.html?screen=forced&theme=light', 'forced-light.png', media=[{'name': 'forced-colors', 'value': 'active'}, {'name': 'prefers-color-scheme', 'value': 'light'}]))
        out.append(j('index.html?screen=forced&theme=dark&palette=graphite', 'forced-dark.png', media=[{'name': 'forced-colors', 'value': 'active'}, {'name': 'prefers-color-scheme', 'value': 'dark'}]))
    if g in ('boards', 'all'):
        for t, q in (('light', 'theme=light'), ('dark', 'theme=dark&palette=graphite')):
            out.append(j(f'index.html?screen=d1&{q}', f'd1-board-{t}.png'))
            out.append(j(f'index.html?screen=d1-more&{q}', f'd1-more-{t}.png'))
            out.append(j(f'index.html?screen=d3&{q}', f'd3-board-{t}.png', 2880, 900))
            out.append(j(f'index.html?screen=d3-narrow&{q}', f'd3-board-narrow-{t}.png', 1520, 560))
            out.append(j(f'index.html?screen=d5&{q}', f'd5-board-{t}.png'))
    if g in ('d2parts', 'all'):
        for t, q in (('light', 'theme=light'), ('dark', 'theme=dark&palette=graphite')):
            out.append(dict(j(f'index.html?screen=d2&{q}', f'd2-os-{t}.png', 1440, 640, RM), out=f'gen/d2-parts/d2-os-{t}.png'))
            out.append(dict(j(f'index.html?screen=d2&{q}&motion=reduce', f'd2-attr-{t}.png', 1440, 640), out=f'gen/d2-parts/d2-attr-{t}.png'))
    if g in ('d2compose', 'all'):
        for t, q in (('light', 'theme=light'), ('dark', 'theme=dark&palette=graphite')):
            cap1 = 'Trigger 1: OS query prefers-reduced-motion: reduce (emulated) · no data-hq-motion attribute'.replace(' ', '%20')
            cap2 = 'Trigger 2: html data-hq-motion=reduce · OS query not set'.replace(' ', '%20')
            out.append(j(f'index.html?screen=compose&{q}&parts={cap1}|gen/d2-parts/d2-os-{t}.png,{cap2}|gen/d2-parts/d2-attr-{t}.png', f'd2-board-{t}.png', 1440, 1352))
    return out

json.dump([x for g in sys.argv[1:] for x in group(g)], sys.stdout, indent=0)
