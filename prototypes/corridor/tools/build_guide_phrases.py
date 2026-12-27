"""Align short word-guide phrases with their supplied readings, entirely offline.

Run with the corpus grading extras, then run scripts/build-data-manifest.mjs.
Each optional fourth phrase field describes cuts, not a second copy of the text.
Each cut holds code-point lengths (printed, kana), signed POS (positive for
content), and a lemma only when inflected. The exceptional fourth cut field is
a reviewed note, [Japanese, English], carried only by -16 (表現) cuts. A helper
(a particle, an ending, a suffix) may carry a fifth field after its lemma, again
[Japanese, English]: what it does in this line. Keep in sync with guidePhraseTokens. Unresolved rows keep exactly the old three fields.
No dictionary glosses, entry identifiers, extra examples, or review answers are
written here.
"""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from functools import lru_cache
import json
from pathlib import Path
import re
import sys
import unicodedata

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


# A guide key is evidence for a lexical boundary in its own examples.
# It isn't a general licence to merge the same letters anywhere: なんで
# does not belong in なんでも and ところで can follow a past-tense verb.
HEAD_PARTS = {
    "noun": "名詞", "numeric": "名詞", "pronoun": "代名詞", "adverb": "副詞",
    "conjunction": "接続詞", "interjection": "感動詞", "expression": "表現",
    "i-adjective": "形容詞", "na-adjective": "形状詞",
    "godan verb": "動詞", "ichidan verb": "動詞",
}
# Records with no part of speech, and expressions whose role is more precise
# in these examples. Include neither bound counters nor productive endings.
HEAD_ROLES = {
    "名詞": "お互い お子さん お皿 お祭り お見舞い お酒 テープレコーダー 伯父さん 叔父さん "
            "小母さん 小父さん 形容動詞 先々月 先々週 加速度 洋品店 無沙汰 男の人 女の人 久しぶり",
    "副詞": "あんなに うんと こうして できれば もうすぐ やたらに ゆっくりと 一段と 勝手に",
    "感動詞": "バイバイ",
    "接続詞": "そのため それと それなのに",
    "形容詞": "おめでたい 面倒臭い 申し訳ない",
    "動詞": "お目に掛かる びっくりする コピーする チェックする 役に立つ 気に入る 気をつける",
    "表現": "おかけください お世話になりました お元気で お待ちください お気の毒に こちらこそ "
            "どうぞよろしく 構いません 行っていらっしゃい",
}
HEAD_ROLE = {w: pos for pos, words in HEAD_ROLES.items() for w in words.split()}

# With these verbs いく and くる express direction, not gradual change.
MOTION = {"持っていく", "持ってくる", "連れていく", "連れてくる"}

# Outside the named entry, try only reviewed compounds on lines where a
# component alone would not have an attested reading or dictionary form.
RECOVER = {
    "名詞": "お参り お母さん お父さん お誕生日 "
            "一冊 一周 一品 一戸建て 一歩 一軒 一通 "
            "一週間 一階 九九 二重 四畳半 人差し指 人気者 停留所 定休日 御社 改札口 "
            "日本一 日本人 日本史 日本式 日本酒 和菓子 日本製 日焼け止め 洗濯物 社会人 第一線 腕時計 "
            "誕生日 通行止め 電池切れ 寝不足 最年少 おなじみ １０００円 月曜日 金曜日 日曜日 "
            "九時 ７時 ８時 "
            "１分 ３分 ５分 １０分 三十分",
    "形状詞": "画期的",
    "形容詞": "興味深い",
    "連体詞": "見知らぬ",
    "動詞": "欲しがる 報われる 気がつく 目を通す",
    "副詞": "まるごと",
}
RECOVERY_ROLE = {w: pos for pos, words in RECOVER.items() for w in words.split()}
DIGITS = re.compile("[〇一二三四五六七八九十百千万億兆０-９0-9]")

# A reviewed compound may voice its first kana only through one of these
# explicit routes, and only when the dictionary confirms the unvoiced form.
VERIFIED_VOICED = {
    "不足": ("ぶそく", "ふそく"), "小屋": ("ごや", "こや"),
    "会社": ("がいしゃ", "かいしゃ"), "靴": ("ぐつ", "くつ"),
    "部屋": ("べや", "へや"), "茶碗": ("ぢゃわん", "ちゃわん"),
    "口": ("ぐち", "くち"), "袋": ("ぶくろ", "ふくろ"),
    "汁": ("じる", "しる"), "風呂敷": ("ぶろしき", "ふろしき"),
    "箱": ("ばこ", "はこ"), "豆腐": ("どうふ", "とうふ"),
    "傘": ("がさ", "かさ"), "試合": ("じあい", "しあい"),
    "灰": ("ばい", "はい"), "話": ("ばなし", "はなし"), "菓子": ("がし", "かし"),
}
# Lines whose lemma the tokenizer names wrongly.
CORRECTED = {
    "花を生ける": [[1, 2, 1], [1, 1, -10], [3, 3, 3]],
    "花瓶に花を生ける": [[2, 3, 1], [1, 1, -10], [1, 2, 1], [1, 1, -10], [3, 3, 3]],
    "明くる朝早く": [[3, 3, 7], [1, 2, 1], [2, 3, 4, "早い"]],
    "ご希望に添えず": [[1, 1, -12], [2, 3, 1], [1, 1, -10], [2, 2, 3, "添う"], [1, 1, -11, "ぬ"]],
}
# Place names and nouns the tokenizer calls names; each is a dictionary word read so.
NOUNS = dict(re.findall(r"(\S+) (\S+)", """
    アジア あじあ  アフリカ あふりか  アメリカ あめりか  イギリス いぎりす  オンライン おんらいん  カリフォルニア かりふぉるにあ  キリスト きりすと
    ギリシャ ぎりしゃ  サハラ さはら  スペイン すぺいん  チリ ちり  ドイツ どいつ  ハワイ はわい  パリ ぱり
    フランス ふらんす  マヤ まや  メキシコ めきしこ  ヨーロッパ よーろっぱ  京都 きょうと  北極 ほっきょく  北海道 ほっかいどう
    南極 なんきょく  南米 なんべい  博多 はかた  原 はら  四つ よっつ  大阪 おおさか  岸 きし
    日本 にほん  昭和 しょうわ  朝鮮 ちょうせん  木星 もくせい  東京 とうきょう  横浜 よこはま  江戸 えど
    沖縄 おきなわ  泉 いずみ  王子 おうじ  白馬 はくば  神戸 こうべ  米国 べいこく  英国 えいこく
    銀座 ぎんざ  関東 かんとう  関西 かんさい  零 れい  香港 ほんこん
"""))
REVIEWED_PARTS = {"名詞", "動詞", "形状詞", "接続詞", "助詞", "助動詞", "表現"}
SPAN = re.compile(r"([^【】]*)【([^【】]+)】([^【】]*)")


def note_text(value):
    # Match the defensive limits in guidePhraseTokens.
    return (value.strip() and len(value.encode("utf-16-le")) <= 128
            and all(c not in "<>" and unicodedata.category(c) not in {"Cc", "Cf", "Zl", "Zp"}
                    for c in value))


@lru_cache(maxsize=1)
def reviewed_spans():
    """The brackets identify one occurrence, even on a line with repeated text."""
    rows = defaultdict(dict)
    for kind in ("notes", "parts"):
        path = Path(__file__).with_name(f"guide_phrase_{kind}.tsv")
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if not line or line.startswith("#"):
                continue
            where = f"{path.name}:{number}"
            cols = line.split("\t")
            match = SPAN.fullmatch(cols[0])
            if not match or len(cols) not in (3, 4) or not KANA.fullmatch(cols[1]):
                raise ValueError(f"{where}: expected a marked span and kana reading")
            before, span, after = match.groups()
            start = len(before)
            spans = rows[before + span + after]
            if any(start < at + len(t["s"]) and at < start + len(span) for at, t in spans.items()):
                raise ValueError(f"{where}: overlapping or duplicate span")
            if kind == "notes":
                if len(cols) != 4 or not all(note_text(value) for value in cols[2:]):
                    raise ValueError(f"{where}: expected two short explanations")
                token = dict(s=span, b=span, r=cols[1], p="表現", c=False, note=cols[2:])
            else:
                part = cols[2]
                base = cols[3] if len(cols) == 4 else span
                if part not in REVIEWED_PARTS or not base or (
                    base != span and part not in {"動詞", "助動詞"}
                ):
                    raise ValueError(f"{where}: unsupported part of speech or lemma")
                token = dict(s=span, b=base, r=cols[1], p=part,
                             c=part not in {"助詞", "助動詞"}, reviewed=True)
            spans[start] = token
    return dict(rows)


@lru_cache(maxsize=1)
def reviewed_uses():
    path = Path(__file__).with_name("guide_phrase_uses.tsv")
    rows = {}
    for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line or line.startswith("#"):
            continue
        cols = line.split("\t")
        if (len(cols) != 4 or not SPAN.fullmatch(cols[0]) or cols[0] in rows
                or not KANA.fullmatch(cols[1]) or not all(map(note_text, cols[2:]))):
            raise ValueError(f"{path.name}:{number}: expected a marked part, its reading and two explanations")
        rows[cols[0]] = (cols[1], cols[2:])
    return rows


def explained(cuts, ja, kana, used):
    """Give each part its reviewed use, and each known noun its own entry."""
    sounds, at, heard, result = syllables(kana), 0, 0, []
    for cut in cuts:
        n, m, code = cut[:3]
        part, reading = ja[at:at + n], sounds[heard:heard + m]
        marked = f"{ja[:at]}【{part}】{ja[at + n:]}"
        use = reviewed_uses().get(marked)
        at, heard = at + n, heard + m
        if use and use[0] == reading:
            used.add(marked)
            lemma = cut[3] if len(cut) > 3 else part
            cut = [n, m, -abs(code), lemma, use[1]]
        elif code == -1 and NOUNS.get(part) == reading:
            cut = [n, m, 1]
        result.append(cut)
    return result


def head_part(key, before, after):
    record = core_words().get(key)
    if not record or not record.get("r") or not record.get("m"):
        return None
    label = (record.get("p") or "").split(" · ")[0]
    pos = HEAD_ROLE.get(key, HEAD_PARTS.get(label))
    if pos == "接続詞" and before and key != "または" and key != "それとも":
        return None
    if key in {"その上", "そのため"} and not after.startswith("、"):
        return None
    # The first gloss of ３日 is the calendar date. Do not teach it
    # as the duration in ３日で終わる or the ordinal in ３日目.
    if re.fullmatch("[０-９]+日", key) and after and not after.startswith(("に", "まで", "から", "の")):
        return None
    if key in {"そうして", "なんで", "どうも"}:
        return None
    if (key == "そのうち" and after.startswith("の") or
            key in {"お休み", "お帰り"} and after.startswith("なさい") or
            key == "ございます" and before.endswith("で") or
            key == "仕方がない" and before.endswith("て")):
        return None
    return pos


def lexical_units(tokens, key, known, recover):
    """Do not absorb a literal guide key. A stem can belong to 持っていく."""
    result = []
    start = 0
    line = "".join(t["s"] for t in tokens)
    cursor = 0
    while start < len(tokens):
        item = tokens[start]
        for end in range(min(start + 7, len(tokens)), start + 1, -1):
            text = "".join(t["s"] for t in tokens[start:end])
            if text not in known:
                continue
            before, after = line[:cursor], line[cursor + len(text):]
            if text == key:
                pos = head_part(key, before, after)
            elif key in text or any(line.startswith(key, j) for j in range(cursor + 1, cursor + len(text))):
                continue
            elif text == "いけません" and before.endswith("それは") and after.startswith("ね"):
                # A response meaning "that's not good", not a form of 行ける.
                pos = "表現"
            elif text in MOTION:
                pos = "動詞"
            elif recover:
                pos = RECOVERY_ROLE.get(text)
            else:
                continue
            if not pos or (DIGITS.match(text) and DIGITS.match(before[-1:])):
                continue
            item = {"s": text, "b": text, "p": pos, "c": True, "r": text}
            start = end - 1
            break
        result.append(item)
        cursor += len(item["s"])
        start += 1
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
    for i, t in enumerate(tokens):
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
            if t.get("reviewed"):
                # A reviewed boundary supplies a pronunciation, never evidence
                # for an entry. Check inflected stems and rendaku independently.
                if printed != base:
                    choices = {r[:-1] + printed[len(base) - 1:] for r in forms
                               if printed.startswith(base[:-1]) and KANA.fullmatch(r)}
                voiced, plain = VERIFIED_VOICED.get(printed, (None, None))
                if plain in choices and i and tokens[i - 1]["p"] in NOMINAL | {"表現"}:
                    choices.add(voiced)
                choices &= {sound}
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


def recover_editorial(units, ja, kana, known):
    """Overlay reviewed spans only after both existing segmentations failed."""
    pieces = {}
    offset = 0
    for token in units:
        while offset < len(ja) and ja[offset] in " 　":
            space = ja[offset]
            pieces[offset] = dict(s=space, b=space, r="", p="補助記号", c=False)
            offset += 1
        s, part = token["s"], token["p"]
        if not s or not ja.startswith(s, offset):
            return None
        # MeCab treats the country as a non-content proper name. Let the
        # dictionary and supplied pronunciation decide whether 日本 fits.
        if s == "日本" and part == "名詞":
            token = dict(token, c=True)
        elif s == "御" and part == "接頭辞":
            token = dict(token, r="おん")
        elif s == "付" and part == "接尾辞":
            token = dict(token, r="つき")
        pieces[offset] = token
        offset += len(s)
    if offset != len(ja):
        return None
    edits = reviewed_spans().get(ja, {})
    result = []
    offset = 0
    while offset < len(ja):
        token = edits.get(offset) or pieces.get(offset)
        if not token or any(offset < at < offset + len(token["s"]) for at in edits):
            return None
        result.append(token)
        offset += len(token["s"])
    return encode(result, ja, kana, known)


def cuts_for(ja, kana, known, tagger, key):
    if not (ja and kana and len(ja) <= 80):
        return None
    tokens = joined(phrase_tokens(ja, tagger), key)
    original = encode(tokens, ja, kana, known)
    units = lexical_units(tokens, key, known, recover=not original)
    if len(units) < len(tokens):
        # The pre-existing cuts stay usable if the proposed reading is
        # ambiguous, or if the whole phrase would become a single word.
        original = encode(units, ja, kana, known) or original
    return original or recover_editorial(units, ja, kana, known)


def encode(tokens, ja, kana, known):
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
        if t.get("note"):
            cut.append(t["note"])
        elif t["b"] != t["s"]:
            cut.append(t["b"])
        cuts.append(cut)
    return cuts


def enrich(shard, known, tagger, stats, used, recut=False):
    for key, guides in shard["words"].items():
        for _, _, phrases, *_ in guides:
            for phrase in phrases:
                if len(phrase) not in (3, 4):
                    raise ValueError("unknown phrase schema")
                ja, kana, en = phrase[:3]
                stats["phrases"] += 1
                # Another tokenizer version can place a boundary elsewhere.
                # A line that already opens keeps the cuts it was checked with.
                cuts = CORRECTED.get(ja) or (phrase[3] if len(phrase) == 4 and not recut
                                             else cuts_for(ja, kana, known, tagger, key))
                if cuts and en:
                    phrase[3:] = [explained(cuts, ja, kana, used)]
                    stats["aligned"] += 1
                else:
                    phrase[3:] = []
                    stats["unchanged_form"] += 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="update only the 16 word-guide shards")
    parser.add_argument("--recut", action="store_true", help="also cut the lines that already open again")
    args = parser.parse_args()
    known, tagger, stats, used = readings(), get_tagger(), Counter(), set()
    changes = {}
    for i in range(16):
        path = GUIDES / f"w-{i:02}.json"
        original = path.read_bytes()
        shard = json.loads(original)
        if shard.get("v") != 1 or shard.get("pool") != "proprietary_safe":
            raise ValueError("unknown word guide")
        enrich(shard, known, tagger, stats, used, args.recut)
        encoded = json.dumps(shard, ensure_ascii=False, separators=(",", ":")).encode()
        if encoded != original:
            changes[path] = encoded
    if unused := set(reviewed_uses()) - used:
        raise ValueError(f"no example holds these parts: {sorted(unused)[:5]}")
    print(json.dumps(dict(stats, explained_parts=len(used), changed_shards=len(changes))))
    if args.write:
        for path, encoded in changes.items():
            path.write_bytes(encoded)
    elif changes:
        raise SystemExit("Rebuild word-guide cuts with --write, then refresh the data manifest.")


if __name__ == "__main__":
    main()
