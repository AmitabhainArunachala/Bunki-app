#!/usr/bin/env python3
"""Write ruby.json: the readings over every paragraph of the context deck.

    python3 prototypes/corridor/decks/context-dense/build-ruby.py [--check]

The paragraphs are read with the tokeniser and the reading rules the other decks use (decks/kotoba-mine/tools/build.py:
fugashi with UniDic), then corrected by readings.json beside this file. The word a card asks for keeps the reading
written on the card. ruby.json holds, for each card, the paragraph cut into [text] and [text, reading] in order; the
pieces spell the paragraph, and every piece with a kanji has a reading. A reading with one part for each character has
its parts parted by `|` (["板書", "ばん|しょ"]), so that a piece can be cut where the app cuts its words. --check writes
nothing and fails when the file is not what this script would write.

Needs: pip install fugashi unidic-lite==1.0.8
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[3]
CHECK = "--check" in sys.argv
sys.argv = sys.argv[:1]
sys.path[:0] = [str(REPO / "decks" / "kotoba-mine" / "tools"), str(REPO / "prototypes" / "corridor" / "tools"),
                str(REPO / "corpus" / "src"), str(REPO)]
import build as decks  # noqa: E402
import build_corridor  # noqa: E402
from corpus.grading._mecab import get_tagger  # noqa: E402

KANJI = decks.KANJI


def pieces(text: str, tagger) -> list[list]:
    """[start, end, reading] for every part of the text the tokeniser gives a reading"""
    out, at = [], 0
    for token in decks.deck_tokens(text, tagger, build_corridor):
        for part, reading in decks._token_segs(token):
            if reading:
                out.append([at, at + len(part), decks.kata_to_hira(reading)])
            at += len(part)
    if at != len(text):
        raise SystemExit(f"the pieces do not spell 「{text[:20]}」")
    return out


def parted(surface: str, reading: str) -> str:
    split = decks.align(surface, reading) if len(surface) > 1 else None
    return "|".join(part or decks.kata_to_hira(ch) for ch, part in split) if split else reading


def lay(spans: list[list], start: int, end: int, reading: str, text: str) -> list[list]:
    """the spans with one reading over [start, end); what is cut keeps the part of its reading that stays outside"""
    kept = []
    for a, b, r in spans:
        if b <= start or a >= end:
            kept.append([a, b, r])
            continue
        if a >= start and b <= end:
            continue
        split = decks.align(text[a:b], r)
        if split is None:
            raise SystemExit(f"「{text[a:b]}」 ({r}) cannot be cut at 「{text[start:end]}」 in 「{text[max(0, a - 8):b + 8]}」")
        for i, (ch, part) in enumerate(split):
            if part and not start <= a + i < end:
                kept.append([a + i, a + i + 1, part])
    return sorted([*kept, [start, end, reading]])


def main() -> None:
    cards = json.loads((HERE / "deck.json").read_text("utf-8"))["cards"]
    rules = []
    for rule in json.loads((HERE / "readings.json").read_text("utf-8"))["rules"]:
        before, surface, after = re.fullmatch(r"(.*)【(.+)】(.*)", rule["at"]).groups()
        rules.append([before + surface + after, len(before), len(surface), rule["reading"], 0])
    tagger = get_tagger()
    words = sorted({(c["target"], c["reading"]) for c in cards if len(c["target"]) > 1 and KANJI.search(c["target"])}, key=lambda w: (-len(w[0]), w))
    out = {}
    for card in cards:
        text = "".join(card["sentences"])
        spans = pieces(text, tagger)
        for whole, skip, length, reading, _ in (rule for rule in rules):
            for m in re.finditer(re.escape(whole), text):
                spans = lay(spans, m.start() + skip, m.start() + skip + length, reading, text)
                next(r for r in rules if r[0] == whole and r[1] == skip)[4] += 1
        # a word of the deck that stands in another card's paragraph is one piece, as it is on its own card
        for target, reading in words:
            for m in re.finditer(re.escape(target), text):
                a, b = m.span()
                inside = [s for s in spans if s[1] > a and s[0] < b]
                if any(s[0] < a or s[1] > b for s in inside):
                    continue
                said, at = "", a
                for s in inside:
                    said += text[at:s[0]] + s[2]
                    at = s[1]
                if decks.kata_to_hira(said + text[at:b]).replace("|", "") == decks.kata_to_hira(reading):
                    spans = lay(spans, a, b, reading, text)
        own = text.index(card["target"])
        end = own + len(card["target"])
        inside = [s for s in spans if s[0] == own and s[1] == end]
        corrected = any(whole == text[own - skip:own - skip + len(whole)] and length == len(card["target"])
                        for whole, skip, length, *_ in rules)
        if not (corrected and inside):
            spans = lay(spans, own, end, card["reading"], text)
        row, at = [], 0
        for a, b, reading in spans:
            if a > at:
                row.append([text[at:a]])
            row.append([text[a:b], reading if a == own else parted(text[a:b], reading)])
            at = b
        if at < len(text):
            row.append([text[at:]])
        bare = [p[0] for p in row if len(p) == 1 and KANJI.search(p[0])]
        if bare or "".join(p[0] for p in row) != text:
            raise SystemExit(f"{card['id']}: no reading for {bare}")
        out[card["id"]] = row
    idle = [whole for whole, _, _, _, used in rules if not used]
    if idle:
        raise SystemExit(f"readings.json: these fit nowhere: {', '.join(idle)}")
    written = json.dumps({"cards": out}, ensure_ascii=False, separators=(",", ":")) + "\n"
    target = HERE / "ruby.json"
    if CHECK:
        if not target.exists() or target.read_text("utf-8") != written:
            raise SystemExit("ruby.json is not up to date: run build-ruby.py")
        print("ruby.json is up to date")
        return
    target.write_text(written, "utf-8")
    print(f"readings over {len(out)} paragraphs, {sum(len(p) == 2 for row in out.values() for p in row)} pieces")


if __name__ == "__main__":
    main()
