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
/** The new sky's door (night-door.mjs holds the one switch). `night` stays null where the build carries today's sky only. */
let night = null;
/** The street of such a build has pictures of its own: { wide, tall }, or {} where the build names none. */
let nightStreet = null;
const doorRead = import(here('night-door.mjs')).then(
  (door) => {
    night = door.nightPlan();
    if (night) nightStreet = night.street || {};
    return night ? door : null;
  },
  () => null,
);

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
/** the learner's own words, as the old first screen shows them: [word, fragile] */
function ownWords() {
  return Array.prototype.map
    .call(document.querySelectorAll('#drift-layer #sky > .word'), (e) => {
      const b = e.querySelector('.base');
      return [(b ? b.textContent : '').trim(), e.classList.contains('fragile') ? 1 : 0];
    })
    .filter((x) => x[0]);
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
const OVER_SKY = ['#ginga-symbol', '#ginga-search', '#ginga-theme-seal', '#live-depth-switch', '#prototype-open', '#bunki-sky-switch'];

let api = null;
let host = null;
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
 * while awake it sleeps again. If the sky stands down, the old screen is given back awake and this is undone.
 *   WHERE THE NEW SKY IS THE FIRST SCREEN the old one does not run at all (26 Dec 2026). It is held from the start (oldHold), before
 * the app first shows it: the app's call to show then only keeps the layer standing. It is awake for a press on the level control,
 * as long as the press lasts, and for a moment when the street is opened, whose signs carry its words. When the new sky cannot
 * stand it is let go (oldFree) and runs as it does under today's sky. */
const OLD_HAND_MS = 60, OLD_DRAG_MS = 20000, OLD_SIGNS_MS = 700;
const OLD_SETTLE_MS = 6000, OLD_WAKE_MS = 1600, OLD_LEVEL_MS = 4000, OLD_STILL_MS = 900;
let oldShow = null, oldHeld = false, oldUntil = 0, oldTimer = 0, oldSettleTimer = 0;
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
/** From here on the old screen's own switch passes through this file, and the level control wakes it. */
function oldWrap() {
  const D = window.__DRIFT__, layer = document.getElementById('drift-layer');
  if (!D || !layer || oldShow || typeof D.show !== 'function' || typeof D.hide !== 'function') return false;
  oldShow = D.show;
  D.show = function () {
    if (oldHeld) { layer.inert = false; layer.classList.add('active'); return undefined; }
    const r = oldShow.apply(this, arguments);
    if (skyStands()) { oldSettleStop(); oldUntil = Math.max(oldUntil, performance.now() + OLD_WAKE_MS); clearTimeout(oldTimer); oldTimer = setTimeout(oldSleep, OLD_WAKE_MS + 20); }
    return r;
  };
  const lvl = document.getElementById('lvl');
  if (lvl && !oldWrap.heard) {
    oldWrap.heard = true;
    const held = { pointerdown: OLD_DRAG_MS, keydown: OLD_HAND_MS, click: OLD_HAND_MS };
    for (const type of ['pointerdown', 'keydown', 'click']) lvl.addEventListener(type, () => oldWake(oldHeld ? held[type] : OLD_LEVEL_MS), true);
    // (the old screen takes the level when the finger leaves, by a listener of its own that was there first)
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => {
      if (!oldHeld || oldUntil <= performance.now()) return;
      oldUntil = performance.now() + OLD_HAND_MS; clearTimeout(oldTimer); oldTimer = setTimeout(oldSleep, OLD_HAND_MS + 20);
    }, true);
  }
  return true;
}
function oldRest() {
  if (!oldWrap()) return;
  oldUntil = performance.now() + OLD_SETTLE_MS; oldTimer = setTimeout(oldSleep, OLD_SETTLE_MS + 20);
  oldSettle(oldUntil);
}
/** The new sky is the first screen: the old one does not start, and one that has started sleeps. */
function oldHold() {
  oldWrap();
  if (!oldShow || oldHeld) return;
  oldHeld = true;
  clearTimeout(oldTimer); oldSettleStop(); oldUntil = 0;
  const layer = document.getElementById('drift-layer');
  if (!layer || !layer.classList.contains('active') || layer.inert) return;
  window.__DRIFT__.hide();
  layer.inert = false; layer.classList.add('active');
}
/** The new sky is out of this visit: the old screen runs again, as it does under today's sky. */
function oldFree() {
  if (!oldHeld) return;
  oldGiveBack();
  if (settledIn) oldRest();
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
  oldHeld = false;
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
 * ?skydir=kyoto and ?skydir=star7 ask for one of the two by name.
 * ?skydir=sky-star6|star6 is Star Sky 6 as it was, for comparing; ?skydir=sky|v3 is version 3. A driven browser
 * without ?skydir= keeps version 3, so existing checks meet the screen they were written for. */
function engineChoice() {
  const asked = (new URLSearchParams(location.search).get('skydir') || '').trim();
  if (asked === 'kyoto') return 'kyoto';
  if (asked === 'sky' || asked === 'v3') return 'v3';
  if (asked === 'sky-star7' || asked === 'star7') return 'star7';
  if (asked === 'sky-star6' || asked === 'star6') return 'star6';
  if (asked === 'one') return 'one';   /* (28 Nov: the bare core, sky/one, a body beside the others; only ever when asked for by name) */
  if (navigator.webdriver === true) return 'v3';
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
  gaveBack = true;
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
}

function makeHost(layer) {
  if (!host) {
    host = document.createElement('div');
    host.id = 'bunki-sky';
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
      /* the learner's level control stays, on top of the new sky; it decides which words are his own */
      'html[data-bunki-sky="1"] #drift-layer > #lvl{z-index:6}' +
      '#bunki-street-still{position:absolute;inset:0;z-index:2;background:#04070f center/auto 100% no-repeat;pointer-events:none;transition:opacity .4s}#bunki-street-still.gone{opacity:0}' +
      /* the front door's little band of city roofs belongs to the old screen's plain sky; over a real street it is a second city */
      'html[data-bunki-street="1"] #door-paper .door-city{display:none!important}' +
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
  undockSwitch();
  lang = langOf();
  api = engine.mount(host, {
    ...(street ? kyotoOptions() : {}),
    look: lookOf(),
    lang,
    dataUrl,
    ...(starsUrl ? { starsUrl } : {}),
    ...(kanaUrl ? { kanaUrl } : {}),
    ...(wallUrl ? { wallUrl } : {}),
    contextUrl: !joined?.context || standing !== 'star7' ? contextUrl || undefined : undefined,
    ...(standing === 'star7' && joined?.context ? { contextReady: joined.context } : {}),
    front: ownWords(),
    paused: covered,
    onFail: street ? toStars : giveBack,
    paper,
    /* how much of the bottom of the sky the app's tab bar covers, so nothing of the sky stands under it */
    foot: () => {
      const tabs = document.querySelector('.primary-tabs');
      if (!tabs || !host) return 0;
      const bar = tabs.getBoundingClientRect();
      const box = host.getBoundingClientRect();
      return bar.height > 0 && bar.top < box.bottom ? box.bottom - bar.top : 0;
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
      return out;
    },
    /* (21 Dec, the design lead's review of the deeper word view) while that view is open, the way to the street waits at
     * the one place the sky names, outside its reading ({ top, right } in the sky's own coordinates), and null puts it
     * back exactly where its own rules stand it. The answer is where it now stands, as a box like clear()'s. */
    dock: (place) => {
      if (!host || !switchEl || !switchEl.isConnected) return null;
      const st = switchEl.style;
      if (!place) {
        undockSwitch();
        return null;
      }
      const box = host.getBoundingClientRect(), frame = (switchEl.offsetParent || host.parentNode).getBoundingClientRect();
      st.top = Math.round(box.top - frame.top + place.top) + 'px';
      st.right = Math.round(frame.right - box.right + place.right) + 'px';
      st.bottom = 'auto';
      st.left = 'auto';
      switchEl.dataset.dock = 'deep';
      const q = switchEl.getBoundingClientRect();
      return [q.left - box.left, q.top - box.top, q.width, q.height];
    },
    /* the app's level rail, which stands over the sky's left edge: a box like clear()'s, or none */
    rails: () => {
      const rail = host && document.getElementById('lvl');
      if (!rail || !rail.getClientRects().length || getComputedStyle(rail).visibility === 'hidden') return [];
      const box = host.getBoundingClientRect(), q = rail.getBoundingClientRect();
      return q.width > 0 && q.width < 120 && q.bottom > box.top && q.top < box.bottom ? [[q.left - box.left, q.top - box.top, q.width, q.height]] : [];
    },
    canOpen: (t) => {
      const d = door();
      return !!d && d.has(t.kind, t.kind === 'word' ? t.word : t.char);
    },
    onOpen: (t) => {
      const d = door();
      if (!d) return;
      const key = t.kind === 'word' ? t.word : t.char;
      if (!d.has(t.kind, key)) return;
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
  sayGround();
  if (api && api.ok && !street) settle('mounted');   // (the street says so itself, once it is drawn: mountStreet)
}

function watch() {
  const sky = document.querySelector('#drift-layer #sky');
  let timer = 0;
  let last = '';
  if (sky)
    new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const own = ownWords();
        const sig = own.map((x) => x[0]).sort().join('|');
        if (api && api.setFront && own.length > 8 && sig !== last) {
          last = sig;
          api.setFront(own);
        }
      }, 900);
    }).observe(sky, { childList: true });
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
    drawSwitch();
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
}

/** The sky draws its own ground on the graphics card: the app's voice controls over it take their colours from
 * the ground they really stand on (modules/voice-tone.mjs groundOf), so the host says what that ground is: the deep sky of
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
async function json(path) {
  let response;
  try {
    // (what the page's first moment has already asked for is handed over once: the whole build's opening on the sky)
    response = (await window.__bunkiEarly?.(here(path))?.catch(() => null)) || (await fetch(here(path)));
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
 * old screen; otherwise the engine, both data files and the three context files are fetched, and the sky goes up only
 * once they are here. (Until version 3 a window under 720 px kept the old screen too: the engine now lays an opened
 * word out for a phone, proved in WebKit at 390 x 844 by tools/sky-first-screen.test.mjs.) */
async function mountOnce() {
  if (window.__bunkiSkyMount || document.querySelector('script[src*="/design/sky/"]')) {
    oldGiveBack();
    return settle('stood-down', 'another sky is mounting');
  }
  window.__bunkiSkyMount = 'app';
  await inTime(doorRead, 'the new sky’s door', 4000).catch(() => null);   // (a door that does not answer is a shut door: today's sky)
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

/** The data both first screens read, fetched and joined once. */
let joined = null;
function joinedData(coreOnly = false) {
  const run = joined ||= {};
  run.core ||= (async () => {
    const skyFile = json('../data/share_alike/sky.json');
    const blob = (value) =>
      URL.createObjectURL(new Blob([JSON.stringify(value)], { type: 'application/json' }));
    // Optional reading context may still arrive after the first real star.
    // Kyoto and earlier engines retain their full initial join.
    run.context = inTime(Promise.all([skyFile, ...CONTEXT.map(json)]), 'the context files', 6000)
      .then(([sky, ...files]) => {
        if (joined !== run || gaveBack) return null;
        contextUrl = blob(joinSkyContext(sky, files));
        status.context = 'joined';
        return contextUrl;
      }).catch((err) => {
        if (joined !== run || gaveBack) return null;
        status.context = `left out: ${(err && err.message) || err}`;
        console.warn('SKY stands without its context', err);
        return null;
      });
    const [sky, sem] = await Promise.all([skyFile, json('../data/proprietary_safe/sky-sem.json')]);
    if (joined === run && !gaveBack) dataUrl = blob(joinSkyData(sky, sem));
  })().catch((err) => {
    if (joined === run) { joined = null; contextUrl = null; }
    throw err;
  });
  return coreOnly ? run.core : run.core.then(() => run.context);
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
 * first thing he sees is the street. Until that picture is here, and if it never is, the old first screen stays in sight.
 * A build with the new sky has the new street: there its own opening picture stands (nightStreet), and before that, or
 * without one, the dark of the night. */
let still = null;
function showStill(run) {
  const lay = (src) => {
    const layer = document.getElementById('drift-layer');
    if (run !== streetRun || gaveBack || !layer || (api && api.S && api.S.ready)) return;
    makeHost(layer);
    dropStill();
    still = document.createElement('div');
    still.id = 'bunki-street-still';
    still.setAttribute('aria-hidden', 'true');
    if (src) still.style.backgroundImage = `url("${src}")`;
    host.appendChild(still);
  };
  if (nightStreet) lay('');
  const own = !nightStreet ? here('street-still.webp')
    : window.innerWidth / Math.max(1, window.innerHeight) < 0.8 ? nightStreet.tall : nightStreet.wide;
  if (!own) return;
  const picture = new Image();
  picture.onload = () => lay(picture.src);
  picture.src = own;
}
function dropStill(gently = false) {
  const old = still;
  still = null;
  if (!old) return;
  if (!gently) { old.remove(); return; }
  old.classList.add('gone');
  setTimeout(() => old.remove(), 420);
}
/** Between two first screens the ground is never left empty: if the next one is not up shortly, the old words show. (Not
 * where the new sky is on its way back: its night stands meanwhile, and giveWay lets the old words show if it fails.) */
function neverEmpty() {
  setTimeout(() => { if (!api && !still && !oldHeld) document.documentElement.removeAttribute('data-bunki-sky'); }, 700);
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
  if (oldHeld) { oldHeld = false; oldWake(OLD_SIGNS_MS); }
  try {
    showStill(run);
    const [module] = await inTime(Promise.all([import(here('kyoto/kyoto.mjs')), styleSheet('kyoto/kyoto.css'), joinedData()]), 'the street’s files');
    if (run !== streetRun || gaveBack) return undefined;
    kyotoEngine = { mount: module.mountKyoto };
    starsUrl = here('star6/sky-stars.json');
    kanaUrl = here('star6/sky-kana.json');
    wallUrl = null;
    start();
    const mine = api;
    const up = await Promise.race([mine.ready, new Promise((done) => setTimeout(() => done('late'), STREET_WAIT_MS))]);
    if (run !== streetRun || api !== mine) return undefined;   // (another first screen has taken its place meanwhile)
    if (up !== true) throw new Error(up === 'late' ? 'the street took too long to come up' : 'the street did not come up');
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
  if (!dataUrl) { joined = null; contextUrl = null; }   // (its data never came: the star sky asks for it afresh and does not wait on a hung request)
  if (visitChoice() === 'kyoto') keepVisitChoice('stars');
  status.kyoto = String((err && err.message) || err);
  console.warn(`The Kyoto street stood down: ${status.kyoto}`);
  leaveStanding();
  return mountStars('star7');
}
function leaveStanding() {
  try { if (api && api.destroy) api.destroy(); } catch { /* it was already down */ }
  undockSwitch();
  api = null;
  standing = '';
  window.__SKY__ = null;
  document.documentElement.removeAttribute('data-bunki-street');
  dropStill();
  clearHost();
  neverEmpty();
}

/* ---- the way between the two: one small control, at the same place on both ---- */
let switchEl = null;
/** (21 Dec) the street button back under its own rules: a ground that goes takes with it whatever its deeper word view docked */
function undockSwitch() {
  if (!switchEl || !switchEl.dataset || switchEl.dataset.dock !== 'deep') return;   // (only what the dock itself set)
  for (const side of ['top', 'right', 'bottom', 'left']) switchEl.style.removeProperty(side);
  delete switchEl.dataset.dock;
}
function drawSwitch() {
  if (!host || gaveBack || (standing !== 'kyoto' && standing !== 'star7') || navigator.webdriver === true && engineChoice() === 'v3') return;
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
  if (switchEl) switchEl.disabled = true;
  try {
    if (kind === 'kyoto') {
      const refused = drawingRefused();
      if (refused && standing === 'star7' && api) {
        if (visitChoice() === 'kyoto') keepVisitChoice('stars');
        status.kyoto = String(refused);
        console.warn(`The Kyoto street stood down: ${status.kyoto}`);
        return;
      }
    }
    keepVisitChoice(kind === 'kyoto' ? 'kyoto' : 'stars');
    streetRun += 1;
    leaveStanding();
    if (kind === 'kyoto') await mountStreet(); else await mountStars('star7');
  } finally {
    switching = false;
    if (switchEl) switchEl.disabled = false;
    if (fromSwitch && document.activeElement === document.body && !document.hidden && !covered() &&
        !document.querySelector('dialog[open], .nav-scrim, #sheet')) {
      const target = gaveBack ? document.getElementById('ginga-symbol') : switchEl;
      if (target?.isConnected && !target.closest('[inert], [hidden]')) target.focus({ preventScroll: true });
    }
  }
}

/** The new sky, where the build carries it. False where it does not, or where the new sky could not open: today's sky
 * then opens in its place, by the same call. */
async function openNight() {
  const door = await doorRead;
  if (!door) return false;
  oldHold();
  standing = 'star7';
  status.engine = 'night';
  settle('loading');
  try {
    const [{ prepareNight }] = await inTime(Promise.all([import(night.bridge), door.layNight(document, night)]), 'the new sky’s bridge');
    const mount = await inTime(prepareNight({ json, joinSkyContext, CONTEXT }), 'the new sky’s files');
    if (standing !== 'star7' || gaveBack) return true;
    makeHost(document.getElementById('drift-layer'));
    lang = langOf();
    // `fail`: what the new sky calls when it cannot go on after it stood (its drawing lost for good): today's sky opens
    const fail = (error) => {
      if (status.engine !== 'night' || standing !== 'star7') return;
      giveWay(door, error);
      void mountStars('star7');
    };
    // `look`: the app's one choice of colour (corridor.js, chooseLook). The sky's menu calls it when a look is chosen
    // there and reads from it what the rooms wear; the app in turn puts a night look chosen in a room on the sky
    // (api.wearLook). The app is told that the night sky stands before the sky reads the rooms' look.
    const look = window.__BUNKI_LOOK__;
    look?.nightSkyStands();
    api = mount(host, { covered, lookOf, langOf, ownWords, street: () => switchTo('kyoto'), fail, look });
    window.__SKY__ = api;
    drawSwitch();
    settleIn();
    sayGround();
    settle('mounted');
    return true;
  } catch (error) {
    giveWay(door, error);
    return false;
  }
}
/** The new sky leaves the page, and the door stays shut for the rest of this visit. */
function giveWay(door, error) {
  status.night = String(error?.message || error);
  console.warn('The new sky could not open', status.night);
  night = null;
  oldFree();
  leaveStanding();
  door.liftNight(document);
}

async function mountStars(engineKind) {
  // first, for either sky: a browser that draws in software alone gets the old first screen (the new sky moved at two frames a second there)
  const refused = drawingRefused();
  if (refused) return giveBack(new Error(refused));
  if (engineKind === 'star7' && night && (await openNight())) return undefined;
  standing = engineKind;
  const enginePrefix = engineKind === 'star6' ? 'star6/' : engineKind === 'star7' ? 'star7/' : '';
  status.engine = engineKind;
  settle('loading');
  try {
    const engine = engineKind === 'one'
      ? import(here('one/one.mjs')).then((m) => { window.BunkiSky = { mount: m.mountOne }; })
      : engineKind === 'star7'
      ? load('star6/sky.js')
        .then(() => load('star7/sky-world.js'))
        .then(() => load('star6/sky-web.js'))
        .then(() => load('star7/wall.js'))
      : load(`${enginePrefix}sky.js`)
        .then(() => load(`${enginePrefix}sky-world.js`))
        .then(() => load(`${enginePrefix}sky-web.js`));
    await inTime(Promise.all([joinedData(engineKind === 'star7'), engine]), 'the star sky’s files');
    starsUrl = engineKind === 'star6' || engineKind === 'star7' || engineKind === 'one' ? here('star6/sky-stars.json') : null;
    kanaUrl = engineKind === 'star6' || engineKind === 'star7' ? here('star6/sky-kana.json') : null;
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
  let tries = 0,
    went = false;
  const look = () => {
    if (went) return;
    const ready = document.body.dataset.ready === '1' && document.getElementById('drift-layer');
    // (the street does not wait for the learner's own words: they are handed to it when they come, see watch)
    if (ready && (ownWords().length > 8 || tries > 24 || engineChoice() === 'kyoto' || (night && engineChoice() === 'star7'))) {
      stop();
      mountOnce();
    } else if (tries > 120) {
      stop();
      oldGiveBack();
      settle('off', 'no first screen');
    }
  };
  const wait = setInterval(() => {
    tries += 1;
    look();
  }, 250);
  // the moment the app says it is ready, not up to a quarter of a second later
  const heard = new MutationObserver(look);
  heard.observe(document.body, { attributes: true, attributeFilter: ['data-ready'] });
  const stop = () => {
    went = true;
    clearInterval(wait);
    heard.disconnect();
  };
  doorRead.then(() => {
    if (night && engineChoice() === 'star7') oldHold();
    look();
  });
}
