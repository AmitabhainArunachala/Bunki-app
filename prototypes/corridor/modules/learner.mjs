/** learner seam: split out of corridor.js (G3); now edited here directly. */
import { readingTitle } from './reader-english.mjs';
import { occurrenceSentence } from './second-encounter.mjs';
import { refreshLearningLevel, attachMeSource, wordPref, $, voiceSettingsBlock, AI_EVIDENCE_ROLES, D, DRAFT_KEY, GRAMMAR, ME_DECKS, ME_FIELDS, ME_MONTHS_EN, ME_N1_SITTING, PLACES_TABS, PRIMARY_TABS, REGISTER_LINE_DOORS, REGISTER_ROOM_DOORS, ROOM_IDS, ROOM_NAMES, S, SVG_NS, THEME_STORE, THEME_UI, WORD_BRUSH, WORD_BRUSH_KEY, WORD_VOICE, WORD_VOICE_KEY, bi, biLabel, contrastOf, el, fieldsDeckHome, finiteNumber, flowText, foundationDoor, logicalArchiveRows, meDeckIndex, meNum, meSealsPart, nonEmptyString, optional, owns, passage, paintKeptCount, placesLayout, plainRecord, render, roomTransition, safeJsonValue, savedAnswerFor, setLayout, setWordPref, srsKey, tx, validStoreEnvelope, wordBrush, setReadHighlight, wordHighlight, wordVoice } from '../corridor.js';
import { dayKey, helpByMonth } from './drift.mjs';
import { articleReadChars } from './library.mjs';
import { VOICE_WORDS } from './voice-lines.mjs';

function mergeGrammar(harvested) {
  const norm = (p) => p.replace(/[〜～\s（）()]/g, '');
  const have = new Set(GRAMMAR.map((g) => norm(g.p)));
  const extra = (harvested || []).filter((g) => !have.has(norm(g.p)));
  const order = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };
  return [...GRAMMAR, ...extra].sort((a, b) => (order[a.lv] ?? 9) - (order[b.lv] ?? 9));
}

function readRecordDrafts() {
  try { const value = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || '{}'); return plainRecord(value) ? value : {}; }
  catch { return {}; }
}

function portableRecord(record) {
  return Object.fromEntries(Object.entries(record).filter(([key]) => !['ai', 'aiEvidence', 'recordGeneration'].includes(key)));
}

function meHelpLine() {
  const signal = helpByMonth();
  const line = el('p', 'me-help');
  line.id = 'me-help';
  const since = signal ? meDate(new Date(signal.since), true) : null;
  const month = signal?.months[0];
  // the line stands once there is a number (tighten pass, 2026-11-10); before that the book's own lede speaks
  if (!month) return null;
  const [year, mm] = month.month.split('-').map(Number);
  const label = bi() ? new Date(year, mm - 1, 1).toLocaleDateString('en-GB', { month: 'long' }) : `${mm}月`;
  const per = month.per1000 === null ? '—' : month.per1000.toFixed(1);
  line.append(el('b', 'me-help-n', per), el('span', 'me-help-l', tx('千字あたりの手助け', 'help per 1,000 characters')),
    el('span', 'me-help-m', tx(
      `${label}・はじめて読み終えた ${month.articles} 編、${month.chars.toLocaleString('ja-JP')} 字、調べた語 ${month.help}${month.level ? `・平均 ${month.level}` : ''}。${since}から数えた目安で、証明ではない`,
      `${label} · ${month.articles} first reading${month.articles === 1 ? '' : 's'}, ${month.chars.toLocaleString('en-GB')} characters, ${month.help} word${month.help === 1 ? '' : 's'} asked${month.level ? ` · about ${month.level}` : ''} · counted since ${since}; a signal, not proof`)));
  return line;
}

function syncTrayCount() {
  paintKeptCount();
  const tray = document.getElementById('tray');
  if (!tray) return;
  const saved = S.taken.length;
  const count = tray.querySelector('.tray-count');
  if (count) count.textContent = String(saved);
  tray.dataset.count = String(saved);
  const name = tx(`今日 · 保存した語 ${saved}`, `Today · ${saved} saved word${saved === 1 ? '' : 's'}`);
  tray.setAttribute('aria-label', name);
  tray.title = name;
}

function validArchiveTurn(row) {
  return plainRecord(row) && safeJsonValue(row) && nonEmptyString(row.surface) &&
    AI_EVIDENCE_ROLES.has(row.role) && typeof row.content === 'string' &&
    Number.isSafeInteger(row.ts) && row.ts > 0 && optional(row, 'model', nonEmptyString) &&
    optional(row, 'xid', nonEmptyString) && optional(row, 'contextRef', nonEmptyString) &&
    optional(row, 'id', (id) => (Number.isSafeInteger(id) && id > 0) || nonEmptyString(id));
}

function validArchiveRows(rows) {
  if (!Array.isArray(rows) || !rows.every(validArchiveTurn)) return false;
  const keys = rows.filter((row) => owns(row, 'id')).map((row) => JSON.stringify(row.id));
  return new Set(keys).size === keys.length;
}

function storedArchiveRow(row) {
  return plainRecord(row) && row.format === 'kairo-archive-row' && row.v === 1 &&
    Number.isSafeInteger(row.id) && row.id > 0 &&
    Object.keys(row).every((key) => ['format', 'v', 'id', 'turn'].includes(key)) && validArchiveTurn(row.turn);
}

function validStoredArchiveRows(rows) {
  try {
    logicalArchiveRows(rows);
    return rows.every((row) => storedArchiveRow(row) || validArchiveTurn(row)) &&
      new Set(rows.map((row) => JSON.stringify(row.id))).size === rows.length;
  } catch { return false; }
}

function validImportJournal(journal) {
  if (!plainRecord(journal) || journal.v !== 1 || journal.id !== 'active' || !nonEmptyString(journal.token) ||
    !(journal.beforeText === null || typeof journal.beforeText === 'string') || typeof journal.afterText !== 'string' ||
    journal.beforeText === journal.afterText || !validStoredArchiveRows(journal.beforeRows) || !validStoredArchiveRows(journal.afterRows)) return false;
  try { const record = JSON.parse(journal.afterText); return validStoreEnvelope(record) && record.recordGeneration === journal.token; }
  catch { return false; }
}

function updateMeasurements() {
  const out = $('#measure');
  if (!out) return;
  const probe = $('.shelf-snippet') || $('.sig-name') || $('.crumb');
  const reader = $('#reader') || $('.reader') || $('.shelf-title');
  const faint = probe ? contrastOf(probe) : null;
  const ink = $('.view-title') ? contrastOf($('.view-title')) : null;
  const readerPx = reader ? Math.round(parseFloat(getComputedStyle(reader).fontSize)) : null;
  const chromePx = Math.round(parseFloat(getComputedStyle(document.querySelector('.crumb')).fontSize));
  out.textContent = tx(
    `測定：淡色 ${faint ?? '—'}:1 · 本文墨 ${ink ?? '—'}:1 · 焦点 ${readerPx ?? '—'}px / 周辺 ${chromePx}px`,
    `measured: faint text ${faint ?? '—'}:1 · body ink ${ink ?? '—'}:1 · focus ${readerPx ?? '—'}px vs chrome ${chromePx}px`,
  );
}

function themeId() {
  let stored = '';
  try {
    stored = localStorage.getItem(THEME_STORE) || '';
  } catch {
    stored = '';
  }
  if (THEME_UI.some((t) => t.id === stored)) return stored;
  try {
    if (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) return 'yoru';
  } catch {
    /* no matchMedia */
  }
  return 'hokusai';
}

function themeIx() {
  return Math.max(0, THEME_UI.findIndex((t) => t.id === themeId()));
}

function primaryTabs() {
  return placesLayout() ? PLACES_TABS : PRIMARY_TABS;
}

/* ---- the learner's own test goal: asked once, kept on this device, outside the study record ---- */
export const ME_GOAL_KEY = 'bunki-goal-v1';
const ME_LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'];
/** session only: the level picked while a goal is being chosen, and whether the plate is being changed */
let meGoalDraft = null;
let meGoalEditing = false;

/** The JLPT is held on the first Sunday of July and of December: a sitting is a year and one of those months. */
function meSittingDate(sitting) {
  const first = new Date(sitting.year, sitting.month, 1);
  return new Date(sitting.year, sitting.month, 1 + ((7 - first.getDay()) % 7));
}

/** The next sittings from today, soonest first. */
function meSittings(n = 4, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const out = [];
  for (let year = today.getFullYear(); out.length < n; year += 1) {
    for (const month of [6, 11]) {
      if (out.length < n && meSittingDate({ year, month }) >= today) out.push({ year, month });
    }
  }
  return out;
}

/** null: never asked · { none: true }: no test · { level, year, month }: a test and its sitting */
function meGoal() {
  try {
    const g = JSON.parse(localStorage.getItem(ME_GOAL_KEY) || 'null');
    if (g?.v !== 1) return null;
    if (g.none === true) return { none: true };
    if (ME_LEVELS.includes(g.level) && Number.isInteger(g.year) && (g.month === 6 || g.month === 11)) {
      return { level: g.level, year: g.year, month: g.month };
    }
  } catch { /* no storage: the plate asks again */ }
  return null;
}

function meSetGoal(goal) {
  try {
    localStorage.setItem(ME_GOAL_KEY, JSON.stringify({ v: 1, ...goal }));
  } catch { /* no storage: the choice lasts for this page only */ }
  refreshLearningLevel(goal);
}

/** Whole days from today to a date: 0 on the day, negative once it has passed. */
function meDaysTo(date, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((date - today) / 86400000);
}

function meDeckLedger(id) {
  try {
    const raw = JSON.parse(localStorage.getItem(`bunki-cloze:${id}`) || 'null');
    // only a ledger the deck player itself would read (its format, version and deck)
    return raw && raw.format === 'bunki-cloze-state' && raw.version === 1 && raw.deckId === id &&
      raw.cards && typeof raw.cards === 'object' && !Array.isArray(raw.cards) && Object.keys(raw.cards).length ? raw : null;
  } catch {
    return null;
  }
}

/** Under shared study the decks' record is the one both apps keep; a deck with no shared contract keeps its own ledger.
 * `shared` is the app's word on that: which decks the shared record holds, or null when it is not in charge.
 * `waiting`: the record is there and not read yet, so nothing is claimed about the deck until it is. */
const ME_REREAD_MS = 10_000;
let meFailure = null;
let meReading = null;
let meBook = null;
const meBindings = new WeakMap();
const meReturnRows = new WeakMap();
const meHost = () => window.bunkiSharedStudyHost || null;
// A cooldown limits automatic visits. It is never authority to show old numbers.
const meMasked = () => !!meFailure && meFailure.host === meHost();
const meUnread = () => meMasked() && (!meFailure.offline || meOffline()) && Date.now() - meFailure.at < ME_REREAD_MS;
const meOffline = () => window.navigator?.onLine === false;

function meDecks(shared) {
  const collect = (adapter) => ME_DECKS.map(({ id }) => {
    if (!shared?.(id)) return { id, ledger: meDeckLedger(id), index: undefined };
    return { id, ledger: adapter?.record(id) ?? null, waiting: !adapter, unread: !adapter && meMasked(), index: undefined, shared: true };
  });
  if (!shared || meMasked()) return collect(null);
  try { return collect(window.__BUNKI_STUDY_BRIDGE__?.getAdapter?.()); }
  catch {
    meFailure = { host: meHost(), at: Date.now(), offline: meOffline() };
    return collect(null);
  }
}

function meCarryReturns(old, fresh, active) {
  const picked = meReturnRows.get(active);
  const open = new Set([...old.querySelectorAll('.me-home-w[aria-expanded="true"],.me-card-context[aria-expanded="true"]')]
    .map(node => meReturnRows.get(node)?.key).filter(Boolean));
  if (!picked && !open.size) return null;
  let target = null;
  for (const node of fresh.querySelectorAll('.me-home-w[aria-expanded],.me-card-context[aria-expanded]')) {
    const row = meReturnRows.get(node);
    if (open.has(row?.key)) row.paint(true);
    if (row && row.key === picked?.key) target = node;
  }
  return target;
}

function meRefreshVisible() {
  if (!meBook?.isConnected) return;
  const binding = meBindings.get(meBook);
  if (!binding) { render(); return; } // legacy plain book
  if (binding.host !== meHost()) return;
  const old = meBook;
  const doc = old.ownerDocument;
  const active = old.contains(doc.activeElement) ? doc.activeElement : null;
  const part = active?.closest('[data-me-part]')?.dataset.mePart;
  const index = active ? [...(active.closest('[data-me-part]') || old).querySelectorAll('button')].indexOf(active) : -1;
  const anchor = active || [...old.querySelectorAll('[data-me-part]')].find(n => n.getBoundingClientRect().bottom > 60);
  const top = anchor?.getBoundingClientRect().top;
  const pin = anchor?.dataset.mePart;
  binding.repaint();
  if (!meBook?.isConnected || meBook === old) return;
  const same = active?.id && doc.getElementById(active.id);
  const region = part && [...meBook.querySelectorAll('[data-me-part]')].find(n => n.dataset.mePart === part);
  const returned = meCarryReturns(old, meBook, active);
  const candidate = meReturnRows.has(active) ? returned :
    index < 0 ? null : (region || meBook).querySelectorAll('button')[index];
  const target = same && meBook.contains(same) ? same :
    candidate && candidate.closest('[data-me-part]')?.dataset.mePart === part &&
    candidate.textContent === active?.textContent && !candidate.disabled ? candidate :
    meBook.querySelector('.me-retry, [data-me-review]:not([hidden]), #me-goal-change');
  const carried = pin && [...meBook.querySelectorAll('[data-me-part]')].find(n => n.dataset.mePart === pin);
  if (active) {
    if (!target) meBook.tabIndex = -1;
    (target || meBook).focus({ preventScroll: true });
  }
  const landing = active ? target : carried;
  if (landing && top != null && (active || top < 72)) {
    const dy = landing.getBoundingClientRect().top - top;
    if (Math.abs(dy) > 1) window.scrollBy(0, dy);
  }
}

function meRetry(book, manual = false) {
  const binding = book && meBindings.get(book);
  if (!book?.isConnected || book !== meBook || !binding || binding.host !== meHost()) return;
  const button = book.querySelector('.me-retry');
  if (meReading?.host === binding.host) {
    // Connection returned while the previous asynchronous read was failing.
    if (!manual) meReading.online = true;
    return;
  }
  if (!meMasked() || (!manual && meOffline())) return;
  if (button) {
    button.setAttribute('aria-disabled', 'true');
    button.setAttribute('aria-busy', 'true');
    button.textContent = tx('確認中…', 'Checking…');
  }
  void meReadShared(book, binding.shared, true);
}

if (typeof window !== 'undefined') {
  window.addEventListener?.('online', () => meRetry(meBook));
}

// A single live view and one flight per host. Refresh reads the current local
// Study projection. Success is not evidence of remote acknowledgement.
async function meReadShared(book, shared, retry = false) {
  meBook = shared ? book : null;
  const host = meHost();
  if (!shared || meReading?.host === host || (!retry && meUnread())) return;
  const flight = meReading = { host, online: false };
  const bridge = window.__BUNKI_STUDY_BRIDGE__;
  const current = () => meReading === flight && host === meHost();
  let changed = false;
  try {
    const open = bridge?.getAdapter?.();
    // Defer automatic cold imports while offline. An explicit retry may still
    // work from a packaged host. Try a warm adapter or installed worker normally.
    if (!open && !retry && meOffline() && !window.navigator?.serviceWorker?.controller) {
      await Promise.resolve();
      throw Error('offline');
    }
    const before = meMasked() ? null : open?.backend.readProjection();
    const adapter = open ?? (await bridge.loadAdapter());
    if (!current()) return;
    await adapter.backend.refresh();
    if (!current()) return;
    if (bridge.getAdapter?.() !== adapter) throw Error('adapter replaced');
    const after = adapter.backend.readProjection();
    if (!after || after.error || after.updateRequired || !Array.isArray(after.pending)) throw Error('unavailable');
    changed = meMasked() || !before || before.appliedSeq !== after.appliedSeq ||
      before.pending.length !== after.pending.length || after.pending.some((id, i) => id !== before.pending[i]);
    meFailure = null;
  } catch {
    if (!current()) return;
    meFailure = { host, at: Date.now(), offline: meOffline() };
    changed = true;
  } finally {
    const again = current() && flight.online && meMasked() && !meOffline();
    try { if (changed && current()) meRefreshVisible(); }
    finally { if (meReading === flight) meReading = null; }
    if (again && meHost() === host) meRetry(meBook);
  }
}

function meDeckWords(id, onReady) {
  const have = meDeckIndex.get(id);
  if (have && !(have instanceof Promise)) return have;
  if (!have) {
    const packed = window.__CORRIDOR_BUNDLE__?.[`decks/${id}`] || window.__KP_DECKS__?.[id];
    const got = packed ? Promise.resolve(packed)
      : fetch(new URL(`decks/${id}/deck.json`, document.baseURI)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`deck ${id} ${r.status}`))));
    meDeckIndex.set(id, got.then((deck) => {
      const cards = new Map();
      const groups = {};
      for (const w of deck.words || []) {
        if (w.group) groups[w.group] = (groups[w.group] || 0) + 1;
        for (const c of w.cards || []) cards.set(c.id, { word: w.id, term: w.term, reading: w.reading || '', group: w.group || '' });
      }
      const groupList = (deck.groups || []).filter((g) => groups[g.id]).map((g) => ({ id: g.id, ja: g.titleJa || g.id, en: g.titleEn || g.id }));
      const index = { cards, total: (deck.words || []).length, groups, groupList, ja: deck.titleJa || '', en: deck.titleEn || '' };
      meDeckIndex.set(id, index);
      return index;
    }).catch(() => {
      meDeckIndex.set(id, null);
      return null;
    }));
  }
  meDeckIndex.get(id).then(onReady);
  return undefined;
}

function meDate(t, year = false) {
  const d = new Date(t);
  return tx(`${year ? `${d.getFullYear()}年` : ''}${d.getMonth() + 1}月${d.getDate()}日`,
    `${d.getDate()} ${ME_MONTHS_EN[d.getMonth()].slice(0, 3)}${year ? ` ${d.getFullYear()}` : ''}`);
}

function meRevoked() {
  const out = new Set();
  for (const row of S.revlog || []) if (Array.isArray(row) && row[2] === 0) out.add(row[3]);
  return out;
}

function meDays(decks, sharedTimes = null) {
  const days = new Map();
  let first = Infinity;
  const mark = (t, kind) => {
    if (!finiteNumber(t) || t <= 0) return;
    const key = dayKey(new Date(t));
    const day = days.get(key) || { cards: false, read: false };
    day[kind] = true;
    days.set(key, day);
    if (t < first) first = t;
  };
  for (const [key, day] of Object.entries(S.stats || {})) {
    const [y, m, d] = key.split('-').map(Number);
    if (day && day.n > 0 && y && m && d) mark(new Date(y, m - 1, d, 12).getTime(), 'cards');
  }
  const revoked = meRevoked();
  (S.revlog || []).forEach((row, i) => { if (Array.isArray(row) && row[2] !== 0 && !revoked.has(i)) mark(row[0], 'cards'); });
  for (const row of S.obslog || []) {
    if (!Array.isArray(row)) continue;
    if (row[1] === 'tap') mark(row[0], 'read');
    else if (['probe', 'dojo', 'lesson', 'mock'].includes(row[1])) mark(row[0], 'practice');
  }
  for (const t of Object.values(S.readDone || {})) mark(t, 'read');
  for (const r of S.sentencePractice?.responses || []) mark(Date.parse(r.at), r.mode === 'production' ? 'writing' : 'practice');
  for (const t of sharedTimes || []) mark(t, 'cards');
  for (const d of decks) {
    if (d.shared && sharedTimes) continue;
    for (const row of d.ledger?.log || []) if (Array.isArray(row)) mark(Date.parse(row[2]), 'cards');
  }
  return { days, first: Number.isFinite(first) ? new Date(first) : null };
}

function meReadUnaided() {
  const passages = D.passages || [];
  const counted = new Map();
  for (const p of passages) {
    if (!owns(S.readDone || {}, p.id)) continue;
    const chars = articleReadChars(p.id, S, p);
    if (finiteNumber(chars)) counted.set(p.id, chars);
  }
  const finished = passages.filter((p) => counted.has(p.id));
  if (!finished.length) return null;
  const ids = new Set(finished.map((p) => p.id));
  const looked = new Set();
  let helped = 0;
  for (const row of S.obslog || []) {
    if (!Array.isArray(row) || row[1] !== 'tap' || !ids.has(row[4]) || typeof row[2] !== 'string') continue;
    const once = `${row[4]}\u0000${row[2]}`;
    if (looked.has(once)) continue;
    looked.add(once);
    helped += [...row[2].replace(/^word:/, '')].length;
  }
  const read = finished.reduce((sum, p) => sum + counted.get(p.id), 0);
  return { n: Math.max(0, read - helped), read, articles: finished.length, looked: looked.size };
}

function meHorizons(decks) {
  const rows = [];
  // a card's word, as the ledger and the deck name it
  const wordOf = (d, cardId) => d.index?.cards.get(cardId)?.word || cardId.slice(0, cardId.lastIndexOf('-'));
  // words held by recall in a deck's ledger, optionally only the cards a test keeps
  const heldIn = (d, keep) => {
    if (!d?.ledger || !d.index) return 0;
    const held = new Set();
    for (const [cardId, rec] of Object.entries(d.ledger.cards || {})) {
      const card = d.index.cards.get(cardId);
      if (keep && !(card && keep(card))) continue;
      if (rec && rec.state === 2 && !owns(d.ledger.suspended || {}, cardId)) held.add(wordOf(d, cardId));
    }
    return held.size;
  };
  const byRecall = tx('想起で保持', 'held by recall');
  const n1Deck = decks.find((x) => x.id === 'n1');
  const n1Meta = ME_DECKS.find((m) => m.id === 'n1') || {};
  const n1Counting = !!n1Deck?.waiting || (!!n1Deck?.ledger && !n1Deck.index);
  rows.push({
    id: 'n1', deck: true, level: 'N1',
    ja: n1Meta.ja || 'N1の語彙', en: n1Meta.en || 'N1 vocabulary',
    counting: n1Counting, n: n1Counting ? 0 : heldIn(n1Deck), of: n1Deck?.index?.total ?? null,
    begun: !!(n1Deck?.ledger || n1Deck?.waiting), unread: !!n1Deck?.unread,
    measure: n1Meta.measureJa ? tx(n1Meta.measureJa, n1Meta.measureEn) : byRecall,
  });
  const fieldsDeck = decks.find((x) => x.id === 'senmon');
  const fieldsMeta = ME_DECKS.find((m) => m.id === 'senmon') || {};
  const fieldsMeasure = fieldsMeta.measureJa ? tx(fieldsMeta.measureJa, fieldsMeta.measureEn) : byRecall;
  const knownFieldIds = new Set(ME_FIELDS.map((f) => f.id));
  for (const f of ME_FIELDS) {
    // a begun deck is split by field only once its words have arrived: until then it says so
    const counting = !!fieldsDeck?.waiting || (!!fieldsDeck?.ledger && !fieldsDeck.index);
    rows.push({
      id: `field-${f.id}`, field: f, ja: f.ja, en: f.en, counting,
      n: counting ? 0 : heldIn(fieldsDeck, (card) => card.group === f.id),
      of: fieldsDeck?.index?.groups?.[f.id] ?? null, begun: !!(fieldsDeck?.ledger || fieldsDeck?.waiting), unread: !!fieldsDeck?.unread,
      measure: fieldsMeasure,
    });
  }
  if (fieldsDeck?.ledger && fieldsDeck.index) {
    const extraGroups = fieldsDeck.index.groupList.filter((g) =>
      !knownFieldIds.has(g.id) &&
      Object.keys(fieldsDeck.ledger.cards).some((cardId) => fieldsDeck.index.cards.get(cardId)?.group === g.id));
    for (const g of extraGroups) {
      rows.push({
        id: `field-${g.id}`, field: g, ja: g.ja, en: g.en,
        n: heldIn(fieldsDeck, (card) => card.group === g.id),
        of: fieldsDeck.index.groups[g.id] ?? null, begun: true, measure: fieldsMeasure,
      });
    }
  }
  for (const d of decks) {
    if (d.id === 'n1' || d.id === 'senmon' || !d.ledger) continue;
    const meta = ME_DECKS.find((m) => m.id === d.id) || {};
    const counting = !d.index;
    rows.push({ id: d.id, deck: true, level: meta.level || null, ja: meta.ja || d.index?.ja || '…', en: meta.en || d.index?.en || '…',
      counting, n: counting ? 0 : heldIn(d), of: d.index?.total ?? null, begun: true, measure: byRecall });
  }
  const kk = D.kanken || {};
  const met = new Set();
  const heldK = new Set();
  const add = (text, held) => {
    for (const c of String(text || '')) if (owns(kk, c)) { met.add(c); if (held) heldK.add(c); }
  };
  let saved = 0;
  let savedHeld = 0;
  for (const item of S.taken || []) {
    const key = srsKey(item.t, item.id);
    const held = S.srs[key]?.state === 2 && !S.suspended?.[key];
    saved += 1;
    if (held) savedHeld += 1;
    if (['word', 'kanji', 'idiom'].includes(item.t)) add(item.t === 'kanji' ? item.id : item.label || item.id, held);
  }
  for (const d of decks) {
    if (!d.index || !d.ledger) continue;
    for (const [cardId, rec] of Object.entries(d.ledger.cards)) {
      const w = d.index.cards.get(cardId);
      if (w) add(w.term, rec?.state === 2 && !owns(d.ledger.suspended || {}, cardId));
    }
  }
  rows.push({ id: 'kanken', ja: '漢検の漢字', en: 'Kanken kanji', n: heldK.size, of: Object.keys(kk).length, met: met.size, begun: met.size > 0,
    measure: tx(`想起で保持 · 出会った ${meNum(met.size)} 字`, `held by recall · ${meNum(met.size)} met`) });
  rows.push({ id: 'saved', ja: '集めた言葉', en: 'Words you saved', n: savedHeld, of: saved, begun: saved > 0,
    measure: tx('想起で保持 · 自分で集めた札', 'held by recall · cards you saved yourself') });
  return rows;
}

function meCameHome(decks, examples = []) {
  // Shared grades have already been checked against their current task. A deck
  // ledger alone has no undo, uncertainty, or pending-acknowledgement evidence.
  const rows = [...examples];
  const revoked = meRevoked();
  const pending = new Map();
  const homes = new Map();
  (S.revlog || []).forEach((row, i) => {
    if (!Array.isArray(row) || row[2] === 0 || revoked.has(i)) return;
    const [at, key, grade, before] = row;
    if (!finiteNumber(at) || at <= 0 || at > Date.now()) return;
    if (grade === 1) {
      homes.delete(key);
      if (before === 2 || pending.has(key)) pending.set(key, at);
    } else if ([2, 3].includes(before) && [3, 4].includes(grade) && pending.has(key)) {
      const miss = pending.get(key);
      if (at > miss && dayKey(new Date(miss)) !== dayKey(new Date(at))) {
        homes.set(key, { lapsed: miss, home: at, grade, saved: true });
        pending.delete(key);
      }
    }
  });
  const byKey = new Map((S.taken || []).map((item) => [srsKey(item.t, item.id), item]));
  for (const [key, h] of homes) {
    if (S.srs?.[key]?.state !== 2 || S.suspended?.[key]) continue;
    const item = byKey.get(key);
    if (!item || !['word', 'kanji', 'idiom'].includes(item.t)) continue;
    const answer = item.t === 'word' ? savedAnswerFor(item) : null;
    rows.push({ surface: item.t === 'kanji' ? item.id : item.label || item.id, reading: answer?.status === 'available' ? answer.reading : '', ...h });
  }
  for (const d of decks) {
    if (d.shared || !d.index || !d.ledger) continue;
    const log = new Map();
    for (const row of d.ledger.log || []) {
      const t = Array.isArray(row) ? Date.parse(row[2]) : NaN;
      if (!Number.isFinite(t)) continue;
      if (!log.has(row[0])) log.set(row[0], []);
      log.get(row[0]).push([t, row[1]]);
    }
    for (const [cardId, rec] of Object.entries(d.ledger.cards)) {
      if (!rec || !(rec.lapses > 0) || rec.state !== 2 || owns(d.ledger.suspended || {}, cardId)) continue;
      const answers = log.get(cardId) || [];
      let lapsed = null;
      for (const [t, g] of answers) if (g === 1) lapsed = t;
      const home = lapsed == null ? null : answers.find(([t, g]) => [3, 4].includes(g) && t <= Date.now() && t > lapsed && dayKey(new Date(t)) !== dayKey(new Date(lapsed)));
      const w = d.index.cards.get(cardId);
      if (home && w) rows.push({ surface: w.term, reading: w.reading, lapsed, home: home[0], grade: home[1] });
    }
  }
  const seen = new Set();
  return rows.sort((a, b) => b.home - a.home).filter(r => {
    const label = JSON.stringify([r.surface, r.reading || '']);
    if (seen.has(label)) return false;
    seen.add(label);
    return true;
  }).slice(0, 4);
}

function meCopiedLine() {
  const sp = S.sentencePractice;
  if (!sp) return null;
  const entries = new Map((sp.entries || []).map((e) => [e.plan?.id, e]));
  const wrote = (sp.responses || []).filter((r) => r.mode === 'production' && typeof r.text === 'string' && r.text.trim())
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  if (wrote) {
    const context = entries.get(wrote.entryId)?.context;
    return { text: wrote.text.trim(), title: context?.title || '', context, at: Date.parse(wrote.at), own: true };
  }
  const kept = (sp.entries || []).at(-1);
  if (kept?.context?.quote) return { text: kept.context.quote, title: kept.context.title || '', context: kept.context, at: Date.parse(kept.plan?.capture?.occurredAt), own: false };
  return null;
}

function meSeam(surface) {
  let h = 2166136261;
  for (const c of String(surface)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  const next = () => {
    h = Math.imul(h ^ (h >>> 13), 2246822507) >>> 0;
    return (h % 1000) / 1000;
  };
  // a crack, not a wave: uneven runs, sharp turns, one short branch
  const pts = [[0, 9 + (next() - 0.5) * 4]];
  for (let x = 0, up = next() < 0.5; x < 100; up = !up) {
    x = Math.min(100, x + 7 + next() * 11);
    pts.push([x, 9 + (up ? -1 : 1) * (1.5 + next() * 5.5)]);
  }
  const at = pts[1 + Math.floor(next() * (pts.length - 2))];
  const branch = [at, [at[0] + 5 + next() * 6, at[1] < 9 ? 1 + next() * 2 : 15 + next() * 2]];
  const line = (list) => list.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'me-seam');
  svg.setAttribute('viewBox', '0 0 100 18');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  for (const [d, cls] of [[line(pts), 'me-seam-main'], [line(branch), 'me-seam-branch']]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', cls);
    path.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.append(path);
  }
  return svg;
}

function meSection(part, ja, en, aside) {
  const sec = el('section', `me-part me-${part}`);
  sec.dataset.mePart = part;
  const head = el('div', 'me-part-head');
  head.append(el('h2', 'eyebrow', tx(ja, en)));
  if (aside) head.append(el('span', 'me-part-aside', aside));
  sec.append(head);
  return sec;
}

function meBreakable(tag, cls, text) {
  const node = el(tag, cls);
  for (const part of String(text).split(/(?<=[・、])/u)) node.append(el('span', 'me-nb', part));
  return node;
}

function meHorizonRow(h, { quiet = false } = {}) {
  const row = el('div', 'me-hz');
  row.dataset.horizon = h.id;
  if (!h.begun) row.classList.add('not-begun');
  const shown = h.begun && !h.counting;
  const top = el('div', 'me-hz-top');
  top.append(meBreakable('span', 'me-hz-name', tx(h.ja, h.en)));
  const figure = el('span', 'me-hz-n');
  figure.append(el('b', '', shown ? meNum(h.n) : '—'));
  if (h.of && shown) figure.append(el('span', 'me-hz-of', ` / ${meNum(h.of)}`));
  top.append(figure);
  row.append(top);
  if (h.field && (h.field.noteJa || h.field.noteEn)) row.append(meBreakable('p', 'me-hz-note', tx(h.field.noteJa ?? h.field.noteEn, h.field.noteEn ?? h.field.noteJa)));
  const rule = el('div', 'me-hz-rule');
  rule.setAttribute('aria-hidden', 'true');
  if (h.of && h.met) {
    const met = el('i', 'me-hz-met');
    met.style.setProperty('--f', Math.min(1, h.met / h.of).toFixed(4));
    rule.append(met);
  }
  const fill = el('i', 'me-hz-fill');
  fill.style.setProperty('--f', h.of && shown ? Math.min(1, h.n / h.of).toFixed(4) : '0');
  rule.append(fill);
  const sub = el('p', `me-hz-sub${h.begun && !h.unread ? '' : ' is-sentence'}`);
  if (!h.begun) flowText(sub, {
    saved: tx('まだ札がない。読みながら言葉を保存する。', 'No cards yet. Save words as you read.'),
    kanken: tx('保存した言葉の漢字から数える。', 'Counted from the kanji in your saved words.'),
    n1: fieldsDeckHome('N1デッキ', 'The N1 deck is'),
  }[h.id] || fieldsDeckHome());
  else if (h.counting) sub.textContent = tx('このデッキの札を数えている…', 'counting this deck…');
  else {
    sub.append(el('span', '', h.measure));
    if (h.of) sub.append(el('b', '', ` · ${((h.n / h.of) * 100).toFixed(1)}%`));
  }
  row.append(rule);
  if (!quiet) row.append(sub);
  return row;
}

/** The test this learner is working toward: its level, its sitting, the days left, then that level's own deck. */
function meGoalPlate(goal, levelRow, redraw) {
  const plate = el('div', 'me-n1');
  plate.dataset.goal = goal.level;
  const month = tx(`${goal.year}年${goal.month + 1}月`, `${ME_MONTHS_EN[goal.month]} ${goal.year}`);
  const head = el('div', 'me-n1-head');
  const change = el('button', 'me-goal-link', tx('変える', 'Change'));
  change.type = 'button';
  change.id = 'me-goal-change';
  change.addEventListener('click', () => { meGoalEditing = true; meGoalDraft = { level: goal.level }; redraw(); });
  head.append(el('span', 'me-n1-seal', goal.level), el('span', 'me-n1-when', month), change);
  plate.append(head);
  const sitting = meSittingDate(goal);
  const days = meDaysTo(sitting);
  const count = el('p', 'me-n1-count');
  if (days > 0) {
    const n = el('b', 'me-n1-days', meNum(days));
    if (bi()) count.append(n, el('span', 'me-n1-unit', days === 1 ? 'day to the test' : 'days to the test'));
    else count.append(el('span', 'me-n1-unit', 'あと'), n, el('span', 'me-n1-unit', '日'));
  } else {
    count.classList.add('is-done');
    count.append(el('span', 'me-n1-unit', days === 0
      ? tx('今日が試験の日', 'The test is today')
      : tx(`${month}の試験は過ぎた`, `The ${month} test has passed`)));
  }
  plate.append(count);
  if (days >= 0) {
    // the date is the first Sunday of the month; it is expected until the examiners announce it
    plate.append(el('p', 'me-n1-date', tx(
      `試験日 ${sitting.getFullYear()}年${sitting.getMonth() + 1}月${sitting.getDate()}日（日）の見込み`,
      `Test expected Sun ${sitting.getDate()} ${ME_MONTHS_EN[sitting.getMonth()].slice(0, 3)} ${sitting.getFullYear()}`)));
  }
  if (levelRow) plate.append(meHorizonRow(levelRow));
  return plate;
}

/** The one thing the page cannot work out by itself: which test, and when. Two taps, or "no test". */
function meGoalAsk(goal, redraw) {
  const plate = el('div', 'me-n1 me-goal-ask');
  const draft = meGoalDraft || {};
  const done = () => { meGoalDraft = null; meGoalEditing = false; redraw(); };
  plate.append(el('p', 'me-goal-q', tx('目指している試験は？', 'Working toward a test?')));
  const levels = el('div', 'me-goal-levels');
  levels.setAttribute('role', 'group');
  levels.setAttribute('aria-label', tx('試験のレベル', 'Test level'));
  for (const level of ME_LEVELS) {
    const b = el('button', 'me-goal-level', level);
    b.type = 'button';
    b.dataset.goalLevel = level;
    b.setAttribute('aria-pressed', String(draft.level === level));
    b.addEventListener('click', () => { meGoalDraft = { level }; redraw(); });
    levels.append(b);
  }
  plate.append(levels);
  if (draft.level) {
    const when = el('div', 'me-goal-when');
    when.setAttribute('role', 'group');
    when.setAttribute('aria-label', tx('受ける回', 'Which sitting'));
    for (const s of meSittings()) {
      const b = el('button', 'me-goal-sitting',
        tx(`${s.year}年${s.month + 1}月`, `${ME_MONTHS_EN[s.month].slice(0, 3)} ${s.year}`));
      b.type = 'button';
      b.dataset.goalSitting = `${s.year}-${s.month + 1}`;
      b.setAttribute('aria-pressed', String(!!goal && goal.level === draft.level && goal.year === s.year && goal.month === s.month));
      b.addEventListener('click', () => { meSetGoal({ level: draft.level, year: s.year, month: s.month }); done(); });
      when.append(b);
    }
    plate.append(when);
  }
  const foot = el('p', 'me-goal-foot');
  const none = el('button', 'me-goal-link', tx('試験は受けない', 'No test for me'));
  none.type = 'button';
  none.id = 'me-goal-none';
  none.addEventListener('click', () => { meSetGoal({ none: true }); done(); });
  foot.append(none);
  if (goal) {
    const keep = el('button', 'me-goal-link', tx('このままにする', 'Keep it as it is'));
    keep.type = 'button';
    keep.addEventListener('click', done);
    foot.append(keep);
  }
  plate.append(foot);
  return plate;
}

function meHorizonsPart(decks, redraw = () => {}, retry = null) {
  const sec = meSection('horizons', '目標', 'Your goals');
  const waiting = new Set(decks.filter(d => d.indexFailed || d.shared && d.waiting).map(d => d.id));
  const rows = meHorizons(decks).filter(h => !h.unread && !waiting.has(h.id) &&
    !(h.field && waiting.has('senmon')) && !(h.id === 'kanken' && waiting.size));
  const storedGoal = meGoal();
  const goal = storedGoal || { level: 'N1', year: ME_N1_SITTING.year, month: ME_N1_SITTING.month };
  const asking = meGoalEditing;
  // the test's own deck sits on its plate; every other deck the learner has begun is a row below it
  const levelRow = !asking && !goal.none ? rows.find((h) => h.deck && h.level === goal.level) : null;
  if (asking) sec.append(meGoalAsk(storedGoal || goal, redraw));
  else if (!goal.none) sec.append(meGoalPlate(goal, levelRow, redraw));
  const group = (ja, en, list, { quiet = false, note = null } = {}) => {
    if (!list.length) return;
    sec.append(el('h3', 'me-hz-group', tx(ja, en)));
    if (note) {
      const line = el('p', 'me-hz-sub me-hz-group-note is-sentence');
      flowText(line, note);
      sec.append(line);
    }
    for (const h of list) sec.append(meHorizonRow(h, { quiet }));
  };
  group('あなたのデッキ', 'Your decks', rows.filter((h) => h.deck && h !== levelRow));
  const fields = rows.filter((h) => h.field);
  const fieldsUnbegun = fields.length > 0 && fields.every((h) => !h.begun);
  group('あなたの分野', 'Your fields', fields, {
    quiet: fieldsUnbegun,
    note: fieldsUnbegun ? fieldsDeckHome() : null,
  });
  group('あなたの言葉', 'Your words', rows.filter((h) => h.id === 'kanken' || h.id === 'saved'));
  if (retry && decks.some(d => d.indexFailed) && !decks.some(d => d.shared && d.waiting)) {
    const line = el('p', 'me-goal-foot', tx('デッキの内訳を開けませんでした。', 'Couldn’t load the deck breakdown.'));
    const again = el('button', 'me-goal-link me-index-retry', tx('もう一度試す', 'Try again'));
    again.type = 'button';
    again.addEventListener('click', retry);
    line.append(again);
    sec.append(line);
  }
  if (!asking && goal.none) {
    const line = el('p', 'me-goal-foot');
    const set = el('button', 'me-goal-link', tx('試験の目標を決める', 'Set a test goal'));
    set.type = 'button';
    set.id = 'me-goal-change';
    set.addEventListener('click', () => { meGoalEditing = true; meGoalDraft = null; redraw(); });
    line.append(set);
    sec.append(line);
  }
  return sec;
}

// The heading gives the dictionary reading. The line uses the card's actual
// form and occurrence. The reader may have met a prior version of this card.
function meCardText(item, short = false, sourceLabel = null) {
  const p = el('p', 'me-review-text');
  p.lang = 'ja';
  p.dataset.uiContent = 'learning';
  const { text, source } = item;
  if (!source) { p.textContent = text; return p; }
  const { start, end, form } = source;
  let left = 0, right = text.length;
  // Use the Reader's Japanese dialogue and punctuation boundaries. Neither
  // neighboring segment may contribute a reading or move the marked word.
  if ((short || sourceLabel) && !/[（）()“”]/u.test(text)) {
    const parts = [text.slice(0, start), form, text.slice(end)].filter(Boolean).map(s => ({ s }));
    const line = occurrenceSentence(parts, start ? 1 : 0);
    if (line) {
      left = start - (line.targetOffset ? line.tokens[0].s.length : 0);
      right = left + line.tokens.reduce((length, token) => length + token.s.length, 0);
    }
  }
  const extend = sourceLabel && (left > 0 || right < text.length);
  const before = extend && el('span', 'me-more-copy', text.slice(0, left));
  if (extend) p.append(before);
  p.append(text.slice(left, start), el('mark', 'me-card-form', form), text.slice(end, right));
  if (extend) {
    const after = el('span', 'me-more-copy', text.slice(right));
    p.append(after);
    p.id = 'me-progress-card';
    const button = el('button', 'me-card-context');
    button.type = 'button';
    button.setAttribute('aria-controls', p.id);
    const paint = open => {
      before.hidden = after.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? tx('一文に戻す', 'One sentence') : tx('全文を読む', 'Full passage');
    };
    meReturnRows.set(button, { key: source.key, paint });
    button.addEventListener('click', () => {
      if (!button.isConnected || !meBook?.contains(button) || meBindings.get(meBook)?.host !== meHost()) return;
      if (before.hidden && !meStillCurrent(item)) { meRefreshVisible(); return; }
      paint(before.hidden);
    });
    paint(false);
    sourceLabel.append(button);
  }
  return p;
}

function meStillCurrent(item) {
  const live = meReviewState().examples?.find(e => e.source?.key === item.source.key);
  return !!live && live.text === item.text && live.reading === item.reading &&
    live.surface === item.surface && live.source.start === item.source.start &&
    live.source.end === item.source.end;
}

function meBindReturn(li, word, item, i) {
  const line = el('div', 'me-current-card');
  line.hidden = true;
  line.id = 'me-current-card-' + i;
  word.type = 'button';
  word.setAttribute('aria-controls', line.id);
  const paint = open => {
    word.setAttribute('aria-expanded', String(open));
    const label = item.surface + (item.reading && item.reading !== item.surface ? ' · ' + item.reading : '');
    word.setAttribute('aria-label', open
      ? tx('「' + label + '」の札を閉じる', 'Hide current card for ' + label)
      : tx('「' + label + '」の今の札を読む', 'Read current card for ' + label));
    if (open && !line.firstChild) line.append(
      el('p', 'me-review-source', tx('今の札から', 'From the current card')), meCardText(item, true));
    line.hidden = !open;
  };
  meReturnRows.set(word, { key: item.source.key, paint });
  paint(false);
  word.addEventListener('click', () => {
    if (!word.isConnected || !meBook?.contains(word) || meBindings.get(meBook)?.host !== meHost()) return;
    if (!line.hidden) { paint(false); return; }
    // A new grade, a different reading, an undo or a failed local read must
    // never lead from the old row to another entry with a similar title.
    if (!meStillCurrent(item)) { meRefreshVisible(); return; }
    paint(true);
  });
  li.append(line);
}

function meCameHomePart(decks, active, examples = []) {
  const home = meCameHome(decks, examples);
  if (!home.length && !active) return null;
  const sec = meSection('mended', 'もう一度出会った語', 'Words you came back to');
  if (!home.length) {
    sec.append(el('p', 'me-quiet', tx('「もう一度」のあと、別の日に復習した語をここに記します。',
      'Look here for words you rated Good or Easy on a later day after Again.')));
    return sec;
  }
  const list = el('ol', 'me-home-list');
  home.forEach((h, i) => {
    const li = el('li', 'me-home');
    li.style.setProperty('--i', String(i));
    const word = el(h.source ? 'button' : 'span', 'me-home-w');
    const surface = el('span', 'me-home-surface', h.surface);
    surface.lang = 'ja';
    surface.dataset.uiContent = 'learning';
    word.append(surface);
    if (h.reading && h.reading !== h.surface) {
      const reading = el('span', 'me-home-r', h.reading);
      reading.lang = 'ja';
      reading.dataset.uiContent = 'learning';
      word.append(reading);
    }
    const seam = el('span', 'me-home-seam');
    seam.setAttribute('aria-hidden', 'true');
    seam.append(meSeam(h.surface), el('i', 'me-gleam'));
    const when = el('span', 'me-home-when');
    when.append(el('span', '', tx(`${meDate(h.lapsed)} もう一度`, `Again · ${meDate(h.lapsed)}`)),
      el('b', '', tx(`${meDate(h.home)} ${meReviewGrade(h.grade, h.saved)}`, `${meReviewGrade(h.grade, h.saved)} · ${meDate(h.home)}`)));
    li.append(word, seam, when);
    if (h.source) meBindReturn(li, word, h, i);
    list.append(li);
  });
  sec.append(list);
  return sec;
}

function meLinePart() {
  const line = meCopiedLine();
  if (!line) return null;
  const sec = meSection('line', line.own ? '自分で書いた一文' : '書き留めた一文', line.own ? 'A sentence you wrote' : 'A line you kept');
  const text = el('p', 'me-hand', line.text);
  text.lang = 'ja';
  text.dataset.uiContent = 'learning';
  const src = el('p', 'me-line-src');
  if (line.title) {
    const t = el('span', 'me-line-title', line.title);
    t.lang = 'ja';
    t.dataset.uiContent = 'learning';
    src.append(el('span', '', line.own ? tx('練習のもとになった文章　', 'Practised with ') : tx('出典 ', 'from ')), t);
  }
  if (Number.isFinite(line.at)) src.append(el('b', '', `${line.title ? ' · ' : ''}${meDate(line.at)}`));
  sec.append(text, src);
  attachMeSource(sec, line.context);
  return sec;
}

// A local activity calendar, never a proficiency estimate. A pending grade
// can leave a day mark, but only two applied grades can illustrate a return.
function meReviewEvidence(p, entryOf, now = Date.now(), occurrenceOf = null) {
  if (p?.error || p?.updateRequired || !Array.isArray(p?.reviews) || !Array.isArray(p.pending) ||
    !p.tasks || !p.outcomes || !Number.isSafeInteger(p.appliedSeq)) throw Error('study projection unavailable');
  const today = new Date(now);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 89).getTime();
  const key = t => dayKey(new Date(t));
  const pending = new Set(p.pending), seen = new Set(), ambiguous = new Set();
  for (const r of p.reviews) {
    if (seen.has(r?.id)) ambiguous.add(r?.id);
    seen.add(r?.id);
  }
  const days = new Set(), times = [], last = new Map(), misses = new Map(), unsafe = new Set();
  let count = 0, local = 0, latest = 0;
  const grade = n => Number.isInteger(n) && n >= 1 && n <= 4;
  for (const r of p.reviews) {
    if (!r || !r.taskKey || typeof r.taskKey !== 'string') continue;
    const k = r.taskKey, task = p.tasks[k], result = p.outcomes[r.id];
    if (r.undoneAt != null) continue;
    const queued = r.seq === null && pending.has(r.id);
    if (!r.id || typeof r.id !== 'string' || ambiguous.has(r.id) ||
      result?.status !== 'applied' || result.seq !== r.seq || result.provisional !== queued ||
      (!queued && (!Number.isSafeInteger(r.seq) || r.seq < 1 || r.seq > p.appliedSeq)) ||
      !task || task.taskKey !== k || task.module !== r.module ||
      !Number.isSafeInteger(r.at) || r.at <= 0 || r.at > now ||
      !grade(r.rawRating) || !grade(r.effectiveRating)) {
      unsafe.add(k);
      continue;
    }
    latest = Math.max(latest, r.at);
    times.push(r.at);
    if (r.at < start) continue;
    days.add(key(r.at));
    count++;
    if (queued) local++;
    if (task.contract !== 'vocabulary.read.v1' || task.card?.state !== 2 ||
      task.known || task.suspended || task.repair) continue;
    const previous = last.get(k);
    if (previous && (previous.at > r.at || previous.seq === null || (!queued && previous.seq >= r.seq))) unsafe.add(k);
    if (r.rawRating === 1 || r.effectiveRating === 1) misses.set(k, r);
    last.set(k, r);
  }
  const clean = r => r && r.seq !== null && r.rawRating === r.effectiveRating &&
    r.foregroundValid === true && !r.overrideId && Array.isArray(r.threshold?.signalIds) &&
    !r.threshold.signalIds.length && Number.isSafeInteger(r.dayStart) && r.dayStart <= r.at &&
    r.at - r.dayStart <= 27 * 3600000;
  const pairs = [];
  for (const [k, r] of last) {
    const miss = misses.get(k);
    if (unsafe.has(k) || !clean(miss) || !clean(r) || r.rawRating < 3 ||
      miss.dayStart >= r.dayStart || miss.at >= r.at || key(miss.at) === key(r.at)) continue;
    pairs.push({ k, miss, r });
  }
  // The review has no sentence snapshot. Show the current matching card,
  // expressly labelled as such. Never substitute a homograph or manual text.
  const examples = [], words = new Set();
  for (const { k, miss, r } of pairs.sort((a, b) => b.r.at - a.r.at)) {
    const task = p.tasks[k];
    let e;
    try { e = entryOf(k); } catch { continue; }
    const ja = value => typeof value === 'string' && /[ぁ-ヿ一-龯]/u.test(value) &&
      !/[\\/:<>{}\[\]\u0000-\u001f]|[A-Za-z0-9_-]{12,}/u.test(value);
    if (!e?.contentReady || e.manual || !e.player?.deckId || e.player.cardId !== task.passageId ||
      e.taskKey !== k || e.module !== task.module || e.noteGuid !== task.noteGuid || e.contractId !== task.contract ||
      e.passageId !== task.passageId || JSON.stringify([e.noteGuid, e.contractId, e.passageId]) !== k ||
      !/^[a-f0-9]{64}$/.test(e.contentRevision) || task.contentRevision !== e.contentRevision ||
      !ja(e.term) || !ja(e.ja)) continue;
    const reading = ja(e.reading) ? e.reading : '';
    const label = JSON.stringify([e.term, reading]);
    if (words.has(label)) continue;
    let source = null;
    if (occurrenceOf) {
      let span;
      try { span = occurrenceOf(e); } catch { continue; }
      const form = e.form || e.term;
      if (!ja(form) || span?.unit !== 'utf16-code-unit' ||
        !Number.isSafeInteger(span.start) || !Number.isSafeInteger(span.end) ||
        span.start < 0 || span.end <= span.start || span.end > e.ja.length ||
        e.ja.slice(span.start, span.end) !== form) continue;
      // Keep this identity in memory only. A second card with the same surface
      // cannot stand in for a different review or a changed revision.
      source = { start: span.start, end: span.end, form,
        key: JSON.stringify([k, e.contentRevision, miss.id, r.id, miss.at, r.at, r.rawRating, e.term, reading, span.start, span.end]) };
    } else if (!e.ja.includes(e.term)) continue; // Older adapters keep their plain, unmarked paragraph.
    words.add(label);
    examples.push({ surface: e.term, reading, text: e.ja, source,
      lapsed: miss.at, home: r.at, grade: r.rawRating });
    if (examples.length === 4) break;
  }
  return { times, count, days: days.size, latest, local, examples, asOf: now };
}

function meReviewState() {
  if (!meMasked()) {
    try {
      const adapter = window.__BUNKI_STUDY_BRIDGE__?.getAdapter?.();
      if (!adapter) return { phase: 'opening' };
      const occurrence = typeof adapter.reviewOccurrence === 'function'
        ? entry => adapter.reviewOccurrence(entry) : null;
      return { phase: 'ready', ...meReviewEvidence(adapter.backend.readProjection(), key => adapter.entry(key), Date.now(), occurrence) };
    } catch {
      meFailure = { host: meHost(), at: Date.now(), offline: meOffline() };
    }
  }
  return { phase: 'unavailable' };
}

// Calendar boundaries in the same local time as the book. Each cell means
// a day with at least one recorded review, never confidence or correctness.
function meReviewPeriods(state) {
  if (!state.count || !Number.isFinite(state.asOf)) return [];
  const today = new Date(state.asOf);
  const cells = Array.from({ length: 90 }, (_, i) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 89 + i);
    return { stamp: date.getTime(), key: dayKey(date), count: 0 };
  });
  const byDate = new Map(cells.map(cell => [cell.key, cell]));
  for (const at of state.times) {
    if (at < cells[0].stamp || at > state.asOf) continue;
    const day = byDate.get(dayKey(new Date(at)));
    if (day) day.count++;
  }
  const periods = [0, 30, 60].map(from => {
    const rows = cells.slice(from, from + 30);
    return { start: rows[0].stamp, end: rows[29].stamp, active: rows.filter(row => row.count).length,
      count: rows.reduce((n, row) => n + row.count, 0), marks: rows.map(row => row.count > 0) };
  });
  if (periods.reduce((n,p) => n + p.count, 0) !== state.count ||
      periods.reduce((n,p) => n + p.active, 0) !== state.days) return [];
  // Avoid drawing two empty months before a learner's first week.
  while (periods.length && !periods[0].count) periods.shift();
  return periods;
}

function meReviewBands(section, state) {
  const periods = meReviewPeriods(state);
  if (!periods.length) return;
  const title = tx('復習した日 · 30日ごと', 'Days with reviews · 30 days per line');
  const list = el('ol', 'me-review-periods');
  list.setAttribute('aria-label', title);
  for (const p of periods) {
    const row = el('li', 'me-review-period');
    const cross = new Date(p.start).getFullYear() !== new Date(p.end).getFullYear();
    const stamp = el('span', 'me-period-dates', meDate(p.start, cross) + ' – ' + meDate(p.end, cross));
    const n = meNum(p.count), d = meNum(p.active);
    const totals = el('span', 'me-period-total', tx(d + '日 · ' + n + '回',
      d + (p.active === 1 ? ' day' : ' days') + ' · ' + n + (p.count === 1 ? ' review' : ' reviews')));
    const strip = el('span', 'me-period-line');
    strip.setAttribute('aria-hidden', 'true');
    for (const active of p.marks) strip.append(el('i', active ? 'me-mark-day' : ''));
    row.append(stamp, totals, strip);
    list.append(row);
  }
  section.append(el('h2', 'me-period-title', title), list);
}

function meReviewGrade(n, saved = false) {
  return n === 4 ? tx('簡単', 'Easy') : tx(saved ? 'ふつう' : '正解', 'Good');
}

function meReviewView(book, state, kind) {
  const section = el('div', 'me-review');
  section.dataset.meReview = kind;
  section.dataset.phase = state.phase;
  section.tabIndex = -1;
  const status = el('p', 'me-review-count');
  status.setAttribute('role', 'status');
  section.append(status);
  if (state.phase !== 'ready') {
    if (state.phase === 'opening') {
      status.textContent = tx('共通の復習記録を開いています…', 'Opening shared reviews…');
    } else {
      status.textContent = meOffline()
        ? tx('共通の復習記録は、接続が戻るともう一度開きます。', 'We’ll try shared reviews again when you reconnect.')
        : tx('共通の復習記録を開けませんでした。', 'Couldn’t open shared reviews.');
      const retry = el('button', 'me-retry', tx('もう一度試す', 'Try again'));
      retry.type = 'button';
      retry.addEventListener('click', () => meRetry(book, true));
      section.append(retry);
    }
    return section;
  }
  if (!state.count && kind === 'me' && !state.latest) {
    section.hidden = true;
    return section;
  }
  const n = meNum(state.count), d = meNum(state.days);
  status.textContent = state.count
    ? tx(`共通の復習 · 過去90日間のうち${d}日で${n}回`,
      `Shared study · ${n} review${state.count === 1 ? '' : 's'} on ${d} of the past 90 days`)
    : state.latest ? tx(`共通の復習 · 最後は${meDate(state.latest, true)}`, `Last shared review · ${meDate(state.latest, true)}`)
      : tx('共通の復習記録はまだありません。', 'No shared reviews recorded here yet.');
  if (state.local) section.append(el('p', 'me-review-pending',
    tx(`うち${meNum(state.local)}回はこの端末で処理待ち`, `Includes ${meNum(state.local)} pending on this device`)));
  if (kind === 'stats') meReviewBands(section, state);
  const item = state.examples[0];
  if (kind !== 'progress' || !item) return section;
  const example = el('div', 'me-reviewed-example');
  const word = el('p', 'me-review-word', item.surface);
  if (item.reading && item.reading !== item.surface) word.append(el('span', 'me-review-reading', item.reading));
  const label = el('p', 'me-review-source', tx('今の札の例文', 'On the card now'));
  const text = meCardText(item, false, label);
  for (const n of [word, text]) { n.lang = 'ja'; n.dataset.uiContent = 'learning'; }
  const then = meDate(item.lapsed), now = meDate(item.home), grade = meReviewGrade(item.grade);
  const dates = el('p', 'me-review-date', tx(`同じ札での自己評価 · ${then}「もう一度」→ ${now}「${grade}」`,
    `You rated this card Again on ${then} and ${grade} on ${now}.`));
  example.append(word, dates, label, text);
  section.append(example);
  return section;
}

function meReviewPanel(main, shared, kind, previous = null) {
  const panel = el('section', 'me-review-panel');
  panel.append(meReviewView(panel, meReviewState(), kind));
  if (previous) previous.replaceWith(panel);
  else main.append(panel);
  meBindings.set(panel, { host: meHost(), shared, repaint: () => meReviewPanel(main, shared, kind, panel) });
  void meReadShared(panel, shared);
}

function renderMe(main, shared, previous = null) {
  const decks = meDecks(shared);
  const history = shared ? meReviewState() : null;
  const partial = history && history.phase !== 'ready';
  if (partial) {
    for (const d of decks) if (d.shared) { d.ledger = null; d.waiting = true; }
  }
  for (const d of decks) {
    const known = meDeckIndex.get(d.id);
    if (d.ledger && known && !(known instanceof Promise)) d.index = known;
  }
  const book = el('div', 'me-book');
  const spine = el('div', 'me-spine');
  spine.setAttribute('aria-hidden', 'true');
  const edges = el('div', 'me-edges');
  edges.setAttribute('aria-hidden', 'true');
  book.append(spine, edges);
  const { days, first } = meDays(decks, history?.times);
  const now = new Date();
  const head = el('header', 'me-head');
  head.append(el('h1', 'view-title', tx(...ROOM_NAMES.rooms.me)));
  const dateline = el('p', 'me-dateline');
  if (partial) {
    if (first) dateline.textContent = tx(`この端末のほかの記録 · ${meNum(days.size)}日`,
      `Other activity here · ${meNum(days.size)} day${days.size === 1 ? '' : 's'}`);
  } else if (first) {
    const dayN = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(first.getFullYear(), first.getMonth(), first.getDate())) / 86400000) + 1;
    // each clause holds together; the line breaks only at its dots
    const clause = (...parts) => {
      const span = el('span', 'me-clause');
      span.append(...parts.map((p, i) => (i % 2 ? el('b', '', p) : p)));
      return span;
    };
    const clauses = bi()
      ? [clause('since ', meDate(first, true)), clause('day ', meNum(dayN)), clause('', meNum(days.size), ` day${days.size === 1 ? '' : 's'} practised`)]
      : [clause('', meDate(first, true), 'から'), clause('', meNum(dayN), ' 日目'), clause('稽古 ', meNum(days.size), ' 日')];
    clauses.forEach((c, i) => dateline.append(...(i ? [' · ', c] : [c])));
  } else {
    dateline.classList.add('is-blank');
    flowText(dateline, tx('最初の札か記事から、この帳が始まる。', 'Your book begins with your first card or article.'));
  }
  if (!partial || first) head.append(dateline);
  if (history) head.append(meReviewView(book, history, 'me'));
  const reading = meReadUnaided();
  if (reading) {
    const lead = el('p', 'me-lead');
    lead.append(el('b', 'me-lead-n', meNum(reading.read)), el('span', 'me-lead-l', tx('字を読み終えた', 'characters in finished articles')),
      el('span', 'me-lead-m', tx(`${reading.articles} 編 · 調べた語 ${reading.looked} 語（各編で一度ずつ）`,
        `${reading.articles} article${reading.articles === 1 ? '' : 's'} · ${reading.looked} word${reading.looked === 1 ? '' : 's'} looked up, counted once per article`)));
    head.append(lead);
  }
  // G2 · beside it, the help signal: help per 1,000 characters of the month's first readings (meHelpLine, read-only)
  const help = meHelpLine();
  if (help) head.append(help);
  book.append(head);
  const retryIndexes = () => {
    if (!book.isConnected) return;
    for (const d of decks) if (d.indexFailed) { d.indexFailed = false; requestIndex(d); }
    redrawHorizons();
    horizons.tabIndex = -1;
    horizons.focus({ preventScroll: true });
  };
  const redrawHorizons = (settle = false) => {
    const next = meHorizonsPart(decks, redrawHorizons, retryIndexes);
    if (settle) next.classList.add('me-settle');
    horizons.replaceWith(next);
    horizons = next;
  };
  let horizons = meHorizonsPart(decks, redrawHorizons, retryIndexes);
  let home = meCameHomePart(decks, !partial && !!first, history?.examples);
  book.append(horizons);
  if (home) book.append(home);
  if (!partial || first) book.append(meSealsPart(days, first));
  const line = meLinePart();
  if (line) book.append(line);
  const contents = meSection('contents', 'もっと見る', 'More');
  const doors = el('div', 'foundation-doors me-doors');
  // LEAN (2026-11-22): four doors. The interface language and the look are set in Settings (and in the top bar and the
  // seal), and your own texts are in Learn
  doors.append(
    foundationDoor('me-progress', '学びの足跡', 'Progress', 'kagami'),
    foundationDoor('me-statistics', '復習の統計', 'Review statistics', 'srs-stats'),
    // what he saved: Words → Saved, the shelf first under the search field (the layout under test has its own place)
    placesLayout() ? foundationDoor('me-collections', '保存した語とリスト', 'Saved words & lists', 'saved')
      : foundationDoor('me-collections', '保存した語とリスト', 'Saved words & lists', 'search', () => { S.listOpen = false; }),
    foundationDoor('me-settings', '設定', 'Settings', 'settings'),
  );
  contents.append(doors);
  book.append(contents);
  if (previous) previous.replaceWith(book);
  else main.append(book);
  if (shared) meBindings.set(book, { host: meHost(), shared, repaint: () => renderMe(main, shared, book) });
  void meReadShared(book, shared);
  // a deck the learner has opened brings its words: the horizon's whole, its kanji, its mended words
  function requestIndex(d) {
    const publish = index => {
      if (!book.isConnected || d.index || (shared && meBindings.get(book)?.host !== meHost())) return;
      if (!index) { d.indexFailed = true; redrawHorizons(); return; }
      d.index = index;
      redrawHorizons(true);
      if (d.shared) return; // Only local ledgers use this index to supply return rows.
      const nextHome = meCameHomePart(decks, !partial && !!first, history?.examples);
      if (home && nextHome) {
        const active = home.ownerDocument.activeElement;
        const target = meCarryReturns(home, nextHome, active);
        home.replaceWith(nextHome);
        if (target) target.focus({ preventScroll: true });
        else if (meReturnRows.has(active)) {
          nextHome.tabIndex = -1;
          nextHome.focus({ preventScroll: true });
        }
      }
      else if (nextHome) horizons.after(nextHome);
      if (nextHome) home = nextHome;
    };
    const ready = meDeckWords(d.id, publish);
    if (ready) publish(ready);
  }
  for (const d of decks) if (d.ledger && !d.index) requestIndex(d);
}

function showRecordBackup() {
  // the backup row sits in Today's record drawer: the door that lands on it opens it (tighten pass)
  S.todayRecordOpen = true;
  requestAnimationFrame(() => {
    document.getElementById('record-backup')?.scrollIntoView({ block: 'center' });
    document.getElementById('export-store')?.focus({ preventScroll: true });
  });
}

function renderLayoutChoice() {
  const section = el('div', 'settings-row is-stack settings-layout');
  section.id = 'settings-layout';
  const text = el('div', 'settings-row-text');
  text.append(el('span', 'settings-row-name', tx('レイアウト', 'Layout')), el('span', 'settings-row-note settings-layout-note', tx(
    '新しい並び：復習・本棚・辞書・試験・記録の五つ。カードはどちらも同じ。いつでも戻せる。',
    'New layout: five places — Review, Bookshelf, Dictionary, Tests, Progress. Your cards are the same in both; switch back any time.')));
  const choices = el('div', 'lang-seg settings-layout-choice');
  choices.setAttribute('role', 'group');
  choices.setAttribute('aria-label', tx('レイアウト', 'Layout'));
  for (const [id, ja, en] of [['current', 'いまの並び', 'Current'], ['places', '新しい並び', 'New layout']]) {
    const button = el('button', '', tx(ja, en));
    button.type = 'button';
    button.dataset.layout = id;
    button.setAttribute('aria-pressed', String((placesLayout() ? 'places' : 'current') === id));
    button.addEventListener('click', () => {
      if ((placesLayout() ? 'places' : 'current') === id) return;
      roomTransition(() => {
        setLayout(id);
        render();
        window.scrollTo(0, 0);
      });
    });
    choices.append(button);
  }
  section.append(text, choices);
  return section;
}

// Reading size belongs to the screen in hand, like voice and brush settings.
const READING_SIZE_KEY = 'kairo-reading-size-v1';
const READING_SIZES = ['100', '125', '150'];

function applyReadingSize(value) {
  const size = value === undefined
    ? wordPref(READING_SIZE_KEY, 'readingSize', READING_SIZES)
    : setWordPref(READING_SIZE_KEY, 'readingSize', READING_SIZES, value);
  document.documentElement.dataset.readingSize = size;
  return size;
}

function readingSizeRow(inReader = false) {
  // in Settings it lives in Look and language (#settings-general); in the reader it is a dial among the dials
  const row = el('div', inReader ? 'dial' : 'settings-row settings-writing-row');
  const name = el('span', inReader ? 'dial-label' : 'settings-row-name settings-writing-name', tx('文字サイズ', 'Reading size'));
  name.id = inReader ? 'reader-size-label' : 'settings-size-label';
  const group = el('div', inReader ? 'seg' : 'lang-seg settings-layout-choice settings-writing-choice');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-labelledby', name.id);
  const size = applyReadingSize();
  for (const value of READING_SIZES) {
    const button = el('button', '', `${value}%`);
    button.type = 'button';
    button.dataset.readingSize = value;
    button.setAttribute('aria-pressed', String(size === value));
    button.addEventListener('click', () => {
      applyReadingSize(value);
      for (const other of group.children) other.setAttribute('aria-pressed', String(other === button));
    });
    group.append(button);
  }
  if (inReader) row.append(name, group);
  else {
    const text = el('div', 'settings-row-text');
    text.append(name, el('span', 'settings-row-note', tx('読み物、辞書、覚えた語、札の文字', 'Text in readings, lookups, saved words and study')));
    row.append(text, group);
  }
  return row;
}

function renderWritingChoice() {
  const section = el('section', 'settings-sheet settings-writing');
  section.id = 'settings-writing';
  const body = el('div', 'settings-sheet-body');
  section.append(el('h2', 'eyebrow settings-sheet-label', tx('読みと声', 'Reading and voice')), body);
  const row = (id, ja, en, noteJa, noteEn, options, current, choose) => {
    const stack = options.length > 2;
    const line = el('div', `settings-row settings-writing-row${stack ? ' is-stack' : ''}`);
    const text = el('div', 'settings-row-text');
    const name = el('span', 'settings-row-name settings-writing-name', tx(ja, en));
    name.id = `${id}-name`;
    text.append(name, el('span', 'settings-row-note', tx(noteJa, noteEn)));
    const choices = el('div', 'lang-seg settings-layout-choice settings-writing-choice');
    choices.id = id;
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-labelledby', name.id);
    for (const [value, optionJa, optionEn] of options) {
      const button = el('button', '', tx(optionJa, optionEn));
      button.type = 'button';
      button.dataset.value = value;
      button.setAttribute('aria-pressed', String(current === value));
      button.addEventListener('click', () => {
        const chosen = choose(value);
        for (const other of choices.querySelectorAll('button')) other.setAttribute('aria-pressed', String(other.dataset.value === chosen));
      });
      choices.append(button);
    }
    line.append(text, choices);
    return line;
  };
  body.append(
    row('settings-brush', '筆 — 語が自分で書かれる', '筆 — a word writes itself', '語を近くで見ると、筆で書いてみせる', 'Brush strokes when you bring a word close',
      [['first', '初めての語', 'First meeting'], ['always', 'いつも', 'Always'], ['never', '書かない', 'Never']],
      wordBrush(), (value) => setWordPref(WORD_BRUSH_KEY, 'wordBrush', WORD_BRUSH, value)),
    // off unless he turns it on (a fresh device is silent): an answer shown and an opened word play once by themselves
    // only from a recording already available, and automatic reveal makes no new synthesis (corridor.js, WORD_VOICE);
    // the row is named in the one vocabulary's words for Bunki, where it covers both
    row('settings-voice', ...VOICE_WORDS.speakOnReveal, '録音があるときだけ、自動で読みます', 'Only when a recording is available',
      [['on', 'オン', 'On'], ['off', 'オフ', 'Off']],
      wordVoice(), (value) => setWordPref(WORD_VOICE_KEY, 'wordVoice', WORD_VOICE, value)),
    // on unless he turns it off (John, 2026-11-11: "the option to have no highlighting at all"): nothing is drawn over a
    // sentence being read, anywhere; the reading goes on as it was and the page still follows it
    row('settings-highlight', '読んでいる文をハイライト', 'Highlight what is being read', '読み上げ中の文に印をつける', 'Mark the sentence as it is read aloud',
      [['on', 'オン', 'On'], ['off', 'オフ', 'Off']],
      wordHighlight(), (value) => setReadHighlight(value)));
  // Voice: one row, connected or not; the pairing form (Connect) or the status and budget (Details) stand behind it
  const voiceServer = voiceSettingsBlock();
  if (voiceServer) body.append(voiceServer);
  return section;
}

function stampRegister() {
  const html = document.documentElement;
  const main = document.querySelector('#app > main');
  const room = ROOM_IDS[S.view] || S.view || 'door';
  const material = S.view === 'personaldeck' ? 'hall'
    : document.body.classList.contains('ginga') || !main ? 'door'
    : main.querySelector('.mock-opts, .mock-q, .guided-room[data-stage="question"]') ? 'attempt'
      : main.querySelector('.exam-confirm') ? 'threshold'
        : main.querySelector('.exam-score') ? 'results'
          : main.querySelector('.exam-levels') ? 'jlpt'
            : main.querySelector('.chat-log') ? 'tutor'
              : main.querySelector('#shelf-body') ? 'shelf'
                : main.querySelector('.mock-review') ? 'review' : 'hall';
  if (html.dataset.room !== room || html.dataset.register !== material) {
    html.dataset.room = room;
    html.dataset.register = material;
  }
  // the older sets have no .exam-progress: their counter is the card-kind after the policy line
  const progress = document.querySelector('.exam-progress') ||
    document.querySelector('#app > main[data-mock-set] > .card-kind:not(.mock-attempt-policy)');
  const counted = ((progress?.firstElementChild || progress)?.textContent || '').match(/(\d+)\s*(?:of|\/)\s*(\d+)/);
  if (counted) html.style.setProperty('--stage', String(Number(counted[1]) / Number(counted[2])));
  else html.style.removeProperty('--stage');
  const opts = document.querySelector('.mock-opts, .mock-q + .lesson-options');
  if (opts?.querySelector('[aria-pressed="true"], [aria-checked="true"], .chosen, .selected, .is-selected')) html.dataset.answered = '1';
  else delete html.dataset.answered;
  for (const door of document.querySelectorAll('#shelf-body button.grammar-link:not([data-grade])')) {
    const label = (door.textContent || '').replace(/\s+/g, ' ').trim();
    door.dataset.grade = REGISTER_ROOM_DOORS.some((names) => label.toLowerCase().startsWith(tx(...names).toLowerCase())) ? 'room'
      : REGISTER_LINE_DOORS.some((names) => label.toLowerCase().startsWith(tx(...names).toLowerCase())) ? 'line' : 'tool';
  }
}

function maintenanceScreenName() {
  try {
    const story = S.view === 'reader' ? passage() : null;
    const name = story ? null : ROOM_NAMES.rooms[S.view];
    const detail = S.stack.at(-1);
    return [story ? tx(`読み物「${readingTitle(story)}」`, `the story ${readingTitle(story, true) || readingTitle(story)}`) : name ? tx(...name) : '',
      detail?.id ? tx(`「${detail.id}」のページ`, `the page for ${detail.id}`) : ''].filter(Boolean).join(' · ');
  } catch { return ''; }
}

export { applyReadingSize, readingSizeRow, mergeGrammar, readRecordDrafts, portableRecord, meHelpLine, syncTrayCount, validArchiveTurn, validArchiveRows, storedArchiveRow, validStoredArchiveRows, validImportJournal, updateMeasurements, themeId, themeIx, primaryTabs, meSittingDate, meSittings, meGoal, meDaysTo, meDeckLedger, meDeckWords, meDate, meRevoked, meDays, meReadUnaided, meHorizons, meCameHome, meCopiedLine, meSeam, meSection, meBreakable, meHorizonRow, meGoalPlate, meGoalAsk, meHorizonsPart, meCameHomePart, meLinePart, meReviewPanel, renderMe, showRecordBackup, renderLayoutChoice, renderWritingChoice, stampRegister, maintenanceScreenName };
