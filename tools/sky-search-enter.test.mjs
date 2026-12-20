/* global process, console, URL, document, window, navigator, performance, requestAnimationFrame, HTMLMediaElement, setTimeout */
/** The sky's own search, its doors into each constellation, and a whole family that stays put under the hand.
 *
 * John, 2026-12-19 22:22 JST: "i also want a search button inside the universe. I should be able to type any word into a search bar and it live
 * navigate to the correlating word or sectin in the living sky. every major area in the sky should be able to be clickable and enter that area of
 * the sky and it be orgnaized and front and center. I should be able to click on a genral radical or carving or the word and it the screen
 * automically zoom in and show all words in that constelation ... when you click into a radical and the list, is a good idea but it shoudl be able
 * to then lock in place and that screen be navigable via the zoom in and out on the trackpad or mouse or screen. currently, when you click you
 * just get pushed back out to a previos layer with zero connection at all to the click."
 *
 * Four walks, each driving the real input on the seventh engine (webdriver hidden, ?skydir=star7, silent) at his window size, and asserting what
 * is on the screen:
 *   search   "/" opens the field; typed letters give live matches (romaji, a kanji, a radical's name); Enter flies the eye there, frame by
 *            frame, and lands the word, the star or the family in the middle; Escape leaves the sky where it is.
 *   areas    a click on a constellation's name, and on its body, flies there and opens its whole family, laid out in the middle.
 *   words    a click on a radical opens its family; coming nearer lists EVERY word of a character, where at rest only two stand.
 *   family   in a whole family a click on its title or on a level's name leaves it where it is; a wheel, a trackpad pinch with a real pad's
 *            noise, and two fingers zoom and move it about the hand; a listed word and a character open from where they were clicked;
 *            Escape goes back one layer at a time; and (John, 21 Dec 00:11: "We should always be able to click and open sky and go back to an open
 *            word, or go back one layer at any point") one click on the truly empty sky of the family goes back one layer too; on glass two
 *            fingers zoom it too.
 * SKY_PLANT=search|land|areas|words|family|famink|glass plants that walk's own fault (the fly-to taken out, a found word that opens off centre, a name that
 * only frames, two words only, the family's empty sky that does nothing again, every click in a family taken for the empty sky, the first finger of a
 * pinch dropped) by rewriting the served script, so the walk can be seen to fail. SKY_WALK_ORIGIN=http://127.0.0.1:port/ walks a running preview instead
 * of the assembled site. Where the browser cannot draw on a graphics card (a runner without one) the sky never mounts, and these walks are skipped
 * with that said. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { chromium } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { readFileSync, rmSync } from 'node:fs';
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
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.webmanifest': 'application/manifest+json',
};
/* each walk's own fault: [file, the text as shipped, the fault] */
const FAULTS = {
  search: ['star6/sky-web.js', /W\.starGo\((g\.k|m\.id)\)/g, 'false'],
  land: [
    'star6/sky-web.js',
    "font: 'w', role: 'centre', tx: 0, ty: 0",
    "font: 'w', role: 'centre', tx: 420, ty: 0",
  ],
  areas: [
    'star6/sky-web.js',
    "if (h.t === 'sc') { enterCon(h.i);",
    "if (h.t === 'sc') { W.starFrame(h.i);",
  ],
  words: [
    'star6/sky-web.js',
    'if (fz.k <= 1.02 || all.length <= 2) n = Math.min(n, fit);',
    'if (true) n = Math.min(n, fit);',
  ],
  family: ['star6/sky-web.js', 'if (fam.on) { famEmpty(e); return; }', 'if (fam.on) { return; }'],
  famink: [
    'star6/sky-web.js',
    'function famWriting(x, y, m) {',
    'function famWriting(x, y, m) { return false;',
  ],
  glass: ['star7/sky-world.js', ' && !pinch.ids.has(e.pointerId)) { pt.inside', ') { pt.inside'],
};

function silence() {
  Object.defineProperty(navigator, 'webdriver', { get: () => false }); // a driven browser is otherwise shown the old first screen (sky/mount.mjs engineChoice)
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
    'sky walks: renderer',
    probe.renderer,
    probe.hardware ? '(graphics card)' : '(software: the sky does not mount here, walks skipped)',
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
  // the run folder that holds the assembled site goes (about 0.5 GB), as in sky-first-screen.test.mjs
  if (server && !process.env.KAIRO_EVIDENCE_DIR && process.env.KAIRO_KEEP_TEST_EVIDENCE !== '1')
    rmSync(resolveCorridorEvidence(), { recursive: true, force: true });
});

async function sky({ size = MAC, touch = false, lang = 'en' } = {}) {
  const ctx = await browser.newContext({
    viewport: size,
    deviceScaleFactor: touch ? 2 : 1,
    hasTouch: touch,
    isMobile: touch,
    locale: lang === 'ja' ? 'ja-JP' : 'en-US',
  });
  await ctx.addInitScript(silence);
  if (PLANT) {
    const [file, from, to] = FAULTS[PLANT];
    await ctx.route('**/sky/' + file, async (route) => {
      const r = await route.fetch();
      const body = await r.text();
      const out = body.replace(from, to);
      if (out === body) throw new Error('planted fault found nothing to change');
      await route.fulfill({ response: r, body: out });
    });
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  await page.goto(origin + '?skydir=star7' + (lang === 'ja' ? '&ui=ja' : ''), {
    waitUntil: 'load',
  });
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
  await page.waitForTimeout(1500);
  const client = await ctx.newCDPSession(page);
  return { ctx, page, client, errors };
}
/* the sky's world, read in the page */
const w = (page, body, arg) =>
  page.evaluate(
    new Function(
      'arg',
      'const A = window.__SKY__, W = A.W, S = A.S, R = A.wrap.getRootNode(); ' + body,
    ),
    arg,
  );
const state = (page) =>
  w(
    page,
    "return { lens: W.lens, cur: W.web.cur ? W.web.cur.kind + ':' + W.web.cur.id : null, k: W.web.famZoom().k, sel: W.star.sel, wv: W.star.wv ? W.star.wv.wi : -1 };",
  );
/* the eye's place, frame by frame, from now until it rests (or ms) */
async function track(page, ms = 4000) {
  return page.evaluate(
    (ms) =>
      new Promise((done) => {
        const W = window.__SKY__.W,
          out = [],
          t0 = performance.now();
        const tick = () => {
          const E = W.star.E;
          out.push([E[0].x, E[1].x, E[2].x, window.__SKY__.S.t]);
          if (performance.now() - t0 < ms) requestAnimationFrame(tick);
          else done(out);
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );
}
function flight(path) {
  // how the eye travelled: total way, frames it moved in, the largest single step
  let total = 0,
    moving = 0,
    big = 0;
  for (let i = 1; i < path.length; i += 1) {
    const d = Math.hypot(
      path[i][0] - path[i - 1][0],
      path[i][1] - path[i - 1][1],
      path[i][2] - path[i - 1][2],
    );
    total += d;
    if (d > 0.5) moving += 1;
    big = Math.max(big, d);
  }
  return { total, moving, big };
}
/* a stroke of wheel steps as the page receives them: a trackpad's lone 1 px sideways steps mid-stroke and a fading tail; a mouse's even notches */
async function wheel(page, client, { x, y, dy, steps = 24, ctrl = false, mouse = false, ms = 12 }) {
  /* sent at the pace a pad sends them, without waiting for each to be answered (one awaited step takes about four frames to come back, and a stroke
   * sent that way reaches the page at a quarter of a pad's rate); a mouse's notches are slower and each is let land */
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
/* the zoom read every frame, and the wheel steps as the page received them: of the frames in which the hand moved (a step that came nearer or
 * farther landed in it), the share in which the family's zoom changed by the next frame. (An automated stroke reaches the page at a rate the browser
 * chooses, at times one step every second frame; a pad sends one or more every frame. So what is measured is that the screen answers the hand
 * in the frame it moves, which does not depend on that rate.) */
const sampleZoom = (page) =>
  w(
    page,
    "window.__zs = []; window.__ws = []; if (!window.__wl) { window.__wl = 1; A.wrap.addEventListener('wheel', (e) => { if (e.deltaY) window.__ws.push(performance.now()); }, { capture: true }); } const go = () => { window.__zs.push([performance.now(), W.web.famZoom().k]); if (window.__zs.length < 900) requestAnimationFrame(go); }; requestAnimationFrame(go); return true;",
  );
const zoomFollow = (page) =>
  page.evaluate(() => {
    const z = window.__zs,
      ws = window.__ws;
    let hand = 0,
      moved = 0;
    for (let i = 1; i + 1 < z.length; i += 1) {
      if (!ws.some((t) => t > z[i - 1][0] && t <= z[i][0])) continue;
      hand += 1;
      if (Math.abs(z[i][1] - z[i - 1][1]) > 1e-6 || Math.abs(z[i + 1][1] - z[i - 1][1]) > 1e-6)
        moved += 1;
    }
    return { frames: hand, changed: moved };
  });
const now = (page) => page.evaluate(() => performance.now()); // (the page's own clock)
/* a constellation's name where the sky has written it, once it has. On a fresh sky the names come in with the sky's own fade: 口's first stands 60 to 80
 * frames after the sky reports ready (1.0 to 1.9 s on an idle Mac, the same before and after the word view), so one read at a fixed 1.5 s races it */
async function nameHit(page, ci) {
  await page
    .waitForFunction((c) => !!window.__SKY__.W.star.nHits.find((q) => q.ci === c), ci, {
      timeout: 15000,
    })
    .catch(() => {});
  return w(
    page,
    'const h = W.star.nHits.find((q) => q.ci === arg); return h ? { x: h.x, y: h.y } : null;',
    ci,
  );
}
/* the 口 family entered as John enters it: the constellation framed, then "see all" in its title */
async function enterMouthFamily(page) {
  const ci = await w(page, "return W.star.cons.findIndex((c) => c.key === '口');");
  const nm = await nameHit(page, ci);
  await page.mouse.click(nm.x, nm.y);
  await page.waitForFunction(
    () => {
      const W = window.__SKY__.W;
      return W.web.cur && W.web.cur.kind === 'r' && !W.star.fly;
    },
    null,
    { timeout: 8000 },
  );
  await page.waitForTimeout(1600);
  return ci;
}
const charAt = (page, rank = 0) =>
  w(
    page,
    "const ks = [...W.web.items.values()].filter((it) => it.kind === 'k' && !it.out && it.a.x > 0.9 && it.x.x > 120 && it.x.x < S.W - 160 && it.y.x > 120 && it.y.x < S.H - 120).sort((a, b) => b.s.x - a.s.x); const it = ks[arg]; return it ? { key: it.key, id: it.id, t: it.text, x: it.x.x, y: it.y.x, s: it.s.x } : null;",
    rank,
  );
/* where a piece first stands on the screen, the first frame it is drawn: watched from before the click */
const watchBirth = (page, key) =>
  w(
    page,
    'window.__born = null; const go = () => { const it = W.web.items.get(arg); if (it) { window.__born = { x: it.x.x, y: it.y.x }; return; } requestAnimationFrame(go); }; requestAnimationFrame(go); return 1;',
    key,
  );
const birth = async (page) => {
  await page.waitForFunction(() => !!window.__born, null, { timeout: 3000 });
  return page.evaluate(() => window.__born);
};
const itemNow = (page, key) =>
  w(
    page,
    'const it = W.web.items.get(arg); return it ? { x: it.x.x, y: it.y.x, s: it.s.x } : null;',
    key,
  );

const can = () => (probe && probe.hardware) || !!process.env.SKY_WALK_ORIGIN; // (the sky mounts only where it is drawn on a graphics card)

describe('the sky: search, doors, and a family that stays put', () => {
  test('search by reading: kana readings and the letters a learner types for them meet, however the romaji is written', () => {
    /* the search's own helpers, read from the shipped page layer (they live inside it): runs everywhere, a graphics card or not */
    const src = readFileSync(
      new URL('../prototypes/corridor/sky/star6/sky-web.js', import.meta.url),
      'utf8',
    );
    const a = src.indexOf('const HIRA = '),
      b = src.indexOf('\n', src.indexOf('const canon = ', a));
    expect(a > 0 && b > a, 'the helpers are where the search keeps them').toBe(true);
    const { romaji, canon } = new Function(src.slice(a, b) + '\nreturn { romaji, canon };')();
    expect(
      ['がっこう', 'しんぶん', 'きょう', 'まっちゃ', 'コーヒー', 'しゅっぱつ'].map(romaji),
    ).toEqual(['gakkou', 'shinbun', 'kyou', 'matcha', 'koohii', 'shuppatsu']);
    const same = [
      ['がっこう', 'gakko', 'gakkō', 'gakkou'],
      ['しんぶん', 'shimbun', 'sinbun'],
      ['じょうず', 'jozu', 'zyozu', 'jouzu'],
      ['ちゅうごく', 'chugoku', 'tyuugoku'],
      ['ふじさん', 'huzisan'],
      ['コーヒー', 'kohi', 'koohii'],
      ['まっちゃ', 'mattya', 'matcha'],
      ['しゅっぱつ', 'syuppatu'],
    ];
    for (const [kana, ...typed] of same)
      for (const t of typed) expect(canon(t), kana + ' typed as ' + t).toBe(canon(romaji(kana)));
    expect(canon('kyou'), 'kyo and ko stay apart').not.toBe(canon(romaji('こう')));
    expect(canon('sha'), 'sha and sa stay apart').not.toBe(canon('sa'));
  });

  test('search: "/" and typed letters give live matches; Enter flies there and lands it in the middle; Escape leaves the sky', async (ctx) => {
    if (!can()) return ctx.skip();
    const { page, errors, ctx: bc } = await sky();
    await page.keyboard.press('/');
    const field = await w(
      page,
      "const f = R.querySelector('.sfind'), i = f && f.querySelector('input'); return { shown: !!f && !f.hidden && f.getBoundingClientRect().height > 20, focused: R.activeElement === i, x: f ? f.getBoundingClientRect().x + f.getBoundingClientRect().width / 2 : 0 };",
    );
    expect(field.shown && field.focused, 'the field opens and takes the keys').toBe(true);
    await page.keyboard.type('gakkou', { delay: 45 });
    await page.waitForTimeout(120);
    const rows = await w(
      page,
      "return [...R.querySelectorAll('.sfind .sres button')].map((b) => b.querySelector('b').textContent);",
    );
    expect(rows[0], 'romaji finds the word as he types').toBe('学校');
    for (let n = 0; n < 6; n += 1) await page.keyboard.press('Backspace');
    await page.keyboard.type('mouth', { delay: 45 });
    await page.waitForTimeout(120);
    expect(
      (
        await w(
          page,
          "return [...R.querySelectorAll('.sfind .sres button .tag')].map((b) => b.textContent);",
        )
      )[0],
      'a radical by its name comes first',
    ).toMatch(/^radical/u);
    for (let n = 0; n < 5; n += 1) await page.keyboard.press('Backspace');
    await page.keyboard.type('gakkou', { delay: 45 });
    await page.waitForTimeout(100);
    const before = await w(page, 'return [W.star.E[0].x, W.star.E[1].x, W.star.E[2].x];');
    const tracking = track(page, 3200);
    await page.keyboard.press('Enter');
    const fl = flight(await tracking);
    expect(fl.total, 'the eye travels through the sky').toBeGreaterThan(40);
    expect(fl.moving, 'a real move, frame by frame, not a cut').toBeGreaterThan(20);
    expect(fl.big, 'no frame jumps more than a third of the way').toBeLessThan(fl.total / 3);
    /* it lands in the word's one view (the map with the column view's type, sky-web.js build 'w'), read from the map's own layout: its open word, where it stands once still */
    await page.waitForFunction(
      () => {
        const W = window.__SKY__.W;
        return W.web.cur && W.web.cur.kind === 'w' && !W.web.pend && !W.star.fly;
      },
      null,
      { timeout: 6000 },
    );
    await page.waitForTimeout(1400);
    const land = await w(
      page,
      "const c = W.web.cur, at = W.web.centreAt(); return { word: c && c.kind === 'w' ? W.D.words[c.id][0] : '', column: !!W.star.wv, x: at ? at.x : -1, y: at ? at.y : -1, W: S.W, H: S.H };",
    );
    expect(land.word, 'the word opens in its own view').toBe('学校');
    expect(land.column, 'the one view, not the retired column view').toBe(false);
    expect(Math.abs(land.x - land.W / 2), 'centred across').toBeLessThan(land.W * 0.12);
    expect(land.y > land.H * 0.2 && land.y < land.H * 0.7, 'and in view').toBe(true);
    void before;
    /* a kanji: its star, framed with its words lit, in the middle */
    await page.keyboard.press('/');
    await page.keyboard.type('咲');
    await page.waitForTimeout(100);
    const tr2 = track(page, 3000);
    await page.keyboard.press('Enter');
    const f2 = flight(await tr2);
    expect(f2.moving, 'a kanji is flown to as well').toBeGreaterThan(15);
    const star = await w(
      page,
      "const k = W.byKanji.get('咲'), st = W.star; return { sel: st.sel === k, x: st.sx[k] + st.dx[k], y: st.sy[k] + st.dy[k], W: S.W, H: S.H };",
    );
    expect(star.sel, 'its star is the touched one').toBe(true);
    expect(
      star.x > star.W * 0.2 &&
        star.x < star.W * 0.8 &&
        star.y > star.H * 0.15 &&
        star.y < star.H * 0.8,
      'and stands in the middle of the view',
    ).toBe(true);
    /* a radical: its whole family, laid out */
    await page.keyboard.press('/');
    await page.keyboard.type('mouth', { delay: 30 });
    await page.waitForTimeout(100);
    await page.keyboard.press('Enter');
    await page.waitForFunction(
      () => {
        const W = window.__SKY__.W;
        return W.web.cur && W.web.cur.kind === 'r';
      },
      null,
      { timeout: 8000 },
    );
    expect(
      await w(page, 'return W.radicalOrder().groups[W.web.cur.id].key;'),
      'the family of the radical opens',
    ).toBe('口');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1500);
    /* Escape in the field leaves the sky where it is */
    const e0 = await w(
      page,
      'return [W.star.E[0].x, W.star.E[1].x, W.star.E[2].x, W.web.cur ? 1 : 0];',
    );
    await page.keyboard.press('/');
    await page.keyboard.type('kawa', { delay: 30 });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(900);
    const e1 = await w(
      page,
      "return [W.star.E[0].x, W.star.E[1].x, W.star.E[2].x, W.web.cur ? 1 : 0, R.querySelector('.sfind').hidden];",
    );
    expect(e1[4], 'the field closes').toBe(true);
    expect(
      Math.hypot(e1[0] - e0[0], e1[1] - e0[1], e1[2] - e0[2]),
      'and the eye has not moved',
    ).toBeLessThan(1.5);
    expect(errors).toEqual([]);
    await bc.close();
  }, 120000);

  test("areas: one click on a constellation's name, or on its body, flies there and opens its whole family in the middle", async (ctx) => {
    if (!can()) return ctx.skip();
    const { page, errors, ctx: bc } = await sky();
    const ci = await w(page, "return W.star.cons.findIndex((c) => c.key === '口');");
    const nm = await nameHit(page, ci);
    expect(nm, 'the name of 口 is written in view').not.toBeNull();
    const tracking = track(page, 2600);
    await page.mouse.click(nm.x, nm.y);
    expect(flight(await tracking).moving, 'the eye flies to it').toBeGreaterThan(15);
    await page.waitForFunction(
      () => {
        const W = window.__SKY__.W;
        return W.web.cur && W.web.cur.kind === 'r';
      },
      null,
      { timeout: 6000 },
    );
    await page.waitForTimeout(1500);
    const fam = await w(
      page,
      "const g = W.radicalOrder().groups[W.web.cur.id], t = R.querySelector('.cap.fam .ttl b').getBoundingClientRect(), ks = [...W.web.items.values()].filter((it) => it.kind === 'k'), inView = ks.filter((it) => it.a.x > 0.5 && it.x.x > 0 && it.x.x < S.W && it.y.x > 0 && it.y.x < S.H); return { key: g.key, members: g.chars.length, drawn: ks.length, inView: inView.length, tx: t.x + t.width / 2, ty: t.y, W: S.W };",
    );
    expect(fam.key, 'its family opens').toBe('口');
    expect(fam.drawn, 'every character of it').toBe(fam.members);
    expect(fam.inView, 'all of them on the screen at once').toBeGreaterThanOrEqual(fam.members);
    expect(Math.abs(fam.tx - fam.W / 2), 'its name front and centre').toBeLessThan(fam.W * 0.1);
    /* back to the sky, then the body of the family in front: a place among its stars where no star or word is */
    await page.keyboard.press('Escape');
    await page.waitForTimeout(2200);
    const body = await w(
      page,
      "for (let y = 200; y < S.H - 200; y += 9) for (let x = 300; x < S.W - 300; x += 9) { const h = W.pick(x, y, 8); if (h && h.t === 'sb') return { x, y, ci: h.i, key: W.star.cons[h.i].key }; } return null;",
    );
    expect(body, "a constellation's body is a door").not.toBeNull();
    await page.mouse.click(body.x, body.y);
    await page.waitForFunction(
      () => {
        const W = window.__SKY__.W;
        return W.web.cur && W.web.cur.kind === 'r';
      },
      null,
      { timeout: 6000 },
    );
    expect(
      await w(page, 'return W.radicalOrder().groups[W.web.cur.id].key;'),
      'its family opens',
    ).toBe(body.key);
    expect(errors).toEqual([]);
    await bc.close();
  }, 120000);

  test('words: a click on a radical opens its family; coming nearer lists every word of a character, where two stood at rest', async (ctx) => {
    if (!can()) return ctx.skip();
    const { page, client, errors, ctx: bc } = await sky();
    /* a character of the sky, its view, and the radical beside it */
    await page.keyboard.press('/');
    await page.keyboard.type('咲');
    await page.waitForTimeout(100);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !window.__SKY__.W.star.fly, null, { timeout: 6000 });
    await page.waitForTimeout(500);
    await w(page, "W.web.open('k', W.byKanji.get('咲')); return 1;");
    await page.waitForTimeout(1500);
    const rad = await w(
      page,
      "const it = [...W.web.items.values()].find((q) => q.kind === 'r'); return it ? { x: it.x.x, y: it.y.x, t: it.text } : null;",
    );
    expect(rad && rad.t, 'the radical stands beside the character').toBe('口');
    await page.mouse.click(rad.x, rad.y);
    await page.waitForFunction(
      () => {
        const W = window.__SKY__.W;
        return W.web.cur && W.web.cur.kind === 'r';
      },
      null,
      { timeout: 6000 },
    );
    await page.waitForTimeout(1600);
    expect(
      await w(page, 'return W.radicalOrder().groups[W.web.cur.id].key;'),
      'the click on the radical opens its whole family',
    ).toBe('口');
    const target = await w(
      page,
      "const it = [...W.web.items.values()].filter((q) => q.kind === 'k' && !q.out && q.row === 0 && (q.wsAll || []).length >= 8).sort((a, b) => b.wsAll.length - a.wsAll.length)[0]; return { key: it.key, id: it.id, t: it.text, x: it.x.x, y: it.y.x, all: it.wsAll.length };",
    );
    const atRest = await w(
      page,
      'return W.web.wsHits.filter((h) => h.k === arg).length;',
      target.id,
    );
    expect(atRest, 'at rest a sample of two').toBe(2);
    /* nearer, with the pointer on the character; then, as a hand does, two fingers bring it up so its list can be read; nearer again while some are counted only */
    const count = () =>
      w(
        page,
        'return { n: W.web.wsHits.filter((h) => h.k === arg).length, k: W.web.famZoom().k };',
        target.id,
      );
    await page.mouse.move(target.x, target.y);
    for (let n = 0; n < 3; n += 1) {
      const at = await itemNow(page, target.key);
      await wheel(page, client, {
        x: Math.round(at.x),
        y: Math.round(at.y),
        dy: -7,
        steps: 22,
        ctrl: true,
      });
      await page.waitForTimeout(250);
    }
    let shown = await count();
    for (let n = 0; n < 8 && shown.n < target.all; n += 1) {
      const at = await itemNow(page, target.key);
      if (at.y > 240)
        await wheel(page, client, {
          x: Math.round(at.x),
          y: Math.round(at.y),
          dy: Math.min(40, Math.round((at.y - 200) / 14)),
          steps: 16,
        });
      else
        await wheel(page, client, {
          x: Math.round(at.x),
          y: Math.round(at.y),
          dy: -6,
          steps: 16,
          ctrl: true,
        });
      await page.waitForTimeout(350);
      shown = await count();
    }
    expect(
      shown.n,
      target.t + ': every one of its ' + target.all + ' words is listed when near',
    ).toBe(target.all);
    expect(errors).toEqual([]);
    await bc.close();
  }, 150000);

  test('family: it stays put; wheel, pinch and two fingers zoom and move it about the hand; clicks open from where they land; Escape is one layer', async (ctx) => {
    if (!can()) return ctx.skip();
    const { page, client, errors, ctx: bc } = await sky();
    const ci = await enterMouthFamily(page);
    void ci;
    expect((await state(page)).cur, 'the family of 口 is open').toBe('r:38');
    const ref = await charAt(page, 2);
    /* its title and a level's name are its writing: a click there leaves it where it is, and it does not move */
    const lv = await w(
      page,
      "const it = [...W.web.items.values()].find((q) => q.kind === 'l' && !q.out && q.a.x > 0.5 && q.w > 4 && q.x.x > 40 && q.x.x < S.W - 120 && q.y.x > 120 && q.y.x < S.H - 120); return it ? { x: it.x.x, y: it.y.x, t: it.text } : null;",
    );
    expect(lv, 'a level’s name in the family').toBeTruthy();
    await page.mouse.click(lv.x, lv.y);
    await page.waitForTimeout(900);
    expect((await state(page)).cur, 'a click on a level’s name (' + lv.t + ') leaves it open').toBe(
      'r:38',
    );
    const title = await w(
      page,
      "const b = R.querySelector('.cap.fam .ttl b').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 };",
    );
    await page.mouse.click(title.x, title.y);
    await page.waitForTimeout(900);
    expect((await state(page)).cur, 'a click on its title leaves it open').toBe('r:38');
    const still = await itemNow(page, ref.key);
    expect(
      Math.hypot(still.x - ref.x, still.y - ref.y),
      'and it has stayed where it was',
    ).toBeLessThan(1.5);
    /* a mouse wheel: three notches toward him come nearer about the pointer */
    const c = await charAt(page, 3);
    await page.mouse.move(c.x, c.y);
    await sampleZoom(page);
    const n0 = await now(page);
    await wheel(page, client, {
      x: Math.round(c.x),
      y: Math.round(c.y),
      dy: -100,
      steps: 3,
      mouse: true,
      ms: 60,
    });
    await page.waitForTimeout(400);
    const z1 = await state(page),
      c1 = await itemNow(page, c.key);
    expect(z1.k, 'the wheel comes nearer').toBeGreaterThan(1.5);
    const glide = await page.evaluate((t) => {
      const z = window.__zs.filter((q) => q[0] >= t);
      let first = -1,
        last = -1,
        still = 0;
      for (let i = 1; i < z.length; i += 1)
        if (Math.abs(z[i][1] - z[i - 1][1]) > 1e-6) {
          if (first < 0) first = i;
          last = i;
        }
      for (let i = first + 1; i <= last; i += 1)
        if (Math.abs(z[i][1] - z[i - 1][1]) <= 1e-6) still += 1;
      const lastStep = Math.max(...window.__ws.filter((q) => q >= t));
      return { span: last - first, still, settle: z[last][0] - lastStep };
    }, n0);
    expect(
      glide.still,
      'a notch is eased in, with no frame standing still between notches',
    ).toBeLessThanOrEqual(Math.ceil(glide.span * 0.1));
    expect(glide.settle, 'and it has settled within 400 ms of the last notch').toBeLessThan(400);
    expect(
      Math.hypot(c1.x - c.x, c1.y - c.y),
      'what was under the pointer is still under it',
    ).toBeLessThan(6);
    /* a trackpad pinch, with a real pad's lone sideways steps: followed in every frame of the stroke */
    await sampleZoom(page);
    await wheel(page, client, {
      x: Math.round(c.x),
      y: Math.round(c.y),
      dy: -5,
      steps: 30,
      ctrl: true,
    });
    await page.waitForTimeout(300);
    const z2 = await state(page),
      c2 = await itemNow(page, c.key),
      fol = await zoomFollow(page);
    expect(z2.k, 'spreading the fingers comes nearer').toBeGreaterThan(z1.k * 1.4);
    expect(fol.frames, 'the stroke reached the page').toBeGreaterThan(8);
    expect(
      fol.changed / fol.frames,
      'in nine frames of ten in which the fingers moved, the zoom moved with them',
    ).toBeGreaterThanOrEqual(0.9);
    expect(
      Math.hypot(c2.x - c.x, c2.y - c.y),
      'and keeps what was under them under them',
    ).toBeLessThan(8);
    await wheel(page, client, {
      x: Math.round(c.x),
      y: Math.round(c.y),
      dy: 5,
      steps: 14,
      ctrl: true,
    });
    await page.waitForTimeout(300);
    const z3 = await state(page);
    expect(z3.k, 'squeezing goes back out').toBeLessThan(z2.k * 0.85);
    /* two fingers on the pad move it */
    const m0 = await itemNow(page, c.key);
    await wheel(page, client, { x: 800, y: 500, dy: 9, steps: 20 });
    await page.waitForTimeout(300);
    const m1 = await itemNow(page, c.key);
    expect(m0.y - m1.y, 'two fingers up carry it up').toBeGreaterThan(60);
    expect(Math.abs((await state(page)).k - z3.k), 'without changing its zoom').toBeLessThan(0.02);
    expect((await state(page)).cur, 'through all of it the family stays open').toBe('r:38');
    /* a word listed under a character opens from where it stood; Escape comes back to the family as it was */
    const zw = (await state(page)).k;
    const word = await w(
      page,
      'const h = W.web.wsHits.filter((q) => q.x > 200 && q.x < S.W - 260 && q.y > 140 && q.y < S.H - 160)[0]; return h ? { x: h.x, y: h.y, wi: h.wi } : null;',
    );
    expect(word, 'a listed word is on the screen').not.toBeNull();
    await watchBirth(page, 'w' + word.wi);
    await page.mouse.click(word.x, word.y);
    const born = await birth(page);
    expect((await state(page)).cur, 'the word opens').toBe('w:' + word.wi);
    expect(Math.hypot(born.x - word.x, born.y - word.y), 'from where it was clicked').toBeLessThan(
      80,
    );
    await page.waitForTimeout(1200);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1200);
    const back1 = await state(page);
    expect(back1.cur, 'Escape: one layer back, to the family').toBe('r:38');
    expect(Math.abs(back1.k - zw), 'as he left it').toBeLessThan(0.02);
    /* a character opens from where it stood, and Escape comes back to the family */
    const ch = await charAt(page, 0);
    await page.mouse.click(ch.x, ch.y);
    const chBorn = await itemNow(page, ch.key); // (the character is the same piece, carried from its place)
    expect((await state(page)).cur, 'the character opens').toBe('k:' + ch.id);
    expect(Math.hypot(chBorn.x - ch.x, chBorn.y - ch.y), 'from its own place').toBeLessThan(60);
    await page.waitForTimeout(1200);
    await page.mouse.click(60, 600);
    await page.waitForTimeout(1200);
    expect(
      (await state(page)).cur,
      'the empty sky of the character: one layer back, to the family',
    ).toBe('r:38');
    /* (21 Dec) one click on the truly empty sky of the family: one more step, to the sky. Empty, measured on the screen: at least 40 px from every
     * character, every word listed under one, every level's name and the family's name and doors, from the controls that stay put and the app's buttons */
    const empty = await w(
      page,
      `const wb = A.wrap.getBoundingClientRect(), boxes = [];
      for (const it of W.web.items.values()) { if (it.out || it.a.x < 0.3 || it.kind === 'a') continue; const hw = Math.max(it.w || 0, it.s.x) / 2, hh = it.kind === 'l' ? 9 : it.s.x * 0.62; boxes.push([it.x.x - hw, it.y.x - hh, it.x.x + hw, it.y.x + hh]); }
      for (const h of W.web.wsHits) boxes.push([h.x - h.w / 2, h.y - h.h / 2, h.x + h.w / 2, h.y + h.h / 2]);
      for (const n of R.querySelectorAll('.ui *')) { if (n.children.length && !n.matches('button')) continue; const cs = getComputedStyle(n); if (cs.visibility === 'hidden' || cs.display === 'none') continue; const r = n.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || !(n.textContent.trim() || n.matches('button'))) continue; boxes.push([r.left - wb.left, r.top - wb.top, r.right - wb.left, r.bottom - wb.top]); }
      for (const c of S.clear || []) if (Array.isArray(c)) boxes.push([c[0], c[1], c[0] + c[2], c[1] + c[3]]);
      let best = null; for (let y = 100; y < S.H - S.foot - 40; y += 16) for (let x = 40; x < S.W - 100; x += 16) { let d = 1e9; for (const b of boxes) d = Math.min(d, Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]))); if (d < 40) continue; const at = R.elementFromPoint(x + wb.left, y + wb.top); if (!at || at.tagName !== 'CANVAS' || W.pick(x, y, 14)) continue; if (!best || d > best.d) best = { x, y, d }; }
      return best;`,
    );
    expect(empty, 'empty sky in the family').toBeTruthy();
    await page.mouse.move(empty.x, empty.y);
    await page.mouse.click(empty.x, empty.y);
    await page.waitForTimeout(1500);
    const out = await state(page);
    console.log('family: empty sky at', JSON.stringify(empty), '->', JSON.stringify(out));
    expect(out.cur, 'one click on the empty sky of the family: one more step, the sky').toBeNull();
    expect(out.lens, 'among the stars again').toBe('star');
    expect(errors).toEqual([]);
    await bc.close();
  }, 150000);

  test('family on glass: two fingers spread and squeeze it at phone size; a tap on a listed word opens it; the search seal opens the field', async (ctx) => {
    if (!can()) return ctx.skip();
    const { page, client, errors, ctx: bc } = await sky({ size: PHONE, touch: true });
    await w(page, "W.web.enterCon(W.star.cons.findIndex((c) => c.key === '口')); return 1;");
    await page.waitForFunction(
      () => {
        const W = window.__SKY__.W;
        return W.web.cur && W.web.cur.kind === 'r' && !W.star.fly;
      },
      null,
      { timeout: 8000 },
    );
    await page.waitForTimeout(1600);
    const c = await w(
      page,
      "const it = [...W.web.items.values()].filter((q) => q.kind === 'k' && !q.out && q.a.x > 0.9 && q.x.x > 60 && q.x.x < S.W - 60 && q.y.x > 200 && q.y.x < S.H - 160).sort((a, b) => b.s.x - a.s.x)[0]; return { key: it.key, x: it.x.x, y: it.y.x };",
    );
    const pts = (d, j) => [
      { x: c.x - d / 2 + j, y: c.y + j * 0.4, id: 1 },
      { x: c.x + d / 2 - j * 0.5, y: c.y - j * 0.3, id: 2 },
    ];
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(60, 0) });
    for (let i = 1; i <= 16; i += 1) {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: pts(60 * Math.pow(2.2, i / 16), 1.2 * Math.sin(i * 1.7)),
      });
      await page.waitForTimeout(16);
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(400);
    const z = await state(page),
      c1 = await itemNow(page, c.key);
    expect(z.cur, 'the family stays open').toBe('r:38');
    expect(
      z.k,
      'spreading two fingers comes nearer, by about as much as they spread',
    ).toBeGreaterThan(1.7);
    expect(Math.hypot(c1.x - c.x, c1.y - c.y), 'about the place between them').toBeLessThan(12);
    const word = await w(
      page,
      'const h = W.web.wsHits.filter((q) => q.x > 30 && q.x < S.W - 30 && q.y > 120 && q.y < S.H - 120)[0]; return h ? { x: h.x, y: h.y, wi: h.wi } : null;',
    );
    expect(word, 'its words are listed').not.toBeNull();
    await page.touchscreen.tap(word.x, word.y);
    await page.waitForTimeout(600);
    expect((await state(page)).cur, 'a tap on a listed word opens it').toBe('w:' + word.wi);
    await page.waitForTimeout(800);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1800);
    const seal = await w(
      page,
      "const b = [...R.querySelectorAll('.tools button')].find((q) => q.textContent.startsWith('探')); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };",
    );
    await page.touchscreen.tap(seal.x, seal.y);
    await page.waitForTimeout(300);
    expect(
      await w(page, "return !R.querySelector('.sfind').hidden;"),
      'one tap on the seal opens the search',
    ).toBe(true);
    expect(errors).toEqual([]);
    await bc.close();
  }, 120000);
});
