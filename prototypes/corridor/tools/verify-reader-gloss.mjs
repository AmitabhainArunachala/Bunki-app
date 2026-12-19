/** Reader popup and full-entry behavior against one immutable artifact.
 * Round 1 retired the tap ladder and timed hold-to-entry: one tap opens the
 * word, reading, meaning and Save together; Full entry opens the dictionary.
 * The lexical fixtures, exact candidate/head/reading/sense assertions, all four
 * durable capture doors, miss-state holds, dictionary failure/retry/stale-answer
 * checks and eight executable mutation controls remain independently asserted.
 * G2 also checks the tap cycle (1.3.0: a second tap opens the full entry; closing the entry returns the
 * original text by itself, and Escape on the popup does the same), keyboard reopening and unchanged prose
 * in bi/ja.
 *
 * R2 (2026-10-17): an inflected token's door stands for its dictionary form read the way the text reads it, so いっ
 * (いう), ゆけ (ゆく) and 分かっ (分かる) name their entry and their full sheet is that entry's own page (its Save the
 * entry's), no longer D11's held match; 産 read さん, a lone kanji read by its on'yomi with no word entry read so, is the
 * kanji (its slip and page); D11's offered path keeps its own fixture, 方丈記's 小家 read しょうけ. The quick look of a
 * word several entries read alike names them once the full dictionary has answered ("Several entries: 結う · 言う").
 *
 * Fixtures are checked against served articles, core dictionary, index and shards
 * before a control can count as killed. Mutations affect served bytes only, must
 * match exactly once and must fail their declared rows with the declared witness;
 * missing rows, unrelated failures and page errors never count as a kill.
 *
 * Scope: desktop Chromium or WebKit (KAIRO_BROWSER); real pointer gestures and keyboard Enter/Escape.
 * This does not claim touch, contextual correctness, or voice acceptance.
 * Audio is silenced and no audio action is invoked. Evidence is written in finally.
 * Pin KAIRO_SITE_DIR, KAIRO_ARTIFACT_SHA256 and KAIRO_EXPECT_GITSHA for a prior build.
 */

import { entryCloseSelector } from './sheet-navigation-support.mjs';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';

import { chromium, webkit } from 'playwright-core';
import { resolveCorridorEvidence, resolveCorridorSite } from '../../../scripts/resolve-corridor-site.mjs';
import { readAppRecord } from './record-test-support.mjs';
import { silenceBrowserAudio } from './browser-audio-silence.mjs';
import { adjudicate, canonical, serveMutation, sha256 } from './reader-gloss-mutants.mjs';

const require = createRequire(import.meta.url);
const { startStaticHost } = require('../../bunki-desktop/lib/static-host.cjs');

const SITE = resolveCorridorSite();
const EVIDENCE = resolveCorridorEvidence();
const ENGINE = process.env.KAIRO_BROWSER || 'chromium';
if (!['chromium', 'webkit'].includes(ENGINE)) throw new Error('KAIRO_BROWSER must be chromium or webkit');
const results = [];
const pageErrors = [];
const controls = [];
const faults = { index500: 0, indexHeld: 0 };
let currentCase = 'setup';
const check = (name, pass, detail = '', extra = {}) => {
  results.push({ case: currentCase, ...extra, name, pass: !!pass, detail });
  console.log(`  ${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? `  — ${detail}` : ''}`);
};
/** The candidate's rows: verdicts, by id. A control's rows go to its own record instead. */
const record = (id, name, pass, detail = '', observed) => check(name, pass, detail, observed === undefined ? { id } : { id, observed });
/** A missing fixture element stops its block; a block records every row it never reached as failed and unreached. */
const must = (value, what) => {
  if (!value) throw new Error(`missing: ${what}`);
  return value;
};
const hira = (text) => String(text || '').replace(/[ァ-ヶ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/* ------------------------------------------------------------------ fixtures */
const NEWS = Object.freeze({ id: 'wikinews:12024', file: 'data/articles/wikinews-12024.json' });
const NOBARA = Object.freeze({ id: 'aozora:051034', file: 'data/articles/aozora-051034.json' });
const HOJOKI = Object.freeze({ id: 'real-hojoki', file: 'data/articles/real-hojoki.json' });
const HANDWRITING = Object.freeze({ id: 'bunki-essay-n2-handwriting', file: 'data/articles/bunki-essay-n2-handwriting.json' });
const MUSUBI = Object.freeze({ id: 'bunki-essay-n2-feel-jingu-musubi', file: 'data/articles/bunki-essay-n2-feel-jingu-musubi.json' });
const MUSUBI_VISUAL = Object.freeze({ id: 'bunki-graded-n3-musubi-visual', file: 'data/articles/bunki-graded-n3-musubi-visual.json' });
const tok = (passage, index, token) => Object.freeze({ passage, index, token: Object.freeze(token) });
const CORE = tok(NEWS, 445, { s: '厳しい', b: '厳しい', p: '形容詞', r: 'きびしい', f: [{ t: '厳', r: 'きび' }, { t: 'しい' }], c: true });
const IU = tok(NEWS, 447, { s: 'いう', b: 'いう', p: '動詞', r: 'いう', f: [{ t: 'いう' }], c: true });
const MIKOMI = tok(NEWS, 443, { s: '見込', b: '見込', p: '名詞', r: 'みこみ', f: [{ t: '見込', r: 'みこみ' }], c: true });
const DARE = tok(NOBARA, 256, { s: 'だれ', b: 'だれ', p: '代名詞', r: 'だれ', f: [{ t: 'だれ' }], c: true });
const ITT = tok(NOBARA, 656, { s: 'いっ', b: 'いう', p: '動詞', r: 'いっ', f: [{ t: 'いっ' }], c: true });
const YUKE = tok(NOBARA, 992, { s: 'ゆけ', b: 'ゆく', p: '動詞', r: 'ゆけ', f: [{ t: 'ゆけ' }], c: true });
const HI = tok(HOJOKI, 167, { s: 'ひ', b: 'ひ', p: '名詞', r: 'ひ', f: [{ t: 'ひ' }], c: true });
const WAKAT = tok(HANDWRITING, 139, { s: '分かっ', b: '分かる', p: '動詞', r: 'わかっ', f: [{ t: '分', r: 'わ' }, { t: 'かっ' }], c: true });
const SAN = tok(MUSUBI, 621, { s: '産', b: '産', p: '名詞', r: 'さん', f: [{ t: '産', r: 'さん' }], c: true });
const SAN_TWIN = tok(MUSUBI_VISUAL, 118, { s: '産', b: '産', p: '名詞', r: 'さん', f: [{ t: '産', r: 'さん' }], c: true });
// R2 · D11's offered path, now that 産 さん is a kanji: 小家 read しょうけ, a spelling the core lacks whose one entry reads こいえ, しょうか
const KOIE = tok(HOJOKI, 120, { s: '小家', b: '小家', p: '名詞', r: 'しょうけ', f: [{ t: '小家', r: 'しょうけ' }], c: true });
const FIXTURES = [CORE, IU, MIKOMI, DARE, ITT, YUKE, HI, WAKAT, SAN, SAN_TWIN, KOIE];
/** The fixture foundation, exactly: no control kill is admitted unless each of these F0 rows ran once and passed. */
const F0_IDS = Object.freeze([...FIXTURES.map((fixture) => `F0.${fixture.passage.id}#${fixture.index}`),
  'F0.core', 'F0.misses', 'F0.iu', 'F0.dare', 'F0.yuku', 'F0.san', 'F0.koie', 'F0.hi', 'F0.bases', 'F0.glosses', 'F0.senses']);
/** Q · a gloss's markup with the app's word rule taken out (its <wbr> and its .ja-unit wrappers), so an exact check of the
 * markup still compares every other character and attribute */
const wordRuleOff = (html) => String(html ?? '').replace(/<wbr>/gu, '').replace(/<span class="ja-unit">([^<]*)<\/span>/gu, '$1');
const MISS_BASES = ['いう', '見込', 'だれ', 'ゆく', 'ひ', '分かる', '産', '小家'];

// what each door must show: candidates as the chooser lists them, entries as the full sheet displays them
const IU_CHOICES = [
  { seq: '1254600', head: '結う', reading: 'いう', gloss: 'to do up (hair)' },
  { seq: '1587040', head: '言う', reading: 'いう', gloss: 'to say' },
];
const IU_PICK = { seq: '1587040', head: '言う', headword: '言う／云う・謂う', reading: 'いう', gloss: 'to say' };
const DARE_CHOICES = [
  { seq: '1370860', head: '垂れ', reading: 'だれ', gloss: 'sauce (esp. soy or mirin-based dipping sauce)' },
  { seq: '1416830', head: '誰', reading: 'だれ', gloss: 'who' },
  { seq: '2665140', head: 'ダレ', reading: 'ダレ', gloss: 'undercut (of a machined edge)' },
];
const DARE_TARE = { seq: '1370860', head: '垂れ', headword: '垂れ／垂', reading: 'だれ', gloss: 'sauce (esp. soy or mirin-based dipping sauce)' };
const DARE_WHO = { seq: '1416830', head: '誰', headword: '誰', reading: 'だれ', gloss: 'who' };
// R2 · the entries an inflected token's door names, each its own page: head the token's dictionary form as written
const ITT_ENTRY = { seq: '1587040', id: 'いう', head: 'いう', headword: 'いう／言う・云う・謂う', reading: 'いう', gloss: 'to say' };
// only: the one row its form has (F0.yuku, F0.bases), so its page lists no homographs to mark the active one: its head,
// reading and first sense identify it
const YUKE_ENTRY = { seq: '1578850', id: 'ゆく', head: 'ゆく', headword: 'ゆく／行く・往く', reading: 'ゆく', gloss: 'to go', only: true };
const WAKARU_ENTRY = { seq: '1606560', id: '分かる', head: '分かる', headword: '分かる／解る・判る・分る・理解る', reading: 'わかる', gloss: 'to understand', only: true };
const KOIE_ROW = '2559590';
const SAN_KANJI_MEANING = 'products'; // the served kanji data's meaning of 産, lowercased as the slip says it (F0.san)
const MIKOMI_ENTRY = { seq: '1604480', head: '見込', headword: '見込／見込み・見こみ', reading: 'みこみ', gloss: 'hope', by: 'spelling' };
const HI_FIRST_SIX = [
  { seq: '1193610', head: '火', reading: 'ひ', gloss: 'fire' }, { seq: '1463770', head: '日', reading: 'ひ', gloss: 'day' },
  { seq: '1482860', head: '否', reading: 'ひ', gloss: 'no' }, { seq: '1483520', head: '比', reading: 'ひ', gloss: 'ratio' },
  { seq: '1484590', head: '費', reading: 'ひ', gloss: 'cost' }, { seq: '1484710', head: '非', reading: 'ひ', gloss: 'fault' },
];
const HI_TOTAL = 10;
const SAN_ROW = '2036160';
const CORE_ENTRY = { seq: '1262530', headword: '厳しい', reading: 'きびしい', gloss: 'severe', ruby: 'きび' };
const CAPTURED_ROW = Object.freeze({ t: 'word', id: '厳しい', label: '厳しい', kind: '語', kindEn: 'word',
  from: { passage: NEWS.id, index: CORE.index }, ctx: { p: NEWS.id, i: CORE.index, scope: 'sent' } });
// the served shards' first sense of every entry a full sheet is asserted to display
const FIRST_SENSES = { 1262530: 'severe', 1587040: 'to say', 1370860: DARE_TARE.gloss, 1416830: 'who', 1578850: 'to go',
  1606560: 'to understand', 1604480: 'hope' };

/* the app's own words, bilingual chrome (ui=bi) unless a check says ja */
const MISS = { bi: 'Not in the quick dictionary. Full entry looks it up in the whole dictionary.', ja: 'この語は簡易辞書にありません。「全項目」で全辞書を引けます。' };
// R2 · once the full dictionary has answered, いう's quick look names the entries read いう (結う, 言う: the index's order)
const SEVERAL = { bi: `Several entries: ${IU_CHOICES.map((c) => c.head).join(' · ')}`, ja: `複数の項目：${IU_CHOICES.map((c) => c.head).join('・')}` };
const WORD = { bi: 'word', ja: '語' };
// G3 · the ladder's own help (readerWordHint): Enter climbs to the next layer; G5 · Shift+F10 saves and more
const HINT = { bi: 'Enter: next word layer · Shift+F10: save and more · Ctrl+Enter: full entry', ja: 'Enterで次の表示へ。Shift+F10で保存とほかの操作。Ctrl+Enterで詳しい項目。' };
const CHOOSER_TITLE = { ja: '候補から選ぶ（この文での意味は確かめてください）', en: 'Choose the word — check it fits this sentence' };
const UNAVAILABLE = 'The full dictionary could not be opened, so no entry can be matched to this word. The reader and its quick dictionary still work.';
const CAPTURE_REASON = (spelling) => `${spelling} isn't in the quick dictionary, so it can't be saved here. Full entry looks it up in the whole dictionary.`;
const LEARNING_ROOTS = ['taken', 'lists', 'srs', 'revlog', 'deepWords', 'suspended', 'teacherContexts', 'assessmentLearning', 'sentencePractice'];
const INDEX_PATH = '/data/share_alike/dict-v2/index.json';
const isIndex = (url) => url.pathname === INDEX_PATH;

/* ------------------------------------------------------------------ controls */
// Each mutation must match exactly once in the pinned served bytes; the checkout is never edited.
const EDITS = Object.freeze({
  primaryOnly: Object.freeze({ file: 'corridor.js', from: 'collect((row, kana) => kataToHira(kana) === reading)',
    to: "collect((row, kana) => kataToHira(String(row[2] || '')) === reading && kataToHira(kana) === reading)" }),
  noSurface: Object.freeze({ file: 'corridor.js', from: "  const surface = choice.form ? kataToHira(choice.reading || '') : choice.s === base ? kataToHira(choice.r || '') : '';\n",
    to: "  const surface = '';\n" }),
  entryHead: Object.freeze({ file: 'corridor.js',
    from: '      const head = spelled ? base : row[4].find((form) => readerReadingFits(row, k, form)) || row[5][k];\n',
    to: '      const head = spelled ? base : row[1];\n' }),
  noOverlay: Object.freeze({ file: 'corridor.js',
    from: '  const rec = found && node.readerChoice && node.matchedHead\n    ? { ...found, head: node.matchedHead, r: node.reading || found.r, alt: found.alt === node.matchedHead ? null : found.alt }\n    : found;\n',
    to: '  const rec = found;\n' }),
  altKept: Object.freeze({ file: 'corridor.js', from: 'r: node.reading || found.r, alt: found.alt === node.matchedHead ? null : found.alt }',
    to: 'r: node.reading || found.r, alt: found.alt }' }),
  // R2 (41cd22a6) · the core hit's line now also says "&& !door.unfit" (a kana verb read like the quick dictionary's noun
  // never opens the noun's page); the mutation is unchanged: a core hit's full entry opened on 結う's row
  coreWrongEntry: Object.freeze({ file: 'corridor.js', from: '  if (D.dict[door.b] && !door.unfit) return node;\n',
    to: "  if (D.dict[door.b] && !door.unfit) return { ...node, seq: '1254600' };\n" }),
  captureInert: Object.freeze({ file: 'modules/word-entry.mjs', from: 'async function toggleTaken(node, label, options) {\n',
    to: 'async function toggleTaken(node, label, options) {\n  return false;\n' }),
  // G5 · the slip's Save and the bar's keep are the one keep (keepWord), which writes through commitCapture, not toggleTaken:
  // the capture is made inert there too, so every door that looks enabled captures nothing
  keepInert: Object.freeze({ file: 'corridor.js', from: 'async function commitCapture(node, label, now = Date.now(), options = {}) {\n',
    to: 'async function commitCapture(node, label, now = Date.now(), options = {}) {\n  return false;\n' }),
  miniUnheld: Object.freeze({ file: 'corridor.js', from: "  const held = (reader && !D.dict[token.b]) || !g?.m?.some(meaning => typeof meaning === 'string' && meaning.trim());\n", to: '  const held = false;\n' }),
});
const RUN_ROWS = Object.freeze({
  core: Object.freeze(['G1.popup', 'G1.bar', 'G1.mini', 'G1.entry']),
  match: Object.freeze(['M.iu.chooser', 'M.iu.choose', 'M.iu.back', 'M.itt.named', 'M.itt.card', 'M.dare.chooser', 'M.dare.tare',
    'M.dare.back', 'M.dare.key', 'M.yuke.named', 'M.hi.cap', 'M.wakat.named', 'M.san.kanji', 'M.koie.offered', 'M.iu.yuu']),
  capture: Object.freeze(['G7.bar.none', ...['mini', 'sheet', 'chrome'].flatMap((door) => [`G7.${door}.door`, `G7.${door}.captured`])]),
  held: Object.freeze(['G5.mini-held', 'G5.mini-click', 'G5.bar-none', 'G5.iu-chooser-held', 'G5.iu-entry-held',
    'G5.after-iu', 'G5.dare-held', 'G5.after-dare']),
});
const seen = (rows, id) => rows.get(id)?.observed ?? {};
const CONTROLS = Object.freeze([
  Object.freeze({ name: 'c1', title: "the kana branch admits a row only by its primary reading (8d0fbccf's rule)", edits: ['primaryOnly'], run: 'match',
    // R2 · いっ and ゆけ no longer pass through D11's kana branch (their doors name their entries): they must hold under it
    requires: ['M.wakat.named', 'M.koie.offered', 'M.dare.key', 'M.itt.named', 'M.yuke.named'],
    kills: ['M.iu.chooser'],
    // M.iu.yuu depends on the 結う candidate this rule removes (Codex D11 verifier r2)
    allowed: ['M.iu.choose', 'M.iu.back', 'M.dare.chooser', 'M.dare.tare', 'M.dare.back', 'M.hi.cap', 'M.iu.yuu'],
    witness: (rows) => (seen(rows, 'M.iu.chooser').noteSeq === IU_PICK.seq && seen(rows, 'M.iu.chooser').noteState === 'single'
      ? '' : 'いう did not open 言う directly') }),
  Object.freeze({ name: 'c2', title: "the uninflected token's own reading no longer required", edits: ['noSurface'], run: 'match',
    requires: ['M.iu.chooser', 'M.wakat.named'],
    kills: ['M.koie.offered'],
    allowed: [],
    witness: (rows) => (seen(rows, 'M.koie.offered').noteSeq === KOIE_ROW ? '' : `小家 did not open #${KOIE_ROW}`) }),
  Object.freeze({ name: 'c3', title: "a kana match headed by the entry's head (row[1])", edits: ['entryHead'], run: 'match',
    requires: ['M.iu.chooser', 'M.wakat.named', 'M.koie.offered'],
    kills: ['M.dare.chooser'],
    allowed: ['M.dare.tare'],
    witness: (rows) => (seen(rows, 'M.dare.chooser').candidates?.[0]?.head === 'たれ' ? '' : 'だれ did not list たれ first') }),
  Object.freeze({ name: 'c5', title: "the r3 overlay removed (lookup()'s own head and reading)", edits: ['noOverlay'], run: 'match',
    requires: ['M.iu.chooser', 'M.iu.choose', 'M.dare.chooser'],
    // the overlay's chosen rows die without it. R2 (Kimi 1632) · ゆけ and 分かっ died here too when their dive beat the full
    // dictionary's answer and went D11's way, through this overlay; namedFixture now dives once the popup has answered, so
    // their pages are their named entries' own and the kill set is exactly these two again
    kills: ['M.dare.tare', 'M.iu.yuu'],
    allowed: [],
    witness: (rows) => (seen(rows, 'M.dare.tare').headword === 'だれ／垂れ・垂' && seen(rows, 'M.iu.yuu').headword === 'いう／結う'
      ? '' : '垂れ and 結う were not displayed under lookup()\'s heads だれ and いう') }),
  Object.freeze({ name: 'c9', title: "lookup()'s alt kept beside the chosen head (r4 reverted)", edits: ['altKept'], run: 'match',
    requires: ['M.iu.chooser', 'M.iu.choose'],
    kills: ['M.iu.yuu'],
    allowed: ['M.dare.tare', 'M.dare.key'],
    witness: (rows) => (seen(rows, 'M.iu.yuu').headword === '結う／結う' ? '' : '結う was not displayed 結う／結う') }),
  Object.freeze({ name: 'c6', title: "a core hit's full entry opened on a wrong row (seq 1254600)", edits: ['coreWrongEntry'], run: 'core',
    requires: ['G1.popup', 'G1.mini'],
    kills: ['G1.entry'],
    allowed: [],
    witness: (rows) => (seen(rows, 'G1.entry').firstGloss === 'to do up (hair)' ? '' : 'the core sheet did not show 結う\'s first sense') }),
  Object.freeze({ name: 'c7', title: 'the capture inert (toggleTaken() and G5\'s one keep) while every door still looks enabled', edits: ['captureInert', 'keepInert'], run: 'capture',
    requires: ['G7.bar.none', 'G7.mini.door', 'G7.sheet.door', 'G7.chrome.door'],
    kills: ['G7.mini.captured', 'G7.sheet.captured', 'G7.chrome.captured'],
    allowed: [],
    witness: (rows) => (['mini', 'sheet', 'chrome'].every((door) => seen(rows, `G7.${door}.captured`).added?.length === 0)
      ? '' : 'a door captured something') }),
  // S · the bar's keep reads the slip's own save facts (chromeKeepTarget → wordSaveFacts), so the hold this removes is the
  // bar's too: G5.bar-none (the bar's one keep held with the word) now dies with the mini's hold — it was a prerequisite
  // while the bar carried no Save. Q · G5.bar-none reads the bar as いう is selected, before the mini's capture: after
  // it, G2's identity rule holds the bar on its own (a conflict), and c8 survived (INT smoke-3)
  Object.freeze({ name: 'c8', title: "the mini's hold removed for a core miss", edits: ['miniUnheld'], run: 'held',
    requires: ['G5.iu-chooser-held'],
    kills: ['G5.mini-held', 'G5.bar-none', 'G5.after-iu'],
    allowed: ['G5.mini-click', 'G5.after-dare'],
    witness: (rows) => (seen(rows, 'G5.after-iu').changed?.includes('taken') ? '' : 'いう was not captured') }),
]);

/* ------------------------------------------------------------------- browser */
const DESK = { width: 1280, height: 860 };
const ready = (page) => page.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30_000 });
let host = null, origin = null, browser = null;
let manifest = null; // path → sha256 from the served build-identity.json, read in G0

/** A fresh context, service workers blocked; a control's contexts serve its edited corridor.js. */
async function newContext(sink, mutation = null) {
  const context = await browser.newContext({ viewport: DESK, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await silenceBrowserAudio(context);
  // G3 · the ladder's first-use demonstration opens a stage by itself 650 ms into a fresh reader: it is its own behaviour
  // (verify-word-grammar's G3.demo rows), marked seen here as G3's verifiers mark it
  await context.addInitScript(() => { try { localStorage.setItem('kairo-word-ladder-demo-v1', '1'); } catch { /* private */ } });
  context.on('page', (page) => page.on('pageerror', (error) => {
    if (sink.length < 20) sink.push({ case: currentCase, message: error.message });
  }));
  if (mutation) await serveMutation(context, { origin, manifest, control: mutation.control, edits: mutation.edits });
  return context;
}

async function openArticle(page, passage, query = 'dials=0,1,0&ui=bi') {
  await page.goto(`${origin}/index.html?entry=shelf&${query}`); await ready(page);
  const door = page.locator(`[data-passage="${passage.id}"]:not([data-recommendation]) .shelf-open`).first();
  must(await door.count(), `the shelf door for ${passage.id}`);
  await door.click();
  await page.waitForFunction((pid) => document.querySelector('.listen-row')?.dataset.passage === pid && document.querySelector('#reader .tok'),
    passage.id, { timeout: 15_000 });
  // Article loading can replace the first token render; wait until the token population settles.
  let previous = -1;
  for (let attempt = 0; attempt < 40; attempt++) {
    const count = await page.locator('#reader .tok').count();
    if (count > 0 && count === previous) return;
    previous = count;
    await delay(300);
  }
  throw new Error(`the reader tokens of ${passage.id} never settled`);
}

/** Where one element's centre is, and whether that point is the element itself. The sticky chrome is not scrolled to. */
async function probeCentre(locator, { scroll = true } = {}) {
  const count = await locator.count();
  if (count !== 1) return { count, own: false };
  if (scroll) await locator.evaluate((node) => node.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await delay(120);
  return { count, ...(await locator.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, own: !!hit && (hit === node || node.contains(hit)), word: node.dataset.word ?? null,
      hit: hit ? `${hit.tagName.toLowerCase()}.${[...hit.classList].join('.')}` : null };
  })) };
}
async function ownCentre(locator, what, options) {
  const probe = await probeCentre(locator, options);
  must(probe.count === 1, `${what}: exactly one element (found ${probe.count})`);
  must(probe.own, `${what}: its centre is the element itself (hit ${probe.hit})`);
  return probe;
}
async function tokenCentre(page, fixture) {
  const probe = await ownCentre(page.locator(`#reader .tok[data-index="${fixture.index}"]`), `${fixture.passage.id} token #${fixture.index}`);
  must(probe.word === fixture.token.b, `${fixture.passage.id} token #${fixture.index} is ${fixture.token.b} (found ${probe.word})`);
  return probe;
}
async function tap(page, fixture) {
  const { x, y } = await tokenCentre(page, fixture);
  await page.mouse.click(x, y);
  await delay(150);
}
/** Real taps climb the word's ladder to its popup (G3: when readings show on touch and the word's own is hidden, the
 * first tap raises the reading in place and the next opens the popup; a word read as written opens it at once); one tap
 * more on the same word opens its full entry. */
async function openPopup(page, fixture) {
  if (await page.locator('#mini .mini-word').count() && await page.locator('#mini .mini-word').textContent() === fixture.token.b) return;
  // Ladder (John, 10-19): the reading, then the English under the word, then the popup — each tap only once the rung before
  // it is seen, each rung past the last
  let rung = null;
  for (let step = 0; step < 3 && rung !== 'stage'; step++) {
    if (step && !['reading', 'gloss'].includes(rung)) break;
    await tap(page, fixture);
    rung = await page.waitForFunction(({ index, word, last }) => {
      if ([...document.querySelectorAll('#mini .mini-word')].some((n) => n.textContent.includes(word))) return 'stage';
      const now = document.querySelector(`#reader .tok[data-index="${index}"]`)?.dataset.ladderRung;
      return ['reading', 'gloss'].includes(now) && now !== last ? now : null;
    }, { index: fixture.index, word: fixture.token.b, last: rung }, { timeout: 15_000 }).then((h) => h.jsonValue()).catch(() => null);
  }
  await page.locator('#mini .mini-word').filter({ hasText: fixture.token.b }).waitFor();
}
async function fullEntry(page, fixture) {
  await openPopup(page, fixture);
  // the second tap on the same word dives (John, 2026-10-14: the popup has no Full entry button)
  await tap(page, fixture);
  await page.locator('#sheet').waitFor();
}
async function press(page, selector, options) {
  const { x, y } = await ownCentre(page.locator(selector), selector, options);
  await page.mouse.click(x, y);
  await delay(150);
}
async function closeIfOpen(page) {
  if (!(await page.locator('#sheet').count())) return;
  await press(page, await entryCloseSelector(page));
  await page.waitForFunction(() => !document.getElementById('sheet'), null, { timeout: 5_000 });
}
const chooserFocus = (page, id) => page.waitForFunction((focusId) => document.querySelector('#sheet #reader-choice')?.dataset.state === 'choose'
  && document.activeElement?.id === focusId, id, { timeout: 5_000 }).catch(() => {});

const tokenState = (page, fixture) => page.evaluate((index) => {
  const node = document.querySelector(`#reader .tok[data-index="${index}"]`);
  if (!node) return null;
  const bare = node.cloneNode(true);
  for (const extra of bare.querySelectorAll('rt, .tok-en')) extra.remove();
  const lines = node.querySelectorAll('.tok-en');
  return { surface: bare.textContent, visibleRuby: [...node.querySelectorAll('rt')].filter((rt) => !rt.classList.contains('hidden-rt'))
    .map((rt) => rt.textContent).join(''), lines: lines.length, line: lines[0]?.outerHTML ?? null,
    // Ladder · the English row's own words, and the state line a selected word speaks (its reading, its English)
    lineText: lines[0]?.textContent.trim() ?? null, state: document.getElementById(`tok-state-${index}`)?.textContent ?? null,
    // a summoned reading lights the word (lit) and the chrome's Save stands for it (tok-current): the
    // original text has neither
    lit: node.classList.contains('lit'), current: node.classList.contains('tok-current'), rung: node.dataset.ladderRung || null,
    // R4 (2026-09-30): the name is the word, the rest is its description — read together, in order. G3 · a word in a
    // roving paragraph speaks only when the keyboard selects it (role group: its aria-label and aria-describedby); idle
    // (role presentation) it carries neither, and its name and description wait in data-prose-label and
    // data-prose-description. Anything else (an idle word still naming itself) reads as no label at all
    hasEn: node.classList.contains('has-en'), role: node.getAttribute('role'), label: (() => {
      const selected = node.getAttribute('role') === 'group';
      if (!selected && (node.hasAttribute('aria-label') || node.hasAttribute('aria-describedby'))) return '';
      const name = selected ? node.getAttribute('aria-label') || '' : node.dataset.proseLabel || '';
      const ids = (selected ? node.getAttribute('aria-describedby') : node.dataset.proseDescription) || '';
      return [name, ...ids.split(/\s+/u).filter(Boolean).map((id) => document.getElementById(id)?.textContent || '')].filter(Boolean).join(' · ');
    })() };
}, fixture.index);

/** G3 · idle words are no focus stops: the keyboard selects one through its paragraph's controller (the paragraph's
 * one Tab stop, Home, then the arrows), as verify-reader-doors does. */
async function selectWord(page, fixture) {
  const position = await page.locator(`#reader .tok[data-index="${fixture.index}"]`).evaluate((node) => {
    const block = node.closest('[data-prose-roving]');
    return { block: [...document.querySelectorAll('#reader [data-prose-roving]')].indexOf(block),
      word: block ? [...block.querySelectorAll('.tok[data-para]')].indexOf(node) : -1 };
  });
  must(position.block >= 0 && position.word >= 0, `${fixture.passage.id} token #${fixture.index} has a place in its paragraph's keyboard order`);
  await page.locator('#reader [data-prose-roving]').nth(position.block).focus();
  await page.keyboard.press('Home');
  for (let step = 0; step < position.word; step += 1) await page.keyboard.press('ArrowRight');
}

const miniState = (page) => page.evaluate(() => {
  const mini = document.getElementById('mini');
  if (!mini) return null;
  return { word: mini.querySelector('.mini-word')?.textContent ?? null, reading: mini.querySelector('.mini-reading')?.textContent ?? null,
    gloss: mini.querySelector('.mini-gloss')?.outerHTML ?? null, text: mini.textContent };
});

/** The reader's capture doors: the mini's 覚 when open — and the bar. S (John, 2026-10-16: "why is the plus bar gone????
 * … how do we know where to add something"): the bar carries one keep, the one Save (#chrome-keep, button.save-one),
 * naming the word last touched, on the slip's own path; still no #reader-take and no capture panel. */
const captureState = (page) => page.evaluate(() => {
  const visible = (node) => {
    if (!node) return false;
    const box = node.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && getComputedStyle(node).visibility !== 'hidden';
  };
  const mini = document.getElementById('mini');
  const miniTake = mini?.querySelector('#mini-take');
  const miniReason = mini?.querySelector('#mini-take-reason');
  return {
    bar: { saves: [...document.querySelectorAll('#app > .chrome button')].filter((n) => n.id === 'reader-take'
        || /^(保存|Save)/u.test((n.textContent || '').trim()) || /^(保存|Save)\b/u.test(n.getAttribute('aria-label') || '')).map((n) => n.id || n.textContent.trim()),
      keep: (() => { const k = document.getElementById('chrome-keep'); return k && { one: k.matches('button.save-one[data-save-one]'),
        word: k.querySelector('.save-bar-word')?.textContent ?? null, held: k.classList.contains('reader-capture-held'), pressed: k.getAttribute('aria-pressed'),
        // Hfix-1A · one Save on screen: while a stage stands the keep steps aside (hidden, its room kept, inert)
        aside: k.hasAttribute('data-aside') && k.inert && getComputedStyle(k).visibility === 'hidden' }; })(),
      panel: !!document.getElementById('capture-panel') },
    mini: mini && { takeDisabled: miniTake ? miniTake.disabled : null, takePressed: miniTake?.getAttribute('aria-pressed') ?? null,
      held: !!miniTake?.classList.contains('reader-capture-held'), describedBy: miniTake?.getAttribute('aria-describedby') ?? null,
      reason: miniReason?.textContent ?? null, reasonVisible: visible(miniReason) },
  };
});

/** One capture door as a learner meets it: present once, enabled (not held), unpressed, its centre itself. */
async function doorState(page, selector, options) {
  const probe = await probeCentre(page.locator(selector), options);
  const state = await page.evaluate((sel) => {
    const node = document.querySelector(sel);
    return node && { disabled: node.disabled, ariaDisabled: node.getAttribute('aria-disabled'),
      held: node.classList.contains('reader-capture-held'), pressed: node.getAttribute('aria-pressed') };
  }, selector);
  return { count: probe.count, own: probe.own, hit: probe.hit ?? null, ...(state || {}) };
}

/** Wait for a word sheet to finish: an entry with its senses in, or the chooser past pending. */
const settleSheet = (page, timeout = 30_000) => page.waitForFunction(() => {
  const sheet = document.getElementById('sheet');
  if (!sheet || sheet.querySelector('.dictionary-opening')) return false;
  const state = sheet.querySelector('#reader-choice')?.dataset.state;
  return state ? state !== 'pending' : !!sheet.querySelector('.senses, .gloss.absent');
}, null, { timeout });

const sheetState = (page) => page.evaluate(() => {
  const sheet = document.getElementById('sheet');
  if (!sheet) return null;
  const choice = sheet.querySelector('#reader-choice');
  const note = sheet.querySelector('#reader-choice-note');
  const reason = sheet.querySelector('#reader-choice-capture');
  const firstSense = sheet.querySelector('.senses .dictionary-sense');
  const firstGloss = firstSense?.querySelector('.dictionary-glosses li, p.gloss') || sheet.querySelector('.senses p.gloss');
  const take = sheet.querySelector('#sheet-take'), foot = sheet.querySelector('#take');
  const headword = sheet.querySelector('.headword');
  const primaryHead = headword?.cloneNode(true);
  primaryHead?.querySelectorAll('.headword-alt').forEach(node => node.remove());
  const visible = (node) => {
    if (!node) return false;
    const box = node.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && getComputedStyle(node).visibility !== 'hidden';
  };
  return {
    node: sheet.dataset.node || null,
    choiceState: choice?.dataset.state ?? null,
    noteSeq: note?.dataset.seq ?? null,
    noteState: note?.dataset.state ?? null,
    noteBy: note?.dataset.by ?? null,
    headword: headword?.textContent ?? null,
    headLabel: primaryHead?.textContent ?? null,
    reading: sheet.querySelector('p.reading')?.textContent ?? null,
    firstGloss: firstGloss?.textContent ?? null,
    senses: !!sheet.querySelector('.senses'),
    detailsIn: !!sheet.querySelector('.senses .dictionary-sense'),
    absent: !!sheet.querySelector('.gloss.absent'),
    warning: !!sheet.querySelector('.dictionary-warning'),
    homographs: !!sheet.querySelector('.dictionary-homographs'),
    candidates: [...sheet.querySelectorAll('.reader-choice-row')].map((row) => ({
      seq: row.dataset.readerChoice ?? null, tag: row.tagName.toLowerCase(), type: row.getAttribute('type'),
      head: row.querySelector('.row-word')?.firstChild?.textContent ?? null,
      reading: row.querySelector('.row-reading')?.textContent ?? null,
      gloss: row.querySelector('.row-gloss')?.textContent ?? null,
    })),
    offers: [...sheet.querySelectorAll('[data-reader-choice], [data-dictionary-entry]')]
      .map((item) => item.dataset.readerChoice ?? item.dataset.dictionaryEntry),
    // R2 · the entry a named page stands for: its homograph row marked active
    active: [...sheet.querySelectorAll('.dictionary-homograph.active')].map((item) => item.dataset.dictionaryEntry),
    glyph: sheet.querySelector('.hero-glyph')?.textContent ?? null,
    title: sheet.querySelector('#reader-choice-title')?.firstChild?.textContent ?? null,
    titleEn: sheet.querySelector('#reader-choice-title .en-inline')?.textContent ?? null,
    more: sheet.querySelector('.reader-choice-more')?.textContent ?? null,
    noneText: sheet.querySelector('#reader-choice-none')?.textContent ?? null,
    mismatchText: sheet.querySelector('#reader-choice-mismatch')?.textContent ?? null,
    unavailable: sheet.querySelector('#reader-choice-unavailable')?.textContent ?? null,
    retry: !!sheet.querySelector('#reader-choice-retry'),
    reason: reason?.textContent ?? null,
    reasonVisible: visible(reason),
    takeDisabled: take ? take.disabled : null,
    takeDescribedBy: take?.getAttribute('aria-describedby') ?? null,
    footDisabled: foot ? foot.disabled : null,
    depth: sheet.querySelector('.sheet-depth')?.textContent ?? null,
    focused: document.activeElement?.id || null,
    text: sheet.textContent,
  };
});
/** What a row keeps as evidence: enough for a control's witness, without the sheet's whole text. */
const observe = (state) => (state ? {
  node: state.node, active: state.active, glyph: state.glyph, choiceState: state.choiceState, noteSeq: state.noteSeq, noteState: state.noteState, noteBy: state.noteBy,
  headword: state.headword, headLabel: state.headLabel, reading: state.reading, firstGloss: state.firstGloss,
  candidates: state.candidates.map(({ seq, head, reading, gloss }) => ({ seq, head, reading, gloss })), more: state.more,
  noneText: state.noneText, focused: state.focused, depth: state.depth, takeDisabled: state.takeDisabled, footDisabled: state.footDisabled,
} : { sheet: null });
const brief = (state) => JSON.stringify(observe(state));
/** An entry the reader matched, as its full sheet displays it: head, exact reading, first sense, and 覚 held — S: the page's
 * one Save (its bar's) held, and no second keep at its foot (footDisabled null: the foot's 覚える, #take, is gone). */
const shows = (state, entry, how) => !!state && state.noteSeq === entry.seq && state.noteState === how
  && state.headLabel === entry.head && state.headword === entry.headword && state.reading === entry.reading
  && state.firstGloss === entry.gloss && state.detailsIn && !state.absent && !state.warning && !state.homographs
  && state.choiceState === null && state.takeDisabled === true && state.footDisabled === null && state.reasonVisible;
const at = (fixture) => `${fixture.passage.id} #${fixture.index} ${fixture.token.s}`;

async function installedRecord(page) {
  for (let attempt = 0; attempt < 40; attempt++) {
    try { return await readAppRecord(page); } catch { await delay(250); }
  }
  return readAppRecord(page); // the last attempt's own error stops the block
}
/** The durable record once `predicate` holds, or at the deadline: a capture that never lands is an observation here. */
async function recordUntil(page, predicate, timeout) {
  const deadline = Date.now() + timeout;
  let current = await readAppRecord(page);
  while (!predicate(current) && Date.now() < deadline) {
    await delay(100);
    current = await readAppRecord(page);
  }
  return { record: current, met: !!predicate(current) };
}
/** The learning roots against the baseline, once the reader's own tap rows show the record is live. */
async function learningSince(page, before) {
  const live = await recordUntil(page, (current) => current.obslog.length > before.obslog.length, 10_000);
  await delay(1_500);
  const now = await readAppRecord(page);
  return { live: live.met, changed: LEARNING_ROOTS.filter((root) => !isDeepStrictEqual(before[root] ?? null, now[root] ?? null)),
    added: now.obslog.slice(before.obslog.length).map((row) => row[1]) };
}

/** Record each declared id exactly once. A body records rows as it observes them. If it stops on an unexpected error,
 * every row it never reached is recorded failed and `unreached`: adjudication reads that as incomplete, never a kill. */
async function block(rec, ids, body) {
  const done = new Set();
  const once = (id, name, pass, detail = '', observed = {}) => {
    if (!ids.includes(id) || done.has(id)) throw new Error(`row ${id} is not declared in this block, or is recorded twice`);
    done.add(id);
    rec(id, name, pass, detail, observed);
  };
  try { await body(once); } catch (error) {
    const unrecorded = ids.filter((id) => !done.has(id));
    for (const id of unrecorded) { done.add(id); rec(id, `${id}: not reached`, false, `stopped: ${error.message}`, { unreached: true }); }
    // an error after the block's last row (a close, say) is still this schedule's failure: it is never dropped
    if (!unrecorded.length)
      rec(`${ids.at(-1)}.after`, `${ids.join(', ')}: an error after the last row`, false, `stopped after its rows: ${error.message}`,
        { unreached: true, afterRows: true });
  }
  for (const id of ids) if (!done.has(id)) { done.add(id); rec(id, `${id}: not recorded`, false, 'the block ended without this row', { unreached: true }); }
}

/* ---------------------------------------------------------------- schedules */
/** G1: one tap shows the complete quick look without inserting a gloss into prose. */
async function coreRun(open, rec) {
  const page = await (await open()).newPage();
  await block(rec, RUN_ROWS.core, async (once) => {
    await openArticle(page, CORE.passage);
    await openPopup(page, CORE);
    const token = await tokenState(page, CORE);
    // Ladder (John, 10-19, a spec change): the taps are the reading, then the English under the word, then the popup; the
    // English stays under the word while the popup stands, and the word speaks it after its reading
    once('G1.popup', `G1 ${at(CORE)}: its taps (the ladder's reading, then its English under it, then its popup) preserve the word, reveal its ruby and its English, and the popup holds the meaning`,
      token?.surface === CORE.token.s && token.visibleRuby === CORE_ENTRY.ruby && token.lines === 1 && token.hasEn && token.lineText === CORE_ENTRY.gloss
        && token.label === `${CORE.token.s} · ${WORD.bi} · ${CORE_ENTRY.reading} · ${CORE_ENTRY.gloss} · ${HINT.bi}`,
      JSON.stringify(token), { token });
    const bar = (await captureState(page)).bar;
    // S · it pinned "the bar carries no Save of its own"; the new truth: one keep in the bar, the one Save, naming the word.
    // Hfix-1A (it pinned that keep standing beside the stage): with the stage open the keep stands aside, still naming it
    once('G1.bar', `G1 with ${CORE.token.s} selected and its stage open, the bar's one keep — the one Save, naming ${CORE.token.b} — stands aside, and no panel`,
      bar.saves.length === 1 && bar.saves[0] === 'chrome-keep' && bar.keep?.one && bar.keep.word === CORE.token.b && !bar.keep.held && bar.keep.aside && !bar.panel,
      JSON.stringify(bar), { bar });
    await openPopup(page, CORE);
    // R3 (Grok 2029) · a slip drawn before its word's sense is at hand shows a quiet "…" until it is (aria-busy, R2's
    // contract): the meaning line is read once the slip is answered, as M.itt's card and the named rows read theirs
    await page.waitForFunction(() => document.getElementById('mini')?.getAttribute('aria-busy') !== 'true', null, { timeout: 30_000 });
    const mini = await miniState(page), take = (await captureState(page)).mini;
    once('G1.mini', `G1 its mini: word ${CORE.token.s}, reading ${CORE_ENTRY.reading}, gloss exactly "${CORE_ENTRY.gloss}"; its 覚 enabled and not held`,
      mini?.word === CORE.token.s && mini.reading === CORE_ENTRY.reading && mini.gloss === `<span class="mini-gloss">${CORE_ENTRY.gloss}</span>`
        && take?.takeDisabled === false && !take.held && take.reason === null, JSON.stringify({ mini, take }), { mini, take });
    await fullEntry(page, CORE);
    await settleSheet(page);
    const entry = await sheetState(page);
    once('G1.entry', `G1 its full sheet displays exactly ${CORE_ENTRY.headword} / ${CORE_ENTRY.reading} / first sense "${CORE_ENTRY.gloss}", complete (senses in, no absence, no warning), the ordinary door (no chooser, no match note, its one Save enabled, no second keep at its foot)`,
      entry?.node === `word:${CORE.token.b}` && entry.headword === CORE_ENTRY.headword && entry.headLabel === CORE_ENTRY.headword
        && entry.reading === CORE_ENTRY.reading && entry.firstGloss === CORE_ENTRY.gloss && entry.detailsIn && !entry.absent && !entry.warning
        && entry.choiceState === null && entry.noteSeq === null && entry.reason === null && entry.takeDisabled === false && entry.footDisabled === null,
      brief(entry), observe(entry));
  });
}

/** A chooser fixture: Full entry lists exactly `choices`; a real click on `pick` opens it as displayed; 戻る, and the keyboard. */
async function chooserFixture(page, once, { fixture, id, choices, pick, pickRow, back = false, keyboard = null }) {
  await fullEntry(page, fixture);
  await settleSheet(page);
  const state = await sheetState(page);
  const listed = state ? state.candidates.map(({ seq, head, reading, gloss }) => ({ seq, head, reading, gloss })) : null;
  once(`${id}.chooser`, `${at(fixture)}: an explicit chooser of exactly ${choices.map((c) => `${c.head}/${c.reading}#${c.seq}`).join(', ')}, in that order, as native buttons, nothing opened by itself, 覚 held`,
    state?.node === `word:${fixture.token.b}` && state.choiceState === 'choose' && state.noteSeq === null && !state.senses
      && canonical(listed) === canonical(choices) && state.candidates.every((c) => c.tag === 'button' && c.type === 'button')
      && state.title === CHOOSER_TITLE.en && state.titleEn === null && state.takeDisabled === true && state.reasonVisible,
    brief(state), observe(state));
  const button = `#reader-choice-${pick.seq}`;
  if ((await page.locator(button).count()) === 1) {
    await press(page, button);
    await settleSheet(page);
    const entry = await sheetState(page);
    once(`${id}.${pickRow}`, `${at(fixture)}: a real click on ${pick.head}/${pick.reading} opens #${pick.seq}, displayed ${pick.headword} (head ${pick.head}) read ${pick.reading}, first sense "${pick.gloss}", 覚 held`,
      shows(entry, pick, 'chosen'), brief(entry), observe(entry));
    if (back) {
      await press(page, '#sheet-back');
      await chooserFocus(page, button.slice(1));
      const returned = await sheetState(page);
      once(`${id}.back`, `${at(fixture)}: 戻る (pointer) returns to the chooser with focus on ${pick.head}'s button`,
        returned?.choiceState === 'choose' && returned.focused === button.slice(1), brief(returned), observe(returned));
    }
  } else {
    // an observed absence, not an error: the rows that need this candidate fail, and the keyboard step still runs
    for (const row of [`${id}.${pickRow}`, ...(back ? [`${id}.back`] : [])])
      once(row, `${row}: needs the chooser's ${pick.head} (#${pick.seq})`, false, `no candidate #${pick.seq} was offered`, observe(state));
  }
  if (keyboard) {
    const other = `#reader-choice-${keyboard.seq}`;
    const current = await sheetState(page);
    if (current?.choiceState !== 'choose' || (await page.locator(other).count()) !== 1) {
      once(`${id}.key`, `${id}.key: needs the chooser's ${keyboard.head} (#${keyboard.seq})`, false, 'no chooser with that candidate', { entry: observe(current) });
    } else {
      await page.locator(other).focus();
      await page.keyboard.press('Enter');
      await settleSheet(page);
      const entryByKey = await sheetState(page);
      await page.locator('#sheet-back').focus();
      await page.keyboard.press('Enter');
      await chooserFocus(page, other.slice(1));
      const backByKey = await sheetState(page);
      once(`${id}.key`, `${at(fixture)}: Enter on ${keyboard.head}'s button opens #${keyboard.seq} displayed exactly ${keyboard.headword} read ${keyboard.reading}, "${keyboard.gloss}"; Enter on 戻る returns focus to that button`,
        shows(entryByKey, keyboard, 'chosen') && backByKey?.choiceState === 'choose' && backByKey.focused === other.slice(1),
        JSON.stringify({ entry: observe(entryByKey), back: observe(backByKey) }), { entry: observe(entryByKey), back: observe(backByKey) });
    }
  }
  await closeIfOpen(page);
}

/** R2 · an inflected token whose door names its entry: Full entry opens that entry's own page (the active homograph row),
 * displayed under the dictionary form as written, read the derived way, its first sense, complete, no chooser and no match
 * note, and its one Save the entry's (not held). */
async function namedFixture(page, once, id, fixture, entry) {
  // R2 · "its door names #…" holds once the full dictionary has answered: the dive waits for the popup's answer
  // (aria-busy cleared), as M.itt's card does. A dive before the answer goes D11's way (the base's path for every
  // inflected word: a reading match, its note, the matched head), which these rows are not about; under load in WebKit
  // the second tap could beat the answer (R2 reader-gloss-final-load50: ゆけ and 分かっ opened by "reading"/"spelling")
  await openPopup(page, fixture);
  await page.waitForFunction(() => document.getElementById('mini')?.getAttribute('aria-busy') !== 'true', null, { timeout: 30_000 });
  await tap(page, fixture);
  await page.locator('#sheet').waitFor();
  await settleSheet(page);
  const state = await sheetState(page);
  once(id, `${at(fixture)}: its door names #${entry.seq}; Full entry opens that entry's own page, displayed ${entry.headword} (head ${entry.head}) read ${entry.reading}, first sense "${entry.gloss}", no chooser or match note, its one Save the entry's`,
    state?.node === `word:${entry.id}` && (entry.only ? state.active.length === 0 : state.active.includes(entry.seq))
      && state.headword === entry.headword && state.headLabel === entry.head
      && state.reading === entry.reading && state.firstGloss === entry.gloss && state.detailsIn && !state.absent && !state.warning
      && state.choiceState === null && state.noteSeq === null && state.candidates.length === 0 && state.takeDisabled === false && state.footDisabled === null,
    brief(state), observe(state));
  await closeIfOpen(page);
}

/** G3/G6: the full-entry door of every lexical case, each article in a fresh document. */
async function matchRun(open, rec) {
  const page = await (await open()).newPage();
  await block(rec, ['M.iu.chooser', 'M.iu.choose', 'M.iu.back'], async (once) => {
    await openArticle(page, IU.passage);
    await chooserFixture(page, once, { fixture: IU, id: 'M.iu', choices: IU_CHOICES, pick: IU_PICK, pickRow: 'choose', back: true });
  });
  await block(rec, ['M.iu.yuu'], async (once) => {
    // r4: lookup()'s alt was computed for いう; beside the chosen head 結う it may never repeat it (結う／結う)
    await openArticle(page, IU.passage);
    await fullEntry(page, IU);
    await settleSheet(page);
    const yuu = IU_CHOICES.find((choice) => choice.head === '結う');
    let entry = null;
    if ((await page.locator(`#reader-choice-${yuu.seq}`).count()) === 1) {
      await press(page, `#reader-choice-${yuu.seq}`);
      await settleSheet(page);
      entry = await sheetState(page);
    }
    once('M.iu.yuu', `${at(IU)}: a real click on 結う/いう opens #${yuu.seq} displayed exactly 結う (no repeated alternate) read いう`,
      entry?.noteSeq === yuu.seq && entry.headword === '結う' && entry.headLabel === '結う' && entry.reading === 'いう',
      brief(entry), observe(entry));
    await closeIfOpen(page);
  });
  await block(rec, ['M.itt.named', 'M.itt.card'], async (once) => {
    // R2 · いっ's dictionary form いう, read いう: of 結う and 言う, the entry whose own first reading is いう (結う reads ゆう first)
    await openArticle(page, ITT.passage);
    await openPopup(page, ITT);
    await page.waitForFunction(() => document.getElementById('mini')?.getAttribute('aria-busy') !== 'true', null, { timeout: 30_000 });
    await delay(300);
    const card = await miniState(page);
    once('M.itt.card', `${at(ITT)}: one tap's card is いう (written as read, said once), "${ITT_ENTRY.gloss}" — the entry its door names`,
      card?.word === 'いう' && card.reading === null && card.gloss === `<span class="mini-gloss">${ITT_ENTRY.gloss}</span>`, JSON.stringify(card), { card });
    await namedFixture(page, once, 'M.itt.named', ITT, ITT_ENTRY);
  });
  await block(rec, ['M.dare.chooser', 'M.dare.tare', 'M.dare.back', 'M.dare.key'], async (once) => {
    await openArticle(page, DARE.passage);
    await chooserFixture(page, once, { fixture: DARE, id: 'M.dare', choices: DARE_CHOICES, pick: DARE_TARE, pickRow: 'tare', back: true, keyboard: DARE_WHO });
  });
  await block(rec, ['M.yuke.named'], async (once) => {
    await openArticle(page, YUKE.passage);
    await namedFixture(page, once, 'M.yuke.named', YUKE, YUKE_ENTRY);
  });
  await block(rec, ['M.hi.cap'], async (once) => {
    await openArticle(page, HI.passage);
    await fullEntry(page, HI);
    await settleSheet(page);
    const state = await sheetState(page);
    const listed = state ? state.candidates.map(({ seq, head, reading, gloss }) => ({ seq, head, reading, gloss })) : null;
    once('M.hi.cap', `${at(HI)}: at most six — exactly the first six of the ${HI_TOTAL} rows that list ひ, in the index's order, and "Showing 6 of ${HI_TOTAL} candidates"`,
      state?.choiceState === 'choose' && canonical(listed) === canonical(HI_FIRST_SIX) && state.more === `Showing 6 of ${HI_TOTAL} candidates`,
      brief(state), observe(state));
    await closeIfOpen(page);
  });
  await block(rec, ['M.wakat.named'], async (once) => {
    await openArticle(page, WAKAT.passage);
    await namedFixture(page, once, 'M.wakat.named', WAKAT, WAKARU_ENTRY);
  });
  await block(rec, ['M.san.kanji'], async (once) => {
    // R2 (the lead's addendum, class 2) · 産 read さん: no entry of 産 is read さん, and さん is 産's on'yomi: the kanji's slip
    // (its meaning from the kanji data, said as a kanji's) and the kanji's page — never 産/うぶ's word entry
    await openArticle(page, SAN.passage);
    await openPopup(page, SAN);
    await page.waitForFunction(() => document.getElementById('mini')?.dataset.kind === 'kanji', null, { timeout: 30_000 }).catch(() => {});
    const card = await page.evaluate(() => ({ kind: document.getElementById('mini')?.dataset.kind ?? null,
      reading: document.querySelector('#mini .mini-reading')?.textContent ?? null, gloss: document.querySelector('#mini .mini-gloss')?.textContent ?? null }));
    await tap(page, SAN);
    await page.locator('#sheet').waitFor();
    // a kanji's page has no senses or choice to settle on: its glyph is its own
    await page.waitForFunction(() => document.querySelector('#sheet .hero-glyph'), null, { timeout: 15_000 });
    const state = await sheetState(page);
    once('M.san.kanji', `${at(SAN)} read ${SAN.token.r}: the kanji's card (${SAN.token.r} · "kanji · ${SAN_KANJI_MEANING}") and the kanji's page — never 産/うぶ #${SAN_ROW}`,
      card.kind === 'kanji' && card.reading === SAN.token.r && card.gloss === `kanji · ${SAN_KANJI_MEANING}` && state?.node === `kanji:${SAN.token.b}`
        && state.glyph === SAN.token.b && !state.offers.includes(SAN_ROW), JSON.stringify({ card, page: observe(state) }), { card, ...observe(state) });
    await closeIfOpen(page);
  });
  await block(rec, ['M.koie.offered'], async (once) => {
    await openArticle(page, KOIE.passage);
    await fullEntry(page, KOIE);
    await settleSheet(page);
    const state = await sheetState(page);
    const listed = state ? state.candidates.map(({ seq, head, reading }) => ({ seq, head, reading })) : null;
    once('M.koie.offered', `${at(KOIE)} read ${KOIE.token.r}: no entry of 小家 is read ${KOIE.token.r}, so its one entry is offered under its own reading, 小家/こいえ #${KOIE_ROW}, the mismatch named; nothing opens by itself and nothing says absent (r4)`,
      state?.node === `word:${KOIE.token.b}` && state.choiceState === 'choose' && state.noteSeq === null && !state.senses
        && canonical(listed) === canonical([{ seq: KOIE_ROW, head: '小家', reading: 'こいえ' }])
        && typeof state.mismatchText === 'string' && state.mismatchText.includes(KOIE.token.r)
        && state.noneText === null && !state.absent && state.takeDisabled === true,
      brief(state), observe(state));
    await closeIfOpen(page);
  });
}

/** G7: a real capture of the core hit through each of its separately wired doors, each in its own context. S: the doors are
 * the card's Save, the page bar's Save and the reader bar's keep — the page's foot (覚える, #take) it pinned is gone. */
async function captureRun(open, rec) {
  // S · with the word touched the bar carries one keep, the one Save naming it (it pinned "no door of its own")
  await block(rec, ['G7.bar.none'], async (once) => {
    const page = await (await open()).newPage();
    await openArticle(page, CORE.passage);
    // G3 · touched: the ladder's taps up to its popup
    await openPopup(page, CORE);
    await page.waitForSelector('#mini #mini-take');
    const bar = (await captureState(page)).bar;
    // Hfix-1A: with the mini open, the bar's keep stands aside (one Save on screen); the reader bar's door is taken folded
    once('G7.bar.none', `G7 with ${CORE.token.s} touched and its mini open, the bar's one Save names it and stands aside, no panel: three doors (the mini's, the page bar's, the reader bar's once folded)`,
      bar.saves.length === 1 && bar.saves[0] === 'chrome-keep' && bar.keep?.one && bar.keep.word === CORE.token.b && bar.keep.aside && !bar.panel, JSON.stringify(bar), { bar });
  });
  const doors = [
    { door: 'mini', name: "the mini's 覚", selector: '#mini-take', prepare: (page) => openPopup(page, CORE) },
    { door: 'sheet', name: "the entry sheet bar's 覚", selector: '#sheet-take', prepare: async (page) => { await fullEntry(page, CORE); await settleSheet(page); } },
    // the word touched, its card put away by Escape: the bar's keep still names it (the slip's Escape keeps the chosen word)
    { door: 'chrome', name: "the reader bar's keep", selector: '#chrome-keep', prepare: async (page) => { await openPopup(page, CORE); await page.keyboard.press('Escape'); await delay(250); } },
  ];
  for (const { door, name, selector, prepare } of doors) {
    await block(rec, [`G7.${door}.door`, `G7.${door}.captured`], async (once) => {
      const page = await (await open()).newPage();
      await openArticle(page, CORE.passage);
      const before = await installedRecord(page);
      await prepare(page);
      const state = await doorState(page, selector, { scroll: true });
      const usable = state.count === 1 && state.own && state.disabled === false && state.ariaDisabled !== 'true' && !state.held;
      once(`G7.${door}.door`, `G7 ${name} on ${at(CORE)}: present once, enabled, not held, unpressed, its centre itself`,
        usable && state.pressed === 'false', JSON.stringify(state), state);
      if (!usable) {
        once(`G7.${door}.captured`, `G7 ${name}: needs a usable door`, false, 'no usable door to press', {});
        return;
      }
      await press(page, selector);
      const { record: after, met } = await recordUntil(page, (current) => current.taken.length > before.taken.length, 8_000);
      const added = after.taken.filter((row) => !before.taken.some((old) => old.t === row.t && old.id === row.id));
      const changed = LEARNING_ROOTS.filter((root) => root !== 'taken' && !isDeepStrictEqual(before[root] ?? null, after[root] ?? null));
      const row = added[0];
      const { ts, started, ...identity } = row || {};
      // M6: the capture is a card at once (started), with no schedule written and nothing else in the learning roots
      once(`G7.${door}.captured`, `G7 ${name} captures ${CORE.token.b} with its source as a card at once, nothing else in the learning roots, no deepWords snapshot`,
        met && added.length === 1 && after.taken.length === before.taken.length + 1 && canonical(identity) === canonical(CAPTURED_ROW)
          && Number.isFinite(ts) && Number.isFinite(started) && changed.length === 0 && !Object.hasOwn(after.deepWords || {}, CORE.token.b),
        JSON.stringify({ added, changed }), { added, changed });
    });
  }
}

/** G5: the no-capture baseline on core misses, one document per article, with real clicks on every held door. */
async function heldRun(open, rec) {
  const page = await (await open()).newPage();
  await block(rec, RUN_ROWS.held, async (once) => {
    await openArticle(page, IU.passage);
    const before = await installedRecord(page);
    await openPopup(page, IU);
    // Q · the bar is read as いう is selected, before any press, and again after the mini's. Once the mini lets a capture
    // through (c8), G2's identity rule holds the bar's keep (a saved いう against an entry not yet named is a conflict),
    // so only the first reading shows the hold c8 removes
    const selected = await captureState(page);
    const mini = selected.mini;
    once('G5.mini-held', `G5 ${at(IU)}: the miss-state mini holds its 覚 and shows why`, mini?.takeDisabled === true && mini.held
      && mini.describedBy === 'mini-take-reason' && mini.reasonVisible && mini.reason === 'So it can’t be saved here.', JSON.stringify(mini), { mini });
    await press(page, '#mini-take');
    const miniAfter = (await captureState(page)).mini;
    once('G5.mini-click', 'G5 a real click on that 覚 leaves it held and unpressed', miniAfter?.takeDisabled === true && miniAfter.held
      && miniAfter.takePressed === 'false', JSON.stringify(miniAfter), { mini: miniAfter });
    const bar = (await captureState(page)).bar;
    // S · it pinned "the bar carries no Save"; the new truth: the bar's one keep names the word and is held with it (its press
    // says why, as the mini does); no panel
    // Hfix-1A: the mini stands, so the keep stands aside with it (one Save on screen)
    once('G5.bar-none', `G5 with ${IU.token.s} selected, the bar's one keep is held with the word, stands aside while the mini stands, and no panel opens: the reason lives in the mini`,
      [selected.bar, bar].every((b) => b.saves.length === 1 && b.saves[0] === 'chrome-keep' && b.keep?.one && b.keep.held && b.keep.aside && !b.panel),
      JSON.stringify({ selected: selected.bar, afterPress: bar }), { bar, selected: selected.bar });
    await fullEntry(page, IU);
    await settleSheet(page);
    await press(page, '#sheet-take');
    const chooser = await sheetState(page);
    once('G5.iu-chooser-held', `G5 ${IU.token.s}'s chooser holds the sheet bar's 覚 under a real click, and says why`,
      chooser?.choiceState === 'choose' && chooser.takeDisabled === true && chooser.reasonVisible, brief(chooser), observe(chooser));
    let entry = null;
    if ((await page.locator(`#reader-choice-${IU_PICK.seq}`).count()) === 1) {
      await press(page, `#reader-choice-${IU_PICK.seq}`);
      await settleSheet(page);
      await press(page, '#sheet-take');
      entry = await sheetState(page);
    }
    once('G5.iu-entry-held', `G5 the chosen ${IU_PICK.head} holds the page's one Save under a real click, and has no second keep`,
      entry?.noteSeq === IU_PICK.seq && entry.takeDisabled === true && entry.footDisabled === null, brief(entry), observe(entry));
    await closeIfOpen(page);
    const afterIu = await learningSince(page, before);
    once('G5.after-iu', 'G5 after いう: the learning roots equal the first snapshot, and the only new rows are tap observations',
      afterIu.live && afterIu.changed.length === 0 && afterIu.added.length > 0 && afterIu.added.every((kind) => kind === 'tap'),
      JSON.stringify(afterIu), afterIu);
    await openArticle(page, DARE.passage);
    await fullEntry(page, DARE);
    await settleSheet(page);
    await press(page, '#sheet-take');
    let tare = null;
    if ((await page.locator(`#reader-choice-${DARE_TARE.seq}`).count()) === 1) {
      await press(page, `#reader-choice-${DARE_TARE.seq}`);
      await settleSheet(page);
      await press(page, '#sheet-take');
      tare = await sheetState(page);
    }
    once('G5.dare-held', `G5 ${DARE.token.s}'s chosen ${DARE_TARE.head} holds the page's one Save under a real click, and has no second keep`,
      tare?.noteSeq === DARE_TARE.seq && tare.takeDisabled === true && tare.footDisabled === null, brief(tare), observe(tare));
    await closeIfOpen(page);
    const afterDare = await learningSince(page, before);
    once('G5.after-dare', 'G5 after だれ: the learning roots still equal the first snapshot, and the only new rows are tap observations',
      afterDare.live && afterDare.changed.length === 0 && afterDare.added.every((kind) => kind === 'tap'), JSON.stringify(afterDare), afterDare);
  });
}

const SCHEDULES = Object.freeze({ core: coreRun, match: matchRun, capture: captureRun, held: heldRun });

/** A candidate schedule: fresh contexts, the candidate's own bytes, rows recorded as verdicts. */
async function candidateSchedule(name) {
  currentCase = `S-${name}`;
  const contexts = [];
  const open = async () => { const context = await newContext(pageErrors); contexts.push(context); return context; };
  try { await SCHEDULES[name](open, record); } catch (error) {
    results.push({ case: currentCase, name: `${currentCase} terminal`, pass: false, detail: error.stack || String(error) });
    console.log(`  FAIL ${currentCase} terminal — ${error.message}`);
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
  }
}

/** A candidate-only case: its own contexts; a terminal failure is recorded and the run goes on. */
async function runCase(name, body) {
  currentCase = name;
  const contexts = [];
  const open = async () => { const context = await newContext(pageErrors); contexts.push(context); return context; };
  try { await body(open); } catch (error) {
    results.push({ case: name, name: `${name} terminal`, pass: false, detail: error.stack || String(error) });
    console.log(`  FAIL ${name} terminal — ${error.message}`);
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
  }
}

async function runControl(spec) {
  currentCase = `C-${spec.name}`;
  const edits = spec.edits.map((key) => ({ key, ...EDITS[key] }));
  const control = { name: spec.name, title: spec.title, run: spec.run,
    edits: edits.map(({ key, file, from, to }) => ({ key, file, from, to, fromSha256: sha256(from), toSha256: sha256(to) })),
    served: [], rows: [], pageErrors: [], setupError: null, error: null, verdict: null, reason: null };
  const rec = (id, name, pass, detail = '', observed) => {
    control.rows.push({ id, name, pass: !!pass, detail, ...(observed === undefined ? {} : { observed }) });
    console.log(`    [${spec.name}] ${pass ? 'ok  ' : 'fail'} ${name}`);
  };
  const contexts = [];
  const open = async () => { const context = await newContext(control.pageErrors, { control, edits }); contexts.push(context); return context; };
  try { await SCHEDULES[spec.run](open, rec); } catch (error) { control.error = error.message; } finally {
    for (const context of contexts) await context.close().catch(() => {});
  }
  [control.verdict, control.reason] = adjudicate(spec, control, { runRows: RUN_ROWS, editFile: (key) => EDITS[key].file, candidateRows: results, foundationIds: F0_IDS });
  check(`C ${spec.name} (${spec.title}) is killed by ${spec.kills.join(' + ')}`, control.verdict === 'killed', `${control.verdict}: ${control.reason}`,
    { id: `C.${spec.name}` });
  return control;
}

try {
  host = await startStaticHost({ site: SITE, port: 0 });
  origin = host.origin;
  browser = await ({ chromium, webkit })[ENGINE].launch();

  currentCase = 'G0';
  {
    const context = await newContext(pageErrors);
    try {
      const page = await context.newPage();
      await page.goto(`${origin}/index.html?entry=shelf`); await ready(page);
      const identity = await (await page.request.get(`${origin}/build-identity.json`)).json();
      manifest = new Map(identity.files.map((row) => [row.path, row.sha256]));
      let head = null; try { head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { /* outside a checkout */ }
      const expected = process.env.KAIRO_EXPECT_GITSHA || head;
      const served = async (path) => sha256(Buffer.from(await (await page.request.get(`${origin}/${path}`)).body()));
      const js = await served('corridor.js'), css = await served('corridor.css');
      check('G0 served build is the expected clean commit (corridor.js and corridor.css)', identity.gitSha === expected && identity.sourceDirty === false
        && js === manifest.get('corridor.js') && css === manifest.get('corridor.css'), `served=${identity.gitSha} expected=${expected}`, { id: 'G0.identity' });
      if (results.some((r) => !r.pass)) throw new Error('identity failed');

      currentCase = 'F0';
      const json = async (path) => {
        const response = await page.request.get(`${origin}/${path}`);
        must(response.ok(), `${path} is served`);
        return response.json();
      };
      const articles = new Map();
      for (const fixture of FIXTURES) {
        if (!articles.has(fixture.passage.id)) articles.set(fixture.passage.id, await json(fixture.passage.file));
        const article = articles.get(fixture.passage.id);
        const token = article.tokens?.[fixture.index];
        check(`F0 ${fixture.passage.id} #${fixture.index} is exactly ${canonical(fixture.token)}`, article.id === fixture.passage.id
          && canonical(token) === canonical(fixture.token), JSON.stringify(token), { id: `F0.${fixture.passage.id}#${fixture.index}` });
      }
      const dict = (await json('data/share_alike/dict.json')).words;
      const words = (await json('data/share_alike/words.json')).words;
      check(`F0 ${CORE.token.b} is a core hit read ${CORE_ENTRY.reading} whose first sense is "${CORE_ENTRY.gloss}"`,
        dict[CORE.token.b]?.r === CORE_ENTRY.reading && dict[CORE.token.b]?.m?.[0] === CORE_ENTRY.gloss, JSON.stringify(dict[CORE.token.b]), { id: 'F0.core' });
      check(`F0 ${MISS_BASES.join(', ')} are core misses; いう has no word-layer gloss (the quick look's miss)`,
        MISS_BASES.every((base) => !Object.hasOwn(dict, base)) && !words[IU.token.b]?.g, JSON.stringify(words[IU.token.b] ?? null), { id: 'F0.misses' });
      const index = await json(INDEX_PATH.slice(1));
      must(Array.isArray(index.entries), 'the served index carries its entries');
      const rowsOf = (form) => index.entries.filter((row) => row[1] === form || row[4].includes(form) || row[5].includes(form));
      const bySeq = new Map(index.entries.map((row) => [String(row[0]), row]));
      const seqs = (form) => rowsOf(form).map((row) => String(row[0])).sort((a, b) => Number(a) - Number(b));
      const lists = (seq, reading) => (bySeq.get(seq)?.[5] || []).some((kana) => hira(kana) === hira(reading));
      // a reading's own written-form restriction, by its exact index: 0 every written form, 1 none, an array the permitted indexes
      const permits = (seq, reading, form) => {
        const row = bySeq.get(seq);
        const k = row?.[5].indexOf(reading) ?? -1, w = row?.[4].indexOf(form) ?? -1;
        return k >= 0 && w >= 0 && (row[11][k] === 0 || (Array.isArray(row[11][k]) && row[11][k].includes(w)));
      };
      check('F0 いう: the rows carrying it are exactly 結う#1254600 and 言う#1587040, and both list いう (結う reads ゆう first)',
        canonical(seqs('いう')) === canonical(['1254600', '1587040']) && lists('1254600', 'いう') && lists('1587040', 'いう')
          && bySeq.get('1254600')[5][0] === 'ゆう' && permits('1254600', 'いう', '結う') && permits('1587040', 'いう', '言う'),
        JSON.stringify(seqs('いう')), { id: 'F0.iu' });
      check('F0 だれ: the rows carrying it are 垂れ/たれ#1370860, 誰#1416830 and ダレ#2665140, each listing だれ; 1370860 lets だれ be written 垂れ; ダレ is kana only',
        canonical(seqs('だれ')) === canonical(['1370860', '1416830', '2665140']) && ['1370860', '1416830', '2665140'].every((seq) => lists(seq, 'だれ'))
          && permits('1370860', 'だれ', '垂れ') && bySeq.get('1370860')[4][1] === '垂' && bySeq.get('2665140')[4].length === 0,
        JSON.stringify(seqs('だれ')), { id: 'F0.dare' });
      check('F0 ゆく: the one row carrying it is 行く#1578850, which lists ゆく (after いく) and lets it be written 行く and 往く',
        canonical(seqs('ゆく')) === canonical(['1578850']) && bySeq.get('1578850')[5][1] === 'ゆく' && permits('1578850', 'ゆく', '行く')
          && permits('1578850', 'ゆく', '往く'), JSON.stringify(seqs('ゆく')), { id: 'F0.yuku' });
      const kanjiData = (await json('data/share_alike/kanji.json')).kanji;
      check(`F0 産: the one row carrying it, #2036160, reads only ウブ/うぶ, never さん; さん is 産's on'yomi in the kanji data, whose meaning is "${SAN_KANJI_MEANING}"`,
        canonical(seqs('産')) === canonical([SAN_ROW]) && bySeq.get(SAN_ROW)[4].includes('産')
          && bySeq.get(SAN_ROW)[5].every((kana) => hira(kana) === 'うぶ') && !lists(SAN_ROW, 'さん')
          && (kanjiData['産']?.on || []).map(hira).includes('さん') && String(kanjiData['産']?.m || '').toLowerCase() === SAN_KANJI_MEANING,
        JSON.stringify({ kana: bySeq.get(SAN_ROW)?.[5], kanji: kanjiData['産'] }), { id: 'F0.san' });
      check(`F0 小家: the one row carrying it, #${KOIE_ROW}, writes 小家 and reads こいえ (first) and しょうか, never しょうけ`,
        canonical(seqs('小家')) === canonical([KOIE_ROW]) && bySeq.get(KOIE_ROW)[5][0] === 'こいえ' && permits(KOIE_ROW, 'こいえ', '小家')
          && !lists(KOIE_ROW, 'しょうけ'), JSON.stringify(bySeq.get(KOIE_ROW)?.slice(0, 6)), { id: 'F0.koie' });
      const hiRows = rowsOf('ひ').filter((row) => row[5].some((kana) => hira(kana) === 'ひ')).map((row) => String(row[0]));
      check(`F0 ひ: ${HI_TOTAL} rows list it, the six expected among them, each with that head and first gloss`,
        hiRows.length === HI_TOTAL && HI_FIRST_SIX.every((c) => hiRows.includes(c.seq) && bySeq.get(c.seq)[4].includes(c.head) && bySeq.get(c.seq)[3] === c.gloss),
        JSON.stringify(hiRows), { id: 'F0.hi' });
      check('F0 分かる and 見込: one row each, 分かる#1606560 read わかる and 見込み#1604480 read みこみ, both writing the base form',
        canonical(seqs('分かる')) === canonical(['1606560']) && permits('1606560', 'わかる', '分かる')
          && canonical(seqs('見込')) === canonical(['1604480']) && permits('1604480', 'みこみ', '見込'), JSON.stringify([seqs('分かる'), seqs('見込')]), { id: 'F0.bases' });
      check('F0 the chooser glosses are the rows\' own summaries', [...IU_CHOICES, ...DARE_CHOICES].every((c) => bySeq.get(c.seq)?.[3] === c.gloss),
        JSON.stringify([...IU_CHOICES, ...DARE_CHOICES].map((c) => bySeq.get(c.seq)?.[3])), { id: 'F0.glosses' });
      const shards = new Map();
      for (let shard = 0; shard < 16; shard++) {
        for (const entry of (await json(`data/share_alike/dict-v2/${shard.toString(16).padStart(2, '0')}.json`)).entries) shards.set(String(entry[0]), entry);
      }
      const firstSenses = Object.fromEntries(Object.keys(FIRST_SENSES).map((seq) => {
        const gloss = shards.get(seq)?.[3]?.[0]?.[10]?.[0];
        return [seq, gloss && !gloss[1] && !gloss[2] ? gloss[0] : null];
      }));
      check('F0 every asserted first sense is the served shard\'s own, unmarked', canonical(firstSenses) === canonical(FIRST_SENSES),
        JSON.stringify(firstSenses), { id: 'F0.senses' });
    } finally {
      await context.close().catch(() => {});
    }
  }

  for (const name of Object.keys(SCHEDULES)) await candidateSchedule(name);

  for (const lang of ['bi', 'ja']) {
    await runCase(`G2 ${lang}`, async (open) => {
      const page = await (await open()).newPage();
      await openArticle(page, IU.passage, `dials=0,1,0&ui=${lang}`);
      // Ladder (John, 10-19, a spec change): いう is written as it is read, so its first tap sets its English under it, and
      // the next opens its popup
      await tap(page, IU);
      const englishShown = await page.waitForFunction((i) => document.querySelector(`#reader .tok[data-index="${i}"]`)?.dataset.ladderRung === 'gloss',
        IU.index, { timeout: 10_000 }).then(() => true, () => false);
      const english = await tokenState(page, IU);
      // Ladder R2 (the lead's spec change, 10-20: "it never shows —; with no gloss at all, show nothing under the word and keep
      // the rung"): いう has no English of its own (several entries read いう), so its rung's row says nothing, never the dash
      check(`G2 ${lang}: one tap sets いう's English rung: the word kept, its row under it saying nothing (no English of its own) and never "—", no popup yet`,
        englishShown && english?.surface === IU.token.s && english.rung === 'gloss' && english.lines === 1 && english.hasEn && english.lineText === ''
          && await page.locator('#mini').count() === 0, JSON.stringify(english), { id: `G2.${lang}.english` });
      await tap(page, IU);
      // R2 · the popup settles once the full dictionary has answered: before, the quick dictionary's miss; after, the entries
      // read いう named (never "Not in the quick dictionary" once it has answered). Waited for, never assumed
      await page.waitForFunction((several) => document.querySelector('#mini .mini-gloss')?.textContent === several, SEVERAL[lang], { timeout: 30_000 }).catch(() => {});
      const one = await tokenState(page, IU), mini = await miniState(page);
      // L · いう is written exactly as it is read, so its popup says it once: no reading line (G2 kanji, below, keeps one)
      check(`G2 ${lang}: the next tap shows the honest dictionary answer in the popup — the entries read いう named once the full dictionary has answered — the word written as it is read saying itself once`,
        mini?.word === IU.token.b && IU.token.r === IU.token.b && mini.reading === null
          // R2: the full dictionary's answer (SEVERAL, never the MISS line). Q (the comb): its Japanese is set by the app's one
          // word rule (a <wbr> between words, a word holding a mark in a no-break .ja-unit, the line marked .ja-flow), and
          // nothing else may differ. SEVERAL names its Japanese heads in both languages (結う · 言う), so the line is
          // .ja-flow in both
          && wordRuleOff(mini.gloss) === `<span class="mini-gloss mini-miss ja-flow">${SEVERAL[lang]}</span>`
          && !mini.text.includes(MISS[lang])
          && !/no gloss yet|語釈なし|No dictionary entry for this spelling\.|この表記の辞書項目はありません。/u.test(mini.text), JSON.stringify(mini), { id: `G2.${lang}.popup` });
      // Ladder: its English row stays under it while the popup stands, and it speaks that rung's English (or the honest miss
      // where the row shows the dash) between its name and its keyboard help
      check(`G2 ${lang}: prose keeps its surface, its English row under it, and its plain word name with its English and keyboard instructions`,
        one?.surface === IU.token.s && one.lines === 1 && one.hasEn && !!one.state && (one.lineText === '—' || one.state.includes(one.lineText))
          && one.label === `${IU.token.s} · ${WORD[lang]} · ${one.state} · ${HINT[lang]}`, JSON.stringify(one), { id: `G2.${lang}.prose` });
      await tap(page, IU);
      await page.locator('#sheet').waitFor();
      // Ladder: the popup's next tap is the page; the word keeps the English its rung set, under the page, and gains no other
      const under = await tokenState(page, IU);
      check(`G2 ${lang}: tapping the same word again opens its full entry, the word under it keeping only its own English row`,
        await page.locator('#mini').count() === 0 && await page.locator('#sheet').count() === 1 && under?.rung === 'page' && under.lines === 1, JSON.stringify(under), { id: `G2.${lang}.dismiss` });
      await closeIfOpen(page);
      // G3 · the page's way back is the stage it came from (verify-word-grammar pins it); folding that stage is the way
      // back to the original text by itself
      const stageReturned = await page.locator('#mini').count() > 0;
      if (stageReturned) { await page.keyboard.press('Escape'); await page.locator('#mini').waitFor({ state: 'detached' }); }
      const back = await tokenState(page, IU);
      check(`G2 ${lang}: closing the entry, then folding its stage, returns the original word by itself: no popup, no summoned reading, nothing lit, no gloss rung`,
        await page.locator('#mini').count() === 0 && back?.surface === IU.token.s && back.visibleRuby === '' && !back.lit && back.lines === 0,
        JSON.stringify({ stageReturned, back }), { id: `G2.${lang}.original` });
      await tap(page, IU);
      const again = await miniState(page), lit = await tokenState(page, IU);
      // G3 · the cycle begins again exactly where the first tap began it: いう is read as written, so the ladder skips its
      // reading rung. Ladder: the first tap set its English under it, and so does this one: no popup, no sheet
      check(`G2 ${lang}: one more tap begins the cycle again: the word's English under it, as the first tap left it, and no popup or sheet`,
        again === null && english?.rung === 'gloss' && lit?.rung === 'gloss' && lit.lit === english.lit && lit.lines === 1 && lit.lineText === english.lineText
          && await page.locator('#sheet').count() === 0, JSON.stringify({ again, lit, first: english }), { id: `G2.${lang}.again` });
      const word = page.locator(`#reader .tok[data-index="${IU.index}"]`);
      await selectWord(page, IU);
      await page.keyboard.press('Escape');
      await page.locator('#mini').waitFor({ state: 'detached' });
      const bare = await tokenState(page, IU);
      check(`G2 ${lang}: Escape on the word puts the popup and its summoned reading away: nothing lit`,
        bare?.surface === IU.token.s && bare.visibleRuby === '' && !bare.lit && bare.lines === 0, JSON.stringify(bare), { id: `G2.${lang}.escape-word` });
      await selectWord(page, IU);
      // Ladder: the keyboard climbs the same rungs: Enter sets its English, Enter again opens the popup
      await page.keyboard.press('Enter');
      const keyEnglish = await page.waitForFunction((i) => document.querySelector(`#reader .tok[data-index="${i}"]`)?.dataset.ladderRung === 'gloss',
        IU.index, { timeout: 10_000 }).then(() => true, () => false);
      const keyEarly = await page.locator('#mini').count();
      await page.keyboard.press('Enter');
      await page.locator('#mini').waitFor();
      check(`G2 ${lang}: Enter sets the word's English, then Enter opens the popup and focuses the word, its door into the full entry, for an unsavable word`,
        keyEnglish && keyEarly === 0 && await page.locator('#mini .mini-word[data-action="entry.open"]').evaluate(node => node === document.activeElement),
        JSON.stringify({ keyEnglish, keyEarly }), { id: `G2.${lang}.keyboard` });
      await page.keyboard.press('Escape');
      await page.locator('#mini').waitFor({ state: 'detached' });
      const after = await tokenState(page, IU);
      check(`G2 ${lang}: Escape inside the popup returns focus to the original word, its summoned reading gone: nothing lit`,
        await word.evaluate(node => node === document.activeElement) && after?.visibleRuby === '' && !after.lit && after.lines === 0,
        JSON.stringify(after), { id: `G2.${lang}.escape` });
      // L · the same run, a kanji word: its popup keeps the reading line (厳しい read きびしい), so hiding every reading
      // cannot pass G2
      // G3 · the kanji word's ladder: its reading in place, then its popup
      await openPopup(page, CORE);
      const kanji = await miniState(page);
      check(`G2 ${lang}: in the same article a kanji word's popup keeps its reading line (${CORE.token.s} ${CORE.token.r})`,
        kanji?.word === CORE.token.b && kanji.reading === CORE.token.r, JSON.stringify(kanji), { id: `G2.${lang}.kanji-reading` });
      await closeIfOpen(page);
    });
  }

  await runCase('G4', async (open) => {
    const context = await open();
    const fail = (route) => {
      faults.index500 += 1;
      return route.fulfill({ status: 500, contentType: 'application/json', body: '{"syntheticFailure":"verify-reader-gloss G4"}' });
    };
    await context.route(isIndex, fail);
    const page = await context.newPage();
    await openArticle(page, IU.passage);
    await fullEntry(page, IU);
    await settleSheet(page);
    const down = await sheetState(page);
    check('G4 the 500 on the index demonstrably fired', faults.index500 > 0, `index 500s: ${faults.index500}`, { id: 'G4.fired' });
    check('G4 Full entry on いう shows the honest unavailable state with a retry', down?.choiceState === 'unavailable'
      && down.unavailable === UNAVAILABLE && down.retry, brief(down), { id: 'G4.unavailable' });
    check('G4 nothing opens and nothing is offered; 覚 is held and says why', down?.noteSeq === null && down.candidates.length === 0
      && !down.senses && down.takeDisabled === true && down.reasonVisible, brief(down), { id: 'G4.nothing' });
    await closeIfOpen(page);
    await openPopup(page, CORE);
    const core = await miniState(page);
    check('G4 with the index down, the core hit still glosses', core?.gloss === `<span class="mini-gloss">${CORE_ENTRY.gloss}</span>`, JSON.stringify(core),
      { id: 'G4.core' });
    await openPopup(page, IU);
    const miss = await miniState(page);
    check('G4 with the index down, いう still says its honest miss', miss?.gloss === `<span class="mini-gloss mini-miss">${MISS.bi}</span>`, JSON.stringify(miss),
      { id: 'G4.miss' });
    const seenFaults = faults.index500;
    await fullEntry(page, IU);
    await settleSheet(page);
    const again = await sheetState(page);
    check('G4 reopening Full entry asks the index again and is still honestly unavailable', again?.choiceState === 'unavailable'
      && faults.index500 > seenFaults, `${brief(again)} · index 500s: ${faults.index500}`, { id: 'G4.again' });
    await context.unroute(isIndex, fail);
    await press(page, '#reader-choice-retry');
    await settleSheet(page);
    const recovered = await sheetState(page);
    check('G4 once the fault clears, the retry lists いう\'s two candidates', recovered?.choiceState === 'choose'
      && canonical(recovered.candidates.map((c) => c.seq)) === canonical(IU_CHOICES.map((c) => c.seq)), brief(recovered), { id: 'G4.recovered' });
  });

  await runCase('G4 stale', async (open) => {
    const context = await open();
    let release = () => {};
    const gate = new Promise((done) => { release = done; });
    const heldIndex = async (route) => {
      faults.indexHeld += 1;
      await gate;
      try { await route.continue(); } catch { /* the context closed first */ }
    };
    await context.route(isIndex, heldIndex);
    try {
      const page = await context.newPage();
      await openArticle(page, IU.passage);
      await fullEntry(page, IU);
      for (let attempt = 0; attempt < 60 && !faults.indexHeld; attempt++) await delay(250);
      must(faults.indexHeld > 0, 'the index request reached the held route');
      const pending = await sheetState(page);
      check('G4 stale: いう waits on the held index (the existing opening line)', pending?.choiceState === 'pending', brief(pending), { id: 'G4s.pending' });
      await press(page, '#sheet-back');
      await page.waitForFunction(() => !document.getElementById('sheet'), null, { timeout: 5_000 });
      await fullEntry(page, MIKOMI);
      await page.waitForFunction(() => document.querySelector('#sheet')?.dataset.node === 'word:見込'
        && document.querySelector('#sheet #reader-choice')?.dataset.state === 'pending', null, { timeout: 5_000 });
      release();
      await settleSheet(page);
      const first = await sheetState(page);
      await delay(1_000);
      const later = await sheetState(page);
      check(`G4 stale: the released index paints 見込's own entry, #${MIKOMI_ENTRY.seq} displayed ${MIKOMI_ENTRY.headword} read ${MIKOMI_ENTRY.reading}`,
        first?.node === 'word:見込' && shows(first, MIKOMI_ENTRY, 'single') && first.noteBy === MIKOMI_ENTRY.by, brief(first), { id: 'G4s.mikomi' });
      check('G4 stale: いう\'s abandoned answer opens nothing and paints nothing', [first, later].every((state) => state?.node === 'word:見込'
        && state.noteSeq === MIKOMI_ENTRY.seq && state.depth === null && !state.offers.includes(IU_PICK.seq)), `${brief(first)} → ${brief(later)}`,
      { id: 'G4s.no-stale' });
    } finally {
      release();
    }
  });

  for (const spec of CONTROLS) controls.push(await runControl(spec));
} catch (error) {
  results.push({ case: currentCase, name: `terminal (${currentCase})`, pass: false, detail: error.stack || String(error) });
  console.log(`  FAIL terminal in ${currentCase} — ${error.message}`);
} finally {
  await browser?.close().catch((error) => results.push({ name: 'browser · cleanup', pass: false, detail: error.message }));
  await host?.close().catch((error) => results.push({ name: 'host · cleanup', pass: false, detail: error.message }));
  if (pageErrors.length) results.push({ name: 'no uncaught page errors', pass: false, detail: JSON.stringify(pageErrors) });
  writeFileSync(resolve(EVIDENCE, 'reader-gloss.json'), JSON.stringify({
    origin, engine: ENGINE, fixtures: { FIXTURES, IU_CHOICES, IU_PICK, DARE_CHOICES, DARE_TARE, DARE_WHO, YUKE_ENTRY, WAKARU_ENTRY, MIKOMI_ENTRY, HI_FIRST_SIX,
      HI_TOTAL, SAN_ROW, CORE_ENTRY, CAPTURED_ROW, FIRST_SENSES },
    faults, results, controls, pageErrors, lastCase: currentCase,
  }, null, 2) + '\n');
}
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed · evidence ${EVIDENCE}`);
process.exit(failed.length ? 1 : 0);
