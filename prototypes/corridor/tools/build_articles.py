"""Phase 1 batch command — rights-clean text in, corridor article JSON out.

The gate the KAIRO build brief names first: every article on the shelf flows
through THIS command. Input is a committed, provenance-carrying text; output
is one JSON file per article (tokens + furigana + level signals + the base
forms the reader's dictionary links resolve against) plus a light shelf
index the corridor boots from. Articles load lazily per file — the shelf
scales by adding data, not app code.

Sources (all in-repo, nothing fetched):

  corpus/samples/wikinews/sample.jsonl     ja.wikinews (CC BY 2.5)     full text
  corpus/samples/aozora/sample.jsonl       青空文庫 clean (PD)          full text
  corpus/samples/yasashii/sample.jsonl     ISA glossary (source ruby)   full text
  prototypes/bunki-sites-v11/app/lib/reading-catalog.ts
                                           8 parked v11 texts: 5 Bunki
                                           originals (pool: original) and
                                           3 public-domain classics

Level signals (stored separately, never averaged — the #42 law):

  jreadability      computed live on the exact text shown (formula only).
  jlpt_lexicon      computed live on the exact text shown: content-token
                    coverage + band vector against the 6,687-word JLPT-tagged
                    lexicon already shipped by the corridor
                    (prototypes/drift/data/wbig.json — open-anki-jlpt-decks
                    lineage; glosses JMdict CC BY-SA). Substrate is named in
                    the signal; it is NOT official JLPT and is never
                    presented as such.
  lexical_coverage  the NINJAL 国語研教育基本語彙 pair from corpus.grading —
  + tmr             computed when the pinned substrate is available to the
                    build environment. This environment's egress policy
                    blocks mmsrv.ninjal.ac.jp, so when the download fails
                    the pair is recorded as unavailable WITH the reason, and
                    the UI shows the absence instead of a stale number.
                    Signals shown are always true of the text displayed.

Usage:
  python build_articles.py               # build the full shelf
  python build_articles.py --out DIR     # elsewhere (tests)
  python build_articles.py --allow-drop  # let the rebuild lose rows no source here re-collects
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import build_corridor as bc  # noqa: E402  (tokeniser + furigana + sample loaders)
from reading_facets import attach_reading_facets  # noqa: E402

REPO = bc.REPO
CORRIDOR = bc.CORRIDOR

JLPT_SUBSTRATE = "open-anki-jlpt-decks/wbig-6687"
NINJAL_UNAVAILABLE_REASON = (
    "ninjal-kyoiku-kihon-goi substrate not present and not fetchable from the "
    "build environment (egress policy); run the build where "
    "mmsrv.ninjal.ac.jp is reachable to fill this pair in"
)
CURATED_ROW_FIELDS = ("titleEn", "titleEnSource", "picture", "accent", "editorialHeading")


# --------------------------------------------------------------------------
# The v11 catalog — extracted from the TS source of truth, never copied
# --------------------------------------------------------------------------
TEXT_CONST_RE = re.compile(r"^const (\w+) = `([\s\S]*?)`;$", re.M)
ENTRY_RE = re.compile(r"\{\s*id: \"([\s\S]*?)\n  \},", re.M)


def v11_catalog() -> list[dict]:
    src = (REPO / "prototypes/bunki-sites-v11/app/lib/reading-catalog.ts").read_text("utf-8")
    texts = {name: body for name, body in TEXT_CONST_RE.findall(src)}

    body_start = src.index("READING_CATALOG: readonly ReadingCatalogItem[] = [")
    body_end = src.index("] as const;", body_start)
    body = src[body_start:body_end]

    entries: list[dict] = []
    for block in re.findall(r"\{([\s\S]*?)\n  \}", body):
        fields = dict(re.findall(r"(\w+): \"([^\"]*)\",", block))
        m = re.search(r"text: (\w+),", block)
        if not m or m.group(1) not in texts:
            raise SystemExit(f"v11 catalog entry without a resolvable text: {block[:80]}")
        fields["text"] = texts[m.group(1)].strip()
        fields["real"] = "real: true" in block
        fields["generated"] = "generated: true" in block
        entries.append(fields)
    if len(entries) != 8:
        raise SystemExit(f"expected the 8 parked v11 texts, found {len(entries)}")
    return entries


# --------------------------------------------------------------------------
# The JLPT lexical signal — live, in-repo substrate, computed on shown text
# --------------------------------------------------------------------------
def load_jlpt_lexicon() -> tuple[dict, dict]:
    wbig = json.loads((REPO / "prototypes/drift/data/wbig.json").read_text("utf-8"))
    ortho: dict[str, int] = {}
    kana: dict[str, int] = {}
    for word, reading, _gloss, level in wbig:
        if not isinstance(level, int):
            continue
        # duplicate listings keep the easiest (highest-N) tag — deterministic
        if level > ortho.get(word, 0):
            ortho[word] = level
        if bc.is_kana(word):
            k = bc.kata_to_hira(word)
            if level > kana.get(k, 0):
                kana[k] = level
        # the deck writes many everyday words in their dictionary orthography
        # (為る, 在る, 居る, 沢山) while the tokenizer's base form is the kana
        # the text actually uses (する, ある, いる, たくさん). A kana-written
        # token IS the deck's word, so the kana map must index the deck's
        # readings too — without this, the most common verbs of the language
        # count as "beyond JLPT" and the coverage signal flatlines near 0.5
        # on every card (R3-E; hunt lens reader-experience, round 2).
        if reading:
            k = bc.kata_to_hira(str(reading))
            if level > kana.get(k, 0):
                kana[k] = level
    return ortho, kana


def jlpt_signal(tokens: list[dict], ortho: dict, kana: dict) -> dict:
    """Coverage + band vector over content tokens, base-form matching only.
    A kana-WRITTEN base form may match a deck entry by reading (the word on
    the page is the kana word itself); reading-only matches for kanji-written
    tokens are NOT attempted — the same homophone conservatism as the NINJAL
    matcher."""
    content = [t for t in tokens if t["c"]]
    if not content:
        return {
            "coverage": None,
            "band_vector": {},
            "substrate": JLPT_SUBSTRATE,
            "n_content_tokens": 0,
        }
    bands = {"n5": 0, "n4": 0, "n3": 0, "n2": 0, "n1": 0, "oov": 0}
    for t in content:
        base = t["b"]
        level = ortho.get(base)
        if level is None and bc.is_kana(base):
            level = kana.get(bc.kata_to_hira(base))
        bands[f"n{level}" if level else "oov"] += 1
    n = len(content)
    vector = {k: v / n for k, v in bands.items()}
    return {
        "coverage": 1.0 - vector["oov"],
        "band_vector": vector,
        "substrate": JLPT_SUBSTRATE,
        "n_content_tokens": n,
    }


# --------------------------------------------------------------------------
# Grading — everything computable here, absence recorded with its reason
# --------------------------------------------------------------------------
def grade_article(text: str, tokens: list[dict], tagger, jlpt_maps) -> dict:
    from corpus.grading.jread import jread_signal

    try:
        from corpus.grading.grade import grade

        grading = grade(text, tagger=tagger)
    except Exception as err:  # substrate unreachable — record, never fake
        grading = {
            "signals": {"jreadability": jread_signal(text, tagger=tagger)},
            "disagreement": {
                "flag": False,
                "detail": {
                    "reason": "fewer than two ordinal-capable signals in this build",
                },
            },
            "unavailable": {
                "lexical_coverage": NINJAL_UNAVAILABLE_REASON,
                "tmr": NINJAL_UNAVAILABLE_REASON,
                "error": f"{type(err).__name__}",
            },
        }
    grading["signals"]["jlpt_lexicon"] = jlpt_signal(tokens, *jlpt_maps)
    return grading


# --------------------------------------------------------------------------
# Article assembly
# --------------------------------------------------------------------------
def slugify(article_id: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_-]", "-", article_id)
    if not slug or slug.strip("-") == "":
        raise SystemExit(f"unusable article id: {article_id!r}")
    return slug


def tokenise_paragraphs(text: str, tagger, ruby_markup: str | None = None) -> tuple[list[dict], list[int]]:
    """Tokenise paragraph by paragraph; return (tokens, paragraph starts)."""
    tokens: list[dict] = []
    para_starts: list[int] = []
    source = ruby_markup if ruby_markup is not None else text
    paragraphs = [p for p in re.split(r"\n+", source) if p.strip()]
    for para in paragraphs:
        if tokens:
            para_starts.append(len(tokens))
        if ruby_markup is not None:
            tokens.extend(bc.tokenise_ruby_markup(para.strip(), tagger))
        else:
            tokens.extend(bc.tokenise(para.strip(), tagger))
    return tokens, para_starts


def collect_articles() -> list[dict]:
    """Every shelf article, full text, provenance carried on the record."""
    articles: list[dict] = []

    for rec in bc.read_jsonl(REPO / "corpus/samples/wikinews/sample.jsonl"):
        articles.append(
            {
                "id": rec["id"],
                "title": rec["title"],
                "text": rec["text"].replace("\r\n", "\n").strip(),
                "source": "ja.wikinews",
                "sourceLabel": "ウィキニュース",
                "pool": "proprietary_safe",
                "licence": "CC BY 2.5",
                "attribution": "ja.wikinews contributors, CC BY 2.5",
                "url": rec.get("meta", {}).get("url", ""),
                "date": rec.get("meta", {}).get("date", ""),
                "rubySource": "tokenizer",
            }
        )

    for rec in bc.read_jsonl(REPO / "corpus/samples/aozora/sample.jsonl"):
        meta = rec.get("meta", {})
        articles.append(
            {
                "id": rec["id"],
                "title": rec["title"],
                "text": rec["text"].replace("\r\n", "\n").strip(),
                "source": "aozorabunko-clean",
                "sourceLabel": f"青空文庫 · {meta.get('author', '')}",
                "pool": "proprietary_safe",
                "licence": "PD (著作権フラグ なし) · 新字新仮名",
                "attribution": f"青空文庫 {meta.get('author', '')}「{rec['title']}」",
                "url": meta.get("card_url", ""),
                # first_published may be an honest null — never serialize the
                # word "None" onto a learner-facing card (R3-E)
                "date": str(meta.get("first_published") or ""),
                "rubySource": "tokenizer",
            }
        )

    for rec in bc.read_jsonl(REPO / "corpus/samples/yasashii/sample.jsonl"):
        meta = rec.get("meta", {})
        articles.append(
            {
                "id": rec["id"],
                "title": rec["title"],
                "text": bc.strip_ruby(rec["text"]),
                "rubyMarkup": rec["text"],
                "headwordRuby": meta.get("headword_ruby", ""),
                "source": "isa-yasashii-glossary",
                "sourceLabel": "やさしい日本語 用語集",
                "pool": "proprietary_safe",
                # the RENKAN E3 relabel and the Pages provenance gate both hold:
                # the licence names its open rights question (OD-24), and the
                # per-item url is the 別冊 PDF every row was parsed from
                "licence": "利用条件 未検証 — 出入国在留管理庁 用語集",
                "attribution": "出入国在留管理庁「やさしい日本語」用語集",
                "url": "https://www.moj.go.jp/isa/content/930006077.pdf",
                "date": "",
                "rubySource": "markup",
            }
        )

    lane_label = {
        "graded": "段階別読み物",
        "essay": "随筆",
        "primary": "一次資料",
        "literature": "古典",
        "historical": "歴史",
    }
    for entry in v11_catalog():
        original = entry["generated"]
        articles.append(
            {
                "id": entry["id"],
                "title": entry["title"],
                "text": entry["text"],
                # the three PD classics cite the dedicated historical registry
                # record (rights-gate consistency: pool must match the registry)
                "source": "bunki-v11-reading-catalog" if original else "bunki-v11-historical",
                "sourceLabel": lane_label.get(entry["lane"], "読み物") + (" · Bunki" if original else f" · {entry['sourceName']}"),
                "pool": "original" if original else "proprietary_safe",
                "licence": "Bunki original" if original else "PD + Bunki原作の解説",
                "attribution": (
                    "Bunki original text"
                    if original
                    else f"{entry['sourceName']} (public domain); framing text Bunki original"
                ),
                "url": entry.get("url", ""),
                "date": "",
                "rubySource": "tokenizer",
                "authorLevel": entry.get("level", ""),
                "lane": entry.get("lane", ""),
            }
        )

    seen: set[str] = set()
    for a in articles:
        a["file"] = slugify(a["id"]) + ".json"
        if a["file"] in seen:
            raise SystemExit(f"article file collision: {a['file']}")
        seen.add(a["file"])
    return articles


SOURCES = {
    "proprietary_safe": [
        {"name": "ja.wikinews", "licence": "CC BY 2.5", "attribution": "ja.wikinews contributors, CC BY 2.5", "url": "https://ja.wikinews.org/"},
        {"name": "aozorabunko-clean", "licence": "PD (著作権フラグ なし)", "attribution": "青空文庫", "url": "https://www.aozora.gr.jp/"},
        {"name": "isa-yasashii-glossary", "licence": "利用条件 未検証（要確認）", "attribution": "出入国在留管理庁", "url": "https://www.moj.go.jp/isa/"},
        {"name": "ninjal-kyoiku-kihon-goi", "licence": "CC BY 4.0", "attribution": "国立国語研究所『教育基本語彙の基本的研究―増補改訂版―』(2009)", "url": "https://mmsrv.ninjal.ac.jp/brfvep/"},
        {"name": "snow-t15-t23", "licence": "CC BY 4.0", "attribution": "SNOW T15・T23 やさしい日本語コーパス（長岡技術科学大学 山本研究室）", "url": "https://www.jnlp.org/GengoHouse/snow/t15"},
        {"name": "tanaka-corpus", "licence": "CC BY 2.0 FR", "attribution": "Tanaka Corpus / Tatoeba Project（EDRDG examples.utf）", "url": "https://www.edrdg.org/wiki/index.php/Tanaka_Corpus"},
        {"name": "bunki-v11-historical", "licence": "PD", "attribution": "五箇条の御誓文 · 方丈記 · 徒然草（原文はパブリックドメイン、解説はBunkiオリジナル）", "url": ""},
    ],
    "share_alike": [
        {"name": "open-anki-jlpt-decks (via drift wbig)", "licence": "CC BY-SA 4.0 (JMdict lineage glosses)", "attribution": "JLPT level tags: open-anki-jlpt-decks; glosses: JMdict/EDICT (EDRDG)", "url": "https://www.edrdg.org/"},
    ],
    "original": [
        {"name": "bunki-v11-reading-catalog", "licence": "Bunki original", "attribution": "Bunki original graded texts and essays", "url": ""},
        {"name": "bunki-original-reading-catalog", "licence": "Bunki original", "attribution": "Bunki original text", "url": ""},
    ],
}


def collect_archive() -> list[dict]:
    """The wikinews archive tranche — curated by corpus.sources.wikinews.curate,
    committed at corpus/datasets/wikinews/archive.jsonl. Same record grammar as
    the shelf; bodies land under articles/archive/ so the curated shelf index
    is never touched."""
    articles: list[dict] = []
    for rec in bc.read_jsonl(REPO / "corpus/datasets/wikinews/archive.jsonl"):
        meta = rec.get("meta", {})
        articles.append(
            {
                "id": rec["id"],
                "title": rec["title"],
                "text": rec["text"].replace("\r\n", "\n").strip(),
                "source": "ja.wikinews",
                "sourceLabel": "ウィキニュース",
                "pool": "proprietary_safe",
                "licence": "CC BY 2.5",
                "attribution": "ja.wikinews contributors, CC BY 2.5",
                "url": meta.get("url", ""),
                "date": meta.get("date", ""),
                "rubySource": "tokenizer",
            }
        )
    seen: set[str] = set()
    for a in articles:
        a["file"] = "archive/" + slugify(a["id"]) + ".json"
        if a["file"] in seen:
            raise SystemExit(f"archive file collision: {a['file']}")
        seen.add(a["file"])
    return articles


def build_archive(out: Path) -> int:
    """Mint the archive: full bodies (tokens + grading) under articles/archive/,
    plus a LIGHT index — no token data, and only the two signals the shelf row
    needs (jreadability + jlpt-lexicon coverage); the full grading rides in the
    body it describes. The curated shelf's index.json is not read or written."""
    from corpus.grading._mecab import get_tagger

    tagger = get_tagger()
    jlpt_maps = load_jlpt_lexicon()
    articles = collect_archive()
    print(f"· {len(articles)} archive articles through the pipeline")
    (out / "archive").mkdir(parents=True, exist_ok=True)

    index_rows: list[dict] = []
    for n, a in enumerate(articles, 1):
        tokens, para_starts = tokenise_paragraphs(a["text"], tagger)
        grading = grade_article(a["text"], tokens, tagger, jlpt_maps)
        record = dict(a)
        record["tokens"] = tokens
        record["paras"] = para_starts
        record["grading"] = grading
        record["truncated"] = False
        (out / a["file"]).write_text(
            json.dumps(record, ensure_ascii=False, separators=(",", ":")), "utf-8"
        )

        row = {k: v for k, v in a.items() if k != "text"}
        row["chars"] = len(a["text"])
        row["snippet"] = a["text"].replace("\n", " ")[:64]
        jl = grading["signals"]["jlpt_lexicon"]
        row["grading"] = {
            "signals": {
                "jreadability": grading["signals"]["jreadability"],
                "jlpt_lexicon": {"coverage": jl["coverage"], "substrate": jl.get("substrate")},
            }
        }
        row["truncated"] = False
        index_rows.append(row)
        if n % 100 == 0:
            print(f"    …{n}/{len(articles)}")

    index = {
        "law": "three signals, never averaged; disagreement surfaced, never resolved; every signal true of the text displayed",
        "note": "light rows — full grading lives in each body under archive/",
        "articles": index_rows,
    }
    (out / "archive-index.json").write_text(
        json.dumps(index, ensure_ascii=False, separators=(",", ":")), "utf-8"
    )
    print(f"· archive index: {len(index_rows)} articles")
    return 0


def lay_readings(body: dict, name: str) -> int:
    """Lay the committed reading-override lexicon on a body's committed tokens,
    paragraph by paragraph; says how many tokens changed."""
    old = body["tokens"]
    edges = [0, *body["paras"], len(old)]
    fresh: list[dict] = []
    for start, end in zip(edges, edges[1:]):
        fresh.extend(bc.apply_reading_overrides([dict(tok) for tok in old[start:end]]))
    kept = [{k: v for k, v in tok.items() if k not in ("r", "f", "rs")} for tok in old]
    if [{k: v for k, v in tok.items() if k not in ("r", "f", "rs")} for tok in fresh] != kept:
        raise SystemExit(f"{name}: more than readings would change; refusing to write")
    body["tokens"] = fresh
    return sum(a != b for a, b in zip(fresh, old))


def remint_readings(out: Path) -> int:
    """Re-mint ONLY token readings for the curated shelf (RENKAN R3-A) and for
    the waiting pieces beside it.

    The committed reading-override lexicon is laid on the tokens as they are
    committed, paragraph by paragraph. The text is not cut again, so neither a
    newer tokenizer nor a segment entry added since a body was minted can stop
    this pass or slip into it. Only readings change, and only where the lexicon
    speaks (rs:"lexicon"); text, split, bases, POS, content flags, paragraph
    starts, grading and index rows keep their bytes. Deterministic and
    idempotent; articles with source ruby (rubySource:"markup") are never
    touched.
    """
    index = json.loads((out / "index.json").read_text("utf-8"))
    reminted = 0
    for row in index["articles"]:
        if str(row.get("file", "")).startswith("archive/"):
            continue
        if row.get("rubySource") != "tokenizer":
            continue
        path = out / row["file"]
        body = json.loads(path.read_text("utf-8"))
        changed = lay_readings(body, row["id"])
        if not changed:
            continue
        path.write_text(json.dumps(body, ensure_ascii=False, separators=(",", ":")), "utf-8")
        reminted += 1
        print(f"    {row['id']:>34}  {changed} token readings re-minted")
    print(f"· readings re-mint: {reminted} articles touched, bodies otherwise byte-stable")
    remint_waiting(out / "library-candidates")
    return 0


def remint_waiting(folder: Path) -> None:
    """The same pass over the waiting pieces. Their set pins the bytes of every
    body, so a body must be the one its pin names, and the pin follows it. The
    set's own test pins the index in turn (tools/verify-licence-pools.test.mjs)."""
    path = folder / "index.json"
    if not path.exists():
        return
    listed = path.read_text("utf-8")
    index = json.loads(listed)
    reminted = 0
    for row in index["candidateRows"]:
        raw = (folder / row["file"]).read_bytes()
        pin = index["bodies"][row["file"]]
        if hashlib.sha256(raw).hexdigest() != pin["sha256"]:
            raise SystemExit(f"{row['id']}: not the body its set pins; refusing to write")
        body = json.loads(raw)
        if body.get("rubySource") != "tokenizer":
            continue
        changed = lay_readings(body, row["id"])
        if not changed:
            continue
        fresh = json.dumps(body, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode()
        was = f'"bytes": {pin["bytes"]},\n   "sha256": "{pin["sha256"]}"'
        if listed.count(was) != 1:
            raise SystemExit(f"{row['id']}: its pin is not in the set once; refusing to write")
        now = f'"bytes": {len(fresh)},\n   "sha256": "{hashlib.sha256(fresh).hexdigest()}"'
        listed = listed.replace(was, now)
        (folder / row["file"]).write_bytes(fresh)
        reminted += 1
        print(f"    {row['id']:>34}  {changed} token readings re-minted")
    path.write_text(listed, "utf-8")
    print(f"· readings re-mint: {reminted} waiting pieces touched, each pin follows its body")


def regrade_jlpt(out: Path) -> int:
    """Recompute ONLY grading.signals.jlpt_lexicon on every committed article
    body (curated shelf + archive) from the tokens already on disk, and carry
    the fresh signal into the two indexes. Nothing else is re-minted: tokens,
    furigana, jreadability and the NINJAL pair (which this environment cannot
    regenerate) ride through untouched. Also normalizes any stringified-None
    date to an honest absence while each record is open (R3-E)."""
    jlpt_maps = load_jlpt_lexicon()

    def fix_date(record: dict) -> bool:
        if record.get("date") == "None":
            record["date"] = ""
            return True
        return False

    def regrade_body(path: Path) -> dict:
        body = json.loads(path.read_text("utf-8"))
        body["grading"]["signals"]["jlpt_lexicon"] = jlpt_signal(body["tokens"], *jlpt_maps)
        fix_date(body)
        path.write_text(json.dumps(body, ensure_ascii=False, separators=(",", ":")), "utf-8")
        return body

    index_path = out / "index.json"
    index = json.loads(index_path.read_text("utf-8"))
    dates_fixed = 0
    for row in index["articles"]:
        body = regrade_body(out / row["file"])
        # the curated row carries the FULL grading — keep it byte-identical
        # to the body it summarizes
        row["grading"] = body["grading"]
        if fix_date(row):
            dates_fixed += 1
    attach_reading_facets(index, out)
    index_path.write_text(json.dumps(index, ensure_ascii=False, indent=1), "utf-8")
    print(f"· regraded jlpt_lexicon on {len(index['articles'])} curated articles" + (f" · {dates_fixed} stringified-None date(s) cleared" if dates_fixed else ""))

    archive_index_path = out / "archive-index.json"
    if archive_index_path.exists():
        archive_index = json.loads(archive_index_path.read_text("utf-8"))
        listed = set()
        for row in archive_index["articles"]:
            listed.add(row["file"])
            body = regrade_body(out / row["file"])
            jl = body["grading"]["signals"]["jlpt_lexicon"]
            row["grading"]["signals"]["jlpt_lexicon"] = {
                "coverage": jl["coverage"],
                "substrate": jl.get("substrate"),
            }
            fix_date(row)
        archive_index_path.write_text(
            json.dumps(archive_index, ensure_ascii=False, separators=(",", ":")), "utf-8"
        )
        # bodies preserved through a shelf promotion sit on disk unlisted —
        # keep them coherent with the same live matcher
        curated_files = {row["file"] for row in index["articles"]}
        unlisted = [
            p
            for p in sorted((out / "archive").glob("*.json"))
            if f"archive/{p.name}" not in listed and f"archive/{p.name}" not in curated_files
        ]
        for path in unlisted:
            regrade_body(path)
        print(
            f"· regraded jlpt_lexicon on {len(archive_index['articles'])} archive articles"
            + (f" + {len(unlisted)} unlisted preserved bodies" if unlisted else "")
        )
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(CORRIDOR / "data" / "articles"))
    ap.add_argument(
        "--archive",
        action="store_true",
        help="mint the wikinews archive tranche (articles/archive/ + archive-index.json) instead of the curated shelf",
    )
    ap.add_argument(
        "--remint-readings",
        action="store_true",
        help="re-mint ONLY token readings for curated tokenizer-ruby articles (reading-override lexicon pass); text, splits, grading and index rows stay untouched",
    )
    ap.add_argument(
        "--regrade-jlpt",
        action="store_true",
        help="recompute only the jlpt_lexicon signal on every committed body + index row from the tokens already on disk",
    )
    ap.add_argument(
        "--allow-drop",
        action="store_true",
        help="write the index even though it loses rows the current index.json holds that no source here re-collects",
    )
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    if args.remint_readings:
        return remint_readings(out)

    if args.regrade_jlpt:
        return regrade_jlpt(out)
    if args.archive:
        return build_archive(out)

    from corpus.grading._mecab import get_tagger

    tagger = get_tagger()
    jlpt_maps = load_jlpt_lexicon()

    articles = collect_articles()
    print(f"· {len(articles)} articles through the pipeline")

    # other writers (feed_fresh, the WP9b builder, the native readings) add
    # rows to the same index; a rebuild that cannot re-collect them must not
    # silently take them, their pictures and their titles off the shelf
    previous = out / "index.json"
    previous_rows = json.loads(previous.read_text("utf-8"))["articles"] if previous.exists() else []
    collected = {a["id"] for a in articles}
    dropped = [row["id"] for row in previous_rows if row["id"] not in collected]
    if dropped and not args.allow_drop:
        raise SystemExit(
            f"refusing to rewrite {previous}: no source here re-collects {len(dropped)} of its rows, "
            f"so the rebuild would drop them — {', '.join(dropped)}. "
            "Pass --allow-drop to write the index without them."
        )

    # no source carries the authored English titles or the drawn pictures —
    # a rebuilt row keeps them from the index it replaces
    curated = {
        row["id"]: {k: row[k] for k in CURATED_ROW_FIELDS if k in row}
        for row in previous_rows
    }

    ninjal_live = 0
    index_rows: list[dict] = []
    for a in articles:
        markup = a.pop("rubyMarkup", None)
        tokens, para_starts = tokenise_paragraphs(a["text"], tagger, ruby_markup=markup)
        grading = grade_article(a["text"], tokens, tagger, jlpt_maps)
        if "lexical_coverage" in grading["signals"]:
            ninjal_live += 1

        seeds: list[str] = []
        for t in tokens:
            if t["c"] and len(t["s"]) > 1 and t["b"] not in seeds:
                seeds.append(t["b"])
            if len(seeds) >= 6:
                break

        record = dict(a)
        record["tokens"] = tokens
        record["paras"] = para_starts
        record["grading"] = grading
        record["truncated"] = False
        (out / a["file"]).write_text(
            json.dumps(record, ensure_ascii=False, separators=(",", ":")), "utf-8"
        )

        row = {k: v for k, v in a.items() if k != "text"}
        row["chars"] = len(a["text"])
        row["snippet"] = a["text"].replace("\n", " ")[:64]
        row["grading"] = grading
        row["seeds"] = seeds
        row["truncated"] = False
        row.update(curated.get(a["id"], {}))
        index_rows.append(row)

        jr = grading["signals"]["jreadability"]
        jl = grading["signals"]["jlpt_lexicon"]
        print(
            f"    {a['id']:>28}  {len(a['text']):>5}字  jread={jr['score']:.2f} ({jr['band']})  "
            f"jlpt-cov={jl['coverage'] * 100 if jl['coverage'] is not None else 0:.1f}%  "
            f"ninjal={'live' if 'lexical_coverage' in grading['signals'] else 'unavailable'}"
        )

    index = {
        "law": "three signals, never averaged; disagreement surfaced, never resolved; every signal true of the text displayed",
        "ninjalLive": ninjal_live,
        "sources": SOURCES,
        "articles": index_rows,
    }
    attach_reading_facets(index, out)
    (out / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1), "utf-8")
    print(f"· index: {len(index_rows)} articles, ninjal live on {ninjal_live}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
