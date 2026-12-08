#!/usr/bin/env python3
"""Ingest and deterministically validate official 文化庁「異字同訓」 data in data/gov_cc_by/iji-dokun/.

Official source:
  文化審議会国語分科会「異字同訓」の漢字の使い分け例（報告）（文化庁，平成26年2月21日）
  https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/hokoku/pdf/ijidokun_140221.pdf
  PDF SHA-256: 57ad033db96d0d035992c5cc0ffd2703db16ef2e84ccdbdff92d6851c7c0d3fb
  Licence: 文部科学省ウェブサイト利用規約 (compatible with CC BY 4.0)

Usage:
  # Ingest from raw verified extraction directory and regenerate all gov_cc_by/iji-dokun/ files:
  python3 -I prototypes/corridor/tools/build-iji-dokun.py --source-dir /path/to/iji-dokun

  # Rebuild derived in-the-sky.json, PROVENANCE.json, NOTICE.txt from committed entries.json + sky.json:
  python3 -I prototypes/corridor/tools/build-iji-dokun.py

  # CI-safe deterministic verification (no external source directory required):
  python3 -I prototypes/corridor/tools/build-iji-dokun.py --check
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
CORRIDOR = HERE.parent
REPO = CORRIDOR.parents[1]
OUT_DIR = CORRIDOR / "data" / "gov_cc_by" / "iji-dokun"
SKY_REL = "prototypes/corridor/data/share_alike/sky.json"
SKY_PATH = REPO / SKY_REL

RAW_ENTRIES_SHA256 = "7d932fac8c9e4665c0199442394e6f1588caa35bfff3dd40c001fe77eaca29d3"
PDF_SHA256 = "57ad033db96d0d035992c5cc0ffd2703db16ef2e84ccdbdff92d6851c7c0d3fb"
PDF_BYTES = 924697
PDF_URL = "https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/hokoku/pdf/ijidokun_140221.pdf"
CC_BY_URL = "https://creativecommons.org/licenses/by/4.0/legalcode"
MEXT_TERMS_URL = "https://www.mext.go.jp/b_menu/1351168.htm"
MEXT_ANNEX_URL = "https://www.mext.go.jp/b_menu/1366610.htm"
BUNKA_COPYRIGHT_URL = "https://www.bunka.go.jp/bunkacho_homepage/index.html"
PUBLIC_DATA_LICENCE_URL = "https://www.digital.go.jp/resources/open_data/public_data_license_v1.0"

ATTRIBUTION_JA = (
    "出典：文化審議会国語分科会「異字同訓」の漢字の使い分け例（報告）（文化庁，平成26年2月21日）を加工して作成"
)
NO_ENDORSEMENT = (
    "Edited and structured by the Bunki project from the Agency for Cultural Affairs (文化庁) "
    "report under the MEXT Website Terms of Use (compatible with CC BY 4.0). "
    "This dataset is not published, sponsored, or endorsed by the Government of Japan or the "
    "Agency for Cultural Affairs (文化庁)."
)

# Visual PDF verification log for the 3 rows originally flagged unsure in parser layout-text checks.
# All 3 were visually inspected against rendered pages of ijidokun_140221.pdf (sha256 57ad033d...).
VISUALLY_VERIFIED_ROWS = (
    {
        "id": "005",
        "number": "００５",
        "reading": "あし",
        "pdf_pages": [9],
        "printed_pages": [5],
        "forms": ["足", "脚"],
        "verified_against_pdf": True,
        "status": "verified_verbatim",
        "original_parser_flags": ["line with unusual indentation 35 (layout text)"],
        "note": (
            "Visually verified 100% verbatim against official PDF page 9 (printed p.5): "
            "forms 【足】 and 【脚】 and group-level footnote * match the printed report character-for-character."
        ),
    },
    {
        "id": "023",
        "number": "０２３",
        "reading": "うたう",
        "pdf_pages": [11, 12],
        "printed_pages": [7, 8],
        "forms": ["歌う", "謡う"],
        "ruby": [{"text": "たかさご", "over": "高砂"}],
        "verified_against_pdf": True,
        "status": "verified_verbatim",
        "original_parser_flags": [
            "gap inside the definition line (layout text)",
            "definition of 【謡う】 differs between layout text and xml",
        ],
        "note": (
            "Visually verified 100% verbatim against official PDF pages 11-12 (printed pp.7-8): "
            "forms 【歌う】 (p.11) and 【謡う】 (p.12), including ruby たかさご over 高砂, "
            "match the printed report character-for-character. "
            "(Note: 【唄】 appears in entry 022 うた on p.11, not in 023 うたう.)"
        ),
    },
    {
        "id": "043",
        "number": "０４３",
        "reading": "かかる・かける",
        "pdf_pages": [15],
        "printed_pages": [11],
        "forms": ["掛かる・掛ける", "懸かる・懸ける", "架かる・架ける", "係る", "賭ける"],
        "verified_against_pdf": True,
        "status": "verified_verbatim",
        "original_parser_flags": [
            "line with unusual indentation 9 (layout text)",
            "line with unusual indentation 32 (layout text)",
        ],
        "note": (
            "Visually verified 100% verbatim against official PDF page 15 (printed p.11): "
            "all five forms 【掛かる・掛ける】, 【懸かる・懸ける】, 【架かる・架ける】, 【係る】, 【賭ける】 "
            "and group-level footnote * match the printed report character-for-character."
        ),
    },
)
VERIFIED_BY_ID = {row["id"]: row for row in VISUALLY_VERIFIED_ROWS}

FULLWIDTH_DIGITS = str.maketrans("０１２３４５６７８９", "0123456789")
SURFACE_RE = re.compile(r"^([\u4e00-\u9fff々]+)([\u3040-\u309f]*)$")
READING_SPLIT_RE = re.compile(r"[;,、；]")


def to_hiragana(text: str) -> str:
    out = []
    for ch in text:
        o = ord(ch)
        out.append(chr(o - 0x60) if 0x30A1 <= o <= 0x30F6 else ch)
    return "".join(out).replace("～", "").replace("〜", "").replace(" ", "").strip()


def parse_sky_readings(raw_reading: str) -> list[str]:
    out: list[str] = []
    for part in READING_SPLIT_RE.split(str(raw_reading or "")):
        cleaned = part.strip()
        if cleaned and cleaned not in out:
            out.append(cleaned)
    return out


def ascii_id(fullwidth_num: str) -> str:
    return fullwidth_num.translate(FULLWIDTH_DIGITS).strip()


def extract_okurigana(surface: str) -> str:
    m = SURFACE_RE.fullmatch(surface)
    if not m:
        raise ValueError(f"Unexpected iji-dokun surface form: {surface!r}")
    return m.group(2)


def source_block() -> dict:
    return {
        "title": "「異字同訓」の漢字の使い分け例（報告）",
        "by": "文化審議会国語分科会（文化庁）",
        "date": "平成26年2月21日",
        "dateIso": "2014-02-21",
        "url": PDF_URL,
        "sha256": PDF_SHA256,
        "bytes": PDF_BYTES,
        "pages": 53,
        "mainTablePdfPages": [8, 31],
        "mainTablePrintedPages": [4, 27],
        "licence": "CC BY 4.0",
        "licenceUrl": CC_BY_URL,
        "termsTitle": "文部科学省ウェブサイト利用規約",
        "termsUrl": MEXT_TERMS_URL,
        "termsAnnexUrl": MEXT_ANNEX_URL,
        "bunkaCopyrightUrl": BUNKA_COPYRIGHT_URL,
        "publicDataLicenceUrl": PUBLIC_DATA_LICENCE_URL,
        "attribution": ATTRIBUTION_JA,
        "noEndorsement": NO_ENDORSEMENT,
    }


def verification_block(entry_count: int, form_count: int) -> dict:
    return {
        "verified_against_pdf": True,
        "unverified_count": 0,
        "total_entries": entry_count,
        "total_forms": form_count,
        "pdf_sha256": PDF_SHA256,
        "visually_verified_ids": [row["id"] for row in VISUALLY_VERIFIED_ROWS],
        "visually_verified_entries": list(VISUALLY_VERIFIED_ROWS),
    }


def build_entries_from_raw(raw_entries_path: Path, pdf_path: Path | None = None) -> dict:
    raw_bytes = raw_entries_path.read_bytes()
    raw_sha = hashlib.sha256(raw_bytes).hexdigest()
    if raw_sha != RAW_ENTRIES_SHA256:
        raise ValueError(f"raw entries.json SHA-256 mismatch: expected {RAW_ENTRIES_SHA256}, got {raw_sha}")
    if pdf_path is not None and pdf_path.exists():
        pdf_sha = hashlib.sha256(pdf_path.read_bytes()).hexdigest()
        if pdf_sha != PDF_SHA256:
            raise ValueError(f"ijidokun_140221.pdf SHA-256 mismatch: expected {PDF_SHA256}, got {pdf_sha}")

    raw_list = json.loads(raw_bytes.decode("utf-8"))
    if len(raw_list) != 133:
        raise ValueError(f"Expected 133 entries, got {len(raw_list)}")

    entries = []
    total_forms = 0
    for row in raw_list:
        eid = ascii_id(row["number"])
        reading = row["reading"]
        entry_page = int(row["page"])
        entry_printed_page = int(row["printed_page"])
        if entry_printed_page != entry_page - 4:
            raise ValueError(f"Entry {eid}: printed_page {entry_printed_page} != page - 4 ({entry_page - 4})")

        # Ensure every previously-flagged unsure row is accounted for in VISUALLY_VERIFIED_ROWS
        if row.get("unsure") and eid not in VERIFIED_BY_ID:
            raise ValueError(f"Entry {eid} is flagged unsure without visual PDF verification record")

        forms = []
        for f in row["forms"]:
            surface = f["kanji"]
            surfaces = [s.strip() for s in surface.split("・") if s.strip()]
            okurigana = [extract_okurigana(s) for s in surfaces]
            form_page = int(f.get("page", entry_page))
            form_printed_page = form_page - 4
            form_rec: dict = {
                "surface": surface,
                "kanji": surface,
                "surfaces": surfaces,
                "okurigana": okurigana,
                "note": f["note"],
                "means": f["note"],
                "note_scope": "form",
                "examples": f["examples"],
                "head_line": f["head_line"],
                "source_page": form_page,
                "printed_page": form_printed_page,
            }
            if "kanji_printed" in f:
                form_rec["kanji_printed"] = f["kanji_printed"]
            if "ruby" in f:
                form_rec["ruby"] = f["ruby"]
            forms.append(form_rec)
            total_forms += 1

        footnotes = list(row.get("footnotes") or [])
        footnote_notes = [{"text": fn, "note_scope": "entry"} for fn in footnotes]

        entry_rec: dict = {
            "id": eid,
            "number": row["number"],
            "group": f"{eid}:{reading}",
            "reading": reading,
            "readings": [r.strip() for r in reading.split("・") if r.strip()],
            "source_page": entry_page,
            "printed_page": entry_printed_page,
            "verified_against_pdf": True,
            "forms": forms,
            "footnotes": footnotes,
            "footnote_notes": footnote_notes,
        }
        if eid in VERIFIED_BY_ID:
            vrow = VERIFIED_BY_ID[eid]
            actual_forms = [f["surface"] for f in forms]
            if actual_forms != vrow["forms"]:
                raise ValueError(f"Entry {eid}: forms {actual_forms} != verified {vrow['forms']}")
            entry_rec["verification"] = {
                "verified_against_pdf": True,
                "status": vrow["status"],
                "pdf_pages": vrow["pdf_pages"],
                "printed_pages": vrow["printed_pages"],
                "note": vrow["note"],
            }
        entries.append(entry_rec)

    if total_forms != 309:
        raise ValueError(f"Expected 309 forms, got {total_forms}")

    return {
        "schemaVersion": 1,
        "built": "deterministic — no clock, no rng",
        "pool": "gov_cc_by",
        "licence": "CC BY 4.0",
        "licenceUrl": CC_BY_URL,
        "attribution": ATTRIBUTION_JA,
        "noEndorsement": NO_ENDORSEMENT,
        "what": (
            "Main table (PDF pages 8-31, printed pages 4-27) of the Agency for Cultural Affairs "
            "(文化審議会国語分科会) 2014 report 「異字同訓」の漢字の使い分け例（報告）. "
            "Preserves the official reading-group hierarchy, full okurigana on every surface, "
            "form-level usage notes vs entry-level footnotes, page provenance, and ruby."
        ),
        "source": source_block(),
        "verification": verification_block(len(entries), total_forms),
        "counts": {
            "entries": len(entries),
            "forms": total_forms,
            "entriesWithFootnotes": sum(1 for e in entries if e["footnotes"]),
            "unverified": 0,
        },
        "entries": entries,
    }


def build_in_the_sky(entries_doc: dict, sky_raw: bytes) -> dict:
    sky = json.loads(sky_raw.decode("utf-8"))
    if sky.get("pool") != "share_alike":
        raise ValueError(f"Expected share_alike sky.json, got pool={sky.get('pool')!r}")
    sky_readings_by_word: dict[str, list[str]] = {}
    for w in sky["words"]:
        surf = w[0]
        bucket = sky_readings_by_word.setdefault(surf, [])
        for r in parse_sky_readings(w[1]):
            if r not in bucket:
                bucket.append(r)

    mapped: dict[str, dict] = {}
    by_word_reading: dict[str, dict] = {}
    entries_matched: set[str] = set()
    for e in entries_doc["entries"]:
        entry_readings_hira = {to_hiragana(r) for r in e["readings"] if r.strip()}
        forms_sky = []
        for f in e["forms"]:
            in_sky = [s for s in f["surfaces"] if s in sky_readings_by_word]
            in_sky_reading_matched = [
                s
                for s in in_sky
                if any(to_hiragana(sr) in entry_readings_hira for sr in sky_readings_by_word[s])
            ]
            forms_sky.append((f, in_sky, in_sky_reading_matched))
        for i, (f, in_sky, _) in enumerate(forms_sky):
            others = [
                {
                    "written": of["surface"],
                    "surface": of["surface"],
                    "okurigana": of["okurigana"],
                    "means": of["means"],
                    "note_scope": of["note_scope"],
                    "examples": of["examples"],
                    "group_source_page": e["source_page"],
                    "source_page": of["source_page"],
                    "printed_page": of["printed_page"],
                    "inTheSky": o_in_sky,
                    "inTheSkyReadingMatched": o_in_sky_rm,
                }
                for j, (of, o_in_sky, o_in_sky_rm) in enumerate(forms_sky)
                if j != i
            ]
            for w in in_sky:
                entries_matched.add(e["id"])
                w_sky_readings = list(sky_readings_by_word[w])
                matched_hira = [
                    to_hiragana(sr) for sr in w_sky_readings if to_hiragana(sr) in entry_readings_hira
                ]
                reading_matches = len(matched_hira) > 0
                record = {
                    "id": e["id"],
                    "group": e["group"],
                    "reading": e["reading"],
                    "number": e["number"],
                    "surface": f["surface"],
                    "okurigana": extract_okurigana(w),
                    "skyReadings": w_sky_readings,
                    "readingMatches": reading_matches,
                    "group_source_page": e["source_page"],
                    "group_printed_page": e["printed_page"],
                    "source_page": f["source_page"],
                    "printed_page": f["printed_page"],
                    "means": f["means"],
                    "note_scope": f["note_scope"],
                    "examples": f["examples"],
                    "others": others,
                    "footnotes": e["footnotes"],
                    "footnote_scope": "entry",
                    "verified_against_pdf": True,
                }
                mapped[w] = record
                for hr in matched_hira:
                    wr_key = f"{w}|{hr}"
                    if wr_key in by_word_reading:
                        raise ValueError(f"Duplicate reading-verified iji-dokun key: {wr_key}")
                    by_word_reading[wr_key] = record

    words_sorted = {k: mapped[k] for k in sorted(mapped)}
    by_wr_sorted = {k: by_word_reading[k] for k in sorted(by_word_reading)}
    if len(words_sorted) != 290:
        raise ValueError(f"Expected 290 sky word mappings, got {len(words_sorted)}")
    reading_matched_words = sum(1 for row in words_sorted.values() if row["readingMatches"])
    homograph_mismatches = len(words_sorted) - reading_matched_words

    return {
        "v": 1,
        "built": "deterministic — no clock, no rng",
        "pool": "gov_cc_by",
        "licence": "CC BY 4.0",
        "licenceUrl": CC_BY_URL,
        "attribution": ATTRIBUTION_JA,
        "noEndorsement": NO_ENDORSEMENT,
        "what": (
            "For each word of the sky that the Agency for Cultural Affairs' 2014 report "
            "「異字同訓」の漢字の使い分け例（報告） treats: its official usage note, examples, "
            "reading-group siblings, okurigana, page provenance (group_source_page + form source_page), "
            "reading-match status, and group-level footnotes. "
            "The Japanese text is verbatim from the report; structured into JSON without rewriting. "
            "Use `byWordReading` (keyed by `<surface>|<hiragana>`) for reading-verified lookups."
        ),
        "source": source_block(),
        "skyJoinSource": {
            "kind": "retained-file",
            "path": SKY_REL,
            "sha256": hashlib.sha256(sky_raw).hexdigest(),
            "bytes": len(sky_raw),
            "role": "membership-filter-only (no share_alike content copied into gov_cc_by)",
        },
        "verification": {
            "verified_against_pdf": True,
            "unverified_count": 0,
            "pdf_sha256": PDF_SHA256,
            "visually_verified_ids": [row["id"] for row in VISUALLY_VERIFIED_ROWS],
        },
        "counts": {
            "words": len(words_sorted),
            "readingMatchedWords": reading_matched_words,
            "homographMismatches": homograph_mismatches,
            "byWordReadingEntries": len(by_wr_sorted),
            "entriesMatched": len(entries_matched),
            "unverified": 0,
        },
        "words": words_sorted,
        "byWordReading": by_wr_sorted,
    }


def build_provenance(entries_bytes: bytes, in_the_sky_bytes: bytes) -> dict:
    return {
        "schemaVersion": 1,
        "built": "deterministic — no clock, no rng",
        "pool": "gov_cc_by",
        "licence": "CC BY 4.0",
        "licenceUrl": CC_BY_URL,
        "attribution": ATTRIBUTION_JA,
        "noEndorsement": NO_ENDORSEMENT,
        "source": source_block(),
        "verification": verification_block(133, 309),
        "files": {
            "entries.json": {
                "bytes": len(entries_bytes),
                "sha256": hashlib.sha256(entries_bytes).hexdigest(),
            },
            "in-the-sky.json": {
                "bytes": len(in_the_sky_bytes),
                "sha256": hashlib.sha256(in_the_sky_bytes).hexdigest(),
            },
        },
    }


def build_notice() -> bytes:
    text = (
        "Agency for Cultural Affairs (文化庁) — 「異字同訓」の漢字の使い分け例（報告）\n"
        "=====================================================================\n\n"
        f"Attribution (出典):\n  {ATTRIBUTION_JA}\n\n"
        f"Official Source URL:\n  {PDF_URL}\n"
        f"Official PDF SHA-256:\n  {PDF_SHA256} ({PDF_BYTES} bytes, 53 pages; main table PDF pp.8-31 / printed pp.4-27)\n\n"
        "Licence & Reuse Terms:\n"
        f"  Pool: gov_cc_by\n"
        f"  Licence: CC BY 4.0 ({CC_BY_URL})\n"
        f"  Governing terms: 文部科学省ウェブサイト利用規約 ({MEXT_TERMS_URL})\n"
        f"  Annex: {MEXT_ANNEX_URL}\n"
        f"  Agency copyright notice: {BUNKA_COPYRIGHT_URL}\n"
        f"  Public Data License v1.0: {PUBLIC_DATA_LICENCE_URL}\n\n"
        f"No-Endorsement Notice:\n  {NO_ENDORSEMENT}\n\n"
        "Visual PDF Verification Log (all 3 previously parser-flagged rows verified verbatim; unverified_count = 0):\n"
        "  - 005 (００５) あし [PDF p.9 / printed p.5]: 足 / 脚 + group footnote * — verified verbatim.\n"
        "  - 023 (０２３) うたう [PDF pp.11-12 / printed pp.7-8]: 歌う / 謡う (incl. ruby たかさご over 高砂) — verified verbatim.\n"
        "  - 043 (０４３) かかる・かける [PDF p.15 / printed p.11]: 掛かる・掛ける / 懸かる・懸ける / 架かる・架ける / 係る / 賭ける + group footnote * — verified verbatim.\n"
    )
    return text.encode("utf-8")


def encode_json(doc: dict) -> bytes:
    return (json.dumps(doc, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def encode_compact(doc: dict) -> bytes:
    return (json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")


def validate_entries_doc(doc: dict) -> None:
    if doc.get("pool") != "gov_cc_by":
        raise SystemExit(f"FAIL: entries.json pool={doc.get('pool')!r}")
    if doc.get("licence") != "CC BY 4.0":
        raise SystemExit(f"FAIL: entries.json licence={doc.get('licence')!r}")
    if doc.get("attribution") != ATTRIBUTION_JA:
        raise SystemExit("FAIL: entries.json missing required Japanese attribution")
    if not doc.get("noEndorsement"):
        raise SystemExit("FAIL: entries.json missing noEndorsement notice")
    ver = doc.get("verification") or {}
    if ver.get("verified_against_pdf") is not True or ver.get("unverified_count") != 0:
        raise SystemExit(f"FAIL: entries.json verification incomplete: {ver}")
    entries = doc.get("entries") or []
    if len(entries) != 133:
        raise SystemExit(f"FAIL: expected 133 entries, got {len(entries)}")
    by_id = {e["id"]: e for e in entries}
    for req_id in ("005", "023", "043"):
        if req_id not in by_id or by_id[req_id].get("verified_against_pdf") is not True:
            raise SystemExit(f"FAIL: entry {req_id} not marked verified_against_pdf")
    total_forms = 0
    for e in entries:
        if e.get("unsure"):
            raise SystemExit(f"FAIL: entry {e['id']} still marked unsure")
        if e.get("verified_against_pdf") is not True:
            raise SystemExit(f"FAIL: entry {e['id']} missing verified_against_pdf=true")
        if len(e.get("footnote_notes", [])) != len(e.get("footnotes", [])):
            raise SystemExit(f"FAIL: entry {e['id']} footnote_notes mismatch")
        for fn in e.get("footnote_notes", []):
            if fn.get("note_scope") != "entry":
                raise SystemExit(f"FAIL: entry {e['id']} footnote note_scope != 'entry'")
        for f in e["forms"]:
            total_forms += 1
            if f.get("note_scope") != "form":
                raise SystemExit(f"FAIL: entry {e['id']} form {f['surface']} note_scope != 'form'")
            expected_oku = [extract_okurigana(s) for s in f["surfaces"]]
            if f.get("okurigana") != expected_oku:
                raise SystemExit(f"FAIL: entry {e['id']} form {f['surface']} okurigana mismatch")
            if "・".join(f["surfaces"]) != f["surface"] or f["kanji"] != f["surface"]:
                raise SystemExit(f"FAIL: entry {e['id']} surface/kanji mismatch")
    if total_forms != 309:
        raise SystemExit(f"FAIL: expected 309 forms, got {total_forms}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, help="Optional read-only raw iji-dokun directory to ingest entries.json.")
    parser.add_argument("--output-dir", type=Path, default=OUT_DIR)
    parser.add_argument("--check", action="store_true", help="Verify committed gov_cc_by/iji-dokun files deterministically.")
    args = parser.parse_args()

    entries_path = args.output_dir / "entries.json"
    in_sky_path = args.output_dir / "in-the-sky.json"
    prov_path = args.output_dir / "PROVENANCE.json"
    notice_path = args.output_dir / "NOTICE.txt"

    if args.source_dir is not None:
        raw_entries = args.source_dir / "entries.json"
        raw_pdf = args.source_dir / "ijidokun_140221.pdf"
        entries_doc = build_entries_from_raw(raw_entries, raw_pdf if raw_pdf.exists() else None)
    else:
        if not entries_path.exists():
            raise SystemExit(f"FAIL: {entries_path} missing; run with --source-dir to ingest.")
        entries_doc = json.loads(entries_path.read_text("utf-8"))

    validate_entries_doc(entries_doc)
    entries_bytes = encode_compact(entries_doc)
    sky_raw = SKY_PATH.read_bytes()
    in_sky_doc = build_in_the_sky(entries_doc, sky_raw)
    in_sky_bytes = encode_compact(in_sky_doc)
    prov_doc = build_provenance(entries_bytes, in_sky_bytes)
    prov_bytes = encode_json(prov_doc)
    notice_bytes = build_notice()

    for label, blob in (
        ("entries.json", entries_bytes),
        ("in-the-sky.json", in_sky_bytes),
        ("PROVENANCE.json", prov_bytes),
        ("NOTICE.txt", notice_bytes),
    ):
        if b"/Users/" in blob or b"/home/" in blob:
            raise SystemExit(f"FAIL: machine-absolute path leaked into {label}")

    if args.check:
        for path, expected in (
            (entries_path, entries_bytes),
            (in_sky_path, in_sky_bytes),
            (prov_path, prov_bytes),
            (notice_path, notice_bytes),
        ):
            if not path.exists() or path.read_bytes() != expected:
                raise SystemExit(f"FAIL: {path} differs from deterministic build-iji-dokun.py output")
    else:
        args.output_dir.mkdir(parents=True, exist_ok=True)
        entries_path.write_bytes(entries_bytes)
        in_sky_path.write_bytes(in_sky_bytes)
        prov_path.write_bytes(prov_bytes)
        notice_path.write_bytes(notice_bytes)

    print(
        json.dumps(
            {
                "outputDir": str(args.output_dir.relative_to(REPO))
                if args.output_dir.is_relative_to(REPO)
                else str(args.output_dir),
                "check": args.check,
                "counts": {
                    "entries": entries_doc["counts"]["entries"],
                    "forms": entries_doc["counts"]["forms"],
                    "unverified": entries_doc["counts"]["unverified"],
                    "skyWords": in_sky_doc["counts"]["words"],
                    "readingMatchedWords": in_sky_doc["counts"]["readingMatchedWords"],
                    "homographMismatches": in_sky_doc["counts"]["homographMismatches"],
                    "byWordReadingEntries": in_sky_doc["counts"]["byWordReadingEntries"],
                    "entriesMatchedInSky": in_sky_doc["counts"]["entriesMatched"],
                },
                "files": {
                    "entries.json": hashlib.sha256(entries_bytes).hexdigest(),
                    "in-the-sky.json": hashlib.sha256(in_sky_bytes).hexdigest(),
                    "PROVENANCE.json": hashlib.sha256(prov_bytes).hexdigest(),
                    "NOTICE.txt": hashlib.sha256(notice_bytes).hexdigest(),
                },
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
