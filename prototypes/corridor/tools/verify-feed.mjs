/**
 * 連環 R2-D — the feed gate. Data-level, deterministic, no browser.
 *
 * Refutes, or fails to refute, the feed loop's claims on the committed bytes:
 *   · every minted candidate passes the full article schema (tokens, paras,
 *     grading signals, licence, pool, titleEn + provenance, review, addedAt),
 *     and its index row tells the same story as its body;
 *   · the two licence pools stay separated — NC/ND never enters, share_alike
 *     never becomes an article pool;
 *   · the review queue is schema-valid, covers every feed row on the shelf,
 *     and NOTHING self-approves: 検収前 lifts only through a queue decision;
 *   · promoted stock left the archive artifacts (no double listing) and the
 *     LINK-SAFE cleanliness gate held (the wikinews-1483 lesson);
 *   · the curation report proposes, never performs: every pending cull
 *     proposal still has its artifacts in place;
 *   · the published site's manifest pins every live candidate's index/body bytes;
 *   · every feed_fresh.py reading (queue kind "fresh") is minted in the full
 *     schema, dated, attributed and linked, carries the pool its source
 *     licence requires (CC BY-SA → share_alike, PDL1.0/CC BY → proprietary_safe),
 *     matches the fetched text staged in corpus/datasets/fresh/items.jsonl,
 *     wears its authored English title, and stays 検収前 until decided;
 *   · every N3 adaptation (id "adapt-n3:<source>") is exactly the authored text
 *     in docs/content/feed-fresh-adaptations.json, says 書き換え in its label and
 *     attribution, and keeps its source's licence, pool, URL and date;
 *   · (N, 2026-10-17) every article written or chosen for the shelf by hand (queue
 *     kind "original") stands on the shelf in the full schema, its title checked,
 *     its review state in the row's authoring block and never on the learner's
 *     page (no review value, no 検収前); every cull that acted on the shelf
 *     (where "shelf", decided) took the row off the shelf, out of the archive and
 *     its body with it — and the shelf census counts both.
 *   · (N2, 2026-10-17) a real text chosen for the shelf by hand takes its source family's own queue kind — "aozora",
 *     "gv" (Global Voices, CC BY 3.0), "mext" or "govonline" (PDL1.0) — and is held to the original's checks plus its
 *     family's credit and licence: the publisher and the licence with its URL in the attribution the reader shows (the
 *     footer links it to the page), the PDL's 加工して作成 statement, and for Global Voices the page URL in the
 *     attribution and the changes made to the text (CC BY
 *     requires it), every declared spelling swap ("X → Y") applied to the body and never left undone.
 *
 * Usage:
 *   node tools/verify-feed.mjs [--report FILE]
 */

import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import { resolveCorridorEvidence, resolveCorridorSite } from '../../../scripts/resolve-corridor-site.mjs';

/** Separate unadmitted import contract. It cannot turn the existing deletion-cull
 * disposition into hiding or authorize a share-alike row on the live shelf. */
function libraryCandidateProblems(row, body, sourceRow, { activate = false } = {}) {
  const problems = [];
  const sha = text => createHash('sha256').update(text).digest('hex');
  if (activate) problems.push('activation-held');
  if (row?.libraryCandidate?.schema !== 1 || row.libraryCandidate.admission !== 'pending' ||
      row.libraryCandidate.installable !== false || body?.libraryCandidate?.installable !== false) problems.push('candidate-scope');
  if (!sourceRow || row?.id !== sourceRow.id || body?.id !== row?.id) return [...problems, 'source-identity'];
  if (body.text !== sourceRow.admittedText.text || sha(body.text || '') !== sourceRow.admittedText.sha256 ||
      sourceRow.admittedText.sha256 !== sourceRow.sourceText.sha256 || sourceRow.admittedText.editMap.length !== 0) problems.push('held-text-changed');
  if (row.libraryCandidate?.sourceTextSha256 !== sourceRow.sourceText.sha256 ||
      row.libraryCandidate?.admittedTextSha256 !== sourceRow.admittedText.sha256) problems.push('text-pins');
  if (row.chars !== [...(body.text || '')].length || body.chars !== row.chars ||
      row.textMetrics?.charsUnit !== 'unicode-codepoint' || row.textMetrics?.utf16Length !== body.text?.length ||
      row.textMetrics?.readingAnchorUnit !== 'utf16' || row.textMetrics?.tokenPositionUnit !== 'token-index') problems.push('text-count-domain');
  if (!isDeepStrictEqual(row.textMetrics, body.textMetrics)) problems.push('body-metrics');
  // the source names its review evidence by full paths on the machine that made it; the shelf's record is the same one
  // with the home folder left out, and never holds a home folder itself
  const withoutHome = record => JSON.parse(JSON.stringify(record ?? null), (key, value) => (key === 'path' && typeof value === 'string'
    ? value.replace(/^\/(?:Users|home)\/[^/]+\/\.dharma\/(?:bunki\/)?/u, '') : value));
  if (row.authorLevel !== sourceRow.level.authorLevel || row.originalAuthorLevel !== sourceRow.level.originalLabel ||
      !isDeepStrictEqual(withoutHome(row.authorLevelProvenance), withoutHome(sourceRow.level)) ||
      /"\/(?:Users|home)\//u.test(JSON.stringify(row.authorLevelProvenance ?? null))) problems.push('ear-level-provenance');
  for (const key of ['title', 'titleEn', 'author', 'url', 'licence', 'attribution', 'date']) {
    if (row[key] !== sourceRow.candidate[key] || body[key] !== row[key]) problems.push('metadata-' + key);
  }
  const expectedPool = sourceRow.candidate.source === 'ja.wikipedia' ? 'share_alike' :
    sourceRow.candidate.source === 'bunki-original' ? 'original' : 'proprietary_safe';
  if (row.pool !== expectedPool || body.pool !== expectedPool || /(?:\bNC\b|\bND\b)/.test(row.licence || '')) problems.push('licence-pool');
  if (!isDeepStrictEqual(body.provenance, sourceRow.candidate)) problems.push('lost-source-provenance');
  if (!Array.isArray(body.tokens) || !body.tokens.length || !Array.isArray(body.paras) ||
      body.paras.some(n => !Number.isInteger(n) || n <= 0 || n >= body.tokens.length)) problems.push('tokens-paragraphs');
  const signals = body.grading?.signals;
  if (!Number.isFinite(signals?.jreadability?.score) || !signals?.jlpt_lexicon ||
      !isDeepStrictEqual(row.grading, body.grading) || !body.grading?.unavailable?.tmr) problems.push('computed-signals');
  if (sourceRow.admission?.humanApproval !== null || sourceRow.admission?.status !== 'pending' ||
      sourceRow.admission?.contentReviews?.length || sourceRow.admission?.titleReceipts?.length ||
      !isDeepStrictEqual(body.admission, sourceRow.admission)) problems.push('unkeyed-admission');
  return problems;
}

function verifyInactiveLibraryCandidate(root, repo) {
  const insist = (ok, why) => { if (!ok) throw new Error(why); };
  const sha = bytes => createHash('sha256').update(bytes).digest('hex');
  const read = path => JSON.parse(readFileSync(path, 'utf8'));
  insist(realpathSync(root) === resolve(root), 'candidate root is not canonical');
  const manifest = read(resolve(root, 'MANIFEST.json'));
  const seen = new Set();
  for (const row of manifest.files) {
    insist(typeof row.relativePath === 'string' && !row.relativePath.startsWith('/') &&
      row.relativePath.split('/').every(p => p && p !== '.' && p !== '..') && !seen.has(row.relativePath), 'unsafe candidate path');
    seen.add(row.relativePath);
    const path = resolve(root, row.relativePath);
    insist(realpathSync(path) === path && !lstatSync(path).isSymbolicLink(), 'candidate symlink');
    const bytes = readFileSync(path); insist(bytes.length === row.bytes && sha(bytes) === row.sha256, 'candidate hash mismatch');
  }
  const diskFiles = readdirSync(root, { recursive: true }).filter(path => lstatSync(resolve(root, path)).isFile());
  insist(diskFiles.length === seen.size + 1 && diskFiles.every(path => path === 'MANIFEST.json' || seen.has(path)), 'candidate extra/missing file');
  const candidate = read(resolve(root, 'candidate-index.json'));
  insist(candidate.kind === 'bunki-unadmitted-library-candidate' && candidate.installable === false &&
    candidate.johnSelection === null && candidate.proposedVisibility?.active === false && candidate.missingInputs.length > 0, 'candidate activation or omissions');
  const accepted = readFileSync(resolve(repo, 'prototypes/corridor/data/articles/index.json'));
  insist(readFileSync(resolve(root, 'inactive-index.json')).equals(accepted), 'inactive shelf differs');
  const original = JSON.parse(accepted);
  insist(isDeepStrictEqual(candidate.existingRows, original.articles), 'existing shelf rows changed');
  const rows = new Map(readFileSync(resolve(repo, 'docs/content/library-20261003.jsonl'), 'utf8').trim().split('\n').map(line => {
    const row = JSON.parse(line); return [row.id, row];
  }));
  insist(rows.size === 110 && new Set(candidate.sampleIds).size === candidate.sampleIds.length &&
    JSON.stringify(candidate.sampleIds) === JSON.stringify(candidate.candidateRows.map(row => row.id)), 'sample identity differs');
  for (const row of candidate.candidateRows) {
    insist(typeof row.file === 'string' && /^[A-Za-z0-9_-]+\.json$/.test(row.file), 'candidate body filename');
    insist(seen.has('candidate-bodies/' + row.file), 'unbound body');
    const problems = libraryCandidateProblems(row, read(resolve(root, 'candidate-bodies', row.file)), rows.get(row.id));
    insist(!problems.length, row.id + ': ' + problems.join(','));
  }
  insist(seen.size === candidate.candidateRows.length + 3, 'unexpected candidate output set');
  return { status: 'INACTIVE_CANDIDATE_CHECKED', rows: candidate.candidateRows.length, activation: false };
}

const libraryCandidateArg = process.argv.indexOf('--library-candidate');
if (libraryCandidateArg !== -1) {
  const root = process.argv[libraryCandidateArg + 1];
  if (!root) throw new Error('--library-candidate requires an external candidate directory');
  console.log(JSON.stringify(verifyInactiveLibraryCandidate(resolve(root), resolve(dirname(fileURLToPath(import.meta.url)), '../../..'))));
  process.exit(0);
}

const HERE = dirname(fileURLToPath(import.meta.url));
const CORRIDOR = resolveCorridorSite();
const REPO = resolve(HERE, '../../..');
const ARTICLES = resolve(CORRIDOR, 'data/articles');

const QUEUE_PATH = resolve(REPO, 'docs/content/feed-review-queue.json');
const TITLES_PATH = resolve(REPO, 'docs/content/feed-titles-en.json');
const FRESH_TITLES_PATH = resolve(REPO, 'docs/content/feed-fresh-titles-en.json');
const FRESH_DATASET = resolve(REPO, 'corpus/datasets/fresh/items.jsonl');
const FRESH_EVIDENCE_DIR = resolve(REPO, 'docs/build-evidence/renkan/feed-fresh');
const ADAPTATIONS_PATH = resolve(REPO, 'docs/content/feed-fresh-adaptations.json');
const REPORT_JSON = resolve(REPO, 'docs/content/feed-curation-report.json');
const RECOVERED_SOURCE = resolve(REPO, 'docs/content/bunki-originals-zoka-sanjin.jsonl');
const EVIDENCE_DIR = resolve(REPO, 'docs/build-evidence/renkan/feed');

const PRE_FEED_SHELF = 70; // the curated shelf the feed inherited (40 + recovered 30)
const TITLE_EN_SOURCE = 'renkan-ai-2026-08';
// N2 · the real texts chosen by hand take their source family's kind; each is counted beside the originals
const REAL_KINDS = ['aozora', 'gv', 'mext', 'govonline'];
const HAND_KINDS = new Set(['original', ...REAL_KINDS]);
const KINDS = new Set(['mint', 'cull', 'legacy', 'rights', 'fresh', ...HAND_KINDS]);
const DECISIONS = new Set(['pending', 'approved', 'rejected']);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const FORBIDDEN_LICENCE = /\bNC\b|\bND\b|Non-?Commercial|No-?Deriv/i;
const ARTICLE_POOLS = new Set(['proprietary_safe', 'original']);
const RESIDUAL_MARKERS = ['{{', '[[', '<ref', '}}', '</', 'style=', 'align=', '{|'];
const DROPPED_TEXT = [/知られる[はがも]、?/, /「」|『』|（）|\(\)/];

const argValue = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? resolve(process.argv[index + 1]) : fallback;
};
const reportPath = argValue('--report', resolve(resolveCorridorEvidence(), 'verify-feed-report.json'));

const results = [];
const failures = [];
function check(name, pass, detail = '') {
  const row = { name, pass: !!pass, detail: String(detail) };
  results.push(row);
  if (!pass) failures.push(row);
  console.log(`${pass ? ' ok ' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}
const fileSha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

// ---------------------------------------------------------------- load state
const index = readJson(resolve(ARTICLES, 'index.json'));
const archiveIndex = readJson(resolve(ARTICLES, 'archive-index.json'));
const queue = readJson(QUEUE_PATH);
const titles = readJson(TITLES_PATH);
const freshTitles = existsSync(FRESH_TITLES_PATH) ? readJson(FRESH_TITLES_PATH) : { titles: {} };
const adaptations = new Map(
  (existsSync(ADAPTATIONS_PATH) ? readJson(ADAPTATIONS_PATH).adaptations : []).map((row) => [`adapt-n3:${row.basedOn}`, row]),
);
const freshStaged = new Map(
  (existsSync(FRESH_DATASET) ? readFileSync(FRESH_DATASET, 'utf8').trim().split('\n').filter(Boolean) : [])
    .map((line) => JSON.parse(line))
    .map((row) => [row.id, row]),
);
const curation = readJson(REPORT_JSON);
const recoveredIds = readFileSync(RECOVERED_SOURCE, 'utf8')
  .trim()
  .split('\n')
  .filter(Boolean)
  .map((line) => JSON.parse(line).id);

const curated = index.articles.filter((row) => !String(row.file || '').startsWith('archive/'));
// who authored a shelf row's English title is data: the feed's titles maps
// and the recovered-originals list name the rows the feed wrote, whatever
// later provenance (a publisher headline, a cross-checked translation)
// replaced the authoring marker in titleEnSource
const feedAuthoredIds = new Set([...Object.keys(titles.titles ?? {}), ...Object.keys(freshTitles.titles ?? {}), ...recoveredIds]);
const feedAuthored = (row) => row.titleEnSource === TITLE_EN_SOURCE || feedAuthoredIds.has(row.id);
// the per-row provenance a titles file names wins over its authoring marker
const titleSourceFor = (map, id) => map.sources?.[id] ?? map.titleEnSource;
const curatedById = new Map(curated.map((row) => [row.id, row]));
const archiveIds = new Set(archiveIndex.articles.map((row) => row.id));

// ---------------------------------------------------------------- the queue
check('the review queue is a JSON array', Array.isArray(queue), `${queue.length} rows`);
const queueIds = new Set();
let queueShapeOk = true;
const shapeProblems = [];
for (const row of queue) {
  const problems = [];
  if (typeof row.id !== 'string' || !row.id) problems.push('id');
  if (queueIds.has(row.id)) problems.push('duplicate id');
  queueIds.add(row.id);
  if (!KINDS.has(row.kind)) problems.push('kind');
  if (!DECISIONS.has(row.decision)) problems.push('decision');
  if (typeof row.title !== 'string' || !row.title) problems.push('title');
  if ((row.kind === 'mint' || row.kind === 'legacy' || row.kind === 'fresh' || HAND_KINDS.has(row.kind)) && (typeof row.titleEn !== 'string' || !row.titleEn.trim()))
    problems.push('titleEn');
  if (typeof row.lane !== 'string') problems.push('lane');
  if (typeof row.licence !== 'string') problems.push('licence');
  if (typeof row.gradingSummary !== 'string' || !row.gradingSummary) problems.push('gradingSummary');
  if (!ISO_DATE.test(String(row.addedAt))) problems.push('addedAt');
  if (problems.length) {
    queueShapeOk = false;
    shapeProblems.push(`${row.id ?? '?'}: ${problems.join(',')}`);
  }
}
check('every queue row carries the full schema (id/kind/title/titleEn/lane/licence/gradingSummary/addedAt/decision)', queueShapeOk, shapeProblems.slice(0, 4).join(' | '));

const mintRows = queue.filter((row) => row.kind === 'mint');
const cullRows = queue.filter((row) => row.kind === 'cull');
const liveMints = mintRows.filter((row) => row.decision !== 'rejected');
const freshRows = queue.filter((row) => row.kind === 'fresh');
const liveFresh = freshRows.filter((row) => row.decision !== 'rejected');
const freshIds = new Set(freshRows.map((row) => row.id));
const originalRows = queue.filter((row) => HAND_KINDS.has(row.kind));
const liveOriginals = originalRows.filter((row) => row.decision !== 'rejected');
const handTally = [...HAND_KINDS].map((kind) => `${kind} ${liveOriginals.filter((row) => row.kind === kind).length}`).join(', ');
// a cull that acted on the shelf: decided, and naming the shelf as where it acted (the curation report's word)
const shelfCulls = cullRows.filter((row) => row.decision === 'approved' && row.where === 'shelf');

// ------------------------------------------------------------ pool separation
const licenceBreach = [
  ...queue.filter((row) => FORBIDDEN_LICENCE.test(row.licence)),
  ...curated.filter((row) => FORBIDDEN_LICENCE.test(row.licence)),
  ...archiveIndex.articles.filter((row) => FORBIDDEN_LICENCE.test(row.licence)),
].map((row) => row.id);
check('NC/ND never enters — queue, shelf, and archive licences are all clean', licenceBreach.length === 0, licenceBreach.slice(0, 4).join(', '));
// One reviewed exception: a fresh reading fetched from a CC BY-SA source
// (ja.wikipedia) IS share-alike text, so it rides in that pool — attributed,
// linked and labelled — rather than being passed off as permissive.
const shareAlikeReading = (row) =>
  row.pool === 'share_alike' && freshIds.has(row.id) && /^CC BY-SA/.test(row.licence ?? '') && !!row.attribution && !!row.url;
const poolBreach = [...curated, ...archiveIndex.articles].filter(
  (row) => !ARTICLE_POOLS.has(row.pool) && !shareAlikeReading(row),
);
check('share-alike stays confined to its bundles — no article row claims it except CC BY-SA fresh readings, attributed and linked', poolBreach.length === 0, poolBreach.map((row) => `${row.id}:${row.pool}`).slice(0, 4).join(', '));
const permissiveMislabel = curated.filter((row) => freshIds.has(row.id) && /SA\b|ShareAlike/i.test(row.licence ?? '') && row.pool !== 'share_alike');
check('a share-alike licence never sits in a permissive pool', permissiveMislabel.length === 0, permissiveMislabel.map((row) => row.id).join(', '));

// ------------------------------------------------------- shelf composition
// 単語帳 passages (lane 'deck') are Bunki-original texts built with a deck
// (decks/*/tools/build_deck.py), never feed mints: they stand outside the
// feed's census, and the exclusion is pinned so it cannot hide a feed row.
const deckRows = curated.filter((row) => row.lane === 'deck');
const feedShelf = curated.filter((row) => row.lane !== 'deck');
const strayDeckRows = deckRows.filter(
  (row) => row.pool !== 'original' || row.licence !== 'Bunki original' || row.review || row.addedAt || !/^bunki-/.test(row.source),
);
check(
  'deck-lane passages are Bunki originals outside the feed — none carries a feed mark',
  strayDeckRows.length === 0,
  strayDeckRows.map((row) => row.id).slice(0, 4).join(', ') || `${deckRows.length} deck passages`,
);
// N (2026-10-17) rewrites the census pin "the inherited 70 plus the queue's live mints and fresh readings": the ten glossary
// definitions of the inherited 70 left through the cull queue, and the hand-made articles joined as queue kind "original".
// N2 (2026-10-17) rewrites it again, strictly: the real texts chosen by hand join under their own kinds, counted here too
check(
  `the curated shelf is exactly the inherited ${PRE_FEED_SHELF} less the queue's shelf culls, plus its live mints, fresh readings and hand-chosen articles (deck passages aside)`,
  feedShelf.length === PRE_FEED_SHELF - shelfCulls.length + liveMints.length + liveFresh.length + liveOriginals.length,
  `${feedShelf.length} = ${PRE_FEED_SHELF} − ${shelfCulls.length} culled + ${liveMints.length} + ${liveFresh.length} fresh + ${liveOriginals.length} hand-chosen (${handTally}) · ${deckRows.length} deck passages`,
);
// and what stands of the inherited shelf is exactly that remainder: every row neither a mint, a fresh reading nor an original
const queuedOnShelf = new Set([...liveMints, ...liveFresh, ...liveOriginals].map((row) => row.id));
const inheritedStanding = feedShelf.filter((row) => !queuedOnShelf.has(row.id));
check(
  `the inherited shelf that stands is the ${PRE_FEED_SHELF} less its culls, and no culled row is among it`,
  inheritedStanding.length === PRE_FEED_SHELF - shelfCulls.length && !inheritedStanding.some((row) => shelfCulls.some((cull) => cull.id === row.id)),
  `${inheritedStanding.length} standing = ${PRE_FEED_SHELF} − ${shelfCulls.length}`,
);
const orphanFeedRows = curated.filter(
  (row) => feedAuthored(row) && !queue.some((entry) => entry.id === row.id),
);
check('no feed-authored row stands outside the queue — nothing minted without review cover', orphanFeedRows.length === 0, orphanFeedRows.map((row) => row.id).join(', '));

// ----------------------------------------------- rights are never assumed
// E3 round-A (data-licence lens): ten glossary rows shipped with a corpus
// NAME in the licence slot. A source whose terms nobody has verified must
// SAY so and wear 検収前 — inventing plausible terms is the one thing a
// rights field may never do.
const UNVERIFIED = /未検証|unverified/;
const bareName = [...curated, ...archiveIndex.articles].filter(
  (row) =>
    !UNVERIFIED.test(row.licence ?? '') &&
    !/(CC|PD|Public Domain|CC0|Bunki original|著作権)/i.test(row.licence ?? ''),
);
check(
  'no row claims a licence that is not one — an unverified source says unverified',
  bareName.length === 0,
  bareName.map((row) => `${row.id}:${row.licence}`).slice(0, 4).join(', '),
);
const unverifiedUnmarked = [...curated, ...archiveIndex.articles].filter(
  (row) => (UNVERIFIED.test(row.licence ?? '') || row.pendingVerification) && !/検収前/.test(row.sourceLabel ?? ''),
);
check(
  'every unverified row wears 検収前 where the learner can see it',
  unverifiedUnmarked.length === 0,
  unverifiedUnmarked.map((row) => row.id).slice(0, 4).join(', '),
);
const unqueued = curated.filter(
  (row) => (row.review || row.pendingVerification) && !queue.some((entry) => entry.id === row.id),
);
check(
  'every row awaiting a human has a row the operator can decide',
  unqueued.length === 0,
  unqueued.map((row) => row.id).slice(0, 4).join(', '),
);

// the body is what the reader actually renders (ensureArticle assigns it
// OVER the index row), so a mark that lives only in the index is a mark the
// learner never sees — E3 round-A found exactly that. They must agree.
const bodyDrift = [];
for (const row of curated) {
  if (!row.review && !row.pendingVerification) continue;
  const bodyPath = new URL(`../data/articles/${row.file}`, import.meta.url);
  let body;
  try {
    body = JSON.parse(readFileSync(bodyPath, 'utf8'));
  } catch {
    bodyDrift.push(`${row.id}:unreadable`);
    continue;
  }
  for (const key of ['sourceLabel', 'review', 'licence']) {
    if (key in row && body[key] !== row[key]) bodyDrift.push(`${row.id}:${key}`);
  }
}
check(
  'index and body agree on every provenance mark — the body is what the reader sees',
  bodyDrift.length === 0,
  bodyDrift.slice(0, 5).join(', '),
);

// --------------------------------------------------- nothing self-approves
const selfApproved = curated.filter(
  (row) =>
    feedAuthored(row) &&
    row.review !== 'human-review-pending' &&
    queue.find((entry) => entry.id === row.id)?.decision !== 'approved',
);
check('nothing self-approves — review lifts only where the queue says approved', selfApproved.length === 0, selfApproved.map((row) => row.id).join(', '));
const pendingMarks = curated.filter(
  (row) => row.review === 'human-review-pending' && !/検収前/.test(row.sourceLabel ?? ''),
);
check('every human-review-pending row is visibly 検収前 in its sourceLabel', pendingMarks.length === 0, pendingMarks.map((row) => row.id).join(', '));
const pendingFeed = mintRows.filter((row) => row.decision === 'pending').length;
const pendingShelf = curated.filter((row) => row.review === 'human-review-pending').length;
// the census now has a third honest category: a row whose SOURCE TERMS are
// unverified waits for the operator too (E3 round-A), and it says so with
// its own review reason rather than borrowing the editorial one.
const pendingRights = curated.filter((row) => row.review === 'rights-review-pending').length;
const mintIds = new Set(mintRows.map((row) => row.id));
// neither a recovered original nor a feed mint: a shelf row whose own text
// is flagged unverified (wikinews:45227 was published the day before the
// archive froze, so it may not be the final revision)
const editorialUnverified = curated.filter(
  (row) =>
    row.review === 'human-review-pending' &&
    !recoveredIds.includes(row.id) &&
    !mintIds.has(row.id) &&
    !freshIds.has(row.id),
).length;
const pendingFresh = freshRows.filter((row) => row.decision === 'pending').length;
// TENOHIRA Decision 4: the operator delegated legacy/mint approval to the
// committed rubric (docs/content/feed-approval-rubric.md), so a recovered
// original may legitimately leave 検収前 — but ONLY where the queue's own
// row says approved. The census now follows the queue instead of assuming
// all recovered originals stay pending, and every recovered original's
// shelf state is paired to its queue decision: a lift with no approved
// queue row, or a pending row whose 検収前 vanished, still convicts.
const legacyDecision = (id) => queue.find((entry) => entry.id === id && entry.kind === 'legacy')?.decision ?? 'pending';
const recoveredPending = recoveredIds.filter((id) => legacyDecision(id) !== 'approved');
const recoveredPaired = recoveredIds.every((id) =>
  legacyDecision(id) === 'approved'
    ? curatedById.get(id)?.review !== 'human-review-pending'
    : curatedById.get(id)?.review === 'human-review-pending',
);
check(
  `the 検収前 census is exact: ${recoveredPending.length} still-pending recovered originals + pending feed mints + pending fresh readings + rights holds`,
  pendingShelf === recoveredPending.length + pendingFeed + pendingFresh + editorialUnverified && recoveredPaired,
  `${pendingShelf} = ${recoveredPending.length} + ${pendingFeed} + ${pendingFresh} fresh + ${editorialUnverified} editorial-unverified · ${pendingRights} rights holds · queue-paired ${recoveredPaired}`,
);

// ----------------------------------------------------- per-candidate schema
for (const mint of mintRows) {
  const row = curatedById.get(mint.id);
  if (mint.decision === 'rejected') {
    check(
      `${mint.id} · rejected — off the shelf, restored to the archive`,
      !row && archiveIds.has(mint.id),
    );
    continue;
  }
  if (!row) {
    check(`${mint.id} · queue row has its shelf row`, false, 'missing from index.json');
    continue;
  }
  const bodyPath = resolve(ARTICLES, row.file);
  if (!existsSync(bodyPath) || String(row.file).startsWith('archive/')) {
    check(`${mint.id} · body file minted at the shelf level`, false, row.file);
    continue;
  }
  const body = readJson(bodyPath);
  const problems = [];

  const tokensOk =
    Array.isArray(body.tokens) &&
    body.tokens.length > 0 &&
    body.tokens.every(
      (token) =>
        typeof token.s === 'string' &&
        typeof token.b === 'string' &&
        typeof token.p === 'string' &&
        typeof token.r === 'string' &&
        Array.isArray(token.f) &&
        typeof token.c === 'boolean',
    );
  if (!tokensOk) problems.push('tokens');
  // the tokeniser works paragraph by paragraph and, like MeCab itself, never
  // emits whitespace surfaces — so the invariant that catches dropped CONTENT
  // is equality of the two streams with all whitespace folded out
  const foldWhitespace = (value) => value.replace(/\s+/g, '');
  if (foldWhitespace(body.tokens.map((token) => token.s).join('')) !== foldWhitespace(body.text))
    problems.push('token-join≠text');
  const parasOk =
    Array.isArray(body.paras) &&
    body.paras.every(
      (start, i) =>
        Number.isInteger(start) &&
        start > 0 &&
        start < body.tokens.length &&
        (i === 0 || start > body.paras[i - 1]),
    );
  if (!parasOk) problems.push('paras');

  const jread = body.grading?.signals?.jreadability;
  const jlpt = body.grading?.signals?.jlpt_lexicon;
  if (!(typeof jread?.score === 'number' && jread.band && jread.substrate)) problems.push('jreadability');
  if (!(typeof jlpt?.coverage === 'number' && jlpt.substrate && jlpt.band_vector)) problems.push('jlpt_lexicon');
  else {
    const mass = Object.values(jlpt.band_vector).reduce((sum, v) => sum + v, 0);
    if (Math.abs(mass - 1) > 1e-6) problems.push('band_vector-mass');
  }
  const ninjalHonest =
    body.grading?.signals?.lexical_coverage !== undefined ||
    typeof body.grading?.unavailable?.lexical_coverage === 'string';
  if (!ninjalHonest) problems.push('ninjal-absence-unrecorded');

  if (body.licence !== 'CC BY 2.5' || body.pool !== 'proprietary_safe') problems.push('licence/pool');
  if (!body.attribution || !body.url || !ISO_DATE.test(String(body.date))) problems.push('attribution/url/date');
  if (body.titleEn !== mint.titleEn || body.titleEnSource !== titleSourceFor({ ...titles, titleEnSource: TITLE_EN_SOURCE }, mint.id)) problems.push('titleEn');
  if (titles.titles?.[mint.id] !== mint.titleEn) problems.push('titleEn≠authored-map');
  if (body.addedAt !== mint.addedAt) problems.push('addedAt');
  const expectedReview = mint.decision === 'approved' ? 'approved' : 'human-review-pending';
  if (body.review !== expectedReview || row.review !== expectedReview) problems.push('review');

  if (row.title !== body.title) problems.push('index-title');
  if (row.chars !== body.text.length) problems.push('index-chars');
  if (row.snippet !== body.text.replace(/\n/g, ' ').slice(0, 64)) problems.push('index-snippet');
  if (row.grading?.signals?.jreadability?.band !== jread?.band) problems.push('index-band');
  if (!Array.isArray(row.seeds) || row.seeds.length === 0) problems.push('seeds');

  if (RESIDUAL_MARKERS.some((marker) => body.text.includes(marker))) problems.push('residual-markup');
  if (DROPPED_TEXT.some((pattern) => pattern.test(body.text))) problems.push('dropped-link-text');
  // the archive LISTING must have handed the id over (its body file stays on
  // disk unreferenced — it preserves NINJAL signals this environment cannot
  // regenerate, and the corridor only serves what an index lists)
  if (archiveIds.has(mint.id)) problems.push('still-listed-in-archive');

  check(
    `${mint.id} · full candidate schema, pools, LINK-SAFE text, archive hand-off`,
    problems.length === 0,
    problems.join(',') || `${body.tokens.length} tokens · ${jread.band} · ${row.chars}字`,
  );
}

// ------------------------------------------------------ fresh readings
const FRESH_POOL = (licence) => (/^CC BY-SA/.test(licence) ? 'share_alike' : 'proprietary_safe');
const freshSourceOk = (licence) => /^PDL1\.0 \(CC BY 4\.0 互換\)$|^CC BY(-SA)? [34]\.0$/.test(licence);
for (const fresh of freshRows) {
  const row = curatedById.get(fresh.id);
  if (fresh.decision === 'rejected') {
    check(`${fresh.id} · rejected fresh reading — off the shelf`, !row);
    continue;
  }
  if (!row) {
    check(`${fresh.id} · fresh queue row has its shelf row`, false, 'missing from index.json');
    continue;
  }
  const bodyPath = resolve(ARTICLES, row.file);
  if (!existsSync(bodyPath) || String(row.file).startsWith('archive/')) {
    check(`${fresh.id} · body file minted at the shelf level`, false, row.file);
    continue;
  }
  const body = readJson(bodyPath);
  const problems = [];
  const tokensOk = Array.isArray(body.tokens) && body.tokens.length > 0 && body.tokens.every(
    (token) => typeof token.s === 'string' && typeof token.b === 'string' && typeof token.p === 'string' &&
      typeof token.r === 'string' && Array.isArray(token.f) && typeof token.c === 'boolean',
  );
  if (!tokensOk) problems.push('tokens');
  const fold = (value) => value.replace(/\s+/g, '');
  if (fold(body.tokens.map((token) => token.s).join('')) !== fold(body.text)) problems.push('token-join≠text');
  if (!(Array.isArray(body.paras) && body.paras.every((start, i) => Number.isInteger(start) && start > 0 && start < body.tokens.length && (i === 0 || start > body.paras[i - 1]))))
    problems.push('paras');
  const jread = body.grading?.signals?.jreadability;
  const jlpt = body.grading?.signals?.jlpt_lexicon;
  if (!(typeof jread?.score === 'number' && jread.band && jread.substrate)) problems.push('jreadability');
  if (!(typeof jlpt?.coverage === 'number' && jlpt.substrate && jlpt.band_vector)) problems.push('jlpt_lexicon');
  const ninjalHonest = body.grading?.signals?.lexical_coverage !== undefined || typeof body.grading?.unavailable?.lexical_coverage === 'string';
  if (!ninjalHonest) problems.push('ninjal-absence-unrecorded');
  if (!freshSourceOk(body.licence) || body.pool !== FRESH_POOL(body.licence)) problems.push('licence/pool');
  if (!body.attribution || !/^https:\/\//.test(body.url ?? '') || !ISO_DATE.test(String(body.date)) || !body.termsUrl || !body.licenceUrl)
    problems.push('attribution/url/date/terms');
  if (body.titleEn !== fresh.titleEn || body.titleEnSource !== titleSourceFor(freshTitles, fresh.id) || freshTitles.titles?.[fresh.id] !== fresh.titleEn)
    problems.push('titleEn');
  if (body.date !== fresh.date || body.addedAt !== fresh.addedAt) problems.push('date/addedAt');
  const expectedReview = fresh.decision === 'approved' ? 'approved' : 'human-review-pending';
  if (body.review !== expectedReview || row.review !== expectedReview) problems.push('review');
  if (expectedReview !== 'approved' && !/検収前/.test(`${row.sourceLabel} ${body.sourceLabel}`)) problems.push('検収前-mark');
  for (const key of ['title', 'titleEn', 'sourceLabel', 'licence', 'pool', 'url', 'date', 'attribution']) {
    if (row[key] !== body[key]) problems.push(`index≠body:${key}`);
  }
  if (row.chars !== body.text.length || row.snippet !== body.text.replace(/\n/g, ' ').slice(0, 64)) problems.push('index-chars/snippet');
  const authored = adaptations.get(fresh.id);
  if (authored) {
    // an adaptation: the authored text, the source's provenance, labelled as a rewrite
    const source = freshStaged.get(authored.basedOn);
    if (!source) problems.push('adaptation-source-not-staged');
    else if (body.url !== source.url || body.date !== source.date || body.licence !== source.licence || body.pool !== source.pool)
      problems.push('adaptation≠source-provenance');
    if (body.text !== authored.text.trim()) problems.push('body≠authored-adaptation');
    if (body.adaptation?.basedOn !== authored.basedOn) problems.push('adaptation-mark');
    if (!/書き換え/.test(row.sourceLabel ?? '') || !/書き換え/.test(body.attribution ?? '') || !/原文ではありません/.test(body.attribution ?? ''))
      problems.push('not-labelled-as-adaptation');
  } else {
    const staged = freshStaged.get(fresh.id);
    if (!staged) problems.push('not-in-dataset');
    else if (staged.text !== body.text || staged.url !== body.url || staged.date !== body.date) problems.push('body≠staged-source');
  }
  if (RESIDUAL_MARKERS.some((marker) => body.text.includes(marker))) problems.push('residual-markup');
  if (DROPPED_TEXT.some((pattern) => pattern.test(body.text))) problems.push('dropped-link-text');
  check(
    `${fresh.id} · fresh reading: full schema, dated, licensed pool, staged source text, authored title`,
    problems.length === 0,
    problems.join(',') || `${body.date} · ${body.pool} · ${jread.band} · ${row.chars}字`,
  );
}
const freshRunLogs = existsSync(FRESH_EVIDENCE_DIR)
  ? readdirSync(FRESH_EVIDENCE_DIR).filter((file) => /^run-\d+\.json$/.test(file)).sort()
  : [];
if (freshRows.length) {
  const usedSources = new Set(freshRows.map((row) => freshStaged.get(adaptations.get(row.id)?.basedOn ?? row.id)?.sourceKey).filter(Boolean));
  const evidenced = new Set();
  for (const file of freshRunLogs) {
    const log = readJson(resolve(FRESH_EVIDENCE_DIR, file));
    if (log.kind !== 'feed-fresh-run') continue;
    for (const terms of log.terms ?? []) if (terms.ok && terms.termsUrl && terms.termsSha256) evidenced.add(terms.source);
  }
  const unevidenced = [...usedSources].filter((key) => !evidenced.has(key));
  check('every fresh source has a logged terms check that named its licence', unevidenced.length === 0 && freshRunLogs.length > 0,
    unevidenced.join(', ') || `${usedSources.size} sources · ${freshRunLogs.length} run logs`);
}

// ------------------------------------------------------------- originals
// N (2026-10-17): an article written or chosen for the shelf by hand (queue kind "original") — a Bunki original, or a
// verbatim excerpt of a public-domain Aozora text. Each was reviewed by two model families; that state, and John's own
// read, live in the row's authoring block. By his ruling (2026-10-16) the learner sees none of it: no review value, no
// 検収前. Index row and body tell the same story (the reader shows the body).
const CHECKED_TITLE_SOURCE = /^(translation, cross-checked|(publisher|publisher, shortened|publisher, adapted|established English title|established English title, adapted): https:\/\/\S+)$/;
const SAME_KEYS = ['title', 'titleEn', 'titleEnSource', 'sourceLabel', 'licence', 'pool', 'url', 'date', 'attribution', 'authorLevel', 'lane', 'topic', 'addedAt', 'source', 'rubySource'];
for (const original of originalRows) {
  const row = curatedById.get(original.id);
  if (original.decision === 'rejected') {
    check(`${original.id} · rejected original — off the shelf`, !row);
    continue;
  }
  if (!row) {
    check(`${original.id} · original queue row has its shelf row`, false, 'missing from index.json');
    continue;
  }
  const bodyPath = resolve(ARTICLES, row.file);
  if (!existsSync(bodyPath) || String(row.file).startsWith('archive/')) {
    check(`${original.id} · body file at the shelf level`, false, row.file);
    continue;
  }
  const body = readJson(bodyPath);
  const problems = [];
  const tokensOk = Array.isArray(body.tokens) && body.tokens.length > 0 && body.tokens.every(
    (token) => typeof token.s === 'string' && typeof token.b === 'string' && typeof token.p === 'string' &&
      typeof token.r === 'string' && Array.isArray(token.f) && typeof token.c === 'boolean',
  );
  if (!tokensOk) problems.push('tokens');
  const fold = (value) => value.replace(/\s+/g, '');
  if (fold(body.tokens.map((token) => token.s).join('')) !== fold(body.text)) problems.push('token-join≠text');
  if (!(Array.isArray(body.paras) && body.paras.every((start, i) => Number.isInteger(start) && start > 0 && start < body.tokens.length && (i === 0 || start > body.paras[i - 1]))))
    problems.push('paras');
  const jread = body.grading?.signals?.jreadability;
  const jlpt = body.grading?.signals?.jlpt_lexicon;
  if (!(typeof jread?.score === 'number' && jread.band && jread.substrate)) problems.push('jreadability');
  if (!(typeof jlpt?.coverage === 'number' && jlpt.substrate && jlpt.band_vector)) problems.push('jlpt_lexicon');
  else if (Math.abs(Object.values(jlpt.band_vector).reduce((sum, v) => sum + v, 0) - 1) > 1e-6) problems.push('band_vector-mass');
  if (!(body.grading?.signals?.lexical_coverage !== undefined || typeof body.grading?.unavailable?.lexical_coverage === 'string'))
    problems.push('ninjal-absence-unrecorded');
  const real = row.pool !== 'original';
  const aozoraOk = () => row.pool === 'proprietary_safe' && /^PD\b/.test(row.licence ?? '') && /^https:\/\/www\.aozora\.gr\.jp\//.test(row.url ?? '') &&
    String(row.attribution ?? '').startsWith('青空文庫 ') && String(row.sourceLabel ?? '').startsWith('青空文庫 · ');
  // N2 · a real source family's credit and licence, in the attribution the reader's footer shows
  const attribution = String(row.attribution ?? '');
  const PDL = 'PDL1.0（https://www.digital.go.jp/resources/open_data/public_data_license_v1.0）';
  const pdlOk = (source, host, credit) => row.pool === 'proprietary_safe' && row.source === source && row.licence === 'PDL1.0 (CC BY 4.0 互換)' &&
    // the page is the link the footer sets on the attribution (row.url); the attribution names the source, the licence with
    // its URL, and that the text was processed (加工して作成)
    new RegExp(`^https://${host.replace(/\./g, '\\.')}/`).test(row.url ?? '') && attribution.startsWith(`出典：${credit}`) &&
    attribution.includes(PDL) && attribution.includes('を加工して作成');
  // Global Voices (CC BY 3.0): the credit and the page, the licence with its deed, and the changes made — layout left
  // out, the rest of the text copied — every declared spelling swap applied to the body, none left undone
  const swaps = [...attribution.matchAll(/([^\s(（,、]+) → ([^\s)）,、;]+)/gu)].map((m) => [m[1], m[2]]);
  const gvOk = () => row.pool === 'proprietary_safe' && row.source === 'jp.globalvoices.org' && row.licence === 'CC BY 3.0' &&
    /^https:\/\/jp\.globalvoices\.org\//.test(row.url ?? '') && attribution.startsWith('Global Voices 日本語 — 原文: ') &&
    attribution.includes(row.url) && attribution.includes('CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/)') &&
    /omitted/.test(attribution) && /otherwise copied/.test(attribution) &&
    (!/made consistent/.test(attribution) || swaps.length > 0) && swaps.every(([from, to]) => body.text.includes(to) && !body.text.includes(from));
  const provenanceOk = original.kind === 'aozora' ? aozoraOk() && row.source === 'aozorabunko-clean'
    : original.kind === 'gv' ? gvOk()
    : original.kind === 'mext' ? pdlOk('mext.go.jp', 'www.mext.go.jp', '「')
    : original.kind === 'govonline' ? pdlOk('gov-online.go.jp', 'www.gov-online.go.jp', '政府広報オンライン')
    : real ? aozoraOk()
    : row.licence === 'Bunki original' && row.attribution === 'Bunki original text' && row.url === '';
  if (!provenanceOk) problems.push(original.kind === 'gv' ? 'licence/pool/attribution/changes' : 'licence/pool/attribution');
  if (row.title !== original.title || row.licence !== original.licence || row.lane !== original.lane) problems.push('queue≠row');
  if (row.titleEn !== original.titleEn || !CHECKED_TITLE_SOURCE.test(row.titleEnSource ?? '')) problems.push('titleEn');
  if (!ISO_DATE.test(String(row.addedAt)) || row.addedAt !== original.addedAt) problems.push('addedAt');
  if (!(row.date === '' || ISO_DATE.test(String(row.date)))) problems.push('date');
  // no learner label: not the review value the app turns into a chip, not 検収前, not a verification hold
  if ('review' in row || 'review' in body || row.pendingVerification || body.pendingVerification || /検収前/.test(`${row.sourceLabel} ${body.sourceLabel}`))
    problems.push('learner-label');
  const reviewers = new Set((row.authoring?.reviews ?? []).map((review) => review.by));
  if (reviewers.size < 2 || typeof row.authoring?.humanApproval !== 'string' || !row.authoring.humanApproval) problems.push('authoring');
  if ((original.decision === 'pending') !== /^pending\b/.test(row.authoring?.humanApproval ?? '')) problems.push('decision≠humanApproval');
  for (const key of SAME_KEYS) if (row[key] !== body[key]) problems.push(`index≠body:${key}`);
  if (JSON.stringify(row.context ?? null) !== JSON.stringify(body.context ?? null)) problems.push('index≠body:context');
  if (JSON.stringify(row.grading) !== JSON.stringify(body.grading)) problems.push('index≠body:grading');
  if (row.chars !== body.text.length || row.snippet !== body.text.replace(/\n/g, ' ').slice(0, 64)) problems.push('index-chars/snippet');
  if (RESIDUAL_MARKERS.some((marker) => body.text.includes(marker))) problems.push('residual-markup');
  if (DROPPED_TEXT.some((pattern) => pattern.test(body.text))) problems.push('dropped-link-text');
  if (archiveIds.has(original.id)) problems.push('still-listed-in-archive');
  const what = { aozora: 'Aozora excerpt', gv: `Global Voices excerpt, CC BY 3.0, changes stated${swaps.length ? ` (${swaps.map(([a, b]) => `${a} → ${b}`).join(', ')})` : ''}`,
    mext: 'MEXT column, PDL1.0', govonline: '政府広報オンライン column, PDL1.0' }[original.kind] || (real ? 'Aozora excerpt' : 'Bunki original');
  check(
    `${original.id} · ${original.kind}: full schema, its pool and credit, a checked title, its review in the data and no learner label`,
    problems.length === 0,
    problems.join(',') || `${what} · ${row.authorLevel} · ${jread.band} · ${row.chars}字`,
  );
}
// a cull that acted on the shelf took the row off the shelf for good: not on the shelf, not moved to the archive, its
// body gone — the way the approved cull of wikinews:5991 left the archive — and it says why and who decided
for (const cull of shelfCulls) {
  const slug = `${cull.id.replace(/[^a-zA-Z0-9_-]/g, '-')}.json`;
  check(
    `${cull.id} · culled from the shelf — off it, not in the archive, its body gone, the decision named`,
    !curatedById.has(cull.id) && !archiveIds.has(cull.id) && !existsSync(resolve(ARTICLES, slug)) &&
      !existsSync(resolve(ARTICLES, 'archive', slug)) && !!cull.reason && !!cull.decidedBy,
    `${cull.decidedBy ?? '?'}: ${cull.reason ?? '?'}`,
  );
}

// ---------------------------------------------------------- curation report
check(
  'the curation report is present, typed, and counts the real artifacts',
  curation.kind === 'feed-curation-report' &&
    curation.criteria &&
    curation.counts?.shelf === feedShelf.length &&
    curation.counts?.archive === archiveIndex.articles.length &&
    Array.isArray(curation.cullProposals),
  `shelf ${curation.counts?.shelf}/${feedShelf.length} · archive ${curation.counts?.archive}/${archiveIndex.articles.length}`,
);
const proposalIds = new Set(curation.cullProposals.map((proposal) => proposal.id));
const unmatchedCulls = cullRows.filter(
  (row) => row.decision === 'pending' && !proposalIds.has(row.id),
);
check('every pending cull in the queue traces to a report proposal', unmatchedCulls.length === 0, unmatchedCulls.map((row) => row.id).join(', '));
const prematureCulls = cullRows.filter(
  (row) => row.decision === 'pending' && !archiveIds.has(row.id) && !curatedById.has(row.id),
);
check('nothing proposed for culling has been removed while pending — proposals never act', prematureCulls.length === 0, prematureCulls.map((row) => row.id).join(', '));

// ------------------------------------------- double-listing + release bytes
const doubled = curated.filter((row) => archiveIds.has(row.id));
check('no article is listed on both the shelf and the archive', doubled.length === 0, doubled.map((row) => row.id).join(', '));

const manifestPath = resolve(CORRIDOR, 'build-identity.json');
const manifest = readJson(manifestPath);
const packagedFiles = new Map(manifest.files.map((file) => [file.path, file]));
const matchesPackage = (path) => {
  const file = packagedFiles.get(path);
  if (!file || !existsSync(resolve(CORRIDOR, path))) return false;
  const bytes = readFileSync(resolve(CORRIDOR, path));
  return file.bytes === bytes.length && file.sha256 === createHash('sha256').update(bytes).digest('hex');
};
const missingFromPackage = [...liveMints, ...liveOriginals].filter((mint) => {
  const row = curatedById.get(mint.id);
  const path = row?.file && `data/articles/${row.file}`;
  return !path || !matchesPackage(path) || readJson(resolve(CORRIDOR, path)).id !== mint.id;
});
check('the published site manifest pins the index and body bytes of every live feed candidate and original',
  manifest.schemaVersion === 1 && liveMints.length > 0 && matchesPackage('data/articles/index.json') && missingFromPackage.length === 0,
  missingFromPackage.map((mint) => mint.id).join(', ') || `${liveMints.length} live candidates · ${liveOriginals.length} originals`);

// ------------------------------------------------------------------ evidence
const runLogs = existsSync(EVIDENCE_DIR)
  ? readdirSync(EVIDENCE_DIR).filter((file) => /^run-\d+\.json$/.test(file)).sort()
  : [];
const logsTyped = runLogs.every((file) => {
  const log = readJson(resolve(EVIDENCE_DIR, file));
  return log.kind === 'feed-ingest-run' && typeof log.sourceMode?.mode === 'string';
});
check('at least two ingest run logs exist, each recording which source mode ran', runLogs.length >= 2 && logsTyped, runLogs.join(', '));

// -------------------------------------------------------------------- report
writeFileSync(
  reportPath,
  `${JSON.stringify(
    {
      schemaVersion: 1,
      kind: 'feed-gate-verification',
      artifactHashes: {
        index: fileSha256(resolve(ARTICLES, 'index.json')),
        archiveIndex: fileSha256(resolve(ARTICLES, 'archive-index.json')),
        queue: fileSha256(QUEUE_PATH),
        titles: fileSha256(TITLES_PATH),
        curationReport: fileSha256(REPORT_JSON),
        buildManifest: fileSha256(manifestPath),
      },
      counts: {
        curated: curated.length,
        archive: archiveIndex.articles.length,
        queueRows: queue.length,
        pendingMints: pendingFeed,
        approvedMints: mintRows.filter((row) => row.decision === 'approved').length,
        cullProposals: cullRows.length,
        shelfCulls: shelfCulls.length,
        originals: originalRows.length,
        liveOriginals: liveOriginals.length,
        handChosenByKind: Object.fromEntries([...HAND_KINDS].map((kind) => [kind, liveOriginals.filter((row) => row.kind === kind).length])),
      },
      results,
      failures: failures.map((row) => row.name),
    },
    null,
    2,
  )}\n`,
);

console.log(`\n${results.length - failures.length}/${results.length} feed checks passed`);
console.log(`report → ${reportPath}`);
process.exit(failures.length ? 1 : 0);
