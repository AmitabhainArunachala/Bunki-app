/* global process, console, URL, document, window, navigator, HTMLMediaElement, setTimeout, requestAnimationFrame */
/** The word's one view: the same view from every way in, the column view's type set into the map, and two layers of depth.
 *
 * John, 2026-12-19 23:35 JST, of two pictures of 言語 (the map, and the column view): "I like the design of the first one but need the depth and
 * fullness of the second one, can we blend these somehow? or offer two layers of depth?" and, 23:45, of the two views: "very confusing though because
 * for a user it seems random".
 *
 * Five walks on the seventh engine (webdriver hidden, ?skydir=star7, silent), with real input, asserting what is on the screen:
 *   entries  the same word opened among the stars (a click on a star, then on its word) and from another order through the app's door gives the
 *            same view: the map, its centre, its characters and its type; never the column view.
 *   type     every word fanned out from a character carries its reading and its meaning; the open word carries its reading over each kanji, its
 *            level and how it is made.
 *   depth    a trackpad pinch about the hand brings the meanings up and unfolds every word of each character, up to all of them; Escape and the
 *            wheel back out fold them away again; a pinch on glass does the same on a phone; an unfolded word opens from where it stood.
 *   overlap  no writing of the view lies over other writing or under the controls that stay put, at 1728 x 1117 and at 390 x 844, at rest and
 *            nearer (every piece of type the canvas draws, as web.typeBoxes() records it, every line of type in the notes, and the trail, the side
 *            tools and the app's buttons, measured on the screen).
 *   behind   behind an open word the sky writes nothing and draws no figure (John's pictures of 20 Dec: 家 いえ 室 教室 寝る under 言語 on the
 *            phone, 語 話 読 計 警 誰 behind it on the Mac), read from the sky's own count of what it wrote (W.starStats); closed, the sky writes again.
 *   back     (John, 21 Dec 00:10: "clicking empty sky no longer closes open a word. There's no reason to not keep that ... to click out of it also is
 *            great") one clean click or tap on the empty sky goes back one layer, as Escape does: from a word opened out of another, to that word as he
 *            left it (its nearness kept); from nearer, to the whole word; from the first word, to the sky as it stood. A click on the word's writing (a
 *            note, a meaning or a reading on the canvas) stays; a double click is one step; on glass a tap does the same.
 *   held     a drag with a trackpad's jitter, a trackpad's two-finger stroke, a pinch, the wheel, and a press the wheel moved, each ending over the
 *            empty sky, close nothing; on glass a finger's drag and two fingers neither.
 *   return   a word the sky's search opened goes back, at one step, to the view from before the search: the eye's place, its width of view and turn, and the
 *            touched star; and a word that was open and nearer before the search comes back as near and in the same place.
 *   trail    an earlier step of the trail comes back as he left it: a word as near and where it stood under the hand, a whole family with its zoom.
 *   fork     (21 Dec, the design handoff "言語 · A fork, then a change of sound") the deeper word view at 1728 x 1117, at N2: a character of 言語 opens
 *            both its families (step 2), both heads, eight rows a side, each reading over its word and its meaning beside it, "All 11 with 言" and "All 14
 *            with 語", 言葉 named "Near in meaning" and 文化 "Same theme", every line by meaning ending at its name; 伝言 opens step 3, two groups by position with
 *            their counts, げん → ごん with ごん in gold, 伝言お願いできますか。 with its English; 言付ける and 言い付ける two rows; no word, reading or meaning cut
 *            off; a drag that ends on the empty sky keeps step 3; one click on the empty sky goes back to step 2, one more to the word, the view as it was.
 *   fork on glass  the same at 390 x 844 by touch: three rows a side, nothing wider than the screen, a tap on the empty sky one step back each time.
 *   fit      (21 Dec, the design lead's review of build d460a4c5c) at 390 x 844, 844 x 390 and 320 x 690 by touch, at N2, steps 2 and 3 inside the app's own bars: no
 *            piece of a step (title, sentence, tabs, rows, controls) over another, over the Kyoto street button, the trail, the level rail, the side seals or the top seals,
 *            read from element boxes once the fonts are in, at rest and scrolled to the end; the street button waits in one place outside the reading while a step is
 *            open and comes back to its exact place after; step 2 shows 伝言 in the 言 preview (the word its head would choose) at 390 and 320, and the tap on the shape
 *            then 伝言 reaches step 3; at 390 the names and words of the links by meaning are whole at rest; the sound line names each form with its own reading
 *            (言語 げんご, 伝言 でんごん), only 言 and the kana that read it marked; every named control at least 44 px each way; the open word's "more" and step 2's
 *            "All" count the same pool (the character's words at N2 with a whole meaning) and both say N2.
 *            (fix 2) the 語 branch too, from step 2's head 語 to 語る, at rest and with the step and every column in it scrolled to the end.
 *   entry    (fix 2, the design lead's re-review of 53f784db5) step 1 opened from the search at 844 x 390, 320 x 690, 390 x 844 and 1728 x 1117: no piece of type, note,
 *            control or key over another, over the app's bars, the level rail, the side seals, the street button, the tab bar or past the screen's edge, now and a second
 *            later; every word shown with its reading and a meaning not cut short; the two totals short ("9 more ›"), said in full to a reader, and apart; N2 said once.
 *   go       at 1728 x 1117 both branches inside the bars at rest and at the end; on the 語 branch with 語る both ways out inside the window above the tab bar at rest,
 *            nothing over them, the character still when the family is scrolled to its end, and each way out answers.
 *   level    at N5, every word step 1 offers (at rest or nearer) and step 2 shows is N5 or easier, the headword chosen from the search apart; the totals count at N5.
 *   edge     at 844 x 390 by touch, a tap 9 px beside a head of step 2 where the sky is empty, and the review's traced tap at (60, 128), go back one step and open nothing;
 *            a clear patch of 54 px is there, and a tap on it goes back.
 * SKY_PLANT=split|gloss|unfold|overlap|ghost|click|drag|ret|trail|merge|leap|unlabel|fit|dock|undock|slot|ruby|hit|count|entry|go|level|edge plants that walk's own fault (the column view put back among the stars, the meanings dropped, the unfolding
 * taken out, the folded words placed without regard to the writing already there, the sky's nearest family written behind the word again, the empty sky's
 * click taken out, every lift over the empty sky taken for a click, however far the hand went, the search's return address dropped, the trail opening a
 * step afresh, 言付ける and 言い付ける taken for one word, the empty sky of step 3 closing every step at once, a line by meaning drawn without its name; the fork kept on a
 * screen it does not fit, the street button left where it stood, or not given back, the lobe's preview cut to its first three, the whole reading marked, the 44 px targets
 * taken out, the open word counting every word of the character; the short wide screen given the wide layout, the ways out left under the tab bar, step 1's fans
 * taken from the whole family again, the tap the browser moved onto a head taken as a press of it) by
 * rewriting the served script, so each walk can be seen to fail. SKY_WALK_ORIGIN=http://127.0.0.1:port/
 * walks a running preview instead of the assembled site. Where the browser cannot draw on a graphics card the sky never mounts, and the walks are
 * skipped with that said; a walk asked for by its fault, or a fault there is not, fails instead. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { rmSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { chromium } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { resolveCorridorEvidence, resolveCorridorSite } from '../scripts/resolve-corridor-site.mjs';

const MAC = { width: 1728, height: 1117 };
const PHONE = { width: 390, height: 844 };
const PLANT = process.env.SKY_PLANT || '';
const ARGS = [
  '--mute-audio',
  ...(process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : []),
];
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
};
/* each walk's own fault: [file, the text as shipped, the fault] */
const FAULTS = {
  split: [
    'star7/sky-world.js',
    'W.starWordOpen = (wi, o) => (W.web && W.web.word ? W.web.word(wi, o || {}) : wordOpen(wi, o));',
    'W.starWordOpen = wordOpen;',
  ],
  gloss: [
    'star6/sky-web.js',
    "if (g) { let sg = W.spriteFor('wvg'",
    "if (false) { let sg = W.spriteFor('wvg'",
  ],
  unfold: [
    'star6/sky-web.js',
    'if (it.kIn != null) it.out = wz.k < it.kIn;',
    'if (it.kIn != null) it.out = true;',
  ],
  overlap: [
    'star6/sky-web.js',
    'const t = Math.min(tAxis(x - o.ax',
    'const t = 0 * Math.min(tAxis(x - o.ax',
  ],
  ghost: [
    'star7/sky-world.js',
    'st.wvP = !!(W.web && W.web.wordOpen && W.web.wordOpen());',
    'st.wvP = false;',
  ],
  click: [
    'star6/sky-web.js',
    'if (wordView()) { wordEmpty(e); return; }',
    'if (wordView()) return;',
  ],
  drag: [
    'star7/sky-world.js',
    "const pointerSlop = type => type === 'touch' ? 10 : type === 'pen' ? 6 : 4;",
    'const pointerSlop = () => 1e9;',
  ],
  ret: [
    'star6/sky-web.js',
    'const r = web.trail[0] && web.trail[0].ret; close(); if (r) goRet(r);',
    'close();',
  ],
  trail: [
    'star6/sky-web.js',
    'web.pend = null; web.backing = true; try { open(t.kind, t.id); } finally { web.backing = false; }',
    'open(t.kind, t.id);',
  ],
  merge: [
    'star6/sky-web.js',
    "const key = D.words[wi][0] + '|' + D.words[wi][1];",
    "const key = D.words[wi][0].replace(/[\\u3040-\\u309f]/g, '');",
  ],
  leap: [
    'star6/sky-web.js',
    'S.t - deep.t0 < 0.7) return; deepBack(); });',
    'S.t - deep.t0 < 0.7) return; deepTo(0); });',
  ],
  unlabel: [
    'star6/sky-web.js',
    "el('span', 'lab ' + tone, semLab(x.rel))",
    "el('span', 'lab ' + tone, '')",
  ],
  fit: [
    'star6/sky-web.js',
    [
      ['S.H - (S.foot || 0) < 560 || deep.streamAt === sig', 'false'],
      ['if (!stream && !deepFits(pg, B))', 'if (false)'],
    ],
  ],
  dock: [
    'star6/sky-web.js',
    'if (opt.dock) { dock = opt.dock({ top, right: dockR(top) });',
    'if (false) {',
  ],
  undock: [
    'star6/sky-web.js',
    "ui.classList.remove('deep-on'); if (opt.dock) opt.dock(null);",
    "ui.classList.remove('deep-on');",
  ],
  slot: [
    'star6/sky-web.js',
    'if (list.length <= n) return list.slice();',
    'return list.slice(0, n);',
  ],
  ruby: ['star6/sky-web.js', 'mark = !!ch && p.ch === ch', 'mark = !!ch'],
  hit: ['star6/sky-web.js', '.deep .ph button { min-height: 44px; }', '.deep .ph button { }'],
  count: [
    'star6/sky-web.js',
    'const moreLeft = (m, n) => (m.pool ?',
    'const moreLeft = (m, n) => (false ?',
  ],
  entry: [
    'star6/sky-web.js',
    'const shortWide = () => S.W >= 720 && S.H - (S.foot || 0) < 560;',
    'const shortWide = () => false;',
  ],
  go: ['star6/sky-web.js', 'if (yb > yMax) { yb = yMax; fsBox(', 'if (false) { yb = yMax; fsBox('],
  level: [
    'star6/sky-web.js',
    'fam = pickOrder(id, ki, pool.filter((wi) => !used.has(wi)), pool.length)',
    'fam = W.fam[ki].filter((wi) => wi !== id && !used.has(wi))',
  ],
  edge: ['star6/sky-web.js', 'if (off <= 6) return;', 'return;'],
};

/* the faults each walk catches */
const CATCHES = {
  entries: ['split'],
  type: ['gloss'],
  depth: ['unfold'],
  overlap: ['overlap'],
  behind: ['ghost'],
  back: ['click'],
  held: ['drag'],
  return: ['ret'],
  trail: ['trail'],
  fork: ['merge', 'leap', 'unlabel'],
  'fork on glass': ['leap', 'unlabel'],
  fit: ['fit', 'dock', 'undock', 'slot', 'ruby', 'hit', 'count'],
  entry: ['entry'],
  go: ['go'],
  level: ['level'],
  edge: ['edge'],
};
/** why the sky does not mount in this browser, or nothing where it does */
function noSky({ context, renderer, hardware }) {
  if (!context) return 'this browser gives no WebGL 2 at all, the sky does not mount';
  if (!/\S/u.test(renderer)) throw new Error('WebGL 2 is here but does not say what draws it');
  return hardware ? '' : `no graphics card here (${renderer}), the sky does not mount`;
}
/** what becomes of a walk: it runs, is skipped, or fails because the fault asked for cannot be walked */
function fate(walk, plant, missing) {
  if (plant && !Object.hasOwn(FAULTS, plant))
    return { fail: `SKY_PLANT=${plant} is no fault; there are: ${Object.keys(FAULTS).join(', ')}` };
  if (plant && !CATCHES[walk].includes(plant)) return { skip: `fault planted elsewhere: ${plant}` };
  if (!missing) return {};
  return plant
    ? { fail: `SKY_PLANT=${plant} was asked for and cannot be walked: ${missing}` }
    : { skip: missing };
}

function silence() {
  Object.defineProperty(navigator, 'webdriver', { get: () => false }); // a driven browser is otherwise shown the old first screen (sky/mount.mjs)
  try {
    HTMLMediaElement.prototype.play = function () {
      this.muted = true;
      return Promise.resolve();
    };
    if (window.speechSynthesis)
      Object.getPrototypeOf(window.speechSynthesis).speak = function () {};
    for (const name of ['AudioContext', 'webkitAudioContext']) {
      const Real = window[name];
      if (Real)
        window[name] = class extends Real {
          constructor(...o) {
            super(...o);
            void this.suspend();
          }
          resume() {
            return Promise.resolve();
          }
        };
    }
  } catch {
    /* nothing to silence */
  }
}
function drawingProbe() {
  const ask = (a) => document.createElement('canvas').getContext('webgl2', a),
    fast = ask({ failIfMajorPerformanceCaveat: true }),
    gl = fast || ask();
  let renderer = '';
  if (gl) {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  }
  return {
    context: !!gl,
    renderer,
    hardware:
      !!fast &&
      !/swiftshader|llvmpipe|softpipe|lavapipe|software|basic render driver/iu.test(renderer),
  };
}

let browser, server, origin, probe;
beforeAll(async () => {
  browser = await chromium.launch({ headless: true, args: ARGS });
  probe = await (await browser.newPage()).evaluate(drawingProbe);
  console.log(
    'word view walks: renderer',
    probe.context ? probe.renderer : 'none, no WebGL 2',
    probe.hardware ? '(graphics card)' : '(the sky does not mount here)',
    PLANT ? 'PLANTED FAULT: ' + PLANT : '',
  );
  if (process.env.SKY_WALK_ORIGIN) {
    origin = process.env.SKY_WALK_ORIGIN.replace(/\/?$/, '/');
    return;
  }
  if (!probe.hardware) return;
  const site = resolveCorridorSite();
  server = createServer(async (request, response) => {
    let path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(site, path));
    try {
      if (!file.startsWith(site + sep)) throw new Error('not served');
      const body = await readFile(file);
      response.writeHead(200, {
        'content-type': TYPES[extname(file)] || 'application/octet-stream',
      });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  origin = `http://127.0.0.1:${server.address().port}/`;
}, 600000);
afterAll(async () => {
  await browser?.close();
  await new Promise((done) => (server ? server.close(done) : done()));
  if (server && !process.env.KAIRO_EVIDENCE_DIR && process.env.KAIRO_KEEP_TEST_EVIDENCE !== '1')
    rmSync(resolveCorridorEvidence(), { recursive: true, force: true }); // the assembled site's run folder (about 0.5 GB), as in sky-first-screen.test.mjs
});

async function sky({ size = MAC, touch = false, level = '' } = {}) {
  const ctx = await browser.newContext({
    viewport: size,
    deviceScaleFactor: touch ? 2 : 1,
    hasTouch: touch,
    isMobile: touch,
    locale: 'en-US',
  });
  await ctx.addInitScript(silence);
  if (level)
    await ctx.addInitScript((l) => {
      try {
        window.localStorage.setItem('kairo-exam-level-v1', l);
      } catch {
        /* no storage */
      }
    }, level); // the learner's level, as the app stores it
  await ctx.route('**/v1/audio/**', (route) =>
    route.request().method() === 'POST' ? route.abort() : route.continue(),
  ); // the walks are silent: no voice is asked for
  if (PLANT) {
    const [file, from, to] = FAULTS[PLANT];
    await ctx.route('**/sky/' + file, async (route) => {
      const r = await route.fetch();
      const body = await r.text();
      let out = body;
      for (const [a, b] of Array.isArray(from) ? from : [[from, to]]) {
        const next = out.replace(a, b);
        if (next === out)
          throw new Error(
            'planted fault found nothing to change: ' + PLANT + ' (' + a.slice(0, 40) + ')',
          );
        out = next;
      }
      await route.fulfill({ response: r, body: out });
    });
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  await page.goto(origin + '?skydir=star7', { waitUntil: 'load' });
  await page.waitForFunction(
    () => {
      const a = window.__SKY__;
      return !!(
        a &&
        a.W &&
        a.W.ready &&
        a.W.fonts &&
        a.W.star &&
        a.W.star.ok &&
        a.S.frame > 30 &&
        window.__bunkiSkyApp &&
        window.__bunkiSkyApp.engine === 'star7'
      );
    },
    null,
    { timeout: 60000 },
  );
  await page
    .waitForFunction(() => !window.__SKY__.W.star.fly, null, { timeout: 10000 })
    .catch(() => {});
  await page.waitForTimeout(1200);
  const client = await ctx.newCDPSession(page);
  return { ctx, page, client, errors };
}
const w = (page, body, arg) =>
  page.evaluate(
    new Function(
      'arg',
      'const A = window.__SKY__, W = A.W, S = A.S, R = A.wrap.getRootNode(); ' + body,
    ),
    arg,
  );
/* what the screen shows of an open word: which view, which word, its pieces, and its notes */
const view = (page) =>
  w(
    page,
    `const c = W.web.cur, items = [...(W.web.typeBoxes ? W.web.typeBoxes() : [])];
  const body = R.querySelector('.cap.wvmap'), hubs = items.filter((b) => b.k === 'kanji').map((b) => b.id).sort((a, b) => a - b);
  return { columnView: !!W.star.wv, map: c ? c.kind + ':' + c.id : null, word: c && c.kind === 'w' ? W.D.words[c.id][0] : null, hubs: [...new Set(hubs)], body: body ? body.textContent.replace(/\\s+/g, ' ').trim() : null, centre: items.some((b) => b.k === 'word' && c && b.id === c.id) };`,
  );
/* every word fanned out from a character, as it stands this frame: whether it is unfolded, on the screen, and its type */
const fans = (page) =>
  w(
    page,
    `const tb = W.web.typeBoxes(), on = (b) => b.x1 > 0 && b.x0 < S.W && b.y1 > 0 && b.y0 < S.H - S.foot, out = { all: 0, unfolded: 0, onScreen: 0, bare: [], k: W.web.wordZoomed().k };
  const pieces = new Map(); for (const b of tb) { if (!pieces.has(b.id)) pieces.set(b.id, new Set()); pieces.get(b.id).add(b.k); }
  const items = W.web.fanWords(); for (const f of items) { out.all += 1; if (!f.out) out.unfolded += 1; const word = tb.find((b) => b.k === 'word' && b.id === f.id); if (!word || !on(word)) continue; out.onScreen += 1; const p = pieces.get(f.id);
    const needRd = !!((W.rdS || W.rd)[f.id]), needGl = !!((W.glossFix && W.glossFix[f.id]) || W.D.words[f.id][2]); if ((needRd && !p.has('rd')) || (needGl && !p.has('gl'))) out.bare.push(W.D.words[f.id][0] + (needRd && !p.has('rd') ? ' (no reading)' : '') + (needGl && !p.has('gl') ? ' (no meaning)' : '')); }
  return out;`,
  );
/* every piece of writing of the view on the screen: the canvas's type and each line of type in the notes; pairs that lie over each other */
const overlaps = (page) =>
  w(
    page,
    `const wb = A.wrap.getBoundingClientRect(), H = S.H - S.foot, boxes = [];
  for (const b of W.web.typeBoxes()) if (b.x1 > 0 && b.x0 < S.W && b.y1 > 0 && b.y0 < H) boxes.push({ ...b, src: 'c:' + b.k + ':' + b.id });
  const caps = [...R.querySelectorAll('.ui .cap')].filter((n) => +getComputedStyle(n).opacity > 0.5 && getComputedStyle(n).visibility !== 'hidden');
  caps.forEach((n, ci) => { const tw = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t; while ((t = tw.nextNode())) { if (!t.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(t); for (const q of rg.getClientRects()) { if (q.width < 1 || q.height < 1) continue; const b = { x0: q.left - wb.left, y0: q.top - wb.top, x1: q.right - wb.left, y1: q.bottom - wb.top, cap: ci, src: 'n' + ci + ':' + t.textContent.trim().slice(0, 18) }; if (b.x1 > 0 && b.x0 < S.W && b.y1 > 0 && b.y0 < H) boxes.push(b); } } });
  const fixed = [...R.querySelectorAll('.ui .trail, .ui .tools')].filter((n) => getComputedStyle(n).visibility !== 'hidden' && +getComputedStyle(n).opacity > 0.1); fixed.forEach((n, fi) => { const tw = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t; while ((t = tw.nextNode())) { if (!t.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(t); for (const q of rg.getClientRects()) if (q.width >= 1 && q.height >= 1) boxes.push({ x0: q.left - wb.left, y0: q.top - wb.top, x1: q.right - wb.left, y1: q.bottom - wb.top, cap: 'fixed' + fi, fx: true, src: 'fixed:' + t.textContent.trim().slice(0, 12) }); } });
  for (const c of S.clear || []) if (Array.isArray(c)) boxes.push({ x0: c[0], y0: c[1], x1: c[0] + c[2], y1: c[1] + c[3], cap: 'app', fx: true, src: 'app button' });   // the controls that stay put: the trail, the side tools, the app's own buttons
  const hits = []; for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) { const a = boxes[i], b = boxes[j]; if ((a.cap != null && a.cap === b.cap) || (a.fx && b.fx)) continue; const ix = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), iy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); if (ix > 2 && iy > 2) hits.push(a.src + ' / ' + b.src + ' (' + ix.toFixed(0) + 'x' + iy.toFixed(0) + ')'); }
  return { n: boxes.length, hits };`,
  );
/* a stroke of wheel steps at a pad's pace (sent without waiting for each answer), with a pad's lone sideways steps and fading tail; or a mouse's notches */
async function wheel(page, client, { x, y, dy, steps = 24, ctrl = false, mouse = false, ms = 12 }) {
  const sent = [],
    t0 = Date.now();
  for (let i = 0; i < steps; i += 1) {
    const fade = mouse
        ? 1
        : i < steps * 0.6
          ? 1
          : Math.max(0.1, 1 - (i - steps * 0.6) / (steps * 0.4)),
      side = !mouse && i % 7 === 3 ? (i % 2 ? 1 : -1) : 0;
    const d = mouse ? dy : side ? 0 : ctrl ? dy * fade : Math.round(dy * fade) || Math.sign(dy);
    const step = client.send('Input.dispatchMouseEvent', {
      type: 'mouseWheel',
      x,
      y,
      deltaX: side,
      deltaY: d,
      modifiers: ctrl ? 2 : 0,
      pointerType: 'mouse',
    });
    if (mouse) {
      await step;
      await page.waitForTimeout(ms);
      continue;
    }
    sent.push(step);
    const due = t0 + (i + 1) * ms;
    while (Date.now() < due) await new Promise((done) => setTimeout(done, 1));
  }
  await Promise.all(sent);
}
/* two fingers on glass, spreading by k about (x, y) */
async function glassPinch(page, client, { x, y, d0 = 70, k = 2.2, steps = 16 }) {
  const pts = (d) => [
    { x: x - d / 2, y, id: 1 },
    { x: x + d / 2, y, id: 2 },
  ];
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(d0) });
  for (let i = 1; i <= steps; i += 1) {
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: pts(d0 * Math.pow(k, i / steps)),
    });
    await page.waitForTimeout(16);
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const settle = (page) => page.waitForTimeout(2600); // a word arrives, its notes wait their turn, and the type stands still
const openByDoor = (page, word) => w(page, 'return A.open(arg);', word); // the sky's door for the app and its search (window.__SKY__.open)
/* what the sky itself wrote, the most of each over 20 frames (W.starStats: its kanji, words, kana words and names written, and its figures drawn) */
const skyInk = (page) =>
  page.evaluate(
    () =>
      new Promise((done) => {
        const W = window.__SKY__.W,
          most = { kanji: 0, words: 0, kana: 0, names: 0, figures: 0 };
        let n = 0;
        const tick = () => {
          const s = W.starStats || {};
          for (const key of Object.keys(most)) most[key] = Math.max(most[key], s[key] || 0);
          n += 1;
          if (n < 20) requestAnimationFrame(tick);
          else done(most);
        };
        requestAnimationFrame(tick);
      }),
  );
const shut = async (page) => {
  for (let i = 0; i < 3 && (await w(page, 'return !!(W.web.cur || W.star.wv);')); i += 1) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(900);
  }
};

/* where the open word stands: which piece, its trail, its nearness, and the sky's eye and touched star beneath it */
const where = (page) =>
  w(
    page,
    "const c = W.web.cur; return { cur: c ? c.kind + ':' + c.id : null, word: c && c.kind === 'w' ? W.D.words[c.id][0] : null, trail: (W.web.trail || []).map((t) => t.label), k: W.web.wordZoomed().k, ox: W.web.wordZoomed().ox, oy: W.web.wordZoomed().oy, eye: [W.star.E[0].x, W.star.E[1].x, W.star.E[2].x], sel: W.star.sel, dropped: W.tapsDropped || 0 };",
  );
/* empty sky, measured on the screen and not asked of the sky: points at least `room` px from every piece of the view's type (web.typeBoxes), from every
 * visible piece of the sky's own layer (notes, buttons, the trail, the key, the tools) and from the app's buttons (S.clear), where the canvas itself is
 * under the pointer and no piece of the view is picked there. The farthest from everything first. */
const emptySky = (page, room) =>
  w(
    page,
    `const wb = A.wrap.getBoundingClientRect(), H = S.H - (S.foot || 0), boxes = [];
  for (const b of W.web.typeBoxes()) boxes.push(b);
  const seen = (n) => { for (let q = n; q && q !== R; q = q.parentNode) { if (!(q instanceof Element)) continue; const cs = getComputedStyle(q); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false; } return true; };
  for (const n of R.querySelectorAll('.ui *')) { if (n.children.length && !n.matches('button')) continue; if (!n.textContent.trim() && !n.matches('button')) continue; if (!seen(n)) continue; const r = n.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue; boxes.push({ x0: r.left - wb.left, y0: r.top - wb.top, x1: r.right - wb.left, y1: r.bottom - wb.top }); }
  for (const c of S.clear || []) if (Array.isArray(c)) boxes.push({ x0: c[0], y0: c[1], x1: c[0] + c[2], y1: c[1] + c[3] });
  const out = []; for (let y = 90; y < H - 40; y += 18) for (let x = 30; x < S.W - 30; x += 18) { let d = 1e9; for (const b of boxes) { const dx = Math.max(b.x0 - x, 0, x - b.x1), dy = Math.max(b.y0 - y, 0, y - b.y1); d = Math.min(d, Math.hypot(dx, dy)); } if (d < arg) continue;
    const at = R.elementFromPoint(x + wb.left, y + wb.top); if (!at || at.tagName !== 'CANVAS' || W.web.pick(x, y, 14)) continue; out.push({ x, y, d }); }
  return out.sort((a, b) => b.d - a.d).slice(0, 40);`,
    room,
  );
/* a point inside a piece of the open word's writing that nothing picks: a line of its note (a DOM note the pointer passes through), or a meaning or a
 * reading the canvas draws under or over a fanned word */
const onWriting = (page) =>
  w(
    page,
    `const wb = A.wrap.getBoundingClientRect(), H = S.H - (S.foot || 0), out = {};
  const gl = R.querySelector('.cap.wvmap .gl'); if (gl) { const r = gl.getBoundingClientRect(); out.note = { x: r.left - wb.left + r.width / 2, y: r.top - wb.top + r.height / 2, text: gl.textContent.trim() }; }
  for (const b of W.web.typeBoxes()) { if ((b.k !== 'gl' && b.k !== 'rd') || out[b.k]) continue; const y = (b.y0 + b.y1) / 2; if (y < 90 || y > H - 30) continue; for (let x = b.x0 + 4; x <= b.x1 - 4; x += 5) { if (x < 40 || x > S.W - 90 || W.web.pick(x, y, 26)) continue; const at = R.elementFromPoint(x + wb.left, y + wb.top); if (!at || at.tagName !== 'CANVAS') continue; out[b.k] = { x, y, id: b.id }; break; } }   // (clear of every word's own door by more than the map's sway)
  return out;`,
  );
/* a mouse's drag with a trackpad-like hand: small jitter at the start, uneven steps, a sideways tremble all the way */
async function noisyDrag(page, a, b, steps = 14) {
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280) * 2 - 1;
  for (const j of [1, -1, 2]) {
    await page.mouse.move(a.x + j, a.y - j);
    await page.waitForTimeout(12);
  }
  for (let i = 1; i <= steps; i += 1) {
    const t = Math.pow(i / steps, 0.8);
    await page.mouse.move(a.x + (b.x - a.x) * t + rnd() * 3, a.y + (b.y - a.y) * t + rnd() * 3);
    await page.waitForTimeout(10 + Math.round(Math.abs(rnd()) * 14));
  }
  await page.mouse.move(b.x, b.y);
  await page.mouse.up();
}
/* the first empty spot, and another at least `apart` px from it */
const twoApart = (spots, apart) => {
  const a = spots[0],
    b = spots.find((q) => Math.hypot(q.x - a.x, q.y - a.y) >= apart);
  return [a, b];
};

describe('the word view: one view from every way in, the column view\u2019s type in the map, two layers of depth', () => {
  /** a walk that cannot run is reported as skipped, never as passed; one asked for by its fault fails */
  const mayRun = (run, walk) => {
    const { fail, skip } = fate(walk, PLANT, process.env.SKY_WALK_ORIGIN ? '' : noSky(probe));
    if (fail) throw new Error(fail);
    if (skip) run.skip(skip);
  };

  test('the machine says whether it can draw the sky: the walks below run where it can, and are skipped by name where it cannot', () => {
    expect(typeof probe.hardware).toBe('boolean');
    expect(noSky(probe)).toMatch(probe.hardware ? /^$/u : /does not mount$/u);
  });

  test('no WebGL 2, software drawing and a card that does not say its name are told apart', async () => {
    const page = await browser.newPage();
    try {
      await page.evaluate(() => {
        window.HTMLCanvasElement.prototype.getContext = () => null;
      });
      const none = await page.evaluate(drawingProbe);
      expect(none).toEqual({ context: false, renderer: '', hardware: false });
      expect(noSky(none)).toMatch(/no WebGL 2 at all/u);
    } finally {
      await page.close();
    }
    const card = { context: true, renderer: 'SwiftShader', hardware: false };
    expect(noSky(card)).toMatch(/no graphics card here \(SwiftShader\)/u);
    expect(noSky({ ...card, renderer: 'Apple M4', hardware: true })).toBe('');
    for (const hardware of [true, false])
      expect(() => noSky({ ...card, renderer: ' ', hardware })).toThrow(/does not say what draws/u);
  });

  test('a fault asked for by name is known and its walk runs, or the run fails; without one a walk is skipped only where the sky does not mount', () => {
    const none = noSky({ context: false });
    for (const walk of Object.keys(CATCHES)) {
      expect(fate(walk, '', '')).toEqual({});
      expect(fate(walk, '', none)).toEqual({ skip: none });
      for (const missing of ['', none])
        for (const plant of ['typo', 'toString'])
          expect(fate(walk, plant, missing).fail).toMatch(/is no fault; there are: split, /u);
    }
    for (const plant of Object.keys(FAULTS)) {
      const walks = Object.keys(CATCHES).filter((walk) => CATCHES[walk].includes(plant));
      expect(walks, plant).not.toEqual([]);
      for (const walk of walks) {
        expect(fate(walk, plant, '')).toEqual({});
        expect(fate(walk, plant, none).fail).toMatch(/cannot be walked: this browser/u);
      }
    }
    expect(fate('edge', 'split', '')).toEqual({ skip: 'fault planted elsewhere: split' });
  });

  /* Every way a word is opened in this sky, found in its code (sky-web.js, sky-world.js, star-words.mjs, word-inlay.mjs, night-chart.mjs):
   *   among the stars: a word on a touched star's ring ('sw'), a word that floats ('w' with nothing open), a word beside the open word ('vw'),
   *     the trail's words ({ back }), the phone's word list under a star, the word inlay and the night chart ({ letter, from }): all W.starWordOpen;
   *   the app's door and its search (window.__SKY__.open); the street and the wall (window.__SKY__.openWord); a word tapped in another order
   *     (form, sound, radicals, texts, all), or inside a map; the keyboard's reach list (Tab, then Enter).
   * Each is driven as it is reached (a real click where one lands on it; else the very call the click makes) and each must give the same view. */
  test('entries: the same word from every way in shows the same view (the map, its characters and its type), never the column view', async (run) => {
    mayRun(run, 'entries');
    const { ctx, page } = await sky();
    try {
      /* 1 among the stars: the largest star near the middle, clicked; then the first word on its ring, clicked */
      const star = await w(
        page,
        'const st = W.star; let best = null; for (const k of st.hits) { const x = st.sx[k] + st.dx[k], y = st.sy[k] + st.dy[k]; if (!(st.ss[k] > 0) || x < 300 || x > S.W - 300 || y < 180 || y > S.H - 260) continue; if (!best || st.cs[k] > best.s) best = { k, x, y, s: st.cs[k] }; } return best;',
      );
      expect(star, 'a star to click').toBeTruthy();
      await page.mouse.move(star.x, star.y);
      await page.mouse.click(star.x, star.y);
      await page.waitForTimeout(2200);
      const ring = await w(
        page,
        'return (W.star.wHits || []).filter((h) => h.x > 40 && h.x < S.W - 90 && h.y > 60 && h.y < S.H - S.foot - 20).map((h) => ({ wi: h.wi, x: h.x, y: h.y }))[0] || null;',
      );
      expect(ring, 'a word on the clicked star\u2019s ring').toBeTruthy();
      await page.mouse.move(ring.x, ring.y);
      await page.mouse.click(ring.x, ring.y);
      await settle(page);
      const wi = ring.wi,
        word = await w(page, 'return W.D.words[arg][0];', wi),
        seen = { 'a word on a star\u2019s ring, clicked': await view(page) };
      const one = seen['a word on a star\u2019s ring, clicked'];
      expect(one.columnView, 'among the stars the column view does not open').toBe(false);
      expect(one.map).toBe('w:' + wi);
      expect(one.centre).toBe(true);
      expect(one.body, 'the column view\u2019s type is under the word').toMatch(/N[1-5]|\+/);
      const reading = await w(page, 'return W.D.words[arg][1];', wi),
        letter = await w(page, 'return W.D.words[arg][4][0];', wi);
      const ways = [
        [
          'a word that floats among the stars (its tap)',
          async () => {
            await w(page, "W.web.tap({ t: 'w', i: arg });", wi);
          },
        ],
        [
          'the phone\u2019s word list, the inlay, the night chart (W.starWordOpen with letter and from)',
          async () => {
            await w(
              page,
              'W.starWordOpen(arg.wi, { letter: arg.k, from: { x: S.W * 0.3, y: S.H * 0.6, size: 22 } });',
              { wi, k: letter },
            );
          },
        ],
        [
          'the trail\u2019s word ({ back })',
          async () => {
            await w(page, 'W.starWordOpen(arg, { back: 1 });', wi);
          },
        ],
        [
          'the app\u2019s door and its search (window.__SKY__.open)',
          async () => {
            await openByDoor(page, word);
          },
        ],
        [
          'the street and the wall (window.__SKY__.openWord)',
          async () => {
            await w(page, 'A.openWord(arg.word, arg.reading);', { word, reading });
          },
        ],
      ];
      for (const [name, go] of ways) {
        await shut(page);
        await go();
        await settle(page);
        seen[name] = await view(page);
      }
      /* another order: the 形 seal clicked, then the word tapped there, and the app's door there */
      await shut(page);
      const seal = await w(
        page,
        "const b = [...R.querySelectorAll('.tools button')].find((x) => x.textContent.trim().startsWith('\u5f62')); if (!b) return null; const q = b.getBoundingClientRect(), wb = A.wrap.getBoundingClientRect(); return { x: q.left - wb.left + q.width / 2, y: q.top - wb.top + q.height / 2 };",
      );
      expect(seal, 'the form seal').toBeTruthy();
      await page.mouse.click(seal.x, seal.y);
      await page.waitForTimeout(2400);
      expect(await w(page, 'return W.lens;')).toBe('form');
      await w(page, "W.web.tap({ t: 'w', i: arg });", wi);
      await settle(page);
      seen['a word tapped in the form order'] = await view(page);
      await shut(page);
      await openByDoor(page, word);
      await settle(page);
      seen['the app\u2019s door in the form order'] = await view(page);
      for (const [name, v] of Object.entries(seen))
        console.log(
          'entries:',
          word,
          '|',
          name,
          '|',
          JSON.stringify({
            columnView: v.columnView,
            map: v.map,
            hubs: v.hubs,
            body: (v.body || '').slice(0, 60),
          }),
        );
      for (const [name, v] of Object.entries(seen)) {
        expect(v.columnView, name + ': no column view').toBe(false);
        expect(v.map, name + ': the map of the word').toBe(one.map);
        expect(v.hubs, name + ': its characters').toEqual(one.hubs);
        expect(v.body, name + ': its type').toBe(one.body);
      }
      /* the keyboard: Tab reaches a word of the sky; Enter opens it in the same view */
      await shut(page);
      await page.mouse.click(8, 8);
      let reached = false;
      for (let i = 0; i < 40 && !reached; i += 1) {
        await page.keyboard.press('Tab');
        reached = await page.evaluate(() => {
          const a = document.activeElement,
            r = a && a.shadowRoot ? a.shadowRoot.activeElement : a;
          return !!(r && r.closest && r.closest('.reach'));
        });
      }
      if (reached) {
        await page.keyboard.press('Enter');
        await settle(page);
        const kb = await view(page);
        console.log(
          'entries: the keyboard\u2019s reach list, Enter |',
          JSON.stringify({ columnView: kb.columnView, map: kb.map }),
        );
        if (kb.map && kb.map.startsWith('w:')) {
          expect(kb.columnView).toBe(false);
          expect(kb.body).toBeTruthy();
        }
      } else
        console.log(
          "entries: the keyboard\u2019s reach list was not reached by Tab here (sky-first-screen walks it); its Enter opens the map in the code (open('w', i))",
        );
    } finally {
      await ctx.close();
    }
  }, 150000);

  test('type: every fanned word carries its reading and its meaning; the open word its reading over each kanji, its level, how it is made (言語, 生活)', async (run) => {
    mayRun(run, 'type');
    const { ctx, page } = await sky();
    try {
      for (const word of ['言語', '生活']) {
        await openByDoor(page, word);
        await settle(page);
        const f = await fans(page),
          v = await view(page);
        const centre = await w(
          page,
          "const c = W.web.cur, r = W.readShown(c.id), tb = W.web.typeBoxes(); return { per: r.kind === 'split' ? r.per.length : 1, rd: tb.filter((b) => b.k === 'rd' && b.id === c.id).length };",
        );
        console.log('type:', word, JSON.stringify({ fans: f, centre, body: v.body }));
        expect(f.onScreen, word + ': words fanned out on the screen').toBeGreaterThanOrEqual(10);
        expect(f.bare, word + ': fanned words without their reading or meaning').toEqual([]);
        expect(centre.rd, word + ': a reading over each kanji').toBe(centre.per);
        expect(v.body).toMatch(/N[1-5]/);
        expect(v.body).toMatch(/[+\uff0b]/); // how it is made: 言 げん ＋ 語 ご
        await page.keyboard.press('Escape');
        await page.waitForTimeout(1200);
      }
    } finally {
      await ctx.close();
    }
  }, 120000);

  test('depth: nearer unfolds every word of each kanji and brings the meanings up; Escape and the wheel fold them away; on glass too; an unfolded word opens from where it stood', async (run) => {
    mayRun(run, 'depth');
    const { ctx, page, client } = await sky();
    try {
      await openByDoor(page, '生活');
      await settle(page);
      const rest = await fans(page);
      // The same sixteen words at rest, including on a fresh opening before zooming again.
      const visibleIds = () =>
        w(
          page,
          'return W.web.fanWords().filter(f => !f.out).map(f => f.id).sort((a, b) => a - b);',
        );
      const initial = await visibleIds();
      expect(initial).toHaveLength(16);
      expect(new Set(initial).size).toBe(initial.length);
      const hub = await w(
        page,
        "const b = W.web.typeBoxes().find((x) => x.k === 'kanji'); return b ? { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, id: b.id } : null;",
      );
      /* a trackpad pinch about the first kanji: what is under the fingers stays under them */
      await wheel(page, client, {
        x: Math.round(hub.x),
        y: Math.round(hub.y),
        dy: -5,
        steps: 24,
        ctrl: true,
      });
      await page.waitForTimeout(700);
      const near = await fans(page);
      const held = await w(
        page,
        "const b = W.web.typeBoxes().find((x) => x.k === 'kanji' && x.id === arg); return b ? { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 } : null;",
        hub.id,
      );
      console.log(
        'depth: rest',
        JSON.stringify(rest),
        'near',
        JSON.stringify(near),
        'kanji under the hand',
        JSON.stringify(hub),
        '->',
        JSON.stringify(held),
      );
      expect(near.k).toBeGreaterThan(1.8);
      expect(near.k).toBeLessThan(4);
      expect(near.onScreen, 'nearer, the unfolded words stand on the screen').toBeGreaterThan(
        rest.onScreen,
      );
      expect(
        Math.hypot(held.x - hub.x, held.y - hub.y),
        'the kanji under the fingers stays under them',
      ).toBeLessThan(24);
      expect(near.unfolded).toBeGreaterThan(rest.unfolded * 2);
      await wheel(page, client, {
        x: Math.round(hub.x),
        y: Math.round(hub.y),
        dy: -10,
        steps: 24,
        ctrl: true,
      });
      await page.waitForTimeout(700);
      const nearest = await fans(page);
      console.log('depth: nearest', JSON.stringify(nearest));
      expect(nearest.unfolded, 'nearer still unfolds every word of each kanji').toBe(nearest.all);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(1100);
      await wheel(page, client, {
        x: Math.round(hub.x),
        y: Math.round(hub.y),
        dy: -5,
        steps: 24,
        ctrl: true,
      });
      await page.waitForTimeout(700);
      expect(near.bare).toEqual([]);
      /* an unfolded word, clicked, opens from where it stood */
      const pick = await w(
        page,
        "const st = W.web.fanWords().filter((f) => f.folded && !f.out && f.a > 0.9); const tb = W.web.typeBoxes(); for (const f of st) { const b = tb.find((x) => x.k === 'word' && x.id === f.id); if (b && b.x0 > 20 && b.x1 < S.W - 90 && b.y0 > 80 && b.y1 < S.H - S.foot - 20) return { id: f.id, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; } return null;",
      );
      expect(pick, 'an unfolded word on the screen to click').toBeTruthy();
      {
        await w(
          page,
          'window.__born = null; const W2 = W; const t0 = performance.now(); const tick = () => { const it = W2.web.cur && W2.web.cur.id === arg ? W2.web.centreAt && W2.web.centreAt() : null; if (it) { window.__born = it; return; } if (performance.now() - t0 < 3000) requestAnimationFrame(tick); }; requestAnimationFrame(tick);',
          pick.id,
        );
        await page.mouse.move(pick.x, pick.y);
        await page.mouse.click(pick.x, pick.y);
        await page.waitForTimeout(300);
        const born = await w(page, 'return window.__born;');
        console.log(
          'depth: unfolded word clicked',
          JSON.stringify(pick),
          'its first place as the open word',
          JSON.stringify(born),
        );
        expect(await w(page, 'return W.web.cur ? W.web.cur.id : -1;')).toBe(pick.id);
        expect(
          Math.hypot(born.x - pick.x, born.y - pick.y),
          'it grows from where it stood',
        ).toBeLessThan(40);
        await settle(page);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(1200);
        await openByDoor(page, '生活');
        await settle(page);
        expect(await visibleIds(), 'reopening the same word').toEqual(initial);
        await wheel(page, client, {
          x: Math.round(hub.x),
          y: Math.round(hub.y),
          dy: -5,
          steps: 24,
          ctrl: true,
        });
        await page.waitForTimeout(700);
      }
      /* Escape: back to the whole word, still open */
      await page.keyboard.press('Escape');
      await page.waitForTimeout(1100);
      const back = await fans(page),
        still = await view(page);
      console.log('depth: after Escape', JSON.stringify(back), still.map);
      expect(back.k).toBeLessThan(1.01);
      expect(back.unfolded).toBe(rest.unfolded);
      expect(await visibleIds(), 'after Escape').toEqual(initial);
      expect(still.map).toBe('w:' + (await w(page, "return W.byWord.get('生活');")));
      /* nearer by a pinch again, then out by a mouse wheel's notches */
      await wheel(page, client, {
        x: Math.round(hub.x),
        y: Math.round(hub.y),
        dy: -5,
        steps: 24,
        ctrl: true,
      });
      await page.waitForTimeout(500);
      const near2 = await fans(page);
      await wheel(page, client, {
        x: Math.round(hub.x),
        y: Math.round(hub.y),
        dy: 100,
        steps: 14,
        mouse: true,
        ms: 40,
      });
      await page.waitForTimeout(900);
      const out = await fans(page);
      console.log(
        'depth: pinch',
        near2.k.toFixed(2),
        near2.unfolded,
        '-> wheel out',
        out.k.toFixed(2),
        out.unfolded,
      );
      expect(near2.unfolded).toBeGreaterThan(rest.unfolded);
      expect(out.k).toBeLessThan(1.05);
      expect(out.unfolded).toBe(rest.unfolded);
      expect(await visibleIds(), 'after zooming out').toEqual(initial);
    } finally {
      await ctx.close();
    }
    /* on glass, at a phone's size: two fingers on a kanji; then a finger's drag brings more of its words onto the screen */
    const ph = await sky({ size: PHONE, touch: true });
    try {
      await openByDoor(ph.page, '言語');
      await settle(ph.page);
      const rest = await fans(ph.page),
        ids = async () =>
          w(
            ph.page,
            "const tb = W.web.typeBoxes(), on = (b) => b.x1 > 0 && b.x0 < S.W && b.y1 > 0 && b.y0 < S.H - S.foot; return W.web.fanWords().filter((f) => !f.out && tb.some((b) => b.k === 'word' && b.id === f.id && on(b))).map((f) => f.id);",
          );
      const kan = await w(
        ph.page,
        "const b = W.web.typeBoxes().find((x) => x.k === 'kanji'); return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };",
      );
      await glassPinch(ph.page, ph.client, {
        x: Math.round(kan.x),
        y: Math.round(kan.y),
        d0: 70,
        k: 2.2,
      });
      await ph.page.waitForTimeout(700);
      const near = await fans(ph.page),
        seen0 = await ids();
      await ph.client.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: 200, y: 560, id: 3 }],
      });
      for (let i = 1; i <= 14; i += 1) {
        await ph.client.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: 200, y: 560 - i * 22, id: 3 }],
        });
        await ph.page.waitForTimeout(16);
      }
      await ph.client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await ph.page.waitForTimeout(800);
      const seen1 = await ids(),
        fresh = seen1.filter((i) => !seen0.includes(i));
      console.log(
        'depth on glass: rest',
        JSON.stringify(rest),
        'near',
        JSON.stringify(near),
        'on screen',
        seen0.length,
        '-> after a drag',
        seen1.length,
        'new',
        fresh.length,
      );
      expect(near.k).toBeGreaterThan(1.8);
      expect(near.unfolded).toBeGreaterThan(rest.unfolded * 3);
      expect(
        near.onScreen,
        'nearer, the phone shows more of the kanji\u2019s words',
      ).toBeGreaterThan(rest.onScreen);
      expect(fresh.length, 'a drag brings more of its words onto the screen').toBeGreaterThan(0);
      await ph.page.keyboard.press('Escape');
      await ph.page.waitForTimeout(1100);
      expect((await fans(ph.page)).unfolded).toBe(rest.unfolded);
    } finally {
      await ph.ctx.close();
    }
  }, 180000);

  for (const [name, size, touch] of [
    ['1728 x 1117', MAC, false],
    ['390 x 844', PHONE, true],
  ]) {
    test(`overlap: no writing of the view over other writing at ${name}, at rest and nearer (言語, 会社)`, async (run) => {
      mayRun(run, 'overlap');
      const { ctx, page, client } = await sky({ size, touch });
      try {
        for (const word of ['言語', '会社']) {
          await openByDoor(page, word);
          await settle(page);
          const r = await overlaps(page);
          console.log(
            'overlap',
            name,
            word,
            'at rest:',
            r.n,
            'pieces,',
            r.hits.length,
            'over each other',
            r.hits.slice(0, 8),
          );
          expect(r.n).toBeGreaterThan(touch ? 10 : 40);
          expect(r.hits, word + ' at rest').toEqual([]);
          const c = await w(
            page,
            "const b = W.web.typeBoxes().find((x) => x.k === 'kanji'); return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 + (S.W < 720 ? 90 : 0) };",
          );
          if (touch)
            await glassPinch(page, client, {
              x: Math.round(c.x),
              y: Math.round(c.y),
              d0: 70,
              k: 2.0,
            });
          else
            await wheel(page, client, {
              x: Math.round(c.x),
              y: Math.round(c.y),
              dy: -4,
              steps: 24,
              ctrl: true,
            });
          await page.waitForTimeout(900);
          const n = await overlaps(page),
            k = await w(page, 'return W.web.wordZoomed().k;');
          console.log(
            'overlap',
            name,
            word,
            'nearer (x' + k.toFixed(2) + '):',
            n.n,
            'pieces,',
            n.hits.length,
            'over each other',
            n.hits.slice(0, 8),
          );
          expect(k).toBeGreaterThan(1.6);
          expect(n.n, 'nearer, writing stands on the screen to measure').toBeGreaterThan(
            touch ? 10 : 30,
          );
          expect(n.hits, word + ' nearer').toEqual([]);
          await page.keyboard.press('Escape');
          await page.waitForTimeout(900);
          await page.keyboard.press('Escape');
          await page.waitForTimeout(1200);
        }
      } finally {
        await ctx.close();
      }
    }, 150000);
  }

  test('behind: no writing of the sky and no figure behind an open word, at 1728 x 1117 and 390 x 844 (言語, 生活); closed, the sky writes again', async (run) => {
    mayRun(run, 'behind');
    const none = { kanji: 0, words: 0, kana: 0, names: 0, figures: 0 };
    for (const [name, size, touch] of [
      ['1728 x 1117', MAC, false],
      ['390 x 844', PHONE, true],
    ]) {
      const { ctx, page } = await sky({ size, touch });
      try {
        const rest = await skyInk(page);
        console.log('behind', name, 'the sky at rest:', JSON.stringify(rest));
        expect(rest.kanji + rest.words, name + ': at rest the sky writes').toBeGreaterThan(0);
        expect(rest.figures, name + ': and draws its figures').toBeGreaterThan(0);
        for (const word of ['言語', '生活']) {
          await openByDoor(page, word);
          await settle(page);
          const open = await w(
            page,
            "const c = W.web.cur; return c && c.kind === 'w' ? W.D.words[c.id][0] : '';",
          );
          expect(open, name + ': the word is open').toBe(word);
          const ink = await skyInk(page);
          console.log('behind', name, word, 'open:', JSON.stringify(ink));
          expect(
            ink,
            name + ' ' + word + ': nothing of the sky written or drawn behind it',
          ).toEqual(none);
          await shut(page);
          await page.waitForTimeout(1500);
          const back = await skyInk(page);
          console.log('behind', name, word, 'closed:', JSON.stringify(back));
          expect(back.kanji + back.words, name + ': closed, the sky writes again').toBeGreaterThan(
            0,
          );
          expect(back.figures, name + ': and draws its figures again').toBeGreaterThan(0);
        }
      } finally {
        await ctx.close();
      }
    }
  }, 150000);
  test('back: one clean click on the empty sky goes back one layer, as Escape does, to the view as he left it; writing stays; a double click is one step; a tap on glass too', async (run) => {
    mayRun(run, 'back');
    const { ctx, page, client, errors } = await sky();
    try {
      const before = await where(page);
      /* 言語 from the sky's search ("/", gengo, Enter): the eye flies there and the word opens */
      await page.keyboard.press('/');
      await page.keyboard.type('gengo', { delay: 40 });
      await page.waitForTimeout(150);
      await page.keyboard.press('Enter');
      await page.waitForFunction(
        () => {
          const W = window.__SKY__.W;
          return W.web.cur && W.web.cur.kind === 'w' && !W.web.pend && !W.star.fly;
        },
        null,
        { timeout: 8000 },
      );
      await settle(page);
      const opened = await where(page);
      expect(opened.word, 'the search opens 言語').toBe('言語');
      expect(opened.trail).toEqual(['言語']);
      /* a click on its writing leaves it where it is (19 Dec: never pushed back "with zero connection at all to the click") */
      const ink = await onWriting(page);
      console.log('back: writing clicked', JSON.stringify(ink));
      expect(ink.note, 'the word\u2019s meaning, a note under it').toBeTruthy();
      expect(ink.gl || ink.rd, 'a meaning or a reading the canvas draws').toBeTruthy();
      for (const q of [ink.note, ink.gl, ink.rd].filter(Boolean)) {
        await page.mouse.move(q.x, q.y);
        await page.mouse.click(q.x, q.y);
        await page.waitForTimeout(900);
        expect((await where(page)).cur, 'a click on its writing at ' + JSON.stringify(q)).toBe(
          opened.cur,
        );
      }
      /* nearer by a pinch, then a word unfolded there, clicked: it opens */
      const hub = await w(
        page,
        "const b = W.web.typeBoxes().find((x) => x.k === 'kanji'); return { x: Math.round((b.x0 + b.x1) / 2), y: Math.round((b.y0 + b.y1) / 2) };",
      );
      await wheel(page, client, { x: hub.x, y: hub.y, dy: -5, steps: 24, ctrl: true });
      await page.waitForTimeout(900);
      const near = await where(page);
      expect(near.k, 'nearer').toBeGreaterThan(1.5);
      const next = await w(
        page,
        "const tb = W.web.typeBoxes(); for (const f of W.web.fanWords()) { if (f.out || f.a < 0.9) continue; const b = tb.find((x) => x.k === 'word' && x.id === f.id); if (b && b.x0 > 30 && b.x1 < S.W - 90 && b.y0 > 90 && b.y1 < S.H - S.foot - 30) return { id: f.id, word: W.D.words[f.id][0], x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; } return null;",
      );
      expect(next, 'a word of 言語\u2019s kanji to open').toBeTruthy();
      await page.mouse.move(next.x, next.y);
      await page.mouse.click(next.x, next.y);
      await settle(page);
      const deeper = await where(page);
      expect(deeper.word, 'it opens').toBe(next.word);
      expect(deeper.trail).toEqual(['言語', next.word]);
      /* one click on the empty sky: back to 言語, as he left it (as near, and in the same place under the hand) */
      const [e1] = await emptySky(page, 40);
      expect(e1, 'empty sky on the screen').toBeTruthy();
      await page.mouse.move(e1.x, e1.y);
      await page.mouse.click(e1.x, e1.y);
      await page.waitForTimeout(1200);
      const back1 = await where(page);
      console.log(
        'back: 言語 nearer',
        JSON.stringify({ k: near.k, ox: near.ox, oy: near.oy }),
        '->',
        next.word,
        '-> empty sky at',
        JSON.stringify(e1),
        '->',
        JSON.stringify({
          cur: back1.cur,
          trail: back1.trail,
          k: back1.k,
          ox: back1.ox,
          oy: back1.oy,
        }),
      );
      expect(back1.cur, 'one click on the empty sky: one layer back, to 言語').toBe(opened.cur);
      expect(back1.trail).toEqual(['言語']);
      expect(Math.abs(back1.k - near.k), 'as near as he left it').toBeLessThan(0.05);
      expect(
        Math.hypot(back1.ox - near.ox, back1.oy - near.oy),
        'and where he left it under the hand',
      ).toBeLessThan(12);
      /* a double click on the empty sky is one step: from nearer to the whole word, still open */
      const [e2] = await emptySky(page, 40);
      await page.mouse.move(e2.x, e2.y);
      await page.mouse.dblclick(e2.x, e2.y);
      await page.waitForTimeout(1200);
      const whole = await where(page);
      console.log(
        'back: double click at',
        JSON.stringify(e2),
        '->',
        JSON.stringify({ cur: whole.cur, k: whole.k }),
      );
      expect(whole.cur, 'a double click is one step, not two').toBe(opened.cur);
      expect(whole.k, 'back to the whole word').toBeLessThan(1.01);
      /* one more click: from the first word to the sky, as it stood before the search flew it away (21 Dec: the search's return address; the eye, the touched star) */
      const [e3] = await emptySky(page, 40);
      await page.mouse.move(e3.x, e3.y);
      await page.mouse.click(e3.x, e3.y);
      await page.waitForFunction(() => !window.__SKY__.W.star.fly, null, { timeout: 6000 });
      await page.waitForTimeout(600);
      const sky0 = await where(page);
      const moved = Math.hypot(...sky0.eye.map((v, i) => v - before.eye[i]));
      console.log(
        'back: from the first word to the sky',
        JSON.stringify({ cur: sky0.cur, sel: [before.sel, sky0.sel], eyeFromBefore: moved }),
      );
      expect(sky0.cur, 'from the first word: the sky').toBeNull();
      expect(moved, 'the eye where it stood before the search').toBeLessThan(1);
      expect(sky0.sel, 'the same star touched as before the search').toBe(before.sel);
      expect(errors).toEqual([]);
    } finally {
      await ctx.close();
    }
    /* on glass at a phone's size: a tap on the word's note stays; a tap on the empty sky goes back one layer */
    const ph = await sky({ size: PHONE, touch: true });
    try {
      await openByDoor(ph.page, '言語');
      await settle(ph.page);
      const tap = async (q) => {
        await ph.client.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x: q.x, y: q.y, id: 9 }],
        });
        await ph.page.waitForTimeout(60);
        await ph.client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await ph.page.waitForTimeout(1200);
      };
      const open = await where(ph.page),
        ink = await onWriting(ph.page);
      expect(open.word).toBe('言語');
      if (ink.note) {
        await tap(ink.note);
        expect((await where(ph.page)).cur, 'a tap on its note stays').toBe(open.cur);
      }
      const spots = await emptySky(ph.page, 26);
      console.log('back on glass: empty sky', JSON.stringify(spots.slice(0, 3)));
      expect(spots.length, 'empty sky on the phone').toBeGreaterThan(0);
      await tap(spots[0]);
      expect(
        (await where(ph.page)).cur,
        'a tap on the empty sky: one layer back, to the sky',
      ).toBeNull();
    } finally {
      await ph.ctx.close();
    }
  }, 180000);

  test('held: a drag, a trackpad stroke, a pinch or the wheel that ends over the empty sky closes nothing, at rest or nearer; on glass neither', async (run) => {
    mayRun(run, 'held');
    const { ctx, page, client, errors } = await sky();
    try {
      await openByDoor(page, '言語');
      await settle(page);
      const open = await where(page);
      expect(open.word).toBe('言語');
      const still = async (label, k) => {
        await page.waitForTimeout(900);
        const now = await where(page);
        console.log(
          'held:',
          label,
          JSON.stringify({ cur: now.cur, k: now.k, dropped: now.dropped }),
        );
        expect(now.cur, label + ': the word stays open').toBe(open.cur);
        if (k != null)
          expect(Math.abs(now.k - k), label + ': as near as it was').toBeLessThan(0.08);
        return now;
      };
      /* at rest: a drag with a trackpad's jitter, from empty sky to empty sky */
      let [a, b] = twoApart(await emptySky(page, 40), 160);
      expect(a && b, 'two spots of empty sky').toBeTruthy();
      await noisyDrag(page, a, b);
      await still('a jittery drag at rest');
      /* a trackpad pinch about an empty spot, ending there */
      [a, b] = twoApart(await emptySky(page, 40), 160);
      await wheel(page, client, { x: a.x, y: a.y, dy: -5, steps: 24, ctrl: true });
      const near = await still('a pinch over the empty sky');
      expect(near.k, 'it came nearer').toBeGreaterThan(1.5);
      /* nearer: a jittery drag moves it and closes nothing; nor does it step back to the whole word */
      [a, b] = twoApart(await emptySky(page, 30), 120);
      expect(a && b, 'two spots of empty sky nearer').toBeTruthy();
      await noisyDrag(page, a, b, 10);
      await still('a jittery drag nearer', near.k); // (where the drag leaves it depends on the edge it springs back from; that it stays open and near is the point)
      /* a trackpad's two-finger stroke over the empty sky */
      [a] = await emptySky(page, 30);
      await wheel(page, client, { x: a.x, y: a.y, dy: 6, steps: 18 });
      await still('a two-finger stroke', near.k);
      /* a press the wheel moved, released where it went down */
      [a] = await emptySky(page, 30);
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await wheel(page, client, { x: a.x, y: a.y, dy: -2, steps: 8, ctrl: true });
      await page.mouse.up();
      await still('a press with a pinch in it');
      /* the wheel's notches back out, ending over the empty sky */
      [a] = await emptySky(page, 30);
      await wheel(page, client, { x: a.x, y: a.y, dy: 100, steps: 14, mouse: true, ms: 40 });
      const out = await still('the wheel back out');
      expect(out.k, 'back to the whole word').toBeLessThan(1.05);
      expect(errors).toEqual([]);
    } finally {
      await ctx.close();
    }
    const ph = await sky({ size: PHONE, touch: true });
    try {
      await openByDoor(ph.page, '言語');
      await settle(ph.page);
      const open = await where(ph.page),
        [a, b] = twoApart(await emptySky(ph.page, 24), 90);
      expect(a && b, 'two spots of empty sky on the phone').toBeTruthy();
      /* a finger's drag from empty sky to empty sky */
      await ph.client.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: a.x, y: a.y, id: 4 }],
      });
      for (let i = 1; i <= 12; i += 1)
        await ph.client.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [
            {
              x: a.x + ((b.x - a.x) * i) / 12 + (i % 2 ? 2 : -2),
              y: a.y + ((b.y - a.y) * i) / 12,
              id: 4,
            },
          ],
        });
      await ph.client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await ph.page.waitForTimeout(900);
      expect((await where(ph.page)).cur, 'a finger\u2019s drag on glass closes nothing').toBe(
        open.cur,
      );
      /* two fingers spread over the empty sky */
      await glassPinch(ph.page, ph.client, {
        x: Math.round(a.x),
        y: Math.round(a.y),
        d0: 60,
        k: 1.8,
      });
      await ph.page.waitForTimeout(900);
      const pinched = await where(ph.page);
      console.log(
        'held on glass: after two fingers',
        JSON.stringify({ cur: pinched.cur, k: pinched.k }),
      );
      expect(pinched.cur, 'two fingers on glass close nothing').toBe(open.cur);
    } finally {
      await ph.ctx.close();
    }
  }, 180000);

  /* (21 Dec) the sky's search with its return address, and the trail's steps as he left them */
  const eyeNow = (page) =>
    w(
      page,
      "const c = W.web.cur; return { cur: c ? c.kind + ':' + c.id : null, word: c && c.kind === 'w' ? W.D.words[c.id][0] : null, eye: [W.star.E[0].x, W.star.E[1].x, W.star.E[2].x], a: W.cam.a + W.cam.yaw.x, p: W.tgt.pitch, lf: W.star.lf.x, sel: W.star.sel, lens: W.lens, k: W.web.wordZoomed().k, ox: W.web.wordZoomed().ox, oy: W.web.wordZoomed().oy };",
    );
  const still = (page) =>
    page
      .waitForFunction(() => !window.__SKY__.W.star.fly && !window.__SKY__.W.web.pend, null, {
        timeout: 9000,
      })
      .then(() => page.waitForTimeout(700));
  async function search(page, typed, word) {
    await page.keyboard.press('/');
    await page.keyboard.type(typed, { delay: 40 });
    await page.waitForTimeout(150);
    await page.keyboard.press('Enter');
    await page.waitForFunction(
      (word) => {
        const W = window.__SKY__.W,
          c = W.web.cur;
        return !!c && c.kind === 'w' && W.D.words[c.id][0] === word && !W.web.pend && !W.star.fly;
      },
      word,
      { timeout: 9000 },
    );
    await settle(page);
  }
  const clickAt = async (page, q) => {
    await page.mouse.move(q.x, q.y);
    await page.mouse.click(q.x, q.y);
  };

  test('return: a word the sky\u2019s search opened goes back at one step to the view from before the search (the eye, its width and turn, the touched star; a word open before, as near)', async (run) => {
    mayRun(run, 'return');
    const { ctx, page, client, errors } = await sky();
    try {
      /* a star touched (neither of 言語's kanji), so the view before the search is not the sky at rest */
      const star = await w(
        page,
        'const st = W.star, own = W.D.words[1847][4]; let best = null; for (const k of st.hits) { const x = st.sx[k] + st.dx[k], y = st.sy[k] + st.dy[k]; if (own.includes(k) || !(st.ss[k] > 0) || x < 300 || x > S.W - 300 || y < 180 || y > S.H - 260) continue; if (!best || st.cs[k] > best.s) best = { k, x, y, s: st.cs[k] }; } return best;',
      );
      await clickAt(page, star);
      await still(page);
      const before = await eyeNow(page);
      expect(before.sel, 'a star is touched').toBeGreaterThanOrEqual(0);
      await search(page, 'gengo', '言語');
      const there = await eyeNow(page);
      console.log(
        'return: touched',
        JSON.stringify(star),
        'before',
        JSON.stringify(before),
        'searched',
        JSON.stringify(there),
      );
      expect(
        Math.hypot(...there.eye.map((v, i) => v - before.eye[i])) > 20 || there.sel !== before.sel,
        'the search flew the sky away',
      ).toBe(true);
      const [e1] = await emptySky(page, 40);
      await clickAt(page, e1);
      await still(page);
      const after = await eyeNow(page);
      const moved = Math.hypot(...after.eye.map((v, i) => v - before.eye[i]));
      console.log(
        'return: before',
        JSON.stringify(before),
        'searched',
        JSON.stringify({ eye: there.eye, sel: there.sel }),
        'one step back',
        JSON.stringify(after),
      );
      expect(after.cur, 'one step back from the found word: the sky').toBeNull();
      expect(after.sel, 'the star touched before the search').toBe(before.sel);
      expect(moved, 'the eye where it stood before the search').toBeLessThan(2);
      expect(Math.abs(after.a - before.a), 'turned as before').toBeLessThan(0.003);
      expect(Math.abs(after.p - before.p), 'tilted as before').toBeLessThan(0.003);
      expect(Math.abs(after.lf - before.lf), 'as wide a view as before').toBeLessThan(0.003);
      /* a word open and nearer before the search: one step back from the found word is that word, as near and where it stood under the hand */
      await openByDoor(page, '生活');
      await settle(page);
      const hub = await w(
        page,
        "const b = W.web.typeBoxes().find((x) => x.k === 'kanji'); return { x: Math.round((b.x0 + b.x1) / 2), y: Math.round((b.y0 + b.y1) / 2) };",
      );
      await wheel(page, client, { x: hub.x, y: hub.y, dy: -5, steps: 24, ctrl: true });
      await page.waitForTimeout(900);
      const near = await eyeNow(page);
      expect(near.k, '生活 nearer').toBeGreaterThan(1.5);
      await search(page, 'gengo', '言語');
      const [e2] = await emptySky(page, 40);
      await clickAt(page, e2);
      await page.waitForTimeout(1400);
      const back = await eyeNow(page);
      console.log(
        'return: 生活 nearer',
        JSON.stringify({ k: near.k, ox: near.ox, oy: near.oy }),
        '-> search 言語 -> one step back',
        JSON.stringify({ cur: back.cur, word: back.word, k: back.k, ox: back.ox, oy: back.oy }),
      );
      expect(back.word, 'one step back from the found word: the word open before the search').toBe(
        '生活',
      );
      expect(Math.abs(back.k - near.k), 'as near as he left it').toBeLessThan(0.05);
      expect(Math.hypot(back.ox - near.ox, back.oy - near.oy), 'where it stood').toBeLessThan(12);
      expect(errors).toEqual([]);
    } finally {
      await ctx.close();
    }
  }, 150000);

  test('trail: an earlier step of the trail comes back as he left it, a word as near and where it stood, a whole family with its zoom', async (run) => {
    mayRun(run, 'trail');
    const { ctx, page, client, errors } = await sky();
    const crumb = (label) =>
      w(
        page,
        "const wb = A.wrap.getBoundingClientRect(), b = [...R.querySelectorAll('.trail button')].find((n) => n.textContent.trim() === arg); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left - wb.left + r.width / 2, y: r.top - wb.top + r.height / 2 };",
        label,
      );
    try {
      /* 言語 nearer, a word unfolded there opened, then one of that word's: three steps */
      await openByDoor(page, '言語');
      await settle(page);
      const hub = await w(
        page,
        "const b = W.web.typeBoxes().find((x) => x.k === 'kanji'); return { x: Math.round((b.x0 + b.x1) / 2), y: Math.round((b.y0 + b.y1) / 2) };",
      );
      await wheel(page, client, { x: hub.x, y: hub.y, dy: -5, steps: 24, ctrl: true });
      await page.waitForTimeout(900);
      const near = await eyeNow(page);
      expect(near.k, 'nearer').toBeGreaterThan(1.5);
      const fanned = () =>
        w(
          page,
          "const tb = W.web.typeBoxes(); for (const f of W.web.fanWords()) { if (f.out || f.a < 0.9) continue; const b = tb.find((x) => x.k === 'word' && x.id === f.id); if (b && b.x0 > 30 && b.x1 < S.W - 90 && b.y0 > 90 && b.y1 < S.H - S.foot - 30) return { id: f.id, word: W.D.words[f.id][0], x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; } return null;",
        );
      const w2 = await fanned();
      await clickAt(page, w2);
      await settle(page);
      const w3 = await fanned();
      await clickAt(page, w3);
      await settle(page);
      const three = await w(page, 'return W.web.trail.map((t) => t.label);');
      expect(three, 'three steps').toEqual(['言語', w2.word, w3.word]);
      const c1 = await crumb('言語');
      await clickAt(page, c1);
      await page.waitForTimeout(1400);
      const back = await eyeNow(page);
      console.log(
        'trail: 言語 nearer',
        JSON.stringify({ k: near.k, ox: near.ox, oy: near.oy }),
        '->',
        w2.word,
        '->',
        w3.word,
        '-> the trail\u2019s 言語',
        JSON.stringify({ cur: back.cur, k: back.k, ox: back.ox, oy: back.oy }),
      );
      expect(back.word, 'the trail\u2019s first step').toBe('言語');
      expect(Math.abs(back.k - near.k), 'as near as he left it').toBeLessThan(0.05);
      expect(Math.hypot(back.ox - near.ox, back.oy - near.oy), 'where it stood').toBeLessThan(12);
      /* a whole family brought nearer by the wheel, a word listed in it opened, then the trail's step for the family */
      await shut(page);
      const gi = await w(
        page,
        "return W.radicalOrder().groups.findIndex((g) => g.key === '口' && !g.none);",
      );
      await w(page, 'W.web.openFamily(arg);', gi);
      await page.waitForFunction(() => !window.__SKY__.W.star.fly, null, { timeout: 8000 });
      await page.waitForTimeout(1800);
      const ch = await w(
        page,
        "const ks = [...W.web.items.values()].filter((it) => it.kind === 'k' && !it.out && it.a.x > 0.9 && it.x.x > 200 && it.x.x < S.W - 260 && it.y.x > 160 && it.y.x < S.H - 200).sort((a, b) => b.s.x - a.s.x); const it = ks[1]; return { x: Math.round(it.x.x), y: Math.round(it.y.x) };",
      );
      await page.mouse.move(ch.x, ch.y);
      await wheel(page, client, { x: ch.x, y: ch.y, dy: -100, steps: 3, mouse: true, ms: 60 });
      await page.waitForTimeout(900);
      const fz = await w(page, 'return W.web.famZoom();');
      expect(fz.k, 'the family nearer').toBeGreaterThan(1.5);
      const label = await w(page, 'return W.web.trail[W.web.trail.length - 1].label;');
      const lw = await w(
        page,
        'const h = W.web.wsHits.filter((q) => q.x > 200 && q.x < S.W - 260 && q.y > 140 && q.y < S.H - 160)[0]; return h ? { x: h.x, y: h.y, wi: h.wi } : null;',
      );
      expect(lw, 'a listed word on the screen').toBeTruthy();
      await clickAt(page, lw);
      await settle(page);
      expect(await w(page, 'return W.web.cur.kind + W.web.cur.id;')).toBe('w' + lw.wi);
      await clickAt(page, await crumb(label));
      await page.waitForTimeout(1400);
      const fz2 = await w(
        page,
        'return { cur: W.web.cur.kind + W.web.cur.id, ...W.web.famZoom() };',
      );
      console.log(
        'trail: family',
        label,
        JSON.stringify(fz),
        '-> a word -> the trail\u2019s family',
        JSON.stringify(fz2),
      );
      expect(fz2.cur, 'the trail\u2019s family').toBe('r' + gi);
      expect(Math.abs(fz2.k - fz.k), 'with the zoom he left it at').toBeLessThan(0.05);
      expect(Math.hypot(fz2.ox - fz.ox, fz2.oy - fz.oy), 'where it stood').toBeLessThan(12);
      expect(errors).toEqual([]);
    } finally {
      await ctx.close();
    }
  }, 150000);

  /* (21 Dec) the deeper word view: what the overlay shows, measured on the screen once the fonts are in */
  const deepNow = (page) =>
    w(
      page,
      `const d = W.web.deep(), dv = R.querySelector('.deep'), wb = A.wrap.getBoundingClientRect(), box = (n) => { if (!n) return null; const r = n.getBoundingClientRect(); return { x0: r.left - wb.left, y0: r.top - wb.top, x1: r.right - wb.left, y1: r.bottom - wb.top }; };
      const rows = [...dv.querySelectorAll('.row')].filter((r) => r.getClientRects().length).map((r) => ({ wi: +r.dataset.wi, side: r.dataset.side, word: (r.querySelector('.dw') || {}).textContent, rd: (r.querySelector('.dr') || {}).textContent, gl: (r.querySelector('.gl') || {}).textContent, dw: box(r.querySelector('.dw')), dr: box(r.querySelector('.dr')), glb: box(r.querySelector('.gl')), on: r.classList.contains('on') }));
      const sems = [...dv.querySelectorAll('.sem')].map((b) => ({ wi: +b.dataset.wi, rel: b.dataset.rel, word: b.querySelector('.dw').textContent, label: b.querySelector('.lab').textContent.trim(), lab: box(b.querySelector('.lab')) }));
      const semPaths = [...dv.querySelectorAll('svg path[data-k^="sem:"]')].map((p) => { const L = p.getTotalLength(), e = p.getPointAtLength(L), sv = p.ownerSVGElement.getBoundingClientRect(); return { k: p.dataset.k, cls: p.getAttribute('class'), end: { x: e.x + sv.left - wb.left, y: e.y + sv.top - wb.top } }; });
      const parts = (n) => [...n.children].map((c) => c.textContent.trim()).filter(Boolean).join(' '), heads = [...dv.querySelectorAll('.dh, .hd')].filter((n) => !n.classList.contains('sub')).map(parts);
      const links = [...dv.querySelectorAll('.lk')].map((n) => n.textContent.replace(/\\s+/g, ' ').trim());
      const cmp = dv.querySelector('.cmp'), gold = cmp && cmp.querySelector('b');
      const bare = (n) => { const c = n.cloneNode(true); for (const t of c.querySelectorAll('rt')) t.remove(); return c.textContent.replace(/\\s+/g, ''); };
      const sound = cmp ? [...cmp.querySelectorAll('.rf')].map((f) => ({ word: bare(f), reading: [...f.querySelectorAll('rt')].map((t) => t.textContent).join(''), marked: [...f.querySelectorAll('b')].filter((b) => !b.closest('rt')).map((b) => b.textContent), markedKana: [...f.querySelectorAll('rt b')].map((b) => b.textContent) })) : null;
      const soundGold = cmp ? [...new Set([...cmp.querySelectorAll('b')].map((b) => getComputedStyle(b).color))] : null;
      const ds = dv.querySelector('.ds'), jp = ds && ds.querySelector('.jp'), en = ds && ds.querySelector('.en');
      const cut = []; for (const n of dv.querySelectorAll('.dw, .dr, .gl, .dk, .dg, .lab, .jp, .en, .hd, .lk, .da')) { if (!n.getClientRects().length) continue; const t = n.textContent; if (/\\u2026|\\.\\.\\./.test(t)) cut.push(t + ' (an ellipsis)'); const cs = getComputedStyle(n); if (cs.textOverflow === 'ellipsis' && n.scrollWidth > n.clientWidth + 1) cut.push(t + ' (cut by its box)');
        const rg = document.createRange(); rg.selectNodeContents(n); for (const q of rg.getClientRects()) if (q.width > 0 && (q.left - wb.left < -1 || q.right - wb.left > S.W + 1)) { cut.push(t.trim().slice(0, 20) + ' (past the screen: ' + Math.round(q.left - wb.left) + '..' + Math.round(q.right - wb.left) + ')'); break; } }
      return { depth: d.depth, steps: d.steps, scroll: d.scroll, rows, sems, semPaths, heads, links, cmp: cmp ? parts(cmp) : null, sound, soundGold, gold: gold ? { t: gold.textContent, c: getComputedStyle(gold).color } : null, jp: jp ? jp.textContent : null, en: en ? en.textContent : null, cut, wide: { sw: dv.scrollWidth, cw: dv.clientWidth, doc: document.scrollingElement.scrollWidth, iw: innerWidth }, trail: [...R.querySelectorAll('.trail button')].map((b) => b.textContent.trim()) };`,
    );
  /* the empty sky of a step: points of the overlay itself, at least \`room\` px from every piece of its writing, every control, the trail and the app's buttons */
  const deepEmpty = (page, room) =>
    w(
      page,
      `const dv = R.querySelector('.deep'), wb = A.wrap.getBoundingClientRect(), boxes = [];
      for (const n of dv.querySelectorAll('button, .ink, .dw, .dr, .gl, .lab, .dk, .dg')) { const r = n.getBoundingClientRect(); if (r.width > 0 && r.height > 0) boxes.push([r.left - wb.left, r.top - wb.top, r.right - wb.left, r.bottom - wb.top]); }
      for (const n of R.querySelectorAll('.ui .trail button, .ui .tools *')) { const r = n.getBoundingClientRect(); if (r.width > 0 && r.height > 0) boxes.push([r.left - wb.left, r.top - wb.top, r.right - wb.left, r.bottom - wb.top]); }
      for (const c of S.clear || []) if (Array.isArray(c)) boxes.push([c[0], c[1], c[0] + c[2], c[1] + c[3]]);
      const out = []; for (let y = 90; y < S.H - S.foot - 20; y += 12) for (let x = 20; x < S.W - 20; x += 12) { let d = 1e9; for (const b of boxes) d = Math.min(d, Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]))); if (d < arg) continue; const at = R.elementFromPoint(x + wb.left, y + wb.top); if (!at || !(at === dv || (at.classList && at.classList.contains('dp')))) continue; out.push({ x, y, d }); }
      out.sort((a, b) => b.d - a.d); return out.slice(0, 12);`,
      room,
    );
  const fontsIn = (page) =>
    page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 700))));

  test('fork: a character of 言語 opens both its families at N2 (step 2); 伝言 opens step 3, its sound changing in gold; the empty sky closes one step at a time, to the view as it was', async (run) => {
    mayRun(run, 'fork');
    const { ctx, page, errors } = await sky({ level: 'N2' });
    try {
      await openByDoor(page, '言語');
      await settle(page);
      const before = await where(page);
      expect(before.word).toBe('言語');
      /* a click on its character 言: step 2, that side first */
      const hub = await w(
        page,
        "const b = W.web.typeBoxes().find((x) => x.k === 'kanji' && W.D.kanji[x.id][0] === '言'); return b ? { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 } : null;",
      );
      expect(hub, 'the character 言 of the open word').toBeTruthy();
      await clickAt(page, hub);
      await page.waitForFunction(() => window.__SKY__.W.web.deep().depth === 1, null, {
        timeout: 4000,
      });
      await fontsIn(page);
      const two = await deepNow(page);
      const L2 = two.rows.filter((r) => r.side === 'L'),
        R2 = two.rows.filter((r) => r.side === 'R');
      console.log(
        'fork: step 2',
        JSON.stringify({
          steps: two.steps,
          heads: two.heads,
          links: two.links,
          left: L2.map((r) => r.word + ' ' + r.rd + ' ' + r.gl),
          right: R2.map((r) => r.word + ' ' + r.rd + ' ' + r.gl),
          sems: two.sems.map((x) => x.label + ' ' + x.word),
          paths: two.semPaths.map((p) => p.k + ' ' + p.cls),
          cut: two.cut,
          trail: two.trail,
        }),
      );
      expect(two.steps[0]).toMatchObject({ step: 2, wi: 1847, side: 0 });
      expect(
        two.heads.some((h) => h.includes('言')),
        'the head 言',
      ).toBe(true);
      expect(
        two.heads.some((h) => h.includes('語')),
        'the head 語',
      ).toBe(true);
      expect(L2.length, 'eight rows under 言').toBe(8);
      expect(R2.length, 'eight rows under 語').toBe(8);
      for (const r of two.rows) {
        expect(r.rd, 'a reading for ' + r.word).toBeTruthy();
        expect(r.gl, 'a meaning for ' + r.word).toBeTruthy();
        expect(r.dr.y1, r.word + ': its reading over it').toBeLessThanOrEqual(r.dw.y0 + 4);
        expect(
          Math.min(r.dr.x1, r.dw.x1) - Math.max(r.dr.x0, r.dw.x0),
          r.word + ': its reading over the word itself',
        ).toBeGreaterThan(0);
        const beside = r.side === 'L' ? r.glb.x1 <= r.dw.x0 : r.glb.x0 >= r.dw.x1;
        expect(beside, r.word + ': its meaning beside it').toBe(true);
        expect(
          Math.min(r.glb.y1, r.dw.y1) - Math.max(r.glb.y0, r.dw.y0),
          r.word + ': its meaning on its line',
        ).toBeGreaterThan(0);
      }
      expect(two.links).toContain('All 11 with 言 at N2 ›');
      expect(two.links).toContain('All 14 with 語 at N2 ›');
      const kotoba = two.sems.find((x) => x.word === '言葉'),
        bunka = two.sems.find((x) => x.word === '文化');
      expect(kotoba && kotoba.label, '言葉, named').toBe('Near in meaning');
      expect(bunka && bunka.label, '文化, named').toBe('Same theme');
      expect(two.semPaths.length, 'a line to each link by meaning').toBe(two.sems.length);
      for (const p of two.semPaths) {
        const s = two.sems.find((x) => 'sem:' + x.wi === p.k);
        expect(s && s.label, 'the line ' + p.k + ' ends at a name').toBeTruthy();
        expect(
          Math.hypot(p.end.x - (s.lab.x0 + s.lab.x1) / 2, p.end.y - s.lab.y0),
          'the line ' + p.k + ' ends at its name',
        ).toBeLessThan(40);
      }
      expect(two.cut, 'nothing cut off').toEqual([]);
      /* 伝言: step 3 */
      const den = await w(
        page,
        'const r = R.querySelector(\'.deep .row[data-wi="2871"]\'), wb = A.wrap.getBoundingClientRect(), b = r.getBoundingClientRect(); return { x: b.left - wb.left + b.width / 2, y: b.top - wb.top + b.height / 2 };',
      );
      await clickAt(page, den);
      await page.waitForFunction(() => window.__SKY__.W.web.deep().depth === 2, null, {
        timeout: 4000,
      });
      await fontsIn(page);
      const three = await deepNow(page);
      console.log(
        'fork: step 3',
        JSON.stringify({
          steps: three.steps,
          heads: three.heads,
          cmp: three.cmp,
          gold: three.gold,
          jp: three.jp,
          en: three.en,
          rows: three.rows.map((r) => r.side + ' ' + r.word + ' ' + r.rd),
          cut: three.cut,
          trail: three.trail,
        }),
      );
      expect(three.steps[1]).toMatchObject({ step: 3, wi: 1847, ki: 33, sel: 2871, group: 'pos' });
      expect(
        three.heads.some((h) => /^Starts with 言 7$/.test(h)),
        'Starts with 言 7',
      ).toBe(true);
      expect(
        three.heads.some((h) => /^Ends in 言 4$/.test(h)),
        'Ends in 言 4',
      ).toBe(true);
      expect(three.sound, 'the sound line').toEqual([
        { word: '言語', reading: 'げんご', marked: ['言'], markedKana: ['げん'] },
        { word: '伝言', reading: 'でんごん', marked: ['言'], markedKana: ['ごん'] },
      ]);
      expect(three.soundGold, 'its marks in gold').toEqual(['rgb(255, 218, 140)']);
      expect(three.jp).toBe('伝言お願いできますか。');
      expect(three.en, 'with its English').toBe('Can I leave a message?');
      const a = three.rows.find((r) => r.wi === 3454),
        b = three.rows.find((r) => r.wi === 3061);
      expect(a && a.word, '言付ける, a row of its own').toBe('言付ける');
      expect(b && b.word, '言い付ける, a row of its own').toBe('言い付ける');
      expect(a.rd).toBe('ことづける');
      expect(b.rd).toBe('いいつける');
      expect(three.rows.length, 'every word of 言 at N2 on its two sides').toBe(11);
      expect(three.trail.slice(-2)).toEqual(['言語', '言']);
      expect(three.cut, 'nothing cut off').toEqual([]);
      /* a drag that ends on the empty sky keeps step 3 */
      const spots = await deepEmpty(page, 30);
      expect(spots.length, 'empty sky in step 3').toBeGreaterThan(1);
      const [p0] = spots,
        p1 = spots.find((q) => Math.hypot(q.x - p0.x, q.y - p0.y) > 120) || spots[1];
      await page.waitForTimeout(800);
      await page.mouse.move(p0.x, p0.y);
      await page.mouse.down();
      for (let i = 1; i <= 10; i += 1)
        await page.mouse.move(p0.x + ((p1.x - p0.x) * i) / 10, p0.y + ((p1.y - p0.y) * i) / 10);
      await page.mouse.up();
      await page.waitForTimeout(800);
      expect(
        await w(page, 'return W.web.deep().depth;'),
        'a drag that ends on the empty sky keeps step 3',
      ).toBe(2);
      /* one click on the empty sky: step 2, as he left it; one more: the word, as it was */
      const [e1] = await deepEmpty(page, 30);
      await clickAt(page, e1);
      await page.waitForTimeout(900);
      const back2 = await deepNow(page),
        at2 = await where(page);
      console.log(
        'fork: empty sky at',
        JSON.stringify(e1),
        '->',
        JSON.stringify({ steps: back2.steps, scroll: back2.scroll }),
      );
      expect(back2.depth, 'one click on the empty sky of step 3: step 2').toBe(1);
      expect(back2.steps[0]).toMatchObject({ step: 2, wi: 1847, side: 0, mark: 2871 });
      expect(back2.scroll).toBe(two.scroll);
      expect(back2.rows.map((r) => r.wi)).toEqual(two.rows.map((r) => r.wi));
      expect(back2.rows.find((r) => r.wi === 2871).on, '伝言, the last chosen, still marked').toBe(
        true,
      );
      for (const v of [at2]) {
        expect(v.cur).toBe(before.cur);
        expect(v.k).toBe(before.k);
        expect(v.sel).toBe(before.sel);
        expect(
          Math.hypot(...v.eye.map((q, i) => q - before.eye[i])),
          'the sky\u2019s eye where it was',
        ).toBeLessThan(0.5);
      }
      const [e2] = await deepEmpty(page, 30);
      await clickAt(page, e2);
      await page.waitForTimeout(900);
      const at1 = await where(page);
      expect(await w(page, 'return W.web.deep().depth;'), 'one more: the word').toBe(0);
      expect(at1.cur, 'the word open as it was').toBe(before.cur);
      expect(at1.trail).toEqual(before.trail);
      expect(at1.k).toBe(before.k);
      expect(at1.ox).toBe(before.ox);
      expect(at1.oy).toBe(before.oy);
      expect(at1.sel, 'the same star touched').toBe(before.sel);
      expect(
        Math.hypot(...at1.eye.map((q, i) => q - before.eye[i])),
        'the sky\u2019s eye where it was',
      ).toBeLessThan(0.5);
      expect(
        await w(page, "return getComputedStyle(R.querySelector('.cap.wvmap')).visibility;"),
        'the word\u2019s own notes again',
      ).toBe('visible');
      expect(errors).toEqual([]);
    } finally {
      await ctx.close();
    }
  }, 150000);

  test('fork on glass: at 390 x 844 by touch, three rows a side, nothing wider than the screen; a tap on the empty sky goes back one step each time', async (run) => {
    mayRun(run, 'fork on glass');
    const { ctx, page, client, errors } = await sky({ size: PHONE, touch: true, level: 'N2' });
    const tap = async (q) => {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: q.x, y: q.y, id: 7 }],
      });
      await page.waitForTimeout(60);
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(900);
    };
    const centre = (sel) =>
      w(
        page,
        'const n = R.querySelector(arg); if (!n) return null; const wb = A.wrap.getBoundingClientRect(), b = n.getBoundingClientRect(); return { x: b.left - wb.left + b.width / 2, y: b.top - wb.top + b.height / 2 };',
        sel,
      );
    try {
      await openByDoor(page, '言語');
      await settle(page);
      const before = await where(page);
      await tap(await centre('[data-door=families]'));
      expect(await w(page, 'return W.web.deep().depth;'), 'the named door: step 2').toBe(1);
      await fontsIn(page);
      const two = await deepNow(page);
      console.log(
        'fork on glass: step 2',
        JSON.stringify({
          left: two.rows.filter((r) => r.side === 'L').map((r) => r.word),
          right: two.rows.filter((r) => r.side === 'R').map((r) => r.word),
          sems: two.sems.map((x) => x.label + ' ' + x.word),
          wide: two.wide,
          cut: two.cut,
        }),
      );
      expect(two.rows.filter((r) => r.side === 'L').length, 'three rows under 言').toBe(3);
      expect(two.rows.filter((r) => r.side === 'R').length, 'three rows under 語').toBe(3);
      expect(two.wide.sw, 'nothing scrolls sideways').toBeLessThanOrEqual(two.wide.cw);
      expect(two.wide.doc).toBeLessThanOrEqual(two.wide.iw);
      expect(two.cut, 'nothing past the screen or cut off').toEqual([]);
      for (const s of two.sems) expect(s.label, s.word + ', named').toBeTruthy();
      await tap(await centre('.deep [data-k="head:0"]'));
      await fontsIn(page);
      const three = await deepNow(page);
      console.log(
        'fork on glass: step 3',
        JSON.stringify({
          steps: three.steps,
          cmp: three.cmp,
          jp: three.jp,
          rows: three.rows.map((r) => r.word),
          wide: three.wide,
          cut: three.cut,
        }),
      );
      expect(three.depth).toBe(2);
      expect(three.steps[1]).toMatchObject({ step: 3, ki: 33, sel: 2871 });
      expect(
        three.sound.map(
          (f) => f.word + ' ' + f.reading + ' ' + f.marked.join('') + ' ' + f.markedKana.join(''),
        ),
      ).toEqual(['言語 げんご 言 げん', '伝言 でんごん 言 ごん']);
      expect(three.wide.sw, 'nothing scrolls sideways').toBeLessThanOrEqual(three.wide.cw);
      expect(three.cut, 'nothing past the screen or cut off').toEqual([]);
      await page.waitForTimeout(500);
      const [e1] = await deepEmpty(page, 18);
      expect(e1, 'empty sky in step 3 on the phone').toBeTruthy();
      await tap(e1);
      expect(
        await w(page, 'return W.web.deep().depth;'),
        'a tap on the empty sky of step 3: step 2',
      ).toBe(1);
      const [e2] = await deepEmpty(page, 18);
      await tap(e2);
      const at1 = await where(page);
      expect(await w(page, 'return W.web.deep().depth;'), 'one more: the word').toBe(0);
      expect(at1.cur).toBe(before.cur);
      expect(errors).toEqual([]);
    } finally {
      await ctx.close();
    }
  }, 150000);
  /* (21 Dec, fix 1) where the pieces of a step stand, read on the screen once the fonts are in, independently of the sky's own measure: each control as its button's box, other
   * writing as the box of its lines of type, cut to what shows inside the step's scroll; and the app's bars that stay put (the street button, the trail, the side seals, the
   * level rail, the top seals, the tab bar). Pairs that lie over each other, controls under 44 px, and the links by meaning as they stand. */
  const stepGeometry = (page) =>
    w(
      page,
      `const dv = R.querySelector('.deep'), v = dv.getBoundingClientRect(), rect = (n) => { const r = n.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
      const clip = (r, n) => { let b = [Math.max(r[0], v.left), Math.max(r[1], v.top), Math.min(r[2], v.right), Math.min(r[3], v.bottom)]; for (let q = n ? n.parentElement : null; q && q !== dv; q = q.parentElement) { if (getComputedStyle(q).overflowY === 'visible') continue; const s = q.getBoundingClientRect(); b = [Math.max(b[0], s.left), Math.max(b[1], s.top), Math.min(b[2], s.right), Math.min(b[3], s.bottom)]; } return b[2] - b[0] > 1 && b[3] - b[1] > 1 ? b : null; };   // (fix 2: what a scrolling column inside the step shows of a piece, as of the step itself)
      const say = (n) => n.textContent.replace(/\\s+/g, ' ').trim().slice(0, 18), units = [];
      for (const b of dv.querySelectorAll('button')) { if (b.parentElement.closest('button') || !b.getClientRects().length) continue; const r = rect(b); units.push({ name: (b.dataset.k || 'button') + ' ' + say(b), r, c: clip(r, b), button: true }); }
      for (const n of dv.querySelectorAll('.jp, .en, .cmp, .dsel, .hd, .pair, .pairtop, .dc, .dtop, .gl.ink')) { if (n.closest('button') || !n.getClientRects().length) continue; const tw = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        while ((t = tw.nextNode())) { if (!t.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(t); for (const q of rg.getClientRects()) { if (q.width < 1 || q.height < 1) continue; x0 = Math.min(x0, q.left); y0 = Math.min(y0, q.top); x1 = Math.max(x1, q.right); y1 = Math.max(y1, q.bottom); } }
        if (x1 > x0) { const r = [x0, y0, x1, y1]; units.push({ name: n.className.split(' ')[0] + ' ' + say(n), r, c: clip(r, n) }); } }
      const shown = (n) => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden', fixed = [], sw = document.querySelector('#bunki-sky-switch');
      if (sw && shown(sw)) fixed.push({ name: 'Kyoto street', r: rect(sw) });
      for (const b of R.querySelectorAll('.ui .trail button')) fixed.push({ name: 'trail ' + b.textContent.trim(), r: rect(b) });
      const tl = R.querySelector('.ui .tools'); if (tl && !tl.classList.contains('away') && +getComputedStyle(tl).opacity > 0.05 && tl.getClientRects().length) fixed.push({ name: 'side seals', r: rect(tl) });
      for (const sel of ['#lvl', '#ginga-symbol', '#ginga-search', '#ginga-theme-seal', '#live-depth-switch', '#prototype-open', '.primary-tabs']) for (const n of document.querySelectorAll(sel)) if (shown(n)) fixed.push({ name: sel, r: rect(n) });
      const over = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1, hits = [];
      for (let i = 0; i < units.length; i += 1) { const a = units[i]; if (!a.c) continue; for (const f of fixed) if (over(a.c, f.r)) hits.push(a.name + ' / ' + f.name); for (let j = i + 1; j < units.length; j += 1) { const b = units[j]; if (b.c && over(a.c, b.c)) hits.push(a.name + ' / ' + b.name); } }
      const small = units.filter((u) => u.button && (u.r[2] - u.r[0] < 44 || u.r[3] - u.r[1] < 44)).map((u) => u.name + ' ' + Math.round(u.r[2] - u.r[0]) + 'x' + Math.round(u.r[3] - u.r[1]));
      for (const b of R.querySelectorAll('.ui .trail button')) { const r = rect(b); if (r[2] - r[0] < 44 || r[3] - r[1] < 44) small.push('trail ' + b.textContent.trim() + ' ' + Math.round(r[2] - r[0]) + 'x' + Math.round(r[3] - r[1])); }
      const sems = [...dv.querySelectorAll('.sem')].map((b) => ({ label: b.querySelector('.lab').textContent.trim(), word: b.querySelector('.dw').textContent, gl: b.querySelector('.gl').textContent, r: rect(b) }));
      return { hits, small, n: units.filter((u) => u.c).length, sw: sw ? rect(sw).map(Math.round) : null, swStyle: sw ? sw.getAttribute('style') || '' : null, view: [v.left, v.top, v.right, v.bottom], sideways: dv.scrollWidth - dv.clientWidth, sems };`,
    );
  /* the character's words at the learner's level with a whole meaning, as the steps are to count them (the sky's own list, the open word left out, each form and reading once,
   * a meaning not cut short), and which of them the open word's fan shows */
  const poolOf = (page, ch, lv) =>
    w(
      page,
      `const D = W.D, ki = W.byKanji.get(arg.ch), root = W.web.cur.id, seen = new Set(), pool = [];
      for (const wi of (W.star.words && W.star.words[ki]) || W.fam[ki] || []) { const x = D.words[wi]; if (wi === root || !x || (x[3] || 0) < arg.lv) continue; const g = String((W.glossFix && W.glossFix[wi]) || x[2] || '').trim(); if (!g || /\\u2026|\\.\\.\\./.test(g)) continue; const key = x[0] + '|' + x[1]; if (seen.has(key)) continue; seen.add(key); pool.push(wi); }
      const fan = W.web.fanWords().filter((f) => !f.out && f.a > 0.5 && D.words[f.id][0].includes(arg.ch)).map((f) => f.id);
      const mb = [...R.querySelectorAll('.cap.more button')].find((b) => b.dataset.ch === arg.ch), more = mb ? mb.textContent.replace(/\\s+/g, ' ').trim() : null, say = mb ? mb.getAttribute('aria-label') : null;
      return { n: pool.length, notShown: pool.filter((x) => !fan.includes(x)).length, fan: fan.map((x) => D.words[x][0]), more, say };`,
      { ch, lv },
    );

  /* (fix 2) a piece of a step, brought into view as a hand would scroll to it (the step, or the column it scrolls in), and its middle */
  const deepAt = (page, sel) =>
    w(
      page,
      `const n = R.querySelector('.deep ' + arg); if (!n) return null; const dv = R.querySelector('.deep'), v = dv.getBoundingClientRect(), b0 = n.getBoundingClientRect(), col = n.closest('.fs3'), c = col ? col.getBoundingClientRect() : v;
      if (b0.bottom > Math.min(v.bottom, c.bottom) || b0.top < Math.max(v.top, c.top)) n.scrollIntoView({ block: 'center' });
      return new Promise((done) => setTimeout(() => { const b = n.getBoundingClientRect(); done({ x: b.left + b.width / 2, y: b.top + b.height / 2 }); }, 400));`,
      sel,
    );
  /* (fix 2) a step scrolled to its end: the step, and every column that scrolls inside it */
  const stepAtEnd = async (page) => {
    await w(
      page,
      "const dv = R.querySelector('.deep'); dv.scrollTop = 1e6; for (const n of dv.querySelectorAll('*')) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) n.scrollTop = 1e6;",
    );
    await page.waitForTimeout(400);
    const g = await stepGeometry(page);
    await w(
      page,
      "const dv = R.querySelector('.deep'); dv.scrollTop = 0; for (const n of dv.querySelectorAll('*')) if (/auto|scroll/.test(getComputedStyle(n).overflowY)) n.scrollTop = 0;",
    );
    await page.waitForTimeout(400);
    return g;
  };

  test('fit: steps 2 and 3 inside the app\u2019s own bars at 390 x 844, 844 x 390 and 320 x 690; nothing over anything; the street button docked and given back; 伝言 in the 言 preview; the sound line; 44 px; one pool counted', async (run) => {
    mayRun(run, 'fit');
    for (const [name, size] of [
      ['390 x 844', PHONE],
      ['844 x 390', { width: 844, height: 390 }],
      ['320 x 690', { width: 320, height: 690 }],
    ]) {
      const { ctx, page, client, errors } = await sky({ size, touch: true, level: 'N2' });
      const tap = async (q) => {
        await client.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x: q.x, y: q.y, id: 7 }],
        });
        await page.waitForTimeout(60);
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(900);
      };
      const atEnd = () => stepAtEnd(page);
      try {
        await openByDoor(page, '言語');
        await settle(page);
        const sw0 =
          (await stepGeometry(page).catch(() => null)) ||
          (await w(
            page,
            "const r = document.querySelector('#bunki-sky-switch').getBoundingClientRect(); return { sw: [r.left, r.top, r.right, r.bottom].map(Math.round) };",
          ));
        const pool = await poolOf(page, '言', 2);
        console.log(
          'fit',
          name,
          'the open word:',
          JSON.stringify({ street: sw0.sw, pool: pool.n, fan: pool.fan, more: pool.more }),
        );
        expect(pool.more, name + ': the open word says how many more, short').toBe(
          pool.notShown + ' more ›',
        );
        expect(pool.say, name + ': and, said in full, of which pool').toBe(
          pool.notShown + ' more with 言 at N2, go to 言',
        );
        /* the shape 言, then step 2 */
        const hub = await w(
          page,
          "const b = W.web.typeBoxes().find((x) => x.k === 'kanji' && W.D.kanji[x.id][0] === '言'); return b ? { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 } : null;",
        );
        expect(hub, name + ': the shape 言').toBeTruthy();
        await tap(hub);
        expect(await w(page, 'return W.web.deep().depth;'), name + ': the shape opens step 2').toBe(
          1,
        );
        await fontsIn(page);
        const g2 = await stepGeometry(page),
          two = await deepNow(page),
          e2 = await atEnd();
        console.log(
          'fit',
          name,
          'step 2:',
          JSON.stringify({
            pieces: g2.n,
            hits: g2.hits.slice(0, 8),
            small: g2.small.slice(0, 8),
            street: g2.sw,
            view: g2.view.map(Math.round),
            left: two.rows.filter((r) => r.side === 'L').map((r) => r.word),
            right: two.rows.filter((r) => r.side === 'R').map((r) => r.word),
            links: two.links,
            endHits: e2.hits.slice(0, 4),
          }),
        );
        expect(g2.hits, name + ': nothing of step 2 over anything').toEqual([]);
        expect(e2.hits, name + ': nor scrolled to its end').toEqual([]);
        expect(g2.small, name + ': every control of step 2 at least 44 px').toEqual([]);
        expect(g2.sideways, name + ': nothing scrolls sideways').toBeLessThanOrEqual(0);
        expect(g2.sw, name + ': the street button docked while the step is open').not.toEqual(
          sw0.sw,
        );
        expect(e2.sw, name + ': in one place, whatever the scroll').toEqual(g2.sw);
        expect(two.links, name + ': All counts the same pool, and says so').toContain(
          'All ' + pool.n + ' with 言 at N2 ›',
        );
        expect(two.cut, name + ': nothing cut off').toEqual([]);
        if (name !== '844 x 390') {
          const den = two.rows.find((r) => r.wi === 2871);
          expect(den && den.side, name + ': 伝言 in the 言 preview').toBe('L');
          expect(den.dw.y1 + 1, name + ': 伝言 on the screen at rest').toBeLessThanOrEqual(
            g2.view[3],
          );
        }
        if (name === '390 x 844') {
          expect(g2.sems.map((x) => x.label + ' ' + x.word + ' ' + x.gl)).toEqual([
            'Near in meaning 言葉 word, words',
            'Same theme 文化 culture',
          ]);
          for (const x of g2.sems) {
            expect(x.r[1] + 0.5, x.word + ': whole at rest, below the bars').toBeGreaterThanOrEqual(
              g2.view[1],
            );
            expect(x.r[3] - 0.5, x.word + ': whole at rest, above the tab bar').toBeLessThanOrEqual(
              g2.view[3],
            );
          }
        }
        /* 伝言: step 3 (on the short screen it is scrolled to first, as a hand would) */
        const den = await w(
          page,
          "const r = R.querySelector('.deep .row[data-wi=\"2871\"]'); if (!r) return null; const v = R.querySelector('.deep').getBoundingClientRect(), b0 = r.getBoundingClientRect(); if (b0.bottom > v.bottom || b0.top < v.top) r.scrollIntoView({ block: 'center' }); const b = r.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 };",
        );
        expect(den, name + ': the 伝言 row').toBeTruthy();
        await page.waitForTimeout(400);
        await tap(den);
        expect(await w(page, 'return W.web.deep().depth;'), name + ': 伝言 opens step 3').toBe(2);
        await fontsIn(page);
        const g3 = await stepGeometry(page),
          three = await deepNow(page),
          e3 = await atEnd();
        console.log(
          'fit',
          name,
          'step 3:',
          JSON.stringify({
            pieces: g3.n,
            hits: g3.hits.slice(0, 8),
            small: g3.small.slice(0, 8),
            street: g3.sw,
            sound: three.sound,
            endHits: e3.hits.slice(0, 4),
          }),
        );
        expect(three.steps[1]).toMatchObject({ step: 3, ki: 33, sel: 2871 });
        expect(g3.hits, name + ': nothing of step 3 over anything').toEqual([]);
        expect(e3.hits, name + ': nor scrolled to its end').toEqual([]);
        expect(g3.small, name + ': every control of step 3 at least 44 px').toEqual([]);
        expect(g3.sw, name + ': the street button where it waited in step 2').toEqual(g2.sw);
        expect(
          three.sound,
          name + ': each form with its own reading, only 言 and its kana marked',
        ).toEqual([
          { word: '言語', reading: 'げんご', marked: ['言'], markedKana: ['げん'] },
          { word: '伝言', reading: 'でんごん', marked: ['言'], markedKana: ['ごん'] },
        ]);
        expect(three.cut, name + ': nothing cut off').toEqual([]);
        /* (fix 2) the other branch: back to step 2, the head 語, then 語る */
        await page.keyboard.press('Escape');
        await page.waitForTimeout(900);
        expect(await w(page, 'return W.web.deep().depth;'), name + ': back to step 2').toBe(1);
        const W_GO = await w(page, "return W.byKanji.get('語');"),
          W_KATARU = await w(page, "return W.byWord.get('語る');");
        await tap(await deepAt(page, '[data-k="head:1"]'));
        expect(
          await w(page, 'return W.web.deep().steps.at(-1);'),
          name + ': the head 語 opens its family',
        ).toMatchObject({ step: 3, ki: W_GO });
        if ((await w(page, 'return W.web.deep().steps.at(-1).sel;')) !== W_KATARU) {
          if (
            !(await w(
              page,
              "return !!R.querySelector('.deep .row[data-wi=\"' + arg + '\"]');",
              W_KATARU,
            ))
          )
            await tap(await deepAt(page, '[data-k="grp:st"]')); // (in the stream one group shows at a time: the one that starts with 語)
          await tap(await deepAt(page, '.row[data-wi="' + W_KATARU + '"]'));
        }
        expect(await w(page, 'return W.web.deep().steps.at(-1).sel;'), name + ': 語る chosen').toBe(
          W_KATARU,
        );
        await fontsIn(page);
        const g4 = await stepGeometry(page),
          four = await deepNow(page),
          e4 = await atEnd();
        console.log(
          'fit',
          name,
          'the 語 branch:',
          JSON.stringify({
            pieces: g4.n,
            hits: g4.hits.slice(0, 8),
            small: g4.small.slice(0, 8),
            endHits: e4.hits.slice(0, 4),
          }),
        );
        expect(g4.hits, name + ': nothing of the 語 branch over anything').toEqual([]);
        expect(e4.hits, name + ': nor scrolled to its end').toEqual([]);
        expect(g4.small, name + ': every control of the 語 branch at least 44 px').toEqual([]);
        expect(four.cut, name + ': nothing cut off').toEqual([]);
        /* back out: the street button where it stood */
        await page.keyboard.press('Escape');
        await page.waitForTimeout(700);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(900);
        expect(
          await w(page, 'return W.web.deep().depth;'),
          name + ': two steps back, the word',
        ).toBe(0);
        const out = await w(
          page,
          "const sw = document.querySelector('#bunki-sky-switch'), r = sw.getBoundingClientRect(); return { sw: [r.left, r.top, r.right, r.bottom].map(Math.round), style: sw.getAttribute('style') || '' };",
        );
        expect(out.sw, name + ': the street button back in its exact place').toEqual(sw0.sw);
        expect(out.style, name + ': with nothing of the dock left on it').toBe('');
        expect(errors).toEqual([]);
      } finally {
        await ctx.close();
      }
    }
  }, 300000);

  /* (fix 2, the design lead's re-review of 53f784db5, item 1) step 1 as the screen shows it: every piece of the canvas's type, each line of type and each control of its
   * notes and of the key; against the app's buttons, the trail, the side seals, the level rail, the street button, the tab bar and the screen's edges; the two totals, and
   * where the learner's level is said */
  const entryGeometry = (page) =>
    w(
      page,
      `const wb = A.wrap.getBoundingClientRect(), H = S.H - (S.foot || 0), rel = (q) => [q.left - wb.left, q.top - wb.top, q.right - wb.left, q.bottom - wb.top], boxes = [], fixed = [];
      const seen = (n) => { for (let q = n; q && q !== R; q = q.parentNode) { if (!(q instanceof Element)) continue; const cs = getComputedStyle(q); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.3) return false; } return true; };
      for (const b of W.web.typeBoxes()) boxes.push({ r: [b.x0, b.y0, b.x1, b.y1], g: 'c' + b.k + b.id, name: b.k + ' ' + (b.k === 'kanji' ? W.D.kanji[b.id][0] : (W.D.words[b.id] || [''])[0]) });
      const notes = [...R.querySelectorAll('.ui > .cap, .ui > .legend')].filter(seen);
      notes.forEach((n, i) => { const tw = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t; while ((t = tw.nextNode())) { if (!t.textContent.trim() || !seen(t.parentNode)) continue; const rg = document.createRange(); rg.selectNodeContents(t); for (const q of rg.getClientRects()) if (q.width >= 1 && q.height >= 1) boxes.push({ r: rel(q), g: 'n' + i, name: t.textContent.trim().slice(0, 16) }); }
        for (const b of n.querySelectorAll('button')) if (seen(b)) boxes.push({ r: rel(b.getBoundingClientRect()), g: 'n' + i, name: 'button ' + b.textContent.replace(/\\s+/g, ' ').trim().slice(0, 16) }); });
      for (const b of R.querySelectorAll('.ui .trail button')) if (seen(b)) fixed.push({ r: rel(b.getBoundingClientRect()), name: 'trail' });
      const tl = R.querySelector('.ui .tools'); if (tl && seen(tl) && !tl.classList.contains('away') && tl.getClientRects().length) fixed.push({ r: rel(tl.getBoundingClientRect()), name: 'side seals' });
      for (const c of S.clear || []) if (Array.isArray(c)) fixed.push({ r: [c[0], c[1], c[0] + c[2], c[1] + c[3]], name: 'app button' });
      for (const sel of ['#lvl', '#bunki-sky-switch', '.primary-tabs']) for (const n of document.querySelectorAll(sel)) if (n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden') fixed.push({ r: rel(n.getBoundingClientRect()), name: sel });
      fixed.push({ r: [-1e4, H, 1e4, 1e4], name: 'tab bar' }, { r: [-1e4, -1e4, 0, 1e4], name: 'left edge' }, { r: [S.W, -1e4, 1e4, 1e4], name: 'right edge' }, { r: [-1e4, -1e4, 1e4, 0], name: 'top edge' });
      const over = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1, hits = [];
      for (let i = 0; i < boxes.length; i += 1) { const a = boxes[i]; for (const f of fixed) if (over(a.r, f.r)) hits.push(a.name + ' / ' + f.name); for (let j = i + 1; j < boxes.length; j += 1) if (boxes[j].g !== a.g && over(a.r, boxes[j].r)) hits.push(a.name + ' / ' + boxes[j].name); }
      const totals = [...R.querySelectorAll('.cap.more button')].filter(seen).map((b) => ({ text: b.textContent.replace(/\\s+/g, ' ').trim(), say: b.getAttribute('aria-label'), ch: b.dataset.ch, r: rel(b.getBoundingClientRect()) }));
      const lv = 'N' + ((/^N([1-5])$/.exec(localStorage.getItem('kairo-exam-level-v1') || '') || [0, ''])[1]), saidAt = [];
      for (const n of notes) { const tw = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t; while ((t = tw.nextNode())) if (seen(t.parentNode) && t.textContent.includes(lv)) saidAt.push((t.parentNode.closest('button') || t.parentNode).textContent.replace(/\\s+/g, ' ').trim()); }
      const words = W.web.wordsShown().filter((x) => x.role !== 'centre' && !x.out && x.a > 0.5);
      return { hits, n: boxes.length, totals, saidAt, cut: words.filter((x) => x.cut).map((x) => W.D.words[x.id][0]), shown: words.length };`,
    );
  const hubAt = (page, ch) =>
    w(
      page,
      "const b = W.web.typeBoxes().find((x) => x.k === 'kanji' && W.D.kanji[x.id][0] === arg); return b ? { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 } : null;",
      ch,
    );
  const depthNow = (page) => w(page, 'return W.web.deep().depth;');

  test('entry: step 1 from the search at 844 x 390, 320 x 690, 390 x 844 and 1728 x 1117, at N2: nothing over anything; every word shown whole; the two totals short and apart; the level said once', async (run) => {
    mayRun(run, 'entry');
    for (const [name, size, touch] of [
      ['844 x 390', { width: 844, height: 390 }, true],
      ['320 x 690', { width: 320, height: 690 }, true],
      ['390 x 844', PHONE, true],
      ['1728 x 1117', MAC, false],
    ]) {
      const { ctx, page, errors } = await sky({ size, touch, level: 'N2' });
      try {
        await search(page, 'gengo', '言語');
        await page.waitForTimeout(1200);
        const a = await entryGeometry(page);
        await page.waitForTimeout(1100);
        const b = await entryGeometry(page),
          f = await fans(page);
        console.log(
          'entry',
          name,
          JSON.stringify({
            pieces: a.n,
            shown: a.shown,
            hits: a.hits.slice(0, 8),
            later: b.hits.slice(0, 4),
            totals: a.totals.map((t) => t.text + ' | ' + t.say),
            level: a.saidAt,
            cut: a.cut,
            bare: f.bare,
          }),
        );
        expect(a.hits, name + ': nothing of step 1 over anything').toEqual([]);
        expect(b.hits, name + ': nor a second later, as it sways').toEqual([]);
        expect(a.shown, name + ': words beside the open word').toBeGreaterThan(0);
        expect(f.bare, name + ': every word shown with its reading and its meaning').toEqual([]);
        expect(a.cut, name + ': no meaning cut short').toEqual([]);
        expect(a.totals.map((t) => t.ch).sort(), name + ': a total beside each kanji').toEqual([
          '言',
          '語',
        ]);
        for (const t of a.totals) {
          expect(t.text, name + ': a short total').toMatch(/^(\d+ more|go to .) ›$/);
          expect(t.say, name + ': said in full').toMatch(
            new RegExp('^\\d+ more with ' + t.ch + ' at N2, go to ' + t.ch + '$'),
          );
        }
        const [p, q] = a.totals.map((t) => t.r),
          gap = Math.max(q[0] - p[2], p[0] - q[2], q[1] - p[3], p[1] - q[3]);
        expect(gap, name + ': the two totals apart').toBeGreaterThanOrEqual(6);
        expect(a.saidAt, name + ': the level said once, on the door to the families').toEqual([
          'Word families at N2 →',
        ]);
        expect(errors).toEqual([]);
      } finally {
        await ctx.close();
      }
    }
  }, 300000);

  test('go: at 1728 x 1117, at N2, both branches inside the app\u2019s bars at rest and scrolled to the end; on the 語 branch, with 語る, both ways out on the screen above the tab bar at rest, the character still, and each way out answers', async (run) => {
    mayRun(run, 'go');
    const { ctx, page, errors } = await sky({ size: MAC, level: 'N2' });
    const press = async (q) => {
      await page.mouse.click(q.x, q.y);
      await page.waitForTimeout(1000);
    };
    const ways = () =>
      w(
        page,
        `const H = S.H - (S.foot || 0), out = {}; for (const k of ['back', 'other']) { const n = R.querySelector('.deep [data-k="' + k + '"]'); if (!n) { out[k] = null; continue; } const r = n.getBoundingClientRect(), at = R.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
        out[k] = { r: [r.left, r.top, r.right, r.bottom].map(Math.round), inside: r.left >= 0 && r.right <= S.W && r.top >= 0 && r.bottom <= H, own: !!(at && at.closest('button') === n), x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; }
        const k = R.querySelector('.deep .dtop .dk'); out.kanji = k ? Math.round(k.getBoundingClientRect().top) : null; return out;`,
      );
    try {
      await search(page, 'gengo', '言語');
      const [W_GEN, W_GO, W_KATARU, W_DENGON] = await w(
        page,
        "return [W.byKanji.get('言'), W.byKanji.get('語'), W.byWord.get('語る'), W.byWord.get('伝言')];",
      );
      await press(await hubAt(page, '言'));
      expect(await depthNow(page), 'the shape 言 opens step 2').toBe(1);
      await fontsIn(page);
      const g2 = await stepGeometry(page),
        e2 = await stepAtEnd(page);
      expect(g2.hits, 'nothing of step 2 over anything').toEqual([]);
      expect(e2.hits, 'nor scrolled to its end').toEqual([]);
      await press(await deepAt(page, '.row[data-wi="' + W_DENGON + '"]'));
      expect(
        await w(page, 'return W.web.deep().steps.at(-1);'),
        'the 言 branch: 伝言',
      ).toMatchObject({ step: 3, ki: W_GEN, sel: W_DENGON });
      await fontsIn(page);
      const g3 = await stepGeometry(page),
        e3 = await stepAtEnd(page);
      expect(g3.hits, 'nothing of the 言 branch over anything').toEqual([]);
      expect(e3.hits, 'nor scrolled to its end').toEqual([]);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(900);
      await press(await deepAt(page, '[data-k="head:1"]'));
      expect(
        await w(page, 'return W.web.deep().steps.at(-1);'),
        'the head 語 opens its family',
      ).toMatchObject({ step: 3, ki: W_GO });
      await press(await deepAt(page, '.row[data-wi="' + W_KATARU + '"]'));
      expect(await w(page, 'return W.web.deep().steps.at(-1).sel;'), '語る chosen').toBe(W_KATARU);
      await fontsIn(page);
      const g4 = await stepGeometry(page),
        at4 = await ways();
      await w(
        page,
        "const dv = R.querySelector('.deep'); dv.scrollTop = 1e6; for (const n of dv.querySelectorAll('*')) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) n.scrollTop = 1e6;",
      );
      await page.waitForTimeout(400);
      const end4 = await ways(),
        e4 = await stepGeometry(page);
      await w(
        page,
        "const dv = R.querySelector('.deep'); dv.scrollTop = 0; for (const n of dv.querySelectorAll('*')) if (/auto|scroll/.test(getComputedStyle(n).overflowY)) n.scrollTop = 0;",
      );
      await page.waitForTimeout(400);
      console.log(
        'go: the 語 branch',
        JSON.stringify({
          pieces: g4.n,
          hits: g4.hits.slice(0, 8),
          endHits: e4.hits.slice(0, 4),
          ways: { back: at4.back && at4.back.r, other: at4.other && at4.other.r },
          kanji: [at4.kanji, end4.kanji],
        }),
      );
      expect(g4.hits, 'nothing of the 語 branch over anything').toEqual([]);
      expect(e4.hits, 'nor scrolled to its end').toEqual([]);
      for (const k of ['back', 'other']) {
        expect(at4[k], k + ': a way out').toBeTruthy();
        expect(at4[k].inside, k + ': inside the window, above the tab bar, at rest').toBe(true);
        expect(at4[k].own, k + ': nothing over it').toBe(true);
      }
      expect(end4.kanji, 'the character holds still at the end of the family').toBe(at4.kanji);
      /* each way out answers: the other family, then back to the fork */
      await press(at4.other);
      expect(
        await w(page, 'return W.web.deep().steps.at(-1);'),
        'the other way out: the family of 言',
      ).toMatchObject({ step: 3, ki: W_GEN });
      const at5 = await ways();
      expect(at5.back && at5.back.inside, 'its way back on the screen too').toBe(true);
      await press(at5.back);
      expect(await depthNow(page), 'back to the fork').toBe(1);
      expect(errors).toEqual([]);
    } finally {
      await ctx.close();
    }
  }, 200000);

  test('level: at N5 every word offered at step 1 and step 2 is N5 or easier, the headword the learner chose apart (言語 from the search, at 1728 x 1117 and 390 x 844)', async (run) => {
    mayRun(run, 'level');
    for (const [name, size, touch] of [
      ['1728 x 1117', MAC, false],
      ['390 x 844', PHONE, true],
    ]) {
      const { ctx, page, errors } = await sky({ size, touch, level: 'N5' });
      const press = async (q) => {
        if (touch) await page.touchscreen.tap(q.x, q.y);
        else await page.mouse.click(q.x, q.y);
        await page.waitForTimeout(1000);
      };
      const lvOf =
        "const lv = (x) => W.D.words[x][0] + ' N' + (W.D.words[x][3] || '-'), easy = (x) => (W.D.words[x][3] || 0) >= 5;";
      try {
        await search(page, 'gengo', '言語');
        await page.waitForTimeout(1200);
        const one = await w(
          page,
          lvOf +
            " const c = W.web.cur.id, ids = W.web.wordsShown().filter((x) => x.id !== c).map((x) => x.id); return { head: lv(c), offered: ids.map(lv), above: ids.filter((x) => !easy(x)).map(lv), totals: [...R.querySelectorAll('.cap.more button')].map((b) => b.getAttribute('aria-label')) };",
        );
        await press(await hubAt(page, '言'));
        expect(await depthNow(page), name + ': step 2').toBe(1);
        await fontsIn(page);
        const two = await w(
          page,
          lvOf +
            " const c = W.web.cur.id, ids = [...R.querySelectorAll('.deep [data-wi]')].map((n) => +n.dataset.wi).filter((x) => x !== c); return { offered: ids.map(lv), above: ids.filter((x) => !easy(x)).map(lv), links: [...R.querySelectorAll('.deep .lk')].map((n) => n.textContent.replace(/\\s+/g, ' ').trim()) };",
        );
        console.log('level', name, JSON.stringify({ one, two }));
        expect(one.head, name + ': the chosen headword stays, whatever its level').toBe('言語 N3');
        expect(one.offered.length, name + ': step 1 offers words').toBeGreaterThan(0);
        expect(one.above, name + ': step 1 offers nothing above N5').toEqual([]);
        for (const t of one.totals)
          expect(t, name + ': each total counts the N5 family').toMatch(/ at N5, go to /);
        expect(two.offered.length, name + ': step 2 offers words').toBeGreaterThan(0);
        expect(two.above, name + ': step 2 offers nothing above N5').toEqual([]);
        expect(errors).toEqual([]);
      } finally {
        await ctx.close();
      }
    }
  }, 200000);

  test('edge: at 844 x 390 by touch, a tap 9 px outside a head of step 2, where the sky is empty, goes back one step and opens nothing; so does the tap the review traced at (60, 128); a clear patch of 54 px stays for going back', async (run) => {
    mayRun(run, 'edge');
    const { ctx, page, errors } = await sky({
      size: { width: 844, height: 390 },
      touch: true,
      level: 'N2',
    });
    const tapAt = async (q) => {
      await page.touchscreen.tap(q.x, q.y);
      await page.waitForTimeout(900);
    };
    const toFork = async () => {
      await tapAt(await hubAt(page, '言'));
      expect(await depthNow(page), 'the shape 言 opens step 2').toBe(1);
      await fontsIn(page);
      await page.waitForTimeout(300);
    };
    try {
      await search(page, 'gengo', '言語');
      await toFork();
      const at = await w(
        page,
        `const dv = R.querySelector('.deep'), host = R.host, out = [], sky = (x, y) => { if (document.elementFromPoint(x, y) !== host) return false; const e = R.elementFromPoint(x, y); return e === dv || !!(e && e.classList.contains('dp')); };
        const n = dv.querySelector('[data-k="head:0"]'), r = n.getBoundingClientRect(), my = (r.top + r.bottom) / 2;
        for (const [x, y, why] of [[r.left - 9, my, 'left of 言'], [r.right + 9, my, 'right of 言'], [60, 128, 'the traced tap']]) out.push({ x, y, why, sky: sky(x, y) });
        return { head: [r.left, r.top, r.right, r.bottom].map(Math.round), out };`,
      );
      console.log('edge: head 言', JSON.stringify(at));
      const spots = at.out.filter((q) => q.sky);
      expect(
        spots.filter((q) => q.why !== 'the traced tap').length,
        'empty sky 9 px beside the head',
      ).toBeGreaterThan(0);
      for (const q of spots) {
        if ((await depthNow(page)) !== 1) await toFork();
        await tapAt(q);
        const d = await w(page, 'return W.web.deep();');
        console.log(
          'edge:',
          q.why,
          JSON.stringify({ x: Math.round(q.x), y: Math.round(q.y), depth: d.depth }),
        );
        expect(d.depth, q.why + ': the empty sky, one step back to the word').toBe(0);
        expect(
          await w(page, 'return W.web.cur ? W.D.words[W.web.cur.id][0] : null;'),
          q.why + ': the word still open',
        ).toBe('言語');
      }
      await toFork();
      const clear = await deepEmpty(page, 54);
      console.log('edge: clear patch', JSON.stringify(clear.slice(0, 3)));
      expect(clear.length, 'a clear patch of 54 px').toBeGreaterThan(0);
      await tapAt(clear[0]);
      expect(await depthNow(page), 'a tap there goes back one step').toBe(0);
      expect(errors).toEqual([]);
    } finally {
      await ctx.close();
    }
  }, 150000);
});
