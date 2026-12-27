"""The cutter of a day's articles (tools/day-articles/mint.py): its lines, its spaces, and one made-up text through it."""
import importlib.util
import json
from pathlib import Path

import pytest

MINT = Path(__file__).resolve().parents[2] / "tools" / "day-articles" / "mint.py"
spec = importlib.util.spec_from_file_location("day_mint", MINT)
mint = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mint)


def pieces(*texts):
    return [{"s": text} for text in texts]


def test_a_line_ends_where_it_was_written_to_end():
    tokens = pieces("本当", "か", "？", "そう", "だ", "！", "次", "。")
    assert mint.line_ends(tokens, ["本当か？", "そうだ！", "次。"]) == [3, 6, 8]


def test_a_line_that_ends_inside_a_piece_has_no_end():
    assert mint.line_ends(pieces("本当", "か"), ["本", "当か"]) == []


def test_the_space_between_two_latin_words_is_a_piece():
    text = "地図 には Old Bridge とある。\n次。"
    tokens = pieces("地図", "には", "Old", "Bridge", "と", "ある", "。", "次", "。")
    kept, paras = mint.with_spaces(text, tokens, [0, 7])
    assert [t["s"] for t in kept] == ["地図", "には", "Old", " ", "Bridge", "と", "ある", "。", "次", "。"]
    assert paras == [0, 8]


def run(tmp_path, capsys, article):
    row = {"id": "made-up", "title": "橋", "titleEn": "A bridge"}
    texts = tmp_path / "texts.json"
    texts.write_text(json.dumps({"articles": [{"row": row, **article}]}), "utf-8")
    mint.main(texts, tmp_path / "out")
    [made] = json.loads(capsys.readouterr().out)
    body = json.loads((tmp_path / "out" / made["file"]).read_text("utf-8"))
    english = json.loads((tmp_path / "out" / "en" / made["file"]).read_text("utf-8"))
    return body, english


def test_a_whole_text_keeps_its_words_and_its_english_by_the_line(tmp_path, capsys):
    lines = ["この橋は古いのか？", "とても古い。", "名はOld Bridgeである。"]
    body, english = run(tmp_path, capsys, {
        "text": lines[0] + lines[1] + "\n\n" + lines[2],
        "lines": lines,
        "english": ["Is this bridge old?", "Very old.", "It is called Old Bridge."],
    })
    printed = ["".join(t["s"] for t in body["tokens"][start:end]) for start, end, _ in english["rows"]]
    assert printed == lines
    assert [line for _, _, line in english["rows"]][0] == "Is this bridge old?"


def test_english_that_fits_no_line_stops_the_day(tmp_path, capsys):
    with pytest.raises(SystemExit):
        run(tmp_path, capsys, {"text": "橋。川。", "lines": ["橋。川。"], "english": ["A bridge.", "A river."]})
