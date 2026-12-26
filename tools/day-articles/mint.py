"""Cuts a day's texts into the reader's own form with the app's own machinery (tools/build_articles.py).

    python tools/day-articles/mint.py <texts.json> <out>

texts.json: {"readings": [...], "segments": [...],
             "articles": [{"row": {...}, "text": "...", "lines": ["one printed line", ...], "english": ["its English", ...]}]}
"lines" may be missing: then the English goes by the sentence, or by the paragraph.
Writes <out>/<file> and <out>/en/<file>, and prints the rows with their level and facets. Nothing of the shelf is changed.
"""
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(REPO / 'prototypes/corridor/tools'), str(REPO)]

import build_articles as ba  # noqa: E402
from corpus.grading._mecab import get_tagger  # noqa: E402
from reading_facets import KANKEN, facets  # noqa: E402


def sentence_ends(tokens, paras):
    """A sentence ends at 。 outside brackets, at a paragraph's end, and at the text's."""
    ends, depth = [], 0
    for i, t in enumerate(tokens):
        depth += sum(t['s'].count(c) for c in '「（') - sum(t['s'].count(c) for c in '」）')
        if (t['s'] == '。' and depth <= 0) or i + 1 in paras or i + 1 == len(tokens):
            ends.append(i + 1)
    return ends


def line_ends(tokens, lines):
    """Where each given line ends, counted by its printed signs; a line that ends inside a piece has no end."""
    def signs(s):
        return len(''.join(s.split()))
    marks, total = [], 0
    for line in lines:
        total += signs(line)
        marks.append(total)
    ends, have = [], 0
    for i, t in enumerate(tokens):
        have += signs(t['s'])
        if len(ends) < len(marks) and have == marks[len(ends)] and signs(t['s']):
            ends.append(i + 1)
    return ends


def with_spaces(text, tokens, paras):
    """The cutter drops the spaces of a line; between two Latin words they come back, as the shelf keeps a wide space."""
    kept, moved, at = [], {}, 0
    for i, t in enumerate(tokens):
        start = text.index(t['s'], at)
        between = text[at:start]
        if kept and between and not between.strip(' ') and (text[at - 1] + text[start]).isascii():
            kept.append({'s': ' ', 'b': ' ', 'p': '空白', 'r': '', 'f': [{'t': ' '}], 'c': False})
        moved[i] = len(kept)
        kept.append(t)
        at = start + len(t['s'])
    return kept, [moved.get(p, len(kept)) for p in paras]


def main(source, out):
    given = json.loads(Path(source).read_text('utf-8'))
    out = Path(out)
    (out / 'en').mkdir(parents=True, exist_ok=True)
    # the day's own readings stand before the shelf's
    ba.bc._SEGMENT_OVERRIDES = sorted(given.get('segments', []) + ba.bc.load_segment_overrides(), key=lambda e: -len(e['match']))
    ba.bc.load_reading_overrides()
    ba.bc._READING_OVERRIDES = sorted(given.get('readings', []) + ba.bc._READING_OVERRIDES, key=lambda e: -len(e['surfaces']))
    tagger, lexicon = get_tagger(), ba.load_jlpt_lexicon()
    levels = json.loads(KANKEN.read_text('utf-8'))['levels']
    rows = []
    for article in given['articles']:
        text, english = article['text'].strip(), article['english']
        row = {**article['row'], 'rubySource': 'tokenizer', 'file': ba.slugify(article['row']['id']) + '.json'}
        tokens, paras = ba.tokenise_paragraphs(text, tagger)
        if ''.join(t['s'] for t in tokens).replace('\n', '').replace(' ', '') != text.replace('\n', '').replace(' ', ''):
            raise SystemExit(f"{row['id']}: the text on the page is not the text that was given")
        grading = ba.grade_article(text, tokens, tagger, lexicon)
        tokens, paras = with_spaces(text, tokens, paras)
        body = {**row, 'text': text, 'tokens': tokens, 'paras': paras, 'grading': grading, 'truncated': False}
        # English by the line it was written for; else by the sentence, or by the paragraph as a publisher's own may be
        ends = line_ends(tokens, article['lines']) if article.get('lines') else sentence_ends(tokens, paras)
        if len(ends) != len(english) and not article.get('lines'):
            ends = [end for end in sorted({*paras, len(tokens)}) if end]
        if len(ends) != len(english):
            raise SystemExit(f"{row['id']}: {len(english)} English lines do not fit its {len(ends)} lines, sentences or paragraphs")
        lines = [[start, end, line] for start, end, line in zip([0, *ends], ends, english)]
        (out / row['file']).write_text(json.dumps(body, ensure_ascii=False, separators=(',', ':')), 'utf-8')
        (out / 'en' / row['file']).write_text(json.dumps({'id': row['id'], 'titleEn': row['titleEn'], 'rows': lines}, ensure_ascii=False), 'utf-8')
        seeds = list(dict.fromkeys(t['b'] for t in tokens if t['c'] and len(t['s']) > 1))[:6]
        row = {**row, 'chars': len(text), 'snippet': text.replace('\n', ' ')[:64], 'grading': grading, 'seeds': seeds, 'truncated': False}
        rows.append({**row, 'readingFacets': facets({**row, **body}, levels)})
    print(json.dumps(rows, ensure_ascii=False))


if __name__ == '__main__':
    main(*sys.argv[1:3])
