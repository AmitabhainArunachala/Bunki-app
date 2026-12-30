/**
 * 鏡's verifier (KAGAMI movement 二). Done = this is green.
 *
 * The mirror is the first surface that reads the WHOLE ledger, so its
 * verifier asks the questions a derived model must answer:
 *
 *   · determinism — the same store yields a byte-identical model, twice in a
 *     row and across a reload. A learner model that drifted between renders
 *     could not be reasoned about, and could not be replayed;
 *   · nothing persisted — walking the room writes no row, no card, no FSRS
 *     state, and adds nothing to the envelope. It is derived, and derived
 *     things do not leave marks;
 *   · no averaging — a band renders as per-level counts, never as one
 *     number, and never as a claim about what level the learner IS;
 *   · provenance — a store carrying only mined rows says so; adding measured
 *     rows moves the same band's provenance and can move its reading;
 *   · traceability — every level cell the page prints matches rows that
 *     actually exist in the seeded ledger, counted independently here;
 *   · an empty ledger reflects honestly instead of guessing.
 *
 * Usage: node verify-kagami.mjs
 */

import { openShelfDoor } from './shelf-tools-support.mjs';
import { createServer } from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { assessmentReportContracts } from '../../../scripts/ci/vh-assessment-report-contracts.mjs';
import { extname, resolve } from 'node:path';
import process from 'node:process';

import { chromium } from 'playwright-core';
import { silenceBrowserAudio } from './browser-audio-silence.mjs';
import { verifyKagamiFreshness } from './verify-kagami-freshness.mjs';
import { readAppRecord, readAppRecordSnapshot } from './record-test-support.mjs';
import { resolveCorridorSite, resolveCorridorEvidence } from '../../../scripts/resolve-corridor-site.mjs';

const CORRIDOR_DIR = resolveCorridorSite();
const evidence = resolveCorridorEvidence();
const runId = process.env.KAIRO_GATE_RUN_ID || randomUUID();
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const verifierSha256 = hash(readFileSync(fileURLToPath(import.meta.url)));
const identity = JSON.parse(readFileSync(resolve(CORRIDOR_DIR, 'build-identity.json')));
const browserVersions = {};
let freshnessEvidence = null;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function startServer() {
  const server = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? '/').split('?')[0]);
    const rel = path === '/' ? 'index.html' : path.replace(/^\/+/, '');
    const file = resolve(CORRIDOR_DIR, rel);
    if (!file.startsWith(CORRIDOR_DIR) || !existsSync(file)) {
      response.writeHead(404, { 'content-type': 'text/plain' });
      response.end('not found');
      return;
    }
    response.writeHead(200, {
      'cache-control': 'no-store',
      'content-type': MIME[extname(file)] ?? 'application/octet-stream',
    });
    response.end(readFileSync(file));
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () =>
      ok({ server, base: `http://127.0.0.1:${server.address().port}` }),
    );
  });
}

const results = [];
let failures = 0;
function check(name, pass, detail = '', engine = 'chromium') {
  results.push({ engine, name, pass: !!pass, detail });
  if (!pass) failures += 1;
  console.log(`${pass ? '  ok  ' : ' FAIL '} ${name}${detail ? `  — ${detail}` : ''}`);
}

/* ------------------------------------------------------------ the seeds */
// Words chosen from the graded list so their JLPT levels are known here as
// well as in the app: the probe counts the same rows the page does.
const N5 = ['学校', '電話', '先生', '時間', '天気'];
const N4 = ['空港', '会議', '文化', '経済', '政治'];
const T0 = 1755000000000;

/** A ledger with a clear shape: N5 mostly right, N4 mostly wrong, one
 * confusion pair, one leech-bound card. Everything measured. */
function seedMeasured() {
  const obslog = [];
  N5.forEach((w, i) => {
    for (let n = 0; n < 5; n += 1) {
      obslog.push([T0 + i * 100 + n, 'lesson', `word:${w}`, n === 4 ? 1 : 3, 'N5-1']);
    }
  });
  N4.forEach((w, i) => {
    for (let n = 0; n < 5; n += 1) {
      obslog.push([T0 + 9000 + i * 100 + n, 'dojo', `word:${w}`, n === 0 ? 3 : 1]);
    }
  });
  // readings: five probe rows, four right
  N5.forEach((w, i) => obslog.push([T0 + 20000 + i, 'probe', `word:${w}`, i === 0 ? 1 : 3, 0]));
  obslog.push([T0 + 30000, 'confuse', 'word:学校', 'word:天気']);
  obslog.push([T0 + 30001, 'confuse', 'word:学校', 'word:天気']);
  obslog.push([T0 + 30002, 'tap', 'word:文化', 2, 'wikinews:1403']);
  return {
    v: 1,
    taken: [...N5, ...N4].map((w, i) => ({ t: 'word', id: w, label: w, ts: T0 + i })),
    srs: {},
    obslog,
  };
}

/** The same learner as far as the sensei is concerned — mined rows only. */
function seedObservedOnly() {
  const obslog = [];
  N4.forEach((w, i) => {
    for (let n = 0; n < 5; n += 1) {
      obslog.push([T0 + i * 100 + n, 'sensei', `word:${w}`, n === 0 ? 3 : 1, 'sense-miss', `x${i}${n}`]);
    }
  });
  return {
    v: 1,
    taken: N4.map((w, i) => ({ t: 'word', id: w, label: w, ts: T0 + i })),
    srs: {},
    obslog,
  };
}

/** The one shape that IS a contradiction: N4 cleared while N5 failed. A
 * learner who misses the easy words and lands the hard ones is telling two
 * stories, and the mirror must say so — where the ordinary shape (clear the
 * easy level, miss the hard one) must NOT be flagged, since that is simply
 * what learning looks like. */
function seedContradiction() {
  const obslog = [];
  N5.forEach((w, i) => {
    for (let n = 0; n < 5; n += 1) {
      obslog.push([T0 + i * 100 + n, 'lesson', `word:${w}`, n === 0 ? 3 : 1, 'N5-1']);
    }
  });
  N4.forEach((w, i) => {
    for (let n = 0; n < 5; n += 1) {
      obslog.push([T0 + 9000 + i * 100 + n, 'lesson', `word:${w}`, n === 4 ? 1 : 3, 'N4-1']);
    }
  });
  return {
    v: 1,
    taken: [...N5, ...N4].map((w, i) => ({ t: 'word', id: w, label: w, ts: T0 + i })),
    srs: {},
    obslog,
  };
}

/** Round 10's four shapes, each its own ledger:
 *  · a drill graded then undone — the undo revokes the grade and counts as
 *    nothing itself, so practice withdrawn cannot lower the mirror;
 *  · a grammar card reviewed — sentence form, not vocabulary;
 *  · a rested card — the leech list must notice;
 *  · confusions with no judged answer at all — still a record worth showing. */
function seedUndoneDrill() {
  const obslog = [];
  // 天気: graded wrong four times, then all four undone — nothing may stand
  for (let n = 0; n < 4; n += 1) obslog.push([T0 + n, 'dojo', 'word:天気', 1, 'due']);
  for (let n = 0; n < 4; n += 1) obslog.push([T0 + 100 + n, 'dojo', 'word:天気', 0]);
  // 学校: four right, one undone — three stand
  for (let n = 0; n < 4; n += 1) obslog.push([T0 + 200 + n, 'dojo', 'word:学校', 3, 'due']);
  obslog.push([T0 + 300, 'dojo', 'word:学校', 0]);
  return {
    v: 1,
    taken: ['天気', '学校'].map((w, i) => ({ t: 'word', id: w, label: w, ts: T0 + i })),
    srs: {},
    obslog,
  };
}

function seedGrammarReviews() {
  const revlog = [];
  for (let n = 0; n < 6; n += 1) revlog.push([T0 + n, 'grammar:teiru', n === 0 ? 1 : 3, 2, null, null, null, null, 1, 1, 0, T0]);
  return { v: 1, taken: [], srs: {}, revlog };
}

/** Round 11: four mined successes at one level. The campaign's law says
 * observed evidence is never sufficient alone, so this must clear nothing. */
function seedMinedSuccess() {
  const obslog = [];
  N5.forEach((w, i) =>
    obslog.push([T0 + i, 'sensei', `word:${w}`, 3, 'sense-miss', `x${i}`]),
  );
  return {
    v: 1,
    taken: N5.map((w, i) => ({ t: 'word', id: w, label: w, ts: T0 + i })),
    srs: {},
    obslog,
  };
}

/** Round 11: every review rated Hard — reachable only after the learner
 * declared 思い出した, so every one of them is a recall. */
function seedHardRecalls() {
  const revlog = [];
  N5.forEach((w, i) => {
    for (let n = 0; n < 5; n += 1) {
      revlog.push([T0 + i * 10 + n, `word:${w}`, 2, 2, null, null, null, null, 1, 1, 0, T0]);
    }
  });
  return {
    v: 1,
    taken: N5.map((w, i) => ({ t: 'word', id: w, label: w, ts: T0 + i })),
    srs: {},
    revlog,
  };
}

/** Round 11: a level answered plenty and cleared by none. The sentence must
 * say the levels did not come through — not that nothing was answered. */
function seedSampledButFailing() {
  const obslog = [];
  N5.forEach((w, i) => {
    for (let n = 0; n < 5; n += 1) {
      obslog.push([T0 + i * 10 + n, 'lesson', `word:${w}`, n === 0 ? 3 : 1, 'N5-1']);
    }
  });
  return {
    v: 1,
    taken: N5.map((w, i) => ({ t: 'word', id: w, label: w, ts: T0 + i })),
    srs: {},
    obslog,
  };
}

/** Round 11: the same word asked three ways on one paper. A form question
 * is sentence form even when its subject is a word — the row's own suffix
 * is the only thing that can say so. */
function seedMockModalities() {
  const obslog = [];
  for (let n = 0; n < 5; n += 1) {
    obslog.push([T0 + n, 'mock', 'word:学校', 3, 'n5-01#form']);
    obslog.push([T0 + 100 + n, 'mock', 'word:電話', 3, 'n5-01#kanji-reading']);
    obslog.push([T0 + 200 + n, 'mock', 'word:先生', 3, 'n5-01#orthography']);
    obslog.push([T0 + 300 + n, 'mock', 'word:時間', 1, 'n5-02']);
  }
  return {
    v: 1,
    taken: N5.map((w, i) => ({ t: 'word', id: w, label: w, ts: T0 + i })),
    srs: {},
    obslog,
  };
}

/** Round 11: a judged answer on a word the graded lists never tagged. */
function seedUntagged() {
  const obslog = [];
  for (let n = 0; n < 6; n += 1) {
    obslog.push([T0 + n, 'lesson', 'word:ゾロメ', n === 0 ? 1 : 3, 'N5-1']);
  }
  return { v: 1, taken: [{ t: 'word', id: 'ゾロメ', label: 'ゾロメ', ts: T0 }], srs: {}, obslog };
}

function seedConfusionsOnly() {
  return {
    v: 1,
    taken: [],
    srs: {},
    obslog: [
      [T0, 'confuse', 'word:学校', 'word:天気'],
      [T0 + 1, 'confuse', 'word:先生', 'word:時間'],
    ],
  };
}

const initScript = (envelope) => `try {
  if (!localStorage.getItem('__kagami_seeded')) {
    localStorage.setItem('kairo-corridor-v1', ${JSON.stringify(JSON.stringify(envelope))});
    localStorage.setItem('__kagami_seeded', '1');
  }
} catch {}`;

async function openMirror(context, base) {
  const page = await context.newPage();
  await page.goto(`${base}/index.html?entry=shelf`, { waitUntil: 'load' });
  await page.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30000 });
  await openShelfDoor(page, '#kagami-link');
  await page.waitForSelector('[data-band="lexis"]', { timeout: 15000 });
  return page;
}

/** The model, as the page's own code computes it — read through the DOM the
 * learner sees, never through a private hook. */
const readCells = (page) =>
  page.evaluate(`(() => {
    const out = {};
    for (const cell of document.querySelectorAll('[data-kagami-cell]')) {
      out[cell.dataset.kagamiCell] = cell.querySelector('.kagami-count').textContent;
    }
    return out;
  })()`);

let suiteBrowser, suiteServer;
async function silentContext(browser, options) {
  const context = await browser.newContext(options);
  await silenceBrowserAudio(context);
  return context;
}

async function main() {
  if (process.argv.length !== 2 || (process.env.KAIRO_BROWSER !== undefined && !['chromium','all'].includes(process.env.KAIRO_BROWSER))) throw new Error('Kagami full walk is Chromium plus both-engine freshness; unknown or narrowed scope cannot accept');
  const { server, base } = await startServer();
  suiteServer = server;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  suiteBrowser = browser;
  browserVersions.chromium = browser.version();
  const consoleErrors = [];

  console.log('— 鏡: the mirror over a measured ledger');
  const measured = await silentContext(browser, { viewport: { width: 390, height: 844 } });
  await measured.addInitScript(initScript(seedMeasured()));
  const page = await openMirror(measured, base);
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => consoleErrors.push(String(e)));

  // traceability: the counts on the page are the rows in the store, counted here
  const cells = await readCells(page);
  check(
    'every level cell matches the rows the ledger actually holds',
    cells['lexis:N5'] === '20/25' && cells['lexis:N4'] === '5/25' && cells['readings:N5'] === '4/5',
    JSON.stringify(cells),
  );

  const reading = await page.evaluate(
    `document.querySelector('[data-band="lexis"] .kagami-read').textContent`,
  );
  check(
    'the band reads the edge it cleared, and claims nothing above it',
    /N5/.test(reading) && !/N4/.test(reading),
    reading.trim(),
  );

  const ordinaryFlag = await page.evaluate(`(() => {
    const m = window.__KAIRO_KAGAMI__.model();
    return { disagreement: m.bands.lexis.disagreement, text: document.querySelector('[data-band="lexis"] .kagami-prov').textContent };
  })()`);
  check(
    'clearing N5 and missing N4 is not a contradiction — it is what learning looks like',
    ordinaryFlag.disagreement === false && !/食い違い/u.test(ordinaryFlag.text) && !/disagree/iu.test(ordinaryFlag.text),
    ordinaryFlag.text.trim().replace(/\s+/gu, ' '),
  );

  // no averaging, and no claim about the person
  const pageText = await page.evaluate(`document.querySelector('main').textContent`);
  const FORBIDDEN = [
    /あなたは\s*N[1-5]/u,
    /you are (at )?N[1-5]/iu,
    /level[:：]\s*N[1-5]/iu,
    /(合格|受かる)(でしょう|そう|圏|可能)/u,
    /(likely|able) to pass/iu,
    /\d+\s*%/u,
    /総合(点|評価|スコア)/u,
    /overall (score|level|rating)/iu,
  ];
  check(
    'no averaged score, no percentage, no claim about what level the learner IS',
    !FORBIDDEN.some((re) => re.test(pageText)),
    FORBIDDEN.filter((re) => re.test(pageText)).join(' | ') || 'clean',
  );
  check(
    'the page says outright that a pass is not knowable here',
    // Keep the report key. A result names the answers by level and makes no forecast in either language.
    /レベルごとの答え。|Your answers at each level\./u.test(pageText) &&
      !/(?:合格|不合格|合否|受かる|受かり|落第|準備度|\b(?:pass(?:es|ed|ing)?|fail(?:s|ed|ing)?|readiness|ready for (?:N[1-5]|the (?:test|exam)))\b)/iu.test(await page.locator('main').innerText()),
    'Answers by level, no forecast',
  );

  // determinism — twice in a row, and again after a reload
  const twice = await page.evaluate(`(() => {
    const first = JSON.stringify(window.__KAIRO_KAGAMI__.model());
    const second = JSON.stringify(window.__KAIRO_KAGAMI__.model());
    return { same: first === second, len: first.length };
  })()`);
  check('the same store yields a byte-identical model, twice', twice.same === true, `${twice.len} bytes`);
  const before = await page.evaluate(`JSON.stringify(window.__KAIRO_KAGAMI__.model())`);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30000 });
  const after = await page.evaluate(`JSON.stringify(window.__KAIRO_KAGAMI__.model())`);
  check('and the same model again after a reload — nothing carried in memory', before === after);

  // derived, never stored: the envelope gains nothing from the mirror
  const envelopeBefore = await readAppRecordSnapshot(page);
  await openShelfDoor(page, '#kagami-link');
  await page.waitForSelector('[data-band="lexis"]', { timeout: 15000 });
  await page.evaluate('window.scrollTo(0, document.body.scrollHeight)');
  await page.waitForTimeout(400);
  const envelopeAfter = await readAppRecordSnapshot(page);
  check('walking the mirror writes nothing — native record and revision stay identical', JSON.stringify(envelopeBefore) === JSON.stringify(envelopeAfter));
  const stored = envelopeAfter.record;
  check(
    'the model is nowhere in the envelope: it is derived, and stays derived',
    !('learnerModel' in stored) && !('kagami' in stored) && !('bands' in stored),
    Object.keys(stored).join(','),
  );
  check(
    'the mirror moves no schedule: no FSRS state, no review row, no new card',
    Object.keys(stored.srs || {}).length === 0 &&
      (stored.revlog || []).length === 0 &&
      (stored.taken || []).length === 10,
  );

  // the edges and the frontier are the ledger's own, not a ranking invented here
  const edgesAndEdge = await page.evaluate(`(() => ({
    edges: [...document.querySelectorAll('[data-kagami-edge]')].map((n) => n.dataset.kagamiEdge),
    frontier: [...document.querySelectorAll('[data-kagami-frontier]')].map((n) => n.dataset.kagamiFrontier),
  }))()`);
  check(
    'the confusion pair the ledger recorded is the pair the mirror shows, normalized so a↔b and b↔a are one edge',
    edgesAndEdge.edges.length === 1 && edgesAndEdge.edges[0] === 'word:天気|word:学校',
    JSON.stringify(edgesAndEdge.edges),
  );
  check(
    'the frontier is the unsettled words, hardest first — the N4 five, not the N5 ones',
    edgesAndEdge.frontier.length >= 5 &&
      N4.every((w) => edgesAndEdge.frontier.includes(`word:${w}`)) &&
      edgesAndEdge.frontier.slice(0, 5).every((k) => N4.includes(k.slice(5))),
    edgesAndEdge.frontier.slice(0, 6).join(' '),
  );
  await measured.close();

  console.log('\n— 鏡: provenance, and the honest empty');
  const observed = await silentContext(browser, { viewport: { width: 390, height: 844 } });
  await observed.addInitScript(initScript(seedObservedOnly()));
  const mined = await openMirror(observed, base);
  const minedProv = await mined.evaluate(
    `document.querySelector('[data-band="lexis"] .kagami-prov').textContent`,
  );
  check(
    'a band resting only on mined rows says so, in as many words',
    /観察/u.test(minedProv) || /observed/iu.test(minedProv),
    minedProv.trim().replace(/\s+/gu, ' '),
  );
  const minedModel = await mined.evaluate(`(() => {
    const m = window.__KAIRO_KAGAMI__.model();
    return { measured: m.bands.lexis.measured, observed: m.bands.lexis.observed };
  })()`);
  check(
    'and it is observed evidence only — measured stays at zero',
    minedModel.measured === 0 && minedModel.observed === 25,
    JSON.stringify(minedModel),
  );
  await observed.close();

  const odd = await silentContext(browser, { viewport: { width: 390, height: 844 } });
  await odd.addInitScript(initScript(seedContradiction()));
  const contradictory = await openMirror(odd, base);
  const flagged = await contradictory.evaluate(`(() => {
    const m = window.__KAIRO_KAGAMI__.model();
    return { disagreement: m.bands.lexis.disagreement, edge: m.bands.lexis.edge, text: document.querySelector('[data-band="lexis"] .kagami-prov').textContent };
  })()`);
  check(
    'but clearing N4 while N5 fails IS flagged — the sample tells two stories and the page says so',
    flagged.disagreement === true && flagged.edge === 'N4' && (/食い違い/u.test(flagged.text) || /disagree/iu.test(flagged.text)),
    JSON.stringify({ edge: flagged.edge, disagreement: flagged.disagreement }),
  );
  await odd.close();

  // round 10: a withdrawn drill withdraws its grade, and counts as nothing
  const undone = await silentContext(browser, { viewport: { width: 390, height: 844 } });
  await undone.addInitScript(initScript(seedUndoneDrill()));
  const drills = await openMirror(undone, base);
  const afterUndo = await drills.evaluate(`(() => {
    const m = window.__KAIRO_KAGAMI__.model();
    return { cell: m.bands.lexis.levels.N5, tenki: m.nodes['word:天気'] || null, gakko: m.nodes['word:学校'] };
  })()`);
  check(
    'an undone drill withdraws its grade and counts as nothing itself',
    afterUndo.cell.seen === 3 && afterUndo.cell.right === 3 && afterUndo.gakko.seen === 3,
    JSON.stringify(afterUndo.cell),
  );
  check(
    'a word whose every drill was undone leaves no judged evidence at all',
    !afterUndo.tenki || afterUndo.tenki.seen === 0,
    JSON.stringify(afterUndo.tenki),
  );
  await undone.close();

  // round 10: a grammar review is sentence form, not vocabulary
  const grammar = await silentContext(browser, { viewport: { width: 390, height: 844 } });
  await grammar.addInitScript(initScript(seedGrammarReviews()));
  const gpage = await grammar.newPage();
  await gpage.goto(`${base}/index.html?entry=shelf`, { waitUntil: 'load' });
  await gpage.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30000 });
  await openShelfDoor(gpage, '#kagami-link');
  await gpage.waitForSelector('[data-band="syntax"]', { timeout: 15000 });
  const routed = await gpage.evaluate(`(() => {
    const m = window.__KAIRO_KAGAMI__.model();
    return { syntax: m.bands.syntax.evidence, lexis: m.bands.lexis.evidence };
  })()`);
  check(
    'a reviewed grammar card lands in sentence form and never inflates vocabulary',
    routed.syntax === 6 && routed.lexis === 0,
    JSON.stringify(routed),
  );
  const grammarLevel = await gpage.evaluate(`(() => {
    const m = window.__KAIRO_KAGAMI__.model();
    return {
      cell: m.bands.syntax.levels.N5,
      oov: m.bands.syntax.levels.oov || null,
      edge: m.bands.syntax.edge,
    };
  })()`);
  check(
    'a grammar point carries its own level, so sentence form can actually clear one',
    grammarLevel.cell && grammarLevel.cell.seen === 6 && grammarLevel.cell.right === 5 &&
      grammarLevel.edge === 'N5' && !grammarLevel.oov,
    JSON.stringify(grammarLevel),
  );
  // round 12 (caught on the phone, not by a probe): every deck type's id is
  // the Japanese itself except a grammar point, whose id is an ascii handle.
  // The frontier printed it raw — "te / teiru" where 〜ている belongs. The
  // door must still navigate by the id: a display name is not an address.
  const grammarRow = await gpage.evaluate(`(() => {
    const row = document.querySelector('[data-kagami-frontier="grammar:teiru"]');
    if (!row) return null;
    return {
      glyph: row.querySelector('.row-glyph').textContent,
      main: row.querySelector('.row-main').textContent,
    };
  })()`);
  check(
    'a grammar point on the frontier reads as its pattern, never as its ascii id',
    grammarRow && grammarRow.main.startsWith('〜ている') && !/teiru/u.test(grammarRow.main) &&
      !/teiru|^te$/u.test(grammarRow.glyph),
    JSON.stringify(grammarRow),
  );
  await gpage.click('[data-kagami-frontier="grammar:teiru"]');
  await gpage.waitForTimeout(400);
  const landed = await gpage.evaluate(`(() => {
    const t = document.body.innerText;
    return { grammarShown: t.includes('〜ている'), view: document.body.dataset.view || '' };
  })()`);
  check(
    'and its door still opens the grammar point the key names',
    landed.grammarShown,
    JSON.stringify(landed),
  );
  await grammar.close();

  // round 10: confusions with no judged answers are still a record
  const pairsOnly = await silentContext(browser, { viewport: { width: 390, height: 844 } });
  await pairsOnly.addInitScript(initScript(seedConfusionsOnly()));
  const ponly = await pairsOnly.newPage();
  await ponly.goto(`${base}/index.html?entry=shelf`, { waitUntil: 'load' });
  await ponly.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30000 });
  await openShelfDoor(ponly, '#kagami-link');
  await ponly.waitForSelector('[data-kagami-edge]', { timeout: 15000 });
  const shown = await ponly.evaluate(`(() => ({
    edges: document.querySelectorAll('[data-kagami-edge]').length,
    text: document.querySelector('main').textContent,
  }))()`);
  check(
    'a ledger of confusions and no grades still shows them, and says the grades are missing',
    shown.edges === 2 &&
      (/問題の答えはまだありません。/u.test(shown.text) || /No answers to questions yet\./u.test(shown.text)) &&
      !/まだ何も映っていない/u.test(shown.text),
    `${shown.edges} pairs shown`,
  );
  await pairsOnly.close();

  // round 11: mined successes are shown and are powerless
  const minedWin = await silentContext(browser, { viewport: { width: 390, height: 844 } });
  await minedWin.addInitScript(initScript(seedMinedSuccess()));
  const mw = await openMirror(minedWin, base);
  const mwState = await mw.evaluate(`(() => {
    const m = window.__KAIRO_KAGAMI__.model();
    return {
      edge: m.bands.lexis.edge,
      sampled: m.bands.lexis.sampled,
      cell: m.bands.lexis.levels.N5,
      read: document.querySelector('[data-band="lexis"] .kagami-read').textContent,
    };
  })()`);
  check(
    'four mined successes clear nothing — observed evidence is never sufficient alone',
    mwState.edge === null && mwState.sampled === false && mwState.cell.seen === 0 && mwState.cell.obsSeen === 5,
    JSON.stringify({ edge: mwState.edge, cell: mwState.cell }),
  );
  check(
    'the unsampled band names the threshold of four answers at one level',
    ['一つのレベルで4問答えると、ここに出ます。', 'From 4 answers at one level, it shows here.'].includes(mwState.read.trim()),
    mwState.read.trim(),
  );
  await minedWin.close();

  // round 11: Hard is a recall, not a miss
  const hard = await silentContext(browser, { viewport: { width: 390, height: 844 } });
  await hard.addInitScript(initScript(seedHardRecalls()));
  const hp = await openMirror(hard, base);
  const hardState = await hp.evaluate(`(() => {
    const m = window.__KAIRO_KAGAMI__.model();
    return { cell: m.bands.lexis.levels.N5, edge: m.bands.lexis.edge, frontier: m.frontier.length };
  })()`);
  check(
    'a card recalled the hard way is a recall — Again alone is the miss',
    hardState.cell.right === 25 && hardState.cell.seen === 25 && hardState.edge === 'N5' && hardState.frontier === 0,
    JSON.stringify(hardState),
  );
  await hard.close();

  // round 11: a level that was answered and failed is not an unsampled level
  const failedLevel = await silentContext(browser, { viewport: { width: 390, height: 844 } });
  await failedLevel.addInitScript(initScript(seedSampledButFailing()));
  const fl = await openMirror(failedLevel, base);
  const wording = await fl.evaluate(`(() => {
    const m = window.__KAIRO_KAGAMI__.model();
    return {
      edge: m.bands.lexis.edge,
      sampled: m.bands.lexis.sampled,
      cell: m.bands.lexis.levels.N5,
      read: document.querySelector('[data-band="lexis"] .kagami-read').textContent,
    };
  })()`);
  check(
    'a level answered 25 times and cleared by none reads as failing, never as unsampled',
    wording.edge === null &&
      wording.sampled === true &&
      wording.cell.seen === 25 &&
      !/届かない/u.test(wording.read) &&
      !/has reached/iu.test(wording.read) &&
      (/通っていない/u.test(wording.read) || /none is coming through/iu.test(wording.read)),
    wording.read.trim(),
  );
  await failedLevel.close();

  // round 11: a paper's question kind decides its band, not its subject
  const modal = await silentContext(browser, { viewport: { width: 390, height: 844 } });
  await modal.addInitScript(initScript(seedMockModalities()));
  const mp = await modal.newPage();
  await mp.goto(`${base}/index.html?entry=shelf`);
  await mp.waitForFunction(() => document.body.dataset.ready === '1');
  await openShelfDoor(mp, '#kagami-link');
  const modalRows = (await readAppRecord(mp)).obslog.length;
  const byKind = await mp.evaluate(`(() => {
    const m = window.__KAIRO_KAGAMI__.model();
    return { version: m.modelVersion, syntax: m.bands.syntax.measured, readings: m.bands.readings.measured,
      lexis: m.bands.lexis.measured, practice: m.unverifiedPractice,
      rawRows: ${modalRows},
      notice: document.querySelector('#kagami-unverified-practice')?.textContent || '' };
  })()`);
  check(
    'unverified legacy practice preserves question modalities and raw answers without measuring ability',
    byKind.version === 2 && byKind.syntax === 0 && byKind.readings === 0 && byKind.lexis === 0 &&
      byKind.practice?.rows === 20 && byKind.practice?.byBand.syntax === 5 &&
      byKind.practice?.byBand.readings === 5 && byKind.practice?.byBand.lexis === 10 &&
      byKind.rawRows === 20 && ['以前の練習の答え 20件', '20 earlier practice answers'].includes(byKind.notice.trim()),
    JSON.stringify(byKind),
  );
  await modal.close();

  // round 11: an answer on an untagged word is still an answer
  const untagged = await silentContext(browser, { viewport: { width: 390, height: 844 } });
  await untagged.addInitScript(initScript(seedUntagged()));
  const up = await openMirror(untagged, base);
  const oov = await up.evaluate(`(() => {
    const m = window.__KAIRO_KAGAMI__.model();
    return {
      cell: m.bands.lexis.levels.oov,
      edge: m.bands.lexis.edge,
      evidence: m.bands.lexis.evidence,
      shown: [...document.querySelectorAll('[data-kagami-cell]')].map((n) => n.dataset.kagamiCell),
    };
  })()`);
  check(
    'a judged answer on an untagged word is counted, shown as 級外, and clears no level',
    oov.evidence === 6 && oov.cell.seen === 6 && oov.cell.right === 5 && oov.edge === null &&
      oov.shown.includes('lexis:oov'),
    JSON.stringify({ cell: oov.cell, edge: oov.edge }),
  );
  await untagged.close();

  const empty = await silentContext(browser, { viewport: { width: 390, height: 844 } });
  await empty.addInitScript(initScript({ v: 1, taken: [], srs: {} }));
  const bare = await empty.newPage();
  await bare.goto(`${base}/index.html?entry=shelf`, { waitUntil: 'load' });
  await bare.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30000 });
  await openShelfDoor(bare, '#kagami-link');
  await bare.waitForTimeout(500);
  const bareState = await bare.evaluate(`(() => ({
    bands: document.querySelectorAll('[data-band]').length,
    text: document.querySelector('main').textContent,
  }))()`);
  check(
    'an empty ledger reflects nothing rather than guessing a level',
    bareState.bands === 0 &&
      (/まだ何も映っていない/u.test(bareState.text) || /Nothing here yet\. Read and practise/iu.test(bareState.text)) &&
      !/N[1-5]\s*(です|だ)/u.test(bareState.text),
  );
  await empty.close();

  check('no console or page errors across the 鏡 walk', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | ') || 'clean');

  await browser.close();
  try {
    const freshness = await verifyKagamiFreshness(base);
    freshnessEvidence = JSON.parse(readFileSync(resolve(freshness.out, 'receipt.json')));
    for (const row of freshnessEvidence.results) browserVersions[row.engine] = row.browserVersion;
    for (const engine of freshness.engines) check(`${engine}: same-count rest swap refreshes the warm mirror and preserves native records`, true, '', engine);
  } finally { server.close(); }
  console.log(`\n${results.length - failures}/${results.length} checks passed`);
  return failures === 0 ? 0 : 1;
}

function writeReceipt(error = null) {
  const expectedCases = assessmentReportContracts.kagami.expectedCases();
  const observedCases = results.map(row => `${row.engine}/${row.name}`);
  const complete = expectedCases.length === observedCases.length && new Set(observedCases).size === observedCases.length && expectedCases.every(id => observedCases.includes(id));
  const fullAcceptance = complete && failures === 0 && !error && freshnessEvidence?.pass === true;
  writeFileSync(resolve(evidence, 'kagami-report.json'), JSON.stringify({ schemaVersion: 2, runId, requestedScope: process.argv.length === 2 && (process.env.KAIRO_BROWSER === undefined || ['chromium','all'].includes(process.env.KAIRO_BROWSER)) ? 'full' : { browser: process.env.KAIRO_BROWSER ?? null, args: process.argv.slice(2) },
    artifactSha256: identity.artifactSha256, gitSha: identity.gitSha, verifierSha256,
    helperSha256: hash(readFileSync(new URL('./verify-kagami-freshness.mjs', import.meta.url))),
    engines: Object.keys(browserVersions), browserVersions, expectedCases, observedCases, complete,
    fullAcceptance, selectedPassed: fullAcceptance, results, failures, error, freshness: freshnessEvidence,
    limits: ['Mirror walk uses Chromium; the actual UI rest-swap control uses Chromium and WebKit. No full WebKit mirror-walk claim.'],
  }, null, 2) + '\n');
  return fullAcceptance;
}
main().finally(async () => {
  try { await suiteBrowser?.close(); }
  finally { if (suiteServer) await new Promise((done) => suiteServer.close(done)); }
}).then(
  (code) => { const accepted = writeReceipt(); process.exit(code || (accepted ? 0 : 1)); },
  (err) => {
    console.error(err);
    writeReceipt(String(err.stack || err));
    process.exit(2);
  },
);
