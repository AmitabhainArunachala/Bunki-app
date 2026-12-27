#!/usr/bin/env python3
"""Enter the reviewed senses of sense-sidecar-reviews.json that the sidecar does not have yet.

A full build of data/articles/senses.json (build-sense-sidecar.py) needs the rounds' own config, which is not in the
repository. A review entered by hand needs none of it: this writes its row and its receipt the way the builder writes
a review of a token no round asked about, and leaves every other byte of both files as it is.

  python3 prototypes/corridor/tools/add-sense-reviews.py           enter what is missing
  python3 prototypes/corridor/tools/add-sense-reviews.py --check   say what is missing, change nothing (exit 1)

A row of the sidecar is also a case of the sense-truth check and moves what is pinned to the sidecar; the "about" of
sense-sidecar-reviews.json lists those steps.
"""
import importlib.util
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('builder', HERE / 'build-sense-sidecar.py')
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


def write_sidecar(sidecar):
    return json.dumps(sidecar, ensure_ascii=False, separators=(',', ':')) + '\n'


def write_receipts(receipts):
    head = {key: value for key, value in receipts.items() if key != 'tasks'}
    tasks = receipts['tasks']
    lines = [json.dumps(head, ensure_ascii=False, indent=1)[:-2] + ',\n "tasks": [']
    lines += [' ' + json.dumps(row, ensure_ascii=False) + (',' if k < len(tasks) - 1 else '') for k, row in enumerate(tasks)]
    lines += [' ]', '}']
    return '\n'.join(lines) + '\n'


def main():
    check = '--check' in sys.argv[1:]
    sidecar_text = builder.SIDECAR.read_text('utf-8')
    receipts_text = builder.RECEIPTS.read_text('utf-8')
    sidecar, receipts = json.loads(sidecar_text), json.loads(receipts_text)
    # nothing is written unless this writing gives back both files as they stand, byte for byte
    assert write_sidecar(sidecar) == sidecar_text, 'the sidecar is not written the builder\'s way'
    assert write_receipts(receipts) == receipts_text, 'the receipts are not written the builder\'s way'
    added = []
    for review in json.loads(builder.REVIEWS.read_text('utf-8'))['review']:
        passage, index = review['passage'], review['index']
        seq, k = review['choice'].split(':')
        if sidecar['articles'].get(passage, {}).get(str(index)) == [seq, int(k), 'review']:
            continue
        assert str(index) not in sidecar['articles'].get(passage, {}), f'{passage} {index} already has another row'
        assert not any(row['passage'] == passage and row['index'] == index for row in receipts['tasks']), (passage, index)
        glosses = builder.sense_glosses(seq, int(k))
        assert glosses, f'{passage} {index}: entry {seq} has no sense {k}'
        sentence, surface = builder.sentence_of(passage, index)
        rows = sidecar['articles'].setdefault(passage, {})
        rows[str(index)] = [seq, int(k), 'review']
        sidecar['articles'][passage] = dict(sorted(rows.items(), key=lambda row: int(row[0])))
        receipts['tasks'].append({
            'passage': passage, 'index': index, 'surface': surface, 'round': 'review', 'sentence': sentence,
            'rules': None, 'a': None, 'b': None, 'c': None, 'source': 'review',
            'review': {'choice': review['choice'], 'gloss': '; '.join(glosses[:3]), 'reason': review['reason']},
        })
        receipts['tally']['review'] += 1
        added.append(f'{passage} {index}: {sentence} = {seq} "{glosses[0]}"')
    for line in added:
        print(('missing: ' if check else 'entered: ') + line)
    if check:
        return 1 if added else 0
    if added:
        sidecar['articles'] = dict(sorted(sidecar['articles'].items()))
        receipts['tasks'].sort(key=lambda row: (row['passage'], row['index']))
        builder.SIDECAR.write_text(write_sidecar(sidecar), 'utf-8')
        builder.RECEIPTS.write_text(write_receipts(receipts), 'utf-8')
    print(json.dumps({'rows': sum(len(rows) for rows in sidecar['articles'].values()), 'tally': receipts['tally'],
                      'tasks': len(receipts['tasks'])}))
    return 0


if __name__ == '__main__':
    sys.exit(main())
