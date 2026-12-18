/* 宙 — puts the sky on the app's first screen (John, 2026-11-11 14:58: "lock it in, merge it if it is ready"; 21:03,
 * of version 2: "keep polishing, keep creating"). Loaded by index.html beside drift-layer.js, the old first screen.
 * The engine (sky.js, sky-world.js, sky-web.js in this folder) is a fixed copy from PROGRAM/design (sky-v3-*), byte for
 * byte; this file is the app's own mount, kept level with that copy's mount.js (the foot the tab bar covers, the
 * app's buttons over the sky, the context file).
 *
 * The old first screen stays in the page, unseen and untouched: its words are the learner's own (read here, and again
 * whenever they change), its level control (#lvl) stays visible on top, and every automated check still meets the
 * screen it was written for, because a driven browser (navigator.webdriver) keeps the old screen unless the address
 * says ?sky=1. ?sky=0, or localStorage 'bunki-live:sky' = '0', keeps it too. If window.__bunkiSkyMount is set by then,
 * or the live design layer has put its own sky in the page, this one stands down: in the 18841 preview the lead's
 * newer copy wins. A browser that can draw only in software (no graphics card) never gets the sky (lead, 2026-11-11:
 * right for learners on weak machines): the drawing is checked before anything is fetched. Anything else wrong (a data
 * file refused, no WebGL2, the graphics context lost, five frames failing) gives the old first screen back, whole.
 *
 * The data is two files, one per licence pool, joined here in memory (joinSkyData); the context (sentences from the
 * app's own reading, articles, grammar) is three, one per pool, joined the same way (joinSkyContext). The sky stands
 * without its context if those files fail; the reason is left in __bunkiSkyApp.context.
 *
 * THE KYOTO STREET (17 Dec 2026) is the first screen for a person: kyoto/kyoto.mjs, built from the Kyoto source by its
 * build-app.mjs, with the same data files. The star sky is one tap away and back (the switch at the foot), and it comes
 * up by itself, with nothing said to the learner, whenever the street cannot: no WebGL2, software drawing, a file that
 * does not arrive, a failure while it starts, a lost context (toStars below; the reason is left in __bunkiSkyApp.kyoto).
 * Reads nothing of the learner's
 * record and writes nothing; pages open through the app's own door (window.__BUNKI_OPEN_ENTRY). The decision is left
 * in window.__bunkiSkyApp = { state, reason, renderer } (waiting, off, stood-down, loading, mounted, gave-back). */

/** The two pool files into the one object the engine reads (sky-world.js): each meaning link's two words become row
 * numbers of the share_alike file. A link naming a word the file does not hold fails the join, and with it the sky. */
import { learningLevel, levelCode } from '../modules/learning-level.mjs';
import { projectSky, kanaBands, gradeOpenings } from './level-sky.mjs';
import { projectWall } from './level-wall.mjs';
import { streetDiscovery } from './level-kyoto.mjs';
import { visitExchange } from './visit-exchange.mjs';

function joinSkyData(sky, sem) {
  const rows = new Map(sky.words.map((row, i) => [row[0], i]));
  const rowOf = (word) => {
    const i = rows.get(word);
    if (i === undefined) throw new Error(`sky data: ${word} is not a word of the sky`);
    return i;
  };
  return {
    v: sky.v,
    built: sky.built,
    counts: { ...sky.counts, sem: sem.sem.length },
    world: sky.world,
    notes: sky.notes,
    words: sky.words,
    kanji: sky.kanji,
    parts: sky.parts,
    sem: sem.sem.map(([a, b, rel, note]) => [rowOf(a), rowOf(b), rel, note]),
    sound: sky.sound,
    pos: sky.pos,
  };
}

/** The three pool files of the sky's context into the one object the engine reads (sky-world.js, setContext):
 * articles, their sentences, which words stand in which sentence and where, and grammar. Each file's rows carry their
 * place in the whole; a word is named by its text and becomes its row number in the sky's words. A row placed twice, a
 * gap, a sentence of an article that is not there, or an unknown word fails the join, and the sky goes on without it. */
function joinSkyContext(sky, files) {
  const rows = new Map(sky.words.map((row, i) => [row[0], i]));
  const rowOf = (word) => {
    const i = rows.get(word);
    if (i === undefined) throw new Error(`sky context: ${word} is not a word of the sky`);
    return i;
  };
  const place = (list, at, value, what) => {
    if (!Number.isInteger(at) || at < 0 || list[at] !== undefined)
      throw new Error(`sky context: ${what} ${at} is out of range or placed twice`);
    list[at] = value;
  };
  const whole = (list, what) => {
    for (let i = 0; i < list.length; i += 1)
      if (list[i] === undefined) throw new Error(`sky context: ${what} ${i} is missing`);
  };
  const articles = [];
  const articleWords = [];
  const sentences = [];
  const grammar = [];
  const grammarSource = [];
  const grammarTwin = [];
  const links = new Map();
  const notes = [];
  for (const file of files) {
    for (const [ai, id, title, titleEn, level, label, words] of file.articles || []) {
      place(articles, ai, [id, title, titleEn, level, label], 'article');
      articleWords[ai] = words.map(rowOf);
    }
    for (const [si, code, text, en] of file.sentences || []) place(sentences, si, [code, text, en], 'sentence');
    for (const [word, si, start, length, rank] of file.links || []) {
      const wi = rowOf(word);
      if (!links.has(wi)) links.set(wi, []);
      links.get(wi).push([rank, si, start, length]);
    }
    for (const [gi, id, pattern, level, mEn, mJa, form, ex, words, source, twin] of file.grammar || []) {
      place(grammar, gi, [id, pattern, level, mEn, mJa, form, ex, words.map(rowOf)], 'grammar row');
      grammarSource[gi] = source;
      grammarTwin[gi] = twin;
    }
    notes.push(...(file.notes || []));
  }
  whole(articles, 'article');
  whole(sentences, 'sentence');
  whole(grammar, 'grammar row');
  for (const [code] of sentences)
    if (code >= 0 ? code >= articles.length : ![-1, -2, -3].includes(code))
      throw new Error(`sky context: a sentence names source ${code}, which is not there`);
  const wordSent = {};
  const wordSentAt = {};
  for (const wi of [...links.keys()].sort((a, b) => a - b)) {
    const list = links.get(wi).sort((a, b) => a[0] - b[0]);
    for (const [, si] of list)
      if (sentences[si] === undefined) throw new Error(`sky context: sentence ${si} is not there`);
    wordSent[wi] = list.map((x) => x[1]);
    wordSentAt[wi] = list.map((x) => [x[2], x[3]]);
  }
  const linkCount = Object.values(wordSent).reduce((n, list) => n + list.length, 0);
  return {
    v: 1,
    built: files.map((f) => f.built).sort()[0],
    counts: {
      articles: articles.length,
      sentences: sentences.length,
      wordsWithSentence: Object.keys(wordSent).length,
      sentencesFromArticles: sentences.filter((s) => s[0] >= 0).length,
      sentencesFromExamples: sentences.filter((s) => s[0] < 0).length,
      sentencesWithEnglish: sentences.filter((s) => s[2]).length,
      wordSentenceLinks: linkCount,
      articleWordLinks: articleWords.reduce((n, list) => n + list.length, 0),
      grammar: grammar.length,
    },
    notes,
    articles,
    sentences,
    wordSent,
    wordSentAt,
    articleWords,
    grammar,
    grammarSource,
    grammarTwin,
  };
}

const status = (window.__bunkiSkyApp = { state: 'waiting', reason: '' });
function markStarEntry() {
  if (location.search || location.hash || engineChoice() !== 'star7') return;
  const root = document.documentElement;
  root.dataset.bunkiEntry = 'stars';
  let timer;
  function release() {
    delete root.dataset.bunkiEntry;
    clearTimeout(timer);
    for (const kind of ['pointerdown', 'keydown', 'wheel']) window.removeEventListener(kind, release, true);
    releaseEntry = null;
  }
  releaseEntry = release;
  for (const kind of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(kind, release, { capture: true, passive: true });
  timer = setTimeout(release, 1500);
}
let releaseEntry = null;
const settle = (state, reason = '') => {
  if (state !== 'loading') releaseEntry?.();
  return Object.assign(status, { state, reason });
};
const here = (path) => new URL(path, import.meta.url).href;

/** '' when the sky is wanted on this visit, else why not. */
function offReason() {
  const asked = new URLSearchParams(location.search).get('sky');
  let stored = null;
  try {
    stored = localStorage.getItem('bunki-live:sky');
  } catch {
    /* no storage: this visit only */
  }
  if (asked === '1') return '';
  if (asked === '0' || stored === '0') return 'asked';
  if (navigator.webdriver === true) return 'driven';
  return '';
}

const lookOf = () => document.documentElement.getAttribute('data-theme') || 'hokusai';
const langOf = () => (document.body.classList.contains('ui-bi') ? 'en' : 'ja');
/** Discovery seeds are visible words, not evidence of previous study.
 * Keep the complete field for positioning in the sky and explicitly mark
 * which entries can steer the camera, the Wall or a Kyoto encounter. */
function ownWords(street = standing === 'kyoto') {
  return Array.from(document.querySelectorAll('#drift-layer #sky > .word'))
    .filter(e => e.style.pointerEvents !== 'none')
    .map(e => {
      const b = e.querySelector('.base');
      const word = (b?.textContent || '').trim();
      const source = e.dataset.encounter;
      const known = source === 'known' || source === 'again';
      if (!word || (street && !known)) return null;
      const again = source === 'again' ? 1 : 0;
      return street ? [word,again] : [word,again,known];
    })
    .filter(Boolean);
}
/** the sky rests while another view, the app's page, the kanji poster, or the living world is in front of it */
let externalPaused = false;
function covered() {
  if (externalPaused) return true;
  if (document.body.dataset.view !== 'drift') return true;
  if (document.documentElement.getAttribute('data-poster-open') === '1') return true;
  if (document.documentElement.hasAttribute('data-lens-open')) return true;
  const sheet = document.getElementById('sheet');
  return !!sheet && sheet.getClientRects().length > 0 && getComputedStyle(sheet).visibility !== 'hidden';
}
/** the paper the tabs sit on, so the sky's horizon meets it */
function paper() {
  const tabs = document.querySelector('.primary-tabs');
  if (!tabs) return null;
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(getComputedStyle(tabs).backgroundColor);
  return m && (m[4] == null || Number(m[4]) > 0.9) ? [m[1] / 255, m[2] / 255, m[3] / 255] : null;
}
const door = () => window.__BUNKI_OPEN_ENTRY;
/** A page opened by going INTO a kanji (the seventh engine's dive: fingers spread past the end of the way in) closes
 * the way it opened: fingers drawn together over it close it, and the sky stands exactly as it was left. Fingers
 * spread still further over it ask for what lies deeper than the page: the window is told, `bunki:sky-dive` with
 * { kind: 'kanji', char, stage: 'deeper' }, and nothing else happens here. (The same event with stage 'page' is the
 * engine's own, at the moment the page opens.) Whoever builds a deeper room listens for it; nothing depends on it. */
const dive = { open: false, out: 0, deeper: 0, char: '', scale: 1 };
/* (level-up, 27 Nov 2026: the next look, behind the switch ?look=next) INTO A KANJI IS ONE MOVEMENT. Until now the paper opened from the kanji and then the app's page
 * replaced the whole screen in one frame, with the kanji gone from its place and standing small at the page's head; in his own browser the picture stood 165 ms while the
 * page was built (27 Nov 21:00:53); on the way out the page vanished and a flat wall stood for most of a second (census U1, U5, g8, g10; all three critics).
 * Here, when the paper has opened fully (in this look it is the page's own ground, and the kanji on it is in the colour of the page's own writing: see diveDraw in the
 * world file), a veil of that same ground is laid over everything with the kanji on it exactly where the sky drew it: the same picture, so nothing jumps. The kanji is
 * carried to the place of the page's own large glyph while the page is built under the veil (the carrying is done by the browser's compositor: it goes on while the page is
 * being built); then the veil clears and the page stands round the kanji. Fingers drawn together over the page play it backwards: the veil comes, the kanji goes back to
 * its place in the sky, the page is closed under it, the veil is taken away from an identical picture, and the sky's own paper closes on the kanji.
 * Only the veil is animated (opacity and one transform): no style of the page is touched. With reduced motion, or if anything it needs is missing, the page opens and
 * closes as it did. */
const veil = { el: null, hero: null, shut: false };
try { const h = JSON.parse(sessionStorage.getItem('bunki-sky-hero') || 'null'); if (h && h.key && h.box && h.box.s > 0) veil.hero = h; } catch (e) { /* (not kept: it is measured again at the first page) */ }
const VEIL_EASE = 'cubic-bezier(0.3, 0, 0.15, 1)';
const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
function veilDrop() { if (veil.el) { veil.el.remove(); veil.el = null; } veil.shut = false; }
/** where the sky's own paper shows the kanji that is being entered (window px), how large it is written, and the size of the picture it is written on */
function skyGlyphBox(size) {
  const cv = api && api.wrap ? api.wrap.querySelector('.dive7 canvas') : null; if (!cv || !cv.width || !(size > 0)) return null;
  const r = cv.getBoundingClientRect(); return r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2, s: size, w: r.width, h: r.height } : null;
}
/** the page's own large glyph of that kanji: its middle and its size */
function heroBox(ch) {
  const sh = document.getElementById('sheet'), g = sh && sh.querySelector('.hero-glyph'); if (!g || (g.textContent || '').trim() !== ch) return null;
  const r = g.getBoundingClientRect(); return r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2, s: r.height } : null;
}
/** the veil: the paper's ground over everything, and on it a copy of the picture of the kanji the sky's paper shows */
function veilMake(sky, groundOpacity) {
  const src = api && api.wrap ? api.wrap.querySelector('.dive7 canvas') : null, ground = sky ? sky.paper : null; if (!src || !src.width || !sky || !ground) return null;
  veilDrop();
  const el = document.createElement('div'); el.id = 'bunki-sky-veil'; el.setAttribute('aria-hidden', 'true'); el.style.cssText = 'position:fixed;inset:0;z-index:2147483000;pointer-events:none;overflow:hidden;';
  /* the ground in two pieces: the sky's part, and the strip at the foot where the app's own bar lies over the sky. A page covers that bar and the sky's paper does not, so the
   * strip is brought in and taken out by degrees (laid or dropped with the rest it changed 7 % of the picture in one frame: study/ed1df081a, study/aa8f9467d) */
  const foot = Math.max(0, Math.round((api && api.S && api.S.foot) || 0), sky.foot || 0); sky.foot = foot;   // (kept with the kanji's place: under an open page the sky's own measure of the bar is nought, and on the way back the strip would have no height)
  const bg = document.createElement('div'); bg.style.cssText = 'position:absolute;left:0;right:0;top:0;bottom:' + foot + 'px;background:' + ground + ';opacity:' + groundOpacity + ';will-change:opacity;';
  const bar = document.createElement('div'); bar.style.cssText = 'position:absolute;left:0;right:0;bottom:0;height:' + foot + 'px;background:' + ground + ';opacity:0;will-change:opacity;';
  const patch = document.createElement('div'); patch.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;background:' + ground + ';';
  const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height;
  cv.style.cssText = 'position:absolute;left:0;top:0;width:' + sky.w + 'px;height:' + sky.h + 'px;transform-origin:50% 50%;will-change:transform,opacity;';
  try { cv.getContext('2d').drawImage(src, 0, 0); } catch (e) { return null; }
  el.append(bg, bar, patch, cv); document.body.appendChild(el); veil.el = el;
  const at = (b, k) => 'translate(' + (b.x - sky.w / 2).toFixed(2) + 'px,' + (b.y - sky.h / 2).toFixed(2) + 'px) scale(' + k.toFixed(4) + ')';
  return { el, bg, bar, patch, cv, at };
}
/** the page arrives on the paper (in place of a bare open, when the fingers have gone into a kanji) */
function veilOpen(open, t, done) {
  const ch = t.char, sky = skyGlyphBox(t.size); if (sky) sky.paper = t.paper;
  const v = veilMake(sky, 1); if (!v) { open(); done(null); return; }
  const key = window.innerWidth + 'x' + window.innerHeight, known = veil.hero && veil.hero.key === key ? veil.hero.box : null, T = 280;
  v.cv.style.transform = v.at(sky, 1);
  v.bar.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' });
  let flight = null, flew = 0;
  const fly = (from, hero) => { flew = performance.now(); flight = v.cv.animate([{ transform: from }, { transform: v.at(hero, hero.s / sky.s) }], { duration: T, easing: VEIL_EASE, fill: 'forwards' }); };
  if (known) fly(v.at(sky, 1), known);   // (the page's large glyph stands at the same place on every page: once seen, the kanji sets off at once, and the page is built while it travels)
  requestAnimationFrame(() => requestAnimationFrame(() => {   // (the veil is on the screen: now the page may be built under it)
    try { open(); } catch (err) { veilDrop(); done(null); throw err; }
    done(sky);
    requestAnimationFrame(() => { if (veil.el !== v.el) return;
      const hero = heroBox(ch); if (hero) { veil.hero = { key, box: hero }; try { sessionStorage.setItem('bunki-sky-hero', JSON.stringify(veil.hero)); } catch (e) { /* (kept for this page only) */ } }
      if (hero && (!known || Math.hypot(hero.x - known.x, hero.y - known.y) > 1.5 || Math.abs(hero.s - known.s) > 1.5)) { const from = flight ? getComputedStyle(v.cv).transform : v.at(sky, 1); if (flight) flight.cancel(); fly(from, hero); }
      /* the page shows round the kanji while it is still on its way: the ground clears from half of the way on, and the kanji with the small piece of ground under it (which hides
       * the page's own large glyph until the two are one) clears as it lands. In round 2's first states the kanji waited at the heading for the page to show ("a second hold at the
       * header, and late reveal": a critic, study/critics-2). */
      const gone = flight ? performance.now() - flew : T, wait = Math.max(0, T * 0.5 - gone), land = Math.max(0, T - gone);
      if (hero) { const q = hero.s * 0.6, he = document.getElementById('sheet') && document.getElementById('sheet').querySelector('.hero-glyph'); let col = ''; for (let e = he; e && !col; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c && !/rgba?\([^)]*,\s*0\)$/.test(c) && c !== 'transparent') col = c; }
        v.patch.style.cssText += 'left:' + (hero.x - q).toFixed(1) + 'px;top:' + (hero.y - q).toFixed(1) + 'px;width:' + (2 * q).toFixed(1) + 'px;height:' + (2 * q).toFixed(1) + 'px;' + (col ? 'background:' + col + ';' : ''); }
      v.bar.getAnimations().forEach((an) => an.finish());
      for (const el of [v.bg, v.bar]) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, delay: wait, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' });
      const tEnd = Math.max(land, wait + 130), D = tEnd + 120;
      const last = v.cv.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, delay: tEnd, easing: 'ease-out', fill: 'forwards' });
      v.patch.style.opacity = '0'; v.patch.animate([{ opacity: 0 }, { opacity: 0, offset: wait / D }, { opacity: 1, offset: (wait + 110) / D }, { opacity: 1, offset: tEnd / D }, { opacity: 0 }], { duration: D, fill: 'forwards' });   // (it comes as the ground begins to clear and goes as the kanji lands)
      last.onfinish = () => { if (veil.el === v.el) veilDrop(); }; setTimeout(() => { if (veil.el === v.el) veilDrop(); }, tEnd + 700);
    });
  }));
}
/** and leaves the same way: the veil comes, the kanji goes back to its place in the sky, the page is closed under it */
function veilShut(click, ch, sky) {
  const hero = heroBox(ch), v = hero && sky ? veilMake(sky, 0) : null; if (!v) { click(); return; }
  veil.shut = true;
  const T = 260, seen = hero.y > -hero.s && hero.y < window.innerHeight + hero.s, from = seen ? v.at(hero, hero.s / sky.s) : v.at(sky, 1);   // (a page scrolled away from its head: the kanji comes up in its place in the sky)
  v.cv.style.transform = from;
  if (seen) { const q = hero.s * 0.62; v.patch.style.cssText += 'left:' + (hero.x - q).toFixed(1) + 'px;top:' + (hero.y - q).toFixed(1) + 'px;width:' + (2 * q).toFixed(1) + 'px;height:' + (2 * q).toFixed(1) + 'px;'; }   // (the kanji on the veil stands on the page's own from the first frame: that one is covered, so there are never two)
  else { v.cv.style.opacity = '0'; v.cv.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 70, fill: 'forwards' }); }
  v.bar.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 170, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' });
  v.bg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 170, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' });
  const home = v.cv.animate([{ transform: from }, { transform: v.at(sky, 1) }], { duration: T, easing: VEIL_EASE, fill: 'forwards' });
  let left = false;
  const leave = () => { if (left || veil.el !== v.el) return; left = true; try { click(); } catch (err) { veilDrop(); throw err; }
    /* (the page is gone under a full veil and the sky runs again with its paper fully open: the same picture as the veil. Three frames on, the veil is taken away and the
     * sky's own paper is seen closing on the kanji: see the world file) */
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => { if (veil.el !== v.el) return; if (!covered()) { v.patch.remove(); v.cv.remove(); veil.shut = false; v.bg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: 'forwards' }); const off = v.bar.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' }); off.onfinish = () => { if (veil.el === v.el) veilDrop(); }; setTimeout(() => { if (veil.el === v.el) veilDrop(); }, 400); return; }   // (the sky's part goes at once, from an identical picture; the strip over the app's bar by degrees)   /* (the page still stands: it went one step back in its own history. The veil clears from it) */
      const out = v.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }); out.onfinish = () => { if (veil.el === v.el) veilDrop(); }; }))); };
  home.onfinish = leave; setTimeout(leave, T + 120); setTimeout(() => { if (veil.el === v.el) veilDrop(); }, T + 900);
}
function diveShut() {
  dive.open = false;
  for (const id of ['sheet-back', 'sheet-close']) {
    const b = document.getElementById(id);
    if (b && !b.hidden && b.getClientRects().length > 0) { if (dive.sky && dive.next && !calm()) veilShut(() => b.click(), dive.char, dive.sky); else b.click(); return; }   /* (the veil only where the page still shows the kanji that was entered: see heroBox in veilShut) */
  }
}
function diveStep(dz, e) {
  if (!dive.open) return;
  if (!covered()) { dive.open = false; return; }
  e.preventDefault();
  /* (level-up, the next look) ONE STROKE OPENS ONE ROOM. The spread that opened the page went straight on into the scene behind it 0.3 s later (his own hand, 27 Nov
   * 21:00:53.6 to 21:00:53.9). The way deeper begins with a spread of its own: one that starts after the fingers have rested 300 ms over the open page. */
  const nextLook = !!dive.next, nowMs = performance.now();
  if (nextLook) { if (!dive.rested && nowMs - (dive.last || dive.at || nowMs) > 300) dive.rested = true; dive.last = nowMs; }
  if (dz < 0) { dive.out -= dz; dive.deeper = 0; if (dive.out > 0.22) diveShut(); return; }
  dive.out = 0;
  if (nextLook && !dive.rested) return;
  if (dive.deeper < 0) return;
  dive.deeper += dz;
  if (dive.deeper > 0.3) {
    dive.deeper = -1;
    window.dispatchEvent(new CustomEvent('bunki:sky-dive', { detail: { kind: 'kanji', char: dive.char, stage: 'deeper' } }));
  }
}
/* The Living World (living-world/lw-modal.mjs) is the room deeper than the page. It is left the way it was entered:
 * fingers drawn together over it close it, and what lay under it (the kanji's page, or the sky) stands as it was.
 * While it is open the page beneath takes no step; for half a second after it closes the same stroke does nothing
 * more, so one pinch leaves one room and going on leaves the next. */
const lwRoom = { out: 0, t: 0, hold: 0, scale: 1 };
const lwShut = () => (document.documentElement.hasAttribute('data-lens-open') ? document.querySelector('dialog.lw-dialog[open] [data-act="close"]') : null);
function lwStep(dz, e) {
  const now = performance.now(), shut = lwShut();
  if (!shut) { if (now < lwRoom.hold) { e.preventDefault(); return true; } return false; }
  e.preventDefault(); e.stopPropagation();
  if (now < lwRoom.hold) return true;
  if (now - lwRoom.t > 600) lwRoom.out = 0;
  lwRoom.t = now;
  if (dz < 0) {
    lwRoom.out -= dz;
    if (lwRoom.out > 0.22) { lwRoom.out = 0; lwRoom.hold = now + 500; dive.out = 0; dive.deeper = 0; shut.click(); }
  } else lwRoom.out = 0;
  return true;
}
window.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; if (veil.shut) { e.preventDefault(); return; }   /* (level-up: the page is being closed under the veil; the stroke that closed it does nothing more) */
  if (lwStep(-e.deltaY / 100, e)) return; if (dive.open) diveStep(-e.deltaY / 100, e); }, { passive: false, capture: true });
window.addEventListener('gesturestart', (e) => { if (lwShut()) { lwRoom.scale = 1; e.preventDefault(); return; } if (dive.open) { dive.scale = 1; e.preventDefault(); } }, { passive: false, capture: true });
window.addEventListener('gesturechange', (e) => {
  const sc = e.scale > 0 ? e.scale : 1;
  if (lwShut() || performance.now() < lwRoom.hold) { lwStep(Math.log(sc / lwRoom.scale), e); lwRoom.scale = sc; dive.scale = sc; return; }
  if (!dive.open) return;
  diveStep(Math.log(sc / dive.scale), e);
  dive.scale = sc;
}, { passive: false, capture: true });
/** the app's own buttons that can stand over the first screen */
const OVER_SKY = ['#ginga-symbol', '#ginga-search', '#ginga-theme-seal', '#live-depth-switch', '#prototype-open', '#bunki-sky-switch', '[data-ear-own]'];

/* The ear (modules/ear.mjs, 2026-11-11; ported to the engine's version 3 on 2026-11-12): the sky draws its words on the
 * graphics card, so the ear finds a canvas there and no text. The sky says what stands under a point (host.earWordAt)
 * by the engine's own rule, and before it acts on a lifted finger it asks the ear whether the tap is the ear's
 * (window.__BUNKI_EAR.takes), as the old first screen does (drift-layer.js earTakes): an armed tap or an Option-click on
 * a word is spoken and the sky does nothing with it. With the ear off and no Option key the ear answers no at once,
 * and the sky acts on the same event, in the same order, as it would without the ear.
 *
 * What the engine leans on here, and nothing else (tools/sky-ear-surface.test.mjs pins every name and fails when the
 * engine changes under them): api.W, api.S.view.over, api.wrap; W.ready, W.D (words, kanji, parts), W.rd, W.gramById,
 * W.gHits, W.hits, W.vis (five numbers a word: x, y, size, alpha, width), W.pick when the engine hands one out;
 * W.web.pick, W.web.isOpen, W.web.tap. */
/** A reading the voice can say: the first of several (いく; ゆく), without the ～ of a counter or a note in brackets. */
function sayable(reading) {
  const first = String(reading || '').split(/[;；]/u)[0];
  return first.replace(/[(（][^)）]*[)）]/gu, '').replace(/[～〜~]/gu, '').trim();
}
/* A grammar pattern as said: the lane's rule, as Nihongo Study's card audio has it (client/app/card-audio.mjs
 * patternSpeech, 6319f18): a 〜 at the start or the end goes, a 〜 inside is a pause (、), forms joined by ／ (or ・)
 * are said with a pause between them, a bracket of kana after a kanji is that kanji's reading and is said in its place
 * unless it is one of the optional particles, and any other bracket of kana is an optional part whose words are kept.
 * One addition for the sky's own patterns: a bracket that holds a kanji is a note (〜そうだ（伝聞）, 〜と（条件）) and
 * is not said, as sayable() leaves out a note. */
const OPTIONAL_AFTER_KANJI = new Set(['に', 'は', 'も', 'の', 'を', 'が', 'て', 'で', 'と', 'へ', 'には', 'では', 'とも', 'して']);
const KANA_SAID = /^[\p{Script=Hiragana}\p{Script=Katakana}ー、]+$/u;
function formSaid(form) {
  return form
    .replace(/[（(][^）)]*\p{Script=Han}[^）)]*[）)]/gu, '')
    .replace(/(\p{Script=Han})[（(]([\p{Script=Hiragana}ー]+)[）)]/gu, (all, kanji, kana) => (OPTIONAL_AFTER_KANJI.has(kana) ? kanji + kana : kana))
    .replace(/[（）()［］[\]]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
    .replace(/[〜～~…]+/gu, '〜')
    .replace(/^〜+|〜+$/gu, '')
    .replace(/\s*〜\s*/gu, '、');
}
function patternSaid(pattern) {
  const text = String(pattern || '').split(/[／/・･]/u).map(formSaid).filter(Boolean).join('、').replace(/、{2,}/gu, '、').replace(/^、+|、+$/gu, '');
  return /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(text) ? text : '';
}
/** What the sky shows under a pick (sky-world.js pick): a word of the field or of an opened family, a grammar sign
 * overhead or an opened pattern, a character, a part of a character. */
function said(sky, h) {
  const W = sky.W, D = W.D;
  const word = (i) => ({ text: D.words[i][0], reading: sayable(W.rd[i]), id: `w${i}` });
  const pattern = (i, printed) => {
    const text = patternSaid(printed);
    return text ? { text, reading: KANA_SAID.test(text) ? text : '', id: `g${i}` } : null;
  };
  if (h.t === 'w') return word(h.i);
  if (h.t === 'kw') {
    // A kana pick is numbered within the river, independently of D.words.
    const text = W.kanaRow?.(h)?.[0];
    return text ? { text, reading: text, id: 'kw' + h.i } : null;
  }
  if (h.t === 'g') {
    const g = W.gramById && W.gramById.get(h.i);
    return g ? pattern(h.i, g.p) : null;
  }
  const it = h.item;
  if (!it) return null;
  if (it.kind === 'w') return word(it.id);
  if (it.kind === 'k') return { text: D.kanji[it.id][0], reading: '', id: `k${it.id}` };
  if (it.kind === 'p') return { text: D.parts[it.id][0], reading: D.parts[it.id][1] || '', id: `p${it.id}` };
  if (it.kind === 'g') return pattern(it.id, it.text);
  return { text: it.text, reading: '', id: `x${it.text}` };
}
/* The engine's own rule for what stands under a point (sky-world.js pick, version 3), copied line for line: the opened
 * family first (and nothing else while one is open); nothing while he looks down from above; then the grammar signs
 * overhead; then the drawn words, the largest drawn first. The engine keeps its pick to itself; when it hands one out
 * (W.pick) that is asked instead and this copy is not used. The contract test compares the body below with the
 * engine's, character for character. */
function enginePick(W, view, hits, px, py, slop) {
      if (W.web) { const h = W.web.pick(px, py, slop); if (h) return h; if (W.web.isOpen()) return null; }
      if (view.over > 0.3) return null;
      for (const h of W.gHits) if (h.i >= 0 && Math.abs(px - h.x) <= h.w / 2 + slop && Math.abs(py - h.y) <= h.s * 0.7 + slop) return { t: 'g', i: h.i };
      let best = -1, bz = 1e9; for (const i of hits) { const o = i * 5, hw = W.vis[o + 4] / 2 + slop, hh = W.vis[o + 2] * 0.62 + slop; if (Math.abs(px - W.vis[o]) <= hw && Math.abs(py - W.vis[o + 1]) <= hh) { const z = -W.vis[o + 2]; if (z < bz) { bz = z; best = i; } } }
      return best >= 0 ? { t: 'w', i: best } : null;
}
/** The engine's own pick on a lifted finger, while the ear is asked about that lift (askEarFirst): the ear is told what
 * the engine itself chose for that event, not a second pick of its own. */
let lifted = null;
/* The sentences under an opened word (sky-web.js sentenceBlock: the caption's .cx block, a sentence from his own
 * reading) and an opened pattern's examples (its caption's .exj rows): the engine prints them as captions it does not
 * pick (a tap there lets the family go). They are what a learner most wants to hear, so the ear reads them: armed or
 * held on, a tap on one says that sentence and the family stays open (the ear takes the tap, so the engine never sees
 * it); with the ear off the engine acts as before (the ear is not asked). Its Japanese only: the English under it
 * (.en), its source and the next-sentence button (.src) are left out. A sentence is running text, not one of the sky's
 * controls (ear.mjs drawnUnit, control: false): held on, a finger's tap on it speaks. */
function sentenceAt(sky, x, y) {
  const ui = sky.ui, web = sky.W && sky.W.web;
  if (!ui || !web || !web.isOpen()) return null;
  const doc = ui.ownerDocument;
  for (const block of ui.querySelectorAll('.cap .cx, .cap .exj')) {
    const cap = block.closest('.cap');
    if (!cap || Number(getComputedStyle(cap).opacity) < 0.5 || !block.getClientRects().length) continue;
    const nodes = [];
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) nodes.push(child);
        else if (child.nodeType === 1 && !child.matches('.en, .src, button')) walk(child);
      }
    };
    walk(block);
    const range = doc.createRange();
    for (const node of nodes) {
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        if (x >= r.left - 3 && x <= r.right + 3 && y >= r.top - 3 && y <= r.bottom + 3) {
          const text = nodes.map((n) => n.nodeValue).join('').trim();
          return text ? { text, reading: '', id: `s${text}`, control: false } : null;
        }
      }
    }
  }
  return null;
}
/** What the sky shows under a point of the page (CSS px), as the engine would pick it there: a finger is given the
 * engine's wider reach (14 px; a mouse or a pen 5). A sentence caption under an opened word is the ear's own. */
function wordAt(sky, x, y, pointer) {
  if (sky && typeof sky.textAt === 'function') {   // the Kyoto street: its engine says what stands under the point
    const h = sky.S && sky.S.ready ? sky.textAt(x, y) : null;
    return h ? { text: h.text, reading: sayable(h.reading), id: `y${h.kind}${h.text}` } : null;
  }
  const W = sky && sky.W;
  if (!W || !W.ready || !sky.wrap || !sky.S || !sky.S.view) return null;
  const sentence = sentenceAt(sky, x, y);
  if (sentence) return sentence;
  if (lifted && lifted.sky === sky && Math.abs(lifted.x - x) < 0.5 && Math.abs(lifted.y - y) < 0.5) return lifted.h ? said(sky, lifted.h) : null;
  const box = sky.wrap.getBoundingClientRect();
  const px = x - box.left, py = y - box.top, slop = pointer === 'touch' ? 14 : 5;
  const h = typeof W.pick === 'function' ? W.pick(px, py, slop) : enginePick(W, sky.S.view, W.hits, px, py, slop);
  return h ? said(sky, h) : null;
}
const earTakes = (event) => {
  try {
    return !!(window.__BUNKI_EAR && window.__BUNKI_EAR.takes(event));
  } catch {
    return false;
  }
};
/** The sky acts on a lifted finger through W.web.tap (sky-world.js onUp, after its own pointer bookkeeping, with the
 * engine's own pick h): the ear is asked there, about that pick, so the engine's state is left as after any tap and
 * only the word's opening is the ear's to withhold. onUp returns before the tap for a drag and for a touch on the ring
 * seen from above: the ear is not asked there. onUp runs on pointercancel too (a touch the browser cancelled), so the
 * ear is asked on both: armed, a cancelled touch on a word opens nothing (and, no tap made, speaks nothing). The ear is
 * asked on empty sky as well, so the click that follows a lift meets the same pick, word or nothing, though the field
 * drifts between the two (ear.mjs takes). The sky's own keyboard and screen-reader buttons call W.web.tap with no
 * event: those are never the ear's. */
function askEarFirst(sky) {
  const web = sky && sky.W && sky.W.web;
  if (!web || typeof web.tap !== 'function') return;
  const tap = web.tap;
  web.tap = (h, event) => {
    if (event && (event.type === 'pointerup' || event.type === 'pointercancel')) {
      lifted = { sky, x: event.clientX, y: event.clientY, h: h || null };
      let mine = false;
      try {
        mine = earTakes(event);
      } finally {
        lifted = null;
      }
      if (mine) return;
    }
    return tap(h, event);
  };
}

let api = null, streetWord = null;
// One subscription for the lifetime of the host. A slow load, a language
// change or a return from Kyoto reads the same live selection on mount.
const study = { control: learningLevel, projectSky, projectWall, kanaBands, gradeOpenings, levelCode };
// A lost canvas must not interrupt a level change in another room.
function retune(surface, state) {
  if (!surface) return;
  try { surface.setLearningLevel?.(state); }
  catch { console.warn('Bunki could not retune a sky surface.'); }
}
learningLevel.subscribe(state => {
  retune(api, state);
  retune(api?.wall, state);
  try { streetWord?.update(); }
  catch { console.warn('Bunki could not refresh the street word.'); }
});
let host = null;
const visits = visitExchange(learningLevel, () => door()?.holdSkyVisit?.());
window.addEventListener('pagehide', visits.clear);
function resumeSky(mine) {
  if (mine !== api || gaveBack) return;
  if (covered() || document.hidden) { visits.clear(); return; }
  visits.arrive(standing, mine);
}
let lang = null;
let dataUrl = null;
let contextUrl = null;
let starsUrl = null;
let kanaUrl = null;
let wallUrl = null;
let gaveBack = false;
/** which first screen stands now: '' before the first, then 'kyoto' or one of the star skies */
let standing = '';

/** The optional night chart, once the star sky owns the screen; if it does not arrive or fails, the sky goes on. */
async function mountChart(instance) {
  const S = instance && instance.S;
  if (!instance?.ok || !S || S.dead || instance !== api || standing !== 'star7') return undefined;
  return import(here('star7/night-chart.mjs')).then(
    (chart) => {
      if (instance !== api || standing !== 'star7') return;
      try {
        chart.installNightChart(instance);
      } catch {
        /* optional */
      }
    },
    () => {},
  );
}

/* THE OLD SCREEN SLEEPS UNDER THE SKY (27 Nov 2026).
 * The old first screen stays in the page under the sky, and until now it also stayed RUNNING there, unseen: in every frame it wrote a
 * style on each of its words (about 4,500 writes a second), and it measured its words and the learner's own stars again and again (in
 * John's Chrome their hidden flag flipped 72 times a second). Every one of those changes woke the app's own watchers of the page, and
 * four times a second the browser laid his whole page out twice, about 20 ms each: a freeze of 40 to 50 ms every quarter second under
 * his fingers, in every recording of his hand that day. A test browser holds no study record and showed nothing. Its script time
 * under the sky was six times the sky's own.
 *   So while the sky stands, the old screen is put to sleep with its own switch (hide), and the layer both live in is kept as the
 * app left it (active, not inert), because the sky is inside it. It is woken with its own switch (show) whenever something of it is
 * wanted: when the app shows the first screen again (the app's call to show passes through here, so a changed study record is read
 * and its words are redrawn), and when the level control is used (it decides which words are the learner's own). After a little
 * while awake it sleeps again. If the sky stands down, the old screen is given back awake and this is undone. */
const OLD_SETTLE_MS = 6000, OLD_WAKE_MS = 1600, OLD_LEVEL_MS = 4000, OLD_STILL_MS = 900;
let oldShow = null, oldUntil = 0, oldTimer = 0, oldSettleTimer = 0;
const oldSettleStop = () => { clearTimeout(oldSettleTimer); oldSettleTimer = 0; };
const skyStands = () => !gaveBack && document.documentElement.getAttribute('data-bunki-sky') === '1';
function oldSleep() {
  const D = window.__DRIFT__, layer = document.getElementById('drift-layer');
  if (!D || !layer || !skyStands()) return;
  const left = oldUntil - performance.now();
  if (left > 0) { clearTimeout(oldTimer); oldTimer = setTimeout(oldSleep, left + 20); return; }
  oldSettleStop();   // (the time is up, by whichever clock: the early sleep's poll is done)
  if (!layer.classList.contains('active') || layer.inert) return;   // the app itself has put the first screen away: nothing here to keep
  const prevFocus = document.activeElement;
  const keepFocus = prevFocus && layer.contains(prevFocus) && typeof prevFocus.focus === 'function';
  D.hide();
  layer.inert = false; layer.classList.add('active');
  if (keepFocus && document.activeElement !== prevFocus) {
    try { prevFocus.focus({ preventScroll: true }); } catch { /* ignore */ }
  }
}
function oldWake(ms) {
  const D = window.__DRIFT__;
  if (!D || !oldShow || !skyStands()) return;
  oldSettleStop();   // (a wake that was asked for keeps its own time: see oldSettle)
  oldUntil = Math.max(oldUntil, performance.now() + ms);
  const layer = document.getElementById('drift-layer');
  if (layer && layer.classList.contains('active') && !layer.inert && !document.hidden) oldShow.call(D);
  clearTimeout(oldTimer); oldTimer = setTimeout(oldSleep, ms + 20);
}
function oldRest() {
  const D = window.__DRIFT__, layer = document.getElementById('drift-layer');
  if (!D || !layer || oldShow || typeof D.show !== 'function' || typeof D.hide !== 'function') return;
  oldShow = D.show;
  D.show = function () {
    const r = oldShow.apply(this, arguments);
    if (skyStands()) { oldSettleStop(); oldUntil = Math.max(oldUntil, performance.now() + OLD_WAKE_MS); clearTimeout(oldTimer); oldTimer = setTimeout(oldSleep, OLD_WAKE_MS + 20); }
    return r;
  };
  const lvl = document.getElementById('lvl');
  if (lvl) for (const type of ['pointerdown', 'keydown', 'click']) lvl.addEventListener(type, () => oldWake(OLD_LEVEL_MS), true);
  oldUntil = performance.now() + OLD_SETTLE_MS; oldTimer = setTimeout(oldSleep, OLD_SETTLE_MS + 20);
  oldSettle(oldUntil);
}
/* (level-up, 28 Nov 2026) NO LONGER AWAKE THAN ITS WORDS NEED. After every load the old screen was left awake six seconds so that the sky could read the learner's own words
 * from it. Measured in a test browser with a record like a learner's (universe-level-up/tools/arrival-check.mjs, four runs on the builds 023ae77f8 and 587349f76): the record
 * is read before the sky stands, the old screen then changes its words once (its tideChange: the old words are marked as leaving and taken out 900 ms later, the new ones
 * come 300 ms after it begins; done 0.6 to 0.8 s after the sky stands), and for the 5.6 s after that it changes the page 4,500 to 5,000 times a second for nothing (the
 * brief's first small fault: "the first eight seconds after a reload still stutter").
 *   So the old screen sleeps as soon as that change of words is DONE, which is read from the page and not guessed from a clock alone: the layer says the learner's record is
 * in (recordState "active", set in the same step that begins the change of words); no word of it is still leaving (a leaving word has pointer-events off until it is taken
 * out); there are words; and the list has stood still for OLD_STILL_MS, counted only while the page is in view (a hidden page draws nothing, so nothing there is "still").
 * Its words stay in the page as text (see ownWords), so the sky reads them asleep as awake.
 *   What keeps the six seconds as before: the record never comes in; words keep leaving or changing; the page is hidden; or a wake is asked for meanwhile (the level control,
 * the app's own show): that wake has its own time, and this early sleep is then off for good (oldSettleStop in oldWake and in the wrapper of show). The poll has its own
 * timer, ends at the six seconds' own deadline, and is cleared when the old screen is given back. (The first form of this, commit 1b932f858, could cut such a wake short and
 * could not tell a finished change of words from a stalled one: found by a reader of another model family, universe-level-up/study/1b932f858/review/codex.md.) */
function oldSettle(until) {
  const layer = document.getElementById('drift-layer'); if (!layer) return;
  let sig = null, still = performance.now(), active = 0;
  const tick = () => {
    oldSettleTimer = 0;
    if (!oldShow || !skyStands() || oldUntil !== until || document.getElementById('drift-layer') !== layer) return;   // given back, the deadline is no longer the load's own, or the layer is another element: the six seconds' timer stays
    const now = performance.now(); if (now >= until) return;      // the six seconds' own timer has it from here
    if (document.hidden || (oldSettle.hidAt && oldSettle.hidAt > still)) { still = now; active = 0; oldSettle.hidAt = 0; }
    if (!document.hidden) {
      const words = document.querySelectorAll('#drift-layer #sky > .word'); let s2 = '', leaving = 0;
      for (const e of words) { if (e.style.pointerEvents === 'none') leaving += 1; const b = e.querySelector('.base'); s2 += (b ? b.textContent : '').trim() + '|'; }
      if (s2 !== sig) { sig = s2; still = now; }
      if (layer.dataset.recordState === 'active') { if (!active) active = now; } else active = 0;
      if (active && !leaving && words.length > 8 && now - active >= OLD_STILL_MS && now - still >= OLD_STILL_MS && layer.classList.contains('active') && !layer.inert) { oldUntil = now; clearTimeout(oldTimer); oldSleep(); return; }
    }
    oldSettleTimer = setTimeout(tick, 120);
  };
  if (!oldSettle.seen) { oldSettle.seen = true; document.addEventListener('visibilitychange', () => { oldSettle.hidAt = performance.now(); }); }   // (a page that was out of view between two looks: the stillness is counted again from its return)
  oldSettleStop(); oldSettleTimer = setTimeout(tick, 120);
}
function oldGiveBack() {
  clearTimeout(oldTimer); oldSettleStop();
  const D = window.__DRIFT__, layer = document.getElementById('drift-layer');
  if (!D || !oldShow) return;
  const show = oldShow; D.show = show; oldShow = null;
  if (layer && layer.classList.contains('active') && !layer.inert && !document.hidden) show.call(D);
}

/** His choice between the star sky and the Kyoto street holds for this visit; a fresh opening begins in the star sky. */
const VISIT_KEY = 'bunki-live:first-screen';
const visitChoice = () => { try { return sessionStorage.getItem(VISIT_KEY); } catch { return null; } };
const keepVisitChoice = (value) => { try { sessionStorage.setItem(VISIT_KEY, value); } catch { /* this page only */ } };

/** Which first screen to load. A person's default is the star sky ('star7', held over Kyoto by unanimous Q03 decision
 * until Kyoto clears ordinary entry and motion); the Kyoto street is one tap away (#bunki-sky-switch) and falls back to
 * the star sky whenever the street cannot come up.
 * The star sky is the seventh engine (since 27 November 2026): Star Sky 6's own
 * renderer and web (star6/sky.js, star6/sky-web.js) and its own stars and masks, with star7/sky-world.js in place
 * of Star Sky 6's world (the families stand at real depths, the hand carries the sky exactly, a kanji brought near
 * is framed and can be entered) and star7/wall.js beside it (the wall of every kanji as a view of its own).
 * A saved link to an earlier sky goes to the current universe. The host of
 * the standalone One canvas can still request it explicitly in its document.
 * A URL or a browser automation preference cannot swap out the renderer. */
function engineChoice() {
  const asked = (new URLSearchParams(location.search).get('skydir') || '').trim();
  if (asked === 'kyoto') return 'kyoto';
  if (asked === 'one' && document.documentElement.dataset.bunkiSkyEngine === 'one') return 'one';
  if (['sky', 'v3', 'sky-star6', 'star6', 'one', 'sky-star7', 'star7'].includes(asked)) return 'star7';
  return visitChoice() === 'kyoto' ? 'kyoto' : 'star7';
}

/** Renderers that draw in software: Chromium's SwiftShader, Mesa's llvmpipe, softpipe and lavapipe, Windows' basic
 * render driver. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render driver/iu;
/** '' where the sky can be drawn on a graphics card, else why not: 'software drawing' or 'no webgl2'. The engine asks
 * for its context with failIfMajorPerformanceCaveat, but headless Chromium, drawing in SwiftShader by default, is given
 * one all the same (measured 2026-11-11, Chromium 153 on macOS; only --use-gl=swiftshader is refused), so the
 * renderer's own name is read too. A plain request tells software from no WebGL2 at all. */
function drawingRefused() {
  const ask = (attributes) => {
    try {
      return document.createElement('canvas').getContext('webgl2', attributes);
    } catch {
      return null;
    }
  };
  const fast = ask({ failIfMajorPerformanceCaveat: true });
  const gl = fast || ask();
  if (!gl) return 'no webgl2';
  try {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    status.renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
  } catch {
    /* a renderer that will not say its name is taken at its word */
  }
  return !fast || SOFTWARE.test(status.renderer || '') ? 'software drawing' : '';
}
/** The engine says only 'no webgl2' when it is given no context; say which. */
function failure(err) {
  const said = String((err && err.message) || err);
  return said === 'no webgl2' ? drawingRefused() || said : said;
}

/** anything wrong with the new sky: the old first screen comes back, whole */
function giveBack(err) {
  if (gaveBack) return;
  visits.clear();
  streetWord?.destroy();
  streetWord = null;
  gaveBack = true;
  dropJoined();
  const reason = failure(err);
  try {
    console.error('SKY gave the first screen back', err);
    document.documentElement.removeAttribute('data-bunki-sky');
    document.documentElement.removeAttribute('data-bunki-street');
    oldGiveBack();
    if (api && api.destroy) api.destroy();
    if (host) host.remove();
    if (switchEl) switchEl.remove();
  } catch {
    /* nothing more to undo */
  }
  host = null;
  api = null;
  window.__SKY__ = null;
  settle('gave-back', reason);
  // The corridor owns the nonmodal chart, its destinations and the way out.
  if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function')
    window.dispatchEvent(new CustomEvent('bunki:still-sky'));
}

function makeHost(layer) {
  if (!host) {
    host = document.createElement('div');
    host.id = 'bunki-sky';
    host.earWordAt = (x, y, options) => wordAt(api, x, y, options && options.pointer);
    // the switch is kept between grounds, so a new ground goes in ahead of it: the foot rule's
    // `#bunki-sky:has(...) ~ #bunki-sky-switch` counts on that order (a layer with no insertBefore still appends)
    if (switchEl && switchEl.parentNode === layer && typeof layer.insertBefore === 'function') layer.insertBefore(host, switchEl);
    else layer.appendChild(host);
    // the sky keeps its own touches: the old layer underneath never sees them
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'click', 'dblclick', 'wheel', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'contextmenu'])
      host.addEventListener(type, (e) => e.stopPropagation());
  }
  if (!document.getElementById('bunki-sky-style')) {
    const style = document.createElement('style');
    style.id = 'bunki-sky-style';
    style.textContent =
      'html[data-bunki-sky="1"] #drift-layer > :not(#bunki-sky):not(#lvl):not(#bunki-sky-switch){visibility:hidden!important;pointer-events:none!important}#bunki-sky{position:absolute;inset:0;z-index:5}' +
      /* The old screen's words stay in the page (they are read as text, see ownWords) but are taken out of layout: its own loop goes on under the sky, writes a style on every
       * word in every frame and, four times a second, measures every word and every one of the learner's own stars. Merely unseen, that made the browser lay the whole page out
       * twice in one frame every 250 ms: 22 ms and 21 ms, a freeze of 50 ms four times a second in a browser that holds a real study record (the browser's own account of its
       * long frames, from John's Chrome on 27 Nov, 18:07 JST: drift-layer.js frame, then sky.js frame or the tab bar's measuring). A test browser has no record and never showed it. */
      'html[data-bunki-sky="1"] #drift-layer > #sky{display:none!important}' +
      /* The rail stays in front of the new sky and controls discovery. */
      'html[data-bunki-sky="1"] #drift-layer > #lvl{z-index:6}' +
      '#bunki-street-still{position:absolute;inset:0;z-index:2;background:#04070f center/auto 100% no-repeat;pointer-events:none;transition:opacity .4s}#bunki-street-still.gone{opacity:0}' +
      /* the front door's little band of city roofs belongs to the old screen's plain sky; over a real street it is a second city */
      'html[data-bunki-street="1"] #door-paper .door-city{display:none!important}' +
      '#bunki-sky .bunki-kyoto-wrap :is(#city-nav-dock,#city-word) .bunki-level-word{color:var(--gold-bright);font-size:max(18px,1rem);min-height:44px;white-space:normal;max-width:100%}' +
      '#bunki-sky .bunki-kyoto-wrap :is(#city-nav-dock,#city-word) .bunki-level-word[hidden]{display:none}' +
      /* the way between the street and the star sky */
      '#bunki-sky-switch{position:absolute;right:72px;bottom:calc(var(--nav-clearance,64px) + 14px);z-index:60;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:6px 14px 6px 10px;border:1px solid rgba(240,213,141,.42);border-radius:22px;background:rgba(6,12,26,.78);color:#f3ead2;font:600 13px/1.2 "Noto Sans JP",system-ui,sans-serif;cursor:pointer}' +
      'html:not([data-bunki-street]) #bunki-sky-switch[lang="ja"] span{font-size:max(18px,.8125rem)}' +
      '#bunki-sky-switch b{font:500 20px/1 "Shippori Mincho B1","Hiragino Mincho ProN",serif;color:#f0d58d}' +
      '#bunki-sky-switch:hover{border-color:#f0d58d}#bunki-sky-switch:focus-visible{outline:2px solid #f0d58d;outline-offset:2px}#bunki-sky-switch:disabled{opacity:.5}' +
      /* The stars share this clearance with the hint, pager and inlay inside the shadow root.
       * Keep the switch under the 240px limit of clear() and out of the lowest 60px on phones. */
      'html:not([data-bunki-street]) #bunki-sky-switch{box-sizing:border-box;max-width:236px;font-size:max(13px,.8125rem);padding-block:4px}' +
      '@media (max-width:820px){html:not([data-bunki-street]) #bunki-sky-switch{bottom:calc(var(--nav-clearance,64px) + 66px);max-width:min(236px,100% - 86px)}}' +
      '@media (max-width:820px) and (max-height:860px){html:not([data-bunki-street]) #bunki-sky-switch{left:auto;right:calc(74px + env(safe-area-inset-right,0px));max-width:min(236px,100% - 136px - env(safe-area-inset-right,0px));padding-inline:5px;gap:4px}}' +
      '@media (max-width:364px) and (max-height:860px){html:not([data-bunki-street]) #bunki-sky-switch b{display:none}}' +
      /* on a phone the street's place bar takes the whole foot: the switch stands above it */
      '@media (max-width:820px){#bunki-sky-switch{right:auto;left:10px;bottom:calc(var(--nav-clearance,64px) + 72px)}' +
      '@media (max-height:620px){html[data-bunki-street] #bunki-sky-switch{left:64px;max-width:calc(100% - 78px)}}' +
      /* up in its sky, and inside a family or a kanji, that bar is gone and the switch stands at the foot */
      '#bunki-sky:has(.bunki-kyoto-wrap:is([data-tier="sky"],[data-at="family"],[data-at="world"])) ~ #bunki-sky-switch{bottom:calc(var(--nav-clearance,64px) + 8px)}}';
    document.head.appendChild(style);
  }
  document.documentElement.setAttribute('data-bunki-sky', '1');
}
/** Each first screen gets a ground of its own: a star sky draws in a shadow root, and an element that has one shows
 * nothing else put into it, the street's picture and panels included. */
function clearHost() {
  if (host) host.remove();
  host = null;
}

function start() {
  const layer = document.getElementById('drift-layer');
  const street = standing === 'kyoto';
  const engine = street ? kyotoEngine : window.BunkiSky;
  if (gaveBack || !layer || !engine) return;
  makeHost(layer);
  if (street) document.documentElement.setAttribute('data-bunki-street', '1');
  else document.documentElement.removeAttribute('data-bunki-street');
  if (api) api.destroy();
  lang = langOf();
  // A dialog hides the tabs for a few frames. Taking that as a new
  // horizon moves the target under the reader's hand during a colour
  // change. Only a visible bar can replace the last measured inset.
  let dock = 0;
  api = engine.mount(host, {
    ...(standing === 'star7' ? {
      study, onUniverseReady: resumeSky,
      loadBrush: () => import(here('star7/brush-cuts.mjs')).then(m => m.skyBrush()),
    } : {}),
    ...(street ? kyotoOptions() : {}),
    look: lookOf(),
    lang,
    dataUrl,
    ...(starsUrl ? { starsUrl } : {}),
    ...(kanaUrl ? { kanaUrl } : {}),
    ...(wallUrl ? { wallUrl } : {}),
    ...readingOptions(standing),
    front: ownWords(),
    paused: covered,
    onFail: street ? toStars : giveBack,
    paper,
    /* how much of the bottom of the sky the app's tab bar covers, so nothing of the sky stands under it */
    foot: () => {
      const tabs = document.querySelector('.primary-tabs');
      if (!host) return 0;
      const bar = tabs?.getBoundingClientRect();
      if (!bar?.height) {
        if (!document.body.classList.contains('has-primary-tabs')) dock = 0;
        return dock;
      }
      const box = host.getBoundingClientRect();
      dock = Math.max(0, Math.min(bar.height, box.bottom - bar.top));
      return dock;
    },
    /* the app's own buttons that lie over the sky, as boxes in the sky's own coordinates: no word prints under them
     * (the prototype's 試 and the design layer's 深 are not in every build: what is not there is skipped) */
    clear: () => {
      if (!host) return [];
      const box = host.getBoundingClientRect();
      const out = [];
      for (const sel of OVER_SKY) {
        const e = document.querySelector(sel);
        if (!e || !e.getClientRects().length) continue;
        const q = e.getBoundingClientRect();
        // (a wide box is an open search field, not a button; the way to the street is a button with words on it)
        if (q.width > 0 && q.width < (sel === '#bunki-sky-switch' ? 240 : 120) && q.bottom > box.top && q.top < box.bottom)
          out.push([q.left - box.left, q.top - box.top, q.width, q.height]);
      }
      if (standing === 'star7') {
        const intro = document.querySelector('#bunki-prototype-root .pl-intro:not([hidden])');
        if (intro?.getClientRects().length) {
          const q = intro.getBoundingClientRect();
          const left = Math.max(box.left, q.left), right = Math.min(box.right, q.right);
          if (right > left && q.bottom > box.top && q.top < box.bottom)
            out.push([left - box.left, q.top - box.top, right - left, q.height]);
        }
      }
      // Reserve the hot width even at rest. A label beside the thumb
      // must not disappear under a finger when the rail wakes.
      const rail = document.getElementById('lvl');
      if (rail?.getClientRects().length) {
        const r = rail.getBoundingClientRect();
        // #lvl::before extends the drag target above and below the track.
        const reach = 20;
        out.push([r.left - box.left, r.top - box.top - reach, Math.max(56,r.width), r.height + 2*reach]);
      }
      return out;
    },
    source: standing === 'star7' ? (request,active) => {
      const owner = api;
      const visible = () => !!owner?.ok && api === owner && !gaveBack && !covered() && active();
      return visible() ? door()?.source?.(request,visible) : null;
    } : undefined,
    primaryReading: key => door()?.primaryReading?.(key) || '',
    canOpen: (t) => {
      const d = door();
      return !!d && d.has(t.kind, t.kind === 'word' ? t.word : t.char, t.reading);
    },
    // The renderer calls this returned function only once the caption
    // itself is visible. Hidden or retired views must never paint a late
    // answer. A temporarily covered caption can try again after Back.
    caption: (slot, word, reading, active, ready) => {
      const owner = api;
      const visible = () => owner === api && !gaveBack && slot.isConnected && active() && !covered();
      let pending = false, settled = false;
      function finish(value) {
        pending = false;
        if (!visible() || value === false) return;
        settled = true;
        slot.textContent = typeof value === 'string' ? value : '';
        ready?.();
      }
      return () => {
        if (settled || pending || !visible()) return;
        pending = true;
        try {
          const answer = door()?.gloss?.(word, reading, visible);
          if (typeof answer?.then === 'function') answer.then(finish, () => finish(''));
          else finish(answer);
        } catch { finish(''); }
      };
    },
    onOpen: (t) => {
      const d = door();
      if (!d) return;
      const key = t.kind === 'word' ? t.word : t.char;
      if (!d.has(t.kind, key, t.reading)) return;
      if (t.kind === 'word') {
        const owner = api;
        return d.open('word', key, t.reading, () => owner === api && !gaveBack && !covered() &&
          (!t.current || t.current()));
      }
      const opened = (sky) => { if (t.dive) Object.assign(dive, { open: true, out: 0, deeper: 0, char: t.char, scale: 1, at: performance.now(), last: 0, rested: false, sky, next: !!t.next }); };
      if (t.dive && t.kind === 'kanji' && t.next && !calm()) veilOpen(() => d.open(t.kind, key), t, opened);   /* (level-up: see veilOpen) */
      else { d.open(t.kind, key); opened(null); }
    },
  });
  if (api) {
    const engineSetPaused = typeof api.setPaused === 'function' ? api.setPaused.bind(api) : null;
    api.setPaused = (on) => {
      externalPaused = !!on;
      if (engineSetPaused) engineSetPaused(covered());
    };
    if (engineSetPaused && covered()) engineSetPaused(true);
  }
  window.__SKY__ = api;
  mountChart(api);
  askEarFirst(api);
  sayGround();
  if (api && api.ok && !street) settle('mounted');   // (the street says so itself, once it is drawn: mountStreet)
}

function watch() {
  const sky = document.querySelector('#drift-layer #sky');
  let timer = 0;
  let last = null;
  if (sky)
    new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const own = ownWords();
        const sig = JSON.stringify(own);
        if (api && api.setFront && sig !== last) {
          last = sig;
          api.setFront(own);
        }
      }, 900);
    }).observe(sky, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-encounter'] });
  new MutationObserver((records) => {
    const themeChanged = records.some((r) => r.attributeName === 'data-theme');
    if (themeChanged) {
      if (api && api.ok) api.setLook(lookOf());
      sayGround();
    }
    if (api && api.ok && typeof api.setPaused === 'function') api.setPaused(externalPaused);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-poster-open', 'data-lens-open'] });
  new MutationObserver(() => {
    if (!api || langOf() === lang) return;
    if (typeof api.setLang === 'function') { lang = langOf(); api.setLang(lang); } else start();
    streetWord?.update();
    drawSwitch();
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
}

/** The sky draws its own ground on the graphics card: the app's marks over it (the 耳 beside the gate) take their colours
 * from the ground they really stand on (modules/ear.mjs groundOf), so the host says what that ground is: the deep sky of
 * the chosen look, as the engine sets it on its wrap (sky.js setLook: --sky-deep). */
function sayGround() {
  const deep = host && api && api.wrap ? api.wrap.style.getPropertyValue('--sky-deep').trim() : '';
  if (deep) host.style.setProperty('--voice-ground', deep);
}

const loaded = new Map();
/** A classic script of one of the skies, run once however often he goes between the street and the star sky. */
function load(src) {
  if (!loaded.has(src)) loaded.set(src, loadScript(src).catch((err) => { loaded.delete(src); throw err; }));
  return loaded.get(src);
}
function loadScript(src) {
  return new Promise((done, fail) => {
    const s = document.createElement('script');
    s.src = here(src);
    s.onload = done;
    s.onerror = () => fail(new Error(`sky: ${src} did not load`));
    document.head.appendChild(s);
  });
}
async function json(path, signal) {
  let response;
  try {
    response = await fetch(here(path), { signal });
  } catch (err) {
    throw new Error(`sky: ${path} did not arrive (${(err && err.message) || err})`);
  }
  if (!response.ok) throw new Error(`sky: ${path} answered ${response.status}`);
  return response.json();
}

const CONTEXT = ['share_alike', 'proprietary_safe', 'original'].map(
  (pool) => `../data/${pool}/sky-context.json`,
);

/** The moment the sky would mount: another sky in the page wins, and a browser that draws only in software keeps the
 * old screen; otherwise the sky can open as soon as its engine and two main data files are here.
 * Context is joined separately. (Until version 3 a window under 720 px kept the old screen too: the engine now lays an opened
 * word out for a phone, proved in WebKit at 390 x 844 by tools/sky-first-screen.test.mjs.) */
async function mountOnce() {
  if (window.__bunkiSkyMount || document.querySelector('script[src*="/design/sky/"]'))
    return settle('stood-down', 'another sky is mounting');
  window.__bunkiSkyMount = 'app';
  const kind = engineChoice();
  return kind === 'kyoto' ? mountStreet() : mountStars(kind);
}

/** No wait for a file is without an end: a request that hangs is a failure like any other, and the next screen down comes up. */
const FILES_WAIT_MS = 12000;
function inTime(work, what, ms = FILES_WAIT_MS) {
  let timer = 0;
  const late = new Promise((_, fail) => { timer = setTimeout(() => fail(new Error(`${what} took longer than ${ms / 1000} seconds`)), ms); });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** Context is optional for first light. A six-second clock bounds only a
 * legacy reader's wait. Keep the actual join while a live sky can use it. */
let joined = null;
let releaseReader = null;
function dropJoined() {
  const run = joined;
  joined = null;
  releaseReader?.();
  run?.abort.abort();
  for (const url of [contextUrl, dataUrl]) if (url) URL.revokeObjectURL(url);
  contextUrl = dataUrl = null;
}
window.addEventListener('pagehide', event => { if (!event.persisted) dropJoined(); });

function contextBlob(run) {
  if (joined !== run || gaveBack || !run.value) return undefined;
  return contextUrl ||= skyBlob(run.value);
}
function skyBlob(value) {
  return URL.createObjectURL(new Blob([JSON.stringify(value)], { type: 'application/json' }));
}

// The context belongs to the catalogue. The obligation to deliver it belongs
// to just one mount, even while a user switches back and forth before arrival.
function readingOptions(kind) {
  releaseReader?.();
  const run = joined;
  if (!run) return {};
  if (kind !== 'star7' && kind !== 'kyoto') return { contextUrl: contextBlob(run) };
  const detached = new Promise(done => {
    releaseReader = () => { releaseReader = null; done(null); };
  });
  const owner = releaseReader;
  const current = () => releaseReader === owner && joined === run && !gaveBack ? run.value || null : null;
  const ready = Promise.race([run.context, detached]);
  if (kind === 'kyoto') {
    // Kyoto already accepts the joined rows. Keep them by reference so a
    // second blob fetch cannot silently discard an otherwise complete join.
    return { contextNow: current, contextReady: ready.then(current) };
  }
  return { contextReady: ready.then(() => current() ? contextBlob(run) : null).catch(() => null) };
}

function requestContext(run) {
  const hereNow = () => joined === run && !gaveBack;
  run.failed = false;
  status.context = 'loading';
  run.context = Promise.all([run.sky, ...CONTEXT.map(path => json(path, run.abort.signal))])
    .then(([sky, ...files]) => {
      if (!hereNow()) return null;
      run.value = joinSkyContext(sky, files);
      run.sky = null;
      status.context = 'joined';
      return run.value;
    }).catch(err => {
      if (!hereNow()) return null;
      // Do not cache a missing file as a successful, empty catalogue. Retry
      // only on the next deliberate mount, never in a background loop.
      run.failed = true;
      status.context = `left out: ${(err && err.message) || err}`;
      console.warn('SKY stands without its context', err);
      return null;
    });
  const job = run.context;
  run.wait = inTime(job, 'the context files', 6000).catch(err => {
    if (hereNow() && run.context === job && !run.value && !run.failed)
      status.context = `pending: ${err.message}`;
    return null;
  });
}

function joinedData(coreOnly = false) {
  const run = joined ||= { abort: new AbortController() };
  if (!run.core) {
    run.sky = json('../data/share_alike/sky.json', run.abort.signal);
    requestContext(run);
    run.core = Promise.all([run.sky, json('../data/proprietary_safe/sky-sem.json', run.abort.signal)])
      .then(([sky, sem]) => {
        if (joined !== run || gaveBack) return;
        run.words = sky.words;
        dataUrl = skyBlob(joinSkyData(sky, sem));
      }).catch(err => {
        if (joined === run) dropJoined();
        throw err;
      });
  } else if (run.failed) requestContext(run);
  return coreOnly ? run.core : run.core.then(() => run.wait);
}

/** What the page under the first screen needs once, whichever of the two stands first. */
let settledIn = false;
function settleIn() {
  if (settledIn || gaveBack) return;
  settledIn = true;
  watch();
  oldRest();
}

/* ---- the Kyoto street ---- */
let kyotoEngine = null;
let streetRun = 0;
const STREET_WAIT_MS = 15000;   // from its files to its first drawn view
const kyotoOptions = () => ({
  playSkyRecording(request) {
    if (standing !== 'kyoto' || !api?.ok || covered() || !host?.contains(request?.button) ||
        !api.wrap?.contains(request.button)) return null;
    return door()?.playSkyRecording?.(request) || null;
  },
  assetsBaseUrl: here('kyoto/assets/'),
  radmaskUrl: here('star6/sky-radmask.json'),
  nearUrl: here('../data/share_alike/near.json'),
  ijiDokunUrl: here('../data/gov_cc_by/iji-dokun/in-the-sky.json'),
  strokesUrl: here('../data/share_alike/strokes.json'),
});
function styleSheet(path) {
  const href = here(path);
  const there = document.querySelector(`link[rel="stylesheet"][href="${href}"]`);
  if (there) return there.sheet ? Promise.resolve() : new Promise((done) => there.addEventListener('load', done, { once: true }));
  return new Promise((done, fail) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = done;
    link.onerror = () => { link.remove(); fail(new Error(`kyoto: ${path} did not load`)); };
    document.head.appendChild(link);
  });
}
/** While the street's files arrive its own picture stands there (street-still.webp: the same eye, the same lens), so the
 * first thing he sees is the street. Until that picture is here, and if it never is, the old first screen stays in sight. */
let still = null;
function showStill(run) {
  const picture = new Image();
  picture.onload = () => {
    const layer = document.getElementById('drift-layer');
    if (run !== streetRun || gaveBack || !layer || (api && api.S && api.S.ready)) return;
    makeHost(layer);
    dropStill();
    still = document.createElement('div');
    still.id = 'bunki-street-still';
    still.setAttribute('aria-hidden', 'true');
    still.style.backgroundImage = `url("${picture.src}")`;
    host.appendChild(still);
  };
  picture.src = here('street-still.webp');
}
function dropStill(gently = false) {
  const old = still;
  still = null;
  if (!old) return;
  if (!gently) { old.remove(); return; }
  old.classList.add('gone');
  setTimeout(() => old.remove(), 420);
}
/** Between two first screens the ground is never left empty: if the next one is not up shortly, the old words show. */
function neverEmpty() {
  setTimeout(() => { if (!api && !still) document.documentElement.removeAttribute('data-bunki-sky'); }, 700);
}

async function mountStreet() {
  const run = ++streetRun;
  // The departing stars are already gone. Let this street own even a failed
  // context probe so toStars can retry or restore the old screen and its menu.
  standing = 'kyoto';
  status.engine = 'kyoto';
  settle('loading');
  const refused = drawingRefused();
  if (refused) return toStars(new Error(refused));
  try {
    showStill(run);
    const [module] = await inTime(Promise.all([import(here('kyoto/kyoto.mjs')), styleSheet('kyoto/kyoto.css'), joinedData(true)]), 'the street’s files');
    if (run !== streetRun || gaveBack) return undefined;
    kyotoEngine = { mount: module.mountKyoto };
    starsUrl = here('star6/sky-stars.json');
    kanaUrl = here('star6/sky-kana.json');
    wallUrl = null;
    start();
    const mine = api;
    // The level may have been selected before Kyoto was loaded.
    retune(mine, learningLevel.state);
    const up = await Promise.race([mine.ready, new Promise((done) => setTimeout(() => done('late'), STREET_WAIT_MS))]);
    if (run !== streetRun || api !== mine) return undefined;   // (another first screen has taken its place meanwhile)
    if (up !== true) throw new Error(up === 'late' ? 'the street took too long to come up' : 'the street did not come up');
    resumeSky(mine);
    streetWord = streetDiscovery(mine, joined?.words, learningLevel, langOf,
      () => api === mine && standing === 'kyoto' && !covered());
    settle('mounted');
    requestAnimationFrame(() => requestAnimationFrame(() => dropStill(true)));
    drawSwitch();
    settleIn();
  } catch (err) {
    if (run === streetRun) return toStars(err);
  }
  return undefined;
}
/** The street cannot stand: the star sky comes up in its place. The learner is told nothing; the reason is kept. */
function toStars(err) {
  if (standing !== 'kyoto' && standing !== '') return undefined;
  streetRun += 1;
  if (!dataUrl) dropJoined();   // (its data never came: the star sky asks for it afresh and does not wait on a hung request)
  visits.clear();
  status.kyoto = String((err && err.message) || err);
  console.warn(`The Kyoto street stood down: ${status.kyoto}`);
  leaveStanding();
  return mountStars('star7');
}
function leaveStanding() {
  releaseReader?.();
  streetWord?.destroy();
  streetWord = null;
  try { if (api && api.destroy) api.destroy(); } catch { /* it was already down */ }
  api = null;
  window.__SKY__ = null;
  document.documentElement.removeAttribute('data-bunki-street');
  dropStill();
  clearHost();
  neverEmpty();
}

/* ---- the way between the two: one small control, at the same place on both ---- */
let switchEl = null;
function drawSwitch() {
  if (!host || gaveBack || (standing !== 'kyoto' && standing !== 'star7')) return;
  if (!switchEl) {
    switchEl = document.createElement('button');
    switchEl.type = 'button';
    switchEl.id = 'bunki-sky-switch';
    // (the old screen underneath hears the layer's touches: none of this button's reach it)
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click']) switchEl.addEventListener(type, (e) => e.stopPropagation());
    switchEl.addEventListener('click', () => switchTo(standing === 'kyoto' ? 'star7' : 'kyoto'));
  }
  if (switchEl.parentNode !== host.parentNode) host.parentNode.appendChild(switchEl);   // (beside the ground, not in it: see clearHost)
  const en = langOf() === 'en', street = standing === 'kyoto';
  switchEl.lang = en ? 'en' : 'ja';
  switchEl.innerHTML = street
    ? `<b aria-hidden="true">星</b><span>${en ? 'Star sky' : '星の空へ'}</span>`
    : `<b aria-hidden="true">京</b><span>${en ? 'Kyoto street' : '京都の通りへ'}</span>`;
  switchEl.setAttribute('aria-label', street ? (en ? 'Go to the star sky' : '星の空へ') : (en ? 'Go to the Kyoto street' : '京都の通りへ'));
}
let switching = false;
async function switchTo(kind) {
  if (switching || gaveBack || kind === standing) return;
  const fromSwitch = document.activeElement === switchEl;
  switching = true;
  switchEl.disabled = true;
  try {
    visits.leave(standing, api, kind);
    keepVisitChoice(kind === 'kyoto' ? 'kyoto' : 'stars');
    streetRun += 1;
    leaveStanding();
    if (kind === 'kyoto') await mountStreet(); else await mountStars('star7');
  } finally {
    switching = false;
    switchEl.disabled = false;
    if (fromSwitch && document.activeElement === document.body && !document.hidden && !covered() &&
        !document.querySelector('dialog[open], .nav-scrim, #sheet')) {
      const target = gaveBack ? document.getElementById('ginga-symbol') : switchEl;
      if (target?.isConnected && !target.closest('[inert], [hidden]')) target.focus({ preventScroll: true });
    }
  }
}

async function mountStars(engineKind) {
  const refused = drawingRefused();
  if (refused) return giveBack(new Error(refused));
  standing = engineKind;
  status.engine = engineKind;
  settle('loading');
  try {
    const engine = engineKind === 'one'
      ? import(here('one/one.mjs')).then((m) => { window.BunkiSky = { mount: m.mountOne }; })
      : load('star6/sky.js')
        .then(() => load('star7/sky-world.js'))
        .then(() => load('star6/sky-web.js'))
        .then(() => load('star7/wall.js'));
    await inTime(Promise.all([joinedData(engineKind === 'star7'), engine]), 'the star sky’s files');
    starsUrl = here('star6/sky-stars.json');
    kanaUrl = engineKind === 'star7' ? here('star6/sky-kana.json') : null;
    wallUrl = engineKind === 'star7' ? here('star7/wall.json') : null;
    start();
    drawSwitch();
    settleIn();
  } catch (err) {
    giveBack(err);
  }
  return undefined;
}

const off = offReason();
if (off) settle('off', off);
else {
  markStarEntry();
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    const ready = document.body.dataset.ready === '1' && document.getElementById('drift-layer');
    // Membership comes from the shared level. A new learner with no
    // judgments deserves the same first frame. Evidence can arrive later.
    if (ready) {
      clearInterval(wait);
      mountOnce();
    } else if (tries > 120) {
      clearInterval(wait);
      settle('off', 'no first screen');
    }
  }, 250);
}
