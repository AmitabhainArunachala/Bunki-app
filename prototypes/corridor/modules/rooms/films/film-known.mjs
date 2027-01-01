/** What the app knows of the learner's words, asked about a film: the words of a line, the one a kept line should ask for,
 * those he doesn't know yet, and how many of a whole film he knows. What it needs of the app is handed in by corridor.js (film-keep.mjs, handIn); it
 * borrows nothing, writes nothing and draws nothing. */
import { planSafeClozePrompt } from '../../cloze-annotation-guard.mjs';
import { filmApp as app } from './film-keep.mjs';

const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々〆ヶー]/u;
const HAN = /[\p{Script=Han}々〆ヶ]/u;
const KANA = /^[\p{Script=Hiragana}ー]+$/u;
const SPOKEN = /[\p{L}\p{N}ー々〆ヶ]/u;
/** Parts of speech that are no word to ask for: particles, endings, what joins or greets. */
const SMALL = new Set([
  'particle',
  'conjunction',
  'cop',
  'aux',
  'auxiliary verb',
  'aux-adj',
  'aux-v',
  'suffix',
  'n-suf',
  'prefix',
  'n-pref',
  'counter',
  'interjection',
  'expression',
]);
const setOf = (words) => new Set(words.split(' '));
/** The particles the app's own doors take for particles (japaneseLookupParticles in modules/dictionary.mjs; the test holds
 * the two alike), and the endings that stand alone when a sentence is cut. */
export const PARTICLES = setOf(
  'は が を に で と も の へ から まで より か ね よ や ずつ だけ しか さえ こそ ほど くらい ぐらい など ばかり でも とか けど けれど けれども ので のに',
);
const ENDINGS = setOf(
  'ませんでした ません ました ましょう まして ます なさい ながら たい たがる くなかった くない かった かったです くて ければ いです ' +
    'く ない ないで ずに ず ぬ させる せる される られる れる ている でいる てしまう でしまう ちゃう じゃう てください でください ' +
    'たら だら たり だり って いで んで て った いだ んだ た だ です でし でした じゃ よう しょう でしょう だろう かも かな たね たよ だね だよ だな たな',
);
const isSmall = (piece) => PARTICLES.has(piece) || ENDINGS.has(piece);
/** The kana that may finish the word before them, as the app reads them for its doors; none when a particle begins. */
function tailOf(order, i) {
  let tail = '';
  for (
    let next = i + 1;
    next < order.length && /^\p{Script=Hiragana}+$/u.test(order[next]);
    next += 1
  ) {
    if (next === i + 1 && PARTICLES.has(order[next])) break;
    tail += order[next];
  }
  return tail.slice(0, 10);
}
/** Words that only carry others: 見ること, 行くところ, 読んだもの. */
const CARRIERS = new Set(['こと', 'もの', 'よう', 'の', 'ところ', 'わけ', 'はず', 'ほう', 'さん']);
/** Words of every other sentence: counted, and never what a line is kept for. */
const LIGHT = new Set([
  'する',
  'ある',
  'いる',
  'なる',
  '有る',
  '在る',
  '居る',
  'いい',
  '良い',
  'よい',
  '好い',
]);
/** Words a sentence seldom tells by what is left of it. */
const LOOSE = new Set(['ため', '時', 'とき', '日', '中', '方']);
/** Verbs that only help after a て or で: 見ている, 来ちゃった, 忘れてしまう. */
const AFTER_TE = new Set([
  'いる',
  '居る',
  'ある',
  'おく',
  'しまう',
  'くれる',
  'もらう',
  'あげる',
  'みる',
  '見る',
  '来る',
  '行く',
  'いく',
  'くる',
]);
const COUNTED = /[0-9０-９一二三四五六七八九十百千万何数]$/u;
const NUMBER = /^[0-9０-９一二三四五六七八九十百千万何数]+/u;
const CALLED = /^(?:さん|くん|君|ちゃん|様|氏)/u;
const FAMILY = /[父母兄姉弟妹客皆奥孫嫁]/u;
const IS_THERE = /^い(?:る|ま[すし]|な[いか]|[てた](?!\p{Script=Han}))/u;
const LONGEST_JOIN = 4;
const WHOLE_LETTERS = 12;

/** The kana a verb or adjective can end on where its dictionary form has its last one (書く: 書か, 書き, 書い …). */
const TURNS = {
  う: 'わいうえおっ',
  く: 'かきくけこいっ',
  ぐ: 'がぎぐげごい',
  す: 'さしすせそ',
  つ: 'たちつてとっ',
  ぬ: 'なにぬねのん',
  ぶ: 'ばびぶべぼん',
  む: 'まみむめもん',
  る: 'らりるれろっ',
};

const partsOf = (record) =>
  String(record?.p || '')
    .split(' · ')
    .filter(Boolean);

/** Where a word said at `at` ends, by its dictionary form: 混ぜ of 混ぜて, 乾か of 乾かない, 約束 of 約束した; or 0 when the
 * form isn't what stands there. */
function endOf(text, at, form, parts) {
  const word = form.endsWith('する') && form.length > 2 ? form.slice(0, -2) : form;
  if (text.startsWith(word, at)) return at + word.length;
  const stem = word.slice(0, -1);
  if (!stem || !text.startsWith(stem, at)) return 0;
  const last = word.at(-1);
  const end = at + stem.length;
  const next = text.slice(end);
  if (last === 'い') return end + (/^く/u.test(next) ? 1 : /^(?:かっ|けれ)/u.test(next) ? 2 : 0);
  if (!Object.hasOwn(TURNS, last)) return 0;
  const one =
    last === 'る' &&
    (parts.includes('ichidan verb') ||
      parts.includes('kuru verb') ||
      (!parts.length && !/^[らりれっ]/u.test(next)));
  if (one) return end + (/^ろ(?!\p{L})/u.test(next) ? 1 : 0);
  return TURNS[last].includes(next[0]) ? end + 1 : 0;
}

/** The longest stretch from `at` that is this record's word, in any of its spellings; 0 when none stands there. */
function stretch(text, at, record) {
  const parts = partsOf(record);
  const forms = [
    record.head,
    record.r,
    record.alt,
    ...(record.written || []),
    ...(record.kana || []),
  ];
  return Math.max(0, ...forms.filter(Boolean).map((form) => endOf(text, at, String(form), parts)));
}

let segmenter = null;
/** The pieces as the app cuts and groups them for its doors (appendJapaneseLookup), each with what stands around it. */
function piecesOf(text) {
  segmenter ??= new Intl.Segmenter('ja', { granularity: 'word' });
  const groups = app.jaGroupSegments([...segmenter.segment(text)].map(({ segment }) => segment));
  const order = groups.flat();
  const notes = app.phoneticAnnotationRanges(text);
  const pieces = [];
  let offset = 0;
  for (const [g, group] of groups.entries())
    for (const [k, piece] of group.entries()) {
      const at = offset;
      offset += piece.length;
      pieces.push({
        at,
        end: offset,
        text: piece,
        joins: k > 0,
        before: group.slice(0, k).join(''),
        after: tailOf(order, pieces.length),
        open: JAPANESE.test(piece) && !notes.some(([from, to]) => at >= from && at < to),
      });
    }
  return pieces;
}

/** 重すぎ, 難しそう: a stem before these is the adjective's, whatever verb is written alike. */
function adjectiveOf(text, { at, end, text: piece }) {
  if (
    !HAN.test(piece) ||
    !/^(?:し?(?:すぎ|過ぎ|そう|さ(?!\p{Script=Han})|く|かっ|けれ))/u.test(text.slice(end))
  )
    return null;
  for (const ending of text[end] === 'し' ? ['しい'] : ['い'])
    if (app.D.dict?.[`${piece}${ending}`]?.p?.includes('i-adjective')) {
      const record = app.lookup(`${piece}${ending}`);
      return { record, end: stretch(text, at, record) };
    }
  return null;
}

/** What follows a godan stem when it is one (行か|ない, 会い|ます, 待と|う), so that 何か and 絵に stay what they are. */
const GODAN_GOES_ON =
  /^(?:[わかがさたなばまら](?:な[いくか]|[ぬずんれせ])|[いきぎしちにびみり](?:ま[すしせ]|た[いく]|なが|そう|し(?!か)|やす|にく|すぎ)|[えけげせてねべめれ](?:[ばるたて]|な[いくか]|ま[すしせ]|(?!\p{L}))|[おこごそとのぼもろ]う|[っい](?:[てた]|ちゃ|と[くい])|[んい](?:[でだ]|じゃ|ど[くい]))/u;
/** 行かないで, お会いします: a lone stem is the verb's, and not the noun written alike. */
function godanOf(text, { at, end, text: piece }) {
  if (!HAN.test(piece.at(-1)) || !GODAN_GOES_ON.test(text.slice(end))) return null;
  for (const last of Object.keys(TURNS)) {
    if (!/godan/u.test(app.D.dict?.[piece + last]?.p ?? '') || !TURNS[last].includes(text[end]))
      continue;
    const record = app.lookup(piece + last);
    return { record, end: stretch(text, at, record) };
  }
  return null;
}

/** 逃げろ, 抱え込んで: a stem that is also a noun (逃げ) is the verb's when a verb's ending or a second verb follows. */
function verbOf(text, { at, end, text: piece }, next) {
  const ends = /^(?:ろ|て|た(?!ち)|な[いくか]|ま[すしせ]|よう|ちゃ|られ|れば|そう|なが|すぎ)/u.test(
    text.slice(end),
  );
  const second = next?.open && next.joins && HAN.test(next.text[0]);
  if (!/\p{Script=Han}\p{Script=Hiragana}{1,2}$/u.test(piece) || !(ends || second)) return null;
  if (!app.D.dict?.[`${piece}る`]?.p?.includes('ichidan verb')) return null;
  const record = app.lookup(`${piece}る`);
  return { record, end: stretch(text, at, record), second };
}

/** The word that begins with this piece: the longest the dictionary has (落ち|着い, 天気|予報, 乾|か), else the piece's own. */
function wordFrom(text, pieces, i) {
  const first = pieces[i];
  const found = (piece, around) => {
    const record = app.japaneseLookupRecord(piece, around);
    return record?.head ? { record, end: stretch(text, first.at, record) } : null;
  };
  // います, いない, いる: to be there, though the small dictionary has いる only as "to be needed"
  if (/^い(?:る|ます|ない|た|て)?$/u.test(first.text) && IS_THERE.test(text.slice(first.at)))
    return { record: app.lookup('居る'), end: first.at + (text[first.at + 1] === 'る' ? 2 : 1) };
  const adjective = adjectiveOf(text, first);
  if (adjective) return adjective;
  const verb = verbOf(text, first, pieces[i + 1]);
  let own = verb ?? found(first.text, first);
  if (own && own.record.head === first.text) own = godanOf(text, first) ?? own;
  const listed = (piece) =>
    app.D.dict?.[piece] && partsOf(app.D.dict[piece]).some((part) => !SMALL.has(part));
  if (KANA.test(first.text) && first.text.length < 2) {
    // け|が, お|土産: a lone kana that is no particle begins a word the small dictionary has
    const next = pieces[i + 1];
    const whole = next?.open && !isSmall(first.text) && text.slice(first.at, next.end);
    return whole && listed(whole) ? { record: app.lookup(whole), end: next.end } : own;
  }
  const withNi = text.startsWith('に', first.end) && `${first.text}に`;
  if (withNi && app.D.dict?.[withNi]?.p?.startsWith('adverb'))
    return { record: app.lookup(withNi), end: first.end + 1 };
  for (let j = Math.min(pieces.length, i + LONGEST_JOIN) - 1; j > i; j -= 1) {
    const rest = pieces.slice(i + 1, j + 1);
    if (rest.some((one) => !one.open) || rest.slice(0, -1).some(({ text: one }) => isSmall(one)))
      continue;
    if (/^(?:i-adjective|adj-(?:ix|pn)|adverb)/u.test(own?.record.p ?? '')) break; // いい子, この辺, また明日: two words
    const last = pieces[j];
    // a kana piece after a word the dictionary has is its ending, or a particle
    if (KANA.test(last.text) && (isSmall(last.text) || KANA.test(first.text)) && own) continue;
    const joined = found(text.slice(first.at, last.end), { before: '', after: last.after });
    if (joined && joined.end > last.at && joined.end > (own?.end ?? 0)) return joined;
  }
  return own;
}

/** 人 and 前 by themselves: the small dictionary has them as じん and ぜん, which are parts of other words. Standing alone,
 * the noun written the same is meant (ひと, まえ). */
function aloneAs(text, { at, end }, record) {
  const form = text.slice(at, end);
  const part = partsOf(record);
  if (!part.length || !part.every((one) => SMALL.has(one)) || !/^\p{Script=Han}+$/u.test(form))
    return record;
  if (/[\p{Script=Han}\p{N}]/u.test(`${text.slice(0, at).at(-1) ?? ''}${text[end] ?? ''}`))
    return record;
  for (const row of app.D.dictionaryByForm?.get(form) ?? []) {
    if (row[1] !== form || !row[8]) continue;
    const noun = app.lookup(form, String(row[0]), row[2]);
    if (!partsOf(noun).length || partsOf(noun).some((one) => !SMALL.has(one)))
      return { ...noun, cardAs: record.r }; // the app's own door keeps the word under that reading
  }
  return record;
}

/** A name: what the dictionary translates by a name and no list of words teaches (東京, never 日本 or クリスマス), or a lone
 * kanji somebody is called by (森さん). */
function isName(text, end, { record, level, parts }) {
  const glosses = (record.m || [])
    .map((gloss) => gloss.replace(/\([^)]*\)/gu, '').trim())
    .filter(Boolean);
  if (!level && glosses.length && glosses.every((gloss) => /^\p{Lu}\p{Ll}/u.test(gloss)))
    return true;
  const head = String(record.head);
  return (
    [...head].length === 1 &&
    HAN.test(head) &&
    !FAMILY.test(head) &&
    parts.includes('noun') &&
    CALLED.test(text.slice(end))
  );
}

/** The level a list of words gives it in any of its spellings (ある stands there as 有る), 5 (the first words) to 1, or null. */
function levelOf(record) {
  const levels = [record.head, record.alt, ...(record.written || [])].map((form) => {
    const own = Number(app.D.words?.[form]?.jlpt);
    return own >= 1 && own <= 5
      ? own
      : Number(/^N([1-5])$/u.exec(app.D.dict?.[form]?.jlpt || '')?.[1]) || 0;
  });
  return levels[0] || Math.max(...levels) || null;
}

/**
 * The words of one line, in order: { at, end, text, id, reading, seq?, kind, level, common, number, loose, pieces }.
 * kind: 'word' | 'name' | 'small' (a particle, an ending, a greeting). `pieces` are the doors the room draws in it.
 */
export function wordsIn(text) {
  const pieces = piecesOf(text);
  const words = [];
  for (let i = 0; i < pieces.length; i += 1) {
    const piece = pieces[i];
    if (!piece.open) continue;
    const found = wordFrom(text, pieces, i);
    // 抱え込む: a second verb the dictionary doesn't have with the first is asked for together with it
    if (found?.second) found.end = wordFrom(text, pieces, i + 1)?.end || found.end;
    const end = Math.max(piece.end, found?.end ?? 0);
    const inside = [piece];
    while (pieces[i + 1] && pieces[i + 1].at < end) inside.push(pieces[(i += 1)]);
    const record =
      found?.record && aloneAs(text, { at: piece.at, end: found.end || piece.end }, found.record);
    // a cut that takes only the beginning of the next piece takes its word, not its ending (拾|って, 進|もう)
    const until = found?.end || piece.end;
    const word = {
      at: piece.at,
      end: until,
      text: text.slice(piece.at, until),
      kind: 'small',
      id: record?.head ?? piece.text,
      reading: record?.r ?? '',
      ...(record?.seq ? { seq: String(record.seq) } : {}),
      ...(record?.cardAs ? { cardAs: record.cardAs } : {}),
      level: null,
      common: false,
      number: false,
      loose: false,
      glosses: record?.m ?? [],
      pieces: inside.map(({ text: one }) => one),
    };
    words.push(word);
    if (!record?.m?.length || !found.end || isSmall(piece.text)) continue;
    const parts = partsOf(record);
    const light = LIGHT.has(word.id);
    const lone = [...word.text].length < 2 && KANA.test(word.text);
    const unnamed = !parts.length && KANA.test(word.text) && !record.jlpt;
    if (CARRIERS.has(word.id) || ((lone || unnamed) && !light)) continue;
    if (parts.length && parts.every((part) => SMALL.has(part))) continue;
    if (COUNTED.test(text.slice(0, word.at)) && !parts.some((part) => /verb|adj/u.test(part)))
      continue;
    if (parts.includes('expression') && KANA.test(word.text)) continue;
    if (AFTER_TE.has(word.id) && KANA.test(word.text) && /[てで]$/u.test(text.slice(0, word.at)))
      continue;
    word.level = levelOf(record);
    word.common = !!app.D.dict?.[word.id];
    word.loose = LOOSE.has(word.id) || /^(?:adverb|pronoun|adj-pn)/u.test(parts[0] ?? '');
    word.number = NUMBER.test(word.text) && !parts.includes('adverb');
    word.kind = isName(text, until, { record, level: word.level, parts }) ? 'name' : 'word';
  }
  return words;
}

const SLICE = 8; // ms of work before the page gets its turn
const turn = () =>
  globalThis.scheduler?.yield
    ? globalThis.scheduler.yield()
    : new Promise((go) => setTimeout(go, 0));

/** One thing after the other, a slice at a time, so that the film and the page go on. */
async function inSlices(things, work) {
  let from = performance.now();
  for (const thing of things) {
    if (performance.now() - from > SLICE) {
      await turn();
      from = performance.now();
    }
    work(thing);
  }
}

/** Everything wordsIn reads, fetched: the dictionary answers from its own worker, each question asked once.
 * → true when all of it came */
export async function readyFor(texts) {
  const questions = new Map();
  const ask = (piece, around) =>
    questions.set(`${piece}|${around.before}|${around.after}`, [piece, around]);
  await inSlices(texts, (text) => {
    const pieces = piecesOf(text);
    for (const [i, piece] of pieces.entries()) {
      if (!piece.open || isSmall(piece.text)) continue;
      ask(piece.text, piece);
      for (let j = i + 1; j < Math.min(pieces.length, i + LONGEST_JOIN) && pieces[j].open; j += 1) {
        ask(text.slice(piece.at, pieces[j].end), { before: '', after: pieces[j].after });
        if (isSmall(pieces[j].text)) break;
      }
    }
  });
  const came = await Promise.all(
    [...questions.values()].map(([piece, around]) =>
      app.ensureJapaneseLookupRows(piece, around).then(
        () => true,
        () => false,
      ),
    ),
  );
  return came.every(Boolean);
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
  const exact = words.filter(
    ({ text: whole, pieces }) => whole === touched || pieces.includes(touched),
  );
  // a door holds the word with its endings (食べちゃった for 食べ): then the words in it are the ones he touched
  const from = touched ? text.indexOf(touched) : -1;
  const inside = ({ at }) => from >= 0 && at >= from && at < from + touched.length;
  const his = touched && (exact.length ? exact : words.filter(inside));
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
    .map(({ at, end }) => ({ at, end }));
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
