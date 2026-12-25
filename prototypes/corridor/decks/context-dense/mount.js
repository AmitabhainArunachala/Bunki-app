/**
 * Study surface for the context-dense deck.
 *
 * The corridor and standalone.html both call render(). Schedule state stays
 * in this deck's own localStorage key, not in the corridor learner store.
 *
 * The page follows the backs of Core / Yomitan cards (the whole reading in
 * furigana), an MCD front (one gap in the sentence), and the corridor seals.
 */
import { admitContextGrade, basicTsv, buriedToday, buriedWords, closeLines, counts, createScheduler, grade, importLedger, inspectLedger, LEARN_AHEAD_MS, nextInPass, paragraphOf, passAfter, pauseWords, preview, putBackLedger, quarantineKey, readLedger, refusalWords, replacedLedgers, servable, sittingTally, studyQueue, validateDeck, waitWords, writeLedger, RATINGS, codePoints } from './engine.js';

const deck = await fetch(new URL('./deck.json', import.meta.url)).then((response) => {
  if (!response.ok) throw new Error('context deck could not be read');
  return response.json();
});
// Must M11: the whole front in English, one paragraph for each card (english.json), and a reading over every kanji of it
// (ruby.json, written by build-ruby.py: the paragraph cut into [text] and [text, reading]). A copy without the files opens.
const cardsOf = (asked) => asked.then((response) => (response.ok ? response.json() : null)).then((file) => file?.cards || {}).catch(() => ({}));
const [fullEnglish, fullRuby] = await Promise.all([
  cardsOf(fetch(new URL('./english.json', import.meta.url))),
  cardsOf(fetch(new URL('./ruby.json', import.meta.url))),
]);
const pin = await fetch(new URL('../../data/fsrs-pin.json', import.meta.url)).then((response) => {
  if (!response.ok) throw new Error('scheduler pin could not be read');
  return response.json();
});
const fsrsApi = await import('../../vendor/shared-study-engine/client/vendor/ts-fsrs.mjs');
const problems = validateDeck(deck);
if (problems.length) throw new Error(problems[0]);
const scheduler = createScheduler(fsrsApi, pin);
const storageKey = `bunki-srs-deck:${deck.id}`;
const lookKey = `${storageKey}:look`;

const THEMES = [
  ['kinari', '生成り', '#f3ecdf'],
  ['torinoko', '鳥の子', '#f8f1dc'],
  ['gekkou', '月光', '#f3f5f4'],
  ['sakura', '薄桜', '#fbf4f4'],
  ['wakakusa', '若草', '#f2f6ec'],
  ['aijiro', '藍白', '#eef3f6'],
  ['gofun', '胡粉', '#f7f5f1'],
  ['tan', '淡黄', '#fbf6e4'],
  ['asagi', '浅葱', '#e7f2ef'],
  ['momo', '桃色', '#fff5ee'],
];

const deckWords = new Set(deck.cards.map((card) => card.target));
// a single kanji is left out: inside another word it is read another way (割 わり, 割れた われた)
const lexicon = deck.cards.filter((card) => card.target.length > 1)
  .sort((a, b) => b.target.length - a.target.length || a.id.localeCompare(b.id));

// the sitting follows srs-core's rule (Anki's order): log — this sitting's answers, for the close; ahead — the learner
// chose to review learning steps early; pass — the cards that choice covers (engine nextInPass); early — the card on screen came by that choice; pause — nothing else is left but
// cards in a learning step; shown — the card's stored record when it was put on screen (a grade refuses if another window
// changed it since)
const ui = {
  screen: 'home',
  queue: [],
  index: 0,
  phase: 'declare',
  previewId: null,
  missed: false,
  log: [],
  started: 0,
  ahead: false,
  pass: null,
  early: false,
  pause: null,
  shown: 'null',
  buried: 0,
  storage: null,
  notice: '',
  imported: null,
};
let pauseTimer = null;
let paintedTurn = null;
let answered = null; // the answer on the page: its card and the paragraph its readings go into
let english = false;
const t = (ja, en) => english ? en : ja;

/** the stored ledger. One that cannot be read whole is set aside before anything is saved over it, and the page says so
 * (ui.notice: 'aside', or 'blocked' when it could not be copied and nothing may be saved) */
function loadState(storage) {
  const read = readLedger(storage, storageKey, deck);
  if (read.setAside) ui.notice = 'aside';
  if (read.blocked) ui.notice = 'blocked';
  return read.state;
}

/** true when stored; a full storage leaves the ledger as it was */
function saveState(storage, state) {
  return writeLedger(storage, storageKey, deck, state);
}

const cardsEn = (n) => `${n} ${n === 1 ? 'card' : 'cards'}`;
/** what became of a file offered for import, or of an earlier record asked back, in plain words */
function importWords(seen, back) {
  const untouched = t('いまの記録はそのままです。', 'Your record was not changed.');
  if (back && seen.ok) return t(`前の記録に戻しました（${seen.cards}枚）。`, `The earlier record is back (${cardsEn(seen.cards)}).`);
  if (back) return t('保存領域がいっぱいで、戻せませんでした。', 'Storage is full, so nothing was put back. ') + untouched;
  if (seen.ok) return t(`読み込みました（${seen.cards}枚）。`, `Imported (${cardsEn(seen.cards)}).`);
  if (seen.reason === 'empty') return t('カードの記録が入っていません。', 'This file has no card records. ') + untouched;
  if (seen.reason === 'bad-card') return t('壊れた記録が含まれています。', 'This file contains damaged records. ') + untouched;
  if (seen.reason === 'wrong-version') return t('別の版の記録なので、読み込めません。', 'This record is from another version and cannot be read. ') + untouched;
  if (seen.reason === 'no-room') return t('保存領域がいっぱいで、読み込めませんでした。', 'Storage is full, so nothing was imported. ') + untouched;
  return t('この札の記録ではありません。', 'This file is not a record of these cards. ') + untouched;
}

const isStep = (stored) => !!stored && (stored.state === 1 || stored.state === 3);
/**
 * Put the sitting's next card at ui.index by srs-core's rule: a learning step that is due now; else the next waiting
 * card that may be answered now; else, with nothing else left, the steps still to come — early only by the learner's
 * choice (ui.ahead), otherwise the close pauses on them and offers that choice. A waiting card another window has
 * answered meanwhile leaves the sitting.
 */
function settle(state, now = new Date()) {
  const waiting = [];
  // a word answered on another surface today rests until tomorrow (a card in its learning steps keeps them)
  const rests = ui.storage ? buriedToday(ui.storage, now) : () => false;
  for (const card of ui.queue.slice(ui.index)) {
    if (waiting.includes(card) || isStep(state.cards[card.id]) || !servable(state.cards[card.id], now)) continue;
    if (rests(card)) {
      ui.buried += 1;
      continue;
    }
    waiting.push(card);
  }
  const queued = new Set(waiting.map((card) => card.id));
  const learning = deck.cards.filter((card) => isStep(state.cards[card.id]) && !queued.has(card.id)).map((card) => ({ id: card.id, due: Date.parse(state.cards[card.id].due) }));
  const step = nextInPass({ now, queue: waiting.map((card) => card.id), learning, ahead: ui.ahead, pass: ui.pass });
  ui.queue = [...ui.queue.slice(0, ui.index), ...waiting];
  ui.early = false;
  ui.pause = null;
  if (step.show) {
    const card = cardById(step.show);
    ui.queue = [...ui.queue.slice(0, ui.index), card, ...waiting.filter((c) => c !== card)];
    ui.early = step.early;
    ui.shown = JSON.stringify(state.cards[step.show] ?? null);
    ui.screen = 'card';
  } else {
    if (step.pause) ui.pause = { ...step };
    ui.screen = 'done';
  }
}

function loadLook(storage) {
  // M11: the English definition shows from the start in the English interface; the button still hides it
  const base = { theme: 'kinari', vertical: null, english };
  try {
    return { ...base, ...JSON.parse(storage.getItem(lookKey) || '{}') };
  } catch {
    return base;
  }
}

function saveLook(storage, look) {
  storage.setItem(lookKey, JSON.stringify(look));
}

function cardById(id) {
  return deck.cards.find((card) => card.id === id) ?? null;
}

function h(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function button(label, className, onClick) {
  const role = /(?:^|\s)(?:cd-btn|cd-choice|cd-seal)(?:\s|$)/u.test(className || '')
    ? (className.includes('cd-primary') || className.includes('cd-seal-good') ? 'chip btn-primary' : 'chip btn-secondary') : '';
  const node = h('button', `${className || ''} ${role}`.trim(), label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function readingsOf(card) {
  const list = card.readings?.length ? card.readings : [card.reading];
  return [...new Set(list.filter(Boolean))];
}

function isSingleKanji(text) {
  return /^\p{Script=Han}$/u.test(text);
}

function gapNode(card) {
  const gap = h('span', 'cd-gap');
  const sizer = h('span', 'cd-sizer', card.target);
  sizer.setAttribute('aria-hidden', 'true');
  gap.append(sizer);
  gap.append(h('span', 'cd-gap-line'));
  const note = h('span', 'cd-footnote', `${codePoints(card.target).length}字`);
  gap.append(note);
  gap.setAttribute('aria-label', t('空欄', 'blank'));
  return gap;
}

function rubyNode(text, reading, { primary = false, missed = false, plain = false } = {}) {
  const ruby = document.createElement('ruby');
  ruby.className = primary ? 'cd-ruby cd-ruby-target' : 'cd-ruby';
  if (missed && primary) ruby.classList.add('cd-miss');
  const rt = document.createElement('rt');
  rt.textContent = reading;
  // the deck's own words are written in the brush; the readings of the other words stand over plain type
  ruby.append(plain ? document.createTextNode(text) : h('span', 'cd-ink', text), rt);
  return ruby;
}

/** the pieces of a card's paragraph with a reading, [start, end, reading], or null where ruby.json has none for this text */
function readingsOver(card) {
  const pieces = fullRuby[card.id];
  if (!pieces || pieces.map(([text]) => text).join('') !== paragraphOf(card)) return null;
  let at = 0;
  return pieces.map(([text, reading]) => [at, (at += text.length), reading]).filter(([, , reading]) => reading);
}

/** Readings over the whole paragraph. The host has made its words pressable by now, so each reading is set inside the
 * word it belongs to; a piece that two words share is cut between them, with the part of its reading that is theirs. */
function layReadings(line, card) {
  const pieces = readingsOver(card);
  if (!line || !pieces) return;
  const text = paragraphOf(card);
  let at = 0;
  const visit = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType !== 3) {
        if (child.classList?.contains('cd-ruby')) at += card.target.length;
        else if (!child.classList?.contains('cd-dot')) visit(child);
        continue;
      }
      const start = at;
      const end = (at += child.textContent.length);
      const laid = [];
      let done = start;
      for (const [a, b, reading] of pieces) {
        if (b <= start || a >= end) continue;
        const from = Math.max(a, start);
        const to = Math.min(b, end);
        const parts = reading.split('|');
        const whole = from === a && to === b;
        const said = whole ? parts.join('') : parts.length === b - a ? parts.slice(from - a, to - a).join('') : from === a ? reading : '';
        if (!said) continue;
        if (from > done) laid.push(document.createTextNode(text.slice(done, from)));
        const word = text.slice(from, to);
        laid.push(rubyNode(word, said, { plain: !deckWords.has(word) }));
        done = to;
      }
      if (!laid.length) continue;
      if (done < end) laid.push(document.createTextNode(text.slice(done, end)));
      child.replaceWith(...laid);
    }
  };
  visit(line);
}

/** The answer's paragraph with the asked word marked; layReadings sets the other readings once its words can be pressed.
 * Without ruby.json: furigana for every deck word in the sentence. The card's own target wins its span. */
function rubyParagraph(paragraph, card, missed) {
  const taken = new Array(paragraph.length).fill(false);
  const spans = [];
  const own = paragraph.indexOf(card.target);
  if (own >= 0) {
    spans.push({ start: own, end: own + card.target.length, reading: card.reading, primary: true });
    for (let i = own; i < own + card.target.length; i += 1) taken[i] = true;
  }
  for (const entry of readingsOver(card) ? [] : lexicon) {
    if (entry.target === card.target) continue;
    let from = 0;
    while (from < paragraph.length) {
      const at = paragraph.indexOf(entry.target, from);
      if (at < 0) break;
      const end = at + entry.target.length;
      let blocked = false;
      for (let i = at; i < end; i += 1) {
        if (taken[i]) blocked = true;
      }
      if (!blocked) {
        spans.push({ start: at, end, reading: entry.reading, primary: false });
        for (let i = at; i < end; i += 1) taken[i] = true;
      }
      from = at + entry.target.length;
    }
  }
  spans.sort((a, b) => a.start - b.start);
  const frag = document.createDocumentFragment();
  let cursor = 0;
  for (const span of spans) {
    if (span.start > cursor) frag.append(document.createTextNode(paragraph.slice(cursor, span.start)));
    frag.append(rubyNode(paragraph.slice(span.start, span.end), span.reading, { primary: span.primary, missed }));
    cursor = span.end;
  }
  if (cursor < paragraph.length) frag.append(document.createTextNode(paragraph.slice(cursor)));
  return frag;
}

function sentenceNode(card, revealed, missed) {
  const line = h('p', revealed ? 'cd-backline cd-write' : 'cd-front');
  if (!revealed) {
    const text = paragraphOf(card);
    const at = text.indexOf(card.target);
    line.append(document.createTextNode(text.slice(0, at)));
    line.append(gapNode(card));
    line.append(document.createTextNode(text.slice(at + card.target.length)));
    return line;
  }
  if (missed) line.append(h('span', 'cd-dot'));
  line.append(rubyParagraph(paragraphOf(card), card, missed));
  return line;
}

function stackEl(remaining) {
  const stack = h('div', 'cd-stack');
  stack.setAttribute('aria-label', `${remaining}`);
  const n = Math.min(12, Math.max(remaining, 1));
  for (let i = 0; i < n; i += 1) stack.append(h('i'));
  return stack;
}

function sheet(card, revealed, missed, remaining) {
  const wrap = h('div', 'cd-sheet');
  wrap.dataset.voiceCard = 'context-dense.' + card.id;
  wrap.dataset.cardFace = revealed ? 'answer' : 'question';
  wrap.append(stackEl(remaining));
  const column = h('div', 'cd-column');
  const line = sentenceNode(card, revealed, missed);
  column.append(line);
  if (revealed) answered = { line, card };
  wrap.append(column);
  wrap.append(h('div', 'cd-rule'));
  return { wrap, column };
}

function showAnswer(host, opts, state, missed) {
  ui.phase = 'answer';
  ui.refusal = '';
  ui.missed = missed;
  paint(host, opts, state);
}

/**
 * One answer, fresh-read-then-write: graded on the ledger as it is stored now (another window's grades are kept), and
 * only if the card is still the one put on screen and may be answered now (srs-core's gate); otherwise nothing is
 * graded and the sitting moves on. It runs under the shared answer admission (one Web Lock; today's answered words read
 * again; the word's mark reserved before the save): a word answered on another surface since the card was shown leaves
 * the sitting, and a refused grade keeps the card on screen with one plain line — practice continues.
 */
async function commit(host, opts, state, rating) {
  const card = ui.queue[ui.index];
  if (!card || ui.committing) return;
  ui.committing = true;
  let graded;
  try {
    graded = await admitContextGrade({
      locks: globalThis.navigator?.locks || null,
      storage: opts.storage,
      card,
      load: () => loadState(opts.storage),
      save: (next) => saveState(opts.storage, next),
      change: (fresh, now) => {
        const stored = fresh.cards[card.id] ?? null;
        if (JSON.stringify(stored) !== ui.shown || !servable(stored, now, { learnAhead: true })) return null;
        return grade(fsrsApi, opts.scheduler || scheduler, fresh, card.id, rating, now);
      },
    });
  } finally {
    ui.committing = false;
  }
  if (ui.queue[ui.index] !== card) return;
  const { result, fresh, next, now } = graded;
  if (result === 'refused' || result === 'answered-elsewhere') {
    ui.phase = 'declare';
    ui.missed = false;
    ui.refusal = '';
    ui.queue.splice(ui.index, 1);
    settle(fresh, now);
    paint(host, opts, fresh);
    return;
  }
  if (result !== 'graded') {
    ui.phase = 'answer';
    ui.refusal = refusalWords(result === 'failed' ? 'publish-failed' : result, english ? 'en' : 'ja') || '';
    paint(host, opts, fresh || state);
    return;
  }
  ui.phase = 'declare';
  ui.missed = false;
  ui.refusal = '';
  ui.log.push({ word: card.id, before: fresh.cards[card.id]?.state ?? null, rating, early: ui.early });
  ui.pass = passAfter(ui.pass, card.id, rating);
  ui.index += 1;
  settle(next, now);
  paint(host, opts, next);
}

function applyLook(room, look, writing) {
  room.dataset.theme = look.theme;
  room.dataset.writing = writing;
  document.documentElement.dataset.cdTheme = look.theme;
  const theme = THEMES.find(([id]) => id === look.theme);
  document.documentElement.style.setProperty('--cd-paper', theme ? theme[2] : '#f3ecdf');
}

function writingMode(look) {
  if (look.vertical === true) return 'vertical';
  if (look.vertical === false) return 'horizontal';
  return window.innerWidth < 720 ? 'vertical' : 'horizontal';
}

function paint(host, opts, state) {
  english = opts.bilingual === true;
  const turn = `${ui.screen}:${ui.screen === 'card' ? ui.queue[ui.index]?.id : ui.screen === 'preview' ? ui.previewId : ''}`;
  const resetScroll = turn !== paintedTurn;
  const storage = opts.storage;
  const look = loadLook(storage);
  const writing = writingMode(look);
  host.replaceChildren();
  answered = null;
  const room = h('section', 'cd-room');
  room.lang = english ? 'en' : 'ja';
  room.dataset.deck = deck.id;
  applyLook(room, look, writing);
  document.documentElement.dataset.cdFocus = ui.screen === 'card' ? '1' : '0';

  const level = h('span', 'level-chip cd-level', t('級未判定', 'Level ungraded'));
  level.title = opts.bilingual ? 'This deck has no assigned JLPT level.' : 'この札にはJLPTの級がまだ付いていない。';
  room.append(level);

  if (ui.screen === 'home') paintHome(room, opts, state, look);
  else if (ui.screen === 'card') paintCard(room, opts, state, look);
  else if (ui.screen === 'done') paintDone(room, opts);
  else if (ui.screen === 'index') paintIndex(room, opts, state);
  else if (ui.screen === 'preview') paintPreview(room, opts, look);
  host.append(room);
  // a turned card's Japanese opens its words like any other text in the app (M12); a question face never does
  if (ui.screen === 'preview' || (ui.screen === 'card' && ui.phase === 'answer')) opts.onAnswer?.(room);
  if (answered) layReadings(answered.line, answered.card);
  paintedTurn = turn;
  // A new page or card starts below the app header, even after a long index.
  if (resetScroll) window.scrollTo(0, 0);
}

function paintHome(room, opts, state, look) {
  const now = new Date();
  const tally = counts(deck, state, now);
  room.classList.add('cd-home');
  const names = { kinari: 'Natural paper', torinoko: 'Eggshell', gekkou: 'Moonlight', sakura: 'Pale cherry', wakakusa: 'Young grass', aijiro: 'Indigo white', gofun: 'Chalk white', tan: 'Pale yellow', asagi: 'Pale blue', momo: 'Peach' };
  const row = (label, sub, onClick, id) => {
    const b = button('', 'cd-row', onClick);
    b.append(h('span', 'cd-row-t', label));
    if (sub) b.append(h('span', 'cd-row-sub', sub));
    if (id) b.id = id;
    return b;
  };

  // the title block on lacquer: title, one quiet line of counts, one primary
  const hero = h('header', 'cd-hero');
  hero.append(h('h1', 'cd-title', t('文脈札', 'Context cards')));
  hero.append(h('p', 'cd-lead', t('一段落。空欄は一語。裏で、読みが全文につく。', 'One paragraph, one missing word. Reveal the answer to see readings throughout.')));
  const parts = [];
  for (const [ja, en, value, always] of [
    ['札', 'cards', tally.total, true],
    ['今日出せる', 'new today', tally.newToday, false],
    ['期限', 'due', tally.due, false],
    ['未学習', 'unseen', tally.unseen, false],
  ]) {
    if (always || value) parts.push(english ? `${value} ${en}` : `${t(ja, en)} ${value}`);
  }
  hero.append(h('p', 'cd-counts', parts.join(' · ')));
  const start = button(t('今日の札', 'Today’s cards'), 'cd-btn cd-primary', () => {
    const fresh = loadState(opts.storage);
    // the host may order the cards not yet seen (the corridor: nearest the learner's level first); reviews keep their order
    const order = typeof opts.newOrder === 'function' ? opts.newOrder(deck.cards) : null;
    ui.queue = studyQueue(Array.isArray(order) ? { ...deck, cards: order } : deck, fresh, new Date()).queue;
    ui.index = 0;
    ui.phase = 'declare';
    ui.log = [];
    ui.started = Date.now();
    ui.ahead = false;
    ui.pass = null;
    ui.imported = null;
    ui.buried = 0;
    ui.storage = opts.storage;
    settle(fresh);
    paint(opts.host, opts, fresh);
  });
  start.id = 'cd-start';
  hero.append(start);
  room.append(hero);

  // the rows: contents, the shelf
  const sheetEl = h('div', 'cd-paper');
  if (ui.notice) {
    const notice = h('p', 'cd-row-sub cd-said-line', ui.notice === 'aside'
      ? t('前の記録を読み取れなかったので、別に保管しました。', 'The previous record could not be read whole, so a copy was kept separately.')
      : t('前の記録を読み取れず、保管もできませんでした。消さないため、新しい答えは保存されません。', 'The previous record could not be read or copied. To keep it, new answers are not saved.'));
    notice.id = 'cd-notice';
    notice.setAttribute('role', 'status');
    sheetEl.append(notice);
  }
  const rows = h('div', 'cd-actions cd-rows');
  rows.append(row(t('目次', 'Contents'), t('語ごとの一覧', 'every card, by word'), () => {
    ui.screen = 'index';
    paint(opts.host, opts, state);
  }));
  if (opts.onLeave) rows.append(row(t('本棚へ', 'To the shelf'), '', () => opts.onLeave()));
  sheetEl.append(rows);

  // card settings: paper colour, text direction, English
  const settings = h('details', 'cd-fold cd-settings');
  settings.append(h('summary', 'cd-fold-t', t('札の設定', 'Card settings')));
  const body = h('div', 'cd-fold-body');
  const current = THEMES.find(([id]) => id === look.theme) || THEMES[0];
  body.append(h('p', 'cd-label', `${t('紙の色', 'Paper colour')} · ${t(current[1], names[current[0]])}`));
  const swatches = h('div', 'cd-swatches');
  for (const [id, name, color] of THEMES) {
    const dot = button('', 'cd-swatch', () => {
      saveLook(opts.storage, { ...loadLook(opts.storage), theme: id });
      ui.settingsOpen = true;
      paint(opts.host, opts, state);
    });
    dot.style.background = color;
    dot.setAttribute('aria-label', t(name, names[id]));
    dot.setAttribute('aria-pressed', String(look.theme === id));
    swatches.append(dot);
  }
  body.append(swatches);
  const tools = h('div', 'cd-tools');
  tools.append(button(writingMode(look) === 'vertical' ? t('横書き', 'Horizontal text') : t('縦書き', 'Vertical text'), 'cd-btn', () => {
    const cur = loadLook(opts.storage);
    const vertical = writingMode(cur) !== 'vertical';
    saveLook(opts.storage, { ...cur, vertical });
    ui.settingsOpen = true;
    paint(opts.host, opts, state);
  }));
  tools.append(button(look.english ? t('英語を隠す', 'Hide English') : t('英語を出す', 'Show English'), 'cd-btn', () => {
    const cur = loadLook(opts.storage);
    saveLook(opts.storage, { ...cur, english: !cur.english });
    ui.settingsOpen = true;
    paint(opts.host, opts, state);
  }));
  body.append(tools);
  settings.append(body);
  // the paper, the direction and the English switch stand open, as they did on this page before the night; a learner who
  // closes the fold keeps it closed
  settings.open = ui.settingsOpen !== false;
  settings.addEventListener('toggle', () => { ui.settingsOpen = settings.open; });
  sheetEl.append(settings);

  // your data, at the bottom: export and import
  const data = h('details', 'cd-fold cd-data');
  data.append(h('summary', 'cd-fold-t', t('データ', 'Your data')));
  const io = h('div', 'cd-fold-body cd-rows');
  io.append(row(t('台帳を書き出す', 'Export review history'), '', () => {
    download(`${deck.id}-state.json`, `${JSON.stringify(loadState(opts.storage), null, 2)}\n`, 'application/json');
  }));
  io.append(row(t('Anki用の札', 'Export Anki cards'), '', () => {
    download(`${deck.id}-basic.tsv`, basicTsv(deck), 'text/tab-separated-values');
  }));
  const file = h('input', 'cd-file');
  file.type = 'file';
  file.accept = 'application/json';
  file.id = 'cd-import';
  file.addEventListener('change', async () => {
    let text;
    try {
      text = await file.files?.[0]?.text();
    } catch {
      text = '';
    }
    if (text == null) return;
    const nowCards = Object.keys(loadState(opts.storage).cards).length;
    const seen = inspectLedger(text, deck);
    // a file this deck cannot read changes nothing; one that would replace a record is put in place only by a second press
    if (!seen.ok) ui.imported = { seen };
    else if (nowCards) ui.imported = { seen, text, nowCards };
    else ui.imported = { seen: importLedger(opts.storage, storageKey, deck, text) };
    ui.dataOpen = true;
    paint(opts.host, opts, loadState(opts.storage));
  });
  io.append(row(t('台帳を読み込む', 'Import review history'), '', () => file.click(), 'cd-import-row'), file);
  if (ui.imported) {
    const { seen, text, nowCards, back } = ui.imported;
    const offered = back ? t('前の記録', 'The earlier record') : t('このファイル', 'This file');
    const said = h('p', 'cd-row-sub cd-said-line', text
      ? t(`${offered}：${seen.cards}枚／いまの記録：${nowCards}枚${seen.cards < nowCards ? '　いまより少ない記録です。' : ''}`,
        `${offered}: ${cardsEn(seen.cards)} / Your record now: ${cardsEn(nowCards)}.${seen.cards < nowCards ? ` The ${back ? 'earlier one' : 'file'} has fewer.` : ''}`)
      : importWords(seen, back));
    said.id = 'cd-import-said';
    said.setAttribute('role', 'status');
    io.append(said);
    if (text) {
      const choice = h('div', 'cd-tools');
      const put = button(back ? t('戻す', 'Put it back') : t('置き換える', 'Replace my record'), 'cd-btn', () => {
        ui.imported = back
          ? { seen: { ...seen, ok: putBackLedger(opts.storage, storageKey, text) }, back }
          : { seen: importLedger(opts.storage, storageKey, deck, text) };
        paint(opts.host, opts, loadState(opts.storage));
      });
      put.id = 'cd-import-replace';
      choice.append(put, button(t('やめる', 'Keep my record'), 'cd-btn', () => {
        ui.imported = null;
        paint(opts.host, opts, loadState(opts.storage));
      }));
      io.append(choice);
    }
  }
  // a wrong file has a way back: the records that imports replaced, each put in place again by the same second press
  for (const [index, was] of replacedLedgers(opts.storage, storageKey, deck, state).entries()) {
    const day = was.last && new Intl.DateTimeFormat(english ? 'en-GB' : 'ja-JP', { dateStyle: 'medium' }).format(was.last);
    const size = t(`${was.cards}枚`, cardsEn(was.cards)) + (day ? t(`・最後の復習 ${day}`, `, last reviewed ${day}`) : '');
    io.append(row(t('前の記録に戻す', 'Put back an earlier record'), size, () => {
      const present = loadState(opts.storage);
      ui.imported = { seen: { cards: was.cards }, text: was.text, nowCards: Object.keys(present.cards).length, back: true };
      paint(opts.host, opts, present);
    }, `cd-put-back-${index + 1}`));
  }
  let aside = null;
  try {
    aside = opts.storage.getItem(quarantineKey(storageKey));
  } catch {
    /* no storage to read */
  }
  if (aside != null) io.append(row(t('別に保管した記録を書き出す', 'Export the record kept separately'), '', () => {
    download(`${deck.id}-kept.json`, aside, 'application/json');
  }));
  data.append(io);
  // export and import stand open too: nobody should have to find the way to their own record
  data.open = ui.dataOpen !== false;
  data.addEventListener('toggle', () => { ui.dataOpen = data.open; });
  sheetEl.append(data);
  room.append(sheetEl);
}

function paintCard(room, opts, state, look) {
  const card = ui.queue[ui.index];
  const revealed = ui.phase === 'answer';
  const page = sheet(card, revealed, ui.missed, ui.queue.length - ui.index);
  room.append(page.wrap);

  if (!revealed) {
    void loadSharedNotes();
    const actions = h('div', 'cd-dock');
    const got = button(t('思い出せた', 'I recalled it'), 'cd-choice cd-primary', () => showAnswer(opts.host, opts, state, false));
    const miss = button(t('まだ', 'Not yet'), 'cd-choice', () => showAnswer(opts.host, opts, state, true));
    got.id = 'cd-got';
    miss.id = 'cd-miss';
    actions.append(got, miss);
    room.append(actions);
    return;
  }

  const readings = readingsOf(card);
  const readingLine = h('p', 'cd-readings', readings.join('・'));
  readingLine.lang = 'ja';
  page.column.append(readingLine);
  page.column.append(h('p', 'cd-gloss', card.glossJa));
  if (look.english) page.column.append(...englishLines(card));
  page.column.append(explanationLine(card, look, opts));
  if (card.seeAlso?.length) {
    const names = card.seeAlso.map((id) => cardById(id)?.target).filter(Boolean);
    if (names.length) {
      const meta = h('p', 'cd-meta');
      meta.append(h('span', 'cd-pair', t('同', 'See also ')));
      meta.append(document.createTextNode(names.join('、')));
      page.column.append(meta);
    }
  }
  if (isSingleKanji(card.target)) {
    const plate = rubyNode(card.target, readings.join('・'), { primary: true, missed: ui.missed });
    plate.classList.add('cd-plate');
    page.column.append(plate);
  }

  // a card in its learning steps says so, and one shown early says that it is early and why (lead's ruling 10-19)
  const stored = state.cards[card.id];
  if (ui.early || isStep(stored)) page.column.append(h('p', 'cd-step', ui.early ? t('学習中 · 少し早め（ほかに札がないため）', 'Learning · a few minutes early (nothing else left)') : t('学習中', 'Learning')));
  // a refused grade says so in one plain line; the card stays for practice (HOOKS-SPEC §3.6, lead 0128)
  if (ui.refusal) {
    const note = h('p', 'cd-refusal', ui.refusal);
    note.setAttribute('role', 'status');
    room.append(note);
  }
  const grades = h('div', 'cd-dock cd-grades');
  // each seal names the wait its answer schedules, now (the scheduler's own preview)
  const pv = preview(fsrsApi, opts.scheduler || scheduler, state, card.id, new Date());
  const seal = (glyph, className, id, rating, label) => {
    const node = button(english ? label : glyph, `cd-seal ${className}`, () => commit(opts.host, opts, state, rating));
    node.id = id;
    const wait = waitWords(pv[rating], english ? 'en' : 'ja');
    node.append(h('small', 'cd-seal-t', wait));
    node.setAttribute('aria-label', `${label} · ${wait}`);
    return node;
  };
  if (ui.missed) {
    grades.append(seal('再', 'cd-seal-again', 'cd-again', RATINGS.again, t('もう一度', 'Again')));
  } else {
    grades.append(
      seal('再', 'cd-seal-again', 'cd-again', RATINGS.again, t('もう一度', 'Again')),
      seal('難', 'cd-seal-hard', 'cd-hard', RATINGS.hard, t('難しい', 'Hard')),
      seal('良', 'cd-seal-good', 'cd-good', RATINGS.good, t('普通', 'Good')),
      seal('易', 'cd-seal-easy', 'cd-easy', RATINGS.easy, t('易しい', 'Easy')),
    );
  }
  room.append(grades);
}

/* Must M11: every back has an explanation. A card's own note comes first; the other words share the decks' one file of
 * explanations (../word-notes.json, rows of word, reading, definition, explanation). It is asked for with the first
 * question, so that it stands ready behind the answer; a copy without the file still opens. */
let sharedNotes = null;
let sharedNotesAsked = null;
function loadSharedNotes() {
  return (sharedNotesAsked ||= fetch(new URL('../word-notes.json', import.meta.url))
    .then((response) => {
      if (!response.ok) throw new Error('explanations could not be read');
      return response.json();
    })
    .then((file) => {
      const wanted = new Set(deck.cards.map((card) => `${card.target}|${card.reading}`));
      const rows = file.rows.map(([word, reading, , note]) => [`${word}|${reading}`, note]);
      sharedNotes = new Map(rows.filter(([key, note]) => note && wanted.has(key)));
    })
    .catch(() => { sharedNotesAsked = null; })); // asked again with the next card
}

/** the word's explanation. One written in English belongs to the English lines and goes when they are hidden. */
function explanationLine(card, look, opts) {
  const line = h('p', 'cd-note');
  const write = () => {
    const note = card.note || sharedNotes?.get(`${card.target}|${card.reading}`) || '';
    const inEnglish = /[A-Za-z]/u.test(note);
    line.hidden = !note || (inEnglish && !look.english);
    if (line.hidden) return;
    line.lang = inEnglish ? 'en' : 'ja';
    line.textContent = note;
  };
  write();
  if (!card.note && !sharedNotes) void loadSharedNotes().then(() => {
    write();
    if (!line.hidden && line.isConnected) opts.onAnswer?.(line.parentElement);
  });
  return line;
}

/** the word's English and the whole paragraph's: shown and hidden together by the deck's own English button */
function englishLines(card) {
  const lines = [h('p', 'cd-en', card.glossEn)];
  if (fullEnglish[card.id]) lines.push(h('p', 'cd-en cd-en-full', fullEnglish[card.id]));
  for (const line of lines) line.lang = 'en';
  return lines;
}

function paintDone(room, opts) {
  clearTimeout(pauseTimer);
  room.append(h('h1', 'cd-title', t('今日の分はここまで', 'That’s all for today')));
  const now = new Date();
  const lang = english ? 'en' : 'ja';
  // what the sitting did, every number counted from its own answers (srs-core closeLines)
  if (ui.log.length) for (const line of closeLines(sittingTally(ui.log, { startedAt: ui.started || null, now }), lang)) room.append(h('p', 'cd-lead cd-said', line));
  if (ui.buried) room.append(h('p', 'cd-lead cd-buried', buriedWords(ui.buried, lang)));
  const actions = h('div', 'cd-actions');
  if (ui.pause) {
    // cards still in a learning step: they come back when due; the learner may review them now, early, within the limit
    const said = pauseWords({ ...ui.pause }, lang, now);
    const line = h('p', 'cd-lead cd-pause', said.line);
    line.id = 'cd-pause';
    room.append(line);
    if (said.now) {
      const ahead = button(said.now, 'cd-btn cd-primary', () => {
        const fresh = loadState(opts.storage);
        ui.ahead = true;
        ui.pass = new Set(deck.cards.filter((card) => isStep(fresh.cards[card.id])).map((card) => card.id));
        settle(fresh);
        paint(opts.host, opts, fresh);
      });
      ahead.id = 'cd-ahead';
      actions.append(ahead);
    }
    const turn = ui.pause.canEarly ? ui.pause.at : ui.pause.at - LEARN_AHEAD_MS;
    if (turn > now.getTime()) {
      pauseTimer = setTimeout(() => {
        if (ui.screen !== 'done' || !opts.host.isConnected) return;
        // the close stays until the learner chooses: the steps are read again, a due one reads "due now"
        const fresh = loadState(opts.storage);
        const at = Date.now();
        const steps = deck.cards.filter((card) => isStep(fresh.cards[card.id])).map((card) => Date.parse(fresh.cards[card.id].due));
        ui.pause = steps.length ? { count: steps.length, at: Math.max(Math.min(...steps), at), canEarly: Math.min(...steps) - at <= LEARN_AHEAD_MS } : null;
        paint(opts.host, opts, fresh);
      }, Math.min(2 ** 31 - 1, turn - now.getTime() + 50));
    }
  }
  actions.append(button(t('戻る', 'Back'), 'cd-btn cd-primary', () => {
    ui.screen = 'home';
    paint(opts.host, opts, loadState(opts.storage));
  }));
  room.append(actions);
}

function paintIndex(room, opts, state) {
  room.append(h('h1', 'cd-title', t('目次', 'Contents')));
  const now = new Date();
  const list = h('ol', 'cd-toc');
  deck.cards.forEach((card, index) => {
    const stored = state.cards[card.id];
    const due = stored && servable(stored, now);
    const item = h('li', due ? 'cd-due' : stored ? 'cd-known' : 'cd-unseen');
    const open = button('', 'cd-toc-row', () => {
      ui.previewId = card.id;
      ui.screen = 'preview';
      paint(opts.host, opts, state);
    });
    open.append(h('span', 'cd-toc-n', String(index + 1)));
    open.append(h('span', 'cd-toc-word', card.target));
    if (due) open.append(h('span', 'cd-toc-due', t('今', 'Due')));
    item.append(open);
    list.append(item);
  });
  room.append(list);
  room.append(button(t('戻る', 'Back'), 'cd-btn', () => {
    ui.screen = 'home';
    paint(opts.host, opts, state);
  }));
}

function paintPreview(room, opts, look) {
  const card = cardById(ui.previewId);
  if (!card) {
    ui.screen = 'index';
    paint(opts.host, opts, loadState(opts.storage));
    return;
  }
  const page = sheet(card, true, false, 1);
  room.append(page.wrap);
  page.column.append(h('p', 'cd-readings', readingsOf(card).join('・')));
  page.column.append(h('p', 'cd-gloss', card.glossJa));
  if (look.english) page.column.append(...englishLines(card));
  page.column.append(explanationLine(card, look, opts));
  room.append(button(t('目次へ', 'To contents'), 'cd-btn', () => {
    ui.screen = 'index';
    paint(opts.host, opts, loadState(opts.storage));
  }));
}

function ensureCss() {
  if (!document.querySelector('link[data-context-fonts]')) {
    const fonts = document.createElement('link');
    fonts.rel = 'stylesheet';
    fonts.href = new URL('../../fonts.css', import.meta.url).href;
    fonts.dataset.contextFonts = '1';
    document.head.append(fonts);
  }
  if (document.querySelector('link[data-context-deck]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./context-deck.css', import.meta.url).href;
  link.dataset.contextDeck = '1';
  document.head.append(link);
}

export function render(host, opts = {}) {
  ensureCss();
  const storage = opts.storage || localStorage;
  const state = loadState(storage);
  // one schedule policy on every surface: the learner's own when the host passes it, the pin otherwise
  paint(host, { ...opts, host, storage, scheduler: opts.learner ? createScheduler(fsrsApi, pin, opts.learner) : scheduler }, state);
}
