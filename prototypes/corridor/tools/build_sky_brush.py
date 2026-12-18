#!/usr/bin/env python3
"""Index exact stroke numbers for the opened sky sculpture.

python3 tools/build_sky_brush.py --upstream /path/to/kanjivg/upstream.zip [--check]

Use the same family and source group as the small atlas. The atlas's
nearest-stroke bitmap cannot identify an exact stroke in a different font.
Admit only identical Japanese paths, in order, from the bundled stroke player.
No path geometry is copied to the index.
"""
import argparse
import hashlib
import json
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree

from build_sky_radical_masks import ROOT, SIDE, radical_strokes, strokes_and_groups

OUTPUT = ROOT / 'sky/star7/brush-cuts.json'


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build(upstream):
    data = ROOT / 'data/share_alike'
    star = ROOT / 'sky/star6'
    pins = json.loads((data / 'parts-graph/g5-inputs.json').read_bytes())['upstream']
    if upstream.stat().st_size != pins['bytes'] or digest(upstream) != pins['sha256']:
        raise SystemExit('Expected the pinned KanjiVG archive')
    stars = json.loads((star / 'sky-stars.json').read_bytes())
    letters = json.loads((data / 'sky.json').read_bytes())['kanji']
    path_file = data / 'strokes.json'
    strokes = json.loads(path_file.read_bytes())['strokes']
    prefix = f"kanjivg-{pins['version']}/kanji/"
    groups = {}
    with zipfile.ZipFile(upstream) as archive:
        for row, position in zip(letters, stars['stars'], strict=True):
            ch = row[0]
            c = stars['constellations'][position[0]]
            key = c['key']
            forms = set(c['label'].split()) | {key, c.get('fig') or key} | set(SIDE.get(key, ''))
            name = prefix + format(ord(ch), '05x') + '.svg'
            if name not in archive.NameToInfo or ch not in strokes or ch in forms:
                continue
            svg = archive.read(name).decode('utf8')
            paths = [n.get('d') for t in ElementTree.fromstring(svg)
                     if (t.get('id') or '').startswith('kvg:StrokePaths')
                     for n in t.iter() if n.tag.split('}')[-1] == 'path']
            if paths != strokes[ch]:
                continue
            source, nodes = strokes_and_groups(svg)
            radical, why = radical_strokes(ch, forms, key, nodes, len(source))
            if not radical or why not in ('marked', 'named') or len(source) != len(paths):
                continue
            if ch in groups or not 0 < len(radical) < len(paths):
                raise ValueError('Ambiguous cut ' + ch)
            groups[ch] = [key, len(paths), sum(1 << i for i in radical)]
    result = {
        'v': 1, 'pool': 'share_alike',
        'source': {'name': 'KanjiVG', 'version': pins['version'], 'licence': 'CC BY-SA 3.0',
                   'attribution': 'Ulrich Apel and contributors, https://kanjivg.tagaini.net/'},
        'what': '[sky family, stroke count, family stroke bits from first to last starting at bit 0]',
        'strokesSha256': digest(path_file), 'cuts': groups,
    }
    return (json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n').encode('utf8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--upstream', type=Path, required=True)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    payload = build(args.upstream)
    if args.check:
        if not OUTPUT.is_file() or OUTPUT.read_bytes() != payload:
            sys.exit('brush-cuts.json differs from the pinned groups')
    else:
        OUTPUT.write_bytes(payload)
    print(len(json.loads(payload)['cuts']), 'exact groups', hashlib.sha256(payload).hexdigest())


if __name__ == '__main__':
    main()
