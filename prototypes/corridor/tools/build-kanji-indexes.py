#!/usr/bin/env python3
r"""Build prototypes/corridor/data/share_alike/kanji-indexes.json with a strict locator allowlist.

Strict licence & data firewall:
  - Input: pinned EDRDG KANJIDIC2 JSON archive (kanjidic2-en-3.6.2+20260803141815.json.zip),
    hash-verified against corpus/src/corpus/sources/jmdict/fetch.py and data/jmdict-pin.json.
  - Output: prototypes/corridor/data/share_alike/kanji-indexes.json (CC BY-SA 4.0).
  - STRICT ALLOWLIST ONLY:
      * dictionaryReferences: edition-specific numeric/code locators ONLY, validated with strict
        per-field numeric/code regexes (zero prose words like "remember").
      * queryCodes: skip (^\d+-\d+-\d+$) + skipMisclassification, sh_desc (^\d+[a-z]\d+\.\d+$),
        four_corner (^\d{4}\.\d$), deroo (^\d{1,4}$) ONLY.
      * structural integers (closed schema): grade (1..10), strokeCounts (non-empty list of
        positive ints), radicals (closed subset of {classical, nelson_c}, ints 1..214),
        frequency (positive int), jlptLevel (1..4).
      * NEVER emits keywords, mnemonics, glosses, readings, meanings, radicalNames, or prose!
  - HARD GENERATOR REJECTION RULE:
      * Rejects any locator string value longer than 16 characters (len > 16)
      * Rejects any locator string failing its strict per-field numeric/code regex
      * Rejects any non-integer / out-of-range / unknown key in structural fields or moro objects
      * Keyed by exact Unicode character_form (NO blanket NFC/NFKC folding — preserves CJK Compatibility Ideographs).
  - RECONCILIATION:
      * Verifies 100% exact reconciliation (0 mismatches across all 2,904 entries) with share_alike/kkld.json
        (halpern_kkld_2ed == ed2013, halpern_kkld == ed1999) and with share_alike/skip.json.

Usage:
  # Rebuild from pinned archive:
  python3 -I prototypes/corridor/tools/build-kanji-indexes.py --archive /path/to/kanjidic2-en-3.6.2+20260803141815.json.zip

  # Full cryptographic verification from pinned archive:
  python3 -I prototypes/corridor/tools/build-kanji-indexes.py --archive /path/to/kanjidic2-en-3.6.2+20260803141815.json.zip --check

  # CI-safe in-place verification (validates committed file, allowlist, per-field regexes, closed schema, KKLD & SKIP parity):
  python3 -I prototypes/corridor/tools/build-kanji-indexes.py --check
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re
import runpy
import unicodedata
import zipfile

HERE = Path(__file__).resolve().parent
CORRIDOR = HERE.parent
REPO = CORRIDOR.parents[1]
PIN = runpy.run_path(str(REPO / "corpus/src/corpus/sources/jmdict/fetch.py"))
JMDICT_PIN_PATH = CORRIDOR / "data" / "jmdict-pin.json"
KKLD_PATH = CORRIDOR / "data" / "share_alike" / "kkld.json"
SKIP_PATH = CORRIDOR / "data" / "share_alike" / "skip.json"
OUT_PATH = CORRIDOR / "data" / "share_alike" / "kanji-indexes.json"

MAX_LOCATOR_LEN = 16

# Strict per-field numeric/code regexes attested across all 10,384 KANJIDIC2 entries.
# Rejects any English/Japanese prose word (e.g., "remember") even if short and ASCII.
DR_PATTERNS: dict[str, str] = {
    "busy_people": r"^\d+\.(?:\d+|A)$",
    "crowley": r"^\d{1,5}$",
    "gakken": r"^\d{1,5}$",
    "halpern_kkd": r"^\d{1,5}$",
    "halpern_kkld": r"^\d{1,5}$",
    "halpern_kkld_2ed": r"^\d{1,5}$",
    "halpern_njecd": r"^\d{1,5}$",
    "heisig": r"^\d{1,5}$",
    "heisig6": r"^\d{1,5}$",
    "henshall": r"^\d{1,5}$",
    "henshall3": r"^\d{1,5}$",
    "jf_cards": r"^\d{1,5}$",
    "kanji_in_context": r"^\d{1,5}$",
    "kodansha_compact": r"^\d{1,5}$",
    "maniette": r"^\d{1,5}$",
    "moro": r"^\d{1,5}(?:P|X|PX)?$",
    "nelson_c": r"^\d{1,5}$",
    "nelson_n": r"^\d{1,5}$",
    "oneill_kk": r"^\d{1,5}$",
    "oneill_names": r"^\d{1,4}A?$",
    "sakade": r"^\d{1,5}$",
    "sh_kk": r"^\d{1,5}$",
    "sh_kk2": r"^\d{1,5}$",
    "tutt_cards": r"^\d{1,5}$",
}
DR_REGEXES = {k: re.compile(v) for k, v in DR_PATTERNS.items()}

QC_PATTERNS: dict[str, str] = {
    "skip": r"^\d+-\d+-\d+$",
    "sh_desc": r"^\d+[a-z]\d+\.\d+$",
    "four_corner": r"^\d{4}\.\d$",
    "deroo": r"^\d{1,4}$",
}
QC_REGEXES = {k: re.compile(v) for k, v in QC_PATTERNS.items()}

ALLOWED_DR_TYPES = tuple(sorted(DR_PATTERNS))
ALLOWED_DR_SET = frozenset(ALLOWED_DR_TYPES)
ALLOWED_QC_TYPES = ("skip", "sh_desc", "four_corner", "deroo")
ALLOWED_QC_SET = frozenset(ALLOWED_QC_TYPES)
ALLOWED_MISCLASS = frozenset(("posn", "stroke_count", "stroke_and_posn", "stroke_diff"))
ALLOWED_RADICAL_TYPES = frozenset(("classical", "nelson_c"))
ALLOWED_MORO_KEYS = frozenset(("value", "volume", "page"))
ALLOWED_ENTRY_KEYS = frozenset(
    ("character_form", "dictionaryReferences", "queryCodes", "grade", "strokeCounts", "radicals", "frequency", "jlptLevel")
)

LICENCE_URL = "https://creativecommons.org/licenses/by-sa/4.0/"
EDRDG_LICENCE_URL = "https://www.edrdg.org/edrdg/licence.html"
SKIP_PERMISSION_URL = "https://www.kanji.org/dictionaries/skip_permission.htm"


def is_strict_int(value: object) -> bool:
    return type(value) is int


def check_locator(char: str, field: str, value: object) -> str:
    if not isinstance(value, str) or not value:
        raise ValueError(f"REJECTED {char}.{field}: empty or non-string locator {value!r}")
    if len(value) > MAX_LOCATOR_LEN:
        raise ValueError(
            f"REJECTED {char}.{field}: locator length {len(value)} exceeds hard cap {MAX_LOCATOR_LEN}: {value!r}"
        )
    if field.startswith("dictionaryReferences."):
        sub = field.split(".", 1)[1]
        regex = DR_REGEXES.get(sub)
        if regex is None:
            raise ValueError(f"REJECTED {char}.{field}: unknown dictionaryReferences field {sub!r}")
    elif field.startswith("queryCodes."):
        sub = field.split(".", 1)[1]
        if sub == "skipMisclassification":
            sub = "skip"
        regex = QC_REGEXES.get(sub)
        if regex is None:
            raise ValueError(f"REJECTED {char}.{field}: unknown queryCodes field {sub!r}")
    else:
        raise ValueError(f"REJECTED {char}.{field}: unsupported locator field namespace")
    if not regex.fullmatch(value):
        raise ValueError(
            f"REJECTED {char}.{field}: value {value!r} does not match strict code pattern {regex.pattern}"
        )
    return value


def validate_moro_obj(char: str, obj: object) -> dict:
    if not isinstance(obj, dict):
        raise ValueError(f"REJECTED {char}.dictionaryReferences.moro: expected object, got {type(obj).__name__}")
    extra = set(obj) - ALLOWED_MORO_KEYS
    if extra or "value" not in obj:
        raise ValueError(f"REJECTED {char}.dictionaryReferences.moro: invalid keys {sorted(obj)}")
    check_locator(char, "dictionaryReferences.moro", obj["value"])
    if "volume" in obj:
        v = obj["volume"]
        if not is_strict_int(v) or not (0 <= v <= 99):
            raise ValueError(f"REJECTED {char}.dictionaryReferences.moro.volume: expected int 0..99, got {v!r}")
    if "page" in obj:
        p = obj["page"]
        if not is_strict_int(p) or not (0 <= p <= 99999):
            raise ValueError(f"REJECTED {char}.dictionaryReferences.moro.page: expected int 0..99999, got {p!r}")
    return obj


def validate_entry(key: str, rec: object) -> None:
    if not isinstance(rec, dict):
        raise ValueError(f"REJECTED {key}: entry must be an object")
    if not isinstance(key, str) or len(key) != 1 or rec.get("character_form") != key:
        raise ValueError(f"REJECTED {key!r}: key/character_form mismatch")
    unknown_keys = set(rec) - ALLOWED_ENTRY_KEYS
    if unknown_keys:
        raise ValueError(f"REJECTED {key}: non-allowlisted entry keys {sorted(unknown_keys)}")

    # Closed structural integer schema checks
    if "grade" in rec and rec["grade"] is not None:
        g = rec["grade"]
        if not is_strict_int(g) or not (1 <= g <= 10):
            raise ValueError(f"REJECTED {key}.grade: expected null or int 1..10, got {g!r}")

    if "strokeCounts" in rec:
        sc = rec["strokeCounts"]
        if not isinstance(sc, list) or not sc or not all(is_strict_int(n) and n >= 1 for n in sc):
            raise ValueError(f"REJECTED {key}.strokeCounts: expected non-empty list of positive ints, got {sc!r}")

    if "radicals" in rec:
        rads = rec["radicals"]
        if not isinstance(rads, dict) or not rads:
            raise ValueError(f"REJECTED {key}.radicals: expected non-empty object, got {rads!r}")
        extra_rad = set(rads) - ALLOWED_RADICAL_TYPES
        if extra_rad:
            raise ValueError(f"REJECTED {key}.radicals: non-allowlisted keys {sorted(extra_rad)}")
        for rk, rv in rads.items():
            if not is_strict_int(rv) or not (1 <= rv <= 214):
                raise ValueError(f"REJECTED {key}.radicals.{rk}: expected int 1..214, got {rv!r}")

    if "frequency" in rec and rec["frequency"] is not None:
        freq = rec["frequency"]
        if not is_strict_int(freq) or freq < 1:
            raise ValueError(f"REJECTED {key}.frequency: expected null or positive int, got {freq!r}")

    if "jlptLevel" in rec and rec["jlptLevel"] is not None:
        jlpt = rec["jlptLevel"]
        if not is_strict_int(jlpt) or not (1 <= jlpt <= 4):
            raise ValueError(f"REJECTED {key}.jlptLevel: expected null or int 1..4, got {jlpt!r}")

    # Strict per-field dictionaryReferences validation
    if "dictionaryReferences" in rec:
        drs = rec["dictionaryReferences"]
        if not isinstance(drs, dict):
            raise ValueError(f"REJECTED {key}.dictionaryReferences: expected object")
        for t, val in drs.items():
            if t not in ALLOWED_DR_SET:
                raise ValueError(f"REJECTED {key}.dictionaryReferences.{t}: outside allowlist")
            if t == "moro":
                items = val if isinstance(val, list) else [val]
                if not items:
                    raise ValueError(f"REJECTED {key}.dictionaryReferences.moro: empty list")
                for item in items:
                    validate_moro_obj(key, item)
            else:
                items = val if isinstance(val, list) else [val]
                if not items:
                    raise ValueError(f"REJECTED {key}.dictionaryReferences.{t}: empty list")
                for item in items:
                    check_locator(key, f"dictionaryReferences.{t}", item)

    # Strict per-field queryCodes validation
    if "queryCodes" in rec:
        qcs = rec["queryCodes"]
        if not isinstance(qcs, dict):
            raise ValueError(f"REJECTED {key}.queryCodes: expected object")
        for t, val in qcs.items():
            if t == "skip":
                if not isinstance(val, list) or not val:
                    raise ValueError(f"REJECTED {key}.queryCodes.skip: expected non-empty list")
                for item in val:
                    check_locator(key, "queryCodes.skip", item)
            elif t == "skipMisclassification":
                if not isinstance(val, list) or not val:
                    raise ValueError(f"REJECTED {key}.queryCodes.skipMisclassification: expected non-empty list")
                for item in val:
                    if not isinstance(item, dict) or set(item) != {"code", "misclass"}:
                        raise ValueError(f"REJECTED {key}.queryCodes.skipMisclassification: invalid item {item!r}")
                    check_locator(key, "queryCodes.skipMisclassification", item["code"])
                    if item["misclass"] not in ALLOWED_MISCLASS:
                        raise ValueError(
                            f"REJECTED {key}.queryCodes.skipMisclassification: unknown category {item['misclass']!r}"
                        )
            elif t in ALLOWED_QC_SET:
                items = val if isinstance(val, list) else [val]
                if not items:
                    raise ValueError(f"REJECTED {key}.queryCodes.{t}: empty list")
                for item in items:
                    check_locator(key, f"queryCodes.{t}", item)
            else:
                raise ValueError(f"REJECTED {key}.queryCodes.{t}: outside allowlist")


def read_archive(path: Path) -> dict:
    expected = PIN["PINNED_SHA256"][PIN["KANJIDIC_ASSET"]]
    raw = path.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest != expected:
        raise ValueError(f"SHA-256 mismatch for {path.name}: expected {expected}, got {digest}")
    with zipfile.ZipFile(path) as archive:
        members = archive.namelist()
        if len(members) != 1 or not members[0].endswith(".json"):
            raise ValueError(f"Expected exactly one JSON member, found {members}")
        with archive.open(members[0]) as stream:
            return json.load(stream)


def build(source: dict) -> dict:
    entries: dict[str, dict] = {}
    dr_counts: dict[str, int] = {t: 0 for t in ALLOWED_DR_TYPES}
    qc_counts: dict[str, int] = {t: 0 for t in ALLOWED_QC_TYPES}
    compat_forms = 0

    for char in sorted(source["characters"], key=lambda c: ord(c["literal"])):
        lit = char["literal"]
        if len(lit) != 1:
            raise ValueError(f"Expected single Unicode scalar literal, got {lit!r}")
        if lit in entries:
            raise ValueError(f"Duplicate character_form literal: {lit!r}")
        if unicodedata.normalize("NFC", lit) != lit or unicodedata.normalize("NFKC", lit) != lit:
            compat_forms += 1

        # 1. dictionaryReferences (strict per-field regex + <=16 char check)
        raw_dr: dict[str, list] = {}
        for dr in char.get("dictionaryReferences") or []:
            t = dr["type"]
            if t not in ALLOWED_DR_SET:
                raise ValueError(f"REJECTED {lit}: dictionaryReferences type {t!r} outside allowlist")
            val = check_locator(lit, f"dictionaryReferences.{t}", dr["value"])
            if t == "moro":
                moro_obj: dict = {"value": val}
                morohashi = dr.get("morohashi")
                if isinstance(morohashi, dict):
                    if morohashi.get("volume") is not None:
                        moro_obj["volume"] = morohashi["volume"]
                    if morohashi.get("page") is not None:
                        moro_obj["page"] = morohashi["page"]
                validate_moro_obj(lit, moro_obj)
                raw_dr.setdefault(t, []).append(moro_obj)
            else:
                raw_dr.setdefault(t, []).append(val)
            dr_counts[t] += 1

        dict_refs: dict = {}
        for t in sorted(raw_dr):
            vals = raw_dr[t]
            dict_refs[t] = vals[0] if len(vals) == 1 else vals

        # 2. queryCodes (strict per-field regex + <=16 char check)
        skip_canon: list[str] = []
        skip_misclass: list[dict] = []
        other_qc: dict[str, list[str]] = {}
        for qc in char.get("queryCodes") or []:
            t = qc["type"]
            if t not in ALLOWED_QC_SET:
                raise ValueError(f"REJECTED {lit}: queryCodes type {t!r} outside allowlist")
            val = check_locator(lit, f"queryCodes.{t}", qc["value"])
            qc_counts[t] += 1
            if t == "skip":
                mis = qc.get("skipMisclassification")
                if mis is None:
                    skip_canon.append(val)
                else:
                    if mis not in ALLOWED_MISCLASS:
                        raise ValueError(f"REJECTED {lit}: unknown skipMisclassification {mis!r}")
                    skip_misclass.append({"code": val, "misclass": mis})
            else:
                other_qc.setdefault(t, []).append(val)

        query_codes: dict = {}
        if skip_canon:
            query_codes["skip"] = skip_canon
        if skip_misclass:
            query_codes["skipMisclassification"] = skip_misclass
        for t in ("deroo", "four_corner", "sh_desc"):
            if t in other_qc:
                vals = other_qc[t]
                query_codes[t] = vals[0] if len(vals) == 1 else vals

        # 3. Structural integer metadata ONLY
        radicals: dict[str, int] = {}
        for r in char.get("radicals") or []:
            rt = r["type"]
            if rt not in ALLOWED_RADICAL_TYPES:
                raise ValueError(f"REJECTED {lit}: radical type {rt!r} outside allowlist")
            rv = r["value"]
            if not is_strict_int(rv) or not (1 <= rv <= 214):
                raise ValueError(f"REJECTED {lit}: radical value {rv!r} out of 1..214")
            radicals[rt] = rv

        misc = char.get("misc") or {}
        stroke_counts = misc.get("strokeCounts") or []

        rec: dict = {"character_form": lit}
        if misc.get("grade") is not None:
            rec["grade"] = misc["grade"]
        if stroke_counts:
            rec["strokeCounts"] = stroke_counts
        if radicals:
            rec["radicals"] = {k: radicals[k] for k in sorted(radicals)}
        if misc.get("frequency") is not None:
            rec["frequency"] = misc["frequency"]
        if misc.get("jlptLevel") is not None:
            rec["jlptLevel"] = misc["jlptLevel"]
        if dict_refs:
            rec["dictionaryReferences"] = dict_refs
        if query_codes:
            rec["queryCodes"] = query_codes

        validate_entry(lit, rec)
        entries[lit] = rec

    doc = {
        "schemaVersion": 1,
        "built": "deterministic — no clock, no rng",
        "pool": "share_alike",
        "licence": "CC BY-SA 4.0",
        "licenceUrl": LICENCE_URL,
        "what": (
            "Strict allowlist of edition-specific KANJIDIC2 dictionary index locators, "
            "query codes (SKIP, Four-Corner, Spahn-Hadamitzky, De Roo), and structural "
            "integer metadata keyed by exact Unicode character_form (no NFC/NFKC folding). "
            "Contains zero keywords, mnemonics, glosses, readings, or prose."
        ),
        "allowlist": {
            "maxLocatorLength": MAX_LOCATOR_LEN,
            "locatorPatternsByField": {
                "dictionaryReferences": DR_PATTERNS,
                "queryCodes": QC_PATTERNS,
            },
            "normalization": "exact-unicode-character-form (no NFC/NFKC folding)",
            "dictionaryReferences": list(ALLOWED_DR_TYPES),
            "queryCodes": ["skip", "skipMisclassification", "sh_desc", "four_corner", "deroo"],
            "structural": {
                "grade": "null | int 1..10",
                "strokeCounts": "non-empty list of positive ints",
                "radicals": "closed object subset of {classical, nelson_c} with ints 1..214",
                "frequency": "null | positive int",
                "jlptLevel": "null | int 1..4",
            },
            "excluded": ["readingMeaning", "readings", "meanings", "nanori", "keywords", "mnemonics", "glosses", "prose", "radicalNames"],
        },
        "sources": [
            {
                "name": "KANJIDIC2",
                "url": "https://www.edrdg.org/",
                "licence": "CC BY-SA 4.0",
                "licenceUrl": EDRDG_LICENCE_URL,
                "attribution": (
                    "This file uses the KANJIDIC2 dictionary file, the property of the "
                    "Electronic Dictionary Research and Development Group (EDRDG), in conformance "
                    "with the Group's licence."
                ),
            },
            {
                "name": "SKIP — System of Kanji Indexing by Patterns",
                "author": "Jack Halpern",
                "url": "https://www.kanji.org/",
                "licence": "CC BY-SA 4.0",
                "licenceUrl": LICENCE_URL,
                "permissionUrl": SKIP_PERMISSION_URL,
                "permissionEffectiveDate": "2014-12-12",
                "permissionVerifiedDate": "2026-09-14",
                "attribution": (
                    "The SKIP (System of Kanji Indexing by Patterns) system for ordering kanji "
                    "was developed by Jack Halpern (Kanji Dictionary Publishing Society at "
                    "https://www.kanji.org/), and is used with his permission."
                ),
            },
            {
                "name": "jmdict-simplified JSON conversion",
                "url": "https://github.com/scriptin/jmdict-simplified",
                "attribution": "JSON conversion by the jmdict-simplified project (scriptin/jmdict-simplified).",
                "release": PIN["PINNED_TAG"],
                "asset": PIN["KANJIDIC_ASSET"],
                "assetUrl": PIN["asset_url"](PIN["KANJIDIC_ASSET"]),
                "sha256": PIN["PINNED_SHA256"][PIN["KANJIDIC_ASSET"]],
            },
        ],
        "provenance": {
            "release": PIN["PINNED_TAG"],
            "version": source["version"],
            "dictionaryDate": source["dictDate"],
            "databaseVersion": source["databaseVersion"],
            "pinFile": "prototypes/corridor/data/jmdict-pin.json",
        },
        "counts": {
            "entries": len(entries),
            "cjkCompatibilityFormsPreserved": compat_forms,
            "withDictionaryReferences": sum(1 for e in entries.values() if "dictionaryReferences" in e),
            "withQueryCodes": sum(1 for e in entries.values() if "queryCodes" in e),
            "dictionaryReferencesByType": dr_counts,
            "queryCodesByType": qc_counts,
        },
        "entries": entries,
    }
    return doc


def validate_doc(doc: dict) -> dict:
    pin_doc = json.loads(JMDICT_PIN_PATH.read_text("utf-8"))
    if doc.get("pool") != "share_alike":
        raise ValueError(f"FAIL: pool={doc.get('pool')!r}")
    if doc.get("licence") != "CC BY-SA 4.0":
        raise ValueError(f"FAIL: licence={doc.get('licence')!r}")
    if doc.get("provenance", {}).get("release") != pin_doc["release"]:
        raise ValueError("FAIL: release does not match data/jmdict-pin.json")
    patterns_meta = (doc.get("allowlist") or {}).get("locatorPatternsByField") or {}
    if patterns_meta.get("dictionaryReferences") != DR_PATTERNS or patterns_meta.get("queryCodes") != QC_PATTERNS:
        raise ValueError("FAIL: allowlist.locatorPatternsByField differs from strict builder patterns")
    sources = doc.get("sources") or []
    if not any("edrdg.org" in (s.get("licenceUrl") or "") for s in sources):
        raise ValueError("FAIL: missing EDRDG CC BY-SA attribution")
    if not any("kanji.org" in (s.get("url") or "") and s.get("author") == "Jack Halpern" for s in sources):
        raise ValueError("FAIL: missing SKIP CC BY-SA + Jack Halpern attribution")

    entries = doc.get("entries") or {}
    if not isinstance(entries, dict) or len(entries) != 10384:
        raise ValueError(f"FAIL: expected 10384 entries, got {len(entries) if isinstance(entries, dict) else type(entries).__name__}")

    compat_count = 0
    for key, rec in entries.items():
        validate_entry(key, rec)
        if unicodedata.normalize("NFC", key) != key or unicodedata.normalize("NFKC", key) != key:
            compat_count += 1

    if compat_count != 36:
        raise ValueError(f"FAIL: expected 36 preserved CJK compatibility forms, found {compat_count}")

    # Reconcile 100% with kkld.json (all 2,904 entries, 0 mismatches)
    kkld = json.loads(KKLD_PATH.read_text("utf-8"))
    kkld_entries = kkld["entries"]
    idx_kkld = {}
    for key, rec in entries.items():
        dr = rec.get("dictionaryReferences") or {}
        pair = {}
        if "halpern_kkld_2ed" in dr:
            pair["ed2013"] = int(dr["halpern_kkld_2ed"])
        if "halpern_kkld" in dr:
            pair["ed1999"] = int(dr["halpern_kkld"])
        if pair:
            idx_kkld[key] = pair
    if idx_kkld != kkld_entries:
        raise ValueError(
            f"FAIL: KKLD reconciliation mismatch (kanji-indexes={len(idx_kkld)}, kkld.json={len(kkld_entries)})"
        )

    # Reconcile 100% with skip.json (all 10,384 SKIP entries)
    skip_doc = json.loads(SKIP_PATH.read_text("utf-8"))
    norm_skip = lambda c: "-".join(str(int(p)) for p in c.split("-"))
    if len(skip_doc["entries"]) != len(entries):
        raise ValueError(f"FAIL: SKIP count mismatch ({len(skip_doc['entries'])} vs {len(entries)})")
    for se in skip_doc["entries"]:
        lit = se["literal"]
        qc = entries[lit].get("queryCodes") or {}
        got_canon = [norm_skip(c) for c in qc.get("skip", [])]
        got_alt = [{"code": norm_skip(a["code"]), "misclass": a["misclass"]} for a in qc.get("skipMisclassification", [])]
        if got_canon != se["canonical"] or got_alt != se["alternatives"]:
            raise ValueError(f"FAIL: SKIP reconciliation mismatch on {lit}")

    return {
        "entries": len(entries),
        "compatForms": compat_count,
        "kkldReconciled": len(kkld_entries),
        "skipReconciled": len(skip_doc["entries"]),
    }


def encode(doc: dict) -> bytes:
    return (json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, help="Pinned hash-verified kanjidic2-en-3.6.2+20260803141815.json.zip")
    parser.add_argument("--output", type=Path, default=OUT_PATH)
    parser.add_argument("--check", action="store_true", help="Verify committed kanji-indexes.json deterministically.")
    args = parser.parse_args()

    try:
        if args.archive is not None:
            if not args.archive.exists():
                parser.error(f"Archive not found: {args.archive}")
            doc = build(read_archive(args.archive))
            reconciliation = validate_doc(doc)
            encoded = encode(doc)
            if b"/Users/" in encoded or b"/home/" in encoded:
                raise ValueError("FAIL: machine-absolute path leaked into kanji-indexes.json")
            if args.check:
                if not args.output.exists() or args.output.read_bytes() != encoded:
                    raise ValueError(f"FAIL: {args.output} differs from deterministic archive build")
            else:
                args.output.parent.mkdir(parents=True, exist_ok=True)
                args.output.write_bytes(encoded)
        else:
            if not args.check:
                parser.error("--archive is required to build kanji-indexes.json (or pass --check to verify committed file)")
            if not args.output.exists():
                raise ValueError(f"FAIL: {args.output} does not exist")
            raw = args.output.read_bytes()
            doc = json.loads(raw.decode("utf-8"))
            reconciliation = validate_doc(doc)
            encoded = encode(doc)
            if raw != encoded:
                raise ValueError(f"FAIL: {args.output} is not canonically serialized")
            if b"/Users/" in raw or b"/home/" in raw:
                raise ValueError("FAIL: machine-absolute path leaked into kanji-indexes.json")
    except ValueError as err:
        raise SystemExit(str(err))

    print(
        json.dumps(
            {
                "output": str(args.output.relative_to(REPO)) if args.output.is_relative_to(REPO) else str(args.output),
                "bytes": len(encoded),
                "sha256": hashlib.sha256(encoded).hexdigest(),
                "check": args.check,
                "archiveVerified": args.archive is not None,
                "reconciliation": reconciliation,
                "counts": doc["counts"],
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
