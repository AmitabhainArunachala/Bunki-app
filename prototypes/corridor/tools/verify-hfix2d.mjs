#!/usr/bin/env node
/** Hfix-2d · the word page's parts of speech and kanji keywords in 日本語 and plain English, plus Guided's
 * start box (X-17, X-18, X-3b). Real WebKit 390×844 touch + Chromium 1440×900, browser.version() logged.
 * Round 3 (the r2 critic's two must-fix items): the usage tags' ink keeps C1 contrast in every world, and
 * a kanji row's okurigana comes only from the kana the word itself writes. Round 4 (the r3 critic's open
 * item): the matcher backtracks, so one kanji's reading can no longer swallow the next kanji's kana
 * (一月 ひと・つき, 口調 ク・チョウ, 黒色 くろ・いろ — the r3 spans ひとつ/くち/くろい left a blank row).
 *
 *   P   the packet words in both modes: each .sense-pos line is the plain form for the sense's own
 *       tags — JA: the school terms (名詞, 動詞（五段・他動詞）, 動詞（一段・他動詞）, する動詞（他動詞）,
 *       い形容詞, な形容詞, 副詞); EN: one plain line, no parentheses, no romaji ("godan verb, transitive").
 *       です・だ read 助動詞（断定） once (r3); ずる verbs read 動詞（サ変・ずる・他動詞） (r3).
 *   K   the word page's kanji rows, each compared as the exact text of its .row-main. In 日本語 a row reads
 *       the kanji's own sound in this word (or nothing), never English. In EN the row keeps that sound
 *       and English follows only where this word supports it (b328ae0b1 and fae5875a8, 2026-12-17;
 *       cd4661dbf, 2026-12-26): a sense of the kanji that one of the word's own first two translations
 *       contains (書く か（く）write; 勉強 ベン・キョウ and no English, "study, diligence" hold neither
 *       kanji's sense; 来る none either, "come" alone is too general to stand as a sense), or, where the
 *       dictionary entry has one plain sense and its sounds align, the labelled keyword (食べ物
 *       た · Dictionary keyword food). A word that is one kanji leads with that kanji's own name, then the
 *       sound, then a supported sense that differs from the name (本 Bookホン, 形 Shapeかたちform).
 *       Okurigana only from the written word (r3): 時々 とき (the 々 stops it), 三つ みっ（つ）, 四つ
 *       よっ（つ）, 羽 はね, 形 かたち, 試合・場合 あい, plus 暖かい あたた（かい） (the longest kun), 組合
 *       くみ (no okurigana claimed inside a compound). A sound the entry verifies is the kanji's own
 *       part alone (食べ物 た: the べ is the word's), and two kanji that meet at a doubled consonant
 *       read as they sound (一生 イッ・ショウ). Label surfaces (.sense-pos, the rows' .row-main,
 *       .eyebrow) carry no Latin in 日本語 mode beyond the licence identifiers.
 *   C   the quiet usage tags keep C1: .sense-usage reads ≥ 4.5:1 against its sheet in all 11 worlds (r3;
 *       r2's opacity 0.75 read 3.2–4.4 in 8 of them).
 *   G   Guided's begin control fits the first viewport. The instructions, action and summary fill
 *       the panel below the heading. The desktop arrival keeps the phone's measure.
 *
 * Usage: KAIRO_SITE_DIR=<built site> KAIRO_ARTIFACT_SHA256=<sha> KAIRO_EXPECT_GITSHA=<sha> \
 *          KAIRO_GATE_RUN_ID=<fresh nonce> KAIRO_BROWSER=webkit|chromium node prototypes/corridor/tools/verify-hfix2d.mjs
 * Controls (page.route, no disk copies): --control pos-revert (base's tag join → P red), --control
 * keyword-revert (English keyword in 日本語 → K red), --control preview-removed (G red), --control
 * baseline-label (G centring red), --control usage-dim (the r2 opacity back → C red).
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { chromium, webkit } from 'playwright-core';
import { startCorridorDev } from '../../../scripts/serve-corridor-dev.mjs';
import { resolveCorridorEvidence } from '../../../scripts/resolve-corridor-site.mjs';
import { silenceBrowserAudio } from './browser-audio-silence.mjs';

const args = process.argv.slice(2);
const CONTROLS = new Set(['pos-revert', 'keyword-revert', 'preview-removed', 'baseline-label', 'usage-dim']);
assert(args.length === 0 || (args.length === 2 && args[0] === '--control' && CONTROLS.has(args[1])), 'Usage: verify-hfix2d.mjs [--control <known control>]');
const CONTROL = args.length ? args[1] : null;
const engine = process.env.KAIRO_BROWSER;
assert(['chromium', 'webkit'].includes(engine), 'Select exactly one native KAIRO_BROWSER');
const expectSha = process.env.KAIRO_EXPECT_GITSHA;
assert.match(expectSha || '', /^[a-f0-9]{40}$/u, 'KAIRO_EXPECT_GITSHA is required');
const runId = process.env.KAIRO_GATE_RUN_ID;
assert(typeof runId === 'string' && runId.trim().length > 0, 'KAIRO_GATE_RUN_ID is required');
assert(process.env.KAIRO_SITE_DIR, 'KAIRO_SITE_DIR must select the already built artifact');
assert.match(process.env.KAIRO_ARTIFACT_SHA256 || '', /^[a-f0-9]{64}$/u, 'KAIRO_ARTIFACT_SHA256 is required');
const ENGINES = { [engine]: engine === 'webkit' ? webkit : chromium };
const browserVersions = {};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const verifierSha256 = sha256(readFileSync(new URL(import.meta.url)));
const helperPaths = [
  "scripts/serve-corridor-dev.mjs",
  "scripts/resolve-corridor-site.mjs",
  "prototypes/corridor/tools/browser-audio-silence.mjs",
  "prototypes/bunki-desktop/lib/static-host.cjs",
  "prototypes/bunki-desktop/lib/artifact.cjs"
];
const helperSha256 = Object.fromEntries(helperPaths.map(file => [file, sha256(readFileSync(new URL('../../../' + file, import.meta.url)))]));
const out = resolveCorridorEvidence();
assert.equal(readdirSync(out).length, 0, 'Use a fresh Hfix-2d evidence directory');
const shots = join(out, 'shots');
mkdirSync(shots, { recursive: true });
const host = await startCorridorDev(0);
const ORIGIN = host.origin;

const checks = [];
const check = (name, pass, detail = '') => {
  checks.push({ name, pass: !!pass, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) });
  console.log(`  ${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? `  — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// row.ja / row.en · the exact text of each kanji row's .row-main, in printed order; its parts stand with no space
// between them, as textContent gives them. 日本語: the kanji's sound in this word, '' where the reading gives none.
// EN: [the kanji's own name, only when the word is that one kanji] + the same sound + [the labelled
// "Dictionary keyword …", or a sense of the kanji that one of the word's first two translations contains].
// Each value was derived from the rule and the built data, then compared with the page (header, K).
const WORDS = [
  { q: '書く', ja: ['動詞（五段・他動詞）'], en: ['godan verb, transitive'], jaCount: 1, enCount: 1, row: { ja: ['か（く）'], en: ['か（く）write'] } },
  { q: '食べる', ja: ['動詞（一段・他動詞）'], en: ['ichidan verb, transitive'], jaCount: 1, enCount: 1, row: { ja: ['た（べる）'], en: ['た（べる）eat'] } },
  { q: '勉強', ja: ['名詞', '名詞 · する動詞（他動詞）', '名詞 · する動詞（自動詞）', '名詞 · する動詞（自動詞・他動詞）'],
    en: ['noun', 'noun · suru verb, transitive', 'noun · suru verb, intransitive', 'noun · suru verb, intransitive and transitive'],
    jaCount: 4, enCount: 4, row: { ja: ['ベン', 'キョウ'], en: ['ベン', 'キョウ'] } },
  { q: '高い', ja: ['い形容詞'], en: ['i-adjective'], jaCount: 1, enCount: 1, row: { ja: ['たか（い）'], en: ['たか（い）high'] } },
  { q: '静か', ja: ['な形容詞'], en: ['na-adjective'], jaCount: 1, enCount: 1, row: { ja: ['しず（か）'], en: ['しず（か）quiet'] } },
  { q: '本', ja: ['名詞', '接頭辞', '助数詞'], en: ['noun', 'prefix', 'counter'], jaCount: 3, enCount: 3,
    usage: { ja: ['〔スポーツ〕', '〔武道〕'], en: ['sports', 'martial arts'] }, row: { ja: ['ホン'], en: ['Bookホン'] } },
  { q: 'ため', ja: ['名詞 · 副詞'], en: ['noun · adverb'], jaCount: 1, enCount: 1,
    usage: { ja: ['〔ふつうかなで書く〕'], en: ['usually written in kana'] }, entryWide: true, row: { ja: ['ため'], en: ['Doためgood'] } },
  { q: '来る', ja: ['動詞（カ変・自動詞）', '補助動詞（カ変）'], en: ['kuru verb, intransitive', 'kuru subsidiary verb'], row: { ja: ['く（る）'], en: ['く（る）'] } },
  { q: '見る', ja: ['動詞（一段・他動詞）', '補助動詞（一段）'], en: ['ichidan verb, transitive', 'ichidan subsidiary verb'], row: { ja: ['み（る）'], en: ['み（る）see'] } },
  { q: 'ゆっくり', ja: ['副詞', '副詞（と） · する動詞', '副詞 · する動詞'], en: ['adverb', 'to-adverb · suru verb', 'adverb · suru verb'],
    usage: { ja: ['〔擬音語・擬態語〕'], en: ['onomatopoeic or mimetic word'] }, row: { ja: [], en: [] } },
  // r3 · the copula reads 助動詞（断定） once (r2 printed 助動詞 twice), and a ずる verb names サ変
  { q: 'です', ja: ['助動詞（断定）'], en: ['copula'], row: { ja: [], en: [] } },
  { q: '信ずる', ja: ['動詞（サ変・ずる・他動詞）'], en: ['zuru verb, transitive'], row: { ja: ['シン'], en: ['シン'] } },
  // r3 · okurigana only from the kana the word itself writes: the 々 stops it (時々), the written kana
  // decides the parens (三つ, 四つ), none is invented from the reading (羽, 形, 試合, 場合)
  { q: '時々', row: { ja: ['とき'], en: ['とき'] } },
  { q: '三つ', row: { ja: ['みっ（つ）'], en: ['みっ（つ）three'] } },
  { q: '四つ', row: { ja: ['よっ（つ）'], en: ['よっ（つ）four'] } },
  { q: '羽', row: { ja: ['はね'], en: ['Feathersはね'] } },
  { q: '形', row: { ja: ['かたち'], en: ['Shapeかたちform'] } },
  { q: '試合', row: { ja: ['シ', 'あい'], en: ['シ', 'あい'] } },
  { q: '場合', row: { ja: ['ば', 'あい'], en: ['ば', 'あい'] } },
  // r3, my three: the longest kun wins (暖かい), and inside a compound no okurigana is claimed (組合). 食べ物
  // and 組合 are one-sense entries whose sounds align, so the entry's own sound stands: the kanji's part alone
  // (食べ物 た, no longer た（べ）), with the labelled keyword in EN where one kanji alone owns the translation
  { q: '暖かい', row: { ja: ['あたた（かい）'], en: ['あたた（かい）'] } },
  { q: '食べ物', row: { ja: ['た', 'もの'], en: ['たDictionary keyword food', 'もの'] } },
  { q: '組合', row: { ja: ['くみ', 'あい'], en: ['くみDictionary keyword association', 'あい'] } },
  // r4 · a reading may not swallow the next kanji's kana: the backtracking split leaves every kanji its own
  { q: '一月', row: { ja: ['ひと', 'つき'], en: ['ひとone', 'つきmonth'] } },
  { q: '口調', row: { ja: ['ク', 'チョウ'], en: ['ク', 'チョウtone'] } },
  { q: '黒色', row: { ja: ['くろ', 'いろ'], en: ['くろblack', 'いろ'] } },
  // r4 fix · a path completes only at the end of the reading, stepping the word's own kana, and no kanji
  // matches after a blank: 男の人 splits おとこ・ひと (the の is stepped), 狩人's 人 stays an honest blank. 一生 was
  // blank too until two kanji that meet at a doubled consonant were read as they sound (イッ・ショウ, b328ae0b1)
  { q: '男の人', row: { ja: ['おとこ', 'ひと'], en: ['おとこ', 'ひと'] } },
  { q: '一生', row: { ja: ['イッ', 'ショウ'], en: ['イッ', 'ショウlife'] } },
  { q: '狩人', row: { ja: ['かり', ''], en: ['かり', ''] } },
];
const JA_PLAIN = /^[ぁ-ゖァ-ヶー一-鿯々〇〻（）・·０-９ ]+$/u; // no Latin on a JA label: kana, kanji, parens, ・/·, spaces, full-width digits
const EN_PLAIN = /^[a-z][a-z ·,'-]*$/u; // one plain English line, no parentheses, no romaji tags
const ROMAJI = /futsuumeishi|keiyoushi|tokubetsu|jisho|verb \(/iu; // the defect signatures: full entity names, a parenthesised verb class

async function session(browserType, { width, height, ui, theme }) {
  const browser = await browserType.launch();
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 500, hasTouch: width < 500,
    serviceWorkers: 'block', reducedMotion: 'no-preference', locale: 'ja-JP' });
  await silenceBrowserAudio(context);
  if (theme) await context.addInitScript((t) => { try { localStorage.setItem('kairo-theme', t); } catch {} }, theme);
  await context.route('**/*', (route) => (new URL(route.request().url()).origin === ORIGIN ? route.continue() : route.abort()));
  if (CONTROL === 'pos-revert') {
    await context.route('**/corridor.js', async (route) => {
      const text = await (await route.fetch()).text();
      const edited = text.replace('const pos = posLine(partOfSpeech);', 'const pos = partOfSpeech.map(dictionaryTag).join(\' · \');');
      if (edited === text) throw new Error('pos-revert anchor missing');
      return route.fulfill({ body: edited, contentType: 'text/javascript' });
    });
  }
  if (CONTROL === 'keyword-revert') {
    await context.route('**/corridor.js', async (route) => {
      const text = await (await route.fetch()).text();
      // the old screen back: every row carries the kanji's isolated English keyword again, in both modes
      const anchor = "sense: String(senses[charIndex]?.meaning || '').trim(), kin: line };";
      const edited = text.replace(anchor, "sense: String(D.kanji[c]?.m || ''), kin: line };");
      if (edited === text) throw new Error('keyword-revert anchor missing');
      return route.fulfill({ body: edited, contentType: 'text/javascript' });
    });
  }
  if (CONTROL === 'preview-removed' || CONTROL === 'baseline-label') {
    await context.route('**/guided-session.css', async (route) => {
      const text = await (await route.fetch()).text();
      // Keep the control name. Hide the current instructions in place, leaving an empty stretch.
      const extra = CONTROL === 'preview-removed'
        ? '\n.gs-arrival .gs-lede { visibility: hidden !important; }'
        : '\n.gs-button { align-items: baseline !important; }';
      return route.fulfill({ body: `${text}${extra}`, contentType: 'text/css' });
    });
  }
  if (CONTROL === 'usage-dim') {
    // the r2 defect back: the quiet tags at 0.75 read 3.2–4.4:1 in 8 of the 11 worlds
    await context.route('**/corridor.css', async (route) => {
      const text = await (await route.fetch()).text();
      return route.fulfill({ body: `${text}\n.senses .sense-usage { opacity: 0.75 !important; }`, contentType: 'text/css' });
    });
  }
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error?.message || error).slice(0, 200)));
  return { browser, context, page, pageErrors, close: () => browser.close() };
}

async function wordFacts(page, word, ui) {
  await page.goto(`${ORIGIN}/index.html?entry=drift&room=shelf&ui=${ui}`);
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60_000 });
  await page.locator('#chrome-search').click();
  await page.locator('#nav-search-input').fill(word);
  await page.locator('.nav-search-row').first().waitFor({ timeout: 15_000 });
  await page.locator('.nav-search-row').first().click();
  await page.locator('#sheet').waitFor({ timeout: 15_000 });
  // the full source senses arrive with the detail shard; the core summary shows until then
  await page.locator('#sheet .dictionary-senses').first().waitFor({ timeout: 15_000 }).catch(() => {});
  await sleep(600);
  return page.evaluate(() => ({
    pos: [...document.querySelectorAll('#sheet .sense-pos')].map((n) => n.textContent.trim()),
    usage: [...document.querySelectorAll('#sheet .sense-usage')].map((n) => n.textContent.trim()),
    rows: [...document.querySelectorAll('#sheet [data-kanjirow]')].map((n) => ({ glyph: n.dataset.kanjirow, main: n.querySelector('.row-main')?.textContent.trim() ?? '' })),
    labels: [...document.querySelectorAll('#sheet .eyebrow, #sheet .sense-pos, #sheet .sense-usage, #sheet [data-kanjirow] .row-main')].map((n) => n.textContent.trim()),
  }));
}

async function wordRows(engine, browserType, word) {
  for (const ui of ['ja', 'bi']) {
    const s = await session(browserType, { width: 390, height: 844, ui });
    const facts = await wordFacts(s.page, word.q, ui).catch((error) => ({ error: String(error?.message || error).split('\n')[0] }));
    const lang = ui === 'ja' ? 'ja' : 'en';
    if (facts.error) { check(`P · ${engine} · ${word.q} · ${lang} · the word page opens`, false, facts.error); await s.close(); continue; }
    const want = word[lang];
    if (want) {
      check(`P · ${engine} · ${word.q} · ${lang} · parts of speech in the plain ${lang === 'ja' ? 'school terms' : 'one-line English'}`,
        JSON.stringify([...new Set(facts.pos)].sort()) === JSON.stringify([...want].sort()), facts.pos);
      const wantCount = word[`${lang}Count`];
      if (wantCount) check(`P · ${engine} · ${word.q} · ${lang} · a sense's line prints only when it changes (${wantCount})`,
        facts.pos.length === wantCount, facts.pos);
      for (const line of facts.pos)
        check(`P · ${engine} · ${word.q} · ${lang} · the pos line holds parts of speech only ("${line.slice(0, 30)}")`,
          lang === 'ja' ? !/スポーツ|武道|ふつうかな|通常|丁寧語|擬音語/u.test(line) : !/sports|martial|usually written|polite|onomatopoeic|mimetic/iu.test(line), line);
    }
    if (word.usage) {
      const wantUsage = word.usage[lang];
      const bare = (line) => wantUsage.map((u) => u.replace(/[〔〕]/gu, '')).find((u) => line === u || line === `〔${u}〕` || line.includes(u));
      const matched = [...new Set(facts.usage.map(bare).filter(Boolean))];
      check(`U · ${engine} · ${word.q} · ${lang} · the usage tags sit beside their sense as quiet tags${word.entryWide ? ', once at the entry' : ''}`,
        JSON.stringify(matched.sort()) === JSON.stringify([...wantUsage].map((u) => u.replace(/[〔〕]/gu, '')).sort()) &&
          (lang !== 'ja' || wantUsage.every((u) => facts.usage.includes(u))),
        facts.usage);
      if (word.entryWide) check(`U · ${engine} · ${word.q} · ${lang} · the entry-wide tag shows exactly once`,
        facts.usage.filter(bare).length === 1, facts.usage);
    }
    for (const line of facts.pos) {
      if (lang === 'ja') check(`P · ${engine} · ${word.q} · ja · no Latin in "${line.slice(0, 24)}"`, JA_PLAIN.test(line), line);
      else check(`P · ${engine} · ${word.q} · en · plain, no romaji in "${line.slice(0, 28)}"`, EN_PLAIN.test(line) && !ROMAJI.test(line), line);
    }
    const wantRows = word.row[lang];
    if (wantRows.length || facts.rows.length) {
      check(`K · ${engine} · ${word.q} · ${lang} · the kanji rows read ${lang === 'ja' ? 'the kanji’s own readings (or nothing)' : 'the in-word sound, then only the English this word supports (a lone kanji: its name first)'}`,
        JSON.stringify(facts.rows.map((r) => r.main)) === JSON.stringify(wantRows), facts.rows);
      if (lang === 'ja') for (const row of facts.rows) check(`K · ${engine} · ${word.q} · ja · no Latin beside ${row.glyph}`, !/[A-Za-z]/u.test(row.main), row.main);
    }
    if (lang === 'ja') {
      const latin = facts.labels.flatMap((line) => line.match(/[A-Za-z][A-Za-z0-9-]{1,}/gu) || []).filter((token) => !/^(JMdict|EDRDG|CC|BY|SA|JLPT|N[1-5]|Kodansha)$/u.test(token));
      check(`K · ${engine} · ${word.q} · ja · the label surfaces carry no English`, latin.length === 0, latin.slice(0, 8));
    }
    check(`P · ${engine} · ${word.q} · ${lang} · no page error`, s.pageErrors.length === 0, s.pageErrors);
    await s.close();
  }
}

// r3 · C1 for the quiet usage tags: .sense-usage composited (its colour × every ancestor's opacity) over the
// nearest opaque background must read ≥ 4.5:1 in every world. Colours go through a 1×1 canvas so any CSS
// colour function resolves to rgba.
const WORLDS = [['hokusai', '藍'], ['sumi', '墨'], ['shu', '朱'], ['akafuji', '赤'], ['iwa', '柿'], ['nami', '浪'],
  ['keyblock', '板'], ['hakuu', '雷'], ['rokusho', '漆'], ['yoru', '金'], ['kaku', '殻']];
async function contrastRows(engine, browserType) {
  for (const [world, seal] of WORLDS) {
    const s = await session(browserType, { width: 390, height: 844, ui: 'ja', theme: world });
    try {
      await wordFacts(s.page, '本', 'ja');
      const m = await s.page.evaluate(() => {
        const cv = document.createElement('canvas'); cv.width = 1; cv.height = 1;
        const g = cv.getContext('2d', { willReadFrequently: true });
        const rgba = (css) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = css; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 }; };
        const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
        const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
        const el = [...document.querySelectorAll('#sheet .sense-usage')].find((n) => n.offsetParent);
        if (!el) return { missing: true };
        let opacity = 1;
        for (let n = el; n; n = n.parentElement) opacity *= Number(getComputedStyle(n).opacity);
        const fg = rgba(getComputedStyle(el).color);
        const layers = [];
        for (let n = el; n; n = n.parentElement) { const c = rgba(getComputedStyle(n).backgroundColor); if (c.a > 0) { layers.push(c); if (c.a >= 0.999) break; } }
        let bg = { r: 255, g: 255, b: 255, a: 1 };
        for (const c of layers.reverse()) bg = over(c, bg);
        const ink = over({ ...fg, a: fg.a * opacity }, bg);
        const [x, y] = [lum(ink), lum(bg)].sort((p, q) => q - p);
        return { ratio: +((x + 0.05) / (y + 0.05)).toFixed(2), opacity: +opacity.toFixed(3), text: el.textContent.trim().slice(0, 12) };
      });
      check(`C · ${engine} · ${seal} · the quiet usage tag keeps C1 (≥ 4.5:1)`, !m.missing && m.ratio >= 4.5, m);
    } catch (error) { check(`C · ${engine} · ${seal} · the contrast walk ran`, false, String(error?.message || error).split('\n')[0]); }
    await s.close();
  }
}

async function guidedRows(engine, browserType) {
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    const s = await session(browserType, { width, height, ui: 'ja' });
    const { page } = s;
    try {
      await page.goto(`${ORIGIN}/index.html?ui=ja`);
      await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60_000 });
      // 学ぶ is a primary tab on the opening screen. Follow the live door and measure the
      // arrival once its text is laid out, without depending on the old 本棚 landing button.
      await page.locator('#tab-learn').click();
      await page.locator('button[data-study-door="guided"]').click();
      await page.locator('.gs-arrival .gs-actions button[data-action="setup"]').waitFor();
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(document.querySelector('.gs-arrival').getAnimations({ subtree: true })
          .filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime))
          .map((animation) => animation.finished));
      });
      const g = await page.evaluate(() => {
        const box = document.querySelector('.gs-arrival')?.getBoundingClientRect();
        const btn = document.querySelector('.gs-arrival .gs-actions button[data-action="setup"]');
        const begin = btn?.getBoundingClientRect();
        const label = btn?.querySelector('span')?.getBoundingClientRect() || [...(btn?.childNodes || [])].find((n) => n.nodeType === 3 && n.textContent.trim())?.getBoundingClientRect?.();
        // Today's arrival has one panel. The Map door owns the old decorative field preview.
        // Measure the actual stack below the headline. A hidden line, an overlap or a blank
        // stretch taller than the action itself must fail even if the overall box is tall.
        const panel = document.querySelector('.gs-arrival .gs-intro');
        const visibleBox = (node) => {
          if (!node?.textContent.trim() || !node.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
          const rect = node.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 ? rect : null;
        };
        const intro = visibleBox(panel?.querySelector('.gs-hero'));
        const lede = visibleBox(panel?.querySelector('.gs-lede'));
        const action = visibleBox(btn);
        const meta = visibleBox(panel?.querySelector('.gs-meta'));
        const rest = [lede, action, meta].filter(Boolean);
        const gaps = box && intro && lede && action && meta
          ? [lede.top - intro.bottom, action.top - lede.bottom, meta.top - action.bottom, box.bottom - meta.bottom]
          : null;
        let above = null, below = null;
        if (btn && label) { above = Math.round((label.top - begin.top) * 10) / 10; below = Math.round((begin.bottom - label.bottom) * 10) / 10; }
        return { iw: innerWidth, vh: innerHeight, box: box && { top: Math.round(box.top), h: Math.round(box.height), w: Math.round(box.width) },
          begin: begin && { top: Math.round(begin.top), bottom: Math.round(begin.bottom) }, above, below,
          introH: intro && Math.round(intro.height), metaBottom: meta && Math.round(meta.bottom),
          restH: lede && meta ? Math.round(meta.bottom - lede.top) : 0, restCount: rest.length,
          gaps, filled: !!gaps && gaps.every((gap) => gap >= 0 && gap <= action.height) };
      });
      const seated = g.begin && g.begin.bottom <= Math.min(g.vh, 844) && g.begin.top >= 0;
      check(`G · ${engine} · ${width} · the begin control sits inside the first viewport`, !!seated, g);
      check(`G · ${engine} · ${width} · the begin label is centred in its 48 px button (|above − below| ≤ 3 px)`,
        g.above !== null && g.below !== null && g.above >= 0 && Math.abs(g.above - g.below) <= 3, { above: g.above, below: g.below });
      check(`G · ${engine} · ${width} · the box is filled, not a tall empty stretch (its own content past the intro)`,
        !!g.box && g.filled && g.restCount >= 1 && g.restH >= 100 && g.metaBottom && g.metaBottom <= (g.box.top + g.box.h) + 2, g);
      if (width === 1440) check(`G · ${engine} · mac · the arrival keeps the phone's measure`, !!g.box && g.box.w >= 300 && g.box.w <= 980, g.box);
      check(`G · ${engine} · ${width} · no page error`, s.pageErrors.length === 0, s.pageErrors);
      await page.screenshot({ path: join(shots, `${engine}-G-${width}.png`) });
    } catch (error) { check(`G · ${engine} · ${width} · the walk ran`, false, String(error?.message || error)); }
    await s.close();
  }
}

for (const [engine, browserType] of Object.entries(ENGINES)) {
  const probe = await browserType.launch();
  browserVersions[engine] = probe.version();
  console.log(`\n— ${engine} ${browserVersions[engine]}${CONTROL ? ` · CONTROL ${CONTROL}` : ''}`);
  await probe.close();
  for (const word of WORDS) await wordRows(engine, browserType, word);
  await contrastRows(engine, browserType);
  await guidedRows(engine, browserType);
}

const identity = JSON.parse(readFileSync(join(host.site, 'build-identity.json'), 'utf8'));
if (expectSha) {
  const ok = identity.gitSha === expectSha;
  checks.push({ name: 'identity · the served site is the expected commit', pass: ok, detail: `${identity.gitSha} ${ok ? '===' : '!=='} ${expectSha}` });
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} identity · the served site is the expected commit  — ${identity.gitSha}`);
}
const failedAll = checks.filter((item) => !item.pass);
writeFileSync(join(out, 'verification-report.json'), `${JSON.stringify({ schemaVersion: 2, suite: 'hfix2d',
  scope: CONTROL ? 'control' : 'full', runId, site: host.site, control: CONTROL, engines: Object.keys(ENGINES), browserVersions,
  expectedGitSha: expectSha, artifactSha256: identity.artifactSha256, identity, verifierSha256, helperSha256,
  pass: failedAll.length === 0, summary: { total: checks.length, passed: checks.length - failedAll.length, failed: failedAll.length }, checks }, null, 2)}\n`);
console.log(`\n${checks.length - failedAll.length}/${checks.length} checks passed${CONTROL ? ` (control ${CONTROL}: the rows above must be red where it bites)` : ''}`);
await host.close?.();
process.exitCode = failedAll.length ? 1 : 0;
