/**
 * Portable study engine for one Bunki context deck.
 *
 * The deck file is content. This module is the scheduler and the cloze.
 * Neither knows about the corridor's learner store. A host (the bookshelf
 * room, the standalone page, a test) supplies time, storage, and FSRS.
 */

import * as srsCore from '../../modules/srs-days.mjs';
import { formatCorridorPauseWords } from '../../modules/srs-ui-copy.mjs';

export const DECK_FORMAT = 'bunki-srs-deck';
export const STATE_FORMAT = 'bunki-srs-deck-state';
export const DECK_VERSION = 1;
export const STATE_VERSION = 1;

const SENTENCE_END = /[。！？]$/u;
const WORD_CHAR = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

export function codePoints(value) {
  return Array.from(value);
}

export function paragraphOf(card) {
  return card.sentences.join('');
}

export function sentenceCount(card) {
  return card.sentences.length;
}

/**
 * Blank the single occurrence of `target`. The blank scales with the
 * target so a one-character word and a long compound are not the same hole.
 */
export function clozeParagraph(paragraph, target) {
  const at = paragraph.indexOf(target);
  if (at < 0) {
    throw new Error(`target missing from paragraph: ${target}`);
  }
  if (paragraph.indexOf(target, at + target.length) !== -1) {
    throw new Error(`target occurs more than once: ${target}`);
  }
  const width = Math.min(10, Math.max(2, codePoints(target).length));
  const blank = `［${'　'.repeat(width)}］`;
  return `${paragraph.slice(0, at)}${blank}${paragraph.slice(at + target.length)}`;
}

export function markedParagraph(paragraph, target) {
  const at = paragraph.indexOf(target);
  if (at < 0) return paragraph;
  return {
    before: paragraph.slice(0, at),
    target,
    after: paragraph.slice(at + target.length),
  };
}

function isWordChar(ch) {
  return ch !== '' && WORD_CHAR.test(ch);
}

const HIRAGANA_PARTICLE = new Set(['が', 'を', 'に', 'へ', 'と', 'で', 'は', 'も', 'の', 'や', 'ね', 'よ', 'ば']);

function isKatakanaChar(ch) {
  return /\p{Script=Katakana}/u.test(ch) || ch === 'ー';
}

function scriptOf(text) {
  const chars = codePoints(text);
  if (chars.every((ch) => /\p{Script=Hiragana}/u.test(ch))) return 'hiragana';
  if (chars.every((ch) => isKatakanaChar(ch))) return 'katakana';
  if (chars.some((ch) => /\p{Script=Han}/u.test(ch))) return 'han';
  return 'other';
}

/**
 * The cloze span must be the whole target, not a piece of a longer token.
 * Hiragana and katakana targets need a hard edge on both sides (so なお is
 * not the start of なおかつ). Kanji targets may take hiragana inflection
 * after them (見分けるには) but may not sit inside another kanji word.
 */
export function clozeSpanIsBounded(paragraph, target) {
  const at = paragraph.indexOf(target);
  if (at < 0) return false;
  const chars = codePoints(paragraph);
  const targetChars = codePoints(target);
  let start = 0;
  let index = 0;
  for (let i = 0; i < chars.length; i += 1) {
    if (index === at) {
      start = i;
      break;
    }
    index += chars[i].length;
  }
  const end = start + targetChars.length;
  const before = start === 0 ? '' : chars[start - 1];
  const after = end >= chars.length ? '' : chars[end];
  const kind = scriptOf(target);
  const beforeOk =
    before === '' ||
    !isWordChar(before) ||
    ((kind === 'hiragana' || kind === 'katakana') && HIRAGANA_PARTICLE.has(before)) ||
    (kind === 'han' && !/\p{Script=Han}|\p{Script=Katakana}/u.test(before));
  const afterOk =
    after === '' ||
    !isWordChar(after) ||
    ((kind === 'hiragana' || kind === 'katakana') && HIRAGANA_PARTICLE.has(after)) ||
    (kind === 'katakana' && /\p{Script=Hiragana}/u.test(after)) ||
    (kind === 'han' && !/\p{Script=Han}|\p{Script=Katakana}/u.test(after));
  return beforeOk && afterOk;
}

function fail(errors, message) {
  errors.push(message);
}

function checkCard(card, index, errors) {
  const where = `cards[${index}]`;
  if (!card || typeof card !== 'object') {
    fail(errors, `${where} is not an object`);
    return;
  }
  for (const key of ['id', 'target', 'reading', 'glossJa', 'glossEn', 'sentences']) {
    if (typeof card[key] !== 'string' && key !== 'sentences') {
      fail(errors, `${where}.${key} must be a string`);
    }
  }
  if (typeof card.id === 'string' && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(card.id)) {
    fail(errors, `${where}.id must be a lowercase slug`);
  }
  if (typeof card.target === 'string' && card.target.length === 0) {
    fail(errors, `${where}.target is empty`);
  }
  if (!Array.isArray(card.sentences)) {
    fail(errors, `${where}.sentences must be an array`);
    return;
  }
  if (card.sentences.length < 3 || card.sentences.length > 5) {
    fail(errors, `${where} (${card.target}) needs 3–5 sentences, has ${card.sentences.length}`);
  }
  card.sentences.forEach((sentence, sentenceIndex) => {
    if (typeof sentence !== 'string' || !SENTENCE_END.test(sentence)) {
      fail(errors, `${where}.sentences[${sentenceIndex}] must end with 。！ or ？`);
    }
  });
  if (card.note != null && typeof card.note !== 'string') {
    fail(errors, `${where}.note must be a string or null`);
  }
  if (card.seeAlso != null && !Array.isArray(card.seeAlso)) {
    fail(errors, `${where}.seeAlso must be an array`);
  }
  if (typeof card.target === 'string' && Array.isArray(card.sentences)) {
    const paragraph = paragraphOf(card);
    const chars = codePoints(paragraph).length;
    if (chars < 70 || chars > 420) {
      fail(errors, `${where} (${card.target}) paragraph length ${chars} is outside 70–420`);
    }
    const occurrences = paragraph.split(card.target).length - 1;
    if (occurrences !== 1) {
      fail(errors, `${where} (${card.target}) occurs ${occurrences} times`);
    } else if (!clozeSpanIsBounded(paragraph, card.target)) {
      fail(errors, `${where} (${card.target}) cloze span is glued to another word`);
    }
    if (/[A-Za-z]/.test(paragraph)) {
      fail(errors, `${where} (${card.target}) paragraph contains Latin letters`);
    }
  }
}

export function validateDeck(deck) {
  const errors = [];
  if (!deck || deck.format !== DECK_FORMAT || deck.version !== DECK_VERSION) {
    fail(errors, 'deck format/version mismatch');
  }
  if (typeof deck.id !== 'string' || deck.id.length === 0) fail(errors, 'deck.id missing');
  if (!Array.isArray(deck.cards) || deck.cards.length === 0) fail(errors, 'deck.cards missing');
  const cards = Array.isArray(deck.cards) ? deck.cards : [];
  const ids = new Set();
  const targets = new Map();
  for (let i = 0; i < cards.length; i += 1) {
    checkCard(cards[i], i, errors);
    if (cards[i] && typeof cards[i].id === 'string') {
      if (ids.has(cards[i].id)) fail(errors, `duplicate id ${cards[i].id}`);
      ids.add(cards[i].id);
    }
    if (cards[i] && typeof cards[i].target === 'string') {
      if (targets.has(cards[i].target)) fail(errors, `duplicate target ${cards[i].target}`);
      targets.set(cards[i].target, cards[i]);
    }
  }
  for (const card of cards) {
    if (!card || !Array.isArray(card.seeAlso)) continue;
    for (const otherId of card.seeAlso) {
      if (!ids.has(otherId)) fail(errors, `${card.id} seeAlso missing ${otherId}`);
      const other = cards.find((candidate) => candidate.id === otherId);
      if (other && !(other.seeAlso || []).includes(card.id)) {
        fail(errors, `${card.id} seeAlso ${otherId} is not returned`);
      }
    }
    for (const [otherTarget, other] of targets) {
      if (other === card || otherTarget === card.target) continue;
      if (otherTarget.includes(card.target) && paragraphOf(card).includes(otherTarget)) {
        fail(errors, `${card.id} contains the longer target ${otherTarget}`);
      }
    }
  }
  return errors;
}

function stableHash(text) {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  return hash >>> 0;
}

/**
 * The authored sentence always introduced the word first, so every gap sat
 * on the opening line. Slide that sentence later. Sentences that point
 * backward (その, この, …) stay after the word. The cut is stable per card.
 */
export function placeCloze(card) {
  const sentences = [...card.sentences];
  const targetAt = sentences.findIndex((sentence) => sentence.includes(card.target));
  if (targetAt < 0) return { ...card, sentences };
  const others = sentences.filter((_, index) => index !== targetAt);
  const backward = /^(その|この|それ|これ|本人|前者|後者|同じ|そこでは|その後|それでも)/;
  const leadable = others.filter((sentence) => !backward.test(sentence));
  const tied = others.filter((sentence) => backward.test(sentence));
  const weights = [];
  for (let i = 0; i <= leadable.length; i += 1) weights.push(i === 0 ? 1 : (i + 1) * (i + 1));
  const sum = weights.reduce((total, weight) => total + weight, 0);
  let roll = stableHash(card.id) % sum;
  let before = leadable.length;
  for (let i = 0; i < weights.length; i += 1) {
    roll -= weights[i];
    if (roll < 0) {
      before = i;
      break;
    }
  }
  return {
    ...card,
    sentences: [
      ...leadable.slice(0, before),
      sentences[targetAt],
      ...leadable.slice(before),
      ...tied,
    ],
  };
}

export function assembleDeck(cards, meta) {
  const deck = {
    format: DECK_FORMAT,
    version: DECK_VERSION,
    id: meta.id,
    titleJa: meta.titleJa,
    titleEn: meta.titleEn,
    style: 'mcd-paragraph',
    newPerDay: meta.newPerDay,
    provenance: meta.provenance,
    cards: cards.map((card) => {
      const placed = placeCloze(card);
      return {
        id: placed.id,
        target: placed.target,
        reading: placed.reading,
        readings: placed.readings ? [...placed.readings] : [placed.reading],
        glossJa: placed.glossJa,
        glossEn: placed.glossEn,
        sentences: [...placed.sentences],
        note: placed.note ?? null,
        seeAlso: placed.seeAlso ? [...placed.seeAlso] : [],
      };
    }),
  };
  const errors = validateDeck(deck);
  if (errors.length) {
    const error = new Error(`deck failed validation\n${errors.join('\n')}`);
    error.errors = errors;
    throw error;
  }
  return deck;
}

/** the scheduler, built by the app's one schedule owner (srs-core.mjs): the pin, with the learner's own policy when
 * the host passes it */
export function createScheduler(fsrsApi, pin, learner = null) {
  return srsCore.createScheduler(fsrsApi, pin, learner);
}
/** the sitting rule, the due gate and the close, from the same owner */
export const { nextStep, servable, sittingTally, closeLines, waitWords, LEARN_AHEAD_MS, buriedWords } = srsCore;
/**
 * The sitting's next card when the learner chose, at the close, to review the learning steps now (ahead). The choice
 * covers `pass`: the cards that were waiting when it was pressed. A card leaves the pass once it is remembered (passAfter),
 * so an answer of Good is never followed by the same card; it comes back when its step falls due.
 */
export function nextInPass({ now, queue = [], learning = [], ahead = false, pass = null }) {
  const step = nextStep({ now, queue, learning });
  if (!step.pause || !ahead) return step;
  const early = nextStep({ now, learning: pass ? learning.filter((l) => pass.has(l.id)) : learning, ahead: true });
  return early.show === undefined ? step : early;
}
/** the pass after an answer: only Again keeps (or puts) a card in it */
export function passAfter(pass, id, rating) {
  if (!pass) return pass;
  const left = new Set(pass);
  if (rating === RATINGS.again) left.add(id);
  else left.delete(id);
  return left;
}
export function pauseWords(pause, lang = 'en', now = new Date()) {
  return formatCorridorPauseWords(srsCore.pauseWords(pause, lang, now), pause, lang, now);
}
/** burying across surfaces for today: (card) => true when its word (target and reading) was answered elsewhere today */
export function buriedToday(storage, now) {
  const answered = srsCore.answeredToday(storage, now);
  return (card) => srsCore.buriedHere(answered, card.target, card.reading, 'context');
}
/** the one plain line a refused grade shows (practice continues); shared by every surface (srs-core) */
export const refusalWords = srsCore.refusalWords;
/**
 * One grade under the shared answer admission (HOOKS-SPEC §3.6): admitted under the one Web Lock (none:
 * 'no-shared-admission'); the ledger read fresh; change(fresh, now) is the host's own gate and grade (null refuses:
 * 'refused'); a word answered on another surface since the card was shown rests unless the card is in its learning
 * steps ('answered-elsewhere'); the word's mark is reserved before the ledger is saved ('mark-unavailable' when it
 * cannot be written); a save that stores nothing ('failed') releases a reservation this grade inserted.
 * Returns { result, fresh, next, now }.
 */
export async function admitContextGrade({ locks, storage, card, load, save, change, clock = () => new Date() }) {
  let result = null;
  let fresh = null;
  let next = null;
  const admitted = await srsCore.admitAnswer({
    locks,
    clock,
    storage,
    where: 'context',
    commit: async ({ now, answered, reserve }) => {
      fresh = load();
      next = change(fresh, now);
      if (!next) {
        result = 'refused';
        return { outcome: 'not-published' };
      }
      const stored = fresh.cards[card.id] ?? null;
      const inSteps = !!stored && (stored.state === srsCore.LEARNING || stored.state === srsCore.RELEARNING);
      if (!inSteps && srsCore.buriedHere(answered, card.target, card.reading, 'context')) {
        result = 'answered-elsewhere';
        return { outcome: 'not-published' };
      }
      if (!reserve(srsCore.wordIdentity(card.target, card.reading))) {
        result = 'mark-unavailable';
        return { outcome: 'not-published' };
      }
      // a save that stores nothing (a full or refused storage) is not published
      if (!save(next)) {
        result = 'failed';
        return { outcome: 'not-published' };
      }
      result = 'graded';
      return { outcome: 'published' };
    },
  });
  return admitted.admitted ? { result, fresh, next, now: admitted.now } : { result: 'no-shared-admission', fresh: null, next: null, now: null };
}

function reviveCard(stored, TypeConvert) {
  return TypeConvert.card({
    due: stored.due,
    stability: stored.stability,
    difficulty: stored.difficulty,
    elapsed_days: stored.elapsed_days,
    scheduled_days: stored.scheduled_days,
    learning_steps: stored.learning_steps,
    reps: stored.reps,
    lapses: stored.lapses,
    state: stored.state,
    last_review: stored.last_review ?? undefined,
  });
}

function freezeCard(card, introducedAt) {
  return {
    due: card.due instanceof Date ? card.due.toISOString() : new Date(card.due).toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review
      ? card.last_review instanceof Date
        ? card.last_review.toISOString()
        : new Date(card.last_review).toISOString()
      : null,
    introducedAt,
  };
}

export function emptyState(deckId) {
  return { format: STATE_FORMAT, version: STATE_VERSION, deckId, cards: {} };
}

const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const isDate = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const isThisLedger = (raw, deck) =>
  isObject(raw) && raw.format === STATE_FORMAT && raw.version === STATE_VERSION && raw.deckId === deck.id;

/** a stored card the scheduler can read back whole: a readable due date, finite numbers, a known FSRS state */
function isCardRecord(stored) {
  if (!isObject(stored) || !isDate(stored.due)) return false;
  if (stored.last_review != null && !isDate(stored.last_review)) return false;
  for (const key of ['stability', 'difficulty', 'reps', 'lapses']) if (!Number.isFinite(stored[key])) return false;
  return Number.isInteger(stored.state) && stored.state >= 0 && stored.state <= 3;
}

/**
 * The stored ledger, cleaned. A ledger of another deck, format or version is not read at all. A whole record of a card
 * that is no longer in the deck (an orphan) is kept, so a later deck that brings the card back finds its history.
 * Orphans are inert: every queue and count below walks the deck's own cards. Whatever is left out here is set aside by
 * readLedger before anything is saved over it.
 */
export function normalizeState(raw, deck) {
  if (!isThisLedger(raw, deck)) return emptyState(deck.id);
  const known = new Set(deck.cards.map((card) => card.id));
  const cards = {};
  for (const [id, stored] of Object.entries(isObject(raw.cards) ? raw.cards : {})) {
    const readable = known.has(id)
      ? isObject(stored) && isDate(stored.due) && typeof stored.reps === 'number'
      : isCardRecord(stored);
    if (readable) cards[id] = stored;
  }
  return { format: STATE_FORMAT, version: STATE_VERSION, deckId: deck.id, cards };
}

/**
 * What a file offered for import holds, without changing anything.
 * reason: null when ok, else 'not-json' | 'not-this-ledger' | 'wrong-version' | 'empty' | 'bad-card'.
 */
export function inspectLedger(text, deck) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'not-json', cards: 0 };
  }
  const cards = isObject(raw) && isObject(raw.cards) ? Object.values(raw.cards) : [];
  const no = (reason) => ({ ok: false, reason, cards: cards.length });
  if (!isObject(raw) || raw.format !== STATE_FORMAT || raw.deckId !== deck.id) return no('not-this-ledger');
  if (raw.version !== STATE_VERSION) return no('wrong-version');
  if (!cards.length) return no('empty');
  if (!cards.every(isCardRecord)) return no('bad-card');
  return { ok: true, reason: null, cards: cards.length };
}

/** where a stored ledger this deck could not read whole is set aside, and where the ledgers that imports replaced are */
export const quarantineKey = (key) => `${key}:quarantine`;
export const beforeImportKey = (key) => `${key}:before-import`;
/** the first copy set aside under a key, then :2, :3 and so on, without a gap */
const copyKey = (base, n) => (n === 1 ? base : `${base}:${n}`);

/** copy a text aside; an earlier, different one is never written over. False when it could not be stored. */
function setAside(storage, base, text) {
  try {
    for (let n = 1; ; n += 1) {
      const at = copyKey(base, n);
      const held = storage.getItem(at);
      if (held === text) return true;
      if (held != null) continue;
      storage.setItem(at, text);
      return storage.getItem(at) === text;
    }
  } catch {
    return false;
  }
}

/**
 * The deck's stored ledger. When the text is there but cannot be read whole (another format or version, or damaged
 * records), it is copied to the quarantine key first, so the next save cannot erase it: setAside. When it could not be
 * copied, or storage cannot be read, blocked: nothing may be saved over what is there.
 */
export function readLedger(storage, key, deck) {
  let text;
  try {
    text = storage.getItem(key);
  } catch {
    return { state: emptyState(deck.id), setAside: false, blocked: true };
  }
  let raw = null;
  try {
    raw = JSON.parse(text);
  } catch {
    /* an unreadable text is set aside below */
  }
  const state = normalizeState(raw, deck);
  if (text == null || text === 'null') return { state, setAside: false, blocked: false };
  const whole =
    isThisLedger(raw, deck) && isObject(raw.cards) && Object.keys(raw.cards).length === Object.keys(state.cards).length;
  if (whole) return { state, setAside: false, blocked: false };
  const kept = setAside(storage, quarantineKey(key), text);
  return { state, setAside: kept, blocked: !kept };
}

/** true when stored; a full storage, or a stored ledger that could not be set aside, leaves the ledger as it was */
export function writeLedger(storage, key, deck, state) {
  if (readLedger(storage, key, deck).blocked) return false;
  try {
    storage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** set the present ledger aside beside those that earlier imports replaced. False: it may not be replaced now. */
function setPresentAside(storage, key) {
  try {
    const present = storage.getItem(key);
    return present == null || setAside(storage, beforeImportKey(key), present);
  } catch {
    return false;
  }
}

/**
 * Put an inspected file in the ledger's place. The present ledger is set aside first (setPresentAside). Anything that
 * fails leaves the stored ledger as it was: { ok: false, reason } ('no-room', or inspectLedger's reason).
 */
export function importLedger(storage, key, deck, text) {
  const seen = inspectLedger(text, deck);
  if (!seen.ok) return seen;
  const noRoom = { ...seen, ok: false, reason: 'no-room' };
  if (!setPresentAside(storage, key)) return noRoom;
  const state = normalizeState(JSON.parse(text), deck);
  return writeLedger(storage, key, deck, state) ? { ...seen, state } : noRoom;
}

/** when a stored card was last answered, in ms; 0 without a date */
const answeredAt = (stored) => Date.parse(stored.last_review) || 0;
/** whether this ledger goes on from an earlier one: each card is there, first answered at the same instant and last
 * answered no earlier */
const goesOnFrom = (state, cards) =>
  Object.entries(cards).every(([id, was]) => {
    const stored = state.cards[id];
    return !!stored && stored.introducedAt === was.introducedAt && answeredAt(stored) >= answeredAt(was);
  });

/**
 * The ledgers that imports replaced, the latest answer first: [{ text, cards, last }], last in ms, 0 without a date. One
 * that `state`, the ledger in place, goes on from is left out: putting it back would only take answers away.
 */
export function replacedLedgers(storage, key, deck, state) {
  const found = [];
  try {
    for (let n = 1; ; n += 1) {
      const text = storage.getItem(copyKey(beforeImportKey(key), n));
      if (text == null) break;
      let raw = null;
      try {
        raw = JSON.parse(text);
      } catch {
        /* no ledger to offer */
      }
      const { cards } = normalizeState(raw, deck);
      if (goesOnFrom(state, cards)) continue;
      const records = Object.values(cards);
      found.push({ text, cards: records.length, last: Math.max(...records.map(answeredAt)) });
    }
  } catch {
    /* no storage to read */
  }
  return found.sort((a, b) => b.last - a.last);
}

/** Put a replaced ledger back as it was; the one in its place is set aside in its turn. False: no room, nothing changed. */
export function putBackLedger(storage, key, text) {
  if (!setPresentAside(storage, key)) return false;
  try {
    storage.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

/** cards first shown on that day; with a deck, only that deck's cards count (orphans do not) */
export function introducedOnDay(state, day, deck = null) {
  const records = deck ? deck.cards.map((card) => state.cards[card.id]).filter(Boolean) : Object.values(state.cards);
  return records.filter((card) => card.introducedAt && srsCore.dayOf(new Date(card.introducedAt)) === day).length;
}

/**
 * Due reviews first, then new cards up to the daily introduction cap.
 * Nothing is written: opening a queue is not a review.
 */
export function studyQueue(deck, state, now) {
  const day = srsCore.dayOf(now);
  const room = Math.max(0, deck.newPerDay - introducedOnDay(state, day, deck));
  const due = [];
  for (const card of deck.cards) {
    const stored = state.cards[card.id];
    if (!stored) continue;
    if (srsCore.servable(stored, now)) due.push(card);
  }
  due.sort((a, b) => new Date(state.cards[a.id].due) - new Date(state.cards[b.id].due) || a.id.localeCompare(b.id));
  const fresh = [];
  for (const card of deck.cards) {
    if (fresh.length >= room) break;
    if (!state.cards[card.id]) fresh.push(card);
  }
  return { due, fresh, queue: [...due, ...fresh] };
}

export function counts(deck, state, now) {
  const queue = studyQueue(deck, state, now);
  let learning = 0;
  for (const card of deck.cards) {
    const stored = state.cards[card.id];
    if (stored && (stored.state === 1 || stored.state === 3)) learning += 1;
  }
  const unseen = deck.cards.filter((card) => !state.cards[card.id]).length;
  return {
    total: deck.cards.length,
    unseen,
    learning,
    due: queue.due.length,
    newToday: queue.fresh.length,
    queued: queue.queue.length,
  };
}

/**
 * Apply one FSRS grade. `now` is the review instant. The first grade stamps
 * `introducedAt`; later grades keep it.
 */
export function grade(fsrsApi, scheduler, state, cardId, rating, now) {
  const stored = state.cards[cardId] ?? null;
  // the review-time clamp the pin names: a clock behind the card's last review grades at that review
  const at = srsCore.reviewInstant(stored?.last_review, now);
  const before = stored
    ? reviveCard(stored, fsrsApi.TypeConvert)
    : fsrsApi.createEmptyCard(at);
  const scheduled = scheduler.next(before, at, rating);
  const introducedAt = stored?.introducedAt || at.toISOString();
  return {
    ...state,
    cards: {
      ...state.cards,
      [cardId]: freezeCard(scheduled.card, introducedAt),
    },
  };
}

/** what each answer would schedule, from now, for the seals' times (ms by rating 1–4) */
export function preview(fsrsApi, scheduler, state, cardId, now) {
  const stored = state.cards[cardId] ?? null;
  const at = srsCore.reviewInstant(stored?.last_review, now);
  const before = stored ? reviveCard(stored, fsrsApi.TypeConvert) : fsrsApi.createEmptyCard(at);
  const all = scheduler.repeat(before, at);
  const out = {};
  for (const rating of [1, 2, 3, 4]) out[rating] = new Date(all[rating].card.due).getTime() - now.getTime();
  return out;
}

export function basicTsv(deck) {
  const lines = ['id\tfront\tback'];
  for (const card of deck.cards) {
    const paragraph = paragraphOf(card);
    const front = clozeParagraph(paragraph, card.target);
    const readings = (card.readings || [card.reading]).join('・');
    const back = [
      card.target,
      readings,
      card.glossJa,
      card.glossEn,
      paragraph,
      card.note || '',
    ].join('\n');
    lines.push([card.id, front, back].map(tsvField).join('\t'));
  }
  return `${lines.join('\n')}\n`;
}

function tsvField(value) {
  return String(value).replaceAll('\t', ' ').replaceAll('\r', '');
}

export const RATINGS = {
  again: 1,
  hard: 2,
  good: 3,
  easy: 4,
};
