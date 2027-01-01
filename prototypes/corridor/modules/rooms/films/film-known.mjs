/** What the app knows of the learner's words, asked about a film: does he know this word, which one of a line a card should
 * ask for, which ones are new, how many of a whole film he knows. The words themselves, and the entry each one opens, are
 * those of the doors he touches (modules/line-readings.mjs). What it needs of the app is handed in by corridor.js (film-keep.mjs,
 * handIn); it writes nothing and draws nothing. */
import { planSafeClozePrompt } from '../../cloze-annotation-guard.mjs';
import { handIn, inSlices, lineReadings } from '../../line-readings.mjs';
import { filmApp as app } from './film-keep.mjs';

const SPOKEN = /[\p{L}\p{N}ー々〆ヶ]/u;
const setOf = (words) => new Set(words.split(' '));
/** Words of every other sentence: counted, and never what a line is kept for. */
const LIGHT = setOf('する いたす 致す ある いる なる 有る 在る 居る いい 良い よい 好い');
/** Words a sentence seldom tells by what is left of it. */
const LOOSE = setOf('ため 時 とき 日 中 方');
const NUMBER = /^[0-9０-９一二三四五六七八九十百千万何数]+/u;
const WHOLE_LETTERS = 12;

/**
 * The words of one line, in order: { at, end, text, door, id, reading, seq?, kind, level, common, number, loose, glosses }.
 * `text` is the word without its ending (食べ), and `door` what he touches ({ at, text: 食べちゃった }).
 * kind: 'word' | 'name' | 'number' | 'small' (a particle, an ending, a greeting).
 */
export function wordsIn(text) {
  handIn(app);
  return lineReadings.words(text).map(({ at, end, from, to, record, kind, level, ...word }) => {
    // よかった and よくない open 良い, and are what becomes of いい
    const good = word.id === '良い' && text.charAt(from) === 'よ' && 'いい';
    const [id, r] = [good || word.id, good || word.r];
    const parts = String(record?.p || '').split(' · ');
    const quick = app.D.dict?.[id];
    return {
      at: from,
      end: to,
      text: text.slice(from, to),
      door: { at, text: text.slice(at, end) },
      id,
      reading: r,
      ...(record?.seq ? { seq: String(record.seq) } : {}),
      // 人, 前: the app's own doors keep them as じん and ぜん, which are parts of other words
      ...(quick?.r !== r && /^(?:n-)?(?:suf|pref)/u.test(quick?.p ?? '')
        ? { cardAs: quick.r }
        : {}),
      kind,
      level,
      common: !!quick,
      number: NUMBER.test(text.slice(from, to)) && !parts.includes('adverb'),
      loose: LOOSE.has(id) || /^(?:adverb|pronoun|adj-pn)/u.test(parts[0]),
      glosses: record?.m ?? [],
    };
  });
}

/** Everything wordsIn reads, fetched. → true when all of it came */
export function readyFor(texts) {
  handIn(app);
  return lineReadings.rows(texts).catch(() => false);
}

/**
 * What counts as known, and nothing else does:
 *   - the word's own card is recalled now (wordDepth: "recalled" or "owned": in review, stable for 7 days or more, and a
 *     chance of 9 in 10 to remember it today), in this reading and this entry; or
 *   - he said "I know this" of it and has not taken that back; or
 *   - it was asked outside the schedule (lesson, drill, reading check) twice or more and never missed (learnerModel).
 * Met, looked up, kept or only once answered is not known. "Not yet" wins until he recalls the word in a review after it,
 * as the app's own dot reads it.
 */
export function knows(word, { now = Date.now(), model = null } = {}) {
  const { id } = word;
  const depths = depthsOf(word, now);
  const says = (word) => depths.some(({ said }) => said === word);
  if (depths.some(({ depth }) => depth === 'recalled' || depth === 'owned') || says('known'))
    return true;
  const asked = model?.nodes?.[`word:${id}`];
  if (says('not-yet') || !asked || asked.kinds?.review) return false;
  return asked.measured >= 2 && asked.right === asked.seen;
}

/** What the app's own record says of this word, in its reading and entry, and as the card for it may be written. */
function depthsOf({ id, seq, reading, cardAs }, now) {
  const nodes = [{ t: 'word', id, ...(seq ? { seq } : {}), reading }];
  if (cardAs) nodes.push({ t: 'word', id, reading: cardAs });
  return nodes.map((node) => app.wordDepth(node, app.S, now) ?? {});
}

/** Of these words the one a kept line should ask for: one he doesn't know, no name, and of several the one that is used
 * most (the first lists of words first, then what the small dictionary has, then the rest). With a level chosen in the app,
 * words below it come last, for it is his own word that he is past them. Two alike: an adverb or a word like 彼 or ため
 * after the others, for the rest of the sentence seldom tells which one it was; then the one said first. */
export function worthMost(words, { level = null } = {}) {
  const past = (word) => level !== null && word.level !== null && word.level > level;
  const rank = (word) =>
    (word.number ? 1000 : 0) +
    (word.loose ? 0.5 : 0) +
    (past(word) ? 100 + word.level : word.level ? 5 - word.level : word.common ? 5 : 6);
  return words
    .filter((word) => word.kind === 'word' && !word.known && !LIGHT.has(word.id))
    .reduce((best, word) => (best && rank(best) <= rank(word) ? best : word), null);
}

const bare = (text) =>
  text
    .toLowerCase()
    .replace(/\([^)]*\)/gu, '')
    .replace(/^(?:to|the|an?) /u, '')
    .trim();

const hiragana = (text) =>
  text.replace(/[ァ-ヶ]/gu, (sign) => String.fromCodePoint(sign.codePointAt(0) - 0x60));

/** True when what is left of the line says the word that is missing: again, in its reading, or in English. A reading in
 * brackets right behind the word doesn't count: the card hides it with the word (renderReview, afterReading). */
function givenAway(text, { at, end, reading, glosses, id }, words) {
  const note = app.phoneticAnnotationRanges(text).find(([open]) => open === end)?.[1] ?? end;
  const rest = `${text.slice(0, at)}\n${text.slice(note)}`;
  const said = text.slice(at, end);
  const others = words.filter((word) => word.at !== at);
  if (rest.includes(said) || others.some((word) => word.id === id && word.kind !== 'small'))
    return true;
  const kana = hiragana(reading);
  // いえ in いいえ is no answer, よやく in any sentence is one
  if (kana.length > 2 && hiragana(rest).includes(kana)) return true;
  if (kana.length === 2 && others.some((word) => hiragana(word.text) === kana)) return true;
  const latin = ` ${(rest.toLowerCase().match(/[a-z']+/gu) ?? []).join(' ')} `;
  if (latin.trim() && glosses.some((gloss) => bare(gloss) && latin.includes(` ${bare(gloss)} `)))
    return true;
  const tokens = [
    { s: text.slice(0, at), r: '' },
    { s: said, r: reading },
    { s: text.slice(note), r: '' },
  ].filter(({ s }) => s);
  return planSafeClozePrompt(tokens, (token) => token.s === said && token.r === reading, [reading])
    .withhold;
}

/**
 * Where a kept line has its gap: { start, end, by: 'touched' | 'worth' | 'whole' }, or null when there is none to ask for.
 * The word he touched last comes before every other; `words` are wordsIn(text), each with its `known`.
 */
export function gapIn(text, words, { touched = null, level = null } = {}) {
  const safe = (word) => !givenAway(text, word, words);
  const gap = (word, by) => ({ start: word.at, end: word.end, by });
  const his =
    touched && words.filter((word) => word.door.text === touched || word.text === touched);
  const wish = his && (his.find((word) => word.kind !== 'small' && safe(word)) ?? his.find(safe));
  if (wish) return gap(wish, 'touched');
  const best = worthMost(words.filter(safe), { level });
  if (best) return gap(best, 'worth');
  const letters = [...text.matchAll(new RegExp(SPOKEN, 'gu'))];
  if (!letters.length || letters.length > WHOLE_LETTERS) return null;
  return {
    start: letters[0].index,
    end: letters.at(-1).index + letters.at(-1)[0].length,
    by: 'whole',
  };
}

const DICTIONARY_WAIT = 2_000;

/** wordsIn, each word with whether he knows it now. */
function wordsHeKnows(text, asked) {
  return wordsIn(text).map((word) => ({
    ...word,
    known: word.kind === 'word' && knows(word, asked),
  }));
}

/** The gap of one line for this learner, now. A dictionary that doesn't answer is waited for two seconds, no longer.
 * → { gap, all }: all is true when there are words in it and he knows every one */
export async function gapFor(text, { touched = null } = {}) {
  let timer;
  await Promise.race([
    readyFor([text]),
    new Promise((go) => (timer = setTimeout(go, DICTIONARY_WAIT))),
  ]);
  clearTimeout(timer);
  const words = wordsHeKnows(text, { now: Date.now(), model: app.learnerModel() });
  const level = Number(String(app.learnerLevel() ?? '').slice(1)) || null;
  const real = words.filter(({ kind }) => kind === 'word');
  return {
    gap: gapIn(text, words, { touched, level }),
    all: real.length > 0 && real.every(({ known }) => known),
  };
}

/** The stretches of a line he doesn't know yet, for sure: [{ at, end }]. `knows` answers first. What it doesn't count as
 * known is marked only where the app has a ground for it: he met the word, keeps it, or said "not yet" of it; or he has
 * chosen a level and the word isn't from the lists below it. Without a level and without a trace nobody knows, and the word
 * stands as it is, like names, numbers and the words of every other sentence. Null when the dictionary hasn't answered. */
export async function newIn(text) {
  if (!app || !(await readyFor([text]))) return null;
  const level = Number(String(app.learnerLevel() ?? '').slice(1)) || null;
  const now = Date.now();
  const sure = (word) =>
    depthsOf(word, now).some(
      ({ depth, said }) => said === 'not-yet' || (depth && depth !== 'unmet'),
    ) ||
    (level !== null && !word.number && !LIGHT.has(word.id) && !(word.level > level));
  return wordsHeKnows(text, { now, model: modelNow() })
    .filter((word) => word.kind === 'word' && !word.known && sure(word))
    .map(({ door, end }) => ({ at: door.at, end }));
}

let lastModel = null; // { state, model }
/** learnerModel goes through everything he has ever answered: once, until something is added. */
function modelNow() {
  const state = knowledge();
  if (!lastModel || state.some((one, i) => one !== lastModel.state[i]))
    lastModel = { state, model: app.learnerModel() };
  return lastModel.model;
}

// ------------------------------------------------------------------ a whole film

const films = new WeakMap(); // the lines of a film as the room has them → { words, state, share }

/** The words said in a film, each once, by the dictionary's own headword: names, particles, endings and greetings are out,
 * and so are lines that stand for a sound. What is sung counts. Map of headword → { word, line }, the line being the first that says
 * it; null when the dictionary didn't answer. */
function filmOf(lines) {
  if (!films.has(lines)) {
    const film = { words: null, state: null, share: null };
    film.words = (async () => {
      const said = lines.filter(({ kind }) => kind !== 'sound');
      if (!(await readyFor(said.map(({ text }) => text)))) {
        films.delete(lines); // asked again the next time
        return null;
      }
      const words = new Map();
      await inSlices(said, (line) => {
        for (const word of wordsIn(line.text))
          if (word.kind === 'word' && !words.has(word.id)) words.set(word.id, { word, line });
      });
      return words;
    })();
    films.set(lines, film);
  }
  return films.get(lines);
}

/** What his knowledge stands on. While none of it changes, and the day is the same, a share stands. */
function knowledge() {
  const { S } = app;
  const roots = ['met', 'srs', 'taken', 'lists', 'revlog', 'obslog'].map((root) => S[root]);
  return [...roots, S.taken?.length, S.revlog?.length, S.obslog?.length, new Date().toDateString()];
}

/** How many words of a whole film he knows (see knows): { known, all }, each word once. Null when it can't be said. */
export async function shareOf(lines) {
  const film = filmOf(lines);
  const words = await film.words;
  if (!words?.size) return null;
  const state = knowledge();
  if (!film.share || state.some((one, i) => one !== film.state[i])) {
    const asked = { now: Date.now(), model: app.learnerModel() };
    let known = 0;
    await inSlices(words.values(), ({ word }) => {
      if (knows(word, asked)) known += 1;
    });
    Object.assign(film, { state, share: { known, all: words.size } });
  }
  return { ...film.share };
}

/** Those of today's words ({ id, seq? }) that are said in the film, in its order: [{ word, fromMs }], the second being the
 * first at which the word's sentence begins. */
export async function todayIn(lines, today) {
  const words = (await filmOf(lines).words) ?? new Map();
  return today
    .filter(({ id }) => words.has(id))
    .map((word) => ({ word, fromMs: words.get(word.id).line.fromMs }))
    .sort((a, b) => a.fromMs - b.fromMs);
}
