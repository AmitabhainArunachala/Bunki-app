/** The voice layer: where the voice seam meets the screen (2026-11-10; John: "complete all surfaces from articles to
 * cards to grammar points to words, end to end").
 *
 * It owns no look of its own. A surface that already had a listen control keeps it (the reader's play bar, the card's
 * 音, the word box's 音); a surface with Japanese and no control gets the app's one quiet speaker mark (.play-mark),
 * or the study card's own small button on the study card. Everything speaks through modules/voice-seam.mjs: a
 * recorded clip, then the voice server, and otherwise nothing (John, 2026-11-10: "real voices or silence"). A control
 * that finds no voice makes no sound and says why in one plain line beside it. One sound at a time; a read ends when
 * its screen goes.
 *
 * On reveal: a card's answer and an opened word say themselves once only when the learner has switched that on
 * (corridor.js, WORD_VOICE; off by his must of 2026-12-22, a sound comes when he presses a speaker button). A read that starts by itself is voiced by the server or not at all,
 * and when it cannot be voiced it shows nothing and stops nothing.
 *
 * The server is the app's own origin (VOICE.NOPAIR, 2026-12-19: "it should just play no matter what or where"): no
 * pairing, no code, no address to paste. corridor.js installs the layer beside the app (installVoiceLayer) and passes the
 * few things it needs from the app. The voice's status line stands under Settings, 筆と声 · Writing and voice. */
import { createAudioPlayer } from './nihongo-speech/audio/speech-player.mjs';
import { readingTitle } from './reader-english.mjs';
import { MAX_DYNAMIC_CODEPOINTS, isJapaneseEnough, isNormalSpeechText, normaliseSpeechText, splitSentences } from './nihongo-speech/audio/speech-text.mjs';
import { sha256 } from './nihongo-speech/schema/event.mjs';
import { answerReads, deckFrontReads, deckFrontVoice, reviewFrontVoice } from './card-audio.mjs';
import { VOICE_SLOW, installReadSelection } from './read-selection.mjs';
import { baseBoxes, createBands } from './voice-bands.mjs';
import { createClipStore, createIndexedDbClipStorage } from './voice-clip-store.mjs';
import { appVoiceEndpoint, createVoiceClient } from './voice-client.mjs';
import { neverHeard } from './day-articles.mjs';
import { createArticleBreakState, createPocketPlayer, createReaderMediaSession, evaluateArticleBreakOffer, gapSleep, liveSource, openLive, pageTimer, recordReaderReveal, skipArticleBreakOffer } from './reader-pocket.mjs';
import { VOICE_LINE_STANDS_MS, VOICE_SETTINGS, VOICE_SOURCES, VOICE_WORDS, voiceLineOf, voiceSettingsLine, voiceShortOf } from './voice-lines.mjs';
import { createVoiceLevel } from './voice-level.mjs';
import { spokenForm, spokenPhrase } from './voice-readings.mjs';
import { FLOOR, applyTone, contrast, groundUp, over, rgbaOf, toneFor } from './voice-tone.mjs';
import { AHEAD_CLIPS, SPEEDS, createVoiceSeam, resolveManualPassage, spokenSentences, spokenText, unspokenRanges, voiceKeyOf } from './voice-seam.mjs';

export const READER_RATES = Object.freeze([1, 1.25, 0.75]);
let activeRuntime = null;
/** Active Bunki voice runtime for single-voice arbitration and shared clip caching with embedded study. */
export function activeVoiceLayer() {
  return activeRuntime;
}
const SKIP = new Set(['RT', 'RP', 'BUTTON', 'SCRIPT', 'STYLE', 'SVG', 'INPUT', 'TEXTAREA', 'SELECT']);
const QUOTES = /[\s「」『』“”"']/gu;
/** 50 ms of silence: asked for inside the learner's own tap, so the one audio element may speak after the clip arrives. */
function silenceUrl(view) {
  const samples = 400, bytes = new Uint8Array(44 + samples * 2), data = new DataView(bytes.buffer);
  const put = (at, text) => { for (let i = 0; i < text.length; i += 1) bytes[at + i] = text.charCodeAt(i); };
  put(0, 'RIFF'); data.setUint32(4, 36 + samples * 2, true); put(8, 'WAVE'); put(12, 'fmt '); data.setUint32(16, 16, true);
  data.setUint16(20, 1, true); data.setUint16(22, 1, true); data.setUint32(24, 8000, true); data.setUint32(28, 16000, true);
  data.setUint16(32, 2, true); data.setUint16(34, 16, true); put(36, 'data'); data.setUint32(40, samples * 2, true);
  // Data URL rather than blob: so WebKit offline playback never emits MEDIA_ERR_SRC_NOT_SUPPORTED on silence priming.
  let binary = '';
  for (let i = 0; i < bytes.length; i += 16384) binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  const encode = typeof view?.btoa === 'function' ? view.btoa.bind(view) : btoa;
  return `data:audio/wav;base64,${encode(binary)}`;
}

// The family example prints one word of the sentence inside its lookup button.
function isFamilyToken(node) {
  if (node.tagName !== 'BUTTON' || !node.classList.contains('chip') || !node.parentElement?.matches('p.sent-reader') ||
      !node.closest('section[data-kanji-family-surface="example"]')) return false;
  const match = /^family-(%7B.+%7D)-token-(?:0|[1-9]\d*)$/u.exec(node.id);
  if (!match) return false;
  try {
    const reference = JSON.parse(decodeURIComponent(match[1]));
    return reference.id != null && encodeURIComponent(JSON.stringify(reference)) === match[1];
  } catch { return false; }
}

/** Where a passage has a hole: a private mark no printed text holds. */
const GAP = '\uE000';
/** The Japanese a learner sees in `element`: no readings above the words, no other controls, nothing hidden, not the
 * line that says why a control found no voice (.say-note) and not the English a tapped word shows under it (.tok-en).
 * With `gaps`, an element that matches it is a hole in the passage: GAP stands for it and what it holds is never read. */
export function shownText(element, exclude = '', gaps = '') {
  let out = '';
  const visit = (node) => {
    if (node.nodeType === 3) { out += node.nodeValue; return; }
    if (node.nodeType !== 1) return;
    if (gaps && node !== element && node.matches(gaps)) { out += GAP; return; }
    // a word of a tutor-written reading that opens its page is a button of the prose itself (.airead-hit)
    if (SKIP.has(node.tagName.toUpperCase()) && !isFamilyToken(node) && !node.classList.contains('airead-hit')) return;
    if (node.hidden || node.getAttribute('aria-hidden') === 'true' || node.classList.contains('tok-en') ||
        node.classList.contains('visually-hidden') || node.classList.contains('say-note') || (exclude && node.matches(exclude))) return;
    for (const child of node.childNodes) visit(child);
  };
  if (element) visit(element);
  return out;
}
// A caption can give a single clean reading, or explicitly withhold one.
// Only undecorated entries fall back to reading the visible line.
function entryVoiceText(node, type) {
  const single = type === 'word' ? node.dataset?.entryReading : undefined;
  if (single !== undefined) return single;
  const reading = type === 'grammar' ? '' : shownText(node.parentElement.querySelector(':scope > p.reading'));
  // the particle page prints 助詞 beside its headword: a label, not the particle
  return reading || shownText(node, type === 'particle' ? '.headword-alt' : '').replace(/[〜～…]+/gu, '');
}

/** Only the Japanese, by the seam's one rule (voice-seam.mjs, spokenText): text that is Japanese through and through is
 * read as it stands; from a mixed line ("Use it like this: 雨が降っているのに、出かけました。", a card's 「Chicago Manual of
 * Style（シカゴ大学出版局）では…」) the Japanese is read and the English is left unread. */
export function japaneseSentences(text) {
  return spokenSentences(text);
}

const PASSAGE_SKIP = '.kp-blank, .sentence-gap, .phonetic-annotation, .sentence-response, .sentence-response-text, ' +
  '.cd-gap, .cd-sizer, .cd-footnote, ' +
  '.kp-def, .kp-note-passage, .kp-choices, .review-definition, .voice-note, form, ' +
  // A prose token may carry role="button" for its keyboard lookup affordance; real <button> elements and control
  // buttons without prose-token classes stay unread.
  '[role="button"]:not(.kp-tok):not(.tok):not(.sentence-tok)';
/** Read the printed passage, including folded context. Only the renderer identifies a reading or a gap. */
export function passageSentences(node) {
  if (node?.dataset?.clozeWithheld === '1') return [];
  const question = node?.closest('.review-face')?.dataset.cardFace === 'question';
  return japaneseSentences(shownText(node, question ? PASSAGE_SKIP + ', .sentence-answer' : PASSAGE_SKIP).replace(/＿+/gu, ''));
}
const PASSAGE_GAPS = '.kp-blank, .sentence-gap, .cd-gap';
/** A card's question face as it prints its passage, in runs cut where a gap stands (the deck's .kp-blank, the review
 * card's ＿＿＿ and ［ … ］, the context card's .cd-gap): what the gap hides is never in them, and neither is the gap's own
 * cue. The card's front control reads them (deckFrontReads). */
export function frontPassagePieces(node) {
  if (!node || node.dataset?.clozeWithheld === '1') return [];
  return shownText(node, PASSAGE_SKIP, PASSAGE_GAPS).replace(/＿+/gu, GAP).split(GAP).filter((piece) => piece.trim());
}
const VOICE_KANJI = /[\p{Script=Han}々〆ヶ]/u;
/** `text` with every place that would say `word` cut out as a gap. A kanji word goes with the whole kanji run it stands in
 * (雨 asked: 大雨 goes too, whose sound gives 雨 away). `sound`: the word is printed and its reading is what is asked, so
 * every kanji run that shares a kanji with it goes. A word of one or two kana is part of too many others to look for. */
export function withoutAnswer(text, word, sound = false) {
  const asked = String(word || '').trim();
  const kanji = new Set([...asked].filter((ch) => VOICE_KANJI.test(ch)));
  if (!asked || (!kanji.size && [...asked].length < 3)) return text;
  const cuts = [];
  for (let at = text.indexOf(asked); at >= 0; at = text.indexOf(asked, at + 1)) {
    let start = at, end = at + asked.length;
    if (kanji.size) {
      while (start > 0 && VOICE_KANJI.test(text[start - 1])) start -= 1;
      while (end < text.length && VOICE_KANJI.test(text[end])) end += 1;
    }
    cuts.push([start, end]);
  }
  if (sound) for (const run of text.matchAll(/[\p{Script=Han}々〆ヶ]+/gu))
    if ([...run[0]].some((ch) => kanji.has(ch))) cuts.push([run.index, run.index + run[0].length]);
  let out = '', from = 0;
  for (const [start, end] of cuts.sort((a, b) => a[0] - b[0])) {
    if (start >= from) out += text.slice(from, start) + GAP;
    from = Math.max(from, end);
  }
  return out + text.slice(from);
}
/** A review card's question face with a hole in its sentence, as the sentences its speaker reads: the whole front as it is
 * printed, a pause at the hole, and never the answer. `asked` is the word the card hides (the app knows it, the page does
 * not say it): wherever else the sentence would say it, that place is a pause too. On a card that prints its word and
 * asks its reading, the word itself is the hole (.sentence-answer). None for a face that is not a question. */
export function reviewFrontSentences(node, asked = '') {
  if (!node || node.dataset?.clozeWithheld === '1' || node.closest('.review-face')?.dataset.cardFace !== 'question') return [];
  const printed = [...node.querySelectorAll('.sentence-answer')].map((one) => shownText(one)).filter(Boolean);
  let text = shownText(node, PASSAGE_SKIP, PASSAGE_GAPS + ', .sentence-answer').replace(/＿+/gu, GAP);
  text = withoutAnswer(text, asked);
  for (const word of printed) text = withoutAnswer(text, word, true);
  // with no hole there is nothing this control is for: the word's own control stands on such a face
  if (!text.includes(GAP)) return [];
  return text.split(GAP).flatMap((piece) => japaneseSentences(piece));
}

const BARE_LINE = /^[^\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]*[A-Za-z0-9０-９Ａ-Ｚ][^\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]*$/u;
const EMPTY_BRACKET = /（[\s\u3000]*）/gu;
/** A test question that comes back as a card (assessment-question-view.mjs), as the sentences its speaker reads: the texts
 * and the question, then on the back the explanation. A gap is a pause until the answer is shown, then the right answer
 * stands in it; a word whose reading is asked is a pause too (withoutAnswer). The answer is said by itself only where the
 * question has no place for it. A first line that only explains an empty bracket or the star is left out, and so is the
 * explanation's English. */
export function questionSentences(prompt) {
  const surface = prompt?.closest('.assessment-question-surface'), side = prompt?.closest('.review-face')?.dataset.cardFace;
  const task = surface?.dataset.questionTask;
  if (!task) return [];
  const answer = side === 'question' ? '' : surface.dataset.questionAnswer || '';
  const all = (kind) => [...surface.querySelectorAll(`.assessment-question-${kind}`)].map((one) => shownText(one));
  let asked = shownText(prompt), placed = false;
  const put = () => { if (answer) placed = true; return answer || GAP; };
  const lines = asked.split('\n');
  if (lines.length > 1 && /（[\s\u3000]*）|【[\s\u3000]*】|★/u.test(lines[0])) asked = lines.slice(1).join('\n');
  // a line of a text with no Japanese of its own (its letter, the times of a timetable) is said with its neighbour
  let texts = all('passage').map((text) => text.trim().split('\n').reduce((out, line) =>
    out + (!out || BARE_LINE.test(line) || BARE_LINE.test(out) ? ' ' : '\n') + line, ''));
  if (task === 'text-grammar') {
    const number = /（([0-9０-９]+)）/u.exec(asked)?.[1];
    texts = texts.map((text) => text.replace(/（([0-9０-９]+)）/gu, (_all, one) => (one === number ? put() : GAP)));
  }
  if (task === 'kanji-reading' && !answer) for (const [, word] of asked.matchAll(/【([^】]+)】/gu)) asked = withoutAnswer(asked, word, true);
  asked = asked.replace(EMPTY_BRACKET, put).replace(/[＿_]*★[＿_]*/gu, () => GAP + put() + GAP).replace(/[＿_]{2,}/gu, GAP).replace(/[【】]/gu, '');
  const why = side === 'question' ? [] : all('rationale').flatMap((text) => text.split('\n')).filter((line) => !/[A-Za-z]+[,.]? [A-Za-z]/u.test(line));
  const say = (lines) => lines.flatMap((text) => text.split(/\n|\uE000[、，]?/u)).flatMap((line) => japaneseSentences(line));
  const alone = placed ? '' : answer, reasons = say(why);
  // an answer with no Japanese of its own (③, ＡとＤ) is said in one breath with the explanation's first sentence
  if (alone && reasons.length && !say([alone]).length) reasons[0] = { ...reasons[0], text: `${alone}。${reasons[0].text}` };
  else reasons.unshift(...say([alone]));
  return [...say([...texts, asked]), ...reasons];
}

const TEXT_LINE_ENDS = /[。！？!?…][」』）)】〕”’"']*$/u;
/** A saved text's lines as the passages they print: a blank line, an indented line and a line that ends its sentence end
 * one, and so does a line much shorter than its neighbours (a heading). A line cut only by the width of the page it came
 * from (a PDF, a picture) runs on into the next. */
export function textBlocks(text) {
  const blocks = [];
  for (const part of String(text || '').split(/\r?\n[^\S\n]*\r?\n/u)) {
    const lines = part.split(/\r?\n/u).filter((line) => line.trim());
    const widest = Math.max(0, ...lines.map((line) => [...line.trim()].length));
    let block = '';
    for (const [at, raw] of lines.entries()) {
      const line = raw.trim(), next = lines[at + 1];
      block += line;
      const runsOn = next !== undefined && widest >= 12 && [...line].length >= widest * 0.6 && !TEXT_LINE_ENDS.test(line) && !/^\s/u.test(next);
      if (!runsOn) { blocks.push(block); block = ''; } else if (/[A-Za-z0-9]$/u.test(line)) block += ' ';
    }
  }
  return blocks;
}
/** The whole of a saved article, a pasted text or a tutor-written reading, sentence by sentence, and the voice key of its
 * text (one narrator for one text). */
export function readingBody(node) {
  const paragraphs = [...(node?.children || [])].filter((child) => child.tagName === 'P');
  const text = (paragraphs.length ? paragraphs : [node]).map((one) => shownText(one)).join('\n\n');
  return { sentences: textBlocks(text).flatMap((block) => japaneseSentences(block)), voiceKey: voiceKeyOf('article', `text.${sha256(text).slice(0, 40)}`) };
}

/** Keep one narrator across a card's faces without putting its id or answer in the voice key. */
export function cardVoiceKey(node) {
  const element = node?.nodeType === 3 ? node.parentElement : node;
  const card = element?.closest?.('.kp-card, .review-face, .cd-sheet');
  if (!card) return null;
  const id = card.classList.contains('kp-card') ? card.dataset.card : card.dataset.voiceCard;
  let a = 0x811c9dc5, b = 0x01000193;
  for (const ch of id || '') {
    const code = ch.codePointAt(0);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = Math.imul(b + code, 0x5bd1e995) >>> 0;
  }
  return voiceKeyOf('word', `card.${a.toString(36)}.${b.toString(36)}`);
}

/** What one word's control asks of the seam: the word as it is written with its reading beside it, or the reading alone
 * where the written word would be read as another (voice-readings.mjs), and the word's voice key. His tap on 音 and the
 * answer saying itself ask the same, so they share one kept clip (B3). `usual` is the reading the app's own list gives the
 * word. The private preview's recordings are named by the reading: with a `voiceKey` of its own the text stays as given. */
export function wordVoiceRequest(text, word = '', voiceKey = null, usual = '') {
  let normal = '';
  try { normal = normaliseSpeechText(String(text || '')); } catch { /* nothing to say */ }
  if (voiceKey !== null) return { text: normal, voiceKey };
  return { ...spokenForm(word, normal, usual), voiceKey: voiceKeyOf('word', word || normal) };
}
/** A turn that begins with a word: its first sentence carries the word's reading. */
export const withReading = (reads, { reading } = {}) => (reading && reads.length ? [{ ...reads[0], reading }, ...reads.slice(1)] : reads);

/** Today's spend, for the status line. The server's day runs from 00:00 UTC. When the server sends the day's own
 * figures they are shown as they are; until then it is what the total has grown by since this device first looked today
 * (`kept` is that first look: { day, spentCents, at }; `keep` is what to remember for the next look). */
export function daySpend(budget, kept, now = Date.now()) {
  const day = new Date(now).toISOString().slice(0, 10);
  if (Number.isSafeInteger(budget?.daySpentCents))
    return { day, spentCents: budget.daySpentCents, capCents: Number.isSafeInteger(budget.dayCapCents) ? budget.dayCapCents : null, since: null, keep: null };
  const base = kept && kept.day === day && Number.isSafeInteger(kept.spentCents) && kept.spentCents >= 0 && kept.spentCents <= budget.spentCents &&
    Number.isFinite(kept.at) ? kept : { day, spentCents: budget.spentCents, at: now };
  return { day, spentCents: budget.spentCents - base.spentCents, capCents: null, since: base.at, keep: base };
}

/** The voice server's ceilings as far as it has said them (the seam's status): its budget answer first, then a
 * refusal's own figure. Bunki holds none of its own (the server's are set by the owner: 10,000 cents in total and
 * 1,000 a day, or 30,000 and 3,000); null where the server has said nothing. */
export function voiceLimits(status) {
  const cents = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : null);
  return {
    dayCapCents: cents(status?.budget?.dayCapCents) ?? cents(status?.limits?.dayCapCents),
    capCents: cents(status?.budget?.capCents) ?? cents(status?.limits?.capCents),
  };
}
/** A limit reached, as Settings says it, { ja, en }: the ruled line (modules/voice-lines.mjs) and beside it the amount the
 * server said, or no amount at all when it said none (the owner's rule 7). `at` is when the day's limit resets (the
 * server's new day, in this device's own time). A control's line is the ruled line alone. */
export function limitLine(reason, limits, at) {
  const [ja, en] = voiceSettingsLine(reason, { time: at, dayCapCents: limits?.dayCapCents ?? null, capCents: limits?.capCents ?? null });
  return { ja, en };
}

const ARTICLE_PRACTICE_LOOKUPS = 64;
const ARTICLE_PRACTICE_EXAMPLES = 8;
const isPracticeText = (value) => typeof value === 'string' && value.length > 0;
const practiceSurfaces = (tokens) => (Array.isArray(tokens)
  ? tokens.map((token) => (typeof token?.s === 'string' ? token.s : '')).join('')
  : '');

/** The optional "Practice once" invitation at the natural voiced end of a reading. It remembers this visit's word
 * lookups only, and only at genuine reader anchors. At completion it resolves the sense of words looked up at two
 * distinct source tokens, asks the fixed article-break policy once, and finds an independently printed sentence in
 * another already loaded article whose token is the very same word and sense. Nothing is written, fetched or said
 * until the learner deliberately presses the row's one practice chip. */
export function createArticlePractice(host) {
  const { current, source, readingToken, findExamples, launch, el, tx } = host || {};
  let visit = null;
  let ticket = null;
  const label = (ja, en) => {
    try { return typeof tx === 'function' ? tx(ja, en) : en; } catch { return en; }
  };
  const readVisit = () => {
    let now = null;
    try { now = typeof current === 'function' ? current() : null; } catch { return null; }
    if (!now || !now.article || !now.root || !now.footer) return null;
    if (now.root.isConnected !== true || now.footer.isConnected !== true) return null;
    const articleId = now.article.id == null ? '' : String(now.article.id);
    const readingId = now.readingId == null ? '' : String(now.readingId);
    if (!articleId.trim() || !readingId.trim()) return null;
    return { article: now.article, articleId, readingId, root: now.root, footer: now.footer };
  };
  const sameVisit = (now, record) => !!record && record.article === now.article &&
    record.articleId === now.articleId && record.readingId === now.readingId;
  const enter = (now) => {
    if (sameVisit(now, visit)) return visit;
    if (visit?.row?.isConnected) visit.row.remove();
    visit = { article: now.article, articleId: now.articleId, readingId: now.readingId,
      observations: [], dismissed: false, row: null, offer: null, policy: null };
    ticket = null;
    return visit;
  };
  const realToken = (token) => !!token?.c && isPracticeText(token.s) && isPracticeText(token.b) && isPracticeText(token.r);
  /** The resolved sense of a repeated token: an entry, a sense position (zero is a sense) and one real gloss. */
  const senseOf = (token) => {
    let door = null;
    try { door = typeof readingToken === 'function' ? readingToken(token) : null; } catch { return null; }
    const sense = door?.sense;
    if (!sense || !Array.isArray(sense.glosses)) return null;
    const seq = sense.seq;
    if (!(typeof seq === 'string' ? seq.trim().length > 0 : Number.isSafeInteger(seq))) return null;
    if (!Number.isInteger(sense.k) || sense.k < 0) return null;
    // A ranked first guess among several meanings cannot establish a repeat.
    const pinned = Array.isArray(sense.why) && sense.why.some((why) => typeof why === 'string' && /^sidecar:.+/u.test(why));
    if (host.wordPage && (door.b !== token.b || (sense.left !== 1 && !pinned))) return null;
    const gloss = sense.glosses[0];
    if (typeof gloss !== 'string' || !gloss.trim()) return null;
    return { id: `${String(seq)}:${sense.k}`, seq: String(seq), k: sense.k, gloss };
  };
  const lookup = (p, token, index, anchor) => {
    const now = readVisit();
    if (!now || now.article !== p) return;
    const record = enter(now);
    if (!Number.isInteger(index) || index < 0) return;
    if (!Array.isArray(p.tokens) || p.tokens[index] !== token || !realToken(token)) return;
    if (!anchor || anchor.isConnected !== true || !now.root.contains?.(anchor)) return;
    if (anchor.dataset?.index !== String(index)) return;
    const paragraphIndex = Number(anchor.dataset?.para);
    if (!Number.isInteger(paragraphIndex) || paragraphIndex < 0) return;
    if (record.observations.length >= ARTICLE_PRACTICE_LOOKUPS) return;
    if (record.observations.some((item) => item.index === index && item.token === token)) return;
    record.observations.push({ article: p, articleId: now.articleId, readingId: now.readingId,
      token, index, word: token.s, paragraphIndex });
  };
  const begin = (p) => {
    const now = readVisit();
    if (!now || now.article !== p) return null;
    const record = enter(now);
    ticket = { visit: record, article: now.article, articleId: now.articleId, readingId: now.readingId,
      root: now.root, footer: now.footer, settled: false };
    return ticket;
  };
  /** One example's independently printed sentence, or null unless its tokens are the loaded article's own and it
   * carries this exact surface, dictionary form, reading and sense. */
  const exampleFor = (example, token, sense, now) => {
    if (!example || typeof example.passage !== 'string' || !example.passage.trim()) return null;
    const passageId = example.passage;
    if (passageId === now.articleId) return null;
    if (!Number.isInteger(example.start) || example.start < 0) return null;
    let loaded = null;
    try { loaded = typeof source === 'function' ? source(passageId) : null; } catch { return null; }
    if (!loaded || loaded.id !== passageId || !Array.isArray(loaded.tokens)) return null;
    if (!Array.isArray(example.tokens) || !example.tokens.length) return null;
    if (example.start + example.tokens.length > loaded.tokens.length) return null;
    for (let at = 0; at < example.tokens.length; at += 1)
      if (loaded.tokens[example.start + at] !== example.tokens[at]) return null;
    const targets = [];
    for (let at = 0; at < example.tokens.length; at += 1) {
      if (host.wordPage && at !== example.targetOffset) continue;
      const item = example.tokens[at];
      if (!realToken(item) || item.s !== token.s || item.b !== token.b || item.r !== token.r) continue;
      const candidate = senseOf(item);
      if (candidate?.id === sense.id) targets.push(example.start + at);
    }
    if (!targets.length) return null;
    const originalEnd = example.start + example.tokens.length;
    let start = example.start, end = originalEnd, paragraphEnd = loaded.tokens.length;
    if (loaded.paras != null) {
      if (!Array.isArray(loaded.paras) || !loaded.paras.length) return null;
      let paragraphStart = -1;
      for (let at = 0; at < loaded.paras.length; at += 1) {
        const point = loaded.paras[at];
        if (!Number.isInteger(point) || point < 0 || point >= loaded.tokens.length ||
            (at > 0 && point <= loaded.paras[at - 1])) return null;
        if (point <= targets[0]) {
          paragraphStart = point;
          paragraphEnd = loaded.paras[at + 1] ?? loaded.tokens.length;
        }
      }
      if (paragraphStart < 0 || end > paragraphEnd || targets.some((at) => at >= paragraphEnd)) return null;
      if (start < paragraphStart) {
        if (start + 1 !== paragraphStart || !['」', '』'].includes(example.tokens[0]?.s)) return null;
        start = paragraphStart;
      }
    }
    if (start >= end) return null;
    let text = practiceSurfaces(loaded.tokens.slice(start, end));
    const quotes = [];
    const readQuotes = (surface) => {
      for (const char of surface) {
        if (char === '「' || char === '『') quotes.push(char);
        else if (char === '」' || char === '』') {
          const opening = char === '」' ? '「' : '『';
          if (quotes.pop() !== opening) return false;
        }
      }
      return true;
    };
    if (!readQuotes(text) || (quotes.length && text.length > 100)) return null;
    while (quotes.length) {
      if (end >= paragraphEnd) return null;
      const surface = typeof loaded.tokens[end]?.s === 'string' ? loaded.tokens[end].s : '';
      text += surface;
      end += 1;
      if (text.length > 100 || !readQuotes(surface)) return null;
    }
    if ((start !== example.start || end !== originalEnd) && text.length > 100) return null;
    if (!text.trim() || practiceSurfaces(now.article.tokens).includes(text)) return null;
    // Do not ask for a reading the passage itself supplies as an annotation.
    if (host.wordPage && /\p{Unified_Ideograph}/u.test(token.s)) {
      const kana = value => value.normalize('NFKC').replace(/\s+/gu, '').replace(/[ァ-ヶ]/gu,
        c => String.fromCharCode(c.charCodeAt(0) - 96));
      if (kana(text).includes(kana(token.r))) return null;
    }
    const first = text.indexOf(token.s);
    for (const target of targets) {
      if (target < start || target >= end) continue;
      if (practiceSurfaces(loaded.tokens.slice(start, target)).length === first)
        return { text, passageId, start };
    }
    return null;
  };
  // Served examples belong to a particular word page and occurrence. Re-open
  // only its warm, exact query. The public desk deliberately returns copies and
  // records each copy's canonical place in TOKEN_CONTEXT. Never admit an
  // arbitrary lookalike, a parallel bank line or a different mention.
  const examplesFor = (group, points, sense, now) => {
    try {
      if (!host.wordPage) return findExamples(group.token.b, ARTICLE_PRACTICE_EXAMPLES, null,
        (candidate) => candidate?.s === group.word);
      const out = [];
      for (const { token, index } of points) {
        const node = host.wordPage(token, index, now.article);
        if (node?.t !== 'word' || node.id !== token.b || node.from?.passage !== now.articleId ||
            node.from.index !== index || String(node.sense?.seq) !== sense.seq || node.sense?.k !== sense.k) continue;
        // Up to six bank lines can sort ahead of the six article excerpts.
        for (const row of findExamples(node.id, 12, node, null)) {
          if (row.bank || row.fit !== 'exact' || row.form !== node.id || row.passage === now.articleId ||
              String(row.seq) !== sense.seq || row.sense !== sense.k || !Number.isSafeInteger(row.start) ||
              row.start < 0 || !Number.isSafeInteger(row.targetOffset) || row.targetOffset < 0 ||
              row.targetOffset >= row.tokens.length || row.index !== row.start + row.targetOffset) continue;
          const page = source(row.passage);
          if (!page || page.id !== row.passage || !Array.isArray(page.tokens)) continue;
          const owned = row.tokens.every((copy, i) => {
            const place = host.examplePlace(copy);
            const real = page.tokens[row.start + i];
            return real && place?.passage === page.id && place.tokens === page.tokens &&
              place.index === row.start + i && copy.s === real.s && copy.b === real.b && copy.r === real.r;
          });
          if (!owned || out.some((hit) => hit.passage === row.passage && hit.index === row.index)) continue;
          out.push({ ...row, title: page.title, tokens: page.tokens.slice(row.start, row.start + row.tokens.length) });
          if (out.length === ARTICLE_PRACTICE_EXAMPLES) return out;
        }
      }
      return out;
    } catch { return []; }
  };
  const finish = (mine, completion) => {
    if (!mine || mine !== ticket || mine.settled) return;
    const done = completion || {};
    if (done.state !== 'done' || done.voiced !== true || done.from !== 0) return;
    if (!Number.isInteger(done.total) || done.total <= 0) return;
    if (!Number.isInteger(done.index) || done.index !== done.total - 1) return;
    const now = readVisit();
    if (!now) return;
    const record = enter(now);
    if (record !== mine.visit || mine.article !== now.article || mine.articleId !== now.articleId ||
        mine.readingId !== now.readingId) return;
    if (mine.root !== now.root || mine.footer !== now.footer ||
        mine.root.isConnected !== true || mine.footer.isConnected !== true) return;
    mine.settled = true;
    if (record.dismissed || record.row?.isConnected) return;
    const groups = new Map();
    for (const item of record.observations) {
      if (item.article !== now.article || item.articleId !== now.articleId || item.readingId !== now.readingId) continue;
      const fresh = Array.isArray(now.article.tokens) ? now.article.tokens[item.index] : null;
      if (fresh !== item.token || !realToken(fresh) || fresh.s !== item.word) continue;
      const key = `${fresh.s}\u0000${fresh.b}\u0000${fresh.r}`;
      let group = groups.get(key);
      if (!group) {
        group = { word: fresh.s, token: fresh, points: [], indices: new Set() };
        groups.set(key, group);
      }
      if (group.indices.has(item.index)) continue;
      group.indices.add(item.index);
      group.points.push({ token: fresh, index: item.index, paragraphIndex: item.paragraphIndex });
    }
    // Only a word repeated at two distinct source tokens is resolved; competing senses never add up to a repetition.
    for (const group of groups.values()) {
      if (group.points.length < 2) continue;
      const points = [];
      let sense = null;
      let mixed = false;
      for (const point of group.points) {
        const found = senseOf(point.token);
        if (!found || (sense && found.id !== sense.id)) { mixed = true; break; }
        sense = found;
        points.push(point);
      }
      if (mixed || !sense || points.length < 2) continue;
      const examples = examplesFor(group, points, sense, now);
      if (!Array.isArray(examples)) continue;
      for (const example of examples) {
        const fresh = exampleFor(example, group.token, sense, now);
        if (!fresh) continue;
        let state = null;
        try {
          state = createArticleBreakState({ articleId: now.articleId, readingId: now.readingId });
          const first = points[0], second = points[1];
          state = recordReaderReveal(state, { articleId: now.articleId, readingId: now.readingId,
            word: group.word, observationId: 'token:' + first.index, paragraphIndex: first.paragraphIndex, at: Date.now() });
          state = recordReaderReveal(state, { articleId: now.articleId, readingId: now.readingId,
            word: group.word, observationId: 'token:' + second.index, paragraphIndex: second.paragraphIndex, at: Date.now() });
        } catch { state = null; }
        if (!state) continue;
        let decision = null;
        try {
          decision = evaluateArticleBreakOffer(state, { atArticleEnd: true, unreadParagraphsRemaining: 0,
            freshSentences: [{ id: fresh.passageId + ':' + fresh.start, sourceId: fresh.passageId,
              word: group.word, text: fresh.text }] });
        } catch { decision = null; }
        if (!decision?.offer) continue;
        if (typeof el !== 'function' || now.footer.querySelector?.('[data-article-break-offer]')) return;
        const offer = decision.offer;
        const row = el('div', 'article-break-row');
        const word = el('span', 'article-break-word', group.token.b);
        const practice = el('button', 'chip', label('一度だけ練習', 'Practice once'));
        const skip = el('button', 'chip', label('今はしない', 'Not now'));
        word.setAttribute('lang', 'ja');
        practice.dataset.articleBreakOffer = '';
        skip.dataset.articleBreakSkip = '';
        for (const button of [practice, skip]) {
          button.type = 'button';
          button.style?.setProperty?.('min-height', '44px');
          button.style?.setProperty?.('font-size', '18px');
        }
        const { s: surface, b: lemma, r: reading } = group.token;
        const stillOffered = (at) => {
          if (!host.wordPage) return true;
          if (!points.every(({ token, index }) => at.article.tokens?.[index] === token && realToken(token) &&
              token.s === surface && token.b === lemma && token.r === reading && senseOf(token)?.id === sense.id)) return false;
          if (senseOf(points.at(-1).token)?.gloss !== sense.gloss) return false;
          // A new cache generation, a changed source or an expired word page
          // may withdraw the invitation even while its button remains in view.
          const live = examplesFor(group, points, sense, at);
          return Array.isArray(live) && live.some((hit) => {
            if (hit.passage !== example.passage || hit.start !== example.start ||
                hit.targetOffset !== example.targetOffset || hit.title !== example.title ||
                hit.tokens?.length !== example.tokens.length || !hit.tokens.every((t, i) => t === example.tokens[i])) return false;
            const again = exampleFor(hit, group.token, sense, at);
            return again?.text === fresh.text && again.start === fresh.start;
          });
        };
        const retire = (at) => {
          record.dismissed = true;
          record.offer = null;
          const note = el('p', 'fine', label('今は別の文で練習できません。', 'Practice in another sentence is unavailable right now.'));
          note.setAttribute('role', 'status');
          row.replaceChildren(note);
          at.footer.querySelector?.('#read-fin')?.focus?.({ preventScroll: true });
        };
        practice.addEventListener('click', () => {
          const at = readVisit();
          if (!at || !sameVisit(at, record) || at.root !== now.root || at.footer !== now.footer ||
              record.dismissed || record.row !== row || record.offer !== offer || row.isConnected !== true) return;
          try {
            if (typeof launch !== 'function' || !stillOffered(at)) { retire(at); return; }
            launch({
              surface, lemma, reading, gloss: sense.gloss, invoker: practice,
              articlePrompt: !!host.wordPage,
              transferSentence: { ja: fresh.text, passage: fresh.passageId, start: fresh.start,
                source: example.source, title: example.title, sourceKind: 'bundled-passage' },
            });
          } catch { retire(at); }
        });
        skip.addEventListener('click', () => {
          const at = readVisit();
          if (!at || at.article !== record.article || at.articleId !== record.articleId ||
              at.readingId !== record.readingId) return;
          if (record.row !== row || row.isConnected !== true) return;
          let answer = null;
          try {
            answer = skipArticleBreakOffer(record.policy, { offer, readingId: record.readingId, at: Date.now() });
          } catch { answer = null; }
          if (!answer?.effect?.applied) return;
          record.dismissed = true;
          record.policy = answer.state || record.policy;
          record.row = null;
          record.offer = null;
          row.remove();
          try { at.footer.querySelector?.('#read-fin')?.focus?.({ preventScroll: true }); } catch { /* focus is optional */ }
        });
        record.policy = state;
        record.offer = offer;
        record.row = row;
        row.append(word, practice, skip);
        now.footer.prepend(row);
        return;
      }
    }
  };
  return { lookup, begin, finish };
}

const PUBLIC_READER_SOURCES = new Set([
  'bunki-original-reading-catalog', 'bunki-wp9b-reading-catalog', 'bunki-v11-reading-catalog', 'bunki-v11-historical',
  'env.go.jp', 'ja.wikinews', 'aozorabunko-clean', 'mhlw.go.jp', 'gov-online.go.jp', 'ja.wikipedia', 'kantei.go.jp',
  'jp.globalvoices.org', 'mext.go.jp/sports', 'mext.go.jp',
]);

/** Check the whole body across token boundaries. Fold width only here. A numbered Japanese heading can follow a dot. */
function hasReaderContact(body) {
  const text = normaliseSpeechText(body).normalize('NFKC');
  return /(?:https?|mailto)\s*:|tel\s*:\s*\+?\d|:\s*\/\s*\/|[\p{L}\p{N}._%+-]\s*@\s*[\p{L}\p{N}]/iu.test(text) ||
    /[\p{L}\p{N}]\s*\.\s*[a-z]{2,}|\p{L}\s*\.\s*\p{L}{2,}/iu.test(text) ||
    /(?:\d{1,3}\s*\.\s*){3}\d{1,3}|(?:[\da-f]{1,4}:){7}[\da-f]{1,4}|[\da-f]::|::[\da-f]/iu.test(text) ||
    /\d(?:[\s().\p{Pd}−ー]*\d){8}|(?<!\d)\d{3,4}[\s\p{Pd}−ー]+\d{4}/u.test(text);
}

/** A manual read needs a complete, speakable plan before the first request. */
function manualArticleSentences(p, blocks) {
  if (p.personal || p.imported || p.private || p.generated || ('source' in p && !PUBLIC_READER_SOURCES.has(p.source))) return [];
  const units = [], spans = [];
  let body = '';
  for (const [block, rows] of blocks) {
    if (body) body += ' ';
    const offset = body.length;
    for (const { node, text } of rows) {
      const start = body.length;
      body += text;
      spans.push({ node, start, end: body.length });
    }
    const pieces = splitSentences(body.slice(offset));
    for (const [i, { start, end, text }] of pieces.entries()) {
      // An ideographic stop splits a heading number from the Japanese immediately following it.
      const headingNumber = i === 0 && /^\p{Nd}+。$/u.test(text) && end === pieces[1]?.start;
      // A mixed sentence can borrow context. A separate line without any kana or kanji cannot.
      if (!headingNumber && !isJapaneseEnough(text, 0)) return [];
      // Slice up to the next start so even a divider with no sentence stays with the preceding words and nodes.
      const from = i ? offset + start : offset;
      units.push({ block, start: units.length ? from : 0, headingNumber });
    }
  }
  if (!units.length || hasReaderContact(body)) return [];

  // Every choice leaves a complete suffix. Prefer staying in the paragraph, then fewer and smaller joins.
  const best = [];
  best[units.length] = { crossings: 0, joins: 0, extra: 0 };
  for (let i = units.length - 1; i >= 0; i--) {
    const choices = [];
    let crossings = 0;
    for (let j = i; j < units.length && j < i + 3; j++) {
      if (j > i && units[j].block !== units[j - 1].block) crossings++;
      const tail = best[j + 1];
      if (!tail || units[j].headingNumber) continue;
      const end = units[j + 1]?.start ?? body.length;
      const text = normaliseSpeechText(body.slice(units[i].start, end));
      const size = [...text].length;
      if (size > MAX_DYNAMIC_CODEPOINTS) break;
      if (!isJapaneseEnough(text) || (text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]/gu) || []).length < 4) continue;
      choices.push({ text, end, next: j + 1, crossings: crossings + tail.crossings, joins: j - i + tail.joins,
        extra: (i === j ? 0 : size) + tail.extra });
    }
    best[i] = choices.sort((a, b) => a.crossings - b.crossings || a.joins - b.joins || a.extra - b.extra)[0];
  }
  if (!best[0]) return [];
  const sentences = [];
  for (let i = 0; i < units.length;) {
    const { text, end, next } = best[i];
    const els = spans.filter((span) => span.start < end && span.end > units[i].start).map((span) => span.node);
    sentences.push({ text, els });
    i = next;
  }
  return sentences;
}

/** Whether a preview's recorded-only inventory covers this plan. Outside the private manual preview, or when the
 * wrapper supplies no inventory at all, the layer keeps its ordinary voice path. A plan is covered when every sentence
 * either already has a recorded source or matches one trusted row for this voice key: the same text (sha256), the same
 * Unicode code-point count, in the same key namespace. This is a visual availability hint only; the broker remains the
 * authority on what may play. */
export function previewRecordingAvailable(manualPassage, inventory, key, sentences) {
  if (manualPassage !== true || !Array.isArray(inventory)) return true;
  if (!Array.isArray(sentences) || !sentences.length) return false;
  const rows = inventory.filter((row) => row && typeof row === 'object' && !Array.isArray(row) &&
    typeof row.key === 'string' && row.key && typeof row.textHash === 'string' && row.textHash &&
    Number.isSafeInteger(row.chars) && row.chars >= 0);
  return sentences.every((sentence) => {
    if (!sentence || typeof sentence !== 'object' || Array.isArray(sentence)) return false;
    if (typeof sentence.recorded?.src === 'string' && sentence.recorded.src.trim()) return true;
    if (typeof key !== 'string' || !key || typeof sentence.text !== 'string' || !sentence.text) return false;
    const textHash = sha256(sentence.text);
    const chars = [...sentence.text].length;
    return rows.some((row) => row.key === key && row.textHash === textHash && row.chars === chars);
  });
}

/** What is drawn beside the app (the star sky) speaks through the app's one layer, so there is one sound at a time: it finds
 * the layer at `__BUNKI_SAY`, and `bunki-say` tells it when the layer is there. */
function announce(layer, page) {
  if (!page?.Event || typeof page.dispatchEvent !== 'function') return;
  page.__BUNKI_SAY = layer;
  page.dispatchEvent(new page.Event('bunki-say'));
}
export function installVoiceLayer(host) {
  const { tx, el, uiIcon } = host;
  const doc = host.document || document;
  const articlePractice = host.articlePractice ? createArticlePractice(host.articlePractice) : null;
  // the one audio element, as an article read in his pocket needs it (L1, modules/reader-pocket.mjs): a pause nobody in
  // this app asked for is told, and a read that waits for its next clip on a hidden page holds the element with silence
  const speechPlayer = createAudioPlayer(doc);
  const audio = doc.querySelector('audio[data-speak-audio]');
  // the clock of every deadline in the path to the next sentence (the client's 20 s, the device store's 1.5 s): a timer,
  // and the wall clock read at every tick of this element and every change of visibility, so a hidden page's held timers
  // never leave a read waiting without end (L1 fix round 1)
  const clock = pageTimer({ doc, ticks: audio });
  // Only the top-level local preview can supply a manual voice. 
  let previewClient = null;
  try {
    const adapter = host.previewVoiceClient;
    const page = host.document?.defaultView;
    if (adapter?.manualPassage === true && page?.isSecureContext === true && page.self && page.top === page.self) {
      const { protocol, hostname, port } = page.location;
      if (protocol === 'http:' && hostname === '127.0.0.1' && typeof port === 'string' &&
          /^\d{1,5}$/u.test(port) && Number(port) !== 80 && Number(port) <= 65535) previewClient = adapter;
    }
  } catch { /* no preview when the host or its location cannot be checked */ }
  const manualPassage = previewClient !== null;
  const isStoredPreview = manualPassage && Array.isArray(host.previewRecordings);
  const hasRecording = (key, sentences) => previewRecordingAvailable(manualPassage, host.previewRecordings, key, sentences);
  // otherwise the voice is asked of the app's own origin, with nothing to pair (voice-client.mjs, appVoiceEndpoint); a page
  // with no http(s) origin has no server, and its controls say so
  const endpoint = previewClient ? null : appVoiceEndpoint(doc.defaultView || globalThis);
  const client = previewClient ?? createVoiceClient({ endpoint, after: clock });
  const tapListen = () => tx('音声を聞くには「聞く」をタップしてください。', 'Tap Listen to hear the audio.');
  let heldSilence = null;
  // WebKit can refuse blob: media offline. Saved Speak lines use the same element and
  // cancellation path, with a data: URL only for clips already bound by the seam.
  // A recording that is still arriving plays on the same element too, from a media source fed piece by piece.
  let finishSaved = null;
  // the four voices at one loudness (voice-level.mjs): the seam prepares each clip, this player plays what was prepared
  const level = createVoiceLevel({ env: doc.defaultView || globalThis });
  const LiveSource = liveSource(doc.defaultView);
  const playback = {
    ...speechPlayer,
    live: LiveSource !== null,
    play(clip, rate) {
      finishSaved?.('stopped');
      if (!clip.saved && !clip.stream) return speechPlayer.play(level.of(clip), rate);
      // the element changes hands: a clip the other player still holds would take this one's end for its own
      speechPlayer.stop();
      return new Promise((resolve, reject) => {
        let live = null;
        const finish = (outcome, error) => {
          if (finishSaved !== finish) return;
          finishSaved = null;
          audio.removeEventListener('ended', ended);
          audio.removeEventListener('error', failed);
          if (live) { live.close(); try { doc.defaultView.URL.revokeObjectURL(live.url); } catch { /* already gone */ } }
          if (error) reject(error); else resolve(outcome);
        };
        const ended = () => finish('ended');
        const failed = () => finish('error', new Error('audio-error'));
        finishSaved = finish;
        audio.addEventListener('ended', ended);
        audio.addEventListener('error', failed);
        try {
          if (clip.stream) {
            live = openLive(doc.defaultView, LiveSource, clip.stream, (error) => finish('error', error));
            // iPhone Safari opens its managed source only where the sound cannot move to another device
            if (!doc.defaultView.MediaSource) audio.disableRemotePlayback = true;
            audio.preservesPitch = true;
            audio.src = live.url;
          } else {
            const { bytes, contentType } = level.of(clip);
            let binary = '';
            for (let i = 0; i < bytes.length; i += 16384) binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
            audio.src = `data:${contentType.split(';')[0]};base64,${btoa(binary)}`;
          }
          audio.defaultPlaybackRate = audio.playbackRate = rate;
          audio.play()?.catch((error) => finish('error', error));
        } catch (error) { finish('error', error); }
      });
    },
    stop() { finishSaved?.('stopped'); speechPlayer.stop(); },
  };
  const pocket = createPocketPlayer({ player: playback, audio, silence: () => (heldSilence ||= silenceUrl(doc.defaultView)),
    // a clip the browser will not let start (a locked phone may refuse) pauses the article's read at its sentence, so
    // the lock screen's play takes it up; any other read fails as before
    refusalIsPause: () => readerActive() && seam.active() === reader.session,
    // his read is paused: the element started by nobody in this app is paused again at once (fix round 1)
    heldPaused: () => readerActive() && seam.active() === reader.session && reader.session.state === 'paused' });
  const player = pocket.player;
  /** The play bar and the lock screen say what the article reader is doing: every change of the read repaints both. */
  const barChanged = () => { host.refreshListenRow?.(); syncMedia(); };
  let primed = false;
  const listeners = new Set();
  // where the last sentence came from outlives a reload of this tab (the status line in Settings); nothing else is kept
  const LAST = 'kairo-voice-last';
  const remembered = () => {
    // (a tab that ran an earlier build may still hold a stand-in voice's row: only a real voice counts)
    try { const row = JSON.parse(doc.defaultView.sessionStorage.getItem(LAST)); return row && ['server', 'recorded'].includes(row.source) && Number.isFinite(row.at) ? row : null; } catch { return null; }
  };
  // heard clips, kept on this device (B3): played first, at once and offline; its index is read now, so a read by itself
  // can tell whether a kept clip is there
  const clips = createClipStore({ storage: createIndexedDbClipStorage(globalThis) });
  void clips.ready().then((ok) => {
    if (!ok || manualPassage) return;
    // At an address without a voice the kept clips are heard beside the recordings: its speakers are looked at again.
    if (voiceless()) rescan();
    // The device index can finish after the pairing check painted the idle bar.
    if (voiceless() || (host.view?.() === 'reader' &&
        doc.querySelector?.('.listen-row[data-voice-state="idle"][data-voice-silent]'))) host.refreshListenRow?.();
  });
  const seam = createVoiceSeam({
    client, player, store: clips, level, recordings: endpoint?.recordings ?? null,
    // between two sentences nothing waits on a timer while the page is hidden (L1): a hidden page's timers stop; the
    // retry after a 503 waits on the same gap, and the device store's wait is the page's clock (fix round 1)
    gapSleep: gapSleep(doc),
    after: clock,
    recorded: (src, rate) => host.playRecorded(src, rate),
    quiet: () => host.quiet(),
    onStatus: (status) => {
      if (status.last.source !== 'none') { try { doc.defaultView.sessionStorage.setItem(LAST, JSON.stringify(status.last)); } catch { /* kept for this page only */ } }
      for (const listener of listeners) { try { listener(status); } catch { /* a listener's own fault */ } }
    },
  });
  // the server is this page's own origin: no handshake to warm and no budget to read (no ceiling)
  void client.ready().then(() => {
    for (const listener of listeners) listener(seam.status());
    host.refreshListenRow?.();
  });
  /* Whether this address has a voice, and which recordings it carries, is asked once as the app starts: a speaker is shown
   * only where something can be heard, and the first press finds its recording at once. */
  let asked = !endpoint;
  const learned = () => {
    asked = true;
    nearSign = '';
    for (const listener of listeners) { try { listener(seam.status()); } catch { /* a listener's own fault */ } }
    host.refreshListenRow?.();
    rescan();
  };
  void endpoint?.recordings.ready().then(learned, learned);
  /** The address said it has no voice (a lost connection is not that). What it carries as recordings and what this device
   * has kept can still be heard; a speaker with neither is not shown. */
  const voiceless = () => asked && !manualPassage && client.configured?.() === false;
  const heardHere = (one, voiceKey) => !seam.cannot(voiceKey, one.text, { press: true, reading: one.reading });
  /** The sentences of a turn that can be heard here: every one where there is a voice. */
  const audible = (sentences, voiceKey) => (voiceless() ? sentences.filter((one) => heardHere(one, voiceKey)) : sentences);
  /** Whether all of it can be heard here: a passage is read whole or not offered. */
  const wholeHeard = (sentences, voiceKey) => sentences.length > 0 && (!voiceless() || sentences.every((one) => heardHere(one, voiceKey)));
  /** An example of two sentences may have been recorded in one breath; then it is said so. */
  const inOneBreath = (sentences, voiceKey) => {
    if (sentences.length < 2 || sentences.length > 4 || typeof seam.recorded !== 'function') return sentences;
    const text = sentences.map((one) => one.text).join('');
    return seam.recorded(text, voiceKey) ? [{ text }] : sentences;
  };

  /** Inside his tap: the audio element is allowed to sound later, when the first clip has arrived. */
  function prime() {
    if (primed || !audio) return;
    primed = true;
    try {
      audio.src = silenceUrl(doc.defaultView);
      // the pause, or her first clip replacing the silence, aborts its play, and the element stays allowed; only a refusal
      // undoes it. Asking to play is what allows it: the silence itself must not sound, because WebKit starts the clip
      // that takes over a sounding element about 200 ms late
      audio.play()?.catch?.((error) => { if (error?.name === 'NotAllowedError') primed = false; });
      audio.pause();
    } catch { primed = false; }
  }

  /* ------------------------------------------------------------------ one read from one control */
  let spoken = null; // { button, session }
  const sourceLine = (source) => (VOICE_SOURCES[source] ? tx(...VOICE_SOURCES[source]) : '');
  // the voice server's day is the UTC day: its new start, in this device's own time
  const newDay = () => new Date((Math.floor(Date.now() / 86400000) + 1) * 86400000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  /** "Not paired" after the server ended the pairing (a 401) is that 401's reason, whoever saw it (the combine's I13). */
  const told = (reason) => (reason === 'not-paired' && seam.status().pairAgain ? 'authentication-required' : reason);
  /** Why there is no voice, in one plain line: what a listen control says when it makes no sound, in the one vocabulary's
   * words (modules/voice-lines.mjs). A timeout is "took too long" and a 503 "busy". A clip that would not play (the speech
   * queue names every failed play 'decode') is not kept any more, so its "tap to try again" is true (voice-seam.mjs); a
   * start the browser does not allow during the article's read is a pause instead (reader-pocket.mjs, L1). Today's
   * limit says when it resets: the server's new day. */
  const silenceLine = (reason) => tx(...voiceLineOf(told(reason), { time: newDay() }));
  /** The same reasons in a few words (the short form): the reader's bar and Settings' last tap. */
  const reasonWords = (reason) => tx(...voiceShortOf(reason));
  // reasons that pass by themselves or by his pairing: what is true now is what a control says
  const PASSING = new Set(['not-paired', 'not-configured', 'authentication-required', 'offline', 'network-failed', 'day-budget', 'budget-exhausted',
    'not-in-release', 'request-rate-limit']);
  /** The one line that stands after a press that found no voice: it goes after about four seconds, at the next press of a
   * voice control, or when a voice answers (rule 6). `onNote` is the surface's own way to show the line and take it away.
   * Only a timer of the page's own: nothing listens on the document for it. */
  let standing = null; // { onNote, timer }
  function dropLine() {
    const was = standing;
    standing = null;
    if (!was) return;
    doc.defaultView.clearTimeout(was.timer);
    try { was.onNote?.('', null); } catch { /* the surface went */ }
  }
  function standLine(onNote, line, why) {
    dropLine();
    onNote?.(line, why);
    if (!line) return;
    const mine = { onNote, timer: 0 };
    mine.timer = doc.defaultView.setTimeout(() => { if (standing === mine) dropLine(); }, VOICE_LINE_STANDS_MS);
    standing = mine;
  }
  /** The one plain line beside a control the layer made (.say-note is the app's own small note): empty takes it away. */
  function noteBeside(control, text) {
    if (!control?.isConnected) return;
    let note = control.nextElementSibling?.classList?.contains('voice-note') ? control.nextElementSibling : null;
    if (!note) {
      if (!text) return;
      note = el('span', 'say-note voice-note');
      note.setAttribute('role', 'status');
      note.dataset.japaneseLookup = 'off';
      control.after(note);
    }
    note.textContent = text || '';
  }

  /** A read belongs to its control, and the app may draw that control's screen again while the read goes on (a page
   * settling as it opens, a box drawn again). For a control that stands once on the screen this returns how to find
   * "the same control of the same word" afterwards; for any other control, null (its read ends with it). */
  function anchorOf(button) {
    const id = button?.id || '';
    const lookup = id ? () => doc.getElementById(id)
      : button?.dataset?.voiceSay === 'entry-headword' ? () => doc.querySelector('#sheet > .voice-say[data-voice-say="entry-headword"]')
        : button?.dataset?.voiceBody ? () => doc.querySelector('.voice-say[data-voice-body]') : null;
    if (!lookup) return null;
    const subject = (node) => node.closest('#mini')?.dataset.uiContentValue || node.closest('.kp-card')?.dataset.card || node.closest('#sheet')?.dataset.node ||
      node.dataset.voiceBody || `${node.dataset.voiceWord || ''}|${node.dataset.voiceText || ''}`;
    const was = subject(button);
    return () => { const now = lookup(); return now && now !== button && subject(now) === was ? now : null; };
  }

  /** Whether `button` is saying a turn its own tap started (not a read that started by itself). */
  const tapSpeaking = (button) => !!button && spoken?.button === button && !spoken.automatic && !!spoken.session && !spoken.session.ended;

  /** Whether that turn has been asked for and nothing of it has sounded yet. A press now is the same wish again: it must not
   * take the sound away that is on its way. */
  const tapLoading = (button) => tapSpeaking(button) && !spoken.voiced && spoken.session.state === 'loading';

  /** Whether something the learner pressed is still being said (a tutor's reply, an example, a card's back, a selection), the
   * article's own read aside (readerBusy). A word that would say itself waits for none of these and cuts none of them: only
   * pause stops what a press started. A control whose screen has gone says nothing more (rescan ends it). */
  function pressedReadOn() {
    if (spoken) return !spoken.automatic && !!spoken.session && !spoken.session.ended &&
      (!spoken.button || spoken.button.isConnected !== false || !!spoken.find?.());
    const other = seam.active();
    return !!other && !other.ended && other !== reader.session;
  }

  /** A read by itself held while the page is hidden: run when the page is shown again (a newer one replaces it). */
  let heldUntilShown = null;
  const whenShown = (run) => { heldUntilShown = run; };
  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden || !heldUntilShown) return;
    const run = heldUntilShown;
    heldUntilShown = null;
    run();
  });

  /** Speak `sentences` from `button`: a second tap stops it; whatever else was speaking ends first. With no voice to be
   * had it makes no sound and hands `onNote` the reason in one plain line (and '' again once a voice answers).
   * `automatic`: the read was not started by the learner's tap (a card's answer or an opened word saying itself): it
   * does not start at all when it could not be voiced, so it stops no other sound, and it never shows a line.
   * `toggle`: false for a read the app starts that is not a tap (the Speak room's line); `rate` overrides the reader's. */
  function speakFrom(button, request) {
    const { voiceKey, single = false, onNote = null, onDone = null, onSentence = null, automatic = false, toggle = true, rate = null } = request;
    // an address with no voice says what it has recordings of; a press that would find nothing at all still says why
    // recordings that ship with the app are heard at any address, each by itself
    const asGiven = request.room || request.stored || !voiceKey;
    const within = asGiven ? request.sentences : inOneBreath(request.sentences, voiceKey);
    const here = asGiven ? within : audible(within, voiceKey);
    const sentences = here.length ? here : within;
    if (button?.isConnected === false || button?.closest?.('[inert]') || (manualPassage && automatic)) return null;
    // his second tap on a control that is speaking its own turn stops it. A read by itself (the answer's word said as it
    // is shown) is nobody's tap: a tap then ends it and starts the control's own turn from the top (lead's ruling, 11-11).
    // A read the app starts that is not a tap (`toggle` false: the Speak room's line) never stops itself this way.
    // a press takes away the line an earlier press left (the line stands until the next press)
    if (!automatic && toggle) dropLine();
    if (!automatic && toggle && tapLoading(button)) return spoken.session;
    if (!automatic && toggle && tapSpeaking(button)) { seam.stop(); return null; }
    // a press's line stands for its four seconds; a read the app starts (the Speak room's line) hands it on as it was
    const tell = (line, why) => (toggle ? standLine(onNote, line, why) : onNote?.(line, why));
    if (!sentences.length) { if (!automatic) tell(silenceLine('nothing-to-say'), 'nothing-to-say'); return null; }
    if (automatic) {
      // a read of the article is under way (or yields to a word): nothing says itself over it (John, 2026-11-11)
      if (readerBusy()) return null;
      // and nothing says itself over what he pressed for: opening a word leaves a reply, an example or a card's back going
      if (pressedReadOn()) return null;
      // Nothing speaks by itself on a page he is not looking at, and nothing is asked for it. It is not used up: when the
      // page is shown again it is said if its control (its screen) still stands; otherwise it stays tappable.
      if (doc.hidden) { whenShown(() => { if (button?.isConnected) speakFrom(button, request); }); return null; }
      // a clip kept on this device is a voice to be had, connection or not
      if (seam.cannot(voiceKey, sentences[0]?.text, { reading: sentences[0]?.reading })) return null;
      // a page nobody has touched yet may not sound: asking the server then would be paid for and never heard
      const touched = doc.defaultView.navigator?.userActivation;
      if (touched && !touched.hasBeenActive) return null;
    }
    prime();
    // a read of the article that was playing and was ended in this same tap (the word box's 音: the app ends the read
    // before the word is said) yields to the word and takes itself up again when the word ends (yieldEnded)
    // Word and sentence speakers mounted inside a lookup bypass the app's stopPassageRead prelude.
    // Hand off the same sentence and pause state before the seam replaces either the read or a prior word.
    if (!automatic && toggle && readerBusy() && host.view?.() === 'reader' && button?.closest?.('#mini, #sheet')) readerApi.stop();
    const yieldFrom = automatic ? null : reader.justStopped;
    reader.justStopped = null;
    // `find`: the same control of the same word after the app has drawn its screen again (anchorOf)
    const mine = { button, session: null, over: false, voiced: false, automatic, find: anchorOf(button),
      body: button?.dataset?.voiceBody ? host.view?.() : null };
    const paint = (on) => {
      if (!mine.button?.isConnected) return;
      mine.button.classList.toggle('is-speaking', on);
      if (on) mine.button.setAttribute('aria-pressed', 'true'); else mine.button.removeAttribute('aria-pressed');
    };
    /** The control was drawn again while its read goes on: the new one takes the read over, lit as the old one was. */
    mine.adopt = (next) => {
      mine.button = next;
      mine.find = anchorOf(next);
      const state = mine.session?.state;
      paint(state === 'loading' || state === 'playing');
      if (state === 'loading') next.setAttribute('aria-busy', 'true');
    };
    const read = request.keptOnly === true ? seam.readKept : seam.read;
    mine.session = read({
      // his press asks the voice even inside the short wait after a lost connection or a slow answer (rule 8)
      sentences, voiceKey, room: request.room, saved: request.saved, prefetch: manualPassage || single ? 0 : 2,
      gapMs: single ? 0 : 260, rate: rate ?? reader.rate, press: !automatic, ...(onSentence ? { onSentence } : {}),
      // a voice answered: the line an earlier silence left beside the control goes
      onSource: () => { if (mine.over) return; mine.voiced = true; if (standing?.onNote === onNote) dropLine(); else onNote?.('', null); },
      onState: (state, code) => {
        if (mine.over) return;
        if (state === 'loading' || state === 'playing') { paint(true); mine.button?.setAttribute('aria-busy', String(state === 'loading')); }
        if (['done', 'stopped', 'error'].includes(state)) {
          mine.over = true;
          paint(false);
          mine.button?.removeAttribute('aria-busy');
          if (spoken === mine) spoken = null;
          // nothing of a card's passage is recorded yet: its word is said, where the card may say it (request.instead)
          if (code === 'no-recording' && state === 'error' && !mine.voiced && !automatic && request.instead?.length && mine.button?.isConnected) {
            speakFrom(mine.button, { ...request, sentences: request.instead, instead: null, single: true });
            yieldEnded(mine);
            return;
          }
          // no sound was made: his tap is told why, in words; a read by itself says nothing
          // (done with a code: what is recorded of it was said, and the rest is not recorded yet)
          const why = state === 'error' ? code || 'speak-failed' : state === 'done' ? code || (mine.voiced ? null : 'nothing-to-say') : null;
          if (why && !automatic) tell(silenceLine(why), why);
          onDone?.(state, code);
          yieldEnded(mine);
        }
      },
    });
    // the read is this control's from here: the lanes it quieted on the way in have all let go
    if (!mine.over) spoken = mine;
    if (yieldFrom) {
      reader.yielding = { pid: yieldFrom.pid, index: yieldFrom.index, resume: !yieldFrom.paused, word: mine };
      if (mine.over) yieldEnded(mine);
      else barChanged();
    }
    return mine.session;
  }
  /** The word the read yielded to has ended (said, failed, or stopped): the read takes itself up again at the same
   * sentence, unless he paused it meanwhile, left the article, or another sound took over. A refusal is the word's own:
   * the read goes on (the seam serves the clips it already holds). A read he had paused stays paused, on the bar too:
   * it waits at its sentence for his play. */
  function yieldEnded(word) {
    const y = reader.yielding;
    if (!y || y.word !== word) return;
    reader.yielding = null;
    reader.index = y.index;
    const p = host.passage();
    if (y.resume && p && p.id === y.pid && !seam.active()) startReader(p, y.index, { press: true });
    else {
      if (!y.resume && p && p.id === y.pid) reader.yielding = { pid: y.pid, index: y.index, resume: false, word: null };
      barChanged();
    }
  }

  /* ------------------------------------------------------------------ the article reader */
  // `owner` names the read that may repaint the bar: a read that was replaced or stopped says nothing more
  // `lit`: the sentence the bands are on; `yielding`: the read gave way to a word (the box's 音) and takes itself up again;
  // `justStopped`: a playing read was ended in this very task (a word said now is what it yields to); `title`: the
  // article's title, for the lock screen
  // `halted`: the read ended on a sentence it could not get or play (its reason stands on the bar); the lock screen keeps
  // the article, paused, and play takes it up at that sentence (fix round 1)
  const reader = { pid: null, session: null, owner: null, sentences: [], index: 0, rate: 1, failed: null, partly: null, source: null,
    lit: -1, yielding: null, justStopped: null, title: '', halted: false };
  // The sentence being read is one even band per line (modules/voice-bands.mjs), the same in every engine: the CSS Custom
  // Highlight API painted it in patches in WebKit (John's iPhone, 2026-11-11). The words carry data-speaking.
  const view = doc.defaultView;
  const readBands = createBands(doc, { layerClass: 'read-bands', bandClass: 'read-band' });
  const highlighting = () => host.highlight?.() !== false;
  const clearSpeaking = () => {
    for (const node of doc.querySelectorAll('#reader [data-speaking]')) node.removeAttribute('data-speaking');
    reader.lit = -1;
    readBands.hide();
  };
  /** The words of the lit sentence as the page stands now: drawn again, the sentence takes the page's new words. */
  const litWords = () => {
    const sentence = reader.sentences[reader.lit];
    if (!sentence) return [];
    if (stale(sentence)) remapReader();
    const shown = sentence.els.filter((node) => node.isConnected);
    for (const node of shown) if (!node.hasAttribute('data-speaking')) node.setAttribute('data-speaking', '');
    return shown;
  };
  /** A word's box, a page, the save strip, Save's chooser or a saved place's panel stands open over the article: the reader
   * does not move the text under his finger; following takes up again with the next sentence once it has closed. */
  const coverOpen = () => !!doc.getElementById('mini')?.getClientRects().length || !!doc.getElementById('sheet')?.isConnected ||
    !!doc.getElementById('seal-strip')?.isConnected || !!doc.getElementById('vocabulary-list-popover')?.isConnected ||
    !!doc.getElementById('save-place-panel')?.isConnected;
  /** The app draws the article again (a word looked up, a dial moved): the sentences keep their text and take the new
   * page's words. False when the text itself is no longer the one being read (the other version of the story). */
  function remapReader() {
    const p = host.passage();
    if (!p || p.id !== reader.pid) return false;
    const fresh = sentencesToRead(p);
    if (fresh.length !== reader.sentences.length || fresh.some((sentence, i) => sentence.text !== reader.sentences[i].text)) return false;
    fresh.forEach((sentence, i) => { reader.sentences[i].els = sentence.els; reader.sentences[i].breaks = sentence.breaks; });
    return true;
  }
  const stale = (sentence) => sentence.els.length > 0 && !sentence.els.some((node) => node.isConnected);
  /** The bands on the lit sentence: the lit words, their paragraph, the article and the page are watched, so a change of
   * size of any of them moves the light (2026-11-12). */
  /** The lit words' boxes, each run of words the voice says in one breath a group of its own (bandLines). */
  const litBoxes = () => {
    const breaks = reader.sentences[reader.lit]?.breaks;
    let group = 0;
    return litWords().flatMap((node) => {
      if (breaks?.has(node)) group += 1;
      return baseBoxes([node]).map((b) => ({ left: b.left, top: b.top, right: b.right, bottom: b.bottom, group }));
    });
  };
  const paintLit = () => readBands.show(litBoxes, '', () => {
    const words = litWords();
    return [...words, ...words.map((node) => node.closest('p') || node.parentElement), doc.getElementById('reader'), doc.body];
  });
  function followSentence(first) {
    // An inline reading or meaning is still under the learner's finger before the card opens.
    if (coverOpen() || doc.querySelector('#reader .tok[data-ladder-rung="reading"], #reader .tok[data-ladder-rung="gloss"]')) return;
    const box = first.getBoundingClientRect();
    if (box.top < 96 || box.bottom > view.innerHeight - 140)
      first.scrollIntoView({ block: 'center', behavior: view.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  function showSentence(index, resume = false) {
    // Pausing keeps the band and its observers. Let playback resume without
    // remeasuring the page. Only follow if this same read is still on screen.
    if (resume && reader.lit === index) {
      const first = reader.sentences[index]?.els.find(node => node.isConnected);
      if (first?.hasAttribute('data-speaking') && view?.requestAnimationFrame) {
        const session = reader.session;
        view.requestAnimationFrame(() => {
          if (doc.hidden || reader.session !== session || session?.state !== 'playing' ||
              session.index !== index || reader.lit !== index || !first.isConnected ||
              !first.hasAttribute('data-speaking') || host.passage()?.id !== reader.pid) return;
          followSentence(first);
        });
        return;
      }
    }
    clearSpeaking();
    if (!reader.sentences[index]) return;
    reader.lit = index;
    const first = litWords()[0];
    if (!first) return;
    // "no highlighting at all" (Settings, 筆と声): nothing is drawn over the text; the words still carry data-speaking
    // (state, no style), the read goes on in its order, and the page follows the sentence below
    if (highlighting()) paintLit();
    followSentence(first);
  }
  /** The article's sentences as they stand on the page: the text from the article's own tokens, the place from the
   * page's words. A reading printed in brackets after a word is not said twice. */
  function readerTokens(p, proseOnly, withAnnotations = false) {
    const root = doc.getElementById('reader');
    if (!root || !p?.tokens) return [];
    const rows = [];
    for (const node of root.querySelectorAll('.tok[data-index]')) {
      const annotation = node.dataset.readerAnnotation === 'true';
      if (annotation && !withAnnotations) continue;
      const start = Number(node.dataset.index), end = node.dataset.indexEnd !== undefined ? Number(node.dataset.indexEnd) : start;
      const text = p.tokens.slice(start, end + 1).map((token) => String(token?.s || '')).join('');
      if (!text) continue;
      const block = node.closest('p.reader-prose');
      if (block || !proseOnly) rows.push({ node, text, block: block || root });
    }
    return rows;
  }
  /** What a read of the article says: a line the voice's maker refused is left out, and the read goes on behind it. */
  const sentencesToRead = (p) => articleSentences(p).filter((one) => !neverHeard(one.text, spokenText));
  function articleSentences(p) {
    const manual = typeof manualPassage !== 'undefined' && manualPassage;
    const tokens = readerTokens(p, manual);
    const clips = host.narration?.(p);
    if (Array.isArray(clips) && clips.length) {
      // Recordings must cover the whole text in order. Match at the cursor so repeated words keep their places.
      const matchRecorded = (rows) => {
        let joined = '';
        const spans = rows.map((row) => { const from = joined.length; joined += row.text.replace(QUOTES, ''); return { node: row.node, from, to: joined.length }; });
        const recorded = [];
        let cursor = 0;
        for (const clip of clips) {
          if (typeof clip?.src !== 'string' || !clip.src.trim() || typeof clip.text !== 'string') break;
          const needle = clip.text.replace(QUOTES, '');
          if (!needle || !joined.startsWith(needle, cursor)) break;
          const from = cursor;
          cursor += needle.length;
          recorded.push({ text: clip.text, recorded: { src: clip.src },
            els: spans.filter((span) => span.from < cursor && span.to > from).map((span) => span.node) });
        }
        return recorded.length === clips.length && cursor === joined.length ? recorded : null;
      };
      const recorded = matchRecorded(tokens);
      if (recorded) return recorded;
      // A printed reading is dropped from generated speech, but an approved recording may say it: only after the text
      // without notes has failed to match, try the page's note tokens too, all or nothing.
      const noted = readerTokens(p, manual, true);
      if (noted.length > tokens.length) {
        const withNotes = matchRecorded(noted);
        if (withNotes) return withNotes;
      }
    }
    const blocks = new Map();
    for (const row of tokens) { if (!blocks.has(row.block)) blocks.set(row.block, []); blocks.get(row.block).push(row); }
    if (manual) return manualArticleSentences(p, blocks);
    const sentences = [];
    for (const rows of blocks.values()) {
      let joined = '';
      const spans = rows.map((row) => { const from = joined.length; joined += row.text; return { node: row.node, from, to: joined.length }; });
      let pieces = [];
      try { pieces = splitSentences(joined); } catch { /* nothing to read in this paragraph */ }
      // the light follows the voice: a word the voice leaves out (English, an address: voice-seam.mjs, spokenText) is not lit
      for (const piece of pieces) {
        const unsaid = unspokenRanges(joined.slice(piece.start, piece.end)).map(([a, b]) => [piece.start + a, piece.start + b]);
        const quiet = (span) => {
          if (!unsaid.length) return false;
          for (let at = span.from; at < span.to; at += 1) if (!/\s/u.test(joined[at]) && !unsaid.some(([a, b]) => at >= a && at < b)) return false;
          return true;
        };
        // and where the voice leaves words out between words it says, the light breaks there (breaks: a word after a gap)
        const els = [], breaks = new Set();
        let gap = false;
        for (const span of spans.filter((one) => one.from < piece.end && one.to > piece.start)) {
          if (quiet(span)) { gap = els.length > 0; continue; }
          if (gap) breaks.add(span.node);
          gap = false;
          els.push(span.node);
        }
        sentences.push({ text: piece.text, els, breaks });
      }
    }
    return sentences;
  }
  const readerActive = () => !!reader.session && !reader.session.ended;
  /** How long a selection waits for its first sentence to begin sounding before it is given up (the client's own wait is 20 s). */
  const FIRST_CLIP_MS = 8000;
  const readerBusy = () => readerActive() || !!reader.yielding;
  let readSessions = 0;
  /** The player has just assigned this occurrence's blob. Only its audible start can admit the next sentence. */
  function watchReaderPlaying(index, admit) {
    const src = audio?.src;
    if (!src?.startsWith('blob:') || !audio.addEventListener || !audio.removeEventListener) return;
    const playing = (event) => {
      if (event.isTrusted !== true || event.target !== audio || event.currentTarget !== audio ||
          audio.src !== src || audio.currentSrc !== src ||
          audio.paused || audio.ended || audio.loop || audio.muted || !(audio.volume > 0) || audio.seeking ||
          audio.error || !(audio.readyState >= 3) || reader.index !== index || reader.session !== seam.active()) return;
      admit();
    };
    audio.addEventListener('playing', playing);
    return () => audio.removeEventListener('playing', playing);
  }
  /** `press`: his play (the bar, the lock screen, the earphones); a read taking itself up again after a word is not. */
  function startReader(p, from = 0, { press = false } = {}) {
    // his play on a read that ended on a sentence it could not get: should it fail again before it sounds (the server's
    // wait after a slow answer or a lost connection, the network still gone), the lock screen keeps the article, paused,
    // as the bar keeps its play (fix round 2, the re-check's F3)
    const takenUp = reader.halted && reader.pid === p.id;
    reader.pid = p.id;
    reader.title = String(readingTitle(p) || '');
    // which read this is, on the page: a read that goes on keeps its number (the checks read it)
    doc.documentElement.dataset.readSession = String(++readSessions);
    reader.sentences = sentencesToRead(p);
    // The first clip can still be pending when this article is closed again.
    // Never let the new passage inherit the last passage's sentence number.
    const startAt = Math.max(0, Math.min(from | 0, reader.sentences.length - 1));
    reader.index = startAt;
    reader.failed = null;
    reader.partly = null;
    reader.halted = false;
    if (!reader.sentences.length) {
      if (manualPassage && readerBusy()) readerApi.stop();
      reader.failed = { pid: p.id, code: manualPassage ? 'recording-missing' : 'nothing-to-say' };
      barChanged();
      return;
    }
    const mine = {};
    if (manualPassage && !reader.sentences[0].recorded) {
      if (!press || doc.hidden) { barChanged(); return; }
      mine.current = () => reader.owner === mine && reader.pid === p.id && host.view?.() === 'reader' &&
        host.passage?.() === p && !host.cardRevealed?.() && !doc.hidden && doc.visibilityState === 'visible' &&
        resolveManualPassage()?.client === client;
      mine.watch = watchReaderPlaying;
    }
    prime();
    const ticket = articlePractice?.begin(p);
    reader.owner = mine;
    reader.session = null;
    // whether this read has sounded: only a read he has heard keeps the lock screen when it ends on a sentence it could
    // not get (a read that never found a voice leaves nothing there)
    let voiced = false;
    const session = seam.read({
      sentences: reader.sentences, voiceKey: voiceKeyOf('article', p.id), from: startAt, rate: reader.rate, press,
      prefetch: manualPassage ? 0 : undefined,
      manualReader: mine.watch ? mine : null,
      stopRecorded: () => host.stopRecorded?.(), rateRecorded: (rate) => host.rateRecorded?.(rate),
      onSentence: (index) => {
        if (reader.owner !== mine) return;
        if (index < 0) { clearSpeaking(); return; }
        reader.index = index;
        showSentence(index);
      },
      // the bar's note names where this sentence comes from: the recording or the voice server
      onSource: (source) => {
        if (reader.owner !== mine) return;
        voiced = true;
        reader.source = { source };
        // a recording plays on its own element: the silence held on this one is not needed under it
        if (source === 'recorded') pocket.letGo();
        barChanged();
      },
      onState: (state, code) => {
        if (reader.owner !== mine) return;
        // Prefetch never owns the bookmark. Only a new foreground wait does.
        if (state === 'loading' && Number.isInteger(reader.session?.index)) {
          reader.index = reader.session.index;
          if (reader.lit >= 0 && reader.lit !== reader.index) clearSpeaking();
        }
        if (state === 'done') articlePractice?.finish(ticket, { state, from, voiced, index: reader.index, total: reader.sentences.length });
        if (state === 'done') { reader.index = 0; reader.partly = code === 'sentence-left-out' ? { pid: p.id, code } : null; }
        if (state === 'error') {
          reader.failed = { pid: p.id, code: code || 'failed' };
          // the sentence it could not get (or play) is where play takes it up, not the one heard before it (fix round 1)
          if (Number.isInteger(reader.session?.index)) reader.index = reader.session.index;
          reader.halted = voiced || takenUp;
        }
        if (['done', 'stopped', 'error'].includes(state)) clearSpeaking();
        // waiting for the next clip on a hidden page, the element holds silence so the page goes on sounding (L1); a clip
        // that starts takes the element itself, and a pause or an end lets the silence go
        if (state === 'loading') { if (doc.hidden) pocket.hold(); } else if (state !== 'playing') pocket.letGo();
        // the first states arrive while the read is still being set up; the bar is painted once it stands (below)
        if (reader.session) barChanged();
      },
    });
    if (reader.owner === mine) reader.session = session;
    barChanged();
  }
  /** Whether the article can be read aloud here: always where there is a voice; at an address without one only when every
   * sentence of it can be heard. Asked at each repaint of the bar, so the answer is kept with the article for as long as
   * the list of recordings and the device's own index stay what they were. */
  const canRead = new WeakMap();
  function articleHeard(p, plan, voiceKey) {
    if (!voiceless() || plan[0]?.recorded) return true;
    const sign = `${plan.length}|${endpoint?.recordings.edition ?? ''}|${clips.isReady?.() === true}`;
    const known = canRead.get(p);
    if (known?.sign === sign) return known.heard;
    const heard = wholeHeard(plan, voiceKey);
    canRead.set(p, { sign, heard });
    return heard;
  }
  const readerApi = {
    /** A reader word's meaning was deliberately opened at this source token: the article-break invitation hears it. */
    noteLookup(p, token, index, anchor) { return articlePractice?.lookup(p, token, index, anchor); },
    /** What the play bar shows for this article. */
    state(p) {
      const inventory = host.previewRecordings;
      const previewInventory = manualPassage === true && Array.isArray(inventory);
      const here = reader.pid === p.id;
      // a read that yields to a word shows as playing (paused, if he paused it meanwhile)
      const y = here && reader.yielding ? reader.yielding : null;
      const active = here && (readerActive() || !!y);
      const state = y ? (y.resume ? 'playing' : 'paused') : active ? reader.session.state : 'idle';
      const plan = active ? reader.sentences : sentencesToRead(p);
      const narrated = !!plan[0]?.recorded;
      // A private recorded-only preview says once when its inventory does not cover the whole plan, so the bar never
      // offers a read that would have to ask the broker for a sentence the preview does not carry.
      const previewMissing = previewInventory &&
        !previewRecordingAvailable(manualPassage, inventory, voiceKeyOf('article', p.id), plan);
      // No voice for this article (a play that ended silent, or one that would): the bar says so in a few words, and
      // `line` is the whole sentence. An article with its own recording plays it, paired or not.
      const voiceKey = narrated ? null : voiceKeyOf('article', p.id);
      let now = narrated ? null : seam.cannot(voiceKey);
      // A server refusal need not prevent this entire remaining passage. Only
      // suppress the idle warning. Playback still checks the real bytes.
      if (!active && now && PASSING.has(now) && !manualPassage && plan.length) {
        const at = here ? Math.max(0, Math.min(reader.index, plan.length - 1)) : 0;
        if (plan.slice(at).every(({ text }) => text && seam.cannot(voiceKey, text) === null)) now = null;
      }
      const failed = here && reader.failed ? reader.failed.code : null;
      const partly = here && !active && reader.partly?.pid === p.id ? reader.partly.code : null;
      // a reason that passes (he paired, the minute went by, the connection came back) is read as it stands now; a
      // read that is under way names its voice until it ends
      let silent = failed && !PASSING.has(failed) ? failed : active ? null : now;
      if (silent === 'not-paired' && seam.status().pairAgain) silent = 'authentication-required';
      // without a voice the note is the cause's short form; its title (below) the whole line
      let note;
      if (silent) note = reasonWords(silent);
      else if (narrated) note = host.narrationVoiceName?.(p) || tx(...VOICE_SOURCES.recorded);
      // where the read is, not which machine speaks (Settings names that)
      else if (active) note = `${reader.index + 1} / ${plan.length}`;
      // heard to its end, but for a sentence that no voice will say
      else if (partly) note = reasonWords(partly);
      else note = tx(`全${plan.length}文`, `${plan.length} sentence${plan.length === 1 ? '' : 's'}`);
      return {
        available: active || articleHeard(p, plan, voiceKeyOf('article', p.id)), narrated, active, playing: active && (state === 'loading' || state === 'playing'), paused: active && state === 'paused',
        loading: active && state === 'loading', index: here ? reader.index : 0,
        total: plan.length,
        rate: reader.rate, failed: here && !!reader.failed, note, silent: silent || null, line: silent ? silenceLine(silent) : partly ? silenceLine(partly) : '',
        ...(previewInventory ? { recordedPreview: true } : {}),
        ...(previewMissing ? { previewMissing: true } : {}),
      };
    },
    /** Play, pause or resume. A read that was stopped starts again at the sentence it had reached. */
    toggle(p) {
      // his press on the bar takes away a line a control's press left (it stands until the next press)
      dropLine();
      // while the read yields to a word: pause holds it where it is; play again takes it up now
      const y = reader.yielding && reader.yielding.pid === p.id ? reader.yielding : null;
      if (y) {
        if (y.resume) { y.resume = false; barChanged(); return; }
        reader.yielding = null;
        startReader(p, y.index, { press: true });
        return;
      }
      if (reader.pid === p.id && readerActive()) {
        const state = reader.session.state;
        if (state !== 'paused') reader.session.pause();
        // the page may have been drawn again while paused; if it now shows another text, the read starts over on it
        else if (reader.sentences.some(stale) && !remapReader()) { startReader(p, 0, { press: true }); return; }
        // his play on the paused read is his press: it ends the short wait after a lost connection or a slow answer, so
        // the read asks for the sentence it held back and goes on (rule 8; the bar, the lock screen and the earphones)
        else {
          const session = reader.session;
          prime();
          session.resume({ press: true });
          if (reader.session === session && session.state === 'playing') showSentence(session.index, true);
        }
        barChanged();
        return;
      }
      // a read that ended where no recording is to be had begins again while none can be made: what is recorded is heard
      const stuck = reader.failed?.code === 'no-recording' && client.makesNew?.() === false;
      startReader(p, reader.pid === p.id && !stuck ? reader.index : 0, { press: true });
    },
    nextRate() {
      reader.rate = READER_RATES[(READER_RATES.indexOf(reader.rate) + 1) % READER_RATES.length];
      if (readerActive()) reader.session.setRate(reader.rate);
      else if (seam.active()) seam.active().setRate(reader.rate);
      return reader.rate;
    },
    stop() {
      const session = reader.session;
      // the app ends a playing read before the word box's 音 says its word: if a word is said in this same task, the
      // read yields to it (speakFrom); otherwise it has ended (leaving the article, Back, another passage)
      const yielding = reader.yielding;
      reader.yielding = null;
      if (session && !session.ended && ['loading', 'playing', 'paused'].includes(session.state))
        reader.justStopped = { pid: reader.pid, index: reader.index, paused: session.state === 'paused' };
      else if (yielding) reader.justStopped = { pid: yielding.pid, index: yielding.index, paused: !yielding.resume };
      if (reader.justStopped) Promise.resolve().then(() => { reader.justStopped = null; });
      reader.session = null;
      reader.owner = null;
      reader.halted = false;
      if (session && !session.ended) session.stop();
      clearSpeaking();
      pocket.letGo();
      // the lock screen lets go of a read that has ended (it shows itself again if the read yields to a word now)
      syncMedia();
    },
    active: readerActive,
  };

  /* ------------------------------------------------------------------ in his pocket (L1, 2026-11-12) */
  // "An article plays through with the screen locked." Hidden, the read goes on (corridor.js ends only the other sounds);
  // between sentences nothing waits on a timer (gapSleep); a wait for a clip holds the element with silence; the lock
  // screen shows the read with play, pause, next and previous; a pause from outside is a pause.
  const icon = (name, sizes) => ({ src: new URL(name, doc.baseURI).href, sizes, type: 'image/png' });
  const media = createReaderMediaSession({ navigator: view.navigator, MediaMetadata: view.MediaMetadata,
    artwork: [icon('icon-512.png', '512x512'), icon('icon-192.png', '192x192')] });
  /** The article being read, while he is still on it. */
  const readHere = () => { const p = host.passage(); return p && p.id === reader.pid ? p : null; };
  /** One sentence on or back, from the lock screen. A read paused there stays paused, at its new sentence. */
  function step(by) {
    if (!readerActive()) return;
    const at = reader.session.index, to = Math.min(Math.max(0, at + by), reader.sentences.length - 1);
    if (by > 0 && to === at) return;
    reader.session.jump(to);
    reader.index = to;
    if (reader.session.state === 'paused') showSentence(to);
    // the clip of the new sentence is still on its way: a hidden page holds the element with silence meanwhile
    else if (reader.session.state === 'loading' && doc.hidden) pocket.hold();
    barChanged();
  }
  const mediaActions = {
    play: () => {
      const p = readHere(), y = reader.yielding;
      // a read that ended on a sentence it could not get is taken up at that sentence, as the bar's play does
      if (p && ((y && !y.resume) || (!y && readerActive() && reader.session.state === 'paused') || (!y && !readerActive() && reader.halted))) readerApi.toggle(p);
    },
    pause: () => {
      const p = readHere(), y = reader.yielding;
      if (p && ((y && y.resume) || (!y && readerActive() && reader.session.state !== 'paused'))) readerApi.toggle(p);
    },
    nexttrack: () => step(1),
    previoustrack: () => step(-1),
  };
  /** While a read exists (playing or paused, or giving way to a word) the lock screen shows it. A read that ended on a
   * sentence it could not get stays there too, paused, while he is on the article (the bar offers its play): its play
   * takes it up at that sentence (fix round 1). Otherwise it is clear. */
  function syncMedia() {
    const y = reader.yielding;
    if (!readerActive() && !y) {
      if (reader.halted && readHere()) media.show({ title: reader.title, playing: false, actions: mediaActions });
      else media.clear();
      return;
    }
    media.show({ title: reader.title, playing: y ? !!y.resume : reader.session.state !== 'paused', actions: mediaActions });
  }
  // A pause nobody in this app asked for (a call, another app's sound, the lock screen's own button, headphones out): the
  // read is paused at its sentence, and the bar and the lock screen say so; nothing takes it up again by itself.
  pocket.onOutsidePause(() => {
    const y = reader.yielding;
    // the read had given way to a word or a selection: that voice ends, and the read waits paused at its sentence for his play
    if (y) { if (y.resume) { y.resume = false; if (seam.active()) seam.stop(); barChanged(); } return; }
    if (!readerActive() || seam.active() !== reader.session) return;
    if (reader.session.state === 'playing' || reader.session.state === 'loading') reader.session.pause();
  });
  doc.addEventListener('visibilitychange', () => {
    if (!readerActive()) return;
    if (reader.owner?.current && !reader.owner.current()) { readerApi.stop(); return; }
    const state = reader.session.state;
    if (doc.hidden) { if (state === 'loading') pocket.hold(); return; }
    if (state === 'loading') pocket.letGo();
    // shown again: the sentence being read is lit and the page is at it (showSentence leaves the page still under an open
    // word box), and the bar says where the read is
    if (reader.lit >= 0) showSentence(reader.lit);
    barChanged();
  });
  // A tap on a word while the article is being read is the word's own, as when it is idle: its box opens, Save and the
  // lists work, and the read goes on. Only the pause control stops it (John, 2026-11-11: "when i hit play, the only
  // thing that should stop that is hitting the pause button itself").

  /** The review card's own sentence on the answer side, as sentences to read (none when the card has no sentence). */
  const cardSentence = () => { const node = doc.querySelector('.review-face p.review-cloze'); return node ? japaneseSentences(shownText(node)) : []; };

  /* ------------------------------------------------------------------ the quiet speaker mark */
  const sheetNode = (node) => {
    const raw = node.closest('#sheet')?.dataset.node || '';
    const cut = raw.indexOf(':');
    return cut < 0 ? { type: '', id: '' } : { type: raw.slice(0, cut), id: raw.slice(cut + 1) };
  };
  const cardWord = () => manualPassage ? '' : doc.getElementById('card-say')?.dataset.voiceWord || '';
  const passageKey = (node) => {
    const id = node.closest('#sheet')?.querySelector('.scale-thread[data-passage-id]')?.dataset.passageId ||
      node.dataset?.sourceId || (host.view() === 'reader' ? host.passage()?.id : '') || '';
    return id ? voiceKeyOf('article', id) : null;
  };
  const sheetKey = (node) => {
    const { type, id } = sheetNode(node);
    if (type === 'word' || type === 'kanji' || type === 'idiom') return voiceKeyOf('word', id);
    if (type === 'grammar' || type === 'particle') return voiceKeyOf('word', shownText(node.closest('#sheet').querySelector('h2.headword'), '.headword-alt') || id);
    return passageKey(node) || voiceKeyOf('word', cardWord() || 'sentence');
  };
  const askWord = (text, word) => wordVoiceRequest(text, word, manualPassage ? voiceKeyOf('word', word || text) : null, host.usualReading?.(word) || '');
  /** The first sentence of a turn that begins with a word: { text, reading? }, without the word's key. */
  const wordSaid = (text, word) => { const { text: said, reading } = askWord(text, word); return reading ? { text: said, reading } : { text: said }; };
  const headwordReads = (node, type) => {
    const text = entryVoiceText(node, type);
    const said = text && type === 'word' ? wordSaid(text, shownText(node, '.headword-alt')) : null;
    return said?.reading ? [said] : text ? japaneseSentences(text) : null;
  };
  const sameSound = (a, b) => kanaOnly(a).replace(/[ァ-ヶ]/gu, (one) => String.fromCharCode(one.charCodeAt(0) - 96)) ===
    kanaOnly(b).replace(/[ァ-ヶ]/gu, (one) => String.fromCharCode(one.charCodeAt(0) - 96));
  const kanaOnly = (text) => text.replace(/[^\p{Script=Hiragana}\p{Script=Katakana}ー]/gu, '');
  function kanjiReads(readings, voiceKey) {
    const each = [...new Set(readings.map(kanaOnly))].filter(Boolean).map((text) => ({ text }));
    // the character's own recording says its main readings in one breath, in its own order; the others follow where they
    // can be made or are held here
    const main = endpoint?.recordings.together(voiceKey, each.map((one) => one.text)) || '';
    const rest = main ? each.filter((one) => !main.split('、').some((part) => sameSound(part, one.text)) &&
      (client.makesNew?.() !== false || seam.known(one.text, voiceKey) === true)) : [];
    return { sentences: main ? [{ text: main }, ...rest] : each, voiceKey, single: main !== '' && !rest.length, gapMs: 320 };
  }
  function authoredQuotePlan(node) {
    const page = doc.defaultView;
    if (!manualPassage || previewClient.manualPassage !== true || page?.isSecureContext !== true ||
        page.self !== page || page.top !== page) return null;
    const url = new URL(page.location.href);
    if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !Number(url.port) ||
        url.username || url.password || url.href.includes('#') ||
        (url.pathname !== '/next/' && url.pathname !== '/next/index.html')) return null;
    if (node.isConnected !== true || (node.ownerDocument && node.ownerDocument !== doc) ||
        node.nodeType !== 1 || node.tagName !== 'P' || node.getAttribute('role') === 'button' ||
        node.childNodes.length !== 1 || node.childNodes[0].nodeType !== 3 ||
        node.hidden || node.getAttribute('aria-hidden') === 'true' || node.isContentEditable ||
        node.matches('.visually-hidden, .review-cloze, .sentence-gap, .kp-blank, .cd-gap')) return null;

    const binding = Object.getOwnPropertyDescriptor(node, 'bundledVoiceQuote');
    if (!binding || binding.enumerable || binding.configurable || binding.writable !== false) return null;
    const source = binding.value;
    const fields = ['sourceKind', 'sourceId', 'sourceDigest', 'unit', 'start', 'end'];
    if (!source || typeof source !== 'object' || !Object.isFrozen(source) || Reflect.ownKeys(source).length !== fields.length ||
        fields.some((key) => Object.getOwnPropertyDescriptor(source, key)?.writable !== false)) return null;
    const { sourceKind, sourceId, sourceDigest, unit, start, end } = source;
    if (sourceKind !== 'bundled-passage' || unit !== 'token-index' ||
        typeof sourceId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/u.test(sourceId) ||
        typeof sourceDigest !== 'string' || !/^[0-9a-f]{64}$/u.test(sourceDigest) ||
        !Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(end) || end <= start) return null;

    const text = node.textContent;
    if (!isNormalSpeechText(text) || [...text].length > MAX_DYNAMIC_CODEPOINTS ||
        /[\p{Cc}\p{Cf}\p{Cs}_＿□■]|［ *… *］/u.test(text) || !isJapaneseEnough(text)) return null;
    const voiceKey = voiceKeyOf('article', sourceId);
    if (voiceKey !== 'article:' + sourceId ||
        host.approvedBundledQuote?.({ sourceId, sourceDigest, start, end, voiceKey, textHash: sha256(text) }) !== true) return null;
    return { sentences: [{ text }], voiceKey };
  }
  const PRACTICE_ONCE_FORBIDDEN = /[\p{Cc}\p{Cf}\p{Cs}_＿□■]|［\s*…\s*］/u;
  function practiceOncePlan(audioRow) {
    const modal = audioRow?.closest?.('[data-practice-once-modal="true"]');
    if (!modal || modal.dataset.practiceOnceRevealed !== 'true') return null;
    const answer = modal.querySelector('[data-practice-once-answer="true"]');
    if (!answer || answer.hidden) return null;
    const sentEl = modal.querySelector('.ws-practice-once-sentence');
    if (!sentEl || sentEl.isConnected !== true || sentEl.dataset?.clozeWithheld === '1') return null;
    const text = shownText(sentEl);
    if (!text || !spokenText(text)) {
      return { ok: false, code: 'nothing-to-say', note: silenceLine('nothing-to-say') };
    }
    const unavailableLine = tx('この文の音声は利用できません。', 'Audio is unavailable for this sentence.');
    if (PRACTICE_ONCE_FORBIDDEN.test(text) || !isNormalSpeechText(text) || [...text].length > MAX_DYNAMIC_CODEPOINTS) {
      return { ok: false, code: 'practice-once-unavailable', note: unavailableLine };
    }
    const binding = Object.getOwnPropertyDescriptor(sentEl, 'practiceOnceVoiceSource');
    const source = binding && !binding.enumerable && !binding.configurable && binding.writable === false ? binding.value : null;
    const fields = ['sourceKind', 'passage', 'word', 'text'];
    if (!source || typeof source !== 'object' || !Object.isFrozen(source) ||
        Reflect.ownKeys(source).length !== fields.length ||
        fields.some((key) => Object.getOwnPropertyDescriptor(source, key)?.writable !== false) ||
        source.text !== text) {
      return { ok: false, code: 'practice-once-unavailable', note: unavailableLine };
    }
    let voiceKey;
    if (typeof host.approvePracticeOnce === 'function') {
      const verdict = host.approvePracticeOnce({
        sourceKind: source.sourceKind,
        passage: source.passage,
        word: source.word,
        text,
      });
      if (!verdict || verdict.ok !== true) {
        return { ok: false, code: 'practice-once-unavailable', note: unavailableLine };
      }
      voiceKey = voiceKeyOf(verdict.kind === 'article' ? 'article' : 'word', verdict.id);
    } else if (source.sourceKind === 'bundled-passage' && typeof source.passage === 'string' && source.passage) {
      voiceKey = voiceKeyOf('article', source.passage);
    } else if (source.sourceKind === 'bundled-example' && typeof source.word === 'string' && source.word) {
      voiceKey = voiceKeyOf('word', source.word);
    } else {
      return { ok: false, code: 'practice-once-unavailable', note: unavailableLine };
    }
    const sentences = japaneseSentences(text);
    if (!sentences.length) {
      return { ok: false, code: 'nothing-to-say', note: silenceLine('nothing-to-say') };
    }
    if (isStoredPreview && !hasRecording(voiceKey, sentences)) {
      return { ok: false, code: 'recording-missing', note: tx('録音はありません', 'No recording') };
    }
    return { ok: true, sentences, voiceKey, text };
  }
  function renderPracticeOnceUnavailable(audioRow, plan) {
    const existing = audioRow.querySelector(':scope > .voice-say[data-voice-say="practice-once"]');
    if (existing && spoken?.button === existing) {
      const was = spoken;
      spoken = null;
      if (was.session && !was.session.ended) was.session.stop();
    }
    if (plan.code === 'recording-missing') {
      if (audioRow.querySelector(':scope > .preview-voice-note')?.textContent === plan.note) return;
      const note = el('span', 'preview-voice-note', plan.note);
      note.dataset.japaneseLookup = 'off';
      note.setAttribute('role', 'status');
      audioRow.replaceChildren(note);
      return;
    }
    const mark = el('button', 'play-mark voice-say');
    mark.type = 'button';
    mark.disabled = true;
    mark.setAttribute('aria-disabled', 'true');
    mark.dataset.voiceSay = 'practice-once';
    mark.dataset.voiceUnavailable = 'true';
    mark.dataset.practiceOnceCode = plan.code;
    mark.dataset.japaneseLookup = 'off';
    const label = tx('この文の音声は利用できません', 'Audio unavailable for this sentence');
    mark.title = plan.note || label;
    mark.setAttribute('aria-label', label);
    mark.append(uiIcon('speaker'));
    const note = el('span', 'say-note voice-note', plan.note || label);
    note.setAttribute('role', 'status');
    note.dataset.voiceUnavailableNote = 'true';
    note.dataset.japaneseLookup = 'off';
    audioRow.replaceChildren(mark, note);
  }
  function mountPracticeOnceAudio(root) {
    for (const audioRow of root.querySelectorAll('[data-practice-once-modal="true"] [data-practice-once-audio="true"]')) {
      const plan = practiceOncePlan(audioRow);
      const existing = audioRow.querySelector(':scope > .voice-say[data-voice-say="practice-once"]');
      if (!plan) {
        if (existing && spoken?.button === existing) {
          const was = spoken;
          spoken = null;
          if (was.session && !was.session.ended) was.session.stop();
        }
        if (audioRow.childNodes.length) audioRow.replaceChildren();
        continue;
      }
      if (!plan.ok) {
        if (existing && existing.dataset.voiceUnavailable === 'true' && existing.dataset.practiceOnceCode === plan.code) continue;
        renderPracticeOnceUnavailable(audioRow, plan);
        continue;
      }
      if (existing && existing.dataset.voiceUnavailable !== 'true' && existing.dataset.practiceOnceText === plan.text) continue;
      const mark = makeMark({ id: 'practice-once' }, false);
      mark.dataset.practiceOnceText = plan.text;
      onlyItsOwn(mark);
      mark.addEventListener('click', (event) => {
        event.stopPropagation();
        if (!mark.isConnected) return;
        const now = practiceOncePlan(audioRow);
        if (!now || !now.ok) {
          if (now) renderPracticeOnceUnavailable(audioRow, now);
          else audioRow.replaceChildren();
          return;
        }
        speakFrom(mark, {
          sentences: now.sentences,
          voiceKey: now.voiceKey,
          onNote: (line) => { mark.title = line || mark.getAttribute('aria-label'); noteBeside(mark, line); },
        });
      });
      audioRow.replaceChildren(mark);
    }
  }
  /** Every place with Japanese and no listen control of its own. `at` says where the mark goes. `appOnly`: not in the
   * private manual preview, whose passages have their own rules; `whole`: the mark's name says it reads the whole passage;
   * `body`: a text long enough to be read while he looks words up in it; `onCard`: its press never turns the card. */
  const RULES = [
    { id: 'entry-headword', find: '#sheet > h2.headword', at: 'before',
      read: (node) => {
        const { type } = sheetNode(node);
        if (type !== 'word' && type !== 'grammar' && type !== 'idiom' && type !== 'particle') return null;
        const sentences = headwordReads(node, type);
        return sentences && { sentences, voiceKey: sheetKey(node), single: true };
      } },
    { id: 'kanji-reading', find: '#sheet dl.kv[data-kanji-readings] > dd', at: 'append',
      read: (node) => {
        return kanjiReads([...node.querySelectorAll('.reading-item')].map((item) => shownText(item)), sheetKey(node));
      } },
    // A saved kanji's card, on both sides: the readings its answer prints, as the kanji's own page says them; none is picked for it.
    { id: 'review-kanji', find: '.review-face > .review-front[data-kanji-say]', at: 'after', appOnly: true, onCard: true,
      read: (node) => kanjiReads(node.dataset.kanjiSay.split('・'), voiceKeyOf('word', shownText(node))) },
    { id: 'example', find: '#sheet .example > p.example-ja, #sheet p.teacher-source-quote, #sheet p.sent-reader', at: 'before',
      read: (node) => ({ sentences: japaneseSentences(shownText(node)), voiceKey: sheetKey(node) }) },
    { id: 'phrase', find: '#sheet .use-phrase > p.use-ja', at: 'before',
      read: (node) => {
        const said = manualPassage ? { text: node.dataset.kana || shownText(node) } : spokenPhrase(shownText(node), node.dataset.kana);
        return { sentences: withReading(japaneseSentences(said.text), said), voiceKey: sheetKey(node), single: true };
      } },
    { id: 'deck-passage', find: '.kp .kp-card .kp-eyebrow', at: 'append',
      read: (node) => ({ sentences: passageSentences(node.closest('.kp-card')?.querySelector('.kp-sentence')), voiceKey: cardVoiceKey(node) }) },
    { id: 'review-passage', find: '.review-face p.review-cloze, .review-face p.sentence-recall-cue', at: 'append',
      read: (node) => ({ sentences: passageSentences(node), voiceKey: cardVoiceKey(node) }) },
    // In the app a front whose sentence has a hole is read whole, with a pause at the hole and never the answer (the owner,
    // 2026-12-16: "not the whole passage!!!"). The answer side's own control (#card-say) says the sentence there.
    { id: 'review-front-passage', find: '.review-face p.review-cloze, .review-face p.sentence-recall-cue', at: 'append', appOnly: true, whole: true, onCard: true,
      when: (node) => node.closest('.review-face')?.dataset.cardFace === 'question',
      read: (node) => ({ sentences: reviewFrontSentences(node, host.askedAnswer?.() || ''), voiceKey: cardVoiceKey(node) }) },
    // A test question that comes back in Review, on both sides; its front never gives the answer away.
    { id: 'review-question', find: '.review-face .assessment-question-surface[data-question-task] > .assessment-question-prompt', at: 'append', appOnly: true, whole: true, onCard: true,
      read: (node) => ({ sentences: questionSentences(node), voiceKey: cardVoiceKey(node) }) },
    // A lesson's word, on its teaching page and in its check (which asks the meaning, never the sound).
    { id: 'lesson-word', find: '.review-face > .review-front[data-lesson-say]', at: 'after', appOnly: true, onCard: true,
      read: (node) => {
        const reads = (node.dataset.lessonSay || '').split('・').map((text) => ({ text: kanaOnly(text) })).filter((one) => one.text);
        if (reads.length === 1) reads[0] = wordSaid(reads[0].text, shownText(node));
        return { sentences: reads, voiceKey: voiceKeyOf('word', shownText(node)), single: reads.length === 1 };
      } },
    // A lesson's word asked inside a sentence. While it is asked the sentence is read with a pause, as on a card's front
    // (M3), wherever the room has marked a word that would say the answer (learning-room.mjs, inSentence); then it is read whole.
    { id: 'lesson-sentence', find: '.review-face > .cause-sentence[data-lesson-word]', at: 'append', appOnly: true, whole: true, onCard: true,
      read: (node) => ({ sentences: shownText(node, PASSAGE_SKIP, '[data-unsaid]').split(GAP).flatMap((piece) => japaneseSentences(piece)),
        voiceKey: voiceKeyOf('word', node.dataset.lessonWord) }) },
    // Every article can be heard: a saved publisher article, a pasted, PDF or picture text, a tutor-written reading.
    { id: 'publisher-body', find: '#publisher-body', at: 'before', appOnly: true, whole: true, body: true, read: (node) => readingBody(node) },
    { id: 'source-body', find: '#source-reader-body', at: 'before', appOnly: true, whole: true, body: true, read: (node) => readingBody(node) },
    { id: 'airead-body', find: 'main .airead-body', at: 'before', appOnly: true, whole: true, body: true, read: (node) => readingBody(node) },
    { id: 'context-passage', find: '.cd-sheet p.cd-front, .cd-sheet p.cd-backline', at: 'before',
      read: (node) => ({ sentences: passageSentences(node), voiceKey: cardVoiceKey(node) }) },
    { id: 'context-word', find: '.cd-sheet p.cd-readings', at: 'before',
      read: (node) => {
        if (node.closest('.cd-sheet')?.dataset.cardFace !== 'answer') return null;
        const reading = shownText(node);
        if (!reading || reading.includes('・')) return null;
        return { sentences: japaneseSentences(reading), voiceKey: cardVoiceKey(node), single: true };
      } },
    // In the app both sides of a context card speak (the owner's musts M2 and M3): the question's paragraph with a pause
    // where the word is hidden, and the whole paragraph once the card is turned.
    { id: 'context-front', find: '.cd-sheet p.cd-front', at: 'append', appOnly: true, whole: true, onCard: true,
      read: (node) => ({ sentences: frontPassagePieces(node).flatMap((piece) => japaneseSentences(piece)), voiceKey: cardVoiceKey(node) }) },
    { id: 'context-back', find: '.cd-sheet p.cd-backline', at: 'append', appOnly: true, whole: true, onCard: true,
      read: (node) => ({ sentences: passageSentences(node), voiceKey: cardVoiceKey(node) }) },
    // The other sentences, opened under the fold (more), keep a quiet mark at their line's end, beside the ▷.
    { id: 'card-example', find: '.review-face p.review-example', at: 'append',
      when: () => host.cardRevealed(),
      read: (node) => manualPassage ? { sentences: passageSentences(node), voiceKey: cardVoiceKey(node) }
        : { sentences: japaneseSentences(shownText(node)), voiceKey: voiceKeyOf('word', cardWord() || 'card') } },
    { id: 'box-sentence', find: '#mini-sentence-pane p.mini-sentence-full', at: 'before',
      read: (node) => ({ sentences: japaneseSentences(shownText(node)), voiceKey: passageKey(node) || voiceKeyOf('word', 'sentence') }) },
    { id: 'quoted-sentence', find: 'main blockquote.sentence-original', at: 'after',
      when: (node) => !node.nextElementSibling?.classList.contains('excerpt-listen'),
      read: (node) => ({ sentences: japaneseSentences(shownText(node)), voiceKey: passageKey(node) || voiceKeyOf('word', 'sentence') }) },
    { id: 'authored-quote', find: '.teacher-context > p.teacher-source-quote, .speak-inquiry > p.speak-inquiry-quote', at: 'before',
      read: (node) => authoredQuotePlan(node) },
    { id: 'tutor-turn', find: '.chat-log > p.chat-turn.tutor:not(.thinking)', at: 'append',
      read: (node) => ({ sentences: japaneseSentences(shownText(node)),
        voiceKey: voiceKeyOf('conv', `tutor-${doc.getElementById('chat-input')?.dataset.teacherContextRef || 'open'}`) }) },
    { id: 'coach', find: '.ai-answer', at: 'append',
      read: (node) => ({ sentences: japaneseSentences(shownText(node)), voiceKey: voiceKeyOf('conv', `coach-${sheetNode(node).id || host.view()}`) }) },
    { id: 'speak-line', find: '.speak-script > li.speak-line:not([data-who="me"]) .speak-said', at: 'append',
      read: (node) => ({ sentences: japaneseSentences(node.dataset.speakReading || shownText(node.querySelector('.speak-text'))),
        voiceKey: speakLineKey(node.closest('.speak-line')?.dataset.voiceKey, node.closest('.speak-script')?.dataset.session || 'speak') }) },
  ];
  /* What a press would say is brought near before it, in silence: the turns of the speakers now on the screen, first
   * things first, and in an article the sentence its play starts with. Recordings and kept clips only, a few of them
   * (voice-seam.mjs, ahead): nothing is ever made for a press that may not come. */
  // a control → () => { sentences, voiceKey, next?, instead? }; `next`: what the card's other side says first, `instead`: speakFrom's
  const turnOf = new WeakMap();
  const turn = (control) => {
    try {
      if (turnOf.has(control)) return turnOf.get(control)();
      const { voiceText, voiceWord } = control.dataset;
      if (!voiceText || manualPassage) return null;
      const { voiceKey, ...said } = askWord(voiceText, voiceWord);
      return { sentences: control.id === 'card-say' ? [said, ...cardSentence()] : [said], voiceKey };
    } catch { return null; }
  };
  const wantedOf = (plan) => {
    if (!plan?.sentences?.length || !plan.voiceKey) return [];
    const sentences = inOneBreath(plan.sentences, plan.voiceKey);
    return [...sentences.slice(0, plan.next ? 1 : 2).map((one) => ({ ...one, single: sentences.length === 1 })), ...(plan.next ? [plan.next] : [])]
      .map(({ text, reading, single = false }) => ({ text, reading, single, voiceKey: plan.voiceKey }));
  };
  const bringNear = (wanted) => { if (wanted.length && !manualPassage) void seam.ahead?.(wanted); };
  let nearSign = '', nearTimer = 0;
  function soonNear() {
    if (nearTimer) view.clearTimeout(nearTimer);
    nearTimer = view.setTimeout(() => {
      nearTimer = 0;
      if (doc.hidden || manualPassage || seam.active()) return;
      const wanted = [];
      for (const control of doc.querySelectorAll(VOICE_CONTROL)) {
        if (wanted.length >= AHEAD_CLIPS) break;
        if ((turnOf.has(control) || control.dataset.voiceText) && control.getClientRects().length) wanted.push(...wantedOf(turn(control)));
      }
      const p = wanted.length < AHEAD_CLIPS && host.view?.() === 'reader' ? host.passage?.() : null;
      if (p) {
        const plan = sentencesToRead(p), next = plan[reader.pid === p.id ? reader.index : 0];
        if (next && !next.recorded) wanted.push({ text: next.text, voiceKey: voiceKeyOf('article', p.id) });
      }
      const sign = JSON.stringify(wanted);
      if (sign === nearSign) return;
      nearSign = sign;
      if (wanted.length) void Promise.resolve(seam.ahead?.(wanted)).then(showWaiting);
    }, 250);
  }
  /** While nothing new can be recorded, a speaker known to have nothing to say stands without its sound waves (tighten.css). */
  function showWaiting() {
    if (typeof seam.known !== 'function') return;
    const none = client.makesNew?.() === false;
    for (const control of doc.querySelectorAll(VOICE_CONTROL)) {
      if (!turnOf.has(control) && !control.dataset.voiceText) continue;
      const plan = none ? turn(control) : null;
      const waits = !!plan?.sentences?.length && [...inOneBreath(plan.sentences, plan.voiceKey), ...(plan.instead || [])]
        .every((one) => seam.known(one.text, plan.voiceKey, one.reading) === false);
      if (waits !== control.hasAttribute('data-voice-waits')) control.toggleAttribute('data-voice-waits', waits);
    }
  }
  function makeMark(rule, passage) {
    const mark = el('button', 'play-mark voice-say');
    mark.type = 'button';
    mark.dataset.voiceSay = rule.id;
    mark.dataset.japaneseLookup = 'off';
    mark.title = passage ? tx('全文を聞く', 'Listen to the whole passage') : tx(...VOICE_WORDS.listen);
    mark.setAttribute('aria-label', mark.title);
    mark.append(uiIcon('speaker'));
    return mark;
  }
  /** corridor.js says a word page was opened by the learner's own act (not a return to it, not a page restored, and
   * not from that word's own box, which has just said it): its headword says itself once when the page stands. */
  let openedPage = null; // { node: 'word:<id>', at }
  // a mark placed before its text may have its no-voice line (noteBeside) standing between the two
  const markOf = (node, at) => {
    let near = at === 'before' ? node.previousElementSibling : at === 'after' ? node.nextElementSibling : node.querySelector(':scope > .voice-say');
    if (at === 'before' && near?.classList?.contains('voice-note')) near = near.previousElementSibling;
    return near?.classList?.contains('voice-say') ? near : null;
  };
  const dropMark = (mark) => {
    if (isStoredPreview && spoken?.button === mark) seam.stop();
    if (mark.nextElementSibling?.classList?.contains('voice-note')) mark.nextElementSibling.remove();
    mark.remove();
  };
  /** One quiet line on the sheet when the private preview's inventory has no recording for what was opened. It is a
   * note, not a control, and it never stands inside the Japanese it would have spoken. */
  function previewMissingNote(node, line) {
    const sheet = node?.closest?.('#sheet');
    if (!sheet || sheet.querySelector('.preview-voice-note')) return;
    const note = el('span', 'preview-voice-note');
    note.dataset.japaneseLookup = 'off';
    note.textContent = line;
    if (node.matches?.('p.sent-reader')) {
      const english = node.parentElement?.querySelector('.sent-reader-en') || sheet.querySelector('.sent-reader-en');
      if (english) english.after(note); else node.after(note);
      return;
    }
    const facts = sheet.querySelector('p.entry-facts');
    if (facts) { facts.append(note); return; }
    const head = sheet.querySelector(':scope > h2.headword') || node;
    const after = head.nextElementSibling?.matches?.('p.reading, p.word-lead') ? head.nextElementSibling : head;
    after.after(note);
  }
  /** The mark an example has, for a sentence that stands where no rule looks (the designed word page draws in a tree of its
   * own). Null where nothing of it could be heard. */
  function lineMark(text, word) {
    const plan = { sentences: japaneseSentences(text), voiceKey: voiceKeyOf('word', word || text) };
    if (!plan.sentences.length || plan.sentences.some((one) => neverHeard(one.text, spokenText))) return null;
    if (voiceless() && !wholeHeard(inOneBreath(plan.sentences, plan.voiceKey), plan.voiceKey)) return null;
    if (isStoredPreview && !hasRecording(plan.voiceKey, plan.sentences)) return null;
    const mark = makeMark({ id: 'example' }, false);
    turnOf.set(mark, () => plan);
    mark.addEventListener('click', (event) => {
      event.stopPropagation();
      speakFrom(mark, { ...plan, onNote: (line) => { mark.title = line || mark.getAttribute('aria-label'); noteBeside(mark, line); } });
    });
    return mark;
  }
  function mountMarks(root = doc) {
    // A quote can predate this async layer. Recheck its original playback path before adding any generic mark.
    const deaf = voiceless();
    if (isStoredPreview || deaf) for (const chip of root.querySelectorAll('blockquote.sentence-original + .excerpt-listen')) {
      if (chip.excerptAvailable?.() === false) dropMark(chip);
    }
    // a line whose mark has gone (the app drew its text again) goes with it
    for (const note of root.querySelectorAll('.voice-note')) if (!note.previousElementSibling?.matches?.('.voice-say, .kp-word, .excerpt-listen, .card-voice')) note.remove();
    for (const rule of RULES) {
      const authoredQuote = rule.id === 'authored-quote';
      const previewPassage = rule.id === 'deck-passage' || rule.id === 'review-passage' || rule.id === 'context-passage' || authoredQuote;
      const manualOnly = previewPassage || rule.id === 'context-word';
      if (manualOnly ? !manualPassage : rule.appOnly && manualPassage) continue;
      const passage = previewPassage || rule.whole;
      const storedControl = isStoredPreview;
      for (const node of root.querySelectorAll(rule.find)) {
        const have = markOf(node, rule.at);
        if (authoredQuote && have && have.dataset.voiceSay !== rule.id) continue;
        if (rule.when && !rule.when(node)) { if (have) dropMark(have); continue; }
        if (have && !manualOnly && !storedControl && !deaf) continue;
        let plan = null;
        try { plan = rule.read(node); } catch { /* a surface that changed shape gets no mark */ }
        if (!plan?.sentences?.length || plan.sentences.some((one) => neverHeard(one.text, spokenText))) { if (have) dropMark(have); continue; }
        // an address with no voice: a mark only where all of it can be heard (of a kanji's readings, any of them)
        if (deaf && !(rule.id === 'kanji-reading' ? audible(plan.sentences, plan.voiceKey).length
          : wholeHeard(inOneBreath(plan.sentences, plan.voiceKey), plan.voiceKey))) { if (have) dropMark(have); continue; }
        if (storedControl && !hasRecording(plan.voiceKey, plan.sentences)) {
          if (have) dropMark(have);
          // The word he opened, and the opened example line, say why they are quiet. Individual examples stay quiet.
          const line = tx('録音はありません', 'No recording');
          if (rule.id === 'entry-headword' && sheetNode(node).type === 'word') previewMissingNote(node, line);
          else if (rule.id === 'example' && node.matches?.('#sheet p.sent-reader')) previewMissingNote(node, line);
          continue;
        }
        if (have) continue;
        const quoteText = authoredQuote ? plan.sentences[0].text : null;
        if (!authoredQuote) node.dataset.voiceHost = rule.id;
        const mark = makeMark(rule, passage);
        turnOf.set(mark, () => rule.read(node));
        // a page drawn again finds the mark of the same text by it (anchorOf), so the read goes on
        if (rule.body) mark.dataset.voiceBody = plan.voiceKey;
        if (manualOnly || rule.onCard || rule.id === 'card-example') onlyItsOwn(mark);
        mark.addEventListener('click', (event) => {
          event.stopPropagation();
          if ((authoredQuote || storedControl) && (!mark.isConnected || markOf(node, rule.at) !== mark)) return;
          let now = null;
          try { now = rule.read(node); } catch { /* the surface went */ }
          if (authoredQuote && now?.sentences[0].text !== quoteText) return;
          if (storedControl && ((rule.when && !rule.when(node)) || !hasRecording(now?.voiceKey, now?.sentences))) {
            dropMark(mark);
            return;
          }
          // a press that finds nothing to say now (its text changed under it) is told so, as any press is (rule 6)
          speakFrom(mark, { sentences: [], ...now, onNote: (line) => { mark.title = line || mark.getAttribute('aria-label'); noteBeside(mark, line); } });
        });
        if (rule.at === 'before') node.before(mark);
        else if (rule.at === 'after') node.after(mark);
        else node.append(mark);
        // the word page he has just opened says its word once, as its mark arrives (opened(), below)
        if (rule.id === 'entry-headword' && openedPage) {
          const page = openedPage;
          const sheet = node.closest('#sheet');
          if (sheet?.dataset.node === page.node) {
            openedPage = null;
            if (Date.now() - page.at < 5000 && host.bySelf?.()) speakFrom(mark, { ...plan, automatic: true });
          }
        }
      }
    }
    mountStudyCard(root);
    mountPracticeOnceAudio(root);
    // the app's own speakers (a review card's, the word box's) keep the same rule
    if (deaf) for (const control of root.querySelectorAll('[data-voice-text]:is(.card-voice, .mini-voice)')) {
      const plan = turn(control);
      if (!plan) { control.remove(); continue; }
      const { sentences, voiceKey } = plan;
      if (!audible(sentences, voiceKey).length) control.remove();
    }
  }

  /* ------------------------------------------------------------------ the Speak room's lines (B4) */
  let roomRead = null;
  /** A Speak line's voice key: the conversation key the room gave the line (the tutor's for the whole talk, a second
   * person's for theirs), else the old per-talk key, which a line saved before lines carried one is bound to. */
  function speakLineKey(voiceKey, conversation) {
    return typeof voiceKey === 'string' && voiceKey.startsWith('conv:') && voiceKeyOf('conv', voiceKey.slice(5)) === voiceKey
      ? voiceKey : voiceKeyOf('conv', conversation);
  }
  /** Her line in the Speak room (speak.js, speakThenListen), said through the seam before the room listens: her
   * Japanese, through a kept clip or the voice server, otherwise nothing. Resolves { state, code, line } when the read
   * ends ('done', 'stopped' or 'error'); `line` is the plain line saying why no voice was had, for the room to show. */
  function sayLine({ sentences = [], conversation = 'speak', voiceKey = null, rate = 1, node = null, saved = undefined } = {}) {
    return new Promise((resolve) => {
      let session = null;
      let line = '';
      let settled = false;
      const end = (state, code) => {
        if (settled) return;
        settled = true;
        if (roomRead && roomRead === session) roomRead = null;
        resolve({ state, code: code || null, line, roomAudio: session?.roomAudio || null });
      };
      if (!Array.isArray(sentences) || !sentences.length) { end('error', 'nothing-to-say'); return; }
      // nothing is asked or said on a page he is not looking at (the room waits for the page to be shown: speak.js)
      if (doc.hidden) { end('stopped'); return; }
      // her line's mark stands before her voice starts, so it shows that she is speaking
      mountMarks(doc);
      if (manualPassage && (!saved || typeof saved !== 'object')) { line = tapListen(); end('error', 'not-started'); return; }
      const mark = node?.isConnected ? markOf(node, 'append') : null;
      session = speakFrom(mark, { sentences, room: true, saved, voiceKey: speakLineKey(voiceKey, conversation), rate, toggle: false,
        onNote: (text) => { if (text) line = text; }, onDone: end });
      if (!session) { end('error', 'not-started'); return; }
      if (!settled) roomRead = session;
    });
  }

  /** A study card's audio control does its own act and nothing else (fix round 1 of the card audio, 2026-11-11): a press
   * on it never reaches the card (a practice block turns its face over on any click; the deck reveals on Space or Enter);
   * a pointer or touch press leaves no focus on it, so Space and Enter go on turning and grading the card as before the
   * press; and when a keyboard user has tabbed to it, Space or Enter presses it and goes no further. */
  function onlyItsOwn(control) {
    control.addEventListener('mousedown', (event) => event.preventDefault());
    control.addEventListener('click', (event) => {
      event.stopPropagation();
      if (event.detail && doc.activeElement === control) control.blur();
    });
    control.addEventListener('keydown', (event) => {
      if ((event.key !== ' ' && event.key !== 'Enter') || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) control.click();
    });
    control.addEventListener('keyup', (event) => { if (event.key === ' ') event.preventDefault(); });
    return control;
  }
  /** The quiet speaker of a study card (John, 2026-11-11: "the gawdy buttons more subtle, and simplified"): a hairline
   * glyph in the secondary ink of what surrounds it, no seal, circle, box or shadow; the accent only while it speaks. */
  const cardMark = (id) => {
    const control = el('button', 'card-voice');
    control.type = 'button';
    control.id = id;
    control.dataset.japaneseLookup = 'off';
    control.append(uiIcon('speaker'));
    return onlyItsOwn(control);
  };
  /** What each deck card's question-side control says ({ text, voiceKey }), so a control drawn again for the same word is kept. */
  const frontSays = new WeakMap();
  const answerSays = new WeakMap();
  const pendingFront = new WeakMap();
  /** Normally the answer control says the reading, passage, definition and note in one turn.
   * In the manual preview the word and the passage have separate controls. */
  let saidCard = null; // the card whose answer was last shown: said once, not at every redraw of that answer
  function mountStudyCard(root) {
    for (const card of root.querySelectorAll('.kp .kp-card')) {
      const answer = card.querySelector('.kp-answer');
      if (!answer) { mountDeckFront(card); saidCard = null; continue; }
      const stored = manualPassage && isStoredPreview;
      if (stored) pendingFront.delete(card);
      // the answer is shown: the front's audio ends first, and its control goes
      const front = card.querySelector('#kp-listen-front');
      if (front) {
        if (spoken?.button === front) { const was = spoken; spoken = null; if (was.session && !was.session.ended) was.session.stop(); }
        for (const stale of card.querySelectorAll('#kp-listen-front, .voice-note')) stale.remove();
      }
      const prior = card.querySelector('#kp-listen-word');
      if (prior && !stored && !voiceless()) continue;
      const term = shownText(card.querySelector('.kp-term'));
      const reading = shownText(card.querySelector('.kp-reading')) || term;
      const key = manualPassage ? cardVoiceKey(card) : voiceKeyOf('word', term || card.dataset.card || 'card');
      const word = answer.querySelector('.kp-word');
      const said = wordSaid(reading, term);
      const recorded = () => hasRecording(key, answerReads(reading).filter(one => isJapaneseEnough(one.text)));
      if (stored && prior) {
        const was = answerSays.get(prior);
        if (word && was?.word === word && was.key === key && was.reading === reading && recorded()) continue;
        dropMark(prior);
      }
      if (!word || !reading || (stored && !recorded())) continue;
      const answered = () => withReading(manualPassage ? answerReads(reading) : answerReads(said.text, passageSentences(card.querySelector('.kp-sentence')),
        japaneseSentences(shownText(answer.querySelector('.kp-def'))), japaneseSentences(shownText(answer.querySelector('.kp-note-passage')))), said)
        .filter((one) => isJapaneseEnough(one.text));
      if (voiceless() && !audible(answered(), key).length) { if (prior) dropMark(prior); continue; }
      if (prior && !stored) continue;
      // one plain line for the card's one control, on its own row under the word
      const note = (line) => {
        let at = word.nextElementSibling?.classList?.contains('voice-note') ? word.nextElementSibling : null;
        if (!at && line) {
          at = el('span', 'say-note voice-note');
          at.setAttribute('role', 'status');
          at.dataset.japaneseLookup = 'off';
          word.after(at);
        }
        if (at) at.textContent = line || '';
      };
      const say = cardMark('kp-listen-word');
      if (stored) answerSays.set(say, { key, reading, word });
      say.setAttribute('aria-label', tx(...VOICE_WORDS.listen));
      say.addEventListener('click', (event) => {
        event.stopPropagation();
        if (stored && (!say.isConnected || !word.contains(say) || !card.contains(word) || cardVoiceKey(card) !== key ||
            (shownText(card.querySelector('.kp-reading')) || shownText(card.querySelector('.kp-term'))) !== reading || !recorded())) {
          dropMark(say);
          return;
        }
        speakFrom(say, { sentences: answered(), voiceKey: key, single: manualPassage,
          onNote: (line) => { say.title = line || ''; note(line); } });
      });
      turnOf.set(say, () => ({ sentences: answered(), voiceKey: key }));
      // at the line's end, after the word type, where the old 音 stood (tighten.css keeps its share of the line to that 音's)
      word.append(say);
      // the answer shown: its word, once, through the voice server or not at all
      const shown = card.dataset.card || term;
      if (saidCard !== shown) {
        saidCard = shown;
        if (!stored && host.bySelf?.() && isJapaneseEnough(reading)) speakFrom(say, { sentences: [said], voiceKey: key, single: true, automatic: true });
      }
    }
  }
  /** The question side's word control stands only where the word is printed marked in its passage (not blanked out, not a face
   * with choices, not a character or a grammar card), saying that word by the deck's stored reading. Nothing speaks by
   * itself here, and where there is nothing to say there is no control and no line. */
  function mountDeckFront(card) {
    for (const stale of card.querySelectorAll('#kp-listen-word')) {
      if (isStoredPreview) dropMark(stale); else stale.remove();
    }
    const face = () => ({ kind: card.dataset.kind, printed: !!card.querySelector('.kp-sentence .kp-target'), blanked: !!card.querySelector('.kp-blank'),
      choices: !!card.querySelector('.kp-choices') });
    if (!manualPassage) { mountWholeFront(card, face); return; }
    const have = card.querySelector('#kp-listen-front');
    const id = card.dataset.card;
    const current = says => says && says.voiceKey === cardVoiceKey(card) &&
      !!deckFrontVoice({ ...face(), reading: says.text }) && hasRecording(says.voiceKey, [{ text: says.text }]);
    if (have) {
      if (isStoredPreview) {
        if (current(frontSays.get(have))) return;
        dropMark(have);
      } else {
        if (!deckFrontVoice({ ...face(), reading: 'x' })) { if (spoken?.button === have) seam.stop(); dropMark(have); }
        return;
      }
    }
    if (!id || !deckFrontVoice({ ...face(), reading: 'x' })) return;
    if ((isStoredPreview ? pendingFront.get(card)?.id : card.dataset.voiceFront) === id) return;
    const ticket = { id };
    if (isStoredPreview) pendingFront.set(card, ticket);
    else card.dataset.voiceFront = id;
    Promise.all([host.deckWordReading?.(id), manualPassage ? null : host.deckWordTerm?.(id)]).then(([reading, term]) => {
      if (isStoredPreview && pendingFront.get(card) !== ticket) return;
      const row = card.querySelector('.kp-eyebrow');
      if (!reading || !row || !card.isConnected || card.dataset.card !== id || card.querySelector('.kp-answer') || card.querySelector('#kp-listen-front')) return;
      const plan = deckFrontVoice({ ...face(), reading });
      if (!plan) return;
      // Both faces use the same key, normally the dictionary form and in preview the card's opaque key.
      const key = manualPassage ? cardVoiceKey(card)
        : voiceKeyOf('word', (host.deckWordTerm ? term : shownText(card.querySelector('.kp-sentence .kp-target'))) || id);
      if (isStoredPreview && !hasRecording(key, [{ text: plan.text }])) return;
      const control = cardMark('kp-listen-front');
      control.setAttribute('aria-label', tx(...VOICE_WORDS.listen));
      const says = { text: plan.text, voiceKey: key };
      frontSays.set(control, says);
      control.addEventListener('click', (event) => {
        event.stopPropagation();
        if (isStoredPreview && (!control.isConnected || card.querySelector('#kp-listen-front') !== control ||
            card.querySelector('.kp-answer') || !current(says))) {
          dropMark(control);
          return;
        }
        speakFrom(control, { sentences: [{ text: says.text }], voiceKey: says.voiceKey, single: true,
          onNote: (line) => { control.title = line || ''; noteBeside(control, line); } });
      });
      row.append(control);
    }).catch(() => { /* no reading to be had: no control */ }).finally(() => {
      if (isStoredPreview && pendingFront.get(card) === ticket) pendingFront.delete(card);
    });
  }
  /** In the app the question side's one control reads the whole front as it prints it, sentence after sentence, with the
   * answer side's own turn: a second press stops it, the control drawn again takes the read over, and a word tap on the
   * front leaves it alone (only the control stops it, or the answer being shown). Where the front hides the answer the
   * gap is a pause and what it hides is never asked for (frontPassagePieces); a kanji card's gap prints how the missing
   * kanji is read, so its passage is said whole (deckFrontReads). At an address with no voice it says the word alone, where
   * the front prints it and its recording is there, and else it does not stand. Where the host can make nothing new and no
   * sentence of the passage is recorded, a press says that word instead of nothing. */
  function mountWholeFront(card, face) {
    const kind = card.dataset.kind, id = card.dataset.card;
    const reads = (whole) => deckFrontReads({ kind, pieces: frontPassagePieces(card.querySelector('.kp-sentence')), whole }, japaneseSentences) || [];
    const saying = ({ whole, word, voiceKey }) => {
      const all = reads(whole);
      return !voiceless() || wholeHeard(all, voiceKey) ? all : audible(word ? [word] : [], voiceKey);
    };
    const have = card.querySelector('#kp-listen-front');
    if (have) {
      if (!saying(frontSays.get(have) || {}).length) { if (spoken?.button === have) seam.stop(); dropMark(have); }
      return;
    }
    if (!id || (kind !== 'ji' && !reads().length) || card.dataset.voiceFront === id) return;
    card.dataset.voiceFront = id;
    const stand = ([reading, term, whole]) => {
      const row = card.querySelector('.kp-eyebrow');
      if (!row || !card.isConnected || card.dataset.card !== id || card.querySelector('.kp-answer') || card.querySelector('#kp-listen-front')) return;
      // the answer side's key (the word's dictionary form), so the passage's clips are the back's own
      const key = voiceKeyOf('word', (host.deckWordTerm ? term : shownText(card.querySelector('.kp-sentence .kp-target'))) || id);
      const said = reading ? wordSaid(reading, term || '') : null;
      const says = { voiceKey: key, whole, word: said && deckFrontVoice({ ...face(), reading }) ? said : null };
      if (!saying(says).length) return;
      const control = cardMark('kp-listen-front');
      control.setAttribute('aria-label', tx(...VOICE_WORDS.listen));
      frontSays.set(control, says);
      const instead = says.word ? [says.word] : null;
      turnOf.set(control, () => ({ sentences: saying(says), voiceKey: key, next: said, instead }));
      control.addEventListener('click', (event) => {
        event.stopPropagation();
        if (!control.isConnected || card.querySelector('.kp-answer')) return;
        speakFrom(control, { sentences: saying(says), voiceKey: key, instead,
          onNote: (line) => { control.title = line || ''; noteBeside(control, line); } });
      });
      row.append(control);
    };
    // no reading or form to be had: the control still stands (the key falls back)
    Promise.all([host.deckWordReading?.(id), host.deckWordTerm?.(id), kind === 'ji' ? host.deckCardPassage?.(id) : null]).then(stand, () => stand([null, null, null]));
  }
  /* ------------------------------------------------------------------ selected Japanese (modules/read-selection.mjs) */
  // select Japanese on any screen and its Listen button says it, through this seam and nothing else. A sentence of an
  // article keeps the article's key, and text a listen mark reads keeps that mark's key.
  const markKey = (node) => {
    const cardKey = manualPassage && cardVoiceKey(node);
    if (cardKey) return cardKey;
    const at = node?.closest?.('[data-voice-host]');
    const rule = at && RULES.find((one) => one.id === at.dataset.voiceHost);
    try { return rule ? rule.read(at)?.voiceKey || null : null; } catch { return null; }
  };
  // Keep the bookmark puzzle, a lesson's question and the first, unannotated encounter free of spoken clues too.
  const contextQuestion = (node) => (node?.nodeType === 3 ? node.parentElement : node)
    ?.closest?.('[inert], .paper-quest, .page-light .pl-first, .cd-sheet[data-card-face="question"], .cause-room[data-card-face="question"], [data-practice-once-modal="true"]:not([data-practice-once-revealed="true"])');
  // A recorded-only guest has no arbitrary selection voice: neither its listeners nor its button belong there.
  const selection = isStoredPreview ? null : installReadSelection({
    doc, tx,
    speak: (passage, done) => {
      if (passage.element?.isConnected === false || contextQuestion(passage.element)) { done('stopped'); return null; }
      // his press is a deliberate act: a read of the article yields to it and takes itself up again at the same sentence
      // when this voice ends, as it does for the word box's 音 (John, 2026-11-11: only pause stops a read); a read he had
      // paused yields too and stays paused
      const state = readerActive() ? reader.session.state : null;
      const yieldFrom = ['loading', 'playing', 'paused'].includes(state) ? { pid: reader.pid, index: reader.index, paused: state === 'paused' }
        : reader.yielding ? { pid: reader.yielding.pid, index: reader.yielding.index, paused: !reader.yielding.resume } : null;
      const marker = {};
      if (yieldFrom) { readerApi.stop(); reader.justStopped = null; }
      prime();
      // its own limit: a sentence that has not begun to sound in FIRST_CLIP_MS is given up (the plain line says the voice
      // took too long: "busy" only when the server said so), and the read it took the place of goes on. The cut lets the
      // sentence on its way arrive and be kept, so the next press on it plays at once (the review's K3)
      let timedOut = false;
      const limit = view.setTimeout(() => { if (!marker.over && !marker.sounding) { timedOut = true; session.cut(); } }, FIRST_CLIP_MS);
      const session = seam.read({ sentences: passage.sentences, voiceKey: passage.voiceKey,
        prefetch: !manualPassage && passage.sentences.length > 1 ? 2 : 0, gapMs: 260, rate: reader.rate, press: true,
        onState: (now, code) => {
          if (now === 'playing') { marker.sounding = true; view.clearTimeout(limit); }
          if (!['done', 'stopped', 'error'].includes(now)) return;
          view.clearTimeout(limit);
          marker.over = true;
          if (timedOut && now === 'stopped') done('error', VOICE_SLOW); else done(now, told(code));
          yieldEnded(marker);
        } });
      if (yieldFrom) {
        reader.yielding = { pid: yieldFrom.pid, index: yieldFrom.index, resume: !yieldFrom.paused, word: marker };
        // a read refused at once ended before the read could yield to it: the read takes itself up again now
        if (marker.over) yieldEnded(marker);
        else barChanged();
      }
      return session;
    },
    plain: { line: (reason) => silenceLine(reason) },
    // an address with no voice offers Listen only for words it can say
    offered: (passage) => wholeHeard(passage.sentences || [], passage.voiceKey),
    cannot: (passage) => {
      const why = seam.cannot(passage.voiceKey, null, { press: true });
      if (!why) return null;
      // a selection whose every sentence this device keeps is a voice to be had, connection or not (the offline clips, B3)
      const all = passage.sentences || [];
      return all.length && all.every((one) => !seam.cannot(passage.voiceKey, one.text, { press: true })) ? null : told(why);
    },
    context: () => ({ view: host.view(), keyFor: markKey,
      articleOf: (node) => (host.view() === 'reader' && node?.closest?.('#reader') ? host.passage()?.id || null : null),
      // a study card's question face (the lead's ruling after the combine's review, F1): the only voice there is the card's
      // own control. The review card marks its question faces (corridor.js: data-card-face="question", the reading
      // probe's too); a deck card is on its question side until its answer is shown
      onQuestion: (node) => {
        if (contextQuestion(node)) return true;
        const face = node?.closest?.('.review-face');
        if (face) return face.dataset.cardFace === 'question';
        const card = node?.closest?.('.kp .kp-card');
        return !!card && !card.querySelector('.kp-answer');
      } }),
  });
  let scan = 0;
  const rescan = () => {
    if (scan) return;
    scan = doc.defaultView.setTimeout(() => {
      scan = 0;
      mountMarks(doc);
      // the page drawn again (a word looked up, a box opened, a dial moved): the bands follow the sentence's new words
      if (readBands.shown) readBands.refresh();
      soonNear();
      // A read belongs to its control. The control drawn again (the same one, of the same word) takes the read over;
      // when the control's screen has gone, the read ends.
      if (spoken?.button && !spoken.button.isConnected) {
        const again = spoken.find?.();
        if (again) spoken.adopt(again);
        else { const gone = spoken; spoken = null; if (gone.session && !gone.session.ended) gone.session.stop(); }
      }
      // Read every control against the same ground. Painting one mark
      // before measuring the next forces layout once per example.
      const tones = new Map(), seen = [];
      const measure = control => {
        try { if (control.isConnected && control.getClientRects().length) tones.set(control, toneFor(control)); }
        catch { /* its styles' fallbacks stand */ }
      };
      for (const control of doc.querySelectorAll(`.listen-row[data-voice-state] > .play-mark, :is(${VOICE_CONTROL}):is(.is-speaking, [aria-busy='true'])`)) measure(control);
      const look = `${doc.documentElement.getAttribute('data-theme') || ''}|${doc.documentElement.getAttribute('data-live-depth') || ''}`;
      for (const control of doc.querySelectorAll(VOICE_CONTROL)) {
        if (control.dataset.vtLook === look || !control.getClientRects().length) continue;
        seen.push(control);
        if (tones.has(control)) continue;
        try {
          const ink = rgbaOf(doc.defaultView.getComputedStyle(control).color, doc), ground = groundUp(control);
          if (ink && contrast(over(ink, ground), ground) < FLOOR.rest) tones.set(control, toneFor(control));
        } catch { /* its own ink stands */ }
      }
      for (const control of seen) control.dataset.vtLook = look;
      for (const [control, tone] of tones) {
        try { applyTone(control, tone); } catch { /* keep the control's own ink */ }
      }
    }, 16);
  };
  // the selection button's own writes ([data-read-selection]) are no reason to look at the page again
  const ownWrite = (node) => !!(node?.nodeType === 1 ? node : node?.parentElement)?.closest?.('[data-read-selection]');
  const ownOnly = (change) => {
    if (ownWrite(change.target)) return true;
    const nodes = [...change.addedNodes, ...change.removedNodes];
    return nodes.length > 0 && nodes.every((node) => node.nodeType === 1 && node.hasAttribute('data-read-selection'));
  };
  /** A card of Review gets its speakers before it is first seen. One that came with the next scan would push the text below
   * it down a line wherever its last line has no room for it. */
  const cardsOf = (changes) => new Set(changes.flatMap(({ addedNodes }) => [...addedNodes])
    .filter((node) => node.nodeType === 1 && !node.matches('.voice-say, .voice-note')).map((node) => node.closest('.review-face') || node.querySelector('.review-face')).filter(Boolean));
  new doc.defaultView.MutationObserver((changes) => {
    if (changes.every(ownOnly)) return;
    for (const card of cardsOf(changes)) mountMarks(card);
    rescan();
  }).observe(doc.body, { childList: true, subtree: true });
  rescan();
  // the finger going down is already the wish: what this control says is on its way while the press completes
  doc.addEventListener('pointerdown', (event) => {
    const control = event.target?.closest?.(VOICE_CONTROL);
    if (control) bringNear(wantedOf(turn(control)));
  }, { capture: true, passive: true });
  /* One language of states for every voice control (voice-tone.mjs toneFor): when a listen mark, a card's speaker, the word
   * box's 音 or the play bar starts to speak or to wait, it takes the seal and the dimmed ink of the ground it really
   * stands on (tighten.css reads --vt-seal, --vt-seal-ink, --vt-wait). */
  const VOICE_CONTROL = '.card-voice, .mini-voice, .voice-say, .play-mark';
  const toneControl = (control) => { try { if (control?.isConnected && control.getClientRects().length) applyTone(control, toneFor(control)); } catch { /* its styles' fallbacks stand */ } };
  new doc.defaultView.MutationObserver((changes) => {
    let practiceChanged = false;
    for (const change of changes) {
      const target = change.target;
      if (target.nodeType !== 1) continue;
      if (change.attributeName === 'data-practice-once-revealed') { practiceChanged = true; continue; }
      if (target.matches?.(VOICE_CONTROL) && (target.classList.contains('is-speaking') || target.getAttribute('aria-busy') === 'true')) toneControl(target);
      else if (target.matches?.('.listen-row')) toneControl(target.querySelector(':scope > .play-mark'));
    }
    if (practiceChanged) rescan();
  }).observe(doc.body, { attributes: true, subtree: true, attributeFilter: ['class', 'aria-busy', 'data-voice-state', 'data-practice-once-revealed'] });
  view.addEventListener?.('bunki-practice-once-closed', () => {
    if (spoken?.button?.dataset?.voiceSay === 'practice-once') {
      const gone = spoken;
      spoken = null;
      if (gone.session && !gone.session.ended) gone.session.stop();
    }
  });

  /* ------------------------------------------------------------------ Settings: the voice's status line */
  function statusLines(status) {
    // on, or why not: no server for this page (opened from a file); a reason that lasts (the minute's wait, a host
    // with no voice route) as the cause's own line
    const lasting = ['day-budget', 'budget-exhausted', 'not-in-release', 'request-rate-limit'].includes(status.blocked) ? status.blocked : null;
    const blocked = !lasting ? '' : ['day-budget', 'budget-exhausted'].includes(lasting)
      ? (({ ja, en }) => tx(ja, en))(limitLine(lasting, voiceLimits(status), newDay())) : silenceLine(lasting);
    const state = !status.configured ? silenceLine('not-configured') : blocked || tx(...VOICE_SETTINGS.on);
    const clock = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const said = status.last.source === 'none' ? remembered() : status.last;
    // the newest thing that happened: a sentence spoken, or a tap that found no voice, and why
    const last = status.silent && (!said || status.silent.at >= said.at)
      ? tx(...VOICE_SETTINGS.lastTap(voiceShortOf(status.silent.reason), clock(status.silent.at)))
      : !said ? tx(...VOICE_SETTINGS.nothingYet)
        : tx(...VOICE_SETTINGS.lastSentence(VOICE_SOURCES[said.source] || VOICE_SOURCES.server, clock(said.at)));
    return { state, last };
  }
  /** The block under Settings, 筆と声: one row (Voice, on or why not) and behind Details the status and the last sentence.
   * Nothing to connect, paste or remove (VOICE.NOPAIR): the voice is the app's own. Whether answers and opened words say
   * themselves is the one switch beside it (learner.mjs, settings-voice). */
  function settingsBlock() {
    const block = el('div', 'settings-voice-server');
    block.id = 'settings-voice-server';
    if (manualPassage) {
      block.dataset.voiceMode = 'manual';
      block.append(el('p', 'teacher-note', tapListen()));
      return block;
    }
    const name = el('span', 'settings-row-name settings-writing-name', tx(...VOICE_SETTINGS.heading));
    const short = el('span', 'settings-row-value'); short.id = 'voice-state';
    const details = el('button', 'grammar-link', tx(...VOICE_SETTINGS.details)); details.type = 'button'; details.id = 'voice-details';
    const head = el('div', 'settings-row settings-voice-row');
    const end = el('span', 'settings-row-end');
    end.append(short, details);
    const text = el('div', 'settings-row-text');
    text.append(name, el('span', 'settings-row-note', tx(...VOICE_SETTINGS.note)));
    head.append(text, end);
    const more = el('div', 'settings-voice-more'); more.id = 'voice-more';
    details.setAttribute('aria-controls', more.id);
    const state = el('p', 'teacher-note'); state.id = 'voice-status'; state.setAttribute('role', 'status');
    const last = el('p', 'teacher-note'); last.id = 'voice-last';
    let open = false;
    const paint = (status = seam.status()) => {
      if (!block.isConnected && block.dataset.mounted) { listeners.delete(paint); return; }
      const lines = statusLines(status);
      state.textContent = lines.state; last.textContent = lines.last;
      const on = status.configured && !status.blocked;
      block.dataset.voice = on ? 'on' : 'off';
      block.dataset.configured = String(status.configured);
      block.dataset.lastSource = status.last.source;
      block.dataset.silent = status.silent?.reason || '';
      short.textContent = tx(...(status.configured ? VOICE_SETTINGS.on : VOICE_SETTINGS.off));
      details.setAttribute('aria-expanded', String(open));
      more.hidden = !open;
    };
    details.addEventListener('click', () => { open = !open; paint(); });
    more.append(state, last);
    block.append(head, more);
    listeners.add(paint);
    paint();
    doc.defaultView.setTimeout(() => { block.dataset.mounted = '1'; }, 0);
    // whether this host has the voice, asked as Settings is drawn, so the row says so before any tap
    void client.ready().then(() => client.discover?.()).then(() => paint(), () => paint());
    return block;
  }

  /** `keepBody`: the page is drawn again or a word's page opens over it. A saved text being read goes on while its room is
   * still the one on screen, as the article reader does (only pause stops it); the next look at the page ends it if its
   * control has gone (rescan). */
  const stopLayer = ({ keepReader = false, screenChanged = !keepReader, keepBody = false } = {}) => {
    if (!keepReader || (readerActive() && reader.owner?.current && !reader.owner.current())) readerApi.stop();
    const reading = keepBody && spoken?.body && spoken.body === host.view?.() && !!spoken.session && !spoken.session.ended;
    if (reading) { /* his play goes on */ }
    else if (spoken) { const was = spoken; spoken = null; if (was.session && !was.session.ended) was.session.stop(); }
    else if (!keepReader || !readerActive()) seam.stop();
    // The seam also calls quiet() as it starts a read. Only a real transition cancels gestures.
    if (!screenChanged) return;
    heldUntilShown = null;
    selection?.stop();
    if (!reading && !readerActive() && audio?.hasAttribute?.('src')) {
      // A pause leaves decoded bytes (and a saved line's data URL) resumable by the OS.
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
  };
  view.addEventListener?.('bunki-practice-once-boundary', () => {
    stopLayer({ keepReader: false, screenChanged: true });
    host.quiet?.();
  });
  activeRuntime = {
    client,
    clips,
    stopAll() {
      stopLayer({ keepReader: false });
      try { host.quiet?.(); } catch { /* another lane's fault */ }
    },
    authEnded() {
      stopLayer({ keepReader: false });
    },
  };

  // Match playNarratedExcerpt's own-source rule first. Only the approved narration
  // manifest is passed here; a nameless excerpt must identify a single recording.
  function canSayExcerpt({ text, sourceId, narration }) {
    if (!isStoredPreview && !voiceless()) return true;
    if (narration?.articles) {
      const quote = String(text || '').replace(QUOTES, '');
      const articles = sourceId ? [narration.articles[sourceId]] : Object.values(narration.articles);
      const matches = quote && articles.filter(article => Array.isArray(article?.clips) &&
        article.clips.every(clip => typeof clip?.src === 'string' && clip.src.trim()) &&
        article.clips.map(clip => String(clip.text || '').replace(QUOTES, '')).join('').includes(quote));
      if (matches.length) return matches.length === 1;
    }
    const key = sourceId ? voiceKeyOf('article', sourceId) : voiceKeyOf('word', 'sentence');
    return isStoredPreview ? hasRecording(key, japaneseSentences(text)) : wholeHeard(japaneseSentences(text), key);
  }

  const layer = {
    reader: readerApi,
    settingsBlock,
    status: () => seam.status(),
    isStoredPreview,
    canSayExcerpt,
    canPlayLivingVoice(text, cardKey) {
      if (!isStoredPreview) return !text || !cardKey || !voiceless() || heardHere({ text }, 'word:lw.' + sha256(cardKey));
      return !!text && !!cardKey && hasRecording('word:lw.' + sha256(cardKey), [{ text }]);
    },
    onStatus: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    // This button may borrow an exact existing recording, never commission one.
    playSkyRecording({ button, text, word, feedback }) {
      if (readerBusy()) { feedback('reader'); return null; }
      if (typeof seam.readKept !== 'function' || host.view() !== 'drift' || doc.hidden || !button?.isConnected || button.closest('[inert]')) return null;
      const ask = askWord(text, word);
      if (!ask.text) return null;
      return speakFrom(button, {
        sentences: [{ text: ask.text, reading: ask.reading }], voiceKey: ask.voiceKey, single: true, keptOnly: true,
        onNote: (line, why) => feedback(!line ? '' : why === 'recording-missing' ? 'missing' : 'play'),
      });
    },
    /** A single word or reading from one of the app's own 音 buttons. (A box drawn again while its word is being said,
     * as with no connection when its dictionary worker cannot load, hands the read to its new 音: anchorOf.) */
    sayWord({ text, word, button, onNote, automatic = false, withSentence = false }) {
      // Even a detached review control must not fall back to the answer as its preview key.
      const card = manualPassage && (withSentence || button?.id === 'card-say' || button?.id === 'card-say-front');
      const own = manualPassage ? cardVoiceKey(button) : null;
      const ask = own ? wordVoiceRequest(text, '', own) : askWord(text, card ? 'card' : word);
      // The usual answer tap adds the card sentence. The manual preview has a separate passage control.
      const sentence = withSentence && !manualPassage && !automatic ? cardSentence() : [];
      return speakFrom(button, { sentences: ask.text ? withReading(answerReads(ask.text, sentence), ask) : [], voiceKey: ask.voiceKey,
        single: !sentence.length, onNote, automatic });
    },
    /** A surface with speakers of its own (the star sky) tells what stands beside one now: its recording is brought near in
     * silence. Resolves whether it can be heard: true, false (nothing recorded, and nothing new is made now), or null. */
    async near({ text, word }) {
      const ask = manualPassage ? null : askWord(text, word);
      if (!ask?.text || typeof seam.known !== 'function') return null;
      await seam.ahead?.([{ ...ask, single: true }]);
      return seam.known(ask.text, ask.voiceKey, ask.reading);
    },
    /** Whether a control is saying the turn its own tap started: a further tap stops it (corridor.js asks this before it
     * ends the card's other sounds, so that a tap during the answer's word said by itself starts the control's turn). */
    tapSpeaking,
    tapLoading,
    /** What the review card's question side may say, from plain inputs (modules/card-audio.mjs): { text, word } or null. */
    frontVoice: reviewFrontVoice,
    /** The switch "Highlight what is being read" was changed: a band that is drawn goes at once; with it on again the
     * sentence under way is lit again. */
    highlightChanged() {
      if (!highlighting()) { readBands.hide(); return; }
      if (reader.lit >= 0 && readerActive()) paintLit();
    },
    /** Recordings that ship with the app (an art entry's lines): the seam plays them, one after another, as it plays an article's own clips,
     * through playRecorded and its lock, and asks no server for anything. */
    sayStored({ lines, word, button, onLine = null, onEnd = null }) {
      return speakFrom(button, { stored: true, sentences: lines.map(({ text, src }) => ({ text, recorded: { src } })), voiceKey: voiceKeyOf('word', word),
        single: lines.length === 1, onSentence: onLine, onDone: onEnd });
    },
    /** The quote chip: the excerpt through the seam when the article has no recording of it. With no voice the reason
     * stands in one line beside the chip. */
    sayExcerpt({ text, sourceId, button, onNote = (line) => noteBeside(button, line) }) {
      if (isStoredPreview && (!button?.isConnected || !canSayExcerpt({ text, sourceId }))) return null;
      return speakFrom(button, { sentences: japaneseSentences(text), voiceKey: sourceId ? voiceKeyOf('article', sourceId) : voiceKeyOf('word', 'sentence'), onNote });
    },
    /** A control of the app's own that found no voice by itself (the quote chip's recording would not play): the line for
     * `code` beside it, standing as every press's line stands. */
    lineBeside(button, code) { standLine((line) => noteBeside(button, line), silenceLine(code), code); },
    /** Whether a word could be voiced right now. A read that would start by itself asks first (corridor.js), so that
     * with no voice to be had it stops no other sound. Given the word's text, a clip kept on this device counts. While an
     * article is being read (or yields to a word), or something he pressed is still being said, nothing says itself. */
    canSay: (text = null, word = '') => {
      if (manualPassage || readerBusy() || pressedReadOn()) return false;
      if (text == null) return !seam.cannot();
      const ask = askWord(text, word);
      return !seam.cannot(ask.voiceKey, ask.text, { reading: ask.reading });
    },
    /** The Speak room (speak.js, through corridor.js's host): her line's Japanese by the rule her listen mark reads, her
     * line said through the seam before the room listens, and the room's own stop for it. */
    sentencesOf: (text) => japaneseSentences(text),
    sayLine,
    ownsLine() { return !!roomRead && roomRead === seam.active() && !roomRead.ended; },
    stopLine() { const read = roomRead; roomRead = null; if (read && !read.ended) read.stop(); },
    /** A word page opened by the learner's own act: its headword says itself once when the page stands (mountMarks). */
    opened(node) { openedPage = node?.t && node.id != null ? { node: `${node.t}:${node.id}`, at: Date.now() } : null; },
    /** Every sound of the layer ends: the screen changed. `keepReader` leaves an article's read to the reader's own rule. */
    stop: stopLayer,
    speaking: () => !!seam.active(),
    /** The article is being read, or its read has given way to a word and takes itself up again. */
    articleOn: () => readerBusy(),
    mount: mountMarks,
    lineMark,
    rates: SPEEDS,
  };
  announce(layer, doc.defaultView);
  return layer;
}
