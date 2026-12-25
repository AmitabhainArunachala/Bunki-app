"""A word that only stands inside a longer word written with more kanji is not an example of it: 国語 in 中国語,
自転 in 自転車. The longer words are the app's own dictionary (words.json, dict.json, reference-extra.json).
Used by build_sky_context.py and correct_sky_context.py; the same rule in JavaScript is tools/sky-context-corrections.mjs."""
import json
import os
import re

KANJI = re.compile('[㐀-鿿豈-﫿々]')
REACH = 6


def kanji_in(text):
    return len(KANJI.findall(text))


def known_words(data):
    def load(name):
        with open(os.path.join(data, 'share_alike', name), encoding='utf-8') as f:
            return json.load(f)
    return set(load('words.json')['words']) | set(load('dict.json')['words']) | {row[0] for row in load('reference-extra.json')['extraWords']}


def longer_word(text, start, length, words):
    """The longest known word around text[start:start + length] that is written with more kanji, or None."""
    own, best = kanji_in(text[start:start + length]), None
    for a in range(max(0, start - REACH), start + 1):
        for b in range(start + length, min(len(text), start + length + REACH) + 1):
            whole = text[a:b]
            if len(whole) > length and whole in words and kanji_in(whole) > own and (best is None or len(whole) > len(best)):
                best = whole
    return best


def only_inside(word, texts, words):
    """True where the word stands in the texts, and every time inside a longer word."""
    found = [(text, m.start()) for text in texts for m in re.finditer(re.escape(word), text)]
    return bool(found) and all(longer_word(text, at, len(word), words) for text, at in found)
