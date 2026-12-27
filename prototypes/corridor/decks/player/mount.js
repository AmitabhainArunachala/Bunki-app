/**
 * 集中道場 deck player. One screen at a time: deck → study → done, plus the
 * word list and settings. The schedule is this deck's own ledger in
 * localStorage (`bunki-cloze:<deck id>`), never the corridor's word queue.
 *
 *   render(main, { deckId, storage, onLeave, openEntry, host, autoStart })
 * autoStart is an ephemeral entry request: true begins the same sitting as the home button,
 * false opens the deck home, and absent preserves the screen through host re-renders.
 *
 * openEntry({ t: 'grammar', id }) is optional: a host that can show a grammar entry passes it,
 * and the back's 文法 links call it; without it they are plain labels.
 * host is optional too: the host lexicon adapter (decks/player/host.js, built by the corridor)
 * { name, lookup(token), open(entry), isTaken(entry), take(entry), addToList?(entry, invoker) }. The
 * corridor passes one; the standalone study pages have none (null), and nothing here pretends
 * to a dictionary it does not have. With a host and no openEntry, 文法 links open through it.
 */
import {
  RATINGS,
  STATE_FORMAT,
  VERSION,
  admitDeckGrade,
  buildQueue,
  buriedToday,
  buriedWords,
  cardTokens,
  changeOf,
  closeLines,
  createScheduler,
  defTokens,
  grade,
  indexDeck,
  inspectState,
  isLeech,
  isSuspended,
  LEARN_AHEAD_MS,
  learningSoon,
  logLookup,
  nextInPass,
  normalizeState,
  passAfter,
  pauseWords,
  preview,
  refusalWords,
  repairCard,
  restoreSuspended,
  servable,
  sittingTally,
  skipFor,
  suspendCard,
  swapCard,
  swapTarget,
  undoChange,
  validateDeck,
  wordStatus,
} from './engine.js';
import {isSharedDeck,isSharedStudyMode} from '../../shared-study-content.mjs';
import { quickAnswers } from './quick-answer.js';
const sharedPlayer = () => import('./shared-mount.mjs');

const fsrsApi = window.__TSFSRS__ || (await import('../../vendor/shared-study-engine/client/vendor/ts-fsrs.mjs'));
const pin = window.__CORRIDOR_BUNDLE__?.['fsrs-pin'] || (await fetchJson(new URL('../../data/fsrs-pin.json', import.meta.url)));
const scheduler = createScheduler(fsrsApi, pin);

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.json();
}

const decks = new Map();
async function loadDeck(deckId) {
  if (decks.has(deckId)) return decks.get(deckId);
  const packed = window.__CORRIDOR_BUNDLE__?.[`decks/${deckId}`] || window.__KP_DECKS__?.[deckId];
  const deck = packed || (await fetchJson(new URL(`../${deckId}/deck.json`, import.meta.url)));
  const problems = validateDeck(deck);
  if (problems.length) throw new Error(problems[0]);
  const entry = { deck, index: indexDeck(deck) };
  decks.set(deckId, entry);
  return entry;
}

/* the deck's tokens side file (deck.tokens, build.py with_tokens), fetched once, on demand:
 * only a host lexicon has anything to do with them, so nothing loads them at start */
const tokenFiles = new Map();
/** deck → its tokens once they have arrived, so a repaint draws the back's taps at once */
const tokensReady = new Map();
function loadTokens(deckId, deck) {
  if (typeof deck?.tokens !== 'string') return Promise.resolve(null);
  if (!tokenFiles.has(deckId)) {
    const packed = window.__CORRIDOR_BUNDLE__?.[`decks/${deckId}/tokens`];
    tokenFiles.set(
      deckId,
      packed
        ? Promise.resolve(packed)
        : fetchJson(new URL(`../${deckId}/${deck.tokens}`, import.meta.url)).catch(() => {
            tokenFiles.delete(deckId); // a failed fetch is retried on the next ask
            return null;
          }),
    );
  }
  return tokenFiles.get(deckId);
}

/* The words' explanations (decks/word-notes.json, scripts/build-word-notes.mjs): every deck's words in one file, fetched
 * once when a sitting starts. Must M11: a card back always has an explanation. */
let wordNotes = null;
let wordNotesLoading = null;
function loadWordNotes() {
  if (wordNotes || window.__CORRIDOR_BUNDLE__ || window.__KP_DECKS__) return Promise.resolve(wordNotes);
  return (wordNotesLoading ||= fetchJson(new URL('../word-notes.json', import.meta.url))
    .then((file) => (wordNotes = new Map(file.rows.map(([term, reading, , note]) => [`${term}|${reading}`, note]))))
    .catch(() => { wordNotesLoading = null; return null; })); // a failed fetch is retried on the next sitting
}
const wordNote = (word) => wordNotes?.get(`${word.term}|${word.reading}`) || '';

/** one card's tokens [{ s, b, r, k, ref, at, p? }] (engine cardTokens), or null when the deck has none */
export async function tokensFor(deckId, cardId) {
  const { deck, index } = await loadDeck(deckId);
  const hit = index.cards.get(cardId);
  if (!hit) return null;
  if (Array.isArray(hit.card.tokens)) return cardTokens(hit.card);
  return cardTokens(hit.card, await loadTokens(deckId, deck));
}

const HOST_METHODS = ['lookup', 'open', 'isTaken', 'take'];
/** the host adapter as given, or null when it is missing or lacks a method */
function hostOf(host) {
  return host && HOST_METHODS.every((m) => typeof host[m] === 'function') ? host : null;
}

/** the host lexicon adapter of the mounted player, or null (standalone, or no host passed) */
export function hostAdapter() {
  return ctx?.host || null;
}

/* ------------------------------------------------------------- state */
/* mode: 'read' (読んで思い出す, the contract's default), 'self' (穴埋め, the MCD blank preset) or
 * 'choice' (4択); gloss: the English fold on the back starts closed ('tap') or open ('show', the
 * per-deck "always show" switch); zoom: 'auto' (焦点 once a card has been seen, 全文 on a new one)
 * or the learner's 'full' | 'focus'; againCoachSeen: the current 「もう一度」 rule under the grade bar was shown
 * once; sittings: how many sittings this deck has started (the tap and swipe hints retire after
 * HINT_SITTINGS). A stored `hint` (the front hint, retired by STANDARD A37) is ignored. */
const PREFS_DEFAULT = { newPerDay: 15, mode: 'read', gloss: 'tap', zoom: 'auto', againCoachSeen: false, sittings: 0 };
/** 「タップして答えを見る」 and the swipe hint show for this many sittings per deck, then retire */
const HINT_SITTINGS = 3;
// the sitting (srs-core's rule): ahead — the learner chose to review learning steps early; pass — the cards that choice
// still covers (engine nextInPass); early — the card on screen
// came by that choice; pause — nothing else is left but cards in a learning step ({ count, words, at, canEarly });
// shown — the card's stored record when it was put on screen (a grade refuses if another window changed it since)
const ui = { screen: 'home', queue: [], pos: 0, revealed: false, seen: false, picked: null, undo: null, done: 0, right: 0, log: [], practised: new Set(), started: 0, q: '', open: null, from: null, toast: '', rail: 0, sheet: null, pop: null, ahead: false, pass: null, passFrom: 0, early: false, pause: null, shown: 'null', buried: 0 };
let ctx = null; // { root, deck, deckKey, index, storage, onLeave, openEntry, host, tokenFile, gloss, state, ledgerText, scheduler, prefs, notice }
let mountRequest = 0;
let revealTok = 0;
let pendingStart = null;

/** Transient reading state belongs to one face, never to the learner ledger. */
export function capturePresentation({ includeInert = false } = {}) {
  if (!includeInert && ctx?.root?.closest('[inert]')) return null;
  // L · null, never false: a deck left behind keeps its ctx with a detached root, and `false?.querySelector()` throws
  // (?. guards only null/undefined), which aborted every later render() — the room change to Guided never came
  const face = ctx?.root?.isConnected ? ctx.root.querySelector('#kp-card') : null;
  const passage = face?.querySelector('.kp-sentence');
  if (!passage || ui.screen !== 'study') return null;
  return {
    deck: ctx.deckKey, card: face.dataset.card, revealed: ui.revealed,
    folds: [...face.querySelectorAll('.kp-fold')].map(n => ({ key: [...n.classList].find(c => c.startsWith('kp-f-')), open: n.open })),
    context: [...passage.querySelectorAll('.kp-ctx')].map(n => ({ side: n.dataset.side, open: n.dataset.open || '' })),
    windowed: passage.classList.contains('kp-window'), height: passage.style.getPropertyValue('--kp-window-h'),
    foldSeatGap: face.querySelector('.kp-folds')?.style.marginTop || '',
    inner: passage.scrollTop, anchor: passage.getBoundingClientRect().top, page: window.scrollY,
    fitted: backFits(),
  };
}

function presentationMatches(saved) {
  return saved && ctx?.root?.isConnected && saved.deck === ctx.deckKey && saved.card === ui.queue[ui.pos] && saved.revealed === ui.revealed && ui.screen === 'study';
}
function externalSheet() {
  return ctx.root.closest('[inert]') || document.querySelector('#sheet, #stroke-page, dialog[open]');
}
function restorePresentation(saved, { seat = true } = {}) {
  if (!presentationMatches(saved)) return;
  const face = ctx.root.querySelector('#kp-card');
  const passage = face?.querySelector('.kp-sentence');
  if (!passage) return;
  // This spacing belongs to the current reading pose, including a deliberately
  // scrolled pose that must not be automatically fitted again on return.
  const folds = face.querySelector('.kp-folds');
  if (folds) folds.style.marginTop = saved.foldSeatGap || '';
  for (const fold of saved.folds) {
    const node = fold.key && face.querySelector(`.${fold.key}`);
    if (node) node.open = fold.open;
  }
  for (const part of saved.context) {
    const node = passage.querySelector(`.kp-ctx[data-side="${part.side}"]`);
    if (!node) continue;
    node.dataset.open = part.open;
    node.querySelector('.kp-more')?.setAttribute('aria-expanded', String(part.open === '1'));
  }
  if (saved.windowed) {
    passage.classList.add('kp-window');
    passage.style.setProperty('--kp-window-h', saved.height);
    watchWindowEdges(passage, face);
  }
  placeWindowControls(face, passage, saved.windowed);
  passage.scrollTop = saved.inner;
  fitClamps(face);
  if (!seat || externalSheet()) return;
  window.scrollTo({ top: Math.max(0, window.scrollY + passage.getBoundingClientRect().top - saved.anchor), behavior: 'instant' });
  refitBack(saved);
}

/** Whether the revealed card's reading controls fit and no fold row crosses the grade bar;
 * null when that question does not apply (the front, or no pinned bar). */
function backFits() {
  if (!ui.revealed) return null;
  const face = ctx.root.querySelector('#kp-card');
  const toggle = face?.querySelector('.kp-zoom');
  const target = face?.querySelector('.kp-target');
  const passage = face?.querySelector('.kp-sentence');
  const def = face?.querySelector('.kp-answer > .kp-def');
  const bar = ctx.root.querySelector('.kp-grades');
  if (!target || !passage || !def || !bar || getComputedStyle(bar).position !== 'fixed') return null;
  const barTop = bar.getBoundingClientRect().top;
  const top = topInset() + SETTLE_GAP, bottom = barTop - SETTLE_GAP;
  const transform = getComputedStyle(def.parentElement).transform;
  const lift = transform && transform !== 'none' ? new DOMMatrixReadOnly(transform).m42 : 0;
  const mark = target.getBoundingClientRect();
  const view = passage.getBoundingClientRect();
  const windowed = passage.classList.contains('kp-window');
  const clearTarget = mark.top >= Math.max(top, windowed ? view.top : top) - 1 && mark.bottom <= Math.min(bottom, windowed ? view.bottom : bottom) + 1;
  const clearToggle = !toggle || (toggle.getBoundingClientRect().top >= top - 1 && toggle.getBoundingClientRect().bottom <= bottom + 1);
  const dockTop = barTop + Math.max(0, (parseFloat(getComputedStyle(bar).paddingTop) || 0) - 1);
  const clearFolds = [...face.querySelectorAll(FOLD_ROWS)].every(node => {
    const row = node.getBoundingClientRect();
    return row.bottom - lift <= bottom + 0.5 || row.top - lift >= dockTop - 0.5;
  });
  const cand = answerSaid(def);
  const said = cand && cand.getClientRects().length ? cand : def;
  const saidBottom = said.getBoundingClientRect().bottom - lift;
  return clearToggle && clearTarget && saidBottom <= bottom + 1 && clearFolds;
}

/** World fonts can reflow in place. Refit only when reading controls that fitted no longer do;
 * the learner's own Full/Focus choice rebuilds the passage, so it always refits. */
function refitBack(saved, always = false) {
  if (!ui.revealed || externalSheet()) return;
  fitBar();
  if ((!always && saved.fitted !== true) || backFits() !== false) return;
  windowPassage(saved.inner, window.scrollY);
  settleBack();
}
export async function refitPresentation(always = false) {
  const saved = capturePresentation(), owner = ctx, request = mountRequest, tok = revealTok;
  if (!saved || externalSheet()) return;
  let touched = false;
  const touch = () => { touched = true; };
  const inputs = ['pointerdown', 'wheel', 'touchstart', 'keydown'];
  for (const type of inputs) window.addEventListener(type, touch, { capture: true, passive: true });
  try {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  } finally {
    for (const type of inputs) window.removeEventListener(type, touch, { capture: true });
  }
  if (touched || ctx !== owner || request !== mountRequest || tok !== revealTok || !presentationMatches(saved) || externalSheet()) return;
  refitBack(saved, always);
}

const stateKey = (id) => `bunki-cloze:${id}`;
/** the ledgers that restores replaced, each as it was just before */
const beforeRestoreKey = (id) => `bunki-cloze:${id}:before-restore`;
/** a stored ledger this player could not read, set aside before anything is saved over it */
const quarantineKey = (id) => `bunki-cloze:${id}:quarantine`;
const prefsKey = (deckId) => `bunki-cloze:prefs:v3:${deckId}`; // one set per deck
/** the deck wears the world (one hand, slice D): a look a deck or a stored preference once named is
 * ignored and never written back — there is one material */
function prefsFor(storage, deck) {
  const defaults = { ...(deck.defaults || {}) };
  delete defaults.look;
  const stored = { ...(readJson(storage, prefsKey(deck.id)) || {}) };
  delete stored.look;
  return { ...PREFS_DEFAULT, ...defaults, ...stored };
}
function storePrefs(prefs) {
  const stored = { ...prefs };
  delete stored.look;
  return writeJson(ctx.storage, prefsKey(ctx.deck.id), stored);
}
function readJson(storage, key) {
  try {
    return JSON.parse(storage.getItem(key) || 'null');
  } catch {
    return null;
  }
}
function writeJson(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
function writeRaw(storage, key, text) {
  try {
    storage.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}
/** the nth text set aside under a key: the key itself, then :2, :3 and so on, without a gap */
const copyKey = (base, n) => (n === 1 ? base : `${base}:${n}`);
/** set a text aside; an earlier, different one is never written over. False when it could not be stored. */
function setAside(storage, base, text) {
  try {
    for (let n = 1; ; n += 1) {
      const held = storage.getItem(copyKey(base, n));
      if (held === text) return true;
      if (held == null) return writeRaw(storage, copyKey(base, n), text);
    }
  } catch {
    return false;
  }
}
/** when a stored card was last answered, in ms; 0 without a date */
const answeredAt = (stored) => Date.parse(stored?.last_review) || 0;
/**
 * The ledgers that restores replaced, the latest answer first: [{ text, cards, last }], last in ms, 0 without a date. One
 * that `state`, the ledger in place, goes on from (each card is there and was answered no earlier) is left out: putting
 * it back would only take answers away.
 */
function replacedLedgers(storage, deck, state) {
  const found = [];
  try {
    for (let n = 1; ; n += 1) {
      const text = storage.getItem(copyKey(beforeRestoreKey(deck.id), n));
      if (text == null) break;
      let raw = null;
      try {
        raw = JSON.parse(text);
      } catch {
        /* no ledger to offer */
      }
      const cards = Object.entries(normalizeState(raw, deck).cards);
      if (cards.every(([id, was]) => state.cards[id] && answeredAt(state.cards[id]) >= answeredAt(was))) continue;
      found.push({ text, cards: cards.length, last: Math.max(...cards.map(([, was]) => answeredAt(was))) });
    }
  } catch {
    /* no storage to read */
  }
  return found.sort((a, b) => b.last - a.last);
}
const QUARANTINED = '前の記録を読み取れなかったので、別に保管しました。';
/**
 * The stored ledger for a deck. When the stored text is there but none of its
 * card records can be read, the text is copied to the quarantine key first, so
 * the next save cannot erase it; notice then says so.
 */
function loadState(storage, deck) {
  let text;
  try {
    text = storage.getItem(stateKey(deck.id));
  } catch {
    return { state: normalizeState(null, deck), notice: SAVE_FAILED, text: undefined };
  }
  let raw = null;
  let unreadable = false;
  if (text != null) {
    try {
      raw = JSON.parse(text);
      unreadable = raw?.format !== STATE_FORMAT || raw?.version !== VERSION || raw?.deckId !== deck.id;
    } catch {
      unreadable = true;
    }
  }
  const state = normalizeState(raw, deck);
  const storedCards = raw && typeof raw === 'object' && raw.cards && typeof raw.cards === 'object' ? Object.keys(raw.cards).length : 0;
  if (text != null && !Object.keys(state.cards).length && (unreadable || storedCards)) {
    const kept = setAside(storage, quarantineKey(deck.id), text);
    return { state, notice: kept ? QUARANTINED : SAVE_FAILED, text: kept ? text : undefined };
  }
  return { state, notice: '', text };
}
/** write a candidate ledger; the caller adopts it only when this returns true. The text written becomes this
 * window's revision of the ledger (writeLedger). */
function save(state) {
  if (!ctx || isSharedStudyMode()) return false;
  const text = JSON.stringify(state);
  if (!writeRaw(ctx.storage, stateKey(ctx.deck.id), text)) return false;
  ctx.ledgerText = text;
  return true;
}
/**
 * The one way a grade, an undo or a repair reaches the ledger: fresh-read-then-write with a revision check.
 * The revision is the exact stored text this window last read or wrote. When another window (a second tab, an
 * open standalone page) has written since, its ledger is read again and the change is made on it (merge);
 * `change(fresh)` may refuse by returning null, as a grade does when its card was answered there. A whole
 * ledger this window holds is never written over newer grades (sol, 10-19: four six-day dates were rolled back).
 * A stored ledger that cannot be read is not adopted. Returns { state, before } | { refused: true } | { failed: true }.
 */
function readLedger(text, deck) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || raw.format !== STATE_FORMAT || raw.version !== VERSION || raw.deckId !== deck.id ||
      !raw.cards || typeof raw.cards !== 'object' || Array.isArray(raw.cards)) return null;
  const state = normalizeState(raw, deck);
  return Object.keys(raw.cards).length && !Object.keys(state.cards).length ? null : state;
}

function writeLedger(change) {
  let text;
  try {
    text = ctx.storage.getItem(stateKey(ctx.deck.id));
  } catch {
    return { failed: true };
  }
  if (text !== ctx.ledgerText) {
    // A removed or unreadable revision cannot be merged. Keep the durable
    // bytes and the open card, so the learner can recover before retrying.
    if (text == null) return { failed: true };
    const read = readLedger(text, ctx.deck);
    if (!read) return { failed: true };
    ctx.state = read;
    ctx.ledgerText = text;
  }
  const before = ctx.state;
  const next = change(before);
  if (!next) return { refused: true };
  if (!save(next)) return { failed: true };
  ctx.state = next;
  return { state: next, before };
}
/** another window wrote this deck's ledger: read it now, so what this one shows and answers is current */
function onStorage(e) {
  if (!ctx?.root?.isConnected || e.storageArea !== ctx.storage || e.key !== stateKey(ctx.deck.id) || e.newValue == null || e.newValue === ctx.ledgerText) return;
  const read = readLedger(e.newValue, ctx.deck);
  if (!read) return;
  ctx.state = read;
  ctx.ledgerText = e.newValue;
  // a close that is waiting on cards in a learning step counts them again; the card on screen is checked when answered
  if (ui.screen === 'home' || (ui.screen === 'study' && !ui.queue[ui.pos])) {
    if (ui.screen === 'study') refreshPause();
    paint();
  }
}
/** adopt new settings only once they are stored */
function savePrefs(prefs) {
  if (!storePrefs(prefs)) return saveFailed();
  ctx.prefs = prefs;
  ui.toast = '';
  paintResponse({ hold: false });
}
const SAVE_FAILED = '保存できませんでした。設定のバックアップから記録をコピーして保管してください。';
/** nothing changed: say so and keep the screen as it is */
function saveFailed() {
  ui.toast = SAVE_FAILED;
  paint();
  return false;
}


/** UI chrome follows the host language; Japanese learning data is never translated. */
const UI_EN = {
  "前の記録を読み取れなかったので、別に保管しました。": "The previous record could not be read, so it was kept separately.",
  "保存できませんでした。設定のバックアップから記録をコピーして保管してください。": "Could not save. Copy and keep your record from Settings → Backup.",
  "前の文をすべて表示": "Show all preceding sentences",
  "後の文をすべて表示": "Show all following sentences",
  "バックアップへ": "Go to backup",
  "元に戻す": "Undo",
  "戻る": "Back",
  "復習": "Review",
  "新しいカード": "New cards",
  "定着した語": "Known words",
  "苦手": "Difficult",
  "今日はここまで": "Done for today",
  "テーマ": "Themes",
  "語の一覧": "Word list",
  "設定": "Settings",
  "終わる": "End session",
  "例文": "Example",
  "初めて": "New",
  "ヒント": "Hint",
  "意味を思い出してからタップ": "Recall the meaning, then tap",
  "タップして答えを見る": "Tap to reveal the answer",
  "正解": "Correct",
  "次へ →": "Next →",
  "わからない": "I don’t know",
  "答えを見る": "Reveal answer",
  "ひとつ戻す": "Undo last answer",
  "文章の表示": "Passage view",
  "全文": "Full passage",
  "焦点": "Focus",
  "英語": "English",
  "注 ": "Note ",
  "英訳": "Translation",
  "漢字の形と意味": "Kanji form and meaning",
  "類語": "Related words",
  "同じ字・同じ読みの、学習中の語": "Study words sharing a kanji or reading",
  "参照": "See also",
  "閉じる": "Close",
  "ここでは保存できません": "Can't save from here.",
  "削除": "Remove",
  "このカードを削除": "Remove this card",
  "このカードを削除（保留にする・あとで戻せる）": "Remove this card from study (pause it; restore it later)",
  "別の文に替える": "Use another sentence",
  "替えられる文がありません": "No alternative sentence available",
  "ヒントを付ける": "Add a hint",
  "ヒントはもう付いています": "A hint is already attached",
  "保留": "Pause",
  "このカードを休ませる": "Rest this card",
  "このまま続ける": "Continue with this card",
  "ライセンス ": "License ",
  "出典": "Source",
  "もう一度": "Again",
  "思い出せた": "Recalled",
  "← もう一度　　左右をタップ・スワイプ　　正解 →": "← Again　　Tap a side or swipe　　Good →",
  "このヒントを閉じる": "Dismiss this hint",
  "この札は別のウィンドウで答えました。次の札へ進みます。": "This card was answered in another window. On to the next one.",
  "別のウィンドウで答えが変わったので、戻せませんでした。": "The answer changed in another window, so it could not be undone.",
  "おつかれさま": "Session complete",
  "回答": "Answers",
  "思い出せた割合": "Recall rate",
  "今日の分は終わり。また明日。": "Today’s work is done. Return tomorrow.",
  "デッキに戻る": "Back to the deck",
  "検索 — 漢字・かな・英語": "Search — kanji, kana or English",
  "該当する語はありません。": "No matching words.",
  "このデッキのしくみ": "How this deck works",
  "一日の新しいカード": "New cards per day",
  "答え方": "Answer mode",
  "読んで思い出す": "Read and recall",
  "穴埋め": "Fill the blank",
  "4択": "Multiple choice",
  "英語の意味（答えの「英語」）": "English meaning on the answer",
  "タップで開く": "Open on tap",
  "いつも開いておく": "Always open",
  "色（テーマ）": "Colors (theme)",
  "バックアップの文字列": "Backup text",
  "端末の保存領域：不明": "Device storage: unknown",
  "バックアップ": "Backup",
  "記録はこの端末だけに保存されます。コピーして保管し、別の端末で貼り付けて復元できます。": "Your record is saved on this device. Copy and keep a backup; paste it on another device to restore.",
  "コピー": "Copy",
  "コピーしました。": "Copied.",
  "選択しました。手動でコピーしてください。": "Selected. Copy the text manually.",
  "復元": "Restore",
  "ありません": "None",
  "保留中のカード": "Paused cards",
  "削除したカードと、つまずきが続いて休ませたカード。記録は消えていません。": "Removed cards and cards paused after repeated difficulty. Their records are preserved.",
  "読み取れません。バックアップの文字列をそのまま貼り付けてください。": "Could not read this backup. Paste the complete backup text.",
  "このデッキのバックアップではありません。": "This is not a backup for this deck.",
  "カードの記録が入っていません。": "This backup has no card records.",
  "壊れた記録が含まれています。": "This backup contains damaged records.",
  "保存領域がいっぱいで、置き換えられませんでした。": "Storage is full. The record could not be replaced.",
  "置き換える": "Replace",
  "読み込み中…": "Loading…",
  "このカードを削除しました（設定 › 保留中のカード から戻せます）。": "Card removed. Restore it from Settings → Paused cards.",
  "別の文に替えました。前の文は保留にしました。": "Changed to another sentence. The previous sentence is paused.",
  "保留にしました（設定 › 保留中のカード から戻せます）。": "Card paused. Restore it from Settings → Paused cards.",
  "答えを見て初めて分かったなら「もう一度」": "If the answer was new to you, choose Again",
  "この文だけの英訳は未対応です（全文の英訳と文の区切りが合いません）": "A translation of this sentence is unavailable because the sentence boundaries do not match.",
  "未": "New",
  "学習中": "Learning",
  "定着中": "Growing",
  "定着": "Known",
  "語": "Word",
  "字": "Kanji",
  "文法": "Grammar",
  "同": "Same kanji",
  "読": "Same reading",
  "文体": "Register",
  "文体 ": "Style ",
  "話題": "Topic",
  "ニュース": "News",
  "ブログ": "Blog",
  "企業サイト": "Company site",
  "公的機関": "Public institution",
  "文学": "Literature",
  "SNS": "Social media",
  "例文集": "Examples",
  "ウェブ": "Web",
  "書き下ろし": "Original composition",
  "墨": "Ink",
  "藍": "Indigo",
  "全体のテーマ": "App theme",
  "抹茶": "Matcha",
  "黒板": "Chalkboard",
  "和紙": "Washi",
  "桜": "Cherry blossom",
  "白": "White",
  "高": "High contrast",
  "講義": "Lecture",
  "講義・本の要約": "Lectures and book summaries",
  "報道": "Reporting",
  "ニュース・解説": "News and commentary",
  "論説": "Essay",
  "エッセイ・思想": "Essays and ideas",
  "会話": "Conversation",
  "話し言葉": "Spoken language",
  "学び": "Learning",
  "勉強法・学習の話": "Study and learning",
  "話し方": "Expression",
  "話し方・書き方の話": "Speaking and writing",
  "心と学び": "Mind and learning",
  "インド・仏教": "India and Buddhism",
  "インド哲学と仏教": "Indian philosophy and Buddhism",
  "AI・半導体": "AI and semiconductors",
  "AI と半導体": "AI and semiconductors",
  "世界史": "World history",
  "日本語": "Japanese",
  "日本語についての話": "Japanese language",
  "対義語": "Opposites",
  "同じ字": "Same kanji",
  "言い換え": "Paraphrase",
  "よく一緒に": "Common pairing",
  "関連": "Related",
  "別の文に替えた": "Changed sentence",
  "このデッキは AJATT の MCD（Massive-Context Cloze Deletion）の文章でできています。ふだんは「読んで思い出す」で解きます。": "This deck uses AJATT’s Massive-Context Cloze Deletion passages. Read and recall is the default mode.",
  "表：ニュース・ウィキペディア・文学から取った本物の文章と、このデッキのために書いた文章（2〜5文）。覚える言葉は色つき。読み・英語・ヒントは出ない。読んで、意味と読みを思い出してからタップ。": "The front shows real passages from news, Wikipedia and literature, plus original passages of two to five sentences. The target is marked. Readings, English and hints stay hidden; recall the meaning and reading before tapping.",
  "設定 › 答え方 › 穴埋め にすると MCD の穴埋めになる。「語」カードは単語まるごとが穴（同じ言葉が二度出てくる文章では、両方とも空欄）。": "Choose Settings → Answer mode → Fill the blank for MCD. Word cards hide the whole target, including repeated occurrences.",
  "「字」カードは単語の漢字ひとつが穴。〔 〕の読みを手がかりに、その字を思い出す（語ごとに一つの文章で）。穴埋めと4択のときだけ出てくる（読んで思い出すでは休み。記録は消えない）。": "Kanji cards hide one character and provide a bracketed reading cue. They appear in fill-the-blank or multiple-choice mode. Read-and-recall mode rests them without deleting their records.",
  "ひとつの文章から何枚もカードができる（1枚に未知はひとつ）。慣れたら次の文章が開き、同じ言葉に別の文脈で出会う。": "One passage can supply several cards, with one target per card. As a word settles, the next passage opens with a different context.",
  "裏：ふりがな付きの全文、読み、品詞、日本語の説明。英語の意味、その文の英訳、漢字の形と意味、ほかの文章、出典はタップで開く。": "The back shows the passage with readings, the target’s reading, part of speech and Japanese definition. Open the folds for English meaning, sentence translation, kanji details, other passages and sources.",
  "裏の文章と日本語の説明は、言葉をタップすると意味が出る（回廊では覚えるにも保存できる）。タップは採点に入らず、予定も変わらない。": "Tap words in the revealed passage or Japanese definition to look them up. KAIRO can also save them. Lookups do not grade the card or change its schedule.",
  "判定は「もう一度・難しい・正解・簡単」の四つ（FSRS-6）。迷ったら「もう一度」。": "Four grades: Again, Hard, Good and Easy (FSRS-6). Choose Again when unsure.",
  "N1〜N3 の札は、公開の JLPT 語彙リスト（open-anki-jlpt-decks 系、2010年以前の旧基準）による目安。JLPT は公式の語彙リストを出していない。リストに載っていない語には札がない。": "N1–N3 labels are estimates from public vocabulary lists based on pre-2010 standards. JLPT publishes no official vocabulary list. Words absent from those lists carry no level label.",
  "このデッキは「1文1語」の読みカードです（Tatsumoto の Targeted Sentence Card）。": "This is a targeted sentence-card deck: one sentence, one word.",
  "表：本物の日本語の文。覚える語は色つき。英語も読みも出ない。読んで、意味を思い出してからタップ。": "The front shows a real Japanese sentence with the target marked. Readings and English stay hidden. Read, recall the meaning, then tap.",
  "裏：まず読み・品詞・ふりがな・日本語の説明。英語の意味、文の英訳、漢字の形と意味、出典はタップで開く。思い出せたら「正解」（時間がかかったら「難しい」、すぐなら「簡単」）、だめなら「もう一度」。": "The back first shows readings, part of speech and a Japanese definition. Open folds for English, sentence translation, kanji details and sources. Choose Good if you recalled it (Hard if it took effort, Easy if it came at once); otherwise choose Again.",
  "よく使う語は文が2〜3つ。一つ目が定着すると（約2週間）、次の文が開く。": "Common words have two or three sentences. Once the first settles, in roughly two weeks, the next sentence opens.",
  "N2・N1 相当の語を、一枚に一つ、4〜5文の文章の中で覚えるデッキです。ふだんは「読んで思い出す」で解きます。": "This deck teaches one N2- or N1-equivalent word per card inside an original passage of four or five sentences. Read and recall is the default.",
  "表：このデッキのために書いた文章。覚える言葉は色つき。読み・英語は出ない。読んで、意味と読みを思い出してからタップ。": "The front shows an original passage with the target marked. Readings and English stay hidden. Read, recall its meaning and reading, then tap.",
  "裏：ふりがな付きの全文、読み、品詞、日本語の説明と使い方。英語の意味とその文の英訳はタップで開く。": "The back shows the passage with readings, the target’s reading, part of speech, Japanese definition and usage. Open folds for English meaning and the target sentence’s translation.",
  "文章はすべて書き下ろし。自然さ・事実・レベルを、書き手とは別のモデルが一枚ずつ確かめています。級は公開リストによる目安です。": "Every passage is original. A model separate from its author checks naturalness, facts and level for each card. Level labels are estimates from public lists."
};
// a refused grade's one plain line (the shared answer admission, HOOKS-SPEC §3.6): the same wording on every surface
for (const reason of ['no-shared-admission', 'mark-unavailable']) UI_EN[refusalWords(reason, 'ja')] = refusalWords(reason, 'en');
const t = (ja, en = UI_EN[ja]) => ctx?.english !== false ? (en ?? ja) : ja;

/* ------------------------------------------------------------- helpers */
function el(tag, cls, ...kids) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (/(?:^| )(?:kp-word|kp-def|kp-note|kp-pop-def)(?: |$)/.test(cls || '')) node.lang = 'ja';
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return node;
}
function btn(cls, label, onClick, attrs = {}) {
  const b = el('button', cls, label);
  b.type = 'button';
  if (/(?:^| )(?:kp-choice|kp-row|kp-fam|kp-see-link)(?: |$)/.test(cls || '')) b.dataset.uiContent = 'learning';
  for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v);
  b.addEventListener('click', onClick);
  return b;
}
const KANJI = /[㐀-鿿々〆ヵヶ]/;
const MIN = 60e3;
const DAY = 864e5;
/** a count in figures with a thousands separator (2,435), and in English its noun in the right number */
const fmtN = (n) => Number(n).toLocaleString('en-US');
const nounEn = (n, one, many = `${one}s`) => `${fmtN(n)} ${n === 1 ? one : many}`;
/** the wait a grade pad (or the session close) names: 1 day, 2 days, 1 year, 1.5 years; never "1 days" */
function fmtWait(ms) {
  if (ms < 60 * MIN) return t(`${Math.max(1, Math.round(ms / MIN))}分`, `${Math.max(1, Math.round(ms / MIN))} min`);
  if (ms < DAY) return t(`${Math.round(ms / (60 * MIN))}時間`, `${Math.round(ms / (60 * MIN))} hr`);
  if (ms < 30 * DAY) return t(`${Math.round(ms / DAY)}日`, nounEn(Math.round(ms / DAY), 'day'));
  if (ms < 365 * DAY) return t(`${Math.round(ms / (30 * DAY))}か月`, nounEn(Math.round(ms / (30 * DAY)), 'month'));
  const years = Number((ms / (365 * DAY)).toFixed(1));
  return t(`${years}年`, `${years} ${years === 1 ? 'year' : 'years'}`);
}
const KIND_NAME = { news: 'ニュース', blog: 'ブログ', qa: 'Q&A', company: '企業サイト', gov: '公的機関', literature: '文学', tatoeba: 'Tatoeba', wiki: 'Wikipedia', social: 'SNS', 'example-bank': '例文集', other: 'ウェブ', original: '書き下ろし' };
const STATUS = {
  new: ['未', 'kp-st-new'],
  learning: ['学習中', 'kp-st-learn'],
  growing: ['定着中', 'kp-st-grow'],
  known: ['定着', 'kp-st-known'],
  hard: ['苦手', 'kp-st-hard'],
};

/**
 * Where each sentence of a passage ends: after 。！？ outside brackets, with the closing
 * marks that follow; the last sentence runs to the end. build.py (sentence_ends) cuts the
 * passage the same way to pick the English of the target sentence.
 */
const JA_OPEN = '「『（(【〈《';
const JA_CLOSE = '」』）)】〉》';
const JA_END = '。！？!?';
function sentenceEnds(ja) {
  const out = [];
  let depth = 0;
  for (let i = 0; i < ja.length; ) {
    const ch = ja[i];
    if (JA_OPEN.includes(ch)) depth++;
    else if (JA_CLOSE.includes(ch)) depth = Math.max(0, depth - 1);
    else if (JA_END.includes(ch) && depth === 0) {
      let j = i + 1;
      while (j < ja.length && (JA_END.includes(ja[j]) || JA_CLOSE.includes(ja[j]))) j++;
      out.push(j);
      i = j;
      continue;
    }
    i++;
  }
  const last = out.at(-1) ?? 0;
  if (last < ja.length) {
    if (ja.slice(last).trim() || !out.length) out.push(ja.length);
    else out[out.length - 1] = ja.length;
  }
  return out;
}

/** sentence → nodes. front: the card's front (CARD_CONTRACT_V2 §2): no readings, no English,
 * nothing to tap; blank: hide the target; ruby: 'all' (the back: a reading over every kanji) |
 * 'none' (what the front forces); split: wrap each sentence of a passage in .kp-s, the one
 * holding the target marked data-focus, so the back can dim the others (zoom); clamp (the back
 * only): the sentences before and after the target each in a .kp-ctx group that 焦点 folds to
 * two dimmed lines with a ⋯ to open it (STANDARD A38); taps (the back only, STANDARD A44):
 * { units, onTap } — each unit ({ at, len }, tapUnits) becomes one .kp-tok tap target over its
 * characters, and the target itself opens the card's own word (unit { self: true }) */
const KOMURA_PASSAGE = '1905年、日露戦争の講和会議がアメリカのポーツマスで開かれました。日本は連戦連勝を重ねていたものの、国力は限界に達しており、早期の講和が急務だったのです。全権の小村寿太郎は賠償金を求めてロシア側と交渉を重ねましたが、相手は最後まで譲りませんでした。結局、賠償金を取れないまま条約は成立し、帰国した小村は国民の激しい非難にさらされます。しかし今振り返ると、疲弊した国家をこれ以上戦わせなかった判断は、正しかったのかもしれません。';
function komuraContext(card) {
  return card.id === 'nn-67f6fe4a2f-ca1c2c4f' && card.ja === KOMURA_PASSAGE && card.ja.slice(81, 86) === '小村寿太郎' && card.ja.slice(149, 151) === '小村';
}
/** Display projection only: this repeat names the person introduced in this exact passage. */
function displayRuby(card) {
  if (!komuraContext(card)) return card.ruby;
  let at = 0;
  return card.ruby.map(row => {
    const start = at;
    at += row[0].length;
    return start === 149 && row[0] === '小村' && row[1] === 'しょうそん' ? [row[0], 'こむら', ...row.slice(2)] : row;
  });
}
function displayUnits(card, units) {
  if (!komuraContext(card)) return units;
  return units.map(unit => unit.at === 149 && unit.len === 2 && unit.tok?.s === '小村'
    ? { ...unit, word: null, tok: { ...unit.tok, r: 'こむら', personContext: 'komura-jutaro' } } : unit);
}

/** a reading over its kanji: native ruby, set by the house's one ruby rule (rooms/motion.css); the deck
 * hides a reading in place (player.css), so showing or hiding it never moves the line */
function rubyNode(text, reading) {
  return el('ruby', null, text, el('rt', null, reading));
}
export function sentenceNodes(card, { front = false, blank = false, ruby = front ? 'none' : 'all', split = false, clamp = false, taps = null }) {
  if (front) {
    ruby = 'none';
    clamp = false;
    taps = null; // the front has nothing to tap, whatever is asked
  }
  const cover = taps ? coverOf(card.ja.length, displayUnits(card, taps.units)) : null;
  // Q · the passage breaks only between its words, the same on both faces (the lead, inbox 1447; MASTER_SPEC §7: the
  // front stays sealed). Its words are the back's own tap units where it has them (on the front, plain: never a door,
  // nothing to tap) and, between them, the host's one rule (jaWords); each word of 12 characters or fewer is one
  // no-break span (.kp-w). A word that is not whole on one face would break the lines apart at the reveal.
  const frontUnits = front && ctx?.host && !blank ? passageUnits(card) : null;
  const wordCover = frontUnits ? coverOf(card.ja.length, displayUnits(card, frontUnits)) : cover;
  const wordEnd = new Array(card.ja.length).fill(0);
  let wordStart = 0;
  // the passage's own tokens are the truest words when they have arrived (the same tokens on both faces); the host's
  // rule glues them as it glues any words, and cuts the text itself (Intl.Segmenter) until they arrive
  const toks = ctx?.host && ctx.tokenFile ? cardTokens(card, ctx.tokenFile) : null;
  let segments = null;
  if (toks?.length) {
    segments = [];
    let cursor = 0;
    for (const t of [...toks].sort((a, b) => a.at - b.at)) {
      if (!(t.at >= cursor) || card.ja.slice(t.at, t.at + t.s.length) !== t.s) continue;
      if (t.at > cursor) segments.push(card.ja.slice(cursor, t.at));
      segments.push(t.s);
      cursor = t.at + t.s.length;
    }
    if (cursor < card.ja.length) segments.push(card.ja.slice(cursor));
  }
  for (const group of (ctx?.words ? ctx.words(card.ja, segments) : [])) {
    const len = group.join('').length;
    for (let i = wordStart; i < wordStart + len && i < wordEnd.length; i++) wordEnd[i] = wordStart + len;
    wordStart += len;
  }
  // a tap unit is one word too: the rule's word around it grows to hold it whole
  for (const u of wordCover ? new Set(wordCover.filter(Boolean)) : []) {
    const end = Math.max(...Array.from({ length: u.len }, (_, j) => wordEnd[u.at + j] || 0), u.at + u.len);
    for (let i = u.at; i < end && i < wordEnd.length; i++) wordEnd[i] = Math.max(wordEnd[i], end);
  }
  const out = el('p', 'kp-sentence');
  out.lang = 'ja';
  if (segments) out.dataset.words = 'tokens';
  const ends = split ? sentenceEnds(card.ja) : [card.ja.length];
  let host = out;
  let at = 0; // offset in card.ja of the next character
  let k = 0; // the sentence being filled
  let word = null, wordUntil = -1; // the no-break span of the word being filled, and where that word ends
  // a line may end between two words: an explicit <wbr> stands between them, outside their no-break spans (WebKit
  // offers no break between two no-break spans side by side: the back ran on one line, 4,000 px wide, at 320)
  const breakBefore = (parent) => {
    const last = parent.lastChild;
    if (last && !(last.nodeType === 1 && last.tagName === 'WBR')) parent.append(document.createElement('wbr'));
  };
  const open = () => {
    word = null;
    if (!split) return;
    host = el('span', 'kp-s');
    breakBefore(out);
    out.append(host);
  };
  open();
  /** the box a piece at [at, at + len) goes into: the current word's span while the piece is inside that word */
  const plain = () => {
    if (host.lastChild?.nodeType === 1 && host.lastChild.classList.contains('kp-w')) breakBefore(host);
    word = null;
    return host;
  };
  const boxFor = (len) => {
    if (!wordEnd[at]) return plain();
    if (word && word.parentNode === host && at < wordUntil) {
      wordUntil = Math.max(wordUntil, wordEnd[Math.min(at + len, wordEnd.length) - 1] || 0);
      return word;
    }
    const end = Math.max(wordEnd[at], wordEnd[Math.min(at + len, wordEnd.length) - 1] || 0);
    if (end - at > 12) return plain();
    word = el('span', 'kp-w');
    breakBefore(host);
    host.append(word);
    wordUntil = end;
    return word;
  };
  // A word kept on one line (ruby, kp-nb: a host may set white-space: nowrap on it) must still leave
  // a line break open before a kept word right after it (小村|寿太郎), or the pair would move to the
  // next line as one and leave a short line behind: a <wbr> goes between them, where the next one goes.
  const kept = (n) => n?.nodeType === 1 && (n.tagName === 'RUBY' || /\bkp-nb\b/.test(n.className));
  const edge = (n, end) => (n.nodeType === 1 && /\bkp-target\b/.test(n.className) ? n.childNodes[end ? n.childNodes.length - 1 : 0] : n);
  let keptBefore = false;
  // a piece inside a tap unit goes into that unit's .kp-tok, which continues across segments
  // (one word, several ruby segments) until a sentence starts a new host
  const put = (node, isTarget, len, unit = null) => {
    if (split && isTarget === 1) host.dataset.focus = '1';
    let gap = keptBefore && kept(edge(node, false)) ? document.createElement('wbr') : null;
    keptBefore = kept(edge(node, true));
    const box = boxFor(len);
    // Q · the break between two kept words is a break between words: never inside one word's span or one tap unit
    // (Chromium honours a <wbr> inside a no-break span: 先入｜観); a word's span already has its own break before it
    if (box !== host) gap = null;
    if (unit) {
      let tok = box.lastChild;
      if (!(tok && tok.kpUnit === unit)) {
        tok = tapNode(el('span', 'kp-tok'), unit, taps.onTap);
        if (gap) box.append(gap);
        box.append(tok);
      }
      tok.append(node);
    } else {
      if (gap) box.append(gap);
      box.append(node);
    }
    at += len;
    while (split && k < ends.length - 1 && at >= ends[k]) {
      k++;
      open();
    }
  };
  /** the unit that covers [a, a + len) whole, or null */
  const unitOver = (a, len) => {
    const u = cover?.[a];
    return u && u.at + u.len >= a + len ? u : null;
  };
  displayRuby(card).forEach(([text, reading, isTarget]) => {
    const len = text.length;
    if (isTarget === 1 && blank) return put(el('span', 'kp-blank', card.hint ? `〔${card.hint}〕` : '　'.repeat(Math.min(6, Math.max(2, [...text].length)))), 1, len);
    // the word again later in the passage: blanked too, without the hint
    if (isTarget === 3 && blank) return put(el('span', 'kp-blank', '　'.repeat(Math.min(6, Math.max(2, [...text].length)))), 3, len);
    const hasRuby = reading && KANJI.test(text) && ruby === 'all';
    // a word that carries a reading on the back is one unit on the front too (kp-nb), so a host that
    // keeps a reading's word on one line (the app) breaks the front's lines where the back's break
    const keep = !hasRuby && reading && KANJI.test(text);
    if (isTarget) {
      const wrap = el('span', 'kp-target', hasRuby ? rubyNode(text, reading) : keep ? el('span', 'kp-nb', text) : text);
      // the card's own word: its tap says it is in this deck (no 覚える)
      if (taps) tapNode(wrap, SELF_UNIT, taps.onTap);
      return put(wrap, isTarget, len);
    }
    if (hasRuby) return put(rubyNode(text, reading), 0, len, unitOver(at, len));
    if (keep && !cover) return put(el('span', 'kp-nb', text), 0, len);
    // plain text may hold a sentence end or a word edge: cut it there so each sentence keeps its
    // own words and each word its own tap target (and, Q, its own no-break span)
    let rest = text;
    while (rest) {
      let cut = rest.length;
      if (split && k < ends.length - 1 && at + cut > ends[k]) cut = ends[k] - at;
      if (cover) {
        const u = cover[at];
        let j = 1;
        while (j < cut && cover[at + j] === u) j++;
        cut = j;
      }
      if (wordEnd[at] && wordEnd[at] - at < cut) cut = wordEnd[at] - at;
      put(document.createTextNode(rest.slice(0, cut)), 0, cut, cover ? cover[at] : null);
      rest = rest.slice(cut);
    }
  });
  if (clamp && split) clampContext(out);
  if (taps) ctx?.host?.installProseWords?.(out, '.kp-tok');
  if (taps || ruby === 'all') reflowWatch?.observe(out);
  return out;
}

/** Whenever a passage reflows (width, zoom, an opened fold, fonts): a word that wraps onto a second
 * line would centre its 44px reach (.kp-tok::before) on the gap between the two lines and reach over
 * the words of both, so it keeps only its printed boxes (kp-split). Readings are native ruby: the
 * line lays them out itself, so nothing is seated by hand. */
const reflowWatch = typeof ResizeObserver === 'function'
  ? new ResizeObserver((entries) => {
    for (const { target } of entries) {
      if (!target.isConnected) { reflowWatch.unobserve(target); continue; }
      for (const tok of target.querySelectorAll('.kp-tok')) tok.classList.toggle('kp-split', tok.getClientRects().length > 1);
      if (ctx?.focusRoom && ui.revealed && target.matches('#kp-card > .kp-sentence')) fitStudyLayout(target);
    }
  })
  : null;
/** 焦点 on a long passage: the sentences before the target and those after it each become one
 * group. 全文 lays the groups out inline (nothing changes); 焦点 folds each to two dimmed lines
 * (the before group shows its last two, the after group its first two) and fitClamps adds a ⋯
 * that opens a group when it is longer than that */
function clampContext(out) {
  const parts = [...out.children];
  const at = parts.findIndex((n) => n.dataset.focus);
  if (at < 0) return;
  const group = (side, nodes) => {
    if (!nodes.length) return null;
    const box = el('span', 'kp-ctx', el('span', 'kp-ctx-in', el('span', 'kp-ctx-flow', nodes)));
    box.dataset.side = side;
    const label = side === 'before' ? t("前の文をすべて表示") : t("後の文をすべて表示");
    const more = btn('kp-more', '⋯', (e) => {
      e.stopPropagation();
      const open = box.dataset.open !== '1';
      box.dataset.open = open ? '1' : '';
      more.setAttribute('aria-expanded', String(open));
      refitContext();
    }, { 'aria-expanded': 'false', 'aria-label': label, title: label });
    box.append(more);
    return box;
  };
  const before = group('before', parts.slice(0, at));
  const after = group('after', parts.slice(at + 1));
  if (before) out.prepend(before);
  if (after) out.append(after);
}
/** mark each context group that 焦点 clips (its text runs past two lines), so only those show ⋯.
 * An open group is measured folded: it keeps its ⋯ to fold it again, and the ⋯'s gutter, so a
 * repaint (a rebuild, a return from the kanji page) lays it out exactly as the learner opened it. */
function fitClamps(root) {
  for (const box of root.querySelectorAll('.kp-ctx')) {
    const inner = box.querySelector('.kp-ctx-in');
    const flow = box.querySelector('.kp-ctx-flow');
    // folded, a group shows two of its lines; an open one is held to that measure without folding it
    // (folding it, even for a moment, would clamp the reading window's scroll)
    const folded = box.dataset.open === '1' ? 2 * parseFloat(getComputedStyle(flow).lineHeight) : inner.clientHeight;
    const clipped = getComputedStyle(inner).display !== 'contents' && flow.offsetHeight > folded + 1;
    box.dataset.clip = clipped ? '1' : '';
  }
}
/** Opening a 焦点 group can push the word and its definition under the grade bar. A passage with no
 * reading window then takes one, as at the reveal, so the answer stays on one screen. */
function refitContext() {
  if (!ctx?.root?.isConnected || !ui.revealed || ui.screen !== 'study' || externalSheet()) return;
  const passage = ctx.root.querySelector('#kp-card .kp-sentence');
  if (!passage || passage.classList.contains('kp-window') || backFits() !== false) return;
  windowPassage(0, window.scrollY);
  settleBack();
}

/* ------------------------------------------------------------- screens */
function paint() {
  if (!ctx?.root?.isConnected) return;
  const root = ctx.root;
  root.replaceChildren();
  // the first sittings of a deck name the task on each card; after them the marked word says it alone
  root.dataset.hints = hintsOn() ? '1' : '0';
  root.dataset.readings = ctx.prefs.readings === 'off' ? 'off' : 'on';
  const screens = { home: homeScreen, study: studyScreen, list: listScreen, settings: settingsScreen };
  const screen = (screens[ui.screen] || homeScreen)();
  if (ui.toast) {
    const undoable = UNDOABLE.includes(ui.toast) && ui.undo && ui.screen === 'study';
    const toast = el('div', `kp-toast${undoable ? ' is-info' : ''}`, el('span', null, t(ui.toast)));
    toast.setAttribute('role', undoable ? 'status' : 'alert');
    if (ui.toast === SAVE_FAILED && ui.screen !== 'settings') toast.append(btn('kp-toast-btn', t("バックアップへ"), () => go('settings'), { id: 'kp-to-backup' }));
    // a delete or a ladder step is reversible for the rest of the sitting (CARD_CONTRACT_V2 §4)
    if (undoable) toast.append(btn('kp-toast-btn', t("元に戻す"), undo, { id: 'kp-toast-undo' }));
    // over a card the notice stands below the bar: above it, the seals of the bar's own corner lay across the Undo
    const bar = screen.querySelector(':scope > .kp-top-study');
    if (bar) bar.after(toast);
    else root.append(toast);
  }
  root.append(screen);
  fitBar();
  fitClamps(root);
  ui.pop = null; // its word was just redrawn
}
/** on a phone the grade bar is fixed to the bottom of the screen: keep room for it under the card */
function fitBar() {
  const root = ctx.root;
  const bar = root.querySelector('.kp-grades');
  if (bar && getComputedStyle(bar).position === 'fixed') root.style.setProperty('--kp-bar-h', `${bar.offsetHeight + 16}px`);
}
/** store a pref without repainting, so folds the learner opened stay open; false when the
 * storage refused it (then the failure toast repaints as usual) */
function savePrefQuiet(patch) {
  const prefs = { ...ctx.prefs, ...patch };
  if (!storePrefs(prefs)) return saveFailed();
  ctx.prefs = prefs;
  return true;
}

function topBar(title, back) {
  const bar = el('header', 'kp-top');
  if (back) bar.append(btn('kp-icon', '←', back, { 'aria-label': t("戻る") }));
  bar.append(el('h1', 'kp-title', title));
  return bar;
}

/** A deck's English title reads "<what> · <card form>" (N1 vocabulary · passages): the name and the
 * form. The Japanese title stays whole. */
function titleParts(deck) {
  const title = t(deck.titleJa, deck.titleEn);
  if (ctx.english === false) return [title, ''];
  const at = title.lastIndexOf(' · ');
  return at > 0 ? [title.slice(0, at), title.slice(at + 3)] : [title, ''];
}

function homeScreen() {
  const { deck, state, prefs } = ctx;
  const now = new Date();
  const q = buildQueue(deck, state, now, prefs.newPerDay, { skip: skipFor(prefs.mode), buried: buriedToday(ctx.storage, deck.id, now) });
  const statuses = deck.words.map((w) => wordStatus(w, state));
  const known = statuses.filter((s) => s.key === 'known').length;
  const hard = statuses.filter((s) => s.key === 'hard').length;
  const box = el('section', 'kp-home');
  // the plain name as the title, and what each card is at the head of the line under it, so the title
  // stays one line (T2): "Words you looked up" over "Sentences · 323 words · 503 cards"
  const [name, form] = titleParts(deck);
  box.append(topBar(name, ctx.onLeave ? () => ctx.onLeave() : null));
  const cardCount = deck.words.reduce((n, w) => n + w.cards.length, 0);
  const counts = t(`${fmtN(deck.words.length)}語 · ${fmtN(cardCount)}枚`, `${nounEn(deck.words.length, 'word')} · ${nounEn(cardCount, 'card')}`);
  box.append(el('p', 'kp-sub', form ? `${form[0].toUpperCase()}${form.slice(1)} · ${counts}` : counts));
  if (ctx.notice) box.append(el('p', 'kp-sub kp-notice', t(ctx.notice)));

  // the deck's state as four small tiles, each number in its own colour: due (amber), new,
  // known (green), difficult (red) — the learner's T2: "the four windows but maybe not so big"
  const tiles = el('div', 'kp-tiles');
  const tile = (n, ja, en, cls) => el('div', `kp-tile ${cls}`, el('b', null, fmtN(n)), el('span', null, t(ja, en)));
  tiles.append(
    tile(q.due.length, '復習', 'Due', 'kp-c-due'),
    tile(q.fresh.length, '新規', 'New', 'kp-c-new'),
    tile(known, '定着', 'Known', 'kp-c-known'),
    tile(hard, '苦手', 'Difficult', 'kp-c-hard'),
  );
  box.append(tiles);

  const total = q.queue.length;
  // nothing due, but cards still in a learning step: they wait for their time, and the sitting's close offers them early
  const stepping = total ? [] : learningCards(now);
  const nextStepAt = stepping.length ? Math.min(...stepping.map((l) => l.due)) : 0;
  const label = total
    ? t(`始める — ${fmtN(total)}枚`, `Begin — ${nounEn(total, 'card')}`)
    : stepping.length
      ? t(`学習中 ${fmtN(stepping.length)}枚 — 次は ${fmtWait(Math.max(0, nextStepAt - now.getTime()))}後`, `${nounEn(stepping.length, 'card')} in a learning step — next in ${fmtWait(Math.max(0, nextStepAt - now.getTime()))}`)
      : t("今日はここまで");
  const start = btn('kp-start', label, () => startSession(), { id: 'kp-start' });
  start.disabled = !total && !stepping.length;
  box.append(start);
  // cards whose word was answered on another surface today rest until tomorrow (burying across decks), said quietly
  if (q.buried) box.append(el('p', 'kp-sub kp-buried', buriedWords(q.buried, ctx.english === false ? 'ja' : 'en')));

  const foot = el('div', 'kp-foot');
  foot.append(btn('kp-link', t("語の一覧"), () => go('list'), { id: 'kp-to-list' }), btn('kp-link', t("設定"), () => go('settings'), { id: 'kp-to-settings' }));
  box.append(foot);
  return box;
}

/** Optional topic selection lives with the deck's other settings. The same ledger controls
 * the queue; moving these rows does not change their identities, counts or exclusion rules. */
function topicSettings() {
  const { deck, state } = ctx;
  const box = el('div', 'kp-field');
  box.append(el('h2', 'kp-h2', t('練習するテーマ', 'Topics to study')));
  const off = new Set(state.groupsOff);
  const list = el('div', 'kp-groups');
  for (const g of deck.groups) {
    const words = deck.words.filter((w) => w.group === g.id);
    const st = words.map((w) => wordStatus(w, state).key);
    const share = (k) => (st.filter((x) => x === k).length / words.length) * 100;
    const row = el('label', 'kp-group' + (off.has(g.id) ? ' is-off' : ''));
    const box2 = el('input');
    box2.type = 'checkbox';
    box2.checked = !off.has(g.id);
    box2.dataset.group = g.id;
    box2.addEventListener('change', () => {
      const r = writeLedger((fresh) => {
        const set = new Set(fresh.groupsOff);
        if (box2.checked) set.delete(g.id);
        else set.add(g.id);
        return { ...fresh, groupsOff: [...set] };
      });
      if (r.failed) return saveFailed();
      ui.toast = '';
      paintResponse({ hold: false });
    });
    const bar = el('span', 'kp-bar');
    bar.append(
      Object.assign(el('i', 'kp-c-known'), { style: `width:${share('known')}%` }),
      Object.assign(el('i', 'kp-c-grow'), { style: `width:${share('growing')}%` }),
      Object.assign(el('i', 'kp-c-learn'), { style: `width:${share('learning') + share('hard')}%` }),
    );
    row.append(box2, el('span', 'kp-gname', el('b', null, t(g.titleJa, g.titleEn))), el('span', 'kp-gcount', `${st.filter((x) => x === 'known').length}/${words.length}`), bar);
    list.append(row);
  }
  box.append(list);

  return box;
}

function go(screen) {
  ui.screen = screen;
  ui.toast = '';
  paintResponse({ resetScroll: true, front: true });
}

/**
 * A front opens at the top of its card; when the marked word (or the gap) would sit under the
 * docked controls, the page scrolls at once (no animation) to bring it to the middle of the space
 * between the host's header and the dock, so the word and the reveal are both in view.
 */
function frameFront() {
  if (ui.screen !== 'study' || ui.revealed) return;
  const face = ctx.root.querySelector('#kp-card');
  const dock = ctx.root.querySelector('.kp-study > .kp-reveal');
  const target = face?.querySelector('.kp-target, .kp-blank');
  window.scrollTo({ top: 0, behavior: 'instant' });
  // in the app the reveal is the screen's right half, not a docked button: the floor is the screen's
  // own foot, and a marked word below it opens in view, its sentence in the middle of the page
  const undo = ctx.root.querySelector('.kp-study > .kp-undo');
  if (target && dock && getComputedStyle(dock).position === 'fixed') {
    const t = target.getBoundingClientRect();
    const ceil = topInset() + 16;
    // a showing Undo stands over the page's foot (sticky above the tabs): the word stops 16 px above it too
    const floor = Math.min(innerHeight - 56, undo && getComputedStyle(undo).position === 'sticky' ? undo.getBoundingClientRect().top - 16 : Infinity);
    if (t.bottom > floor) window.scrollTo({ top: Math.max(0, Math.round((t.top + t.bottom) / 2 - (ceil + floor) / 2)), behavior: 'instant' });
    return;
  }
  if (!target || !dock || getComputedStyle(dock).position !== 'sticky') return;
  const t = target.getBoundingClientRect();
  const floor = Math.min(dock.getBoundingClientRect().top, undo && getComputedStyle(undo).position === 'sticky' ? undo.getBoundingClientRect().top : Infinity) - 16;
  const ceil = topInset() + 16;
  if (t.bottom <= floor) return;
  window.scrollTo({ top: Math.max(0, Math.round((t.top + t.bottom) / 2 - (ceil + floor) / 2)), behavior: 'instant' });
}

function startSession() {
  const q = buildQueue(ctx.deck, ctx.state, new Date(), ctx.prefs.newPerDay, { skip: skipFor(ctx.prefs.mode), buried: buriedToday(ctx.storage, ctx.deck.id, new Date()) });
  // one more sitting of this deck: the tap and swipe hints count these (HINT_SITTINGS). Not stored
  // (storage full) only means they show a little longer.
  const prefs = { ...ctx.prefs, sittings: (Number(ctx.prefs.sittings) || 0) + 1 };
  storePrefs(prefs);
  ctx.prefs = prefs;
  ui.queue = q.queue;
  ui.pos = 0;
  ui.done = 0;
  ui.right = 0;
  ui.log = []; // this sitting's answers, [{ term, ok }]: the session close names them (never stored)
  ui.practised = new Set(); // cards answered by four choices: still due, but not asked twice in one sitting
  ui.started = Date.now();
  ui.undo = null;
  ui.rail = 0;
  ui.ahead = false;
  ui.pass = null;
  ui.passFrom = 0;
  ui.buried = q.buried;
  settle();
  resetCard();
  wantTokens();
  go('study');
}

function resetCard() {
  ui.revealed = false;
  ui.seen = false;
  ui.picked = null;
  ui.pop = null;
}

/** this sitting's learning and relearning cards (the deck's, in its topics and mode), each with its due */
function learningCards(now) {
  return learningSoon(ctx.deck, ctx.state, now, Infinity, { skip: skipFor(ctx.prefs.mode) })
    .filter(({ id }) => !ui.practised.has(id)).map(({ id, t }) => ({ id, due: t }));
}
/**
 * Put the sitting's next card at the cursor, by srs-core's rule (Anki's order): a learning step that is due now;
 * else the next card still waiting (a due review or a new card) that may still be answered now; else, with nothing
 * else left, the steps still to come: shown early only once the learner chose to (ui.ahead), otherwise the close
 * pauses on them (ui.pause) and offers that choice. The card on screen is never replaced: this runs only between
 * cards. A waiting card another window has since answered is dropped here.
 */
function settle() {
  const now = new Date();
  const waiting = [];
  // a word answered on another surface since the sitting began rests too (its 字 cards and learning steps stay)
  const rests = buriedToday(ctx.storage, ctx.deck.id, now);
  for (const id of ui.queue.slice(ui.pos)) {
    if (waiting.includes(id) || ui.practised.has(id) || isSuspended(ctx.state, id) || !ctx.index.cards.has(id)) continue;
    const s = ctx.state.cards[id];
    if (!servable(s, now) || (s && s.state !== 2 && s.state !== 0)) continue;
    const { card, word } = ctx.index.cards.get(id);
    if (card.type !== 'kanji' && rests(word)) {
      ui.buried++;
      continue;
    }
    waiting.push(id);
  }
  const queued = new Set(waiting);
  const learning = learningCards(now).filter((l) => !queued.has(l.id));
  const step = nextInPass({ now, queue: waiting, learning, ahead: ui.ahead, pass: ui.pass });
  ui.queue = [...ui.queue.slice(0, ui.pos), ...waiting];
  ui.early = false;
  ui.pause = null;
  if (step.show) {
    ui.queue = [...ui.queue.slice(0, ui.pos), step.show, ...waiting.filter((id) => id !== step.show)];
    ui.early = step.early;
    ui.shown = JSON.stringify(ctx.state.cards[step.show] ?? null);
  } else if (step.pause) {
    const words = new Set(learning.map((l) => ctx.index.cards.get(l.id)?.word.id));
    ui.pause = { count: step.count, words: words.size, at: step.at, canEarly: step.canEarly };
  }
}
/** the close's pause, read again when a step falls due or comes within the learn-ahead limit, or another window wrote:
 * the close stays until the learner chooses ("they will wait for you"); a step that is due now reads "due now" */
function refreshPause() {
  const now = new Date();
  const learning = learningCards(now);
  if (!learning.length) {
    ui.pause = null;
    return;
  }
  const next = Math.min(...learning.map((l) => l.due));
  const words = new Set(learning.map((l) => ctx.index.cards.get(l.id)?.word.id));
  ui.pause = { count: learning.length, words: words.size, at: Math.max(next, now.getTime()), canEarly: next - now.getTime() <= LEARN_AHEAD_MS };
}
/** the close's choice: review the cards in a learning step now (early, when they are not due yet) */
function reviewAhead() {
  ui.ahead = true;
  ui.pass = new Set(learningCards(new Date()).map((l) => l.id));
  ui.passFrom = ui.pos;
  settle();
  resetCard();
  paintResponse({ resetScroll: true, front: true });
}

/* The owner's word (2026-12-22): four choices stay "as practice that doesn't count". A pick can be a guess, so it
 * writes nothing: no grade, no due date, no rest for the word. The card waits, as due as it was, for a plain recall. */
const PRACTICE_JA = '練習です。復習の予定は変わりません。';
const PRACTICE_EN = 'Practice only. Your review schedule stays as it was.';
/** one four-choice answer: it is shown and counted in this sitting, and the card is not asked again in it */
function practise(ok) {
  const id = ui.queue[ui.pos];
  if (!id || !ctx?.root?.isConnected) return;
  const word = ctx.index.cards.get(id)?.word;
  ui.practised.add(id);
  ui.toast = '';
  ui.undo = null; // nothing was written, so there is nothing to take back
  ui.done++;
  if (ok) ui.right++;
  if (word) ui.log.push({ term: word.term, ok, word: word.id, practice: true });
  paint();
  if (ok) leaveSoon();
}

/** the answer mode for the card on screen. 4択 offers whole words, and the rest
 * of the host word on a 字 card would give the answer away, so a 字 card is
 * always answered as 穴埋め (読んで思い出す leaves 字 cards out of its queue; one
 * that reaches the screen anyway is asked as 穴埋め too) */
function cardMode() {
  const id = ui.queue[ui.pos];
  const card = id ? ctx.index.cards.get(id)?.card : null;
  return ctx.prefs.mode !== 'self' && card?.type === 'kanji' ? 'self' : ctx.prefs.mode;
}
/** the first sittings of a deck explain the gestures; after HINT_SITTINGS they retire */
const hintsOn = () => (Number(ctx.prefs.sittings) || 0) <= HINT_SITTINGS;
/** the swipe hint under the grade pads: the first card of the deck's first sitting only */
const swipeHintOn = () => (Number(ctx.prefs.sittings) || 0) <= 1 && ui.done === 0;

function choicesFor(word) {
  const pool = ctx.deck.words.filter((w) => w.id !== word.id && w.pos === word.pos && w.term !== word.term);
  const alt = pool.length >= 3 ? pool : ctx.deck.words.filter((w) => w.id !== word.id);
  const seed = [...word.id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const picks = [];
  for (let i = 0; picks.length < 3 && i < alt.length * 2; i++) {
    const w = alt[(seed + i * 7919) % alt.length];
    if (!picks.includes(w)) picks.push(w);
  }
  const all = [word, ...picks];
  return all.sort((a, b) => ((seed ^ a.id.length * 97) % 7) - ((seed ^ b.id.length * 97) % 7) || a.id.localeCompare(b.id));
}

function studyScreen() {
  const box = el('section', 'kp-study');
  const id = ui.queue[ui.pos];
  if (!id) return doneScreen();
  const { card, word } = ctx.index.cards.get(id);
  const mode = cardMode();
  // the early pass chosen at the close counts its own cards: those answered in it, this one, and the steps still to come
  const from = ui.ahead ? ui.passFrom : 0;
  const total = ui.ahead ? ui.pos - from + new Set([id, ...learningCards(new Date()).map((l) => l.id).filter((x) => !ui.pass || ui.pass.has(x)), ...ui.queue.slice(ui.pos + 1)]).size : ui.queue.length;
  const top = el('header', 'kp-top kp-top-study');
  // the house's one top bar (one hand): this is its instance while a card is up — 44, one back glyph (drawn by the
  // frame), its own middle (the rail and the count)
  top.dataset.bar = 'deck';
  const quit = btn('kp-icon', '', () => go('home'), { 'aria-label': t("終わる"), id: 'kp-quit' });
  quit.dataset.barBack = '';
  quit.append(el('span', 'kp-sr', t("終わる")));
  top.append(quit);
  const prog = el('div', 'kp-progress');
  // a short sitting draws one segment per card (the rail itself still ticks by transform)
  if (total > 1 && total <= 30) prog.style.setProperty('--kp-n', String(total));
  prog.append(rail((ui.pos - from) / total));
  // 削除 is not here (Hfix-1B, the lead's round-1 ruling): a card is taken out on its back, never from a front
  top.append(prog, el('span', 'kp-count', `${ui.pos - from + 1}/${total}`));
  box.append(top);

  const stored = ctx.state.cards[id];
  // a passage card (MCD) is several sentences; only those get the 全文／焦点 zoom
  const passage = !!card.type;
  const [kind, kindLabel] = itemKind(card);
  // one hue axis per surface: the edge and the first chip say the item kind, the target its part of speech
  const face = el('article', `kp-card kp-kind-${kind} kp-pos-${posKey(word.pos)}`);
  face.id = 'kp-card';
  face.dataset.card = id;
  face.dataset.kind = kind;
  const chips = el(
    'div',
    'kp-chips',
    el('span', 'kp-chip kp-kindchip', t(kindLabel)),
    // the front is the sentence (T8 "more distinction"): where it comes from and a written passage's
    // style are named on the back's 出典 fold, not as bare chips here ("Examples", "Lecture": T2)
    ...passageChips(card),
    TOPIC[card.topic] ? null : el('span', 'kp-chip', t(ctx.deck.groups.find((g) => g.id === word.group)?.titleJa || '', ctx.deck.groups.find((g) => g.id === word.group)?.titleEn || '')),
    word.level ? levelChip(word.level) : null,
    // where the card is in its schedule: never seen, still in a learning step, or a review
    // (the focus room draws only the step one: kp-st-step)
    // shown before its step is due, by the learner's choice at the close, it says so and why, in the words every
    // surface uses (context cards, saved words, your own texts)
    el('span', `kp-chip ${!stored ? 'kp-st-new' : stored.state === 1 || stored.state === 3 ? `kp-st-learn kp-st-step${ui.early ? ' kp-st-early' : ''}` : 'kp-st-learn'}`, !stored ? t("初めて") : stored.state === 1 || stored.state === 3 ? (ui.early ? t('学習中 · 少し早め（ほかに札がないため）', 'Learning · a few minutes early (nothing else left)') : t('学習中', 'Learning')) : t("復習")),
  );
  // the card's one instruction, as its eyebrow (chrome: it names the task, never the answer)
  chips.prepend(cardEyebrow(card, mode));
  face.append(chips);
  if (ui.revealed && passage) {
    const zoom = zoomFor();
    face.dataset.zoom = zoom;
    (chips.querySelector('.kp-eyebrow') || chips).append(zoomToggle(zoom));
  }
  // in the app the back carries every reading after the reveal (learner brief 2026-10-04), and one
  // quiet switch returns the clean original (2026-10-13); the front never shows either
  if (ui.revealed && ctx.focusRoom) (chips.querySelector('.kp-eyebrow') || chips).append(readingsToggle());
  // the front: no readings, no English, nothing to tap in the passage, no hint (CARD_CONTRACT_V2 §2)
  face.append(ui.revealed ? sentenceNodes(card, { split: passage, clamp: passage, taps: backTaps(card, word) }) : sentenceNodes(card, { front: true, blank: mode !== 'read', split: passage }));
  const repaired = ctx.state.repairs?.[id]?.hint;
  if (repaired) face.dataset.repaired = 'hint';

  if (!ui.revealed) {
    // a leech repaired with a hint (§4 ladder step two): this card only, marked as repaired; the
    // only hint a front ever shows
    if (repaired) face.append(el('p', 'kp-rhint', el('span', 'kp-rhint-label', t("ヒント")), repaired));
    if (mode === 'choice') {
      const opts = el('div', 'kp-choices');
      for (const w of choicesFor(word)) {
        opts.append(
          btn('kp-choice', w.term, () => {
            ui.picked = w.id;
            ui.seen = !!ctx.state.cards[id];
            ui.revealed = true;
            practise(w.id === word.id);
          }, { 'data-choice': w.id }),
        );
      }
      face.append(opts);
    } else {
      // in the app the right half of the screen turns the card, like a page (John, 2026-10-13); the
      // left half stays still, so a tap while reading never gives the answer away
      const turnsCard = (e) => !ctx.focusRoom || !Number.isFinite(e.clientX) || e.clientX >= innerWidth / 2;
      // with no button to name, the focus room's hint says where the tap goes (the right half)
      if (hintsOn()) face.append(el('p', 'kp-taphint', ctx.focusRoom
        ? mode === 'read' ? t("意味を思い出してから、右側をタップ", "Recall the meaning, then tap the right side") : t("右側をタップして答えを見る", "Tap the right side to reveal the answer")
        : mode === 'read' ? t("意味を思い出してからタップ") : t("タップして答えを見る")));
      face.addEventListener('click', (e) => {
        if (turnsCard(e)) reveal();
      });
      // the bare stage around the card is the same tap (the card hugs its content: T8, round 4)
      box.addEventListener('click', (e) => {
        if (e.target === box && turnsCard(e)) reveal();
      });
    }
  } else {
    face.append(...backParts(card, word).nodes);
  }
  box.append(face);

  if (ui.revealed) {
    if (mode === 'choice') {
      const ok = ui.picked === word.id;
      box.append(el('p', `kp-verdict ${ok ? 'kp-c-known' : 'kp-c-hard'}`, ok ? t("正解") : t(`不正解 — 正しくは ${word.term}`, `Incorrect — the answer is ${word.term}`)));
      box.append(el('p', 'kp-stepnote', t(PRACTICE_JA, PRACTICE_EN)));
      box.append(btn('kp-next', t("次へ →"), () => next(), { id: 'kp-next' }));
    } else {
      box.append(gradeBar(id));
      box.classList.add('has-bar');
    }
    attachSwipe(face);
  } else if (mode === 'choice') {
    box.append(
      btn('kp-reveal', t("わからない"), () => {
        ui.picked = null;
        ui.seen = !!ctx.state.cards[id];
        ui.revealed = true;
        practise(false);
      }, { id: 'kp-dunno' }),
      footBand(),
    );
  } else {
    // the foot's band turns the card where the stage beside it does: its right half in the focus room
    box.append(btn('kp-reveal', t("答えを見る"), reveal, { id: 'kp-reveal' }), footBand((e) => {
      if (!ctx.focusRoom || !Number.isFinite(e.clientX) || e.clientX >= innerWidth / 2) reveal();
    }));
  }
  if (ui.undo) box.append(btn('kp-undo', t("ひとつ戻す"), undo, { id: 'kp-undo' }));
  return box;
}

/** Hfix-1B · the band under the front's foot (editorial.css draws it in the app; player.css keeps it out of the standalone
 * pages). A real element, not the study's ::after: it covers the passage that scrolls under it, so a tap there lands on the
 * band (onTap, if any) and a reading of the page, a contrast sweep's included, finds that text covered, not shown */
function footBand(onTap) {
  const band = el('i', 'kp-foot-band');
  band.setAttribute('aria-hidden', 'true');
  if (onTap) band.addEventListener('click', onTap);
  return band;
}

/** what the front asks, in one line: the marked word (読んで思い出す) or the gap (穴埋め・4択) */
function cardEyebrow(card, mode) {
  const ji = card.type === 'kanji';
  const label = mode === 'read' && !ji ? t('印のついた語を思い出す', 'Recall the marked word') : ji ? t('空所の字を思い出す', 'Recall the missing kanji') : t('空所の語を思い出す', 'Recall the missing word');
  // a passage's back puts the 全文／焦点 toggle on this row in place of the instruction: the front keeps
  // the row at the toggle's height, so the reveal neither grows the card's head nor moves the passage
  const n = el('span', `kp-eyebrow${card.type ? ' kp-eyebrow-zoom' : ''}`, el('span', 'kp-eyebrow-t', label));
  n.lang = ctx.english === false ? 'ja' : 'en';
  return n;
}

const POS = { noun: ['noun', '名詞'], verb: ['verb', '動詞'], 'い-adjective': ['adj', '形容詞'], 'な-adjective': ['adj', '形容動詞'], adverb: ['adv', '副詞'], expression: ['expr', '表現'], 'sound word': ['sound', '擬音語'], kanji: ['noun', '漢字'] };
const posKey = (pos) => (POS[pos] || ['noun'])[0];
/** the part of speech as the interface names it: 名詞 in 日本語, "noun" in EN (never Japanese chrome in EN) */
const POS_EN = { noun: 'noun', verb: 'verb', 'い-adjective': 'i-adjective', 'な-adjective': 'na-adjective', adverb: 'adverb', expression: 'expression', 'sound word': 'sound word', kanji: 'kanji' };
const posLabel = (pos) => (ctx?.english !== false ? POS_EN[pos] || 'word' : (POS[pos] || ['', ''])[1] || '語');
/** item kind → [css key, chip label]: 語 a whole word, 字 one kanji of it, 文法 a grammar point */
function itemKind(card) {
  if (card.type === 'kanji') return ['ji', '字'];
  if (card.type === 'grammar') return ['bun', '文法'];
  return ['go', '語'];
}
/** the word's level from a public JLPT-style list (build.py, wbig.json): text only, never a hue */
function levelChip(level) {
  const chip = el('span', 'kp-chip kp-levelchip', level);
  const note = t(`${level}相当（公開リストによる目安）`, `${level} equivalent (estimated from public lists)`);
  chip.title = note;
  chip.setAttribute('aria-label', note);
  return chip;
}
/** a written passage's register (CARD_CONTRACT_V2 §6) and topic: [chip text, full name] */
const REGISTER = { 講: ['講義', '講義・本の要約'], 報: ['報道', 'ニュース・解説'], 論: ['論説', 'エッセイ・思想'], 話: ['会話', '話し言葉'], 学: ['学び', '勉強法・学習の話'], 語: ['話し方', '話し方・書き方の話'] };
const TOPIC = { mind: ['心と学び', '心と学び'], india: ['インド・仏教', 'インド哲学と仏教'], ai: ['AI・半導体', 'AI と半導体'], history: ['世界史', '世界史'], language: ['日本語', '日本語についての話'] };
/** a small text chip for the passage's topic (none on a card without one), in place of the word's
 * group chip, so the row stays one line: kind · topic · level · state (aesthetics.md §4, as amended
 * 2026-10-09: the source and the register moved to the 出典 fold) */
function passageChips(card) {
  const [text, full] = (typeof card.topic === 'string' && TOPIC[card.topic]) || [];
  if (!text) return [];
  const chip = el('span', 'kp-chip kp-chip-sm kp-topicchip', t(text));
  const label = t(`話題：${full}`, `${t("話題")}: ${t(full)}`);
  chip.title = label;
  chip.setAttribute('aria-label', label);
  return [chip];
}
/** the progress rail: drawn at where it stood, then ticked to frac on the compositor */
function rail(frac) {
  const bar = el('i');
  const from = motionOk() ? ui.rail : frac;
  bar.style.setProperty('--kp-frac', String(from));
  ui.rail = frac;
  if (from !== frac) {
    queueMicrotask(() => {
      if (!bar.isConnected) return;
      bar.getBoundingClientRect(); // the old width is drawn first, so the change transitions
      bar.style.setProperty('--kp-frac', String(frac));
    });
  }
  return bar;
}
/** prefers-reduced-motion: nothing moves (aesthetics.md §5, S37) */
function motionOk() {
  return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** 全文 (every sentence bright) or 焦点 (the sentences around the target dimmed). Unless the
 * learner chose one for this deck, a card seen before opens in 焦点 and a new card in 全文 */
function zoomFor() {
  if (ctx.prefs.zoom === 'full' || ctx.prefs.zoom === 'focus') return ctx.prefs.zoom;
  return ui.seen ? 'focus' : 'full';
}
/** 読み: every reading over the passage, or the clean original. Kept per deck; the line never moves. */
function readingsToggle() {
  const on = ctx.prefs.readings !== 'off';
  return btn('kp-zoom-btn kp-readings', t('読み', 'Readings'), (e) => {
    e.stopPropagation();
    const next = ctx.prefs.readings === 'off' ? 'on' : 'off';
    if (!savePrefQuiet({ readings: next })) return;
    ctx.root.dataset.readings = next;
    e.currentTarget.setAttribute('aria-pressed', String(next === 'on'));
  }, { id: 'kp-readings', 'aria-pressed': String(on) });
}
function zoomToggle(zoom) {
  const wrap = el('span', 'kp-zoom');
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', t("文章の表示"));
  for (const [value, label] of [['full', t("全文")], ['focus', t("焦点")]]) {
    const b = btn('kp-zoom-btn', label, (e) => {
      e.stopPropagation();
      if (zoomFor() === value || !savePrefQuiet({ zoom: value })) return;
      // in place: a repaint would close the folds the learner opened
      const face = wrap.closest('.kp-card');
      if (face) face.dataset.zoom = value;
      for (const x of wrap.querySelectorAll('.kp-zoom-btn')) x.setAttribute('aria-pressed', String(x === b));
      if (face) fitClamps(face);
      refitPresentation(true);
    }, { id: `kp-zoom-${value}`, 'aria-pressed': String(zoom === value) });
    wrap.append(b);
  }
  return wrap;
}

function kanjiAnatomy(word) {
  if (!word.kanji?.length) return null;
  const box = el('div', 'kp-kanji');
  // each kanji on a plate: glyph, meaning, parts, strokes (deck kanji data: c, m, parts, st). A
  // part that two of the word's kanji share is lit on both plates and a bracket under the plates
  // joins them (推進: 隹 in 推 and 進); nothing is guessed when the data has no shared part
  const holders = new Map();
  for (const k of word.kanji) for (const p of new Set(k.parts || [])) holders.set(p, new Set([...(holders.get(p) || []), k.c]));
  const learned = (text, tag = 'span') => {
    const n = el(tag, null, text);
    n.lang = 'ja';
    n.dataset.uiContent = 'learning';
    return n;
  };
  const door = (glyph, node, kind) => {
    const entry = safely(() => ctx.host?.lookup({ s: glyph, ref: glyph, k: kind === 'kanji' ? '字' : '部品' }), null);
    if (!entry || !['kanji', 'radical'].includes(entry.t)) return node;
    return btn(`kp-anatomy-door kp-anatomy-${kind}`, node, (event) => {
      event.stopPropagation();
      ctx.host.open(entry);
    }, { [`data-${kind}`]: glyph, 'data-ui-content': 'learning', lang: ctx.english === false ? 'ja' : 'en', 'aria-label': kind === 'kanji' ? t(`${glyph}の漢字の項目を開く`, `Open ${glyph} kanji entry`) : t(`${glyph}の部品の項目を開く`, `Open ${glyph} component entry`) });
  };
  for (const k of word.kanji) {
    const parts = el('small', 'kp-kj-parts');
    (k.parts || []).forEach((p, i) => {
      if (i) parts.append('+');
      const n = learned(p, 'i');
      if (holders.get(p)?.size > 1) n.dataset.shared = '1';
      parts.append(door(p, n, 'component'));
    });
    if (k.st) parts.append(el('span', null, t(`${k.st}画`, `${k.st} strokes`)));
    box.append(el('div', 'kp-kj', door(k.c, learned(k.c, 'b'), 'kanji'), el('span', null, k.m || ''), parts));
  }
  for (const [p, cs] of holders) {
    if (cs.size < 2) continue;
    const line = el('p', 'kp-kshare', learned(p, 'b'));
    [...cs].forEach((c, i) => line.append(i ? '・' : '', learned(c)));
    line.append(el('span', null, t('の両方にある部分', cs.size === 2 ? 'sits inside both' : 'sits inside each')));
    box.append(line);
  }
  return box;
}

/** one tier-two fold: a native disclosure, closed unless open is set */
function fold(cls, title, open, ...kids) {
  const summary = el('summary', null, title);
  summary.lang = ctx.english === false ? 'ja' : 'en';
  const d = el('details', `kp-fold ${cls}`, summary, ...kids);
  d.open = !!open;
  d.addEventListener('click', (e) => e.stopPropagation());
  return d;
}

/** the whole front in English; where the target sentence's own English is known it stands out inside the rest */
function passageEnglish(card) {
  const line = el('p', 'kp-en');
  line.lang = 'en';
  const whole = card.en || card.enTarget;
  const at = card.type && card.enTarget && card.enTarget !== whole ? whole.indexOf(card.enTarget) : -1;
  if (at < 0) line.append(whole);
  else line.append(whole.slice(0, at), el('strong', 'kp-en-target', card.enTarget), whole.slice(at + card.enTarget.length));
  return line;
}

const SEM_REL = { syn: '類語', ant: '対義語', fam: '同じ字', reg: '言い換え', col: 'よく一緒に', thm: '関連' };

/**
 * The back (CARD_CONTRACT_V2 §3). Tier one, read on every pass, no English: the word with
 * its reading and part of speech (pitch only when the deck has it), the passage above with
 * a reading over every kanji, the Japanese definition, a Japanese usage note when there is
 * one. Tier two, one tap each, in this order: 英語 (the gloss; open when 設定 says always),
 * 英訳 of the whole passage with the target sentence marked (M11), 漢字の形と意味 (open on a 字 card), 類語 (only with
 * entries, and only once the card is in review), the word's other passages (titles only),
 * then 出典: the author or 書き下ろし, the site, the licence (§3.10).
 */
function answerBlock(card, word) {
  const a = el('div', 'kp-answer');
  a.lang = 'ja';
  // Part of speech is chrome: it names the kind of word in the interface language (EN: noun, 日本語: 名詞)
  const badge = el('span', 'kp-posbadge', posLabel(word.pos));
  badge.lang = ctx.english === false ? 'ja' : 'en';
  a.append(el('div', 'kp-word', el('span', 'kp-term', word.term), el('span', 'kp-reading', word.reading), word.pitch != null ? el('span', 'kp-pitch', String(word.pitch)) : null, badge));
  // the definition's words are tap targets like the passage's (STANDARD A44)
  a.append(defLine(card, word));
  // a usage note in Japanese stays in tier one (§3 item 4): the passage's own note (tipJa) when it
  // has one, else the word's; the deck's English notes go behind 英語
  const wordTip = word.tip || (card.tipJa ? '' : wordNote(word));
  const jaNote = wordTip && !/[A-Za-z]/.test(wordTip);
  const note = (typeof card.tipJa === 'string' && card.tipJa) || (jaNote ? wordTip : '');
  if (note) {
    const line = el('p', `kp-note${note === card.tipJa ? ' kp-note-passage' : ''}`, note);
    // must M12: a word of the note opens like a word of the passage; without a host the note is text, broken between words
    ctx?.host?.openWords?.(line);
    if (!line.querySelector('.japanese-lookup-word')) { line.textContent = ''; answerWords(line, note); }
    a.append(line);
  }
  // a leech's repair ladder (§4) sits after tier one and before the folds, so the word, its
  // reading and the definition stay pinned under the passage on every card (learning-design L1)
  if (isLeech(ctx.state, card.id)) a.append(leechLadder(card, word));

  const folds = el('div', 'kp-folds');
  // Learning text carries its language; chrome follows the active interface language.
  const english = (tag, cls, text) => {
    const n = el(tag, cls, text);
    n.lang = 'en';
    return n;
  };
  const gloss = fold('kp-f-gloss', t("英語"), ctx.prefs.gloss === 'show', english('p', 'kp-gloss', word.meaning));
  if (wordTip && !jaNote) {
    const label = el('span', 'kp-tip-label', t("注 "));
    label.lang = ctx.english === false ? 'ja' : 'en';
    gloss.append(el('p', 'kp-tip', label, english('span', null, wordTip)));
  }
  folds.append(gloss);
  // must M11 (the owner, 2026-12): "a full English translation of the whole front". The front shows the whole
  // passage, so the fold carries all of its English, with the target sentence (enTarget, from build.py) marked in it
  if (card.en || card.enTarget) folds.append(fold('kp-f-en', t("英訳"), false, passageEnglish(card)));
  const anatomy = kanjiAnatomy(word);
  if (anatomy) folds.append(fold('kp-f-kanji', t("漢字の形と意味"), card.type === 'kanji', anatomy, kanjiFamily(word)));
  // see-also and grammar from the deck, as one link line after the kanji fold; no data, no line
  const see = seeAlsoLine(card, word);
  if (see) folds.append(see);
  // synonyms interfere with a word still being learned (R13): only on a card in review state
  if (word.sem?.length && ctx.state.cards[card.id]?.state === 2) {
    const list = el('ul', 'kp-sem');
    for (const e of word.sem) list.append(el('li', null, el('b', null, e.w), el('span', 'kp-sem-rel', t(SEM_REL[e.rel] || e.rel)), e.note ? el('small', null, e.note) : null));
    folds.append(fold('kp-f-sem', t("類語"), false, list));
  }
  const others = otherPassages(card, word);
  if (others.length) {
    const list = el('ul', 'kp-others');
    for (const c of others) list.append(el('li', null, c.type ? t(`文章${c.passage}`, `Passage ${c.passage}`) : t(`例文${c.lv}`, `Example ${c.lv}`), el('span', null, ` · ${t(KIND_NAME[c.kind] || '例文')}${c.src?.site ? ` · ${c.src.site}` : ''}`)));
    // a passage deck lists 文章, the one-sentence deck 文
    folds.append(fold('kp-f-others', t(`${card.type ? 'この語の他の文章' : 'この語の他の文'}（${others.length}）`, `Other ${card.type ? 'passages' : 'sentences'} for this word (${others.length})`), false, list));
  }
  if (card.src) folds.append(sourceFold(card));
  a.append(folds);
  return a;
}

/* ------------------------------------------------ kanji family, see-also (CARD_CONTRACT_V2 §3.7) */
/** per deck: glyph → words that contain it; reading of one kanji → [{ word, c }] (deck.json
 * kanji[].r is the kanji's reading inside that word, from build.py's alignment) */
const families = new WeakMap();
function familyIndex(deck) {
  if (families.has(deck)) return families.get(deck);
  const byGlyph = new Map();
  const byReading = new Map();
  for (const w of deck.words) {
    for (const k of w.kanji || []) {
      if (!byGlyph.has(k.c)) byGlyph.set(k.c, []);
      byGlyph.get(k.c).push(w);
      if (!k.r) continue;
      if (!byReading.has(k.r)) byReading.set(k.r, []);
      byReading.get(k.r).push({ word: w, c: k.c });
    }
  }
  const out = { byGlyph, byReading };
  families.set(deck, out);
  return out;
}
const FAMILY_READ_MAX = 8;
/**
 * The learner's own words in this deck (a card of the word is in the ledger) that share a kanji
 * of the target (同) or a reading of one of its kanji written with another kanji (読): the
 * JPMN/Kiku model, deck-relative. No etymology, no mnemonics. Words not yet met are left out,
 * so the fold never shows a word before its own card does.
 */
function familyOf(word) {
  const { byGlyph, byReading } = familyIndex(ctx.deck);
  const learned = (w) => w.id !== word.id && w.cards.some((c) => ctx.state.cards[c.id]);
  const rows = [];
  for (const k of word.kanji || []) {
    const same = [...new Set((byGlyph.get(k.c) || []).filter(learned))];
    const read = [...new Set((k.r ? byReading.get(k.r) || [] : []).filter((x) => x.c !== k.c && learned(x.word) && !same.includes(x.word)).map((x) => x.word))];
    if (same.length || read.length) rows.push({ k, same, read });
  }
  return rows;
}
function kanjiFamily(word) {
  const rows = familyOf(word);
  if (!rows.length) return null;
  const list = el('ul', 'kp-kfam');
  list.setAttribute('aria-label', t("同じ字・同じ読みの、学習中の語"));
  for (const { k, same, read } of rows) {
    const li = el('li', null, el('b', 'kp-kfam-c', k.c, k.r ? el('small', null, k.r) : null));
    for (const w of same) li.append(familyLink(w, '同', t(`${k.c}を含む`, `contains ${k.c}`)));
    for (const w of read.slice(0, FAMILY_READ_MAX)) li.append(familyLink(w, '読', t(`${k.r}と読む字を含む`, `contains a kanji read ${k.r}`)));
    if (read.length > FAMILY_READ_MAX) li.append(el('span', 'kp-fam-more', t(`ほか${read.length - FAMILY_READ_MAX}語`, `${read.length - FAMILY_READ_MAX} more words`)));
    list.append(li);
  }
  return list;
}
function familyLink(w, mark, why) {
  return btn('kp-fam', [el('span', 'kp-fam-mark', t(mark)), w.term], (e) => {
    e.stopPropagation();
    openWord(w.id);
  }, { 'data-word': w.id, 'data-mark': mark, 'aria-label': t(`${mark} ${w.term}（${why}）・語の一覧で開く`, `${t(mark)} ${w.term} (${why}); open in the word list`) });
}
/** open a word in 語の一覧; its ← comes back to the card on screen */
function openWord(wid) {
  ui.from = ui.screen === 'study' ? 'study' : null;
  ui.q = '';
  ui.open = wid;
  go('list');
  ctx.root.querySelector(`.kp-row[data-word="${wid}"]`)?.scrollIntoView({ block: 'center' });
}

/** 参照 (deck words named by word.seeAlso) and 文法 (grammar ids on the card or the word, as
 * { id, p } or a bare id), one line; null when the deck gives neither */
function seeAlsoLine(card, word) {
  const see = (Array.isArray(word.seeAlso) ? word.seeAlso : []).filter((t) => typeof t === 'string' && t && t !== word.term);
  const grammar = [...(Array.isArray(card.grammar) ? card.grammar : []), ...(Array.isArray(word.grammar) ? word.grammar : [])]
    .map((g) => (typeof g === 'string' ? { id: g } : g))
    .filter((g, i, all) => g?.id && all.findIndex((x) => x.id === g.id) === i);
  if (!see.length && !grammar.length) return null;
  const line = el('p', 'kp-see');
  line.id = 'kp-see';
  if (see.length) {
    line.append(el('span', 'kp-see-label', t("参照")));
    for (const t of see) {
      const w = ctx.deck.words.find((x) => x.term === t);
      line.append(
        w
          ? btn('kp-see-link', t, (e) => {
              e.stopPropagation();
              openWord(w.id);
            }, { 'data-word': w.id })
          : el('span', 'kp-see-item', t),
      );
    }
  }
  if (grammar.length) {
    line.append(el('span', 'kp-see-label', t('文法')));
    for (const g of grammar) {
      line.append(
        ctx.openEntry
          ? btn('kp-see-link', g.p || g.id, (e) => {
              e.stopPropagation();
              ctx.openEntry({ t: 'grammar', id: g.id, label: g.p });
            }, { 'data-grammar': g.id })
          : Object.assign(el('span', 'kp-see-item', g.p || g.id), { title: g.id }),
      );
    }
  }
  return line;
}

/* ------------------------------------------------ tap → define → 覚える (CARD_CONTRACT_V2 §3, STANDARD A44)
 * After the reveal only, every word of the passage and of the Japanese definition is a tap
 * target (a word, a kanji, a grammar cue as one, particles and endings; punctuation and
 * phonetic annotations stay plain). With a host lexicon (the corridor) taps use its shared ladder into
 * the entry sheet: the reading, the Japanese sense, English behind 英語, and the corridor's one-tap
 * 覚える (A51); a word of this deck says 「このデッキにあります」 and offers no 覚える (A17). A word in
 * the sheet's definition opens one more sheet, and that second one says 「ここで止めよう」 and offers
 * no further tap (Khatz's cut-off). Without a host (the standalone study pages) only this deck's
 * own words are tappable, from the page's built-in gloss map, and a tap shows a small popover with
 * no 覚える. A tap is capture, never evidence: it never grades, never changes a card's schedule and
 * never adds a card; it is written to the ledger's lookups[] for the sensei and nowhere else. */
const NO_TAKE_HERE = 'ここでは保存できません';
const SELF_UNIT = Object.freeze({ self: true });
const GLOSS_FORMAT = 'bunki-cloze-gloss';
const ENTRY_KIND = { word: '語', kanji: '字', grammar: '文法' };

/** the standalone page's built-in gloss map (build.py gloss_map), or null */
function glossFor(deckId, deck) {
  const g = window.__CORRIDOR_BUNDLE__?.[`decks/${deckId}/gloss`];
  return g?.format === GLOSS_FORMAT && g.deck === deck.id ? g : null;
}

/** with a host: fetch the deck's tokens once a sitting starts (never at the deck home) and, if
 * the card on screen is already turned over, give its back its tap targets */
function wantTokens() {
  loadWordNotes();
  if (!ctx.host || ctx.tokenFile || typeof ctx.deck.tokens !== 'string') return;
  const { deck, deckKey } = ctx;
  loadTokens(deckKey, deck).then((file) => {
    if (!file) return;
    tokensReady.set(deckKey, file);
    if (ctx?.deck !== deck || ctx.tokenFile) return;
    ctx.tokenFile = file;
    if (ui.screen === 'study' && ui.revealed) upgradeTaps();
    else if (ui.screen === 'study') upgradeFront();
  });
}

/** Q · the front's words from the passage's own tokens once they arrive (Intl.Segmenter cut 簡単なんだ｜ろうと where
 * the tokens hold だろう): the same text, its words as the back's, still sealed: plain, no doors */
function upgradeFront() {
  const id = ui.queue[ui.pos];
  const face = ctx.root.querySelector('#kp-card');
  const old = face?.querySelector(':scope > .kp-sentence');
  if (!id || !face || face.dataset.card !== id || !old || old.dataset.words === 'tokens') return;
  const { card } = ctx.index.cards.get(id);
  const sentence = sentenceNodes(card, { front: true, blank: cardMode() !== 'read', split: !!card.type });
  if (sentence.dataset.words !== 'tokens') return;
  if (old.classList.contains('kp-enter')) sentence.classList.add('kp-enter');
  old.replaceWith(sentence);
}

/** character offset → the unit covering it, or null */
function coverOf(n, units) {
  const out = new Array(n).fill(null);
  for (const u of units || []) for (let i = Math.max(0, u.at); i < Math.min(n, u.at + u.len); i++) out[i] = u;
  return out;
}

const termMaps = new WeakMap();
// An annotated token belongs to this deck only if the headword AND reading match.
// Keep all readings of duplicate terms, with the former last-row default for unannotated text.
function deckWordOf(t) {
  let map = termMaps.get(ctx.deck);
  if (!map) {
    map = new Map();
    for (const word of ctx.deck.words) {
      if (!map.has(word.term)) map.set(word.term, []);
      map.get(word.term).push(word);
    }
    termMaps.set(ctx.deck, map);
  }
  if (t?.k === '語' && t.r) {
    const kana = (s) => String(s || '').replace(/[ァ-ヶ]/gu, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
    const asRead = (words, reading) => {
      const candidates = words?.filter((word) => kana(word.reading) === kana(reading));
      return candidates?.length === 1 ? candidates[0] : null;
    };
    if (t.b && t.b !== t.s && t.ref === t.s) {
      const exact = asRead(map.get(t.s), t.r);
      if (exact) return exact;
    }
    const words = map.get(t.b || t.s);
    if (!words) {
      // Some decks teach a fixed expression (明くる, 由々しき) as written. Keep that
      // exact lesson only if neither a reference nor a known lemma competes with it.
      if (t.ref || !t.b || t.b === t.s) return null;
      const exact = asRead(map.get(t.s), t.r);
      return exact && safely(() => ctx.host?.readingFor?.(t) === '', false) ? exact : null;
    }
    const reading = t.b && t.b !== t.s ? safely(() => ctx.host?.readingFor?.(t), '') : t.r;
    return (reading && asRead(words, reading)) || null;
  }
  for (const key of [t?.b, t?.ref, t?.s]) if (key && map.has(key)) return map.get(key).at(-1);
  return null;
}

/** Parenthetical kana matching the preceding written word are a reading annotation,
 * not another occurrence. Keep the original token offsets and displayed text. */
function phoneticAnnotationRanges(tokens) {
  const text = tokens.map((token) => token.s).join('');
  const kana = (value) => String(value || '').replace(/[ァ-ヶ]/gu, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60)).replace(/[\s・]/gu, '');
  const ranges = [];
  for (const match of text.matchAll(/[（(]([\p{Script=Hiragana}\p{Script=Katakana}ー・\s]+)[）)]/gu)) {
    let reading = '', written = '', edge = match.index;
    for (let i = tokens.length - 1; i >= 0; i -= 1) {
      const token = tokens[i];
      if (token.at + token.s.length > edge) continue;
      if (token.at + token.s.length !== edge || !/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々]+$/u.test(token.s)) break;
      const r = token.r || (/^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(token.s) ? token.s : '');
      if (!r) break;
      reading = kana(r) + reading;
      written = token.s + written;
      edge = token.at;
      if (reading === kana(match[1]) && /\p{Script=Han}/u.test(written)) {
        ranges.push([match.index, match.index + match[0].length]);
        break;
      }
      if (reading.length >= kana(match[1]).length) break;
    }
  }
  return ranges;
}

/** Tokens → tap units, preserving grammar cues and every other Japanese occurrence. */
function unitsOfTokens(tokens) {
  const out = [];
  const annotations = phoneticAnnotationRanges(tokens);
  for (const t of tokens) {
    if (annotations.some(([start, end]) => t.at < end && t.at + t.s.length > start)) continue;
    const word = deckWordOf(t);
    if (t.k === 'other' && !word && !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(t.s)) continue;
    const last = out.at(-1);
    if (!word && t.k === '文法' && last && !last.word && last.tok.k === '文法' && last.tok.ref === t.ref && last.at + last.len === t.at) {
      last.len += t.s.length;
      last.tok = { ...last.tok, s: last.tok.s + t.s, b: last.tok.b + t.s };
      continue;
    }
    out.push({ at: t.at, len: t.s.length, tok: t, word });
  }
  return out;
}
/** the gloss map's spans → tap units { at, len, word } */
function unitsOfSpans(spans) {
  return (Array.isArray(spans) ? spans : []).map(([at, len, wi]) => ({ at, len, word: ctx.deck.words[wi] })).filter((u) => u.word && Number.isInteger(u.at) && u.len > 0);
}
/** the passage's tap units, or null: nothing to look words up in (no host and no gloss map), or
 * the tokens are still on their way */
function passageUnits(card) {
  if (ctx.host) {
    const toks = cardTokens(card, ctx.tokenFile);
    return toks ? unitsOfTokens(toks) : null;
  }
  return ctx.gloss ? unitsOfSpans(ctx.gloss.cards?.[card.id]) : null;
}
function defUnits(word) {
  if (ctx.host) {
    const toks = defTokens(word, ctx.tokenFile, ctx.deck);
    return toks ? unitsOfTokens(toks) : null;
  }
  return ctx.gloss ? unitsOfSpans(ctx.gloss.defs?.[word.id]) : null;
}

/** the back's passage taps for sentenceNodes, or null */
function backTaps(card, word) {
  const units = passageUnits(card);
  if (!units) return null;
  return { units, onTap: (unit, node) => tapped(unit === SELF_UNIT ? { word } : unit, node, { card, where: 'p', depth: 1 }) };
}

let downAt = null;
/** a click that ends a drag (a swipe, a scroll) is not a tap */
function dragged(e) {
  return e.detail > 0 && !!downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 10;
}
function onDown(e) {
  downAt = { x: e.clientX, y: e.clientY };
  // a press anywhere outside the popover closes it
  if (ui.pop && !e.target.closest?.('.kp-pop')) closePop();
}

// Words in running text have overlapping 44px touch targets. Open and save the
// same printed word, even when the next target receives the pointer event.
function nearestPrintedWord(node, e) {
  if (!node || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return node;
  const prose = node.closest('.kp-sentence, .kp-def');
  let chosen = node, best = Infinity;
  for (const candidate of prose?.querySelectorAll('.kp-tok') || []) {
    for (const box of candidate.getClientRects()) {
      if (!box.width || !box.height) continue;
      const dx = Math.max(box.left - e.clientX, 0, e.clientX - box.right);
      const dy = Math.max(box.top - e.clientY, 0, e.clientY - box.bottom);
      const distance = dx * dx + dy * dy;
      if (!distance) return candidate;
      if (distance < best) { best = distance; chosen = candidate; }
    }
  }
  return chosen;
}

/** Hosted prose uses the shared paragraph controller; standalone keeps its native keyboard fallback. */
function tapNode(node, unit, onTap) {
  node.classList.add('kp-tok');
  node.kpUnit = unit;
  node.dataset.japaneseLookup = 'deck-word';
  if (unit.word?.term || unit.tok?.s) node.dataset.proseLabel = unit.tok?.s || unit.word.term;
  const hostedProse = typeof ctx?.host?.installProseWords === 'function';
  if (!hostedProse) {
    node.setAttribute('role', 'button');
    node.tabIndex = 0;
    node.setAttribute('aria-haspopup', 'dialog');
  }
  if (unit.word) node.dataset.deckWord = unit.word.id;
  node.kpTap = () => onTap(unit, node);
  // G5 · the player root's one hold finds the word it is held on by this (wireDeckHold); the word keeps only its tap's
  // own listeners
  node.kpHoldUnit = unit;
  node.addEventListener('click', (e) => {
    e.stopPropagation();
    if (dragged(e)) return;
    const chosen = e.detail ? nearestPrintedWord(node, e) : node;
    // A hold and its release can both land on the next word's expanded touch area.
    if (e.detail && Date.now() - Math.max(node.kpHeldAt || 0, chosen.kpHeldAt || 0) < 700) return;
    chosen.kpTap();
  });
  node.addEventListener('keydown', (e) => {
    if (hostedProse || e.defaultPrevented || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    e.stopPropagation();
    onTap(unit, node);
  });
  return node;
}

/* G5 · hold = seal on the card's back (MASTER_SPEC §4 G; the front stays sealed until the answer): a finger held still on a
 * back word, a right-click or Shift+F10 keeps it through the corridor's one keep (host.take, add-only) and opens the strip
 * beside it (host.addToList, seal). The ring under the finger is the corridor's own (its seam, when the page is hosted). A
 * hold that moves is a scroll; a hold belongs to its pointer; its release is never a tap. One set of listeners on the
 * player's root serves every back word (each carries its unit as kpHoldUnit), so a tap target keeps only its tap's own.
 * Standalone pages have no host and no hold. */
const HOLD_MS = 500, HOLD_RING_MS = 150, HOLD_MOVE = 9;
function holdWord(root, target) {
  for (let node = target; node && node !== root; node = node.parentNode) if (node.kpHoldUnit) return node;
  return null;
}
function wireDeckHold(root) {
  let hold = null;
  const clear = () => {
    const h = hold;
    if (!h) return;
    hold = null;
    clearTimeout(h.timer);
    clearTimeout(h.ringTimer);
    if (!h.done) h.ring?.cancel();
  };
  const commit = (h) => {
    if (hold !== h || h.done) return;
    h.done = true;
    clearTimeout(h.timer);
    clearTimeout(h.ringTimer);
    h.target.kpHeldAt = h.node.kpHeldAt = Date.now();
    void held(h.node.kpHoldUnit, h.node, { ring: h.ring });
  };
  root.addEventListener('pointerdown', (e) => {
    clear();
    if (e.pointerType === 'mouse' || e.isPrimary === false || !ctx?.host?.take) return;
    const target = holdWord(root, e.target);
    const node = nearestPrintedWord(target, e);
    if (!node) return;
    const h = { node, target, x: e.clientX, y: e.clientY, id: e.pointerId, ring: null, done: false };
    h.ringTimer = setTimeout(() => {
      if (hold === h && !h.done) h.ring = safely(() => globalThis.__KAIRO_HOLD_RING__?.(h.x, h.y) || null, null);
    }, HOLD_RING_MS);
    h.timer = setTimeout(() => commit(h), HOLD_MS);
    hold = h;
  });
  root.addEventListener('pointermove', (e) => {
    if (hold && !hold.done && e.pointerId === hold.id && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > HOLD_MOVE) clear();
  });
  root.addEventListener('pointerup', (e) => {
    if (!hold || e.pointerId !== hold.id) return;
    if (hold.done) hold.target.kpHeldAt = hold.node.kpHeldAt = Date.now();
    clear();
  });
  root.addEventListener('pointercancel', (e) => { if (hold && e.pointerId === hold.id) clear(); });
  root.addEventListener('contextmenu', (e) => {
    const target = holdWord(root, e.target);
    const keyboard = !e.clientX && !e.clientY;
    const node = keyboard ? target : nearestPrintedWord(target, e);
    if (!node || !ctx?.host?.take) return;
    e.preventDefault();
    // a touch hold some engines also report as a contextmenu is the same hold: one seal, never two
    if (hold && (hold.node === node || hold.target === target)) { commit(hold); return; }
    if (node.kpHeldAt && Date.now() - node.kpHeldAt < 1200) return;
    void held(node.kpHoldUnit, node, { keyboard });
  });
}
// Only the most recent activation may use a late dictionary answer. A held word
// can save, so recheck the mounted card and face before it can act.
let lookupTurn = 0;
function prepareDeckLookup(unit, node) {
  const turn = ++lookupTurn;
  const owner = ctx, card = ui.queue[ui.pos], screen = ui.screen;
  const pending = safely(() => owner.host?.prepareLookup?.(unit.tok), null);
  if (!pending) return null;
  const current = () => turn === lookupTurn && owner === ctx && node.isConnected &&
    owner.root.contains(node) && ui.screen === screen && ui.queue[ui.pos] === card &&
    (screen !== 'study' || ui.revealed);
  return Promise.resolve(pending).then(current, () => false);
}

async function held(unit, node, { keyboard = false, ring = null } = {}) {
  // a late or synthetic hold never turns a sealed front into a door
  if (ui.screen === 'study' && !ui.revealed) { ring?.cancel(); return; }
  const pending = prepareDeckLookup(unit, node);
  if (pending && !(await pending)) { ring?.cancel(); return; }
  const turn = lookupTurn;
  const host = ctx?.host;
  const frame = frameOf(unit);
  const entry = frame.entry || (frame.word
    ? safely(() => host?.lookup?.({ s: frame.word.term, ref: frame.word.term, r: frame.word.reading || '', k: '語' }) || null, null) : null);
  if (!host?.take || !host?.addToList || !entry) { ring?.cancel(); return; }
  const was = !!safely(() => host.isTaken?.(entry), false);
  let kept = was;
  if (!was) { try { kept = !!(await host.take(entry)); } catch { kept = false; } }
  ring?.settle(kept);
  if (!kept || turn !== lookupTurn || !node.isConnected || ctx?.host !== host ||
    (ui.screen === 'study' && !ui.revealed)) return;
  safely(() => host.addToList(entry, node, { seal: true, created: !was, keyboard }));
}

/** text with its units as tap targets (a definition) */
function tapText(text, units, onTap) {
  if (!units?.length) return [text];
  const out = [];
  let at = 0;
  for (const u of [...units].sort((a, b) => a.at - b.at)) {
    if (u.at < at || u.at + u.len > text.length) continue;
    if (u.at > at) out.push(text.slice(at, u.at));
    out.push(tapNode(el('span', 'kp-tok', text.slice(u.at, u.at + u.len)), u, onTap));
    at = u.at + u.len;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** Q · the answer's Japanese breaks only between its words, as the passage does (the host's one rule, ctx.words; the
 * lead, inbox 1447): a <wbr> at each word's edge, never inside a word or a tap unit, and keep-all inside the words
 * (player.css .kp-words). 話し合いによって条件をまとめるこ｜と and 定｜番 broke at the line's end. Without a host
 * the text stands as it did. */
function answerWords(node, text, units = null, onTap = null) {
  const pieces = units?.length ? tapText(text, units, onTap) : [text];
  const groups = ctx?.words && text ? ctx.words(text) : null;
  if (!groups || groups.length < 2) { node.append(...pieces); return node; }
  const cuts = new Set();
  let end = 0;
  for (const g of groups) { end += g.join('').length; cuts.add(end); }
  let at = 0;
  for (const piece of pieces) {
    const len = typeof piece === 'string' ? piece.length : piece.textContent.length;
    if (at && cuts.has(at)) node.append(document.createElement('wbr'));
    if (typeof piece === 'string') {
      let from = 0;
      for (let i = 1; i < piece.length; i += 1) if (cuts.has(at + i)) { node.append(piece.slice(from, i), document.createElement('wbr')); from = i; }
      node.append(piece.slice(from));
    } else node.append(piece);
    at += len;
  }
  node.classList.add('kp-words');
  return node;
}
/** tier one's Japanese definition, its words tappable on the back */
function defLine(card, word) {
  const p = el('p', 'kp-def');
  // Q · the definition's words by the word rule (answerWords: tapText's pieces, a <wbr> between words); G3 · its taps
  // join the host's one roving prose stop
  answerWords(p, word.defJa || '', defUnits(word), (u, node) => tapped(u, node, { card, where: 'd', depth: 1 }));
  if (p.querySelector('.kp-tok')) ctx?.host?.installProseWords?.(p, '.kp-tok');
  reflowWatch?.observe(p);
  return p;
}

/** the back's sentence and definition gain their tap targets in place, once the tokens arrive */
function upgradeTaps() {
  const id = ui.queue[ui.pos];
  const face = ctx.root.querySelector('#kp-card');
  if (!id || !face || face.dataset.card !== id || face.querySelector('.kp-tok')) return;
  const { card, word } = ctx.index.cards.get(id);
  const taps = backTaps(card, word);
  if (!taps) return;
  const passage = !!card.type;
  const old = face.querySelector('.kp-sentence');
  const presentation = capturePresentation({ includeInert: true });
  const opened = [...old.querySelectorAll('.kp-ctx')].map((b) => b.dataset.open || '');
  const sentence = sentenceNodes(card, { split: passage, clamp: passage, taps });
  // Enrichment changes tap wrappers, not the reveal. Keep each reading's polish delay and
  // original animation timeline, including its finished fill, rather than fading it in again.
  const revealMotion = [];
  if (old.classList.contains('kp-enter')) {
    sentence.classList.add('kp-enter');
    const replacements = [...sentence.querySelectorAll('.kp-target, rt')];
    [...old.querySelectorAll('.kp-target, rt')].forEach((node, i) => {
      const replacement = replacements[i];
      if (!replacement) return;
      const delay = node.style.getPropertyValue('--kp-rt-delay');
      if (delay) replacement.style.setProperty('--kp-rt-delay', delay);
      const animation = node.getAnimations().find(a => a.animationName === 'kp-fade');
      if (animation) revealMotion.push({ node: replacement, start: animation.startTime ?? document.timeline.currentTime - (animation.currentTime || 0) });
    });
  }
  [...sentence.querySelectorAll('.kp-ctx')].forEach((b, i) => {
    if (!opened[i]) return;
    b.dataset.open = opened[i];
    b.querySelector('.kp-more')?.setAttribute('aria-expanded', String(opened[i] === '1'));
  });
  old.replaceWith(sentence);
  for (const { node, start } of revealMotion) {
    const animation = node.getAnimations().find(a => a.animationName === 'kp-fade');
    if (animation) animation.startTime = start;
  }
  face.querySelector('.kp-answer > .kp-def')?.replaceWith(defLine(card, word));
  fitClamps(face);
  // Async enrichment keeps the learner's chosen offset, including while an external sheet
  // is open. Only a newly obstructed target/control asks for a minimal refit.
  restorePresentation(presentation);
}

/** what a tap shows: a word of this deck from the deck, anything else from the host lexicon */
function frameOf(unit) {
  const tok = unit.tok || null;
  // No dictionary identity is asserted for this named person: use the existing missing-entry
  // frame with the passage reading, rather than the unrelated "small village" entry.
  if (tok?.personContext === 'komura-jutaro') return { label: tok.s, reading: tok.r, ja: '', en: '', key: '', kind: '', level: '', surface: tok.s };
  // Re-evaluate annotated tokens after a cold dictionary request. Other spans keep their own word.
  const word = tok?.k === '語' && tok.r ? deckWordOf(tok) : unit.word || (tok ? deckWordOf(tok) : null);
  if (word) return { word, label: word.term, reading: word.reading, ja: word.defJa || '', en: word.meaning || '', key: `deck:${word.id}`, kind: '語', level: word.level || '', surface: tok?.s || word.term };
  const entry = safely(() => ctx.host?.lookup(tok) || null, null);
  // the host lexicon is English-only: a word that is not the deck's own takes its Japanese sense
  // from the deck's tokens file (build.py, source/gloss_ja.json), keyed as the build keyed it
  const ja = entry?.ja || (entry?.tokenGloss === false ? '' : lemmaSense(tok, entry));
  if (!entry && tok?.k === '語' && tok.r && tok.b && tok.b !== tok.s) {
    // An authored passage definition can exist even when the dictionary has no entry.
    const reading = safely(() => ctx.host?.readingFor?.(tok), '');
    return { label: reading ? tok.b : tok.s, reading: reading || tok.r, ja, en: '', key: '', kind: ja ? '語' : '', level: '', surface: tok.s };
  }
  if (entry) return { entry, label: entry.label || entry.id, reading: entry.reading || '', ja, en: entry.en || entry.gloss || '', key: `${entry.t}:${entry.id}`, kind: ENTRY_KIND[entry.t] || '', level: entry.level || '', surface: tok.s };
  return { label: tok?.b || tok?.s || '', reading: tok?.r || '', ja, en: '', key: '', kind: ja ? '語' : '', level: '', surface: tok?.s || '' };
}

/** a 語 token's Japanese sense from the tokens file's defs, tried by ref, lemma, then surface (the
 * order build.py gloss_keys() keys them); deck word ids share that table and are never matched
 * here, since a deck word never reaches this point. '' when the table has no row. */
function lemmaSense(tok, entry) {
  const defs = ctx.tokenFile?.defs;
  if (!tok || tok.k !== '語' || !defs || typeof defs !== 'object') return '';
  const ids = deckIds();
  const keys = tok.r && tok.b && tok.b !== tok.s ? [entry?.id || tok.b] : [tok.ref, tok.b, tok.s];
  for (const key of keys) {
    if (!key || ids.has(key) || !Object.hasOwn(defs, key)) continue;
    const rows = defs[key];
    if (!Array.isArray(rows)) return '';
    return rows.map((r) => (Array.isArray(r) && typeof r[0] === 'string' ? r[0] : '')).join('');
  }
  return '';
}
const idSets = new WeakMap();
function deckIds() {
  let ids = idSets.get(ctx.deck);
  if (!ids) {
    ids = new Set(ctx.deck.words.map((w) => w.id));
    idSets.set(ctx.deck, ids);
  }
  return ids;
}

/** one lookup row in the ledger (engine logLookup); the card's schedule is not touched. Not stored
 * (storage full) only means the row is missing: the tap still opens. */
function logTap(card, where, frame, depth) {
  const cardId = card?.id || ui.queue[ui.pos] || '';
  // a lookup is written like a grade: on the ledger as it is stored now, never a stale copy over another window's grades
  writeLedger((fresh) => logLookup(fresh, { cardId, where, surface: frame.surface, key: frame.key, depth }, new Date()));
}

/** the word whose meaning is open shows its reading; closing the meaning returns the clean text */
function lightWord(node) {
  if (!ctx?.root) return;
  for (const lit of ctx.root.querySelectorAll('.kp-tok.kp-lit')) if (lit !== node) lit.classList.remove('kp-lit');
  node?.classList.add('kp-lit');
}
async function tapped(unit, node, { card, where, depth }) {
  // A late or synthetic activation must not turn a sealed front into a lookup door.
  if (ui.screen === 'study' && !ui.revealed) return;
  const pending = prepareDeckLookup(unit, node);
  if (pending && !(await pending)) return;
  const frame = frameOf(unit);
  if (!ctx.host) {
    lightWord(node);
    logTap(card, where, frame, depth);
    openPop(frame, node);
    return;
  }
  // The host owns the ladder. Existing ruby needs only presentation callbacks; plain
  // definition text uses the host's inline reading. Nothing is revealed before activation.
  // F · the passage's readings are native <rt>s the deck hides in place (player.css), never ruby[data-rt]
  const hasRuby = !!node.querySelector('ruby > rt');
  const opened = safely(() => ctx.host.openSlip?.(frame, node, {
    english: ctx.prefs.gloss === 'show',
    ...(hasRuby ? {
      reveal: () => node.classList.add('kp-lit'),
      clearReveal: () => node.classList.remove('kp-lit'),
      readingVisible: () => ctx.prefs.readings !== 'off' || node.classList.contains('kp-lit') || node.classList.contains('kp-target'),
    } : {}),
    onClose: (reason) => { if (reason !== 'dive') node.classList.remove('kp-lit'); },
  }), false);
  // Keep the existing tuple: hosted reveal, stage and page are distinct observation depths.
  // Putting a stage away opens nothing, so it is no observation.
  if (opened === 'dismissed') return;
  logTap(card, where, frame, opened === 'dived' ? depth + 2 : opened === 'opened' ? depth + 1 : depth);
  if (!opened) node.classList.remove('kp-lit');
}

/** what the host answers, or fallback when it throws: a host fault never breaks the card */
function safely(fn, fallback) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}
const currentCard = () => ctx.index.cards.get(ui.queue[ui.pos])?.card || null;
function englishLine(cls, text) {
  const n = el('p', cls, text);
  n.lang = 'en';
  return n;
}

/* -------- the popover (no host: the standalone study pages) */
function openPop(frame, node) {
  ui.pop = { frame, node };
  drawPop();
}
function closePop() {
  ui.pop = null;
  lightWord(null);
  ctx.root.querySelector('.kp-pop')?.remove();
}
function drawPop() {
  ctx.root.querySelector('.kp-pop')?.remove();
  if (!ui.pop) return;
  const f = ui.pop.frame;
  const pop = el('div', 'kp-pop');
  pop.id = 'kp-pop';
  pop.lang = ctx.english !== false ? 'en' : 'ja';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-labelledby', 'kp-pop-term');
  pop.dataset.key = f.key;
  const term = el('b', 'kp-pop-term', f.label);
  term.id = 'kp-pop-term';
  term.dataset.uiContent = 'learning';
  pop.append(el('div', 'kp-pop-head', term, f.reading && f.reading !== f.label ? el('span', 'kp-pop-reading', f.reading) : null, btn('kp-pop-x', '×', closePop, { id: 'kp-pop-close', 'aria-label': t("閉じる") })));
  if (f.ja) pop.append(el('p', 'kp-pop-def', f.ja));
  if (f.en) pop.append(fold('kp-pop-en', t("英語"), ctx.prefs.gloss === 'show', englishLine('kp-gloss', f.en)));
  pop.append(el('p', 'kp-pop-note', t(NO_TAKE_HERE)));
  pop.addEventListener('click', (e) => e.stopPropagation());
  pop.addEventListener('toggle', placePop, true);
  ctx.root.append(pop);
  placePop();
}
/** under the tapped word (above it when the grade bar is in the way), inside the screen */
function placePop() {
  const pop = ctx?.root?.querySelector('.kp-pop');
  const node = ui.pop?.node;
  if (!pop) return;
  if (!node?.isConnected) return closePop();
  const r = node.getBoundingClientRect();
  const w = pop.offsetWidth;
  const h = pop.offsetHeight;
  const bar = ctx.root.querySelector('.kp-grades');
  const floor = Math.min(innerHeight, bar && getComputedStyle(bar).position === 'fixed' ? bar.getBoundingClientRect().top : innerHeight) - 8;
  let top = r.bottom + 8;
  if (top + h > floor && r.top - 8 - h >= 8) top = r.top - 8 - h;
  pop.style.left = `${Math.max(16, Math.min(innerWidth - 16 - w, r.left + r.width / 2 - w / 2))}px`;
  pop.style.top = `${Math.max(8, top)}px`;
}

/* ------------------------------------------------ delete and the leech ladder (CARD_CONTRACT_V2 §4) */
const DELETED = 'このカードを削除しました（設定 › 保留中のカード から戻せます）。';
const SWAPPED = '別の文に替えました。前の文は保留にしました。';
const SUSPENDED = '保留にしました（設定 › 保留中のカード から戻せます）。';
const UNDOABLE = [DELETED, SWAPPED, SUSPENDED];
const ELSEWHERE = 'この札は別のウィンドウで答えました。次の札へ進みます。';
const UNDO_STALE = '別のウィンドウで答えが変わったので、戻せませんでした。';

/** the back's nodes in order: the answer (tier one, a leech's ladder, then the folds), then its quiet row (削除) */
function backParts(card, word) {
  const answer = answerBlock(card, word);
  return { answer, nodes: [answer, cardTools()] };
}

/** 削除 (Hfix-1B, the lead's round-1 ruling on HG-5): taking a card out of study is a deliberate act after its answer is
 * seen, so it lives on the back alone, as the card's last quiet row under the folds: never in the top bar, never on a
 * front, never beside the grades. One tap there, undone from the toast or Undo for the rest of the sitting. */
function deleteButton() {
  return btn('kp-delete', t("このカードを削除"), (e) => {
    e.stopPropagation();
    deleteCard();
  }, { id: 'kp-delete', 'aria-label': t("このカードを削除（保留にする・あとで戻せる）") });
}
/** the back's quiet row: the last thing on the card, after its answer and folds */
function cardTools() {
  return el('div', 'kp-card-tools', deleteButton());
}

/** a ladder hint: the first kana of the reading and one ○ per kana left; on a 字 card, the
 * blanked kanji's parts (its reading is already the card's hint) */
function repairHint(card, word) {
  if (card.type === 'kanji') {
    const glyph = card.ruby.find((seg) => seg[2] === 1)?.[0];
    const k = word.kanji?.find((x) => x.c === glyph);
    if (k?.parts?.length) return k.parts.join('＋');
    return k?.st ? `${k.st}画` : '';
  }
  const kana = [...(word.reading || '')];
  return kana.length ? kana[0] + '○'.repeat(kana.length - 1) : '';
}

function leechLadder(card, word) {
  const box = el('div', 'kp-ladder');
  box.id = 'kp-ladder';
  box.setAttribute('role', 'group');
  const lapses = ctx.state.cards[card.id]?.lapses ?? 0;
  const head = t(`この文で${lapses}回つまずいています`, `This sentence has caused difficulty ${lapses} times`);
  box.setAttribute('aria-label', head);
  box.append(el('p', 'kp-ladder-head', t('この文で', 'Difficulty on this sentence: '), el('span', 'kp-chip kp-st-learn kp-ladder-n', t(`${lapses}回`, `${lapses} times`)), t('つまずいています', '')));
  const target = swapTarget(word, card, ctx.state);
  const hint = ctx.state.repairs?.[card.id]?.hint ? '' : repairHint(card, word);
  const steps = el('ol', 'kp-ladder-steps');
  const step = (name, label, sub, onClick) => {
    const b = btn(`kp-ladder-step`, [el('b', null, label), el('small', null, sub)], (e) => {
      e.stopPropagation();
      onClick();
    }, { id: `kp-ladder-${name}`, 'data-step': name });
    if (name === 'hint' && hint) b.dataset.uiContentValue = hint;
    if (!onClick) b.disabled = true;
    steps.append(el('li', null, b));
  };
  step('swap', t("別の文に替える"), target ? t(`${target.type ? `文章${target.passage}` : `例文${target.lv}`}へ（進み具合はそのまま）`, `${target.type ? `Passage ${target.passage}` : `Example ${target.lv}`} (keep your progress)`) : t("替えられる文がありません"), target && (() => ladderSwap(card, word)));
  step('hint', t("ヒントを付ける"), hint ? t(`表に「${hint}」`, `Show “${hint}” on the front`) : t("ヒントはもう付いています"), hint && (() => ladderHint(card, hint)));
  step('suspend', t("保留"), t("このカードを休ませる"), () => ladderSuspend(card));
  box.append(steps, btn('kp-link kp-ladder-keep', t("このまま続ける"), (e) => {
    e.stopPropagation();
    ladderKeep(card);
  }, { id: 'kp-ladder-keep' }));
  return box;
}

/** this sitting's place, for one undo step */
function sittingNow() {
  return { queue: [...ui.queue], pos: ui.pos, done: ui.done, right: ui.right, log: [...ui.log], ahead: ui.ahead, pass: ui.pass, passFrom: ui.passFrom, early: ui.early, shown: ui.shown };
}
/** adopt a ledger change made on the card on screen (change: fresh ledger → changed ledger, via writeLedger): stored
 * first, then one undo step that takes back only what it touched */
function adoptRepair(change) {
  const sitting = sittingNow();
  const r = writeLedger(change);
  if (r.failed || r.refused) return saveFailed();
  ui.undo = { change: changeOf(r.before, r.state), sitting };
  return true;
}
/** the card leaves the sitting: this and every later place it held in the queue */
function dropFromQueue(id) {
  ui.queue = [...ui.queue.slice(0, ui.pos), ...ui.queue.slice(ui.pos).filter((x) => x !== id)];
}
function deleteCard() {
  const id = ui.queue[ui.pos];
  if (!id || !adoptRepair((fresh) => suspendCard(fresh, id, 'delete', new Date()))) return;
  dropFromQueue(id);
  settle();
  ui.toast = DELETED;
  resetCard();
  paintResponse({ front: true });
}
function ladderSwap(card, word) {
  let to = null;
  if (!swapCard(word, card, ctx.state, new Date())) return;
  const swapped = adoptRepair((fresh) => {
    const done = swapCard(word, card, fresh, new Date());
    to = done?.to ?? null;
    return done?.state ?? null;
  });
  if (!swapped) return;
  dropFromQueue(card.id);
  ui.queue.splice(ui.pos, 0, to); // the new passage takes the card's place, front first
  ui.shown = 'null';
  ui.toast = SWAPPED;
  resetCard();
  paint();
}
function ladderHint(card, hint) {
  if (!adoptRepair((fresh) => repairCard(fresh, card.id, 'hint', new Date(), hint))) return;
  ui.toast = '';
  paint();
}
function ladderSuspend(card) {
  if (!adoptRepair((fresh) => suspendCard(fresh, card.id, 'leech', new Date()))) return;
  dropFromQueue(card.id);
  settle();
  ui.toast = SUSPENDED;
  resetCard();
  paint();
}
function ladderKeep(card) {
  if (!adoptRepair((fresh) => repairCard(fresh, card.id, 'keep', new Date()))) return;
  ui.toast = '';
  paint();
}

/** the word's other passages, one per passage (a passage's 字 cards share it): titles only,
 * never their text, so a sibling card is not answered here */
function otherPassages(card, word) {
  if (!card.type) return word.cards.filter((c) => c.id !== card.id);
  return word.cards.filter((c) => c.type === 'word' && c.passage !== card.passage);
}

/** 出典, the last tier-two fold (CARD_CONTRACT_V2 §3.10, STANDARD A27): who wrote it (the author,
 * and the translator when there is one; a passage written for the deck says so in its site
 * label), where it is from (a link when there is one), its licence, and which passage of the
 * word this is (kept out of the chip row: one 23px row, aesthetics.md §4) */
function sourceFold(card) {
  const src = card.src;
  const p = el('p', 'kp-src');
  // a written passage's style (CARD_CONTRACT_V2 §6), named in full: it left the front's chip row
  const style = typeof card.register === 'string' && REGISTER[card.register];
  if (style) p.append(el('span', 'kp-src-line kp-src-style', el('span', 'kp-src-label', t("文体 ")), t(style[1])));
  const who = el('span', 'kp-src-line');
  if (src.author) who.append(src.author, src.translator ? t(`（訳 ${src.translator}）`, `(translation: ${src.translator})`) : '', ' · ');
  const label = src.site || src.label || '';
  if (src.url) {
    const a = el('a', null, label);
    a.href = src.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.addEventListener('click', (e) => e.stopPropagation());
    who.append(a);
  } else who.append(label);
  if (card.type) who.append(t(` · 文章${card.passage}`, ` · Passage ${card.passage}`));
  p.append(who);
  if (src.licence) {
    const lic = el('span', null, src.licence);
    lic.lang = 'en';
    p.append(el('span', 'kp-src-line kp-licence', el('span', 'kp-src-label', t("ライセンス ")), lic));
  }
  return fold('kp-f-src', t("出典"), false, p);
}

/** The four grades, in order (CARD_CONTRACT_V2 §4 as amended 2026-10-09, the learner's D1: "Four
 * (Again · Hard · Good · Easy) — and color coded"): [name, 日本語, English, seal, key]. The FSRS
 * rating is RATINGS[name] (1 · 2 · 3 · 4), the key its number. Hard is a pass (recalled, with effort). */
const GRADES = [
  ['again', 'もう一度', 'Again', '再', '1'],
  ['hard', '難しい', 'Hard', '難', '2'],
  ['good', '正解', 'Good', '良', '3'],
  ['easy', '簡単', 'Easy', '易', '4'],
];
/** Under the bar, once per deck until dismissed or answered, the rule for choosing, said so it cannot be read backwards
 * (Hfix-1B; Kimi KH1-2, HG-2): an answer that was new to him is もう一度. */
const RULE = '答えを見て初めて分かったなら「もう一度」';
function gradeBar(id) {
  // each pad shows the interval the pinned scheduler gives that answer, now (engine preview)
  const pv = preview(fsrsApi, ctx.scheduler, ctx.state, id, new Date());
  const bar = el('div', 'kp-grades');
  // in 日本語 each pad carries its seal glyph (Kaisei Tokumin: 再 難 良 易); English shows the word only
  const seal = (glyph) => {
    if (ctx.english !== false) return null;
    const n = el('span', 'kp-grade-seal', glyph);
    n.setAttribute('aria-hidden', 'true');
    return n;
  };
  for (const [name, ja, en, glyph, key] of GRADES) {
    bar.append(
      btn(`kp-grade kp-${name}`, [seal(glyph), el('b', null, t(ja, en)), el('small', null, fmtWait(pv[name]))], () => commit(RATINGS[name]), {
        id: `kp-grade-${name}`,
        'aria-keyshortcuts': key,
      }),
    );
  }
  // a card whose Good keeps it in its learning steps says so, quietly: it will be back (Kimi's note, lead's ruling 10-19)
  const st = ctx.state.cards[id];
  if ((!st || st.state !== 2) && pv.good < DAY) bar.append(el('p', 'kp-stepnote', t(`学習中：正解でも ${fmtWait(pv.good)}後にもう一度出ます。`, `Learning: Good brings it back in ${fmtWait(pv.good)}.`)));
  // the gesture is explained once: on the first back of the deck's first sitting (help never sits in the
  // pads' way after that)
  if (swipeHintOn()) bar.append(el('p', 'kp-swipehint', t("← もう一度　　左右をタップ・スワイプ　　正解 →")));
  // The old ruleSeen preference belonged to the previous hint; returning decks get this coach once too.
  if (!ctx.prefs.againCoachSeen) {
    const rule = el('p', 'kp-rule', el('span', null, t(RULE)));
    rule.id = 'kp-rule';
    const dismiss = () => {
      if (!savePrefQuiet({ againCoachSeen: true })) return;
      rule.remove();
      fitBar();
    };
    rule.append(btn('kp-rule-x', '×', dismiss, { id: 'kp-rule-dismiss', 'aria-label': t("このヒントを閉じる") }));
    bar.append(rule);
  }
  return bar;
}

function reveal() {
  if (ui.revealed) return;
  ui.revealed = true;
  const tok = ++revealTok, owner = ctx, request = mountRequest, card = ui.queue[ui.pos];
  // read before any grade of this sitting: was this card answered on an earlier pass?
  ui.seen = !!ctx.state.cards[card];
  const from = window.scrollY;
  const held = holdStudy(ctx.root.querySelector('.kp-study'));
  if (!revealInPlace()) paint();
  windowPassage(from);
  settleBack();
  showHeldStudy(held);
  if (document.fonts?.ready) {
    const stale = () => tok !== revealTok || ctx !== owner || request !== mountRequest || !ui.revealed || ui.queue[ui.pos] !== card;
    const settledY = window.scrollY;
    requestAnimationFrame(() => {
      if (stale() || Math.abs(window.scrollY - settledY) > 2) return;
      if (document.fonts.status === 'loaded' && backFits() !== false) return;
      document.fonts.ready
        .then(() => {
          if (stale() || Math.abs(window.scrollY - settledY) > 2) return;
          return refitPresentation(true);
        })
        .catch(() => {});
    });
  }
}

/** Outgoing frames are paint only. Remove every delegated identity from their root and descendants. */
function stripCloneIdentity(copy) {
  for (const node of [copy, ...copy.querySelectorAll('*')]) {
    node.removeAttribute('id');
    for (const name of ['card', 'pref', 'group', 'word', 'kanji', 'component', 'deckWord', 'returnFocus']) delete node.dataset[name];
    for (const attr of [...node.attributes]) if (attr.name.startsWith('data-ui-')) node.removeAttribute(attr.name);
  }
}

/** Hold the actual front frame while the back finds its final layout. The copy carries no
 * ids, card identity or interaction, and fades away without moving the reader's chrome. */
function holdStudy(study) {
  if (!study) return null;
  const rect = study.getBoundingClientRect();
  const node = study.cloneNode(true);
  const reveal = study.querySelector('.kp-reveal');
  const copy = node.querySelector('.kp-reveal');
  if (reveal && copy && getComputedStyle(reveal).position === 'fixed') {
    const key = reveal.getBoundingClientRect();
    Object.assign(copy.style, { position: 'absolute', inset: 'auto', left: `${key.left - rect.left}px`, top: `${key.top - rect.top}px`, width: `${key.width}px`, height: `${key.height}px` });
  }
  stripCloneIdentity(node);
  for (const child of node.querySelectorAll('.kp-ghost, .kp-polish, .kp-slash')) child.remove();
  for (const child of node.querySelectorAll('.kp-enter, .kp-arrive')) child.classList.remove('kp-enter', 'kp-arrive');
  node.classList.add('kp-reveal-hold');
  node.setAttribute('aria-hidden', 'true');
  node.inert = true;
  Object.assign(node.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  return node;
}
function showHeldStudy(node) {
  if (!node) return;
  ctx.root.append(node);
  const drop = () => node.remove();
  node.addEventListener('animationend', drop, { once: true });
  setTimeout(drop, motionOk() ? 180 : 120);
}

/** Capture the screen that was touched. The outgoing copy has no identity or input; its
 * resolved palette stays with it when home and the sitting use different paper and stage colors. */
function holdScreen() {
  const screen = ctx.root.querySelector(':scope > :is(.kp-home, .kp-study, .kp-list, .kp-settings, .kp-done)');
  if (!screen) return null;
  const rect = screen.getBoundingClientRect(), copy = screen.cloneNode(true);
  const hold = el('div', 'kp-screen-hold');
  const palette = getComputedStyle(ctx.root);
  for (const key of palette) if (key.startsWith('--kp-')) hold.style.setProperty(key, palette.getPropertyValue(key));
  hold.style.backgroundColor = palette.backgroundColor;
  hold.style.color = palette.color;
  const originals = [...screen.querySelectorAll('*')], copies = [...copy.querySelectorAll('*')];
  originals.forEach((node, index) => {
    if (getComputedStyle(node).position !== 'fixed') return;
    const box = node.getBoundingClientRect();
    Object.assign(copies[index].style, { position: 'absolute', inset: 'auto', left: `${box.left - rect.left}px`, top: `${box.top - rect.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  });
  stripCloneIdentity(copy);
  for (const node of [copy, ...copies]) {
    node.classList.remove('kp-enter', 'kp-arrive', 'kp-screen-enter');
  }
  for (const node of copy.querySelectorAll('.kp-ghost, .kp-polish, .kp-slash')) node.remove();
  Object.assign(copy.style, { margin: '0', position: 'absolute', top: '0', left: '0', width: `${rect.width}px` });
  Object.assign(hold.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${Math.max(0, innerHeight - rect.top)}px` });
  hold.setAttribute('aria-hidden', 'true');
  hold.inert = true;
  hold.append(copy);
  return hold;
}

/** State and storage change synchronously. Only their visible response crossfades after the
 * new screen reaches its final scroll position, leaving the real controls ready immediately. */
function paintResponse({ resetScroll = false, front = false, hold = true } = {}) {
  const held = hold ? holdScreen() : null;
  paint();
  if (resetScroll) window.scrollTo({ top: 0, behavior: 'instant' });
  if (front) frameFront();
  const screen = ctx.root.querySelector(':scope > :is(.kp-home, .kp-study, .kp-list, .kp-settings, .kp-done)');
  screen?.classList.add('kp-screen-enter');
  const clear = () => screen?.classList.remove('kp-screen-enter');
  screen?.addEventListener('animationend', clear, { once: true });
  setTimeout(clear, 240);
  showHeldStudy(held);
}

/**
 * At phone width, with the grade pads pinned,
 * a passage that would push the word and its definition under the pads becomes its own window: its
 * height is what the room above them leaves (never under WINDOW_LINES lines), and it scrolls inside
 * the card. The passage keeps the previous reading offset, then takes the least inner scroll
 * that shows its target sentence. The page seats that window below the chrome before the held
 * front fades. A fold row the pads would cut is lifted wholly above them.
 * When no window fits (a very short screen) the page keeps its place and settleBack scrolls it as before.
 */
/** A fitted reading window sits directly under the fixed chrome, so the card's chip row
 * (level, kind and Full/Focus) moves below it; an unwindowed passage keeps the row above. */
/** Q · the last part of the answer that says something (its word, definition, note): the parts before its folds, whose
 * rows are doors. A leech's ladder is controls, not the answer: it may wait below the pads (the first screen keeps the
 * word and its definition without a scroll, CARD_CONTRACT_V2 §4) */
function answerSaid(def) {
  const parts = [...(def.parentElement?.children || [])].filter((n) => !n.classList.contains('kp-folds') && !n.classList.contains('kp-ladder') && n.getClientRects().length);
  return parts[parts.length - 1] || def;
}
function placeWindowControls(face, passage, windowed) {
  face.toggleAttribute('data-window-controls', !!windowed);
  const chips = face.querySelector('.kp-chips');
  if (!chips || (windowed ? passage.nextElementSibling : passage.previousElementSibling) === chips) return;
  const held = chips.contains(document.activeElement) ? document.activeElement : null;
  if (windowed) passage.after(chips);
  else passage.before(chips);
  held?.focus({ preventScroll: true });
}
const WINDOW_LINES = 3;
/** Q · the rows of the answer's folds the pads may never cut: each fold's summary, and a row of the folds that is not a
 * fold (the see-also line of grammar links, which the pads cut in the MCD deck) */
const FOLD_ROWS = '.kp-folds > details > summary, .kp-folds > :not(details)';
const WINDOW_REACH = 12;
function windowPassage(from, page = from) {
  const face = ctx.root.querySelector('#kp-card');
  const passage = face?.querySelector('.kp-sentence');
  const def = face?.querySelector('.kp-answer > .kp-def');
  const bar = ctx.root.querySelector('.kp-grades');
  if (!passage || !def || !bar || ui.screen !== 'study') return;
  if (getComputedStyle(bar).position !== 'fixed') {
    // A window fitted in portrait no longer constrains a tablet or desktop card.
    passage.classList.remove('kp-window');
    passage.style.removeProperty('--kp-window-h');
    placeWindowControls(face, passage, false);
    return;
  }
  passage.classList.remove('kp-window');
  passage.style.removeProperty('--kp-window-h');
  window.scrollTo({ top: 0, behavior: 'instant' });
  const tf = getComputedStyle(def.parentElement).transform;
  const lift = tf && tf !== 'none' ? new DOMMatrixReadOnly(tf).m42 : 0; // kp-rise: measure where it lands
  const barTop = Math.min(innerHeight, bar.getBoundingClientRect().top);
  placeWindowControls(face, passage, true);
  const box = passage.getBoundingClientRect();
  const line = parseFloat(getComputedStyle(passage).lineHeight) || 48;
  // The window seats directly under the chrome; the chip row, word and definition are budgeted below it.
  const seat = box.top - WINDOW_REACH - topInset() - SETTLE_GAP;
  // Q · nothing he must read sits under the pads (Grok's walk: the answer's note went grey under them): the window makes
  // room for the whole of what the answer says (its word, definition, note: every part before its folds), and only when
  // that would leave the passage fewer than WINDOW_LINES lines, for the definition, as before
  const overFor = (n) => n.getBoundingClientRect().bottom - lift - seat - (barTop - SETTLE_GAP);
  let over = overFor(def);
  const said = answerSaid(def);
  if (said !== def && box.height - overFor(said) >= WINDOW_LINES * line) over = Math.max(over, overFor(said));
  for (const s of face.querySelectorAll(FOLD_ROWS)) {
    const r = s.getBoundingClientRect();
    const [top, bottom] = [r.top - lift - seat - over, r.bottom - lift - seat - over];
    if (!(top < barTop && bottom > barTop)) continue;
    over += bottom - barTop + 1;
    break;
  }
  if (over < 1 || box.height - over < WINDOW_LINES * line) {
    placeWindowControls(face, passage, false);
    window.scrollTo({ top: page, behavior: 'instant' });
    return;
  }
  passage.style.setProperty('--kp-window-h', `${Math.floor(box.height - over) + WINDOW_REACH}px`); // + the reach it keeps above its first line (player.css)
  passage.classList.add('kp-window');
  passage.scrollTop = from;
  // the target sentence in the window by the least scroll; a sentence taller than the window shows its marked word
  const focus = passage.querySelector('.kp-s[data-focus]');
  const mark = passage.querySelector('.kp-target, .kp-blank');
  const view = passage.getBoundingClientRect();
  const span = (n) => {
    const r = n.getBoundingClientRect();
    return [r.top - view.top + passage.scrollTop, r.bottom - view.top + passage.scrollTop];
  };
  const h = passage.clientHeight;
  let want = passage.scrollTop;
  let [a, b] = focus ? span(focus) : mark ? span(mark) : [want, want];
  if (b - a > h && mark) [a, b] = span(mark);
  if (b - a > h) want = (a + b) / 2 - h / 2;
  else if (a < want) want = a;
  else if (b > want + h) want = b - h;
  want = Math.max(0, Math.min(passage.scrollHeight - h, Math.round(want)));
  const edges = watchWindowEdges(passage, face);
  if (Math.abs(want - passage.scrollTop) >= 1) passage.scrollTo({ top: want, behavior: 'instant' });
  seatWindowRow(passage, mark);
  edges();
  // Put a long reading window at the top of the reading area. Its clipped
  // earlier lines then stay behind the chrome, rather than under card controls.
  if (seat > 0) window.scrollTo({ top: window.scrollY + seat, behavior: 'instant' });
}

// Keep the sentence at the learner's reading position when the columns reflow.
// These seats belong to DOM passages and disappear with the card.
const studySeats = new WeakMap();
function fitStudyLayout(passage) {
  const face = passage.parentElement;
  const split = getComputedStyle(face).getPropertyValue('--kp-split').trim() === '1';
  if (split) {
    watchWindowEdges(passage, face);
    watchWindowEdges(face.querySelector('.kp-answer'), face);
  }
  let seat = studySeats.get(passage);
  if (!seat) {
    seat = { width: innerWidth, split, sentence: null, fraction: 0 };
    studySeats.set(passage, seat);
    passage.addEventListener('scroll', () => {
      // Resizing may clamp the old offset before the observer runs.
      if (innerWidth !== seat.width || passage.scrollTop === seat.restoredTo || passage.scrollHeight <= passage.clientHeight) return;
      seat.restoredTo = null;
      const top = passage.getBoundingClientRect().top;
      for (const sentence of passage.querySelectorAll('.kp-s')) {
        const row = sentence.getBoundingClientRect();
        if (!row.height || row.bottom <= top) continue;
        seat.sentence = sentence;
        seat.fraction = Math.max(0, (top - row.top) / row.height);
        break;
      }
    }, { passive: true });
    return;
  }
  if (seat.width === innerWidth && seat.split === split) return;
  seat.width = innerWidth;
  seat.split = split;
  if (externalSheet() || ctx.host?.slipOpen?.() || ui.pop) return;
  fitBar();
  fitClamps(face);
  windowPassage(passage.scrollTop, window.scrollY);
  settleBack();
  if (seat.sentence && (split || passage.classList.contains('kp-window'))) {
    const row = seat.sentence.getBoundingClientRect();
    passage.scrollTop += row.top - passage.getBoundingClientRect().top + seat.fraction * row.height;
  }
  seat.restoredTo = passage.scrollTop;
}

/** Initial window fitting must leave a whole first row's 44px reach inside the
 * clip. Take the nearer inner seat: show that row wholly, or scroll its reach
 * wholly above the window, while keeping the marked word in view. Restoration
 * of a learner's saved reading offset does not run this initial fitting step. */
function seatWindowRow(passage, mark) {
  const view = passage.getBoundingClientRect();
  const rows = [...passage.querySelectorAll('.kp-tok, ruby')]
    .filter(n => !n.matches('ruby') || !n.closest('.kp-tok'))
    .flatMap(n => [...n.getClientRects()])
    .filter(r => r.width && r.height && r.bottom > view.top && r.top < view.bottom)
    .sort((a, b) => a.top - b.top);
  const first = rows[0];
  if (!first) return;
  const center = (first.top + first.bottom) / 2;
  const reach = 22;
  if (center - reach >= view.top) return;
  const prior = passage.scrollTop;
  const target = mark?.getBoundingClientRect();
  const max = passage.scrollHeight - passage.clientHeight;
  const shifts = [Math.floor(center - view.top - reach), Math.ceil(center - view.top + reach)]
    .sort((a, b) => Math.abs(a) - Math.abs(b));
  for (const shift of shifts) {
    if (prior + shift < 0 || prior + shift > max) continue;
    if (target && (target.top - shift < view.top || target.bottom - shift > view.bottom)) continue;
    passage.scrollTo({ top: prior + shift, behavior: 'instant' });
    break;
  }
}

function watchWindowEdges(passage, face) {
  const edges = () => {
    const up = passage.scrollTop > 1;
    const down = passage.scrollTop + passage.clientHeight < passage.scrollHeight - 1;
    if (up || down) passage.dataset.edge = up && down ? 'both' : up ? 'above' : 'below';
    else delete passage.dataset.edge;
  };
  if (!passage.kpEdges) {
    passage.addEventListener('scroll', edges, { passive: true });
    face.addEventListener('click', () => requestAnimationFrame(edges));
    passage.kpEdges = true;
  }
  edges();
  return edges;
}

const SETTLE_GAP = 16;
/**
 * After the reveal, at phone width (STANDARD A38, A39): the target sentence, the word and its
 * definition in view between the host's pinned header and the pinned grade bar, by the least
 * scroll that does it (up when the learner had scrolled past the target sentence, down when the
 * answer is under the bar); when all three cannot fit, the word and its definition win. Then no
 * fold row is left cut by the bar: the least further whole-pixel move that leaves every row wholly
 * in view or wholly under the bar while keeping the rest in view. Nothing moves when it fits.
 */
function settleBack() {
  const face = ctx.root.querySelector('#kp-card');
  const answer = face?.querySelector('.kp-answer');
  const def = answer?.querySelector(':scope > .kp-def');
  if (!def || ui.screen !== 'study') return;
  const folds = face.querySelector('.kp-folds');
  // Recalculate the extra seating gap after a viewport, font or fold change.
  folds?.style.removeProperty('margin-top');
  if (getComputedStyle(face).getPropertyValue('--kp-split').trim() === '1') {
    const passage = face.querySelector('.kp-sentence');
    const mark = passage?.querySelector('.kp-target, .kp-blank');
    if (mark) {
      const view = passage.getBoundingClientRect();
      const word = mark.getBoundingClientRect();
      if (word.top < view.top || word.bottom > view.bottom) passage.scrollTop += word.top - view.top - (view.height - word.height) / 2;
    }
    return;
  }
  const bar = ctx.root.querySelector('.kp-grades');
  const barTop = bar ? Math.min(innerHeight, bar.getBoundingClientRect().top) : innerHeight;
  const bottomLimit = barTop - SETTLE_GAP;
  const inset = topInset();
  const topLimit = inset + SETTLE_GAP;
  // the answer may still be rising into place (kp-rise, translateY 6px → 0): measure where it lands
  const t = getComputedStyle(answer).transform;
  const lift = t && t !== 'none' ? new DOMMatrixReadOnly(t).m42 : 0;
  // windowPassage already keeps the target inside its reading window. Protect
  // that sentence (or its marked word if too tall), so clearing a fold row does
  // not pull clipped, earlier text back down beneath the card controls.
  const windowed = face.querySelector('.kp-sentence.kp-window');
  const marked = face.querySelector('.kp-target');
  let target = face.querySelector('.kp-s[data-focus]') || marked || face.querySelector('.kp-sentence');
  if (windowed && target.getBoundingClientRect().height > windowed.clientHeight) target = marked || windowed;
  const toggle = windowed && face.querySelector('.kp-zoom');
  const top = Math.min(target.getBoundingClientRect().top, toggle ? toggle.getBoundingClientRect().top : Infinity);
  // Q · the whole of what the answer says (its word, definition and note) stays above the pads. Hfix-1B (G-10, Grok's
  // 320×568 walk: the note ran under the pads): when it does not fit beside the target, the answer comes first and the
  // passage gives way above it (it scrolls up under the header, where it is read again by scrolling); only an answer taller
  // than the whole room keeps its word in view and lets its end go
  const said = answerSaid(def).getBoundingClientRect().bottom - lift;
  const word = answer.getBoundingClientRect().top - lift;
  const bottom = said;
  let dy = 0;
  if (bottom - top <= bottomLimit - topLimit) {
    if (top < topLimit) dy = top - topLimit;
    else if (bottom > bottomLimit) dy = bottom - bottomLimit;
  } else dy = Math.min(bottom - bottomLimit, word - topLimit);
  const room = { up: -window.scrollY, down: document.documentElement.scrollHeight - innerHeight - window.scrollY };
  dy = Math.max(room.up, Math.min(room.down, dy));
  // then no fold row cut by the bar (backFits: none crosses its top edge by more than half a pixel on
  // both sides). The scroll lands on a whole pixel while the rows and the bar sit on fractions of one,
  // so the plan is made in whole-pixel moves: a row seated against the bar here is seated there
  const whole = (d) => Math.round(window.scrollY + d) - window.scrollY;
  dy = Math.abs(dy) < 1 ? 0 : whole(dy); // under a pixel off is at rest
  const rows = [...face.querySelectorAll(FOLD_ROWS)].map((s) => {
    const r = s.getBoundingClientRect();
    return [r.top - lift, r.bottom - lift];
  });
  // The grade bar's leading padding is clear glass: a hidden row starts at the opaque dock,
  // not at the element's top. A visible row keeps the same reading clearance as the answer.
  const dockTop = barTop + Math.max(0, (parseFloat(getComputedStyle(bar).paddingTop) || 0) - 1);
  const clear = (d) => rows.every(([rTop, rBottom]) => rBottom - d <= bottomLimit + 0.5 || rTop - d >= dockTop - 0.5);
  if (!clear(dy)) {
    // the least further move (down first) that clears every row, keeping the target sentence below the
    // top when it scrolls down and the definition above the bar when it scrolls up; none in a row's
    // height: leave it
    const reach = Math.ceil(Math.max(...rows.map(([rTop, rBottom]) => rBottom - rTop))) + 2;
    const fits = (d) =>
      d <= room.down && d >= room.up && (d > dy ? top - d >= topLimit : bottom - d <= bottomLimit) && clear(d);
    for (let k = 1; k <= reach; k++) {
      const d = [dy + k, dy - k].find(fits);
      if (d === undefined) continue;
      dy = d;
      break;
    }
  }
  // Fit the header and fold edges together. On a short screen the passage may be too
  // short to become an inner window, so moving only an inner scroll cannot seat its line.
  // Include text-node ink and ruby, rather than only token element boxes.
  const passage = face.querySelector('.kp-sentence');
  const ink = [];
  const walker = document.createTreeWalker(passage, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.textContent.trim() || node.parentElement.closest('rp')) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) if (rect.width && rect.height) ink.push([rect.top, rect.bottom]);
  }
  // A reading and its base are one piece of ink: the header cannot sit in the
  // whitespace between them and make a visible word lose only its reading.
  for (const ruby of passage.querySelectorAll('ruby')) {
    const boxes = [...ruby.getClientRects(), ...[...ruby.querySelectorAll('rt')].flatMap(rt => [...rt.getClientRects()])].filter(r => r.width && r.height);
    if (boxes.length) ink.push([Math.min(...boxes.map(r => r.top)), Math.max(...boxes.map(r => r.bottom))]);
  }
  const view = passage.getBoundingClientRect();
  const clearHeader = (d) => ink.every(([a, b]) => b <= view.top || a >= view.bottom || !(a - d < inset - 0.5 && b - d > inset + 0.5));
  const keepTarget = bottom - top <= bottomLimit - topLimit;
  const fitsEdges = (d) => (!keepTarget || top - d >= topLimit - 0.5) && d >= room.up && d <= room.down && word - d >= topLimit - 0.5 && bottom - d <= bottomLimit + 0.5 && clear(d) && clearHeader(d);
  if (!fitsEdges(dy)) {
    // A whole line plus a whole fold can move past an edge; bound the search by the
    // available reading area, and choose the least page movement that clears both.
    const reach = Math.ceil(bottomLimit - topLimit);
    const findSeat = () => {
      for (let k = 0; k <= reach; k++) {
        const d = [whole(dy + k), whole(dy - k)].find(fitsEdges);
        if (d !== undefined) return d;
      }
    };
    let seat = findSeat();
    if (seat === undefined && folds && rows.length && bottom - word <= bottomLimit - topLimit + 1) {
      // If every normal-gap seat would cut ink or a fold, make room below the
      // answer for one whole line plus the dock's clear band. Short cards whose
      // folds already fit keep their normal spacing (including unmatched MCD).
      const line = Math.max(1, ...ink.map(([a, b]) => b - a));
      const extra = Math.ceil(Math.max(0, dockTop - (rows[0][0] - dy)) + line + 1);
      folds.style.marginTop = `${(parseFloat(getComputedStyle(folds).marginTop) || 0) + extra}px`;
      rows.splice(0, rows.length, ...[...face.querySelectorAll(FOLD_ROWS)].map(node => {
        const r = node.getBoundingClientRect(); return [r.top - lift, r.bottom - lift];
      }));
      room.down = document.documentElement.scrollHeight - innerHeight - window.scrollY;
      seat = findSeat();
      if (seat === undefined) folds.style.removeProperty('margin-top');
    }
    if (seat !== undefined) dy = seat;
  }
  if (dy) window.scrollTo({ top: window.scrollY + dy, behavior: 'instant' });
  if (windowed) seatUnderHeader(windowed, marked);
}

/** A long answer can carry the page past the window's seat, so the window's first lines run under the pinned header
 * (WebKit, whose answer sets taller, lands there). A line at the header's edge is then wholly under it or wholly
 * below it, its readings included (F, one ruby: a reading is the line's own ink, never half of one left under the
 * bar): the passage moves by the least whole pixels that does it, the marked word kept in view. */
function seatUnderHeader(passage, mark) {
  const view = passage.getBoundingClientRect();
  const clip = topInset();
  if (clip <= view.top + 0.5) return;
  const lines = new Map();
  for (const n of passage.querySelectorAll('.kp-tok, ruby')) {
    if (n.matches('ruby') && n.closest('.kp-tok')) continue;
    for (const r of n.getClientRects()) {
      if (!r.width || !r.height) continue;
      const key = Math.round(r.bottom);
      const line = lines.get(key) || { top: r.top, bottom: r.bottom, base: r.top };
      line.top = Math.min(line.top, r.top); line.base = Math.min(line.base, r.top); line.bottom = Math.max(line.bottom, r.bottom);
      lines.set(key, line);
    }
  }
  // a reading belongs to the line its word sits on (WebKit seats an rt's box a little into its word's own box)
  for (const rt of passage.querySelectorAll('rt')) {
    const word = [...rt.parentElement.childNodes].find((c) => c.nodeType === 3 && c.textContent.trim());
    if (!word) continue;
    const range = document.createRange();
    range.selectNodeContents(word);
    const b = [...range.getClientRects()].find((r) => r.width);
    const line = b && [...lines.values()].find((l) => Math.abs(l.bottom - b.bottom) <= 2);
    if (!line) continue;
    for (const r of rt.getClientRects()) if (r.width && r.height) line.top = Math.min(line.top, r.top);
  }
  const cut = [...lines.values()].find((l) => l.top < clip - 0.5 && l.bottom > clip + 0.5);
  if (!cut) return;
  const target = mark?.getBoundingClientRect();
  const max = passage.scrollHeight - passage.clientHeight;
  const prior = passage.scrollTop;
  const shifts = [Math.floor(cut.top - clip), Math.ceil(cut.bottom - clip)].sort((a, b) => Math.abs(a) - Math.abs(b));
  for (const shift of shifts) {
    if (prior + shift < 0 || prior + shift > max) continue;
    if (target && (target.top - shift < clip || target.bottom - shift > view.bottom)) continue;
    passage.scrollTo({ top: prior + shift, behavior: 'instant' });
    break;
  }
}
/** the height of a header the host pins over the top of the page (the corridor's chrome); with
 * none, the study top bar pins itself (player.css, data-host none): where it rests once stuck */
function topInset() {
  let n = document.elementFromPoint(innerWidth / 2, 1);
  while (n && n !== document.body && !ctx.root.contains(n)) {
    const pos = getComputedStyle(n).position;
    if (pos === 'fixed' || pos === 'sticky') return Math.max(0, n.getBoundingClientRect().bottom);
    n = n.parentElement;
  }
  const own = ctx.root.querySelector('.kp-top-study');
  const cs = own && getComputedStyle(own);
  return cs?.position === 'sticky' ? (parseFloat(cs.top) || 0) + own.offsetHeight : 0;
}

/**
 * The reveal keeps the card node (no rebuild of the screen): the passage gains its readings,
 * the answer comes in under it, and 答えを見る becomes the grade bar. Only opacity and
 * transform animate (aesthetics.md §5); reduced motion keeps only a short opacity crossfade. False when the
 * card on screen is not the one to reveal (the caller repaints).
 */
function revealInPlace() {
  const id = ui.queue[ui.pos];
  const face = ctx.root.querySelector('#kp-card');
  if (!id || !face || face.dataset.card !== id || cardMode() === 'choice') return false;
  const { card, word } = ctx.index.cards.get(id);
  const box = face.closest('.kp-study');
  const passage = !!card.type;
  if (passage) {
    const zoom = zoomFor();
    face.dataset.zoom = zoom;
    // on the eyebrow's own row, which the front already sized for it: the card does not grow or shift
    const chips = face.querySelector('.kp-chips');
    (chips.querySelector('.kp-eyebrow') || chips).append(zoomToggle(zoom));
  }
  if (ctx.focusRoom) {
    const chips = face.querySelector('.kp-chips');
    (chips.querySelector('.kp-eyebrow') || chips).append(readingsToggle());
  }
  const sentence = sentenceNodes(card, { split: passage, clamp: passage, taps: backTaps(card, word) });
  face.querySelector('.kp-sentence').replaceWith(sentence);
  for (const n of face.querySelectorAll('.kp-taphint, .kp-rhint')) n.remove();
  face.removeEventListener('click', reveal);
  const { nodes, answer } = backParts(card, word);
  face.append(...nodes);
  sentence.classList.add('kp-enter');
  answer.classList.add('kp-enter');
  if (motionOk()) polish(face, sentence);
  box.querySelector('#kp-reveal')?.replaceWith(gradeBar(id));
  box.classList.add('has-bar');
  attachSwipe(face);
  fitBar();
  fitClamps(face);
  return true;
}

/**
 * 研ぎ出し (togidashi): one polish band crosses the card, and each reading surfaces as the band
 * passes over it: its delay follows its place, left to right and line by line, so the readings
 * appear in the band's wake. Transform and opacity only, and inside the reveal's 180 ms budget
 * (band 180 ms; each reading 120 ms after at most 60 ms). Never called under reduced motion.
 */
function polish(face, sentence) {
  const band = el('i', 'kp-polish');
  band.setAttribute('aria-hidden', 'true');
  face.append(band);
  const drop = () => band.remove();
  band.addEventListener('animationend', drop, { once: true });
  setTimeout(drop, 400);
  const box = sentence.getBoundingClientRect();
  if (!box.width) return;
  const view = Math.max(1, Math.min(box.height, innerHeight));
  for (const rt of sentence.querySelectorAll('rt')) {
    const r = rt.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (r.left - box.left) / box.width));
    const y = Math.min(1, Math.max(0, (r.top - box.top) / view));
    rt.style.setProperty('--kp-rt-delay', `${Math.round(x * 36 + y * 24)}ms`);
  }
}

/** the rule under the grade bar is shown once: answering the card it sat under retires it.
 * Not stored (storage full) only means it shows again. */
function retireRule() {
  if (ctx.prefs.againCoachSeen) return;
  const prefs = { ...ctx.prefs, againCoachSeen: true };
  if (storePrefs(prefs)) ctx.prefs = prefs;
}

async function commit(rating) {
  const id = ui.queue[ui.pos];
  if (!id || !ctx || !ctx.root?.isConnected || ui.committing === ctx) return;
  const owner = ctx, request = mountRequest, queue = ui.queue, pos = ui.pos, shown = ui.shown;
  const schedule = owner.scheduler;
  const current = () => ctx === owner && mountRequest === request && owner.root.isConnected &&
    ui.screen === 'study' && ui.queue === queue && ui.pos === pos && ui.queue[pos] === id && ui.shown === shown;
  const sitting = sittingNow();
  const indexed = owner.index.cards.get(id);
  ui.committing = owner;
  let graded;
  try {
    // graded on the ledger as it is now, and only if the card is still the one put on screen and may be answered now
    // (srs-core's gate): a card another window has answered, or one a stale queue still held, is never graded early.
    // A word card's grade runs under the shared answer admission (one Web Lock, a re-check of today's answered words,
    // its mark reserved before the write); a 字 card's does not (it never rests)
    graded = await admitDeckGrade({
      locks: globalThis.navigator?.locks || null,
      storage: owner.storage,
      deckId: owner.deck.id,
      id,
      word: indexed?.word,
      card: indexed?.card,
      write: change => current() ? writeLedger(change) : { refused: true },
      change: (fresh, now) => {
        const stored = fresh.cards[id] ?? null;
        if (isSuspended(fresh, id) || JSON.stringify(stored) !== shown || !servable(stored, now, { learnAhead: true })) return null;
        return grade(fsrsApi, schedule, fresh, id, rating, now);
      },
    });
  } finally {
    if (ui.committing === owner) ui.committing = null;
  }
  if (!current()) return;
  const { result, r } = graded;
  if (result === 'refused' || result === 'answered-elsewhere') {
    dropFromQueue(id);
    settle();
    resetCard();
    ui.toast = ELSEWHERE;
    paintResponse({ front: true });
    return;
  }
  if (result === 'no-shared-admission' || result === 'mark-unavailable') {
    // practice continues: the card stays, and one plain line says the answer did not change its schedule
    ui.toast = refusalWords(result, 'ja');
    paint();
    return;
  }
  if (result === 'failed') {
    // not stored: the same card stays, ready to answer again
    saveFailed();
    return;
  }
  askToKeepStorage();
  retireRule();
  ui.toast = '';
  ui.undo = { change: changeOf(r.before, r.state), sitting };
  ui.done++;
  if (rating >= RATINGS.hard) ui.right++;
  const answered = indexed?.word;
  // the close counts these: the word, where the card was in its schedule before this answer, and whether it came early
  if (answered) ui.log.push({ term: answered.term, ok: rating >= RATINGS.hard, word: answered.id, before: r.before.cards[id]?.state ?? null, rating, early: ui.early });
  ui.pass = passAfter(ui.pass, id, rating);
  next(rating >= RATINGS.hard ? 'good' : 'again');
}

/**
 * Ask the browser once, after the first saved grade, to keep this site's
 * storage (Safari may otherwise clear it after days without a visit). A refusal
 * changes nothing; 設定 › バックアップ shows the answer.
 */
let storageAsked = false;
function askToKeepStorage() {
  if (storageAsked) return;
  storageAsked = true;
  try {
    navigator.storage?.persist?.()?.catch?.(() => {});
  } catch {
    /* not offered here */
  }
}

/** 4択, a right answer: 「正解」 shows for this long, then the next card comes by itself. */
const RIGHT_SHOWN_MS = 600;
/** Nothing to press after a right answer. A learner who touches the answer in that moment (a word, a fold, the page) is
 * reading it: it stays, and 次へ is there. A wrong answer always stays until 次へ. */
function leaveSoon() {
  const owner = ctx, queue = ui.queue, pos = ui.pos, box = ctx.root.querySelector('.kp-study');
  if (!box) return;
  const timer = setTimeout(() => {
    stop();
    if (ctx !== owner || ui.screen !== 'study' || ui.queue !== queue || ui.pos !== pos || !ui.revealed || !box.isConnected) return;
    next('good');
  }, RIGHT_SHOWN_MS);
  const stop = () => {
    clearTimeout(timer);
    for (const type of ['pointerdown', 'keydown', 'wheel']) window.removeEventListener(type, stop, true);
  };
  for (const type of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(type, stop, { capture: true, passive: true });
}

/** the next card. dir ('good' | 'again'): the answered card slides out that way while the
 * next one settles in (an opacity crossfade with reduced motion) */
function next(dir) {
  const id = ui.queue[ui.pos];
  const held = !motionOk() ? holdStudy(ctx.root.querySelector('.kp-study')) : null;
  ui.pos++;
  // the next card by srs-core's rule: a learning step comes back when it is due, never a few cards later
  settle();
  resetCard();
  const ghost = dir && motionOk() ? ghostOf(ctx.root.querySelector('#kp-card'), dir) : null;
  paint();
  // the sitting is over: the close opens at its top, not where the last card's back was scrolled;
  // the next front opens at its card's top (or with its marked word above the docked reveal)
  if (ctx.root.querySelector('.kp-done')) window.scrollTo(0, 0);
  else frameFront();
  arrive(ghost, dir);
  showHeldStudy(held);
}

/** a copy of the answered card, inert and without ids, to slide out over the next one */
function ghostOf(face, dir) {
  if (!face) return null;
  const rect = face.getBoundingClientRect();
  const node = face.cloneNode(true);
  stripCloneIdentity(node);
  // a still copy: nothing inside it fades in again while it leaves
  node.classList.remove('kp-arrive');
  for (const moving of node.querySelectorAll('.kp-enter, .kp-arrive')) moving.classList.remove('kp-enter', 'kp-arrive');
  node.classList.add('kp-ghost', `kp-out-${dir}`);
  node.style.transform = '';
  node.setAttribute('aria-hidden', 'true');
  node.inert = true;
  return { node, rect };
}
let arrivalSerial = 0;
function arrive(ghost, dir) {
  const box = ctx.root.querySelector('.kp-study');
  if (!box) return; // the done screen
  if (dir) box.dataset.advance = dir;
  const card = box.querySelector('#kp-card');
  if (card) {
    // the arrival's class leaves with its own animation (or, bounded, its computed length), never a later card's:
    // each paint builds a new card, and a reveal that keeps this one cancels the wait
    card.classList.add('kp-arrive');
    const arrival = ++arrivalSerial;
    const settle = () => { if (card.dataset.arrival === String(arrival)) { card.classList.remove('kp-arrive'); delete card.dataset.arrival; } };
    card.dataset.arrival = String(arrival);
    card.addEventListener('animationend', (e) => { if (e.target === card) settle(); });
    const cs = getComputedStyle(card);
    const ms = (v) => (String(v).trim().endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000) || 0;
    setTimeout(settle, ms(cs.animationDuration) + ms(cs.animationDelay) + 60);
  }
  if (!motionOk()) return;
  // もう一度: one brief 朱 slash across the screen as the answered card leaves (inert, removed after)
  if (dir === 'again') {
    const slash = el('i', 'kp-slash');
    slash.setAttribute('aria-hidden', 'true');
    box.append(slash);
    const gone = () => slash.remove();
    slash.addEventListener('animationend', gone, { once: true });
    setTimeout(gone, 400);
  }
  if (!ghost) return;
  const at = box.getBoundingClientRect();
  Object.assign(ghost.node.style, { top: `${ghost.rect.top - at.top}px`, left: `${ghost.rect.left - at.left}px`, width: `${ghost.rect.width}px`, height: `${ghost.rect.height}px` });
  box.append(ghost.node);
  const drop = () => ghost.node.remove();
  // its own leave ends it (an animation that ends inside the copy does not), or, bounded, 400 ms
  ghost.node.addEventListener('animationend', (e) => { if (e.target === ghost.node) drop(); });
  setTimeout(drop, 400);
}

function undo() {
  if (!ui.undo) return;
  // only what the answer or repair touched goes back: another window's grades and the words looked up since stay
  const { change, sitting } = ui.undo;
  const r = writeLedger((fresh) => undoChange(fresh, change));
  if (r.failed) return saveFailed();
  ui.undo = null;
  if (r.refused) {
    ui.toast = UNDO_STALE;
    paint();
    return;
  }
  ui.toast = '';
  ui.queue = sitting.queue;
  ui.pos = sitting.pos;
  ui.done = sitting.done;
  ui.right = sitting.right;
  ui.log = sitting.log || [];
  ui.ahead = sitting.ahead;
  ui.pass = sitting.pass ?? null;
  ui.passFrom = sitting.passFrom ?? 0;
  ui.early = sitting.early;
  ui.pause = null;
  ui.shown = JSON.stringify(ctx.state.cards[ui.queue[ui.pos]] ?? null);
  resetCard();
  ui.revealed = cardMode() !== 'choice';
  ui.seen = !!ctx.state.cards[ui.queue[ui.pos]];
  paint();
  if (ui.revealed) settleBack();
}

/**
 * Swipe right = 正解 (Good), left = もう一度 (Again). Only the finger that started the
 * swipe counts; it must travel more than 90px and at least twice as far
 * sideways as up or down, and be lifted (pointerup). A cancelled gesture (the
 * page scrolled, the system took the touch) only puts the card back.
 */
function attachSwipe(face) {
  let x0 = null;
  let y0 = 0;
  let pid = null;
  let dx = 0;
  let dy = 0;
  const reset = () => {
    x0 = null;
    pid = null;
    face.style.transform = '';
    face.dataset.swipe = '';
  };
  face.addEventListener('pointerdown', (e) => {
    if ((x0 !== null && e.pointerId !== pid) || e.target.closest?.('button, a, summary, input, textarea')) return;
    pid = e.pointerId;
    x0 = e.clientX;
    y0 = e.clientY;
    dx = 0;
    dy = 0;
  });
  face.addEventListener('pointermove', (e) => {
    if (x0 === null || e.pointerId !== pid) return;
    dx = e.clientX - x0;
    dy = e.clientY - y0;
    // captured once the finger travels, not on the press: a tap on a word of the back stays a
    // click on that word (STANDARD A44), and a release outside the card still ends the swipe here
    if (Math.hypot(dx, dy) > 8 && !face.hasPointerCapture?.(pid)) {
      try {
        face.setPointerCapture(pid);
      } catch {
        /* a pointer the browser no longer tracks */
      }
    }
    const sideways = Math.abs(dx) > 2 * Math.abs(dy);
    // reduced motion: the card stays put, only its edge says which way (the buttons do the work)
    face.style.transform = sideways && motionOk() ? `translateX(${dx}px) rotate(${dx / 40}deg)` : '';
    face.dataset.swipe = !sideways ? '' : dx > 40 ? 'good' : dx < -40 ? 'again' : '';
  });
  face.addEventListener('pointerup', (e) => {
    if (x0 === null || e.pointerId !== pid) return;
    const swiped = Math.abs(dx) > 90 && Math.abs(dx) > 2 * Math.abs(dy);
    const right = dx > 0;
    reset();
    if (!swiped) return;
    if (cardMode() === 'choice') next(right ? 'good' : 'again');
    else commit(right ? RATINGS.good : RATINGS.again);
  });
  face.addEventListener('pointercancel', (e) => {
    if (x0 === null || e.pointerId !== pid) return;
    reset();
  });
}

/**
 * The session close: the surface is clear. The words of this sitting rise off the card table (the ones answered
 * もう一度 in 朱), then what the sitting did in one or two sentences counted from its own answers (srs-core
 * closeLines: new words, reviews, answers, the learning-step returns and how many came early, the words that
 * needed Again), the tally (recalled, again, time) and the recall rate. While cards are still in a learning step
 * it offers the one honest choice (lead's ruling 10-19): review them now, early (within the learn-ahead limit), or
 * they wait. Then one door forward and back to the deck.
 */
let pauseTimer = null;
function doneScreen() {
  clearTimeout(pauseTimer);
  const box = el('section', 'kp-done');
  box.append(topBar(t("おつかれさま")));
  box.append(el('h2', 'kp-done-title', t("机の上は、空になった。", "The surface is clear.")));
  const missed = new Set(ui.log.filter((x) => !x.ok).map((x) => x.term));
  const words = [...new Set(ui.log.map((x) => x.term))].slice(0, ctx.focusRoom ? 24 : 12);
  if (words.length) {
    const rise = el('div', 'kp-rise');
    rise.setAttribute('aria-hidden', 'true');
    words.forEach((w, i) => {
      const n = el('span', `kp-rise-w${missed.has(w) ? ' is-again' : ''}`, w);
      n.lang = 'ja';
      n.dataset.uiContent = 'learning';
      n.style.setProperty('--i', String(i));
      rise.append(n);
    });
    box.append(rise);
  }
  const now = new Date();
  const lang = ctx.english === false ? 'ja' : 'en';
  const graded = ui.log.filter((x) => !x.practice);
  const tally = sittingTally(graded.map((x) => ({ word: x.word ?? x.term, before: x.before ?? null, rating: x.rating ?? (x.ok ? RATINGS.good : RATINGS.again), early: !!x.early })), { startedAt: ui.started || null, now });
  const pct = ui.done ? Math.round((ui.right / ui.done) * 100) : 0;
  const secs = tally.seconds;
  const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  const cell = (label, value, cls) => el('div', `kp-tally-c ${cls}`, el('span', null, label), el('b', null, value));
  // what happened, only what is true: every number is a count of this sitting's answers
  if (ui.log.length) {
    const said = el('div', 'kp-done-said');
    if (graded.length) for (const line of closeLines(tally, lang)) said.append(el('p', 'kp-done-line', line));
    if (ui.practised.size) said.append(el('p', 'kp-done-line', t(PRACTICE_JA, PRACTICE_EN)));
    box.append(said);
  }
  if (!ctx.focusRoom) box.append(el('div', 'kp-tally', cell(t("思い出せた", "Recalled"), String(ui.right), 'kp-tally-kept'), cell(t("もう一度"), String(ui.done - ui.right), 'kp-tally-again'), cell(t("時間", "Time"), clock, 'kp-tally-time')));
  box.append(el('p', 'kp-done-rate', el('span', null, t("思い出せた割合")), el('b', null, `${pct}%`), el('span', null, `${t("回答")} ${ui.done}`)));
  if (ui.pause) {
    // cards still in a learning step: they come back when due; the learner may review them now, early, within the limit
    const said = pauseWords({ ...ui.pause, count: ui.pause.words }, lang, now);
    const line = el('p', 'kp-sub kp-pause', said.line);
    line.id = 'kp-pause';
    box.append(line);
    if (said.now) box.append(btn('kp-start kp-ahead', said.now, reviewAhead, { id: 'kp-ahead' }));
    // the line and its choice change when the next step falls due, or comes within the learn-ahead limit
    const turn = ui.pause.canEarly ? ui.pause.at : ui.pause.at - LEARN_AHEAD_MS;
    if (turn > now.getTime()) {
      pauseTimer = setTimeout(() => {
        if (ui.screen === 'study' && !ui.queue[ui.pos] && ctx?.root?.isConnected) {
          refreshPause();
          paint();
        }
      }, Math.min(2 ** 31 - 1, turn - now.getTime() + 50));
    }
  } else {
    const soon = learningSoon(ctx.deck, ctx.state, now, DAY, { skip: skipFor(ctx.prefs.mode) })[0];
    box.append(el('p', 'kp-sub', soon ? t(`次の復習は ${fmtWait(Math.max(0, soon.t - Date.now()))}後。`, `Next review in ${fmtWait(Math.max(0, soon.t - Date.now()))}.`) : t("今日の分は終わり。また明日。")));
  }
  if (ui.buried) box.append(el('p', 'kp-sub kp-buried', buriedWords(ui.buried, lang)));
  // one door forward: the host's reading for today, the words just met waiting in it
  const door = ctx.focusRoom ? safely(() => ctx.next?.() || null, null) : null;
  if (door) {
    const doorButton = btn('kp-start kp-door', [el('span', 'kp-door-l', door.label), el('span', 'kp-door-t', door.title)], () => door.open(), { id: 'kp-door' });
    doorButton.querySelector('.kp-door-t').lang = 'ja';
    box.append(doorButton);
  }
  box.append(btn(door || ui.pause?.canEarly ? 'kp-link kp-home-quiet' : 'kp-start', t("デッキに戻る"), () => go('home'), { id: 'kp-home' }));
  if (ui.undo) box.append(btn('kp-undo', t("ひとつ戻す"), undo, { id: 'kp-undo' }));
  return box;
}

function listScreen() {
  const box = el('section', 'kp-list');
  // opened from a card (the kanji family, 参照): ← goes back to that card, as it was
  box.append(
    topBar(t("語の一覧"), () => {
      const back = ui.from === 'study' && ui.queue[ui.pos] ? 'study' : 'home';
      ui.from = null;
      go(back);
    }),
  );
  const input = el('input', 'kp-search');
  input.type = 'search';
  input.id = 'kp-search';
  input.placeholder = t("検索 — 漢字・かな・英語");
  input.value = ui.q;
  box.append(input);
  const rows = el('div', 'kp-rows');
  box.append(rows);
  const draw = () => {
    rows.replaceChildren();
    const k = ui.q.trim().toLowerCase();
    for (const w of ctx.deck.words) {
      if (k && !`${w.term}${w.reading}${w.meaning}${w.defJa}`.toLowerCase().includes(k)) continue;
      const st = wordStatus(w, ctx.state);
      const [label, cls] = STATUS[st.key];
      const row = btn('kp-row', [
        el('span', 'kp-rw', el('b', null, w.term), el('small', null, w.reading)),
        el('span', 'kp-rm', w.meaning),
        el('span', 'kp-dots', w.cards.map((c) => el('i', ctx.state.cards[c.id]?.state === 2 ? 'on' : ctx.state.cards[c.id] ? 'half' : ''))),
        el('span', `kp-chip ${cls}`, t(label)),
      ], () => {
        ui.open = ui.open === w.id ? null : w.id;
        draw();
      }, { 'data-word': w.id, 'aria-expanded': String(ui.open === w.id) });
      if (ui.open === w.id) row.classList.add('is-open');
      rows.append(row);
      if (ui.open === w.id) {
        const det = el('div', 'kp-detail');
        det.append(el('p', 'kp-def', w.defJa));
        for (const c of w.cards) det.append(el('div', 'kp-ex', sentenceNodes(c, {}), ...(c.en ? [el('p', 'kp-en', c.en)] : [])));
        if (w.tip) det.append(el('p', 'kp-tip', w.tip));
        rows.append(det);
      }
    }
    if (!rows.childNodes.length) rows.append(el('p', 'kp-sub', t("該当する語はありません。")));
  };
  input.addEventListener('input', () => {
    ui.q = input.value;
    draw();
  });
  draw();
  return box;
}

function settingsScreen() {
  const box = el('section', 'kp-settings');
  box.append(topBar(t("設定"), () => go('home')));
  box.append(topicSettings());
  if (ctx.deck.method?.length) {
    const how = el('details', 'kp-method');
    how.id = 'kp-method';
    how.append(el('summary', null, t("このデッキのしくみ")));
    for (const line of ctx.deck.method) how.append(el('p', null, t(line)));
    box.append(how);
  }
  const seg = (title, key, options) => {
    const wrap = el('div', 'kp-field', el('h2', 'kp-h2', title));
    const row = el('div', 'kp-seg');
    row.setAttribute('role', 'radiogroup');
    row.setAttribute('aria-label', title);
    for (const [value, label] of options) {
      const on = ctx.prefs[key] === value;
      const b = btn(on ? 'is-on' : '', label, () => {
        savePrefs({ ...ctx.prefs, [key]: value });
      }, { 'data-pref': `${key}:${value}`, role: 'radio', 'aria-checked': String(on) });
      row.append(b);
    }
    wrap.append(row);
    return wrap;
  };
  box.append(seg(t("一日の新しいカード"), 'newPerDay', [[5, '5'], [10, '10'], [15, '15'], [20, '20'], [30, '30']]));
  const answering = seg(t("答え方"), 'mode', [['read', t("読んで思い出す")], ['self', t("穴埋め")], ['choice', t("4択")]]);
  if (ctx.prefs.mode === 'choice') answering.append(el('p', 'kp-sub', t(PRACTICE_JA, PRACTICE_EN)));
  box.append(answering);
  box.append(seg(t("英語の意味（答えの「英語」）"), 'gloss', [['tap', t("タップで開く")], ['show', t("いつも開いておく")]]));
  box.append(suspendedField());

  const ta = el('textarea', 'kp-backup');
  ta.id = 'kp-backup';
  ta.spellcheck = false;
  const msg = el('p', 'kp-sub');
  msg.id = 'kp-backup-msg';
  const taLabel = el('label', 'kp-sub', t("バックアップの文字列"));
  taLabel.htmlFor = 'kp-backup';
  const kept = el('p', 'kp-sub', t("端末の保存領域：不明"));
  kept.id = 'kp-persist';
  const earlier = el('div', 'kp-seg');
  earlier.id = 'kp-earlier';
  navigator.storage?.persisted?.().then(
    (yes) => (kept.textContent = t(`端末の保存領域：${yes ? '確保済み' : '未確保'}`, `Device storage: ${yes ? 'persistent' : 'not persistent'}`)),
    () => {},
  );
  box.append(
    el('div', 'kp-field', el('h2', 'kp-h2', t("バックアップ")), el('p', 'kp-sub', t("記録はこの端末だけに保存されます。コピーして保管し、別の端末で貼り付けて復元できます。")), kept, taLabel, ta,
      el('div', 'kp-seg',
        btn('', t("コピー"), () => {
          ta.value = JSON.stringify(ctx.state);
          ta.select();
          navigator.clipboard?.writeText(ta.value).then(() => (msg.textContent = t("コピーしました。")), () => (msg.textContent = t("選択しました。手動でコピーしてください。")));
        }),
        // whole-deck reset is not offered (CARD_CONTRACT_V2 §4, STANDARD A34): a card leaves
        // through 削除 (undone by 保留中のカード › 復元), a topic through テーマ
        restoreButton(ta, msg, earlier),
      ), msg, earlier),
  );
  return box;
}

/** 保留中のカード: how many cards a delete or the leech ladder took out, and 復元 for all of them */
const SUSPEND_WHY = { delete: '削除', swap: '別の文に替えた', leech: '保留' };
function suspendedField() {
  const ids = Object.keys(ctx.state.suspended || {}).filter((id) => ctx.index.cards.has(id));
  const why = {};
  for (const id of ids) why[ctx.state.suspended[id].by] = (why[ctx.state.suspended[id].by] || 0) + 1;
  const count = el('p', 'kp-sub', ids.length ? t(`${fmtN(ids.length)}枚（${Object.entries(why).map(([k, n]) => `${SUSPEND_WHY[k] || k} ${n}`).join('・')}）`, `${nounEn(ids.length, 'card')} (${Object.entries(why).map(([k, n]) => `${t(SUSPEND_WHY[k] || k)} ${n}`).join(' · ')})`) : t("ありません"));
  count.id = 'kp-suspended';
  const back = btn('', t("復元"), () => {
    const r = writeLedger((fresh) => restoreSuspended(fresh, new Date(), ids));
    if (r.failed) return saveFailed();
    ui.undo = null;
    ui.toast = '';
    paint();
  }, { id: 'kp-unsuspend', 'aria-label': t(`保留中の${ids.length}枚をすべて戻す`, `Restore all ${ids.length} paused cards`) });
  back.disabled = !ids.length;
  return el('div', 'kp-field', el('h2', 'kp-h2', t("保留中のカード")), el('p', 'kp-sub', t("削除したカードと、つまずきが続いて休ませたカード。記録は消えていません。")), count, el('div', 'kp-seg', back));
}

const RESTORE_REFUSED = {
  json: '読み取れません。バックアップの文字列をそのまま貼り付けてください。',
  'not-an-object': 'このデッキのバックアップではありません。',
  'wrong-format': 'このデッキのバックアップではありません。',
  'wrong-version': 'このデッキのバックアップではありません。',
  'wrong-deck': 'このデッキのバックアップではありません。',
  empty: 'カードの記録が入っていません。',
  'bad-card': '壊れた記録が含まれています。',
};
const RESTORE_NO_ROOM = '保存領域がいっぱいで、置き換えられませんでした。';

/**
 * 復元: the first tap only checks the pasted backup and shows both counts; a
 * second tap on 置き換える sets the current ledger aside under
 * bunki-cloze:<deck>:before-restore (then :2, :3) and only then writes the
 * backup. Anything that fails leaves the stored ledger and ctx.state as they
 * were. `earlier` offers each ledger set aside this way back, through the
 * same two taps.
 */
function restoreButton(ta, msg, earlier) {
  let staged = null;
  const b = btn('', t("復元"), () => {
    if (staged && staged.text === ta.value) return replace();
    disarm();
    let raw;
    try {
      raw = JSON.parse(ta.value);
    } catch {
      msg.textContent = t(RESTORE_REFUSED.json);
      return;
    }
    const seen = inspectState(raw, ctx.deck);
    if (!seen.ok) {
      msg.textContent = t(RESTORE_REFUSED[seen.reason] || RESTORE_REFUSED['wrong-format']);
      return;
    }
    const nowCards = Object.keys(ctx.state.cards).length;
    const nowLog = ctx.state.log.length;
    msg.textContent = t(`このバックアップ：${seen.cards}枚・${seen.log}回答／いまの記録：${nowCards}枚・${nowLog}回答` + (seen.cards < nowCards ? '　いまより少ない記録です。' : ''), `Backup: ${nounEn(seen.cards, 'card')} · ${nounEn(seen.log, 'answer')} / Current record: ${nounEn(nowCards, 'card')} · ${nounEn(nowLog, 'answer')}${seen.cards < nowCards ? ' This backup has fewer records.' : ''}`);
    staged = { text: ta.value, raw };
    b.dataset.arm = '1';
    b.textContent = t("置き換える");
  }, { id: 'kp-restore' });
  function disarm() {
    staged = null;
    delete b.dataset.arm;
    b.textContent = t("復元");
  }
  function replace() {
    const { raw } = staged;
    disarm();
    const key = stateKey(ctx.deck.id);
    let current;
    try {
      current = ctx.storage.getItem(key);
    } catch {
      msg.textContent = t(SAVE_FAILED);
      return;
    }
    if (!setAside(ctx.storage, beforeRestoreKey(ctx.deck.id), current ?? JSON.stringify(ctx.state))) {
      msg.textContent = t(RESTORE_NO_ROOM);
      return;
    }
    const next = normalizeState(raw, ctx.deck);
    if (!save(next)) {
      msg.textContent = t(RESTORE_NO_ROOM);
      return;
    }
    ctx.state = next;
    ctx.notice = '';
    ui.undo = null;
    msg.textContent = t(`復元しました（${Object.keys(next.cards).length}枚・${next.log.length}回答）。`, `Restored (${nounEn(Object.keys(next.cards).length, 'card')} · ${nounEn(next.log.length, 'answer')}).`);
    offerEarlier();
  }
  function offerEarlier() {
    earlier.replaceChildren(...replacedLedgers(ctx.storage, ctx.deck, ctx.state).map((was) => {
      const day = was.last && new Intl.DateTimeFormat(ctx.english === false ? 'ja-JP' : 'en-GB', { dateStyle: 'medium' }).format(was.last);
      return btn('', t(`前の記録に戻す（${fmtN(was.cards)}枚${day ? `・最後の回答 ${day}` : ''}）`, `Put back an earlier record (${nounEn(was.cards, 'card')}${day ? `, last answer ${day}` : ''})`), () => {
        ta.value = was.text;
        disarm();
        b.click();
        b.focus();
      });
    }));
  }
  offerEarlier();
  ta.addEventListener('input', () => staged && disarm());
  return b;
}

/** The turned card a fast answer may grade now (quick-answer.js), or null: never behind an open slip or popover, never a
 * four-choice card, never while a grade is being saved. The same gates onKey keeps. */
function turnedCard() {
  if (!ctx?.root?.isConnected || ui.screen !== 'study' || !ui.revealed || ui.pop || ui.committing === ctx || cardMode() === 'choice') return null;
  if (ctx.root.closest('[inert], [aria-hidden="true"], [hidden]')) return null;
  if ((ctx.host && document.querySelector('#sheet, #stroke-page')) || document.querySelector('dialog[open]')) return null;
  if (ctx.host && safely(() => !!ctx.host.slipOpen?.(), false)) return null;
  const surface = ctx.root.querySelector('.kp-study');
  // the dock is the four grades' own: a tap that slips between two pads is not an answer
  return surface ? { key: ui.queue[ui.pos], surface, avoid: '.kp-grades, .kp-top, .kp-tok, .japanese-lookup-word' } : null;
}

function onKey(e) {
  // A retained card still has this document listener while a full entry owns the keys.
  if (e.defaultPrevented || !ctx?.root?.isConnected || ui.screen !== 'study'
    || ctx.root.closest('[inert], [aria-hidden="true"], [hidden]')
    || (ctx.host && document.querySelector('#sheet, #stroke-page'))
    || document.querySelector('dialog[open]')) return;
  if (e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const target = e.target;
  if (target.isContentEditable || target.closest?.('input, textarea, select')) return;
  // an open slip (the host's) or popover takes the keys: Escape closes it, and nothing grades behind it
  const slip = !!ctx.host && safely(() => !!ctx.host.slipOpen?.(), false);
  if (slip || ui.pop) {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (slip) { ctx.host.closeSlip?.(); lightWord(null); }
      else closePop();
    }
    return;
  }
  const activation = e.key === ' ' || e.key === 'Enter';
  if (activation && target.closest?.('button, a[href], summary, [role="button"]')) return;
  const mode = cardMode();
  if (!ui.revealed && activation) {
    e.preventDefault();
    if (mode !== 'choice') reveal();
  } else if (ui.revealed && mode !== 'choice' && ['1', '2', '3', '4'].includes(e.key)) {
    e.preventDefault();
    commit(Number(e.key));
  } else if (ui.revealed && mode === 'choice' && activation) {
    e.preventDefault();
    next();
  } else if (e.key === 'u' && ui.undo) undo();
}
let keyBound = false;

/** the host's entry point */
function ensureCss() {
  if (document.querySelector('style[data-kp], link[data-kp]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./player.css', import.meta.url).href;
  link.dataset.kp = '1';
  document.head.append(link);
}

export async function render(main, { deckId, storage = window.localStorage, onLeave, openEntry, host = null, english = true, autoStart, presentation = null, next = null, focusRoom = false, words = null, learner = null } = {}) {
  if (isSharedStudyMode() && (isSharedDeck(deckId) || deckId === 'shared-grammar')) {
    ++mountRequest; ctx = null; pendingStart = null;
    return (await sharedPlayer()).render(main, {deckId,onLeave,english,autoStart});
  }
  if (isSharedStudyMode()) {
    ++mountRequest; ctx = null; pendingStart = null;
    return (await sharedPlayer()).renderSharedFence(main,{english,onLeave});
  }
  const request = ++mountRequest;
  if (autoStart !== undefined) pendingStart = { deckId, autoStart };
  ensureCss();
  const root = el('div', 'kp');
  const lexicon = hostOf(host);
  // which lexicon this player answers taps from: the corridor's, or none (the standalone pages)
  root.lang = english ? 'en' : 'ja';
  root.dataset.host = lexicon ? String(lexicon.name || 'host') : 'none';
  root.append(el('p', 'kp-sub', english ? 'Loading…' : '読み込み中…'));
  main.append(root);
  const { deck, index } = await loadDeck(deckId);
  if (request !== mountRequest) return;
  const start = pendingStart?.deckId === deckId ? pendingStart.autoStart : undefined;
  pendingStart = null;
  if (!root.isConnected) return;
  const sameDeck = ctx?.deck?.id === deck.id;
  ctx = {
    root,
    english,
    deck,
    deckKey: deckId,
    index,
    storage,
    onLeave,
    // the host's door forward from a sitting's close: () => ({ label, title, open }) or null
    next: typeof next === 'function' ? next : null,
    // the app's layout under test turns on the focus room (in the app only: it needs the host)
    // the app's focus room does not depend on its optional lexicon host: if the host fails to load the
    // deck still opens in the room the CSS draws (right-half reveal, readings switch). The standalone
    // pages never ask for it.
    focusRoom: !!focusRoom,
    openEntry: typeof openEntry === 'function' ? openEntry : lexicon ? (node) => lexicon.open(node) : null,
    host: lexicon,
    // the tap source: with a host, the tokens side file (fetched once a sitting starts); without
    // one, the page's built-in gloss map of this deck's own words (STANDARD A44)
    tokenFile: lexicon ? tokensReady.get(deckId) || null : null,
    gloss: lexicon ? null : glossFor(deckId, deck),
    prefs: prefsFor(storage, deck),
    // Q · the host's one rule for Japanese line breaks: text → its words, as groups of segments (the app's jaWordGroups);
    // the standalone pages have none and keep the browser's breaks
    words: typeof words === 'function' ? words : null,
    // the learner's own schedule policy (retention, steps, fitted weights) when the host passes it: one policy on every
    // surface (lead's ruling 10-19); the standalone pages have none and use the pin
    scheduler: learner ? createScheduler(fsrsApi, pin, learner) : scheduler,
  };
  root.addEventListener('pointerdown', onDown, true);
  wireDeckHold(root);
  ({ state: ctx.state, notice: ctx.notice, text: ctx.ledgerText } = loadState(storage, deck));
  if (!sameDeck || start === false) {
    ui.screen = 'home';
    ui.queue = [];
    ui.pop = null;
  }
  if (!keyBound) {
    document.addEventListener('keydown', onKey);
    quickAnswers(document, { turned: turnedCard, answer: (side) => commit(RATINGS[side]) });
    window.addEventListener('storage', onStorage);
    window.addEventListener('scroll', () => ui.pop && placePop(), { passive: true });
    keyBound = true;
  }
  if (start === true) startSession();
  else {
    if (ui.screen === 'study') wantTokens();
    paint();
    restorePresentation(presentation, { seat: false });
    let touched = false;
    const touch = () => { touched = true; };
    const inputs = ['pointerdown', 'wheel', 'touchstart', 'keydown'];
    for (const type of inputs) window.addEventListener(type, touch, { capture: true, passive: true });
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    for (const type of inputs) window.removeEventListener(type, touch, { capture: true });
    if (touched || request !== mountRequest || ctx.root !== root || !root.isConnected) return;
    restorePresentation(presentation);
  }
}

/** due count for a deck chooser, without rendering anything */
/**
 * Read-only, for the corridor's Today (S): the words this deck's ledger answered Again since `since` (epoch ms) — a
 * miss in reading or in the four choices (わからない) — each with its latest miss, most recent first. It loads the deck to
 * name its cards and writes nothing.
 */
export async function missedTerms(deckId, storage = window.localStorage, since = 0) {
  if (isSharedStudyMode() && (isSharedDeck(deckId) || deckId === 'shared-grammar')) return (await sharedPlayer()).missedTerms(deckId,since);
  if (isSharedStudyMode()) return [];
  const { deck, index } = await loadDeck(deckId);
  const { state } = loadState(storage, deck);
  const latest = new Map();
  for (const row of Array.isArray(state.log) ? state.log : []) {
    if (!Array.isArray(row) || row[1] !== RATINGS.again) continue;
    const at = Date.parse(row[2]);
    const word = index.cards.get(row[0])?.word;
    if (!(at >= since) || !word?.term) continue;
    if (!latest.has(word.term) || latest.get(word.term).at < at) latest.set(word.term, { term: word.term, reading: word.reading || '', at, deck: deckId });
  }
  return [...latest.values()].sort((a, b) => b.at - a.at);
}

/**
 * Read-only, for the corridor's Today: of `deckIds`, the deck he studies — the one whose ledger holds the latest answer,
 * else the first — and the next word it would bring him new (in the deck's own order, its group on, none of its cards
 * begun or set aside, one card the answer mode serves), as { deck, term, reading }; null when every word is begun. It
 * reads the ledgers as they stand and writes nothing.
 */
export async function nextNewWord(deckIds, storage = window.localStorage) {
  if (isSharedStudyMode() || !deckIds?.length) return null;
  const ledger = (id) => readJson(storage, stateKey(id));
  const lastAnswer = (raw) => (Array.isArray(raw?.log) ? raw.log : []).reduce((at, row) => Math.max(at, (Array.isArray(row) && Date.parse(row[2])) || 0), 0);
  let deckId = deckIds[0];
  let latest = 0;
  for (const id of deckIds) {
    const at = lastAnswer(ledger(id));
    if (at > latest) [deckId, latest] = [id, at];
  }
  const { deck } = await loadDeck(deckId);
  const state = normalizeState(ledger(deckId), deck);
  const skip = skipFor(prefsFor(storage, deck).mode);
  const off = new Set(state.groupsOff);
  const word = deck.words.find((w) => !off.has(w.group) && w.cards.some((card) => !skip?.(card))
    && w.cards.every((card) => !state.cards[card.id] && !isSuspended(state, card.id)));
  return word ? { deck: deckId, term: word.term, reading: word.reading || '' } : null;
}

export async function summary(deckId, storage = window.localStorage) {
  if (isSharedStudyMode() && (isSharedDeck(deckId) || deckId === 'shared-grammar')) return (await sharedPlayer()).summary(deckId);
  if (isSharedStudyMode()) return {due:0,fresh:0,total:0,words:0,authority:'unmapped'};
  const { deck, index } = await loadDeck(deckId);
  const state = normalizeState(readJson(storage, stateKey(deck.id)), deck);
  let lastReviewedAt = 0;
  for (const [id, record] of Object.entries(state.cards)) {
    if (index.cards.has(id)) lastReviewedAt = Math.max(lastReviewedAt, Date.parse(record.last_review) || 0);
  }
  const prefs = prefsFor(storage, deck);
  const q = buildQueue(deck, state, new Date(), prefs.newPerDay, { skip: skipFor(prefs.mode), buried: buriedToday(storage, deck.id, new Date()) });
  return { lastReviewedAt, due: q.due.length, fresh: q.fresh.length, total: q.queue.length, words: deck.words.length, titleJa: deck.titleJa, titleEn: deck.titleEn };
}
