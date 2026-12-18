"""Align short word-guide phrases with their supplied readings, entirely offline.

Run with the corpus grading extras, then run scripts/build-data-manifest.mjs.
Each optional fourth phrase field describes cuts, not a second copy of the text.
Each cut holds code-point lengths (printed, kana), signed POS (positive for
content), and a lemma only when inflected. Keep in sync with guidePhraseTokens.
Unresolved rows keep exactly the old three fields. No dictionary glosses,
entry identifiers, extra examples, or review answers are written here.
"""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from functools import lru_cache
import json
from pathlib import Path
import re
import sys

APP = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(APP.parents[1] / "corpus/src"))
from corpus.grading._mecab import get_tagger
from build_corridor import kata_to_hira, tokenise

DATA = APP / "data"
GUIDES = DATA / "proprietary_safe/word-guide"
PARTS = (
    "名詞", "代名詞", "動詞", "形容詞", "形状詞", "副詞", "連体詞", "接続詞", "感動詞",
    "助詞", "助動詞", "接頭辞", "接尾辞", "補助記号", "記号", "表現",
)
CODES = {part: i + 1 for i, part in enumerate(PARTS)}
KANA = re.compile("[ぁ-ゖーゝゞ]+")
BREAKS = re.compile("[、。？！「」『』・…!?., 　]")


def syllables(text):
    return BREAKS.sub("", kata_to_hira(text))


# Only coalesce whole MeCab pieces. A suffix may finish a compound (免許証);
# a particle cannot. The few fixed expressions below need their own entries
# (すみません is not a negative example of 住む). Never infer a gloss here.
NOMINAL = {"名詞", "接頭辞", "接尾辞", "形状詞"}
FIXED = {
    "しょうがない": "形容詞", "仕方ない": "形容詞", "おかげさまで": "副詞",
    "すみません": "感動詞", "ありがとうございます": "感動詞",
    "ごめんなさい": "感動詞", "かしこまりました": "感動詞",
    "たまらない": "形容詞", "すまない": "形容詞", "つまらない": "形容詞",
    "くだらない": "形容詞", "はじめまして": "感動詞", "どういたしまして": "感動詞",
    "ごちそうさま": "感動詞", "ごめんください": "感動詞", "もたれる": "動詞",
    "いつの間にか": "副詞", "前もって": "副詞", "もしかしたら": "副詞",
    "もしかすると": "副詞", "なんとか": "副詞", "かもしれない": "表現",
    "ことによると": "副詞", "ええと": "感動詞", "おいでになる": "動詞",
}
KANJI = re.compile("[一-鿿々ヶ]+")
NUMBER = re.compile("[〇一二三四五六七八九十百千万億兆]+")


@lru_cache(maxsize=1)
def core_words():
    return json.loads((DATA / "share_alike/dict.json").read_bytes())["words"]


def phrase_tokens(ja, tagger):
    # Respect a lexical boundary even if the tokenizer makes one piece of the
    # end of a fixed expression and the beginning of the following clause.
    for prefix in ("いつの間にか", "今晩"):
        if ja.startswith(prefix) and len(ja) > len(prefix):
            return tokenise(prefix, tagger) + tokenise(ja[len(prefix):], tagger)
    return tokenise(ja, tagger)


def joined(tokens, key):
    """Prioritise the guide's headword over overlapping compounds."""
    result = []
    start = 0
    while start < len(tokens):
        for end in range(min(start + 6, len(tokens)), start + 1, -1):
            group = tokens[start:end]
            text = "".join(t["s"] for t in group)
            rec = core_words().get(text)
            if not rec or not rec.get("m") or not rec.get("r"):
                continue
            part = FIXED.get(text)
            if not part:
                if not KANJI.fullmatch(text) or len(group) > 4:
                    continue
                if not all(t["p"] in NOMINAL and t["s"] == t["b"] for t in group):
                    continue
                # Leave numerals and counters separate. 一日 can be いちにち
                # or ついたち, both confirmed by the whole-line alignment.
                if text != "一日":
                    if any(NUMBER.fullmatch(t["s"]) for t in group):
                        continue
                    if "noun" not in str(rec.get("p", "")).split(" · "):
                        continue
                    if text != key and syllables(rec["r"]) != "".join(t["r"] for t in group):
                        continue
                part = "名詞"
            if text != key and key in text:
                continue
            # 運転|免許|証 has two plausible joins. Keep the named 免許証.
            if key != text and any(
                "".join(t["s"] for t in tokens[i:]).startswith(key)
                for i in range(start + 1, end)
            ):
                continue
            result.append({"s": text, "b": text, "r": rec["r"], "p": part, "c": True})
            start = end
            break
        else:
            result.append(tokens[start])
            start += 1
    for pos, t in enumerate(result[:-1]):
        if key == "否" and t["s"] == "否" and t["p"] == "感動詞":
            t["p"] = "名詞"  # A vote, not the interjection いな.
        if t["s"] == "あの" and result[pos + 1]["p"] == "名詞":
            t["p"] = "連体詞"
    return result


def verb_readings(printed, base, original, forms):
    """Accept another indexed stem only when the written stem agrees exactly."""
    choices = {original}
    stem = re.match(r"^([一-鿿々]+)[ぁ-ゖ]+$", base)
    if stem and printed.startswith(stem[1]) and printed != stem[1]:
        tail = base[len(stem[1]):]
        ending = printed[len(stem[1]):]
        if KANA.fullmatch(ending) and original.endswith(ending):
            choices |= {r[:-len(tail)] + ending for r in forms
                        if r.endswith(tail) and len(r) > len(tail) and KANA.fullmatch(r)}
    return choices


def readings():
    """The two existing dictionaries can confirm a cut, never supply the phrase."""
    known = defaultdict(set)
    core = core_words()
    for word, record in core.items():
        if record.get("r") and record.get("m"):
            known[word].add(kata_to_hira(record["r"]))
    index = json.loads((DATA / "share_alike/dict-v2/index.json").read_bytes())
    for row in index["entries"]:
        written, sounds, scopes = row[4], row[5], row[11]
        for sound, scope in zip(sounds, scopes, strict=True):
            kana = kata_to_hira(sound)
            known[sound].add(kana)
            if scope == 1:
                continue
            for i, word in enumerate(written):
                if scope == 0 or i in scope:
                    known[word].add(kana)
    return known


def aligned_lengths(tokens, spoken, known):
    """A single placement must account for the whole reading, including the end."""
    options = []
    for t in tokens:
        base, printed, tag = t["b"], t["s"], t["p"]
        if tag not in CODES or not printed:
            return None
        sound = syllables(t["r"])
        if tag in {"記号", "補助記号"}:
            if not BREAKS.fullmatch(printed):
                return None
            choices = {""}
        elif t["c"]:
            forms = known.get(base)
            if not forms:
                return None
            if printed == base:
                choices = {r for r in forms if KANA.fullmatch(r)}
            elif tag in {"動詞", "形容詞"} and KANA.fullmatch(sound):
                choices = verb_readings(printed, base, sound, forms)
            else:
                return None
        elif tag == "接尾辞" and printed in {"沿い", "付", "中"}:
            choices = {sound, {"沿い": "ぞい", "付": "づけ", "中": "じゅう"}[printed]}
        elif KANA.fullmatch(sound):
            choices = {sound}
        else:
            return None
        options.append(choices)

    @lru_cache(maxsize=None)
    def fit(at, offset):
        if at == len(tokens):
            return [()] if offset == len(spoken) else []
        results = []
        for sound in options[at]:
            if not spoken.startswith(sound, offset):
                continue
            for rest in fit(at + 1, offset + len(sound)):
                results.append((len(sound), *rest))
                if len(results) > 1:
                    return results
        return results

    solutions = fit(0, 0)
    return solutions[0] if len(solutions) == 1 else None


def cuts_for(ja, kana, known, tagger, key):
    if not (ja and kana and len(ja) <= 80):
        return None
    tokens = joined(phrase_tokens(ja, tagger), key)
    # These readings are not evidence for a homophone's meaning.
    for i, t in enumerate(tokens):
        # Scoop rice into a bowl: neither よす (stop) nor 予想 (prediction).
        if t["s"] == "よそう":
            return None
        if t["b"] == "つく" and not (
            0 < i < len(tokens) - 1 and tokens[i - 1]["s"] == "に"
            and t["s"] == "つい" and tokens[i + 1]["s"] == "て"
        ):
            return None
    if "".join(t["s"] for t in tokens) != ja or not any(t["c"] for t in tokens):
        return None
    if sum(t["p"] not in {"記号", "補助記号"} for t in tokens) < 2:
        return None
    lengths = aligned_lengths(tokens, syllables(kana), known)
    if not lengths:
        return None
    cuts = []
    for t, n in zip(tokens, lengths, strict=True):
        code = CODES[t["p"]]
        cut = [len(t["s"]), n, code if t["c"] else -code]
        if t["b"] != t["s"]:
            cut.append(t["b"])
        cuts.append(cut)
    return cuts


def enrich(shard, known, tagger, stats):
    for key, guides in shard["words"].items():
        for _, _, phrases, *_ in guides:
            for phrase in phrases:
                if len(phrase) not in (3, 4):
                    raise ValueError("unknown phrase schema")
                ja, kana, en = phrase[:3]
                cuts = cuts_for(ja, kana, known, tagger, key)
                stats["phrases"] += 1
                if cuts and en:
                    phrase[3:] = [cuts]
                    stats["aligned"] += 1
                else:
                    phrase[3:] = []
                    stats["unchanged_form"] += 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="update only the 16 word-guide shards")
    args = parser.parse_args()
    known, tagger, stats = readings(), get_tagger(), Counter()
    changes = {}
    for i in range(16):
        path = GUIDES / f"w-{i:02}.json"
        original = path.read_bytes()
        shard = json.loads(original)
        if shard.get("v") != 1 or shard.get("pool") != "proprietary_safe":
            raise ValueError("unknown word guide")
        enrich(shard, known, tagger, stats)
        encoded = json.dumps(shard, ensure_ascii=False, separators=(",", ":")).encode()
        if encoded != original:
            changes[path] = encoded
    print(json.dumps(dict(stats, changed_shards=len(changes))))
    if args.write:
        for path, encoded in changes.items():
            path.write_bytes(encoded)
    elif changes:
        raise SystemExit("Rebuild word-guide cuts with --write, then refresh the data manifest.")


if __name__ == "__main__":
    main()
