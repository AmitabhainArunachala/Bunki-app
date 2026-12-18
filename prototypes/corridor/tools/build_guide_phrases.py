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
    "助詞", "助動詞", "接頭辞", "接尾辞", "補助記号", "記号",
)
CODES = {part: i + 1 for i, part in enumerate(PARTS)}
KANA = re.compile("[ぁ-ゖーゝゞ]+")
BREAKS = re.compile("[、。？！「」『』・…!?., 　]")


def syllables(text):
    return BREAKS.sub("", kata_to_hira(text))


def readings():
    """The two existing dictionaries can confirm a cut, never supply the phrase."""
    known = defaultdict(set)
    core = json.loads((DATA / "share_alike/dict.json").read_bytes())["words"]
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
                choices = {sound}
            else:
                return None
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


def cuts_for(ja, kana, known, tagger):
    if not (ja and kana and len(ja) <= 80):
        return None
    tokens = tokenise(ja, tagger)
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
    for guides in shard["words"].values():
        for _, _, phrases, *_ in guides:
            for phrase in phrases:
                if len(phrase) not in (3, 4):
                    raise ValueError("unknown phrase schema")
                ja, kana, en = phrase[:3]
                cuts = cuts_for(ja, kana, known, tagger)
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
