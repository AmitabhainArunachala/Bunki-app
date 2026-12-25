#!/usr/bin/env python3
"""Puts the signed corrections of sky-context-corrections.json into the three stored sky-context.json files.

  off      a sentence that has no place in a learning app: its text and its English go, its number stays as an empty
           place, so every other row keeps its number (the join refuses a gap); no word leads to it any more
  links    a word that hangs on a sentence in which another word is written alike (自転 on 自転車)
  english  an English line that was wrong or no English, by number, old line and new line
  the rule a word that only stands inside a longer word written with more kanji is not an example of it (longer_word.py),
           in the sentences and in the grammar examples

Every step checks what stood there before and stops on anything else. A second run changes nothing.

usage: /usr/bin/python3 prototypes/corridor/tools/correct_sky_context.py   (then node scripts/build-data-manifest.mjs)
"""
import collections
import hashlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from longer_word import known_words, longer_word, only_inside  # noqa: E402

DATA = os.path.normpath(os.path.join(HERE, '..', 'data'))
LIST = os.path.join(HERE, 'sky-context-corrections.json')
POOLS = ('share_alike', 'proprietary_safe', 'original')
NOTE = ('Corrected after the build by tools/correct_sky_context.py: an empty sentence row is one that was taken off (its number '
        'stays so that no other row moves), and a word that only stands inside a longer word written with more kanji is not '
        'linked to that sentence.')


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


with open(LIST, 'rb') as f:
    raw_list = f.read()
fix = json.loads(raw_list)
files = {}
for pool in POOLS:
    with open(os.path.join(DATA, pool, 'sky-context.json'), encoding='utf-8') as f:
        files[pool] = json.load(f)
rows = {row[0]: row for body in files.values() for row in body['sentences']}
words = known_words(DATA)
count = collections.Counter()

off = set()
for item in fix['off']:
    row = rows[item['sentence']]
    off.add(row[0])
    if row[2] == '' and row[3] == '':
        continue
    if sha(row[2].encode()) != item['textSha256']:
        sys.exit(f"sentence {row[0]} is not the one that was read")
    row[2] = row[3] = ''
    count['sentences taken off'] += 1
for item in fix['english']:
    row = rows[item['sentence']]
    if row[3] == item['now']:
        continue
    if row[3] != item['was']:
        sys.exit(f"sentence {row[0]}: the English is neither the old line nor the new one")
    row[3] = item['now']
    count['English lines'] += 1
wrong = {(item['word'], item['sentence']): item for item in fix['links']}
left = collections.defaultdict(list)
for pool in POOLS:
    kept = []
    for link in files[pool]['links']:
        word, number, start, length, _ = link
        if number in off:
            count['links to them'] += 1
        elif (word, number) in wrong:
            count['links on the wrong word'] += 1
        elif longer_word(rows[number][2], start, length, words):
            count['links inside a longer word'] += 1
        else:
            kept.append(link)
            left[word].append(link)
    files[pool]['links'] = kept
for links in left.values():   # the rank among that word's sentences closes up
    for rank, link in enumerate(sorted(links, key=lambda x: x[4])):
        link[4] = rank
for row in files['original']['grammar']:
    texts = [ja for ja, _ in row[7]]
    kept = [word for word in row[8] if not only_inside(word, texts, words)]
    count['grammar words inside a longer word'] += len(row[8]) - len(kept)
    row[8] = kept
for pool, body in files.items():
    body['counts']['links'] = len(body['links'])
    body['notes'] = [note for note in body['notes'] if note != NOTE] + [NOTE]
    body['sources'] = [s for s in body['sources'] if s['id'] != 'corrections'] + [{
        'id': 'corrections', 'kind': 'retained-file', 'path': 'prototypes/corridor/tools/sky-context-corrections.json',
        'sha256': sha(raw_list), 'bytes': len(raw_list)}]
    path = os.path.join(DATA, pool, 'sky-context.json')
    with open(path + '.tmp', 'w', encoding='utf-8') as f:
        json.dump(body, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    os.replace(path + '.tmp', path)
print(dict(count) or 'nothing to change')
