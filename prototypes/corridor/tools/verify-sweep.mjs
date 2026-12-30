/**
 * S · the sweep (John, 2026-10-16 12:2x, typed by hand on the whole-app tour: "be systematic about everythign!!
 * these are amateur mistakes"). One walk over every room of the built app, in English and 日本語, in both layouts,
 * that enumerates at runtime the same classes S/INVENTORY.md lists, so an instance fixed on one screen and missed on
 * another fails here:
 *   P  provenance  — no learner-facing "Made by AI" / AI作成 / unreviewed / 未確認 / "not yet checked by a person" /
 *                    "N of M …" / 検収前 / machine-checked / "awaiting review" and kin, in text, names or tooltips;
 *                    the provenance stays in the data and the export (not walked here);
 *   C  captions    — no "goes into review" / "to review" / 復習に入ります caption beside any Save, and no
 *                    "saved to: daily review" line;
 *   K  keep        — every control that keeps a word, kanji, sentence or story is the one Save component
 *                    ([data-save-one], button.save-one, Save / 保存 · Saved ✓ / 保存済み ✓, a menu inside);
 *   B  the top bar — the reader's bar carries a labelled keep control (#chrome-keep) on the one Save path: it names
 *                    the last word touched ("Save 総理" / 「総理」を保存), never an unlabelled glyph;
 *   M  marks       — no registration / crop / corner mark anywhere, found by computed style as well as by name:
 *                    hairline crosses drawn as background layers, perpendicular hairline pseudo-elements, corner
 *                    brackets, glyph crosses;
 *   D  the deck    — the deck's study bar is a solid band in the world's deep pigment (藍 and 墨 walked), its
 *                    back and count at 4.5:1 or more on it, and nothing else on it: Remove lives on the card's back
 *                    (Hfix-1B); the one quiet report door stands in its end slot at 3:1 or more (Hfix-1B);
 *   T  Today       — no box inside a box: the day's line carries no bordered box within it, and no + marks.
 *   N  the shelf's rows and cards (slice N, 2026-10-17: "made by AI!! do not write that", the twenty new articles) —
 *                    every card carries one level, the level its text was written for where the row has one; every
 *                    row opened in the reader shows no provenance word, one level, and its context line exactly when
 *                    the row carries one (two Aozora excerpts), under the title; no row's authoring record (who wrote
 *                    it, John's pending read) is drawn anywhere; the rows the queue lists as originals carry no review
 *                    value and no 検収前. On four days running (the daily turn's four offsets), every card counted in DOM
 *                    order: below the lead and the daily six, the newest group precedes the older one, the shelf
 *                    opens on the newest dated news piece, no two neighbours in the drop share a field or a style (the
 *                    queue rows' fields and style) and the reviewers' pairs stand apart, the drop keeps one order while
 *                    the shelf after it still turns; Today's story is the shelf's lead; each level filter keeps exactly
 *                    the stories whose card shows that level.
 * KAIRO_SWEEP_MODE=inventory lists every instance (and screenshots each room) without failing: S/INVENTORY.md is
 * built from that run on the base build. Negative controls, each red where it is planted and nowhere else:
 * KAIRO_SWEEP_NEGATIVE=chip re-inserts one "Made by AI" chip in ONE room (the reader); =cover cancels the page's step down
 * under a bar's drawer (the two drawers' "covers no control"); =box fills Today's cards line as a key (T, with cards).
 */
/* global window, document, getComputedStyle, NodeFilter, innerWidth, innerHeight, localStorage */
import assert from 'node:assert/strict';
import { nativeHeading } from './native-shelf-proof.mjs';
import { sweepExpectedIds } from '../../../scripts/ci/vh-visual-report-contracts.mjs';
import { randomUUID, createHash } from 'node:crypto';
import { blockRosterHolds, scopeResult, shelfContract, shelfEvidence, shelfOrderCollection, shelfOrderVerdict, sweepSelection } from './vh-visual-contracts.mjs';
import console from 'node:console';
import process from 'node:process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { startCorridorDev } from '../../../scripts/serve-corridor-dev.mjs';
import { resolveCorridorEvidence, resolveCorridorSite } from '../../../scripts/resolve-corridor-site.mjs';
import { silenceBrowserAudio } from './browser-audio-silence.mjs';

assert(process.env.KAIRO_BROWSER === undefined || ['chromium','webkit','all'].includes(process.env.KAIRO_BROWSER), 'Unknown or empty browser scope');
const runId = process.env.KAIRO_GATE_RUN_ID || randomUUID();
const identity = JSON.parse(readFileSync(join(resolveCorridorSite(), 'build-identity.json'), 'utf8'));
assert(process.argv.length === 2, 'Unknown sweep argument');
const SCOPE = sweepSelection(process.env);
const MODE = SCOPE.mode;
const NEGATIVE = SCOPE.negative;
const SHOTS = MODE === 'inventory' || process.env.KAIRO_SWEEP_SHOTS === '1';
const out = resolveCorridorEvidence();
mkdirSync(join(out, 'rooms'), { recursive: true });
const host = await startCorridorDev(0);
const checks = [];
const browserVersions = {};
const controls = [];
const check = (name, pass, detail = '', id, evidence) => {
  checks.push({ id, name, pass: !!pass, detail: String(detail).slice(0, 2000), ...(evidence === undefined ? {} : { evidence }) });
  console.log(`${pass ? '  ok  ' : ' FAIL '} ${name}${detail ? `  — ${String(detail).slice(0, 400)}` : ''}`);
};
const engines =
  process.env.KAIRO_BROWSER === 'chromium'
    ? { chromium }
    : process.env.KAIRO_BROWSER === 'webkit'
      ? { webkit }
      : { chromium, webkit };
const phone = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  // the marks some rooms draw only with motion on (Learn's トンボ snap in): the walk sees what his phone shows
  reducedMotion: 'no-preference',
  serviceWorkers: 'block',
};

/* The bridge: existing navigation functions, reached from the test (lint-ui-language's way). It replaces no markup;
 * the scan reads the page as it is drawn. */
const BRIDGE = `
window.__SWEEP__ = {
  ready: () => !!S.ready,
  view: () => S.view,
  visit: async (view) => {
    S.stack = []; S.strokes = null; S.captureOpen = false; S.navOpen = false;
    if (view === 'list') { S.lists['Sweep'] = S.lists['Sweep'] || []; S.listOpen = { name: 'Sweep', manual: true }; }
    if (view === 'probe') S.probe = { queue: [], ix: 0, right: 0, missed: [] };
    if (view === 'review') S.review = null;
    if (view === 'search') { S.searchLens = 'words'; S.navQ = ''; }
    S.view = view; render(); window.scrollTo(0, 0);
  },
  reader: async (needle) => {
    S.stack = []; S.strokes = null;
    const p = D.passages.find((x) => !x.retired && String(x.title || '').includes(needle))
      || D.passages.find((x) => !x.retired && storyVersions(x)) || D.passages.find((x) => !x.retired);
    await ensureArticle(p); openPassage(p.id); window.scrollTo(0, 0);
    return p.id;
  },
  sheet: (node) => { S.stack = []; S.strokes = null; go(node); window.scrollTo(0, 0); },
  stroke: (id) => { S.stack = []; openStrokePage(id); },
  deck: (id) => { S.stack = []; S.view = 'deckplay'; S.deckPlay = id; render(); window.scrollTo(0, 0); },
  search: (q) => { S.stack = []; S.view = 'search'; S.searchLens = 'words'; S.navQ = q; render(); window.scrollTo(0, 0); },
  layout: (id) => { setLayout(id); render(); },
  theme: (id) => setKairoTheme(id),
  lang: (id) => { S.lang = id; render(); },
  grammar: () => { S.stack = []; S.strokes = null; go({ t: 'grammar', id: GRAMMARS()[0]?.id }); window.scrollTo(0, 0); },
  idiom: () => { S.stack = []; S.strokes = null; go({ t: 'idiom', id: Object.keys(D.idioms || {})[0] }); window.scrollTo(0, 0); },
  closeLayers: () => { closeVocabularyListPopover(); removeMini(); S.stack = []; S.strokes = null; render(); },
  // 話す · Speak, opened fresh on free talk (no key in the walk: the room asks for nothing)
  speak: () => { S.stack = []; S.strokes = null; openSpeakRoom('dojo', { id: 'free' }); window.scrollTo(0, 0); },
  saved: (id) => S.taken.some((t) => t.id === id),
  // N · the shelf's rows as the page holds them (archive rows aside), the cards as drawn, Today's story, one row read
  rows: () => D.passages.filter((p) => !String(p.file || '').startsWith('archive/')).map((p) => ({
    id: p.id, review: Object.hasOwn(p, 'review') ? p.review : null, pending: !!p.pendingVerification,
    sourceLabel: p.sourceLabel || '', learnerLabel: learnerSourceLabel(p), attribution: p.attribution || '', licence: p.licence || '',
    title: p.title || '', titleEn: p.titleEn || '', context: p.context?.ja ?? null, authorLevel: p.authorLevel || null, candidate: !!p.libraryCandidate,
    jlpt: p.readingFacets?.jlpt || null, addedAt: p.addedAt || null, lane: p.lane || null, date: p.date || '',
    folded: !!(p.adaptation?.basedOn && D.passages.some((x) => x.id === p.adaptation.basedOn && !String(x.file || '').startsWith('archive/'))),
    hidden: [p.authoring?.humanApproval, p.authoring?.writtenBy, p.authoring?.chosenBy].filter((v) => typeof v === 'string' && v),
  })),
  cards: () => [...document.querySelectorAll('#shelf-reading-results .shelf-item')].map((n) => ({
    id: n.dataset.passage, band: n.dataset.recommendation || '',
    chips: [...n.querySelectorAll('.level-chip')].map((c) => c.textContent.trim()),
    text: n.innerText + ' ' + [...n.querySelectorAll('[title], [aria-label]')].map((c) => (c.title || '') + ' ' + (c.getAttribute('aria-label') || '')).join(' '),
  })),
  todayPick: () => todayReadPick()?.passage?.id ?? null,
  // N · Today's reading under an in-memory record (saved words, readings done), restored afterwards: the story the app
  // picks and what Today's line draws for it. Nothing is written: the record is put back before this returns
  todayUnder: ({ taken = [], readDone = [] } = {}) => {
    const keep = { taken: S.taken, readDone: S.readDone, view: S.view, stack: S.stack };
    try {
      S.taken = taken.map((id, i) => ({ t: 'word', id, label: id, ts: 1700000000000 + i }));
      S.readDone = Object.fromEntries(readDone.map((id, i) => [id, 1700000000000 + i]));
      removeMini(); S.stack = []; S.view = 'tray'; render();
      const door = document.querySelector('#app main .today-line .today-then');
      return { pick: todayReadPick()?.passage?.id ?? null, title: door?.querySelector('.today-then-title')?.textContent ?? null,
        doors: document.querySelectorAll('#app main .today-line .today-then').length };
    } finally {
      S.taken = keep.taken; S.readDone = keep.readDone; S.stack = keep.stack; S.view = keep.view; render();
    }
  },
  formsOf: (ids) => Object.fromEntries(ids.map((id) => [id, [...(D.passages.find((x) => x.id === id)?.readingFacets?.forms || [])]])),
  day: () => shelfCurrentDay(),
  // the shelf as the app draws it on a given day (the existing day seam), unfiltered; every card in DOM order
  shelfOn: (day) => {
    try { if (day) localStorage.setItem('kairo-shelf-day', day); else localStorage.removeItem('kairo-shelf-day'); } catch (e) { /* the seam is optional */ }
    removeMini(); S.stack = []; S.shelfFilters = null; S.view = 'shelf'; render(); window.scrollTo(0, 0);
  },
  shelfLevel: (level) => {
    removeMini(); S.stack = []; S.shelfFilters = { sort: 'today', topic: '', jlpt: level, grade: '', text: '' }; S.view = 'shelf'; render(); window.scrollTo(0, 0);
  },
  shelfCards: () => [...document.querySelectorAll('#shelf-reading-results .shelf-item')].map((n) => ({
    pickDay: n.closest('[data-shelf-section="today"] #shelf-today')?.dataset.day ?? null,
    id: n.dataset.passage, band: n.dataset.recommendation || '', candidate: !!n.querySelector('.library-candidate-tag'),
    step: n.querySelector('.level-chip')?.dataset.level || '', chip: (n.querySelector('.level-chip')?.textContent || '').trim(),
  })),
  pageText: () => document.body.innerText,
  openRow: async (id, title) => {
    S.stack = []; S.strokes = null; closeVocabularyListPopover(); removeMini();
    const p = D.passages.find((x) => x.id === id);
    await ensureArticle(p);
    openPassage(id);
    const card = () => document.querySelector('#app main .reader-card');
    for (let i = 0; i < 200 && !(S.view === 'reader' && card()?.querySelector('h1.view-title')?.textContent === title); i += 1)
      await new Promise((done) => requestAnimationFrame(done));
    const c = card();
    const kids = c ? [...c.children] : [];
    const at = (sel) => kids.findIndex((k) => k.matches(sel));
    return {
      title: c?.querySelector('h1.view-title')?.textContent ?? null,
      contexts: [...document.querySelectorAll('#app main .reader-context')].map((n) => ({
        text: n.textContent, inCard: n.parentElement === c,
        // under the title group: after the h1 (and its English line), before the instrument line
        placed: at('.reader-context') > at('h1.view-title') && (at('.view-title-en') < 0 || at('.reader-context') > at('.view-title-en'))
          && at('.reader-context') < at('.reader-head'),
        boxed: (() => { const cs = getComputedStyle(n); return ['Top', 'Right', 'Bottom', 'Left'].some((s) => parseFloat(cs['border' + s + 'Width']) > 0 && cs['border' + s + 'Style'] !== 'none') || !['transparent', 'rgba(0, 0, 0, 0)'].includes(cs.backgroundColor); })(),
      })),
      chips: [...document.querySelectorAll('#app main .reader-meta .level-chip')].map((n) => n.textContent.trim()),
      text: (document.querySelector('#app main')?.innerText ?? '') + ' ' + (document.querySelector('#app > .chrome')?.innerText ?? ''),
      // N2 · the reader's footer, where a source's credit and licence are shown
      about: document.querySelector('#app main .article-about')?.textContent ?? '',
    };
  },
  // a real selection of the first occurrence of text inside a surface (the source reader keeps what is selected)
  selectIn: (sel, text) => {
    const body = document.querySelector(sel);
    const at = body.textContent.indexOf(text);
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    let offset = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (at < offset + node.length) {
        const range = document.createRange();
        range.setStart(node, at - offset);
        range.setEnd(node, at - offset + text.length);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        return true;
      }
      offset += node.length;
    }
    return false;
  },
};`;

/* K · one behaviour (S brief §3: "same look, same behaviour, same words … never covering another control"). Before a
 * press: the controls in reach — every control in the scope whose centre the finger reaches — by a signature that
 * survives a redraw (tag, id, name, words, and its place among controls that share them). After it: the menu is open,
 * and no control that was in reach is now under the menu. A control the page moved below the glass is still one scroll
 * away, not covered. The scope is the surface the Save stands on: a card for a card's Save (a slip floats over the
 * story by nature; its menu grows the card), the page for a row's or a bar's Save. */
function reachable(scope) {
  const root = scope ? document.querySelector(scope) : document;
  if (!root) return [];
  const seen = new Map();
  const rows = [];
  for (const n of root.querySelectorAll('button, a[href], input, select, textarea, summary, [role="button"], .tok')) {
    if (n.closest('#vocabulary-list-popover, [data-bar]')) continue;
    const base = [n.tagName, n.id, n.getAttribute('aria-label') || '', (n.textContent || '').replace(/\s+/gu, ' ').trim().slice(0, 24)].join('|');
    const k = (seen.get(base) || 0) + 1;
    seen.set(base, k);
    const r = n.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (y < 0 || y >= innerHeight || x < 0 || x >= innerWidth) continue;
    const hit = document.elementFromPoint(x, y);
    if (hit && (hit === n || n.contains(hit))) rows.push(`${base}#${k}`);
  }
  return rows;
}
function coveredBy({ before, scope }) {
  const pop = document.getElementById('vocabulary-list-popover');
  if (!pop) return { open: false };
  const want = new Set(before);
  const root = scope ? document.querySelector(scope) : document;
  const seen = new Map();
  const covered = [];
  let checked = 0, moved = 0;
  for (const n of root ? root.querySelectorAll('button, a[href], input, select, textarea, summary, [role="button"], .tok') : []) {
    if (n.closest('#vocabulary-list-popover, [data-bar]')) continue;
    const base = [n.tagName, n.id, n.getAttribute('aria-label') || '', (n.textContent || '').replace(/\s+/gu, ' ').trim().slice(0, 24)].join('|');
    const k = (seen.get(base) || 0) + 1;
    seen.set(base, k);
    if (!want.has(`${base}#${k}`)) continue;
    const r = n.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (y >= innerHeight || y < 0) { moved += 1; continue; }
    checked += 1;
    const hit = document.elementFromPoint(x, y);
    if (hit && pop.contains(hit)) covered.push(base.slice(0, 60));
  }
  const pr = pop.getBoundingClientRect();
  const place = pop.classList.contains('is-drawer') ? 'drawer' : pop.classList.contains('is-inline') ? 'inline' : 'popover';
  return { open: true, place, top: Math.round(pr.top), height: Math.round(pr.height), before: before.length, checked, moved, covered };
}

/* The scan: every class of the inventory, read off the drawn page. Defined in Node and sent as a function, so the
 * negative control and the real run read the page the same way. */
function scanPage(expectedWord = null) {
  const PROV = /made by ai|ai[- ]?(made|generated|written)|written by ai|questions made by ai|unreviewed|un-reviewed|not yet checked|checked by a person|awaiting (john'?s )?review|machine[- ]checked|human[- ]review|provisional|AI作成|AIが(書|作)|未確認|検収|人の(目|確認)|人による確認|\b\d+ of \d+ not yet/iu;
  // the review captions he named (2026-10-16: ":goes into review is excessive and 無駄"), wherever they stand
  const CAPTION = /goes into review|go(es)? to review|into review|add(ed)? to review|add only what you want to review|saved to:? (daily )?review|saved to review|復習に入|復習に(保存|追加)しました|覚えるの札|保存先/iu;
  // beside a Save, any word of review is a caption: the Save itself says enough
  const BESIDE = /review|復習/iu;
  // the names of every act that keeps a word, kanji, sentence or story (a door to a room of saved things is not one)
  const KEEP = /^(save|saved|saved ✓( ▾)?|save ▾|keep|kept|memori[sz]e|memorizing( — tap to stop)?|add to review|add to (a )?list…?|add .+ to a list|save (the|this) sentence|save link|saved · remove|remove saved link|(save|keep) \S.{0,24}|保存|保存 ▾|保存済み( ✓)?( ▾)?|覚える|覚える ✓.*|この文を保存|リンクを保存|保存済み · 外す|保存リンクを外す|リストに追加…?|「.+」をリストに追加|「.+」を保存|\S{1,12}を保存)$/iu;
  // saves of a form (a note, a key, a source's times): they keep the learner's own writing or a setting, not a learning item
  // his own writing kept as he wrote it (a note, a source he pasted, a key, his practice answers, a list's new name): not a
  // learning item, so not the one Save
  const FORM_SAVE = /^(save (note|changes|source|listening source|excerpt and time|transcript and times|and leave|on this device|my response|my understanding)|keep it|メモを保存|変更を保存|出典と一緒に保存|聞く出典として保存|抜粋と時刻を保存|字幕と時刻を保存|中断して保存|保存する|回答を保存|理解したことを保存)$/iu;
  // painted: on the glass, whatever its role for a screen reader (a mark or a chip hidden from assistive tech still shows)
  const painted = (el) => {
    if (!el || !el.isConnected || !el.getClientRects().length) return false;
    // a room a page covers is inert (G1b): it is under the page, not on the glass
    if (el.closest('[hidden], [inert]')) return false;
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || Number(cs.opacity) === 0) return false;
      if (n === el && cs.visibility === 'hidden') return false;
    }
    return true;
  };
  const shown = painted;
  // Since 8a7ba9809 a Japanese chooser asks where to put this word. Only the final text node
  // of its exact heading is a question about the destination. A caption elsewhere still fails.
  function chooserSuffix(expectedWord) {
    if (typeof expectedWord !== 'string' || !expectedWord) return null;
    const mini = document.querySelector('#mini');
    const pop = mini && mini.querySelector('#vocabulary-list-popover.is-chooser[data-chooser="save"][role="dialog"][aria-labelledby="vocabulary-list-title"]');
    const title = pop && pop.querySelector('.save-chooser-head > #vocabulary-list-title.save-chooser-title');
    const group = pop && pop.querySelector('.save-chooser-places[role="group"][aria-labelledby="vocabulary-list-title"]');
    const review = group && group.querySelector('#mini-review');
    const fresh = group && group.querySelector('#vocabulary-list-new');
    if (![mini, pop, title, group, review, fresh].every(shown)) return null;
    if (mini.dataset.uiContentValue !== expectedWord) return null;
    if (title.childNodes.length !== 3) return null;
    const [prefix, word, suffix] = title.childNodes;
    if (prefix.nodeType !== Node.TEXT_NODE || prefix.textContent !== '「') return null;
    if (word.nodeType !== Node.ELEMENT_NODE || !shown(word)) return null;
    if (!word.matches('span.save-chooser-word') || word.childElementCount !== 0 || word.textContent !== expectedWord) return null;
    if (suffix.nodeType !== Node.TEXT_NODE || suffix.textContent !== '」の保存先') return null;
    const usable = button => {
      if (!button.matches('button.save-place') || button.disabled || button.matches(':disabled')) return false;
      if (button.closest('[aria-disabled="true"], [aria-hidden="true"]')) return false;
      const rect = button.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return !!hit && button.contains(hit);
    };
    return review && fresh && usable(review) && usable(fresh) ? suffix : null;
  }
  const sig = (el) => (el.id ? `#${el.id}` : '') + el.tagName.toLowerCase() + [...el.classList].slice(0, 4).map((c) => `.${c}`).join('');
  const where = (el) => {
    const path = [];
    for (let n = el; n && n !== document.body && path.length < 5; n = n.parentElement) path.unshift(sig(n));
    return path.join(' > ');
  };
  const name = (el) => (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/gu, ' ').trim();
  const out = { provenance: [], captions: [], keeps: [], formSaves: [], marks: [], view: document.body.dataset.view || '' };
  const allowed = chooserSuffix(expectedWord);
  if (expectedWord && !allowed) out.captions.push({ where: '#mini', text: 'Missing or inactive chooser for ' + expectedWord });
  // P and C: visible text, names, tooltips and placeholders
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seenP = new Set();
  const seenC = new Set();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    const text = (node.textContent || '').replace(/\s+/gu, ' ').trim();
    if (!text || !parent || parent.closest('script, style, noscript, template')) continue;
    if (!shown(parent)) continue;
    if (PROV.test(text) && !seenP.has(parent)) { seenP.add(parent); out.provenance.push({ where: where(parent), text: text.slice(0, 160) }); }
    if (node !== allowed && CAPTION.test(text) && !seenC.has(parent)) { seenC.add(parent); out.captions.push({ where: where(parent), text: text.slice(0, 160) }); }
  }
  for (const el of document.querySelectorAll('[aria-label], [title], [placeholder], [alt]')) {
    if (!shown(el)) continue;
    for (const attr of ['aria-label', 'title', 'placeholder', 'alt']) {
      const value = el.getAttribute(attr);
      if (!value) continue;
      if (PROV.test(value)) out.provenance.push({ where: where(el), attr, text: value.slice(0, 160) });
      if (CAPTION.test(value)) out.captions.push({ where: where(el), attr, text: value.slice(0, 160) });
    }
  }
  // K: every control named for keeping
  for (const el of document.querySelectorAll('button, [role="button"], a[href], summary')) {
    if (!shown(el)) continue;
    // a Japanese word in the text is a door to its own entry, never a control named for its meaning
    if (el.matches('.japanese-lookup-word, .tok, .today-star, [data-ui-content="learning"]') || el.closest('[data-ui-content="learning"]')) continue;
    const label = name(el);
    if (!label) continue;
    if (FORM_SAVE.test(label) || el.closest('.list-rename, .list-maker')) { out.formSaves.push({ where: where(el), text: label.slice(0, 80) }); continue; }
    if (!KEEP.test(label)) continue;
    const r = el.getBoundingClientRect();
    out.keeps.push({
      where: where(el), text: label.slice(0, 80), id: el.id || '', one: el.matches('button.save-one[data-save-one]'),
      menu: el.getAttribute('aria-haspopup') || '', pressed: el.getAttribute('aria-pressed'),
      box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
    });
  }
  // C beside a Save: the text standing with each keep control in its own row (the control's parent), outside the control
  for (const el of document.querySelectorAll('button.save-one, #mini-take, #sheet-take, #take, .teacher-save, #chrome-keep')) {
    if (!shown(el) || !el.parentElement) continue;
    for (const sib of el.parentElement.children) {
      if (sib === el || sib.contains(el) || !shown(sib)) continue;
      const text = (sib.textContent || '').replace(/\s+/gu, ' ').trim();
      if (text && BESIDE.test(text) && !sib.matches('button, [role="button"]')) out.captions.push({ where: where(sib), text: `beside ${sig(el)}: ${text.slice(0, 120)}` });
    }
    const tip = el.getAttribute('title') || '';
    if (BESIDE.test(tip)) out.captions.push({ where: where(el), attr: 'title', text: `on ${sig(el)}: ${tip.slice(0, 120)}` });
  }
  // M: registration / crop / corner marks, by style
  const px = (v) => parseFloat(v) || 0;
  const hair = (v) => { const n = px(v); return n > 0 && n <= 1.6; };
  const short = (v) => { const n = px(v); return n > 0 && n <= 22; };
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    if (!shown(el)) continue;
    const named = [...el.classList].find((c) => /(^|-)(reg|tombo|crop|corner-mark|regmark)(-|$)/iu.test(c));
    if (named) out.marks.push({ where: where(el), kind: `class .${named}` });
    const parts = {};
    for (const pseudo of [null, '::before', '::after']) {
      const cs = getComputedStyle(el, pseudo);
      if (pseudo && (cs.content === 'none' || cs.content === 'normal' || cs.display === 'none')) continue;
      if (pseudo && /^["'][+＋✚✛✜✢]["']$/u.test(cs.content)) out.marks.push({ where: where(el), kind: `glyph ${pseudo} ${cs.content}` });
      // hairline crosses drawn as background layers: two or more layers whose size is a hairline by ≤ 22 px
      const sizes = cs.backgroundSize.split(',').map((s) => s.trim().split(/\s+/u));
      if (cs.backgroundImage && cs.backgroundImage !== 'none' && /gradient/u.test(cs.backgroundImage)) {
        const ticks = sizes.filter(([w, h]) => (hair(w) && short(h)) || (hair(h) && short(w))).length;
        if (ticks >= 2) out.marks.push({ where: where(el), kind: `background crosses ${pseudo || ''} (${ticks} hairline layers)` });
      }
      if (pseudo && cs.position === 'absolute') {
        parts[pseudo] = { w: px(cs.width), h: px(cs.height),
          borders: ['Top', 'Right', 'Bottom', 'Left'].filter((s) => px(cs[`border${s}Width`]) > 0 && cs[`border${s}Style`] !== 'none'),
          paint: cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent' };
        // a corner bracket: a small box with exactly two adjacent sides drawn
        const p = parts[pseudo];
        const adjacent = p.borders.length === 2 && ['TopRight', 'RightBottom', 'BottomLeft', 'TopLeft'].some((pair) => pair === p.borders.join('') || pair === [...p.borders].reverse().join(''));
        // a chevron is a bracket turned 45°: an arrow, not a mark. A corner mark stands square in a corner of a larger surface
        const m = cs.transform && cs.transform !== 'none' ? cs.transform.match(/matrix\(([^)]+)\)/u)?.[1].split(',').map(Number) : null;
        const turned = !!m && (Math.abs(m[1]) > 0.01 || Math.abs(m[2]) > 0.01);
        const host = el.getBoundingClientRect();
        const off = { l: px(cs.left), t: px(cs.top), r: px(cs.right), b: px(cs.bottom) };
        const cornered = host.width >= 48 && host.height >= 48 && [off.l, off.r].some((v) => Math.abs(v) <= 20) && [off.t, off.b].some((v) => Math.abs(v) <= 20);
        if (short(cs.width) && short(cs.height) && adjacent && !p.paint && !turned && cornered) out.marks.push({ where: where(el), kind: `corner bracket ${pseudo}` });
      }
    }
    // two perpendicular hairline bars as ::before and ::after: a cross
    const b = parts['::before'];
    const a = parts['::after'];
    if (b && a && b.paint && a.paint && ((hair(b.w) && short(b.h) && hair(a.h) && short(a.w)) || (hair(b.h) && short(b.w) && hair(a.w) && short(a.h))))
      out.marks.push({ where: where(el), kind: 'hairline cross (::before × ::after)' });
  }
  return out;
}

// Exercise the same scanner sent to real surfaces, including each attribute channel.
// A choice must work. Open the blank form and leave it without entering or saving anything.
async function openNewList(page) {
  const menu = page.locator('#mini #vocabulary-list-popover');
  const field = menu.locator('#vocabulary-list-name');
  await menu.locator('#mini-review').click({ trial: true, timeout: 3000 });
  assert.equal(await field.isVisible(), false, 'the chooser started on its list of places');
  await menu.locator('#vocabulary-list-new').click({ timeout: 3000 });
  await field.waitFor({ state: 'visible', timeout: 3000 });
}

async function verifyChooserCaption(page) {
  const title = '「<span class="save-chooser-word">総理</span>」の保存先';
  const form = '<div id="mini" data-ui-content-value="総理">' +
    '<div id="vocabulary-list-popover" class="is-chooser" data-chooser="save" role="dialog" aria-labelledby="vocabulary-list-title">' +
    '<div class="save-chooser-head"><p id="vocabulary-list-title" class="save-chooser-title">' + title + '</p></div>' +
    '<div class="save-chooser-places" role="group" aria-labelledby="vocabulary-list-title">' +
    '<button class="save-place" id="mini-review">復習</button><button class="save-place" id="vocabulary-list-new">新しいリスト</button>' +
    '</div></div></div>';
  const errors = async (html) => {
    await page.setContent(html);
    return (await page.evaluate(scanPage, '総理')).captions;
  };
  assert.deepEqual(await errors(form), [], 'the open chooser names its word');
  for (const [label, planted] of [
    ['caption beside Save', form + '<div><button class="save-one">保存</button><span>保存先</span></div>'],
    ['other word', form.replace('>総理<', '>官邸<')],
    ['hidden chooser', form.replace('role="dialog"', 'role="dialog" hidden')],
    ['disabled choice', form.replace('id="mini-review"', 'id="mini-review" disabled')],
    ['blocked choice', form.replace('id="vocabulary-list-new"', 'id="vocabulary-list-new" style="pointer-events:none"')],
    ['confirmation anywhere', form + '<p>復習に保存しました</p>'],
  ]) assert.ok((await errors(planted)).length > 0, label);
}

async function verifyProvenanceScanner(page) {
  const labels = ["made by ai", "ai made", "ai-made", "aimade", "ai generated", "ai-generated", "aigenerated", "ai written", "ai-written", "aiwritten", "written by ai", "questions made by ai", "unreviewed", "un-reviewed", "not yet checked", "checked by a person", "awaiting review", "awaiting johns review", "awaiting john's review", "machine checked", "machine-checked", "human review", "human-review", "provisional", "AI作成", "AIが書", "AIが作", "未確認", "検収", "人の目", "人の確認", "人による確認", "2 of 3 not yet"];
  for (const label of labels) {
    await page.setContent('<p id="probe"></p>');
    await page.locator('#probe').evaluate((node, text) => { node.textContent = text; }, label);
    const found = (await page.evaluate(scanPage)).provenance;
    assert.deepEqual(found.map(row => row.text), [label], `visible label: ${label}`);
    assert.equal(PROV_N.test(label), true, 'shelf classifier accepts scanner fixture');
  }
  for (const attr of ['aria-label', 'title', 'placeholder', 'alt']) {
    await page.setContent('<input id="probe">');
    await page.locator('#probe').evaluate((node, name) => node.setAttribute(name, 'unreviewed'), attr);
    const found = (await page.evaluate(scanPage)).provenance;
    assert.equal(found.length, 1, attr);
    assert.equal(found[0].attr, attr);
  }
  await page.setContent('<p>Library reading 日本語</p><p hidden>unreviewed</p><input aria-label="Search dictionary" title="Reading">');
  assert.deepEqual((await page.evaluate(scanPage)).provenance, [], 'ordinary and hidden labels are not provenance');
}

/** WCAG contrast of two colours as the engine reports them — rgb()/rgba(), or WebKit's color(srgb r g b) for a mixed
 * value — the second assumed opaque. */
function contrast(a, b) {
  const rgb = (c) => {
    const nums = String(c).match(/[\d.]+/gu).map(Number);
    return /color\(srgb/u.test(String(c)) ? nums.slice(0, 3).map((v) => v * 255) : nums.slice(0, 3);
  };
  const lum = (c) => rgb(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const inventory = [];
const summary = { P: 0, C: 0, K: 0, Kone: 0, M: 0, rooms: 0 };

/* N · the shelf's rows and cards. Provenance classification is exercised against scanPage with visible fixtures; the originals are
 * the review queue's rows of kind "original" (docs/content/feed-review-queue.json), the twenty that joined in slice N.
 * N2 (2026-10-17) · the hand-chosen articles are the queue's rows of kind "original" and of the real texts' own kinds
 * (aozora, gv, mext, govonline), in drops by their addedAt day, newest first: batches 3r and 4r, then N's twenty. */
const PROV_N = /made by ai|ai[- ]?(made|generated|written)|written by ai|questions made by ai|unreviewed|un-reviewed|not yet checked|checked by a person|awaiting (john'?s )?review|machine[- ]checked|human[- ]review|provisional|AI作成|AIが(書|作)|未確認|検収|人の(目|確認)|人による確認|\b\d+ of \d+ not yet/iu;

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const HAND_KINDS = new Set(['original', 'aozora', 'gv', 'mext', 'govonline']);
const QUEUE_ORIGINALS = JSON.parse(readFileSync(resolve(REPO, 'docs/content/feed-review-queue.json'), 'utf8'))
  .filter((row) => HAND_KINDS.has(row.kind) && row.decision !== 'rejected');
const ORIGINALS = QUEUE_ORIGINALS.map((row) => row.id);
const SOURCE_SHELF_ROWS = JSON.parse(readFileSync(resolve(resolveCorridorSite(), 'data/articles/index.json'), 'utf8')).articles;
const VH_SHELF_CONTRACT = shelfContract(SOURCE_SHELF_ROWS, QUEUE_ORIGINALS);
// PROTOTYPE library110-20261110 (48b425b32): a served copy's shelf also lists the texts that wait for a choice — the rows of
// data/articles/library-candidates/index.json in the built site — after the shelf's own readings, each tagged 候補 /
// candidate; a built site without that file lists none. The roster holds both sets, each exact; the drops, the series and
// the daily turn are the shelf's own readings' ("whose order they never touch").
const CANDIDATE_INDEX = resolve(resolveCorridorSite(), 'data/articles/library-candidates/index.json');
const CANDIDATES = existsSync(CANDIDATE_INDEX) ? JSON.parse(readFileSync(CANDIDATE_INDEX, 'utf8')).candidateRows : [];
const CANDIDATE_IDS = CANDIDATES.map((row) => row.id);
const SHELF_CONTRACT = { ...VH_SHELF_CONTRACT, expectedIds: [...VH_SHELF_CONTRACT.expectedIds, ...CANDIDATE_IDS] };
const sameSet = (expected, seen) => expected.length === seen.length && new Set(seen).size === seen.length && expected.every((id) => seen.includes(id));
const ORIGINAL_ROWS = new Map(QUEUE_ORIGINALS.map((row) => [row.id, row]));
// the drops, newest first, each the hand-chosen rows of one addedAt day
const DROP_DAYS = [...new Set(QUEUE_ORIGINALS.map((row) => row.addedAt))].sort().reverse();
const DROPS = DROP_DAYS.map((day) => QUEUE_ORIGINALS.filter((row) => row.addedAt === day).map((row) => row.id));
// the brief's series rule (N2, Kimi via the writer), derived here from the rows alone: an Aozora author's pieces are one
// series (the id names the work and the cut: aozora:<work>-<cut>; the credit names the author: 青空文庫 <author>「…」)
const seriesOf = (row) => {
  const cut = /^aozora:(\d+)(?:-(\d+))?$/u.exec(String(row?.id || ''));
  const author = /^青空文庫\s+([^\s「『]+)[「『]/u.exec(String(row?.attribution || ''))?.[1];
  return cut && author ? { key: author, work: cut[1], cut: Number(cut[2] || 1) } : null;
};
// Kimi's placement note (FIXES-batch-4): Nakaya's portrait of Terada sits near Terada's pieces
const NAKAYA_ON_TERADA = 'aozora:053224-1';
const levelOf = (row) => (/^N[1-5]\+?$/u.test(row.authorLevel || '') ? row.authorLevel : null) ?? row.jlpt;
const stepOf = (row) => String(levelOf(row) || '').replace(/\+$/u, '');
// the brief's neighbour rules for the newest drop (N brief §3): no two neighbours share a field (the queue row's `fields`)
// or a style (its `style`, by genre — every news piece is one style); and the reviewers' two separations
const genreOf = (row, q) => (row?.lane === 'news' ? 'news' : /explainer/u.test(q.style) ? 'explainer' : /column|コラム/u.test(q.style) ? 'column'
  : /essay|随筆/u.test(q.style) ? 'essay' : /dialogue|対話/u.test(q.style) ? 'dialogue' : /history narrative/u.test(q.style) ? 'history' : q.style);
const APART = [['bunki-read-n3-transistor-class', 'bunki-read-n3-honda-quarter'], ['bunki-read-n3-transistor-class', 'bunki-read-n2-shima-4004'],
  ['bunki-read-n3-transistor-class', 'bunki-read-n1-neocognitron'], ['bunki-read-n2-sleep-memory', 'bunki-read-n2-forgetting-curve'],
  // N2 · Kimi (FIXES-batch-3): the rule of 72 is also taught in N's Honda dialogue; keep the two apart
  ['bunki-read-n3-rule-of-72', 'bunki-read-n3-honda-quarter']];
// 581be2e51: verify the printed heading against the packaged index, independently of the open page.
const SHELF_TITLES = new Map([...SOURCE_SHELF_ROWS, ...CANDIDATES].map(row => [row.id, nativeHeading(row).ja]));
const shownTitle = (row) => SHELF_TITLES.get(row.id);
const plusDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
async function shelfRowsAndCards(page, engine, lang) {
  const label = `${engine} ${lang} · N`;
  const rows = await page.evaluate(() => window.__SWEEP__.rows());
  const cards = await page.evaluate(() => window.__SWEEP__.cards());
  const day = await page.evaluate(() => window.__SWEEP__.day());
  const pick = await page.evaluate(() => window.__SWEEP__.todayPick());
  const shelfText = await page.evaluate(() => window.__SWEEP__.pageText());
  const byId = new Map(rows.map((row) => [row.id, row]));
  const hidden = [...new Set(rows.flatMap((row) => row.hidden))];
  const drop = rows.filter((row) => ORIGINALS.includes(row.id)).map((row) => row.id);
  // the shelf as drawn on four days running — the daily turn's four offsets — every card in DOM order, today's six included
  const collection = await shelfOrderCollection(page, SHELF_CONTRACT, SOURCE_SHELF_ROWS, { engine, lang, days: [0, 1, 2, 3].map((n) => plusDays(day, n)),
    controls: MODE === 'verify' && !NEGATIVE,
    visit: (d) => page.evaluate((x) => window.__SWEEP__.shelfOn(x), d),
    readDailyShelf: () => page.evaluate(() => window.__SWEEP__.shelfCards()),
  });
  const shelves = collection.shelves;
  // every level filter, and the cards it keeps
  const levels = [];
  for (const level of ['N5', 'N4', 'N3', 'N2', 'N1']) {
    await page.evaluate((x) => window.__SWEEP__.shelfLevel(x), level);
    levels.push({ level, cards: await page.evaluate(() => window.__SWEEP__.shelfCards()) });
  }
  await page.evaluate(() => window.__SWEEP__.shelfOn(null));
  const walked = [];
  for (const row of rows) {
    const seen = await page.evaluate(([id, title]) => window.__SWEEP__.openRow(id, title), [row.id, shownTitle(row)]);
    walked.push({ row, seen });
  }
  await page.evaluate(() => window.__SWEEP__.visit('shelf'));
  inventory.push({ engine, lang, room: 'rows-and-cards', day, pick, cards: cards.map(({ id, band, chips }) => ({ id, band, chips })),
    shelves: shelves.map(({ day: d, cards: all }) => ({ day: d, ids: all.map((c) => `${c.id}${c.band ? ` [${c.band}]` : ''}`) })),
    levels: levels.map(({ level, cards: kept }) => ({ level, ids: kept.map((c) => c.id) })),
    rows: walked.map(({ row, seen }) => ({ id: row.id, review: row.review, level: levelOf(row), chips: seen.chips, contexts: seen.contexts })) });
  if (MODE !== 'verify') return;
  check(`${label} the shelf's hand-chosen articles are the queue's (${ORIGINALS.length}, in ${DROPS.length} drops: ${DROPS.map((ids, i) => `${DROP_DAYS[i]} ${ids.length}`).join(', ')})`,
    drop.length === ORIGINALS.length && ORIGINALS.length > 0 && DROPS.length >= 2, `${drop.length} of ${ORIGINALS.length}`, `S02/${label}`);
  // N2 · the series the shelf holds, from the rows alone; a series with a member in the newest drop gathers there
  const seriesRows = rows.filter((row) => !row.folded && !row.candidate && seriesOf(row));
  // the rows the page holds as waiting for a choice are the built site's candidate rows, no more and no fewer
  const heldCandidates = sameSet(CANDIDATE_IDS, rows.filter((row) => row.candidate).map((row) => row.id));
  const series = [...new Set(seriesRows.map((row) => seriesOf(row).key))].map((key) => seriesRows.filter((row) => seriesOf(row).key === key))
    .filter((group) => group.length > 1);
  const bookOrder = (a, b) => (seriesOf(a).work === seriesOf(b).work ? seriesOf(a).cut - seriesOf(b).cut
    : String(a.addedAt || '') < String(b.addedAt || '') ? -1 : String(a.addedAt || '') > String(b.addedAt || '') ? 1 : 0);
  const pulled = new Set(series.filter((group) => group.some((row) => DROPS[0].includes(row.id)))
    .flatMap((group) => group.filter((row) => !DROPS[0].includes(row.id)).map((row) => row.id)));
  const blocks = [[...DROPS[0], ...pulled], ...DROPS.slice(1).map((ids) => ids.filter((id) => !pulled.has(id)))];
  const seriesPair = (a, b) => series.some((group) => {
    const ids = [...group].sort(bookOrder).map((row) => row.id);
    return ids.indexOf(b) === ids.indexOf(a) + 1 && ids.includes(a);
  });
  const newestNews = DROPS[0].map((id) => byId.get(id)).filter((row) => row.lane === 'news' && /^\d{4}-\d{2}-\d{2}$/u.test(row.date)).map((row) => row.date).sort().at(-1);
  for (const { day: d, cards: all } of shelves) {
    const ids = all.map((c) => c.id);
    const lead = byId.get(ids[0]);
    // the drops stand first, the newest whole (with what its series pulled in), then each older one whole; then the rest
    let at = 0;
    const drawnBlocks = blocks.map((block) => { const got = ids.slice(at, at + block.length); at += block.length; return got; });
    const vhEvidence = shelfEvidence({ ...SHELF_CONTRACT, ids });
    const blocksOk = blocks.every((block, i) => blockRosterHolds(block, drawnBlocks[i])) && vhEvidence.blocks;
    // the cards wearing the tag are exactly the texts that wait for a choice, each once, and all of them follow the last
    // of the shelf's own readings
    const tagged = all.filter((c) => c.candidate).map((c) => c.id);
    const firstTagged = all.findIndex((c) => c.candidate);
    const candidatesHold = heldCandidates && sameSet(CANDIDATE_IDS, tagged) && (firstTagged < 0 || all.slice(firstTagged).every((c) => c.candidate));
    check(`${label} ${d}: N.exact-roster every non-folded shelf row appears exactly once, and after them each text that waits for a choice (${CANDIDATE_IDS.length}), tagged, exactly once`,
      vhEvidence.roster && candidatesHold, `${tagged.length} of ${CANDIDATE_IDS.length} tagged, the first at ${firstTagged} · ${JSON.stringify(ids)}`, `S03/${label}/${shelves.findIndex(row => row.day === d)}`);
    const adjustedDrop = blocks.flat();
    const firstOther = ids.findIndex((id) => !adjustedDrop.includes(id));
    const lastDrop = Math.max(...adjustedDrop.map((id) => ids.indexOf(id)));
    check(`${label} ${d}: after the lead and the daily six, finish the newest group before N's group, then the inherited list`,
      drop.length > 0 && blocksOk && firstOther > lastDrop,
      JSON.stringify(all.slice(0, drop.length + 2).map((c) => `${c.id}${c.band ? ` [${c.band}]` : ''}`)), `S04/${label}/${shelves.findIndex(row => row.day === d)}`);
    check(`${label} ${d}: the shelf opens on the newest drop's newest dated news piece (${newestNews})`,
      !!newestNews && lead?.lane === 'news' && lead.date === newestNews && DROPS[0].includes(lead.id), `${ids[0]} · ${lead?.lane} · ${lead?.date}`, `S05/${label}/${shelves.findIndex(row => row.day === d)}`);
    const broken = drawnBlocks.flatMap((block) => block.slice(1).map((id, i) => [block[i], id])).filter(([a, b]) => {
      if (seriesPair(a, b)) return false;  // a series stands together, in book order
      const qa = ORIGINAL_ROWS.get(a), qb = ORIGINAL_ROWS.get(b);
      return !qa || !qb || qa.fields.some((f) => qb.fields.includes(f)) || genreOf(byId.get(a), qa) === genreOf(byId.get(b), qb)
        || APART.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
    }).map(([a, b]) => `${a}|${b}`);
    check(`${label} ${d}: within each drop no two neighbours share a field or a style (a series' own neighbours aside), and the reviewers' pairs stand apart`,
      blocksOk && broken.length === 0, broken.join(', '), `S06/${label}/${shelves.findIndex(row => row.day === d)}`);
    // series in book order: every series the shelf holds stands together, a later cut never before an earlier one
    const seriesTrouble = series.filter((group) => {
      const want = [...group].sort(bookOrder).map((row) => row.id);
      const start = ids.indexOf(want[0]);
      return start < 0 || want.some((id, i) => ids[start + i] !== id);
    }).map((group) => group.map((row) => `${row.id}@${ids.indexOf(row.id)}`).join(' '));
    check(`${label} ${d}: every series stands together in book order (${series.map((group) => `${seriesOf(group[0]).key} ×${group.length}`).join(', ')}) — a later cut never precedes its earlier one`,
      series.length >= 2 && seriesTrouble.length === 0 && vhEvidence.series, seriesTrouble.join(' | '), `S07/${label}/${shelves.findIndex(row => row.day === d)}`);
    const terada = series.find((group) => group.some((row) => row.id !== NAKAYA_ON_TERADA && /寺田/u.test(row.attribution)));
    const near = terada ? Math.min(...terada.map((row) => Math.abs(ids.indexOf(row.id) - ids.indexOf(NAKAYA_ON_TERADA)))) : Infinity;
    check(`${label} ${d}: Nakaya's portrait of Terada stands within two places of Terada's pieces (Kimi, FIXES-batch-4)`, near <= 2, `${near} places`, `S08/${label}/${shelves.findIndex(row => row.day === d)}`);
  }
  const fourDayOrder = shelfOrderVerdict(collection, blocks.flat().length);
  check(`${label} the lead and both groups keep one order on all four days`, fourDayOrder.order.passed,
    fourDayOrder.order.prefixes.map((o) => o.join(',').slice(0, 60)).join(' | '), `S09/${label}`, fourDayOrder.order);
  for (const mutation of fourDayOrder.controls) {
    controls.push(mutation);
    check(`${label} ${mutation.day}: VH1.control.${mutation.id}`, mutation.passed, JSON.stringify(mutation.premise || mutation.error),
      `S01/${label}/${shelves.findIndex((row) => row.day === mutation.day)}/${mutation.id}`);
  }
  const firstInherited = shelves.map(({ cards: all }) => all.find((c) => !c.band && !ORIGINALS.includes(c.id))?.id);
  const daily = shelves.map(({ cards: all }) => all.filter(c => c.band === 'today').map(c => c.id).join(','));
  check(`${label} the six change each day and the inherited list still turns across four days`,
    new Set(daily).size === 4 && new Set(firstInherited).size >= 2, JSON.stringify({ daily, firstInherited }), `S10/${label}`);
  check(`${label} Today's story is the shelf's lead`, !!pick && pick === shelves[0].cards[0]?.id, `${pick} (shelf lead ${shelves[0].cards[0]?.id})`, `S11/${label}`);
  // N (round 2; Codex A–E) · Today's reading offers the newest drop first, whatever the record holds: five in-memory
  // records, each restored. The expectation is the brief's rule, computed here from the rows' forms and the drawn order
  // (the drop as the shelf draws it, then the shelf after it) — never by calling the app's own selector
  const dropOrder = [...new Set(shelves[0].cards.map((c) => c.id).filter((id) => DROPS[0].includes(id)))];
  const nextOrder = [...new Set(shelves[0].cards.map((c) => c.id).filter((id) => DROPS[1].includes(id)))];
  const shelfOrder = [...new Set(shelves[0].cards.map((c) => c.id))];
  const formsOf = await page.evaluate((ids) => window.__SWEEP__.formsOf(ids), rows.map((row) => row.id));
  const overlap = (id, words) => (formsOf[id] || []).filter((f) => words.includes(f)).length;
  const bestIn = (pool, words) => pool.reduce((best, id) => (overlap(id, words) > overlap(best, words) ? id : best), pool[0]);
  const inherited = shelfOrder.filter((id) => !ORIGINALS.includes(id));
  const todayCase = async (name, record, want, rule) => {
    const seen = await page.evaluate((r) => window.__SWEEP__.todayUnder(r), record);
    const row = byId.get(seen.pick);
    check(`${label} Today ${name}: ${rule}`, !!seen.pick && seen.pick === want && seen.doors === 1 && !!row && seen.title === row.title,
      `picked ${seen.pick} (want ${want}) · drawn "${seen.title}" · ${seen.doors} door(s)`, `S12/${label}/${name.split(" ")[0]}`);
  };
  const tb = ['結核'];
  const tbInherited = inherited.filter((id) => overlap(id, tb));
  check(`${label} Today fixture: 結核 stands in an inherited story (${tbInherited.slice(0, 2).join(', ')}) and in no new one`,
    tbInherited.length > 0 && ORIGINALS.every((id) => !overlap(id, tb)), `${tbInherited.length} inherited`, `S13/${label}`);
  await todayCase('B saved 結核, the drops unread', { taken: tb }, bestIn(dropOrder, tb),
    'a new story — the drop\'s first, since none holds 結核 — never the inherited story that does');
  // C · a word one later new story holds, and some inherited story too: Today names that new story
  const cId = dropOrder.slice(1).find((id) => (formsOf[id] || []).some((f) => dropOrder.filter((x) => (formsOf[x] || []).includes(f)).length === 1
    && inherited.some((x) => (formsOf[x] || []).includes(f))));
  const cWord = cId && (formsOf[cId] || []).find((f) => dropOrder.filter((x) => (formsOf[x] || []).includes(f)).length === 1
    && inherited.some((x) => (formsOf[x] || []).includes(f)));
  check(`${label} Today fixture: a word only one later new story holds (${cWord} → ${cId})`, !!cId && !!cWord, String(cId), `S14/${label}`);
  if (cWord) await todayCase(`C saved ${cWord}`, { taken: [cWord] }, cId, `the one new story holding the saved word (${cId}), personalised within the drop`);
  // D · an aged record: the lead read, fifteen inherited stories read, and sixty saved words from inherited stories
  const aRead = [dropOrder[0], ...inherited.slice(0, 15)];
  const aWords = [...new Set(inherited.slice(0, 12).flatMap((id) => formsOf[id] || []))].slice(0, 60);
  const aPool = dropOrder.filter((id) => !aRead.includes(id));
  await todayCase('D aged record (lead read, 15 inherited read, 60 saved words)', { taken: aWords, readDone: aRead }, bestIn(aPool, aWords),
    'an unread new story — the one holding most of the saved words, first in the drop\'s order on a tie — never the read lead or an inherited story');
  // E1 (N2) · the newest drop read through: Today turns to the next drop, its first story as the shelf draws it (no saved
  // words), never an inherited one
  const pulledIds = [...pulled];
  await todayCase('E1 the newest drop read', { readDone: DROPS[0] }, nextOrder.filter((id) => !pulledIds.includes(id))[0] ?? nextOrder[0],
    'the next drop\'s first story — N\'s twenty follow the newest — never an inherited story');
  // E2 · every drop read through: Today falls back to an unread inherited story, a live door with its title
  const eSeen = await page.evaluate((r) => window.__SWEEP__.todayUnder(r), { readDone: ORIGINALS });
  const eRow = byId.get(eSeen.pick);
  check(`${label} Today E2 every drop read: an unread inherited story, drawn with its title, one door`,
    !!eRow && !ORIGINALS.includes(eSeen.pick) && !eRow.folded && eSeen.doors === 1 && eSeen.title === eRow.title,
    `picked ${eSeen.pick} · drawn "${eSeen.title}" · ${eSeen.doors} door(s)`, `S15/${label}`);
  const after = await page.evaluate(() => window.__SWEEP__.todayPick());
  check(`${label} Today's record is restored after the fixtures (the pick is the shelf's lead again)`, after === pick, `${after}`, `S16/${label}`);
  const stories = rows.filter((row) => !row.folded);
  let filtered = 0;
  for (const { level, cards: kept } of levels) {
    const want = stories.filter((row) => stepOf(row) === level).map((row) => row.id).sort();
    const got = kept.map((c) => c.id).sort();
    const off = kept.filter((c) => c.step !== level || c.chip.replace(/\+$/u, '') !== level).map((c) => `${c.id}:${c.chip}`);
    filtered += got.length;
    check(`${label} the ${level} filter keeps exactly the stories whose card shows ${level} (${want.length}), and every card it shows says ${level}`,
      JSON.stringify(got) === JSON.stringify(want) && off.length === 0, off.slice(0, 6).join(' | ') || `${got.length} cards`, `S17/${label}/${level}`);
  }
  check(`${label} the five level filters together show every story with a level, once`, filtered === stories.filter((row) => stepOf(row)).length,
    `${filtered} of ${stories.filter((row) => stepOf(row)).length}`, `S18/${label}`);
  const cardTrouble = cards.filter((card) => {
    const row = byId.get(card.id);
    return !row || card.chips.length !== 1 || (levelOf(row) && card.chips[0] !== levelOf(row)) || PROV_N.test(card.text);
  }).map((card) => `${card.id}:${card.chips.join('/')}`);
  check(`${label} every card (${cards.length}) carries one level — the written-for level where the row has one — and no provenance word`,
    cards.length === rows.filter((row) => !row.folded).length && cardTrouble.length === 0, cardTrouble.slice(0, 6).join(' | '), `S19/${label}`);
  const originals = drop.map((id) => byId.get(id));
  const labelled = originals.filter((row) => row.review !== null || row.pending || /検収前/u.test(row.sourceLabel) || row.learnerLabel !== row.sourceLabel ||
    PROV_N.test(`${row.sourceLabel} ${row.attribution} ${row.title} ${row.titleEn} ${row.context ?? ''}`)).map((row) => row.id);
  check(`${label} the originals carry no review value, no 検収前 and no provenance word in what the learner reads`, labelled.length === 0, labelled.join(', '), `S20/${label}`);
  const rowTrouble = [];
  for (const { row, seen } of walked) {
    const problems = [];
    if (!shownTitle(row) || seen.title !== shownTitle(row)) problems.push('not opened');
    if (seen.chips.length !== 1 || (levelOf(row) && seen.chips[0] !== levelOf(row))) problems.push(`level ${seen.chips.join('/')}`);
    if (row.context) {
      const [line] = seen.contexts;
      if (seen.contexts.length !== 1 || line.text !== row.context || !line.inCard || !line.placed || line.boxed) problems.push(`context ${JSON.stringify(seen.contexts)}`);
    } else if (seen.contexts.length) problems.push(`stray context ${JSON.stringify(seen.contexts)}`);
    const prov = seen.text.match(PROV_N);
    if (prov) problems.push(`provenance "${prov[0]}"`);
    const shown = hidden.filter((value) => seen.text.includes(value));
    if (shown.length) problems.push(`authoring drawn: ${shown.join(' / ')}`);
    if (problems.length) rowTrouble.push(`${row.id}: ${problems.join(', ')}`);
  }
  // N2 · every hand-chosen real text shows its credit and licence where the app shows a source's attribution (the reader's
  // footer): the whole attribution as written and the licence; for Global Voices (CC BY 3.0) that attribution states the
  // changes made to the text, and every declared spelling swap is named there
  const fold = (value) => String(value || '').replace(/\s+/gu, ' ').trim();
  const realTrouble = [];
  let realRead = 0;
  for (const { row, seen } of walked) {
    const kind = ORIGINAL_ROWS.get(row.id)?.kind;
    if (!kind || (kind === 'original' && !seriesOf(row))) continue;
    realRead += 1;
    const problems = [];
    if (!fold(seen.about).includes(fold(row.attribution))) problems.push('attribution not shown');
    if (!fold(seen.about).includes(fold(row.licence))) problems.push('licence not shown');
    if (kind === 'gv' && !(/omitted/u.test(seen.about) && /otherwise copied/u.test(seen.about))) problems.push('changes not stated');
    if (problems.length) realTrouble.push(`${row.id} (${kind}): ${problems.join(', ')}`);
  }
  check(`${label} every hand-chosen real text (${realRead}) shows its credit and licence in the reader's footer; Global Voices states its changes`,
    realRead >= 8 && realTrouble.length === 0, realTrouble.slice(0, 6).join(' | '), `S21/${label}`);
  const withContext = rows.filter((row) => row.context).length;
  check(`${label} every row read (${walked.length}): one level, no provenance, no authoring drawn; the context line on the ${withContext} rows that carry it, under the title, and on no other`,
    walked.length === rows.length && withContext > 0 && rowTrouble.length === 0, rowTrouble.slice(0, 6).join(' | '), `S22/${label}`);
  const onShelf = hidden.filter((value) => shelfText.includes(value));
  check(`${label} no row's authoring record is drawn on the shelf`, hidden.length > 0 && onShelf.length === 0, onShelf.join(' / '), `S23/${label}`);
}
const SOURCE_TEXT = '町の図書館に着くと、窓の近くに席があった。そこで友達と会い、次に読む本を選んだ。';
try {
  for (const [engine, browserType] of Object.entries(engines)) {
    const browser = await browserType.launch();
    browserVersions[engine] = browser.version();
    try {
      for (const lang of ['bi', 'ja']) {
        const context = await browser.newContext(phone);
        await silenceBrowserAudio(context);
        const page = await context.newPage();
        page.setDefaultTimeout(25_000);
        await verifyProvenanceScanner(page);
        if (lang === 'ja') await verifyChooserCaption(page);
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.route('**/corridor.js', async (route) => {
          const response = await route.fetch();
          await route.fulfill({ response, body: `${await response.text()}\n${BRIDGE}` });
        });
        const settle = async (ms = 500) => {
          await page.waitForTimeout(ms);
          await page.waitForFunction(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getTiming?.().iterations !== Infinity).length === 0, null, { timeout: 4000 }).catch(() => {});
        };
        const boot = async (query = '') => {
          await page.goto(`${host.origin}/index.html?ui=${lang}${query}`);
          await page.waitForFunction(() => document.body.dataset.ready === '1' && window.__SWEEP__?.ready(), null, { timeout: 90_000 });
          await settle(900);
        };
        const tap = async (selector) => {
          const target = page.locator(selector).first();
          await target.scrollIntoViewIfNeeded();
          const box = await target.boundingBox();
          if (!box) throw new Error(`no box for ${selector}`);
          await page.touchscreen.tap(box.x + box.width / 2, box.y + Math.min(box.height / 2, 30));
          await settle(450);
        };
        // G3 · a tap climbs the word's ladder: when the word's own reading is hidden, the first tap raises it in place.
        // Ladder (John, 10-19): a word set in text then sets its English under it, and only the next tap opens its card (the
        // sky's word goes from its reading to its card). A place that needs the card taps only once the rung before is seen,
        // never past the card. A reader word is found by its prose label (a word in a roving paragraph carries no aria-label
        // of its own until the keyboard selects it)
        const climbAt = async (doTap) => {
          const rungNow = (after) => page.waitForFunction((after) => (document.getElementById('mini') ? 'stage'
            : after.map((rung) => document.querySelector(`[data-ladder-rung="${rung}"]`) ? rung : null).find(Boolean) ?? null),
          after, { timeout: 6000 }).then((h) => h.jsonValue()).catch(() => null);
          await doTap();
          let rung = await rungNow(['reading', 'gloss']);
          if (rung === 'reading') {
            await doTap();
            rung = await rungNow(['gloss']);
          }
          if (rung === 'gloss') await doTap();
        };
        let shotN = 0;
        const word = '総理';
        const room = async (id, act, extra = null) => {
          const label = `${engine} ${lang} · ${id}`;
          try {
            await act();
          } catch (error) {
            check(`${label} · the room opens`, false, error.message, `S24/${label}`);
            return null;
          }
          if (NEGATIVE === 'chip' && id === 'reader') {
            await page.evaluate(() => {
              const chip = document.createElement('span');
              chip.className = 'status-chip';
              chip.textContent = 'Made by AI';
              (document.querySelector('.reader-meta') || document.querySelector('main')).append(chip);
            });
          }
          if (NEGATIVE === 'box' && id === 'today-cards') {
            // the negative control for T: the cards line filled as a key again (the base's look) — red here and only here
            await page.addStyleTag({ content: '#review-start { background: #1f3a5f !important; color: #fff !important; }' });
          }
          const chooserWord = lang === 'ja' && id === 'reader-card-menu' ? word : null;
          const found = await page.evaluate(scanPage, chooserWord);
          const more = extra ? await extra() : null;
          summary.rooms += 1;
          summary.P += found.provenance.length;
          summary.K += found.keeps.length;
          summary.Kone += found.keeps.filter((k) => k.one).length;
          summary.M += found.marks.length;
          let shot = null;
          if (SHOTS && engine === 'webkit') {
            shotN += 1;
            shot = join(out, 'rooms', `${String(shotN).padStart(2, '0')}-${lang}-${id}.png`);
            await page.screenshot({ path: shot });
          }
          if (chooserWord && !found.captions.length) {
            try { await openNewList(page); }
            catch (error) { found.captions.push({ where: '#mini', text: error.message }); }
          }
          summary.C += found.captions.length;
          inventory.push({ engine, lang, room: id, view: found.view, ...found, extra: more, shot });
          if (MODE === 'verify') {
            check(`${label} · P no provenance label`, found.provenance.length === 0, JSON.stringify(found.provenance), `S25/${label}`);
            check(`${label} · C no review caption`, found.captions.length === 0, JSON.stringify(found.captions), `S26/${label}`);
            check(`${label} · K every keep control is the one Save`, found.keeps.every((k) => k.one), JSON.stringify(found.keeps.filter((k) => !k.one)), `S27/${label}`);
            check(`${label} · M no registration or corner mark`, found.marks.length === 0, JSON.stringify(found.marks), `S28/${label}`);
          }
          return { found, more };
        };

        // T: Today's line read off the page — no box, none inside it; whether the cards line is there (a record with cards)
        const todayLine = () => page.evaluate(() => {
            const line = document.querySelector('#app main .today-line');
            // the paint's alpha, as either engine reports it: rgb()/rgba(), or WebKit's color(srgb r g b / a)
            const alpha = (c) => {
              const srgb = String(c).match(/color\(srgb [\d.]+ [\d.]+ [\d.]+(?: \/ ([\d.]+))?\)/u);
              if (srgb) return srgb[1] == null ? 1 : Number(srgb[1]);
              const m = String(c).match(/rgba?\(([^)]+)\)/u);
              if (!m) return 1;
              const p = m[1].split(/[ ,/]+/u).filter(Boolean);
              return p.length > 3 ? Number(p[3]) : 1;
            };
            // a box: three or more drawn sides, a lifting shadow, or a surface of its own (a filled key is a box too)
            const boxed = (n) => {
              const cs = getComputedStyle(n);
              const sides = ['Top', 'Right', 'Bottom', 'Left'].filter((s) => parseFloat(cs[`border${s}Width`]) > 0 && cs[`border${s}Style`] !== 'none').length;
              const r = n.getBoundingClientRect();
              // a hairline or an arrow's stroke paints, but it is no surface: a box is at least 12 px each way
              return r.width >= 12 && r.height >= 12 && (sides >= 3 || (cs.boxShadow !== 'none' && !/^inset/u.test(cs.boxShadow)) || alpha(cs.backgroundColor) > 0.08);
            };
            const inner = line ? [...line.querySelectorAll('*')].filter((n) => n.getClientRects().length && boxed(n)).map((n) => n.id || n.className || n.tagName) : [];
            const stars = [...document.querySelectorAll('.today-star')].filter((n) => !n.hidden).map((n) => ({ text: n.textContent, kind: n.className, why: n.dataset.why || '' }));
            return { line: !!line, lineBoxed: line ? boxed(line) : null, innerBoxes: inner, stars, cards: !!line?.querySelector('#review-start') };
          });
        await boot('&entry=shelf');
        // Read: the shelf, a story, its card, the card's Save menu, the page, the page's sentence and foot
        await room('shelf', async () => { await page.evaluate(() => window.__SWEEP__.visit('shelf')); await settle(700); });
        await shelfRowsAndCards(page, engine, lang);
        await room('reader', async () => { await page.evaluate(() => window.__SWEEP__.reader('スタートアップ')); await settle(900); }, () => page.evaluate(() => {
          const keep = document.getElementById('chrome-keep');
          return { barKeep: keep ? { text: keep.textContent.replace(/\s+/gu, ' ').trim(), one: keep.matches('button.save-one[data-save-one]'), shown: !!keep.getClientRects().length } : null };
        }));
        await room('reader-card', async () => { await climbAt(() => tap(`#reader .tok[data-prose-label="${word}"]`)); await page.locator('#mini').waitFor(); await settle(500); }, () => page.evaluate(() => {
          const keep = document.getElementById('chrome-keep');
          return { barKeep: keep ? { text: keep.textContent.replace(/\s+/gu, ' ').trim(), aria: keep.getAttribute('aria-label') || '', one: keep.matches('button.save-one[data-save-one]'),
            aside: keep.hasAttribute('data-aside') && keep.inert && getComputedStyle(keep).visibility === 'hidden' } : null };
        }));
        await room('page', async () => { await tap('#mini button.mini-word'); await page.locator('#sheet').waitFor(); await settle(1000); });
        await room('page-foot', async () => { await page.evaluate(() => { const s = document.getElementById('sheet'); s.scrollTop = s.scrollHeight; }); await settle(500); });
        await room('page-inside-card', async () => {
          await page.evaluate(() => { const s = document.getElementById('sheet'); s.scrollTop = 0; });
          // a word a reader can see: the teacher's quote is not drawn while its sentence already stands above (data-shown-above)
          const inner = page.locator('#sheet .tok, #sheet .japanese-lookup-word').filter({ hasText: /\p{Script=Han}/u, visible: true }).nth(1);
          await inner.scrollIntoViewIfNeeded();
          const b = await inner.boundingBox();
          await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await settle(600);
        });
        await room('reader-card-menu', async () => {
          await page.evaluate(() => window.__SWEEP__.closeLayers());
          await page.evaluate(() => window.__SWEEP__.reader('スタートアップ')); await settle(900);
          await climbAt(() => tap(`#reader .tok[data-prose-label="${word}"]`)); await page.locator('#mini-take').waitFor(); await settle(400);
          await tap('#mini-take'); await settle(700);
        });
        await page.evaluate(() => window.__SWEEP__.closeLayers());
        // a kanji's page, an idiom's, a grammar point's
        for (const [id, node] of [['page-kanji', { t: 'kanji', id: '海' }], ['page-grammar', null], ['page-idiom', null]]) {
          await room(id, async () => {
            if (node) await page.evaluate((n) => window.__SWEEP__.sheet(n), node);
            else if (id === 'page-grammar') await page.evaluate(() => window.__SWEEP__.grammar());
            else await page.evaluate(() => window.__SWEEP__.idiom());
            await page.locator('#sheet').waitFor(); await settle(800);
            await page.evaluate(() => { const s = document.getElementById('sheet'); s.scrollTop = s.scrollHeight; }); await settle(300);
          });
        }
        await room('stroke', async () => {
          await page.evaluate(() => window.__SWEEP__.closeLayers());
          await page.evaluate(() => window.__SWEEP__.stroke('海')); await page.locator('#stroke-page').waitFor(); await settle(900);
        });
        // Today, its sky and line; a star's card
        await room('today', async () => { await page.evaluate(() => { window.__SWEEP__.closeLayers(); window.__SWEEP__.visit('tray'); }); await settle(1100); },
          todayLine);
        await room('today-star-card', async () => {
          // Today's sky stands below the fold on a phone: a finger scrolls to the word first
          const star = page.locator('.today-star:not([hidden])').first();
          await climbAt(async () => { await star.scrollIntoViewIfNeeded(); const b = await star.boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await settle(450); });
          await page.locator('#mini[data-from="sky"]').waitFor(); await settle(500);
        });
        await room('universe', async () => { await page.evaluate(() => { window.__SWEEP__.closeLayers(); window.__SWEEP__.visit('drift'); }); await settle(1400); });
        // Learn, the deck's home, front and back (藍 and 墨), guided
        await room('learn', async () => { await page.evaluate(() => window.__SWEEP__.visit('dojo')); await settle(900); });
        const deckBar = () => page.evaluate(() => {
          const bar = document.querySelector('#app .kp-top-study');
          if (!bar) return null;
          const cs = getComputedStyle(bar);
          const parts = [...bar.querySelectorAll('button, .kp-count')].filter((n) => n.getClientRects().length).map((n) => ({ sig: n.id || n.className, color: getComputedStyle(n).color }));
          // Hfix-1B · the one report door stands in the bar's end slot while a card is up
          const bug = document.querySelector('#bunki-report-bug'), glyph = bug?.querySelector('svg')?.getBoundingClientRect(), band = bar.getBoundingClientRect();
          const door = bug && glyph?.width ? { color: getComputedStyle(bug).color, inBand: glyph.left >= band.left && glyph.right <= band.right && glyph.top >= band.top && glyph.bottom <= band.bottom } : null;
          return { bg: cs.backgroundColor, bgImage: cs.backgroundImage, parts, door, theme: document.documentElement.dataset.theme || '' };
        });
        for (const theme of ['hokusai', 'sumi']) {
          await room(`deck-home-${theme}`, async () => {
            await page.evaluate((t) => { window.__SWEEP__.theme(t); window.__SWEEP__.deck('n2'); }, theme);
            await page.locator('#app .kp').waitFor(); await settle(1200);
            // a sitting left open stays open through a host repaint: its ‹ goes home
            if (await page.locator('#app .kp-study #kp-quit').count()) { await page.locator('#kp-quit').click(); await page.locator('#app .kp-home').waitFor(); await settle(800); }
          });
          await room(`deck-front-${theme}`, async () => {
            const begin = page.locator('#app .kp-home button.kp-primary, #app .kp-home .kp-begin, #app button[data-kp="begin"]').first();
            if (await begin.count()) await begin.click(); else await page.getByRole('button', { name: /Begin|始める|はじめる/u }).first().click();
            await page.locator('#app .kp-study').waitFor(); await settle(1000);
          }, deckBar);
          await room(`deck-back-${theme}`, async () => { await tap('#kp-reveal'); await settle(900); }, deckBar);
          await room(`deck-back-card-${theme}`, async () => {
            const w = page.locator('#app .kp-study .kp-tok, #app .kp-study .kp-w').filter({ hasText: /\p{Script=Han}/u }).first();
            if (await w.count()) { const b = await w.boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await settle(700); }
          });
          await page.evaluate(() => window.__SWEEP__.closeLayers());
        }
        await page.evaluate(() => window.__SWEEP__.theme('hokusai'));
        await room('guided', async () => { await page.evaluate(() => window.__SWEEP__.visit('guided')); await settle(1500); });
        // 話す · Speak (Codex at acb125d2): the room at rest, Bridge, shadowing, the look back, its settings, its scenes and past talks
        const speakFresh = async () => { await page.evaluate(() => window.__SWEEP__.speak()); await page.waitForSelector('#speak-enso', { timeout: 15000 }); await settle(700); };
        for (const [id, act] of [
          ['speak', speakFresh],
          ['speak-bridge', async () => { await speakFresh(); await tap('[data-foot="bridge"]'); }],
          ['speak-shadow', async () => { await speakFresh(); await tap('[data-foot="shadow"]'); }],
          ['speak-lookback', async () => { await speakFresh(); await tap('[data-foot="end"]'); await settle(500); }],
          ['speak-settings', async () => { await speakFresh(); await tap('.speak-cost'); }],
          ['speak-scenes', async () => { await speakFresh(); await tap('.speak-scene-door'); }],
          ['speak-past', async () => { await speakFresh(); await tap('.speak-scene-door'); await tap('.speak-page-scenes > .speak-quiet'); await settle(600); }],
        ]) await room(id, act);
        // Words: search, results, kanji by shape, grammar, idioms, the word web
        await room('search', async () => { await page.evaluate(() => window.__SWEEP__.visit('search')); await settle(800); });
        await room('search-results', async () => { await page.evaluate(() => window.__SWEEP__.search('海')); await settle(1500); });
        for (const view of ['kanjidex', 'grammar', 'yoji', 'thesaurus']) await room(view, async () => { await page.evaluate((v) => window.__SWEEP__.visit(v), view); await settle(1000); });
        // lists and saved words, the reference library and an entry from it
        for (const view of ['list', 'saved', 'browse', 'levels']) await room(view, async () => { await page.evaluate((v) => window.__SWEEP__.visit(v), view); await settle(1000); });
        // Me, Settings, progress, the tests, lessons, the older rooms
        for (const view of ['me', 'settings', 'kagami', 'srs-stats', 'mock', 'tests', 'lessons', 'archive', 'feed', 'publisher', 'source-inbox', 'airead', 'sentence-practice', 'ai', 'probe', 'review'])
          await room(view, async () => { await page.evaluate((v) => window.__SWEEP__.visit(v), view); await settle(1000); });
        // a source of his own, read with text selected: what keeps the selected text (with its source) is a Save too
        const sourceSelection = async () => {
          await page.evaluate(() => window.__SWEEP__.visit('source-inbox'));
          await settle(700);
          await page.locator('#source-capture-text').fill(SOURCE_TEXT);
          await page.locator('#source-capture-save').click();
          await page.locator('#source-reader-body').waitFor();
          await settle(600);
          await page.evaluate(() => window.__SWEEP__.selectIn('#source-reader-body', '図書館'));
          await page.waitForFunction(() => document.querySelector('#source-context-save')?.disabled === false);
          await settle(300);
        };
        await room('source-reader-selection', sourceSelection);
        // the report form
        await room('report-form', async () => {
          await page.evaluate(() => window.__SWEEP__.visit('shelf'));
          await settle(600);
          await page.locator('#bunki-report-bug').click();
          await page.locator('dialog.br-sheet[open]').waitFor(); await settle(500);
        });
        await page.evaluate(() => document.querySelector('dialog.br-sheet[open]')?.close());
        if (MODE === 'verify') {
          // K · one behaviour on every kind of place a Save stands: a card (the reader's, the sky's), a row (the page's
          // sentence), a bar (the page's, the reader's) — one press opens its menu, which covers nothing in reach. SAVE
          // (2026-11-11, ask first, save second): the menu is the chooser and the press keeps nothing; the item is then kept
          // by its first place (Review, or a sentence's tutor page), as the press used to keep it, for the rooms after
          const menu = async (id, scope, prepare, save) => {
            const label = `${engine} ${lang} · K ${id}`;
            try {
              await prepare();
              const before = await page.evaluate(reachable, scope);
              if (NEGATIVE === 'cover') {
                // the negative control: the page no longer steps down for a bar's drawer — the drawer lies over the page
                await page.addStyleTag({ content: "html[data-save-drawer] :is(#app > .chrome, #sheet > .sheet-bar) { margin-bottom: 0 !important; }" });
              }
              const was = await page.evaluate((sel) => document.querySelector(sel)?.getAttribute('aria-pressed') ?? null, save);
              await tap(save);
              await page.waitForSelector('#vocabulary-list-popover', { timeout: 6000 });
              await settle(500);
              const state = await page.evaluate((sel) => {
                const b = document.querySelector(sel);
                return b ? { pressed: b.getAttribute('aria-pressed'), expanded: b.getAttribute('aria-expanded'), text: b.textContent.replace(/\s+/gu, ' ').trim() } : null;
              }, save);
              const cover = await page.evaluate(coveredBy, { before, scope });
              check(`${label} · one press opens its chooser and keeps nothing`, state?.pressed === was && state.expanded === 'true' && cover.open,
                JSON.stringify({ was, state, place: cover.place }), `S29/${label}`);
              check(`${label} · its menu covers no control that was in reach`, cover.open && cover.checked > 0 && cover.covered.length === 0,
                JSON.stringify(cover), `S30/${label}`);
              await tap('#vocabulary-list-popover :is(#mini-review, #save-chooser-home)');
              await page.waitForSelector('#vocabulary-list-popover', { state: 'detached', timeout: 6000 }).catch(() => {});
              await settle(400);
            } catch (error) {
              check(`${label} · one press opens its chooser and keeps nothing`, false, error.message, `S29/${label}`);
            }
            await page.keyboard.press('Escape');
            await settle(250);
            await page.evaluate(() => window.__SWEEP__.closeLayers());
            await settle(300);
          };
          const story = async (y) => {
            await page.evaluate(() => window.__SWEEP__.closeLayers());
            await page.evaluate(() => window.__SWEEP__.reader('スタートアップ'));
            await settle(900);
            await page.evaluate((top) => window.scrollTo(0, top), y);
            await settle(400);
          };
          await menu('the reader card', '#mini', async () => {
            await story(0);
            await climbAt(() => tap('#reader .tok[data-prose-label="出席"]'));
            await page.locator('#mini-take').waitFor();
            await settle(400);
          }, '#mini-take');
          await menu("the reader's bar", null, async () => {
            await story(260);
            await climbAt(() => tap('#reader .tok[data-prose-label="官邸"]'));
            await page.locator('#mini').waitFor();
            await page.keyboard.press('Escape');
            await settle(400);
          }, '#chrome-keep');
          const wordPage = async () => {
            await story(0);
            await climbAt(() => tap('#reader .tok[data-prose-label="総理大臣"][data-index="12"][data-index-end="13"]'));
            await page.locator('#mini button.mini-word').waitFor();
            await tap('#mini button.mini-word');
            await page.locator('#sheet .sheet-bar').waitFor();
            await settle(1100);
          };
          await menu("the page's bar", null, async () => {
            await wordPage();
            await page.evaluate(() => { document.getElementById('sheet').scrollTop = 300; });
            await settle(400);
          }, '#sheet-take');
          await menu("the page's sentence", '#sheet', async () => {
            await wordPage();
            await page.evaluate(() => document.querySelector('#sheet .teacher-save')?.scrollIntoView({ block: 'center' }));
            await settle(400);
          }, '#sheet .teacher-save');
          await menu("the source's selection", null, sourceSelection, '#source-context-save');
          await menu('the sky card', '#mini', async () => {
            await page.evaluate(() => { window.__SWEEP__.closeLayers(); window.__SWEEP__.visit('tray'); });
            await settle(1100);
            const star = page.locator('.today-star:not([hidden])').first();
            await climbAt(async () => { await star.scrollIntoViewIfNeeded(); const b = await star.boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await settle(450); });
            await page.locator('#mini[data-from="sky"] #mini-take').waitFor();
            await settle(500);
          }, '#mini[data-from="sky"] #mini-take');
          // T again, with cards waiting (the words the Saves above kept): the cards line is there and still no box
          await room('today-cards', async () => {
            await page.evaluate(() => { window.__SWEEP__.closeLayers(); window.__SWEEP__.visit('tray'); });
            await settle(1100);
          }, todayLine);
        }
        // the layout under test: its five places
        await page.evaluate(() => window.__SWEEP__.layout('places'));
        for (const view of ['dojo', 'shelf', 'search', 'tests', 'me']) await room(`places-${view}`, async () => { await page.evaluate((v) => window.__SWEEP__.visit(v), view); await settle(900); });
        await page.evaluate(() => window.__SWEEP__.layout('current'));
        if (MODE === 'verify') check(`${engine} ${lang} · no page errors on the walk`, errors.length === 0, errors.join(' | '), `S32/${engine} ${lang}`);
        await context.close();
      }
    } finally {
      await browser.close();
    }
  }

  if (MODE === 'verify') {
    // B: the reader's bar carries the labelled keep, on the one Save path
    for (const row of inventory.filter((r) => r.room === 'reader' || r.room === 'reader-card')) {
      const keep = row.extra?.barKeep;
      const label = `${row.engine} ${row.lang} · ${row.room}`;
      check(`${label} · B the bar carries the keep control, labelled in words, the one Save`,
        !!keep && keep.one && /\S{2,}/u.test(keep.text) && (row.lang === 'ja' ? /保存/u.test(keep.text) : /\bSave/u.test(keep.text)), JSON.stringify(keep), `S33/${label}`);
      // Hfix-1A · one Save on screen: with the card open the keep stands aside (hidden, its room kept, inert), still naming it
      if (row.room === 'reader-card') check(`${label} · B it names the word last touched (総理), standing aside while the card stands`, !!keep && keep.text.includes('総理') && keep.aside, JSON.stringify(keep), `S34/${label}`);
    }
    // D: the deck's bar is a band in the world's deep pigment; its words at 4.5:1 on it
    for (const row of inventory.filter((r) => /^deck-(front|back)-(hokusai|sumi)$/u.test(r.room))) {
      const bar = row.extra;
      const label = `${row.engine} ${row.lang} · ${row.room}`;
      const solid = !!bar && /^(rgb\(|color\(srgb )/u.test(bar.bg) && !/, 0\)$| \/ 0\)$/u.test(bar.bg);
      const dark = solid && contrast(bar.bg, 'rgb(255, 255, 255)') >= 7;
      check(`${label} · D the deck's bar is a solid deep band`, solid && dark, JSON.stringify(bar), `S35/${label}`);
      const low = bar && solid ? Math.min(...bar.parts.map((p) => contrast(p.color, bar.bg))) : 0;
      // Hfix-1B · Remove left the bar for the card's back (the lead's ruling on HG-5, which supersedes the older "back, count
      // and Remove" row that held this id): the bar holds exactly its back and count, each at 4.5:1 on the band
      const sigs = (bar?.parts || []).map((p) => p.sig);
      check(`${label} · D its back and count hold 4.5:1 on the band, and nothing else is on it (no Remove)`,
        solid && JSON.stringify(sigs) === JSON.stringify(['kp-quit', 'kp-count']) && low >= 4.5, `${low.toFixed(2)}:1 ${JSON.stringify(bar?.parts)}`, `S36/${label}`);
      // Hfix-1B (§7 line 28, HG-1): the quiet report door is in the band's end slot, its glyph at 3:1 or more on it (a graphic)
      const doorRatio = bar?.door && solid ? contrast(bar.door.color, bar.bg) : 0;
      check(`${label} · D the quiet report door stands in the band's end slot, its glyph at 3:1 or more on it`,
        solid && !!bar.door?.inBand && doorRatio >= 3, `${doorRatio.toFixed(2)}:1 ${JSON.stringify(bar?.door)}`, `S39/${label}`);
    }
    // T: Today's line is one surface, no box inside it
    for (const row of inventory.filter((r) => r.room === 'today' || r.room === 'today-cards')) {
      const t = row.extra;
      const label = row.room === 'today' ? "T Today's line is no box and holds none" : "T with cards waiting, Today's cards line is there, no box and none inside";
      check(`${row.engine} ${row.lang} · ${label}`, !!t && t.line && t.lineBoxed === false && t.innerBoxes.length === 0 && (row.room === 'today' || t.cards),
        JSON.stringify({ line: t?.lineBoxed, inner: t?.innerBoxes, cards: t?.cards }), `S37/${row.engine} ${row.lang}/${row.room}`);
    }
    // the walk itself: every room was reached (a room that does not open cannot hide an instance)
    check('the walk reached every room in both languages and both engines', summary.rooms >= Object.keys(engines).length * 2 * 50, `${summary.rooms} rooms`, 'S38/all');
  }
  const failed = checks.filter((c) => !c.pass);
  console.log(`inventory: ${summary.rooms} rooms · provenance ${summary.P} · captions ${summary.C} · keep controls ${summary.K} (one Save ${summary.Kone}) · marks ${summary.M}`);
  if (MODE === 'verify') {
    console.log(failed.length ? `SWEEP FAIL — ${failed.length} of ${checks.length}` : `SWEEP PASS — ${checks.length} checks`);
    if (failed.length) process.exitCode = 1;
  } else console.log(`SWEEP INVENTORY — ${inventory.length} room scans written`);
} finally {
  const expectedCases = sweepExpectedIds(Object.keys(engines).length === 2 ? 'all' : Object.keys(engines)[0]);
  const observedCases = checks.map(row => row.id);
  const verdict = scopeResult({ expected: expectedCases, observed: observedCases, passed: checks.length > 0 && checks.every(row => row.pass), diagnostic: SCOPE.diagnostic });
  const complete = verdict.complete;
  if (!NEGATIVE && MODE === 'verify' && !complete) process.exitCode = 1;
  writeFileSync(join(out, 'sweep.json'), `${JSON.stringify({ schemaVersion: 2, runId, expectedCases, observedCases, complete, artifactSha256: identity.artifactSha256, gitSha: identity.gitSha, sourceDirty: identity.sourceDirty, engines: Object.keys(engines), browserVersions, verifierSha256: createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex'),
    requestedScope: MODE, selectors: SCOPE.selectors, selectedPassed: checks.length > 0 && checks.every(row => row.pass),
    fullAcceptance: verdict.fullAcceptance,
    mode: MODE, negative: NEGATIVE, summary, checks, inventory, controls }, null, 1)}\n`);
  await host.close();
  if (!process.exitCode && SCOPE.diagnostic) process.exitCode = 3;
}
assert(MODE === 'inventory' || checks.length > 0, 'at least one check ran');
