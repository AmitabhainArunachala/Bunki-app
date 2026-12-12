#!/usr/bin/env python3
"""Which part of each kanji is its radical, for the sky of the stars (sky/star6).

The sky files every kanji under a radical (sky-stars.json: stars[k][0] -> constellations[i]). This tool finds, in the
pinned KanjiVG archive, the group of strokes that IS that radical inside the character, and writes it as a small map
of the character's own box: 24 x 24 cells, a cell set where the nearest stroke belongs to the radical. The engine
lays that map over the printed character and writes the radical's strokes in vermilion (sky-world.js, makeSprite).

  python3 prototypes/corridor/tools/build_sky_radical_masks.py --upstream /absolute/path/to/upstream.zip [--check]

The archive is the one data/kanjivg/README.md describes (not committed, 24 MB); its bytes are checked against the pin
in data/share_alike/parts-graph/g5-inputs.json before any member is read. Nothing is guessed: a character gets a map only where
KanjiVG itself names a group by the radical the sky files it under (by element or by original form, e.g. a group
written 氵 whose original is 水). Where it does not, the character is left whole in its one colour and is counted.
--check rebuilds in memory and fails if the committed file differs.

Source: KanjiVG, Ulrich Apel and contributors, https://kanjivg.tagaini.net/, CC BY-SA 3.0. The output is a
derivative of it and carries the same licence (it stands beside the other share-alike data of the sky).
"""
import argparse, base64, hashlib, json, re, sys, zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
KVG = '{http://kanjivg.tagaini.net}'
GRID = 24
MARGIN = 4.0          # of KanjiVG's 109 units: about half the width of a printed stroke
OUT = ROOT / 'sky' / 'star6' / 'sky-radmask.json'

# the side forms the engine itself names (sky-world.js VARIANT and RAD_SAY.also), and the forms KanjiVG writes for the
# radicals the sky keeps in their full dictionary form
SIDE = {'火': '灬', '水': '氵氺', '心': '忄⺗', '手': '扌', '人': '亻𠆢', '刀': '刂', '犬': '犭', '示': '礻', '衣': '衤', '食': '飠',
        '艸': '艹', '辵': '辶⻌', '网': '罒', '竹': '⺮', '糸': '糹', '言': '訁', '金': '釒', '牛': '牜', '老': '耂', '肉': '月⺼',
        '阜': '阝', '邑': '阝', '玉': '王', '小': '⺌', '靑': '青', '黃': '黄', '黑': '黒', '齒': '歯', '麥': '麦', '戶': '戸',
        '齊': '斉', '襾': '西覀', '尢': '尤', '无': '旡', '毋': '母', '巛': '川', '攵': '攴', '歹': '歺', '爪': '爫', '彐': '彑⺕',
        '匸': '匚', '夊': '夂', '舛': '舛', '卩': '㔾', '疋': '⺪', '曰': '日', '艮': '艮', '鹵': '鹵', '鬯': '鬯'}
# 阝 stands for two radicals: KanjiVG tells them apart by kvg:original, so the bare sign alone is never taken
AMBIGUOUS = {'阝': {'阜', '邑'}, '月': {'肉'}, '王': {'玉'}, '日': {'曰'}}

TOKEN = re.compile(r'([MmLlHhVvCcSsQqTtZz])|(-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)')


def flatten(d):
    """A KanjiVG path as points along it (about one per unit)."""
    pts, cmd, nums = [], None, []
    x = y = sx = sy = 0.0
    px = py = None            # the last control point, for S and T
    toks = TOKEN.findall(d)
    i = 0

    def take(n):
        nonlocal i
        vals = []
        while len(vals) < n and i < len(toks):
            if toks[i][1] == '':
                break
            vals.append(float(toks[i][1])); i += 1
        return vals if len(vals) == n else None

    def bez(p0, p1, p2, p3):
        n = max(4, int((abs(p3[0] - p0[0]) + abs(p3[1] - p0[1]) + abs(p1[0] - p0[0]) + abs(p1[1] - p0[1])) / 1.2))
        for s in range(1, n + 1):
            t = s / n; mt = 1 - t
            pts.append((mt ** 3 * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t ** 3 * p3[0],
                        mt ** 3 * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t ** 3 * p3[1]))

    def line(x1, y1):
        n = max(1, int((abs(x1 - x) + abs(y1 - y)) / 1.2))
        for s in range(1, n + 1):
            pts.append((x + (x1 - x) * s / n, y + (y1 - y) * s / n))

    while i < len(toks):
        if toks[i][0]:
            cmd = toks[i][0]; i += 1
            if cmd in 'Zz':
                line(sx, sy); x, y = sx, sy
            continue
        if cmd is None:
            raise ValueError('path starts without a command: ' + d[:40])
        rel = cmd.islower(); c = cmd.upper()
        if c == 'M':
            v = take(2)
            if v is None: break
            x, y = (x + v[0], y + v[1]) if rel else (v[0], v[1]); sx, sy = x, y; pts.append((x, y)); cmd = 'l' if rel else 'L'; px = py = None
        elif c == 'L':
            v = take(2)
            if v is None: break
            x1, y1 = (x + v[0], y + v[1]) if rel else (v[0], v[1]); line(x1, y1); x, y = x1, y1; px = py = None
        elif c == 'H':
            v = take(1)
            if v is None: break
            x1 = x + v[0] if rel else v[0]; line(x1, y); x = x1; px = py = None
        elif c == 'V':
            v = take(1)
            if v is None: break
            y1 = y + v[0] if rel else v[0]; line(x, y1); y = y1; px = py = None
        elif c == 'C':
            v = take(6)
            if v is None: break
            if rel: v = [v[0] + x, v[1] + y, v[2] + x, v[3] + y, v[4] + x, v[5] + y]
            bez((x, y), (v[0], v[1]), (v[2], v[3]), (v[4], v[5])); px, py = v[2], v[3]; x, y = v[4], v[5]
        elif c == 'S':
            v = take(4)
            if v is None: break
            if rel: v = [v[0] + x, v[1] + y, v[2] + x, v[3] + y]
            c1 = (2 * x - px, 2 * y - py) if px is not None else (x, y)
            bez((x, y), c1, (v[0], v[1]), (v[2], v[3])); px, py = v[0], v[1]; x, y = v[2], v[3]
        elif c == 'Q':
            v = take(4)
            if v is None: break
            if rel: v = [v[0] + x, v[1] + y, v[2] + x, v[3] + y]
            c1 = (x + 2 / 3 * (v[0] - x), y + 2 / 3 * (v[1] - y)); c2 = (v[2] + 2 / 3 * (v[0] - v[2]), v[3] + 2 / 3 * (v[1] - v[3]))
            bez((x, y), c1, c2, (v[2], v[3])); px, py = v[0], v[1]; x, y = v[2], v[3]
        elif c == 'T':
            v = take(2)
            if v is None: break
            if rel: v = [v[0] + x, v[1] + y]
            q = (2 * x - px, 2 * y - py) if px is not None else (x, y)
            c1 = (x + 2 / 3 * (q[0] - x), y + 2 / 3 * (q[1] - y)); c2 = (v[0] + 2 / 3 * (q[0] - v[0]), v[1] + 2 / 3 * (q[1] - v[1]))
            bez((x, y), c1, c2, (v[0], v[1])); px, py = q; x, y = v[0], v[1]
        else:
            raise ValueError('unknown path command ' + cmd)
    return pts


def strokes_and_groups(svg_text):
    """([points per stroke], [group: {element, original, radical, part, strokes: set of stroke numbers}]) in writing order."""
    root = ET.fromstring(svg_text)
    strokes, groups = [], []

    def walk(node, open_groups):
        tag = node.tag.split('}')[-1]
        mine = open_groups
        if tag == 'g':
            el = node.get(KVG + 'element')
            if el is not None or node.get(KVG + 'radical') is not None:
                g = {'element': el or '', 'original': node.get(KVG + 'original') or '', 'radical': node.get(KVG + 'radical') or '',
                     'part': node.get(KVG + 'part') or '', 'strokes': set()}
                groups.append(g); mine = open_groups + [g]
        elif tag == 'path':
            n = len(strokes); strokes.append(flatten(node.get('d')))
            for g in open_groups: g['strokes'].add(n)
            return
        for child in node: walk(child, mine)

    for top in root:
        if (top.get('id') or '').startswith('kvg:StrokePaths'):
            walk(top, [])
    return strokes, groups


def radical_strokes(ch, forms, key, groups, n_strokes):
    """The stroke numbers of the radical in this character, or None; and how they were found."""
    if ch in forms:
        return set(range(n_strokes)), 'itself'
    hits = []
    for g in groups:
        el, og = g['element'], g['original']
        named = (og in forms) or (el in forms and not (el in AMBIGUOUS and key in AMBIGUOUS[el] and og not in forms and og != ''))
        if el in AMBIGUOUS and key in AMBIGUOUS[el] and og == '' and not g['radical']:
            named = False          # a bare 月, 王, 阝 or 日 that KanjiVG does not mark as the radical is not taken for 肉, 玉, 阜/邑 or 曰
        if named and g['strokes']:
            hits.append(g)
    if not hits:
        return None, 'unnamed'
    marked = [g for g in hits if g['radical']]
    pool = marked or hits
    if not marked and len({(g['element'], g['original']) for g in pool}) == 1 and len(pool) > 1 and not all(g['part'] for g in pool):
        # the radical's shape occurs more than once and none is marked (品): take the first written, as a dictionary files it
        pool = [min(pool, key=lambda g: min(g['strokes']))]
    out = set()
    for g in pool: out |= g['strokes']
    if len(out) >= n_strokes:
        return set(range(n_strokes)), 'itself'
    return out, ('marked' if marked else 'named')


def mask_bits(strokes, rad):
    pts_r = np.array([p for i, s in enumerate(strokes) if i in rad for p in s], dtype=np.float64)
    pts_o = np.array([p for i, s in enumerate(strokes) if i not in rad for p in s], dtype=np.float64)
    allp = np.vstack([pts_r, pts_o])
    x0, y0 = allp.min(axis=0) - MARGIN; x1, y1 = allp.max(axis=0) + MARGIN
    gx = x0 + (np.arange(GRID) + 0.5) / GRID * (x1 - x0); gy = y0 + (np.arange(GRID) + 0.5) / GRID * (y1 - y0)
    cx, cy = np.meshgrid(gx, gy); cells = np.stack([cx.ravel(), cy.ravel()], axis=1)
    dr = np.sqrt(((cells[:, None, :] - pts_r[None, :, :]) ** 2).sum(axis=2)).min(axis=1)
    do = np.sqrt(((cells[:, None, :] - pts_o[None, :, :]) ** 2).sum(axis=2)).min(axis=1)
    bits = (dr < do).astype(np.uint8)
    return base64.b64encode(np.packbits(bits).tobytes()).decode('ascii'), float(bits.mean())


def build(upstream):
    pins = json.loads((ROOT / 'data' / 'share_alike' / 'parts-graph' / 'g5-inputs.json').read_text(encoding='utf8'))['upstream']
    raw = Path(upstream).read_bytes()
    if len(raw) != pins['bytes'] or hashlib.sha256(raw).hexdigest() != pins['sha256']:
        raise SystemExit('the archive is not the pinned KanjiVG archive (size or sha256 differs from data/share_alike/parts-graph/g5-inputs.json)')
    z = zipfile.ZipFile(upstream); prefix = f"kanjivg-{pins['version']}/kanji/"
    sky = json.loads((ROOT / 'data' / 'share_alike' / 'sky.json').read_text(encoding='utf8'))
    stars = json.loads((ROOT / 'sky' / 'star6' / 'sky-stars.json').read_text(encoding='utf8'))
    cons = stars['constellations']; names = set(z.namelist())
    out, how, left = [], {'itself': 0, 'marked': 0, 'named': 0, 'unnamed': 0, 'no-source': 0}, []
    for k, row in enumerate(sky['kanji']):
        ch = row[0]; c = cons[stars['stars'][k][0]]; key = c['key']
        forms = set(c['label'].split()) | {key, c.get('fig') or key} | set(SIDE.get(key, ''))
        member = prefix + format(ord(ch), '05x') + '.svg'
        if member not in names:
            how['no-source'] += 1; left.append(ch); out.append(''); continue
        strokes, groups = strokes_and_groups(z.read(member).decode('utf8'))
        rad, found = radical_strokes(ch, forms, key, groups, len(strokes))
        how[found] += 1
        if rad is None:
            left.append(ch); out.append(''); continue
        if found == 'itself':
            out.append('1'); continue
        bits, _ = mask_bits(strokes, rad); out.append(bits)
    doc = {
        'v': 1,
        'what': ('m[k], for kanji k of sky-data: which part of the character is the radical its constellation is named for. '
                 '"" = KanjiVG names no such group in this character (it is written in one colour); "1" = the character is the radical itself; '
                 f'otherwise base64 of {GRID}x{GRID} bits, row by row from the top left, over the box of the character\'s strokes widened by {MARGIN:g} of '
                 'KanjiVG\'s 109 units on every side: a bit is set where the nearest stroke belongs to the radical. '
                 'Built by tools/build_sky_radical_masks.py; nothing in it is guessed.'),
        'grid': GRID, 'margin': MARGIN,
        'source': {'dataset': 'KanjiVG', 'version': pins['version'], 'licence': 'CC BY-SA 3.0',
                   'attribution': 'KanjiVG, Ulrich Apel and contributors, https://kanjivg.tagaini.net/'},
        'counts': {'kanji': len(out), 'withRadical': sum(1 for m in out if m), 'itself': how['itself'], 'markedByKanjiVG': how['marked'],
                   'namedByKanjiVG': how['named'], 'leftWhole': len(left)},
        'leftWhole': ''.join(left),
        'm': out,
    }
    return json.dumps(doc, ensure_ascii=False, separators=(',', ':')) + '\n'


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--upstream', required=True); ap.add_argument('--check', action='store_true')
    a = ap.parse_args(); text = build(a.upstream)
    if a.check:
        if not OUT.exists() or OUT.read_text(encoding='utf8') != text:
            print('sky-radmask.json differs from what the pinned archive gives'); sys.exit(1)
        print('sky-radmask.json is what the pinned archive gives'); return
    OUT.write_text(text, encoding='utf8'); d = json.loads(text)
    print(json.dumps(d['counts'], ensure_ascii=False)); print('left whole:', d['leftWhole'])


if __name__ == '__main__':
    main()
