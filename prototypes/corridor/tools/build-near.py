#!/usr/bin/env python3
"""Build prototypes/corridor/data/share_alike/near.json from share_alike/sky.json ONLY.

Strict licence-pool firewall:
  - Reads ONLY prototypes/corridor/data/share_alike/sky.json (CC BY-SA 4.0).
  - Never reads proprietary_safe/sky-sem.json and never writes meaningLinks.
    Proprietary meaning links remain isolated in data/proprietary_safe/sky-sem.json
    and are joined only in memory at runtime.
  - Zero wall-clock timestamps, zero machine-absolute paths; deterministic
    byte-identical JSON output regardless of PYTHONHASHSEED.

Every tie written here has a reason verifiable in the share_alike sky corpus:
  - Words:  sameNativeReadingOtherKanji, soundsTheSame, oneSoundApart
  - Kanji:  sameKun, sameSoundPart, differsInTheRadicalOnly

Usage:
  python3 -I prototypes/corridor/tools/build-near.py [--check]
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
CORRIDOR = HERE.parent
REPO = CORRIDOR.parents[1]
SKY_REL = "prototypes/corridor/data/share_alike/sky.json"
SKY_PATH = REPO / SKY_REL
OUT_PATH = CORRIDOR / "data" / "share_alike" / "near.json"

VOICE_PAIRS = (
    "かが", "きぎ", "くぐ", "けげ", "こご",
    "さざ", "しじ", "すず", "せぜ", "そぞ",
    "ただ", "ちぢ", "つづ", "てで", "とど",
    "はば", "ひび", "ふぶ", "へべ", "ほぼ",
    "はぱ", "ひぴ", "ふぷ", "へぺ", "ほぽ",
    "ばぱ", "びぴ", "ぶぷ", "べぺ", "ぼぽ",
)
VOICE: dict[str, list[str]] = {}
for _a, _b in VOICE_PAIRS:
    VOICE.setdefault(_a, []).append(_b)
    VOICE.setdefault(_b, []).append(_a)
VOICE = {k: sorted(set(v)) for k, v in VOICE.items()}

ROW: dict[str, str] = {}
for _v, _row in zip(
    "aiueo",
    (
        "あかがさざただなはばぱまやらわゃ",
        "いきぎしじちぢにひびぴみり",
        "うくぐすずつづぬふぶぷむゆるゅ",
        "えけげせぜてでねへべぺめれ",
        "おこごそぞとどのほぼぽもよろをょ",
    ),
):
    for _ch in _row:
        ROW[_ch] = _v

LENGTHENS = {"あ": "a", "い": "ie", "う": "uo", "え": "e", "お": "o"}

# A shared part that is itself one of the 214 radicals (or a usual variant of one)
# is a building block, not a look-alike likeness: 口, 日, 禾, 大.
TINY = set(
    "一丨丶丿乙亅二亠人儿入八冂冖冫几凵刀力勹匕匚匸十卜卩厂厶又口囗土士夂夊夕大女子宀寸小尢尸屮山巛工己巾干幺广廴廾弋弓彐彡彳心戈戶手支攴文斗斤方无日曰月木欠止歹殳毋比毛氏气水火爪父爻爿片牙牛犬玄玉瓜瓦甘生用田疋疒癶白皮皿目矛矢石示禸禾穴立竹米糸缶网羊羽老而耒耳聿肉臣自至臼舌舛舟艮色艸虍虫血行衣襾見角言谷豆豕豸貝赤走足身車辛辰辵邑酉釆里金長門阜隶隹雨靑非面革韋韭音頁風飛食首香馬骨高髟鬥鬯鬲鬼魚鳥鹵鹿麥麻黃黍黑黹黽鼎鼓鼠鼻齊齒龍龜龠"
    "亻刂氵扌忄犭艹辶阝礻衤飠訁釒糹罒耂灬爫牜王戸青黒黄麦歯竜亀斉乂丷"
)


def hira(s: str) -> str:
    out = []
    for ch in s:
        o = ord(ch)
        out.append(chr(o - 0x60) if 0x30A1 <= o <= 0x30F6 else ch)
    return "".join(out).replace("～", "").replace("〜", "").replace("・", "").replace(" ", "")


def is_kanji(ch: str) -> bool:
    return "一" <= ch <= "鿿" or ch == "々"


def kana_tail(text: str) -> str:
    """Return the kana after the last kanji (the okurigana), or ''."""
    i = len(text)
    while i > 0 and not is_kanji(text[i - 1]):
        i -= 1
    return text[i:]


def lengthens(prev: str, ch: str) -> bool:
    return ch == "ー" or (ch in LENGTHENS and bool(ROW.get(prev, "")) and ROW[prev] in LENGTHENS[ch])


def build(sky_raw: bytes) -> dict:
    d = json.loads(sky_raw.decode("utf-8"))
    if d.get("pool") != "share_alike":
        raise ValueError(f"Expected share_alike input sky.json, got pool={d.get('pool')!r}")

    W, K, P = d["words"], d["kanji"], d["parts"]
    kix = {k[0]: i for i, k in enumerate(K)}

    # ---------- words that sound the same ----------
    by_reading: dict[str, list[int]] = collections.defaultdict(list)
    for i, w in enumerate(W):
        by_reading[hira(w[1])].append(i)

    def kun_read(w: list) -> bool:
        """True when the word is one kanji (with or without kana after it) read by one of that kanji's kun readings."""
        ks = [c for c in w[0] if is_kanji(c)]
        if len(ks) != 1 or ks[0] not in kix or not w[0].startswith(ks[0]):
            return False
        r = hira(w[1])
        for kun in K[kix[ks[0]]][3]:
            full = hira(kun.replace(".", "").replace("-", ""))
            if full == r:
                return True
        return False

    def row(i: int) -> list:
        w = W[i]
        return [w[0], w[1], w[2], w[3]]

    # ---------- words one sound apart ----------
    readings = set(by_reading)

    def one_apart(r: str) -> dict[str, str]:
        """Readings exactly one small step away, with the name of the step."""
        out: dict[str, str] = {}
        for i, ch in enumerate(r):
            for v in VOICE.get(ch, ()):
                c = r[:i] + v + r[i + 1 :]
                if c in readings:
                    out[c] = "a voiced or unvoiced sound (" + ch + " / " + v + ")"
            if i > 0 and lengthens(r[i - 1], ch):
                c = r[:i] + r[i + 1 :]
                if c in readings and c != r:
                    out.setdefault(c, "a long or a short vowel")
            if ch == "っ":
                c = r[:i] + r[i + 1 :]
                if c in readings:
                    out.setdefault(c, "a small っ")
            if ch == "ん" and 0 < i:
                c = r[:i] + r[i + 1 :]
                if c in readings:
                    out.setdefault(c, "an ん")
        return out

    near_of: dict[str, dict[str, str]] = collections.defaultdict(dict)
    for r in sorted(readings):
        if len(r) < 2:
            continue
        for c, how in one_apart(r).items():
            near_of[r][c] = how
            near_of[c].setdefault(r, how)

    def glosses(w: list) -> list[str]:
        return [g.strip().lower() for g in str(w[2]).split(",") if g.strip()]

    words: dict[str, dict] = {}
    for i, w in enumerate(W):
        r = hira(w[1])
        e: dict = {}
        same = [j for j in by_reading[r] if j != i and W[j][0] != w[0]]
        if same:
            kun = kun_read(w)
            native = [j for j in same if kun and kun_read(W[j]) and kana_tail(W[j][0]) == kana_tail(w[0])]
            other = [j for j in same if j not in native]
            first = (glosses(w) or [""])[0]
            if native:
                e["sameNativeReadingOtherKanji"] = [
                    r_ + [bool(first) and (glosses(W[j]) or [""])[0] == first]
                    for r_, j in sorted(
                        ((row(j), j) for j in native),
                        key=lambda t: (
                            not (bool(first) and (glosses(W[t[1]]) or [""])[0] == first),
                            -t[0][3],
                            t[0][0],
                        ),
                    )
                ]
            if other:
                e["soundsTheSame"] = [row(j) for j in sorted(other, key=lambda j: (-W[j][3], W[j][0]))]
        nr = []
        for c in sorted(near_of.get(r, {})):
            how = near_of[r][c]
            for j in by_reading[c]:
                nr.append(row(j) + [how])
        if nr:
            e["oneSoundApart"] = sorted(nr, key=lambda x: (-x[3], x[0]))[:8]
        if e:
            words[w[0]] = e

    # ---------- kanji ----------
    by_kun: dict[str, list[int]] = collections.defaultdict(list)
    for i, k in enumerate(K):
        for kun in k[3]:
            by_kun[hira(kun)].append(i)

    attested: set[tuple[int, str]] = set()
    for w in W:
        if kun_read(w):
            attested.add((kix[[c for c in w[0] if is_kanji(c)][0]], hira(w[1])))

    by_sound: dict[tuple[int, str], list[int]] = collections.defaultdict(list)
    for i, k in enumerate(K):
        if k[6] >= 0:
            by_sound[(k[6], k[7])].append(i)

    by_part: dict[int, list[int]] = collections.defaultdict(list)
    for i, k in enumerate(K):
        if len(k[5]) == 2 and k[8] in k[5]:
            other_parts = [p for p in k[5] if p != k[8]]
            if len(other_parts) == 1 and P[other_parts[0]][0] not in TINY and P[other_parts[0]][3] <= 12:
                by_part[other_parts[0]].append(i)

    kanji: dict[str, dict] = {}
    for i, k in enumerate(K):
        e = {}
        sk: dict[int, str] = {}
        for kun in k[3]:
            norm_kun = hira(kun.replace(".", "").replace("-", ""))
            if (i, norm_kun) not in attested:
                continue
            for j in by_kun[hira(kun)]:
                if j != i and (j, norm_kun) in attested:
                    sk.setdefault(j, kun)
        if sk:
            e["sameKun"] = [
                [K[j][0], kun, K[j][1]]
                for j, kun in sorted(sk.items(), key=lambda kv: -K[kv[0]][9])
            ]
        if k[6] >= 0:
            mates = [j for j in by_sound[(k[6], k[7])] if j != i]
            if mates:
                e["sameSoundPart"] = {
                    "part": P[k[6]][0],
                    "reading": k[7],
                    "kanji": [[K[j][0], K[j][1]] for j in sorted(mates, key=lambda j: -K[j][9])],
                }
        if len(k[5]) == 2 and k[8] in k[5]:
            other_parts = [p for p in k[5] if p != k[8]]
            if len(other_parts) == 1 and P[other_parts[0]][0] not in TINY and P[other_parts[0]][3] <= 12:
                mates = [j for j in by_part[other_parts[0]] if j != i]
                if mates:
                    e["differsInTheRadicalOnly"] = {
                        "sharedPart": P[other_parts[0]][0],
                        "kanji": [
                            [K[j][0], K[j][1], P[K[j][8]][0], (K[j][2] or [""])[0]]
                            for j in sorted(mates, key=lambda j: -K[j][9])
                        ],
                    }
        if e:
            kanji[k[0]] = e

    # Canonical key order for deterministic byte-identical serialization
    words_sorted = {k: words[k] for k in sorted(words)}
    kanji_sorted = {k: kanji[k] for k in sorted(kanji)}

    return {
        "v": 1,
        "built": "deterministic — no clock, no rng",
        "pool": "share_alike",
        "licence": "CC BY-SA 4.0",
        "licenceUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
        "attribution": (
            "Derived exclusively from prototypes/corridor/data/share_alike/sky.json "
            "(JMdict / KANJIDIC2 / RADKFILE / KanjiVG CC BY-SA sources)."
        ),
        "what": (
            "What stands near a word or a kanji of the sky, each tie derived deterministically "
            "from share_alike/sky.json alone. Proprietary meaning links stay isolated in "
            "data/proprietary_safe/sky-sem.json and are joined only in memory."
        ),
        "sources": [
            {
                "kind": "retained-file",
                "path": SKY_REL,
                "sha256": hashlib.sha256(sky_raw).hexdigest(),
                "bytes": len(sky_raw),
                "pool": "share_alike",
            }
        ],
        "pools": (
            "sameNativeReadingOtherKanji, soundsTheSame, oneSoundApart and every kanji tie "
            "(sameKun, sameSoundPart, differsInTheRadicalOnly) are derived strictly from "
            "share_alike/sky.json and belong to share_alike. Proprietary meaningLinks are "
            "excluded from this file and stay in proprietary_safe/sky-sem.json."
        ),
        "counts": {
            "words": len(W),
            "wordsWithAnyNeighbour": len(words_sorted),
            "wordsWithTheSameNativeReadingInAnotherKanji": sum(
                1 for e in words_sorted.values() if "sameNativeReadingOtherKanji" in e
            ),
            "wordsThatSoundTheSameAsAnother": sum(1 for e in words_sorted.values() if "soundsTheSame" in e),
            "wordsOneSoundFromAnother": sum(1 for e in words_sorted.values() if "oneSoundApart" in e),
            "ofThoseOneWordInTwoKanjiByReadingAndFirstGloss": sum(
                1
                for e in words_sorted.values()
                if any(x[4] for x in e.get("sameNativeReadingOtherKanji", []))
            ),
            "kanji": len(K),
            "kanjiWithAnyNeighbour": len(kanji_sorted),
            "kanjiSharingAKun": sum(1 for e in kanji_sorted.values() if "sameKun" in e),
            "kanjiSharingASoundPart": sum(1 for e in kanji_sorted.values() if "sameSoundPart" in e),
            "kanjiDifferingInTheRadicalOnly": sum(
                1 for e in kanji_sorted.values() if "differsInTheRadicalOnly" in e
            ),
        },
        "words": words_sorted,
        "kanji": kanji_sorted,
    }


def encode(doc: dict) -> bytes:
    return (json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verify committed near.json matches deterministic build.")
    parser.add_argument("--input", type=Path, default=SKY_PATH, help="Optional isolated sky.json path (for runtime isolation tests).")
    parser.add_argument("--output", type=Path, default=OUT_PATH)
    args = parser.parse_args()

    sky_raw = args.input.read_bytes()
    doc = build(sky_raw)
    encoded = encode(doc)

    # Hard self-audit: zero meaningLinks leakage, zero machine-absolute paths
    if any("meaningLinks" in v for v in doc["words"].values()):
        raise SystemExit("FAIL: meaningLinks leaked into share_alike/near.json")
    if b"/Users/" in encoded or b"/home/" in encoded:
        raise SystemExit("FAIL: machine-absolute path leaked into share_alike/near.json")

    if args.check:
        if not args.output.exists() or args.output.read_bytes() != encoded:
            raise SystemExit(f"FAIL: {args.output} differs from deterministic build-near.py output")
    else:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_bytes(encoded)

    print(
        json.dumps(
            {
                "output": str(args.output.relative_to(REPO)) if args.output.is_relative_to(REPO) else str(args.output),
                "bytes": len(encoded),
                "sha256": hashlib.sha256(encoded).hexdigest(),
                "check": args.check,
                "counts": doc["counts"],
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
