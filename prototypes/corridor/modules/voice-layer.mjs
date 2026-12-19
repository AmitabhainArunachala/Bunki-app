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
 * On reveal (John, the same evening): a card's answer and an opened word say themselves once, unless the learner
 * switched that off (corridor.js, WORD_VOICE). A read that starts by itself is voiced by the server or not at all,
 * and when it cannot be voiced it shows nothing and stops nothing.
 *
 * corridor.js installs it beside the app (installVoiceLayer) and passes the few things it needs from the app. The
 * pairing screen and the status line stand under Settings, 筆と声 · Writing and voice. */
import { createAudioPlayer } from './nihongo-speech/audio/speech-player.mjs';
import { readingTitle } from './reader-english.mjs';
import { MAX_DYNAMIC_CODEPOINTS, isJapaneseEnough, isNormalSpeechText, normaliseSpeechText, splitSentences } from './nihongo-speech/audio/speech-text.mjs';
import { sha256 } from './nihongo-speech/schema/event.mjs';
import { answerReads, deckFrontVoice, reviewFrontVoice } from './card-audio.mjs';
import { EAR_SLOW, FLOOR, applyTone, contrast, groundUp, installEar, over, rgbaOf, toneFor } from './ear.mjs';
import { baseBoxes, createBands } from './voice-bands.mjs';
import { createClipStore, createIndexedDbClipStorage } from './voice-clip-store.mjs';
import { createDeviceTokenStore, createVoiceClient, voicePairingInput } from './voice-client.mjs';
import { createArticleBreakState, createPocketPlayer, createReaderMediaSession, evaluateArticleBreakOffer, gapSleep, liveSource, openLive, pageTimer, recordReaderReveal, skipArticleBreakOffer } from './reader-pocket.mjs';
import { VOICE_LINE_STANDS_MS, VOICE_PAIRING, VOICE_SETTINGS, VOICE_SOURCES, VOICE_WORDS, voiceLineOf, voicePairingLine, voiceSettingsLine, voiceShortOf } from './voice-lines.mjs';
import { SPEEDS, createVoiceSeam, resolveManualPassage, sentencesOf, voiceKeyOf } from './voice-seam.mjs';

export const READER_RATES = Object.freeze([1, 1.25, 0.75]);
let activeRuntime = null;
/** Active Bunki voice runtime for single-voice arbitration and shared clip caching with embedded study. */
export function activeVoiceLayer() {
  return activeRuntime;
}
const SKIP = new Set(['RT', 'RP', 'BUTTON', 'SCRIPT', 'STYLE', 'SVG', 'INPUT', 'TEXTAREA', 'SELECT']);
const QUOTES = /[\s「」『』“”"']/gu;
/** 50 ms of silence: played inside the learner's own tap, so the one audio element may speak after the clip arrives. */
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

/** The Japanese a learner sees in `element`: no readings above the words, no other controls, nothing hidden, and not the
 * line that says why a control found no voice (.say-note). */
export function shownText(element, exclude = '') {
  let out = '';
  const visit = (node) => {
    if (node.nodeType === 3) { out += node.nodeValue; return; }
    if (node.nodeType !== 1) return;
    if (SKIP.has(node.tagName.toUpperCase()) && !isFamilyToken(node)) return;
    if (node.hidden || node.getAttribute('aria-hidden') === 'true' ||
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
  return reading || shownText(node).replace(/[〜～…]+/gu, '');
}

const JAPANESE_RUN = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー々〆ヶ、。・「」『』（）！？〜～…0-9０-９]+/gu;
const JAPANESE_LETTER = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/gu;
/** Only the Japanese: text that is Japanese through and through is read as it stands; from a tutor's mixed reply
 * ("Use it like this: 雨が降っているのに、出かけました。") only the Japanese is read, and the English is left unread. */
export function japaneseSentences(text) {
  const whole = sentencesOf(text);
  if (whole.length && whole.every((sentence) => isJapaneseEnough(sentence.text))) return whole;
  const runs = String(text ?? '').match(JAPANESE_RUN) || [];
  return runs.filter((run) => (run.match(JAPANESE_LETTER) || []).length >= 2).flatMap((run) => sentencesOf(run))
    .filter((sentence) => isJapaneseEnough(sentence.text));
}

/** Read the printed passage, including folded context. Only the renderer identifies a reading or a gap. */
export function passageSentences(node) {
  if (node?.dataset?.clozeWithheld === '1') return [];
  const question = node?.closest('.review-face')?.dataset.cardFace === 'question';
  const skip = '.kp-blank, .sentence-gap, .phonetic-annotation, .sentence-response, .sentence-response-text, ' +
    '.cd-gap, .cd-sizer, .cd-footnote, ' +
    '.kp-def, .kp-note-passage, .kp-choices, .review-definition, .voice-note, form, ' +
    // A prose token may carry role="button" for its keyboard lookup affordance; real <button> elements and control
    // buttons without prose-token classes stay unread.
    '[role="button"]:not(.kp-tok):not(.tok):not(.sentence-tok)';
  return japaneseSentences(shownText(node, question ? skip + ', .sentence-answer' : skip).replace(/＿+/gu, ''));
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

/** What one word's control asks of the seam: the text in its canonical form and the word's voice key. His tap on 音 and
 * the answer saying itself ask the same, so they share one kept clip (B3). */
export function wordVoiceRequest(text, word = '', voiceKey = null) {
  let normal = '';
  try { normal = normaliseSpeechText(String(text || '')); } catch { /* nothing to say */ }
  return { text: normal, voiceKey: voiceKey ?? voiceKeyOf('word', word || normal) };
}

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
  // Only the top-level local preview can supply a manual voice. Never open the device token store there.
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
  const client = previewClient ?? createVoiceClient({ store: createDeviceTokenStore(globalThis), after: clock });
  const tapListen = () => tx('音声を聞くには「聞く」をタップしてください。', 'Tap Listen to hear the audio.');
  let heldSilence = null;
  // WebKit can refuse blob: media offline. Saved Speak lines use the same element and
  // cancellation path, with a data: URL only for clips already bound by the seam.
  // A recording that is still arriving plays on the same element too, from a media source fed piece by piece.
  let finishSaved = null;
  const LiveSource = liveSource(doc.defaultView);
  const playback = {
    ...speechPlayer,
    live: LiveSource !== null,
    play(clip, rate) {
      finishSaved?.('stopped');
      if (!clip.saved && !clip.stream) return speechPlayer.play(clip, rate);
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
            const { bytes, contentType } = clip;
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
    // The device index can finish after the pairing check painted the idle bar.
    if (ok && !manualPassage && host.view?.() === 'reader' &&
        doc.querySelector?.('.listen-row[data-voice-state="idle"][data-voice-silent]')) host.refreshListenRow?.();
  });
  const seam = createVoiceSeam({
    client, player, store: clips,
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
  // a paired device reads the budget (free) as the app opens and warms the TLS connection, so a line naming a limit
  // names the server's own figure and the first audio request skips a cold handshake
  const preconnectVoiceServer = () => {
    try {
      const target = client.origin?.();
      if (!target || !doc.head) return;
      const origin = new URL(target).origin;
      if (origin === doc.defaultView?.location?.origin) return;
      if (doc.head.querySelector(`link[rel="preconnect"][href="${origin}"]`)) return;
      const link = el('link');
      link.rel = 'preconnect';
      link.href = origin;
      link.crossOrigin = 'anonymous';
      doc.head.append(link);
    } catch { /* preconnect is advisory */ }
  };
  void client.ready().then(() => {
    for (const listener of listeners) listener(seam.status());
    host.refreshListenRow?.();
    if (!manualPassage && client.paired()) {
      preconnectVoiceServer();
      void seam.refreshBudget();
    }
  });

  /** Inside his tap: the audio element is allowed to sound later, when the first clip has arrived. */
  function prime() {
    if (primed || !audio) return;
    primed = true;
    try {
      audio.src = silenceUrl(doc.defaultView);
      // her first clip replacing the silence aborts its play, and the element stays allowed; only a refusal undoes it
      audio.play()?.catch?.((error) => { if (error?.name === 'NotAllowedError') primed = false; });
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
  /** The same reasons in a few words (the short form): the reader's bar, the ear's label and Settings' last tap. */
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
      : button?.dataset?.voiceSay === 'entry-headword' ? () => doc.querySelector('#sheet > .voice-say[data-voice-say="entry-headword"]') : null;
    if (!lookup) return null;
    const subject = (node) => node.closest('#mini')?.dataset.uiContentValue || node.closest('.kp-card')?.dataset.card || node.closest('#sheet')?.dataset.node ||
      `${node.dataset.voiceWord || ''}|${node.dataset.voiceText || ''}`;
    const was = subject(button);
    return () => { const now = lookup(); return now && now !== button && subject(now) === was ? now : null; };
  }

  /** Whether `button` is saying a turn its own tap started (not a read that started by itself). */
  const tapSpeaking = (button) => !!button && spoken?.button === button && !spoken.automatic && !!spoken.session && !spoken.session.ended;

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
    const { sentences, voiceKey, single = false, onNote = null, onDone = null, automatic = false, toggle = true, rate = null } = request;
    if (button?.isConnected === false || button?.closest?.('[inert]') || (manualPassage && automatic)) return null;
    // his second tap on a control that is speaking its own turn stops it. A read by itself (the answer's word said as it
    // is shown) is nobody's tap: a tap then ends it and starts the control's own turn from the top (lead's ruling, 11-11).
    // A read the app starts that is not a tap (`toggle` false: the Speak room's line) never stops itself this way.
    // a press takes away the line an earlier press left (the line stands until the next press)
    if (!automatic && toggle) dropLine();
    if (!automatic && toggle && tapSpeaking(button)) { seam.stop(); return null; }
    // a press's line stands for its four seconds; a read the app starts (the Speak room's line) hands it on as it was
    const tell = (line, why) => (toggle ? standLine(onNote, line, why) : onNote?.(line, why));
    if (!sentences.length) { if (!automatic) tell(silenceLine('nothing-to-say'), 'nothing-to-say'); return null; }
    if (automatic) {
      // a read of the article is under way (or yields to a word): nothing says itself over it (John, 2026-11-11)
      if (readerBusy()) return null;
      // Nothing speaks by itself on a page he is not looking at, and nothing is asked for it. It is not used up: when the
      // page is shown again it is said if its control (its screen) still stands; otherwise it stays tappable.
      if (doc.hidden) { whenShown(() => { if (button?.isConnected) speakFrom(button, request); }); return null; }
      // a clip kept on this device is a voice to be had, connection or not
      if (seam.cannot(voiceKey, sentences[0]?.text)) return null;
      // a page nobody has touched yet may not sound: asking the server then would be paid for and never heard
      const touched = doc.defaultView.navigator?.userActivation;
      if (touched && !touched.hasBeenActive) return null;
    }
    prime();
    // a read of the article that was playing and was ended in this same tap (the word box's 音: the app ends the read
    // before the word is said) yields to the word and takes itself up again when the word ends (yieldEnded)
    const yieldFrom = automatic ? null : reader.justStopped;
    reader.justStopped = null;
    // `find`: the same control of the same word after the app has drawn its screen again (anchorOf)
    const mine = { button, session: null, over: false, voiced: false, automatic, find: anchorOf(button) };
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
      gapMs: single ? 0 : 260, rate: rate ?? reader.rate, press: !automatic,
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
          // no sound was made: his tap is told why, in words; a read by itself says nothing
          const why = state === 'error' ? code || 'speak-failed' : state === 'done' && !mine.voiced ? 'nothing-to-say' : null;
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
  const reader = { pid: null, session: null, owner: null, sentences: [], index: 0, rate: 1, failed: null, source: null,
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
    const fresh = articleSentences(p);
    if (fresh.length !== reader.sentences.length || fresh.some((sentence, i) => sentence.text !== reader.sentences[i].text)) return false;
    fresh.forEach((sentence, i) => { reader.sentences[i].els = sentence.els; });
    return true;
  }
  const stale = (sentence) => sentence.els.length > 0 && !sentence.els.some((node) => node.isConnected);
  /** The bands on the lit sentence: the lit words, their paragraph, the article and the page are watched, so a change of
   * size of any of them moves the light (the ear's branch). */
  const paintLit = () => readBands.show(() => baseBoxes(litWords()), '', () => {
    const words = litWords();
    return [...words, ...words.map((node) => node.closest('p') || node.parentElement), doc.getElementById('reader'), doc.body];
  });
  function followSentence(first) {
    if (coverOpen()) return;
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
      for (const piece of pieces) sentences.push({ text: piece.text, els: spans.filter((span) => span.from < piece.end && span.to > piece.start).map((span) => span.node) });
    }
    return sentences;
  }
  const readerActive = () => !!reader.session && !reader.session.ended;
  /** How long the ear waits for its sentence to begin sounding before it gives up on it (the client's own wait is 20 s). */
  const EAR_FIRST_CLIP_MS = 8000;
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
    reader.sentences = articleSentences(p);
    // The first clip can still be pending when this article is closed again.
    // Never let the new passage inherit the last passage's sentence number.
    const startAt = Math.max(0, Math.min(from | 0, reader.sentences.length - 1));
    reader.index = startAt;
    reader.failed = null;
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
        if (state === 'done') reader.index = 0;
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
      const plan = active ? reader.sentences : articleSentences(p);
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
      // a reason that passes (he paired, the minute went by, the connection came back) is read as it stands now; a
      // read that is under way names its voice until it ends
      let silent = failed && !PASSING.has(failed) ? failed : active ? null : now;
      if (silent === 'not-paired' && seam.status().pairAgain) silent = 'authentication-required';
      // without a voice the note is the cause's short form; its title (below) the whole line
      let note;
      if (silent) note = reasonWords(silent);
      else if (narrated) note = host.narrationVoiceName?.() || tx(...VOICE_SOURCES.recorded);
      // where the read is, not which machine speaks (Settings names that)
      else if (active) note = `${reader.index + 1} / ${plan.length}`;
      else note = tx(`全${plan.length}文`, `${plan.length} sentence${plan.length === 1 ? '' : 's'}`);
      return {
        available: true, narrated, active, playing: active && (state === 'loading' || state === 'playing'), paused: active && state === 'paused',
        loading: active && state === 'loading', index: here ? reader.index : 0,
        total: plan.length,
        rate: reader.rate, failed: here && !!reader.failed, note, silent: silent || null, line: silent ? silenceLine(silent) : '',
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
      startReader(p, reader.pid === p.id ? reader.index : 0, { press: true });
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
    // the read had given way to a word or the ear: that voice ends, and the read waits paused at its sentence for his play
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
    if (type === 'grammar') return voiceKeyOf('word', shownText(node.closest('#sheet').querySelector('h2.headword')) || id);
    return passageKey(node) || voiceKeyOf('word', cardWord() || 'sentence');
  };
  const kanaOnly = (text) => text.replace(/[^\p{Script=Hiragana}\p{Script=Katakana}ー]/gu, '');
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
    if (!text || !isJapaneseEnough(text)) {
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
      return { ok: false, code: 'recording-missing', note: tx('この音声は未収録です。', 'No recording in this preview') };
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
  /** Every place with Japanese and no listen control of its own. `at` says where the mark goes. */
  const RULES = [
    { id: 'entry-headword', find: '#sheet > h2.headword', at: 'before',
      read: (node) => {
        const { type } = sheetNode(node);
        if (type !== 'word' && type !== 'grammar' && type !== 'idiom') return null;
        const text = entryVoiceText(node, type);
        if (!text) return null;
        return { sentences: japaneseSentences(text), voiceKey: sheetKey(node), single: true };
      } },
    { id: 'kanji-reading', find: '#sheet dl.kv[data-kanji-readings] > dd', at: 'append',
      read: (node) => ({ sentences: [...node.querySelectorAll('.reading-item')].map((item) => ({ text: kanaOnly(shownText(item)) })).filter((s) => s.text),
        voiceKey: sheetKey(node), single: false, gapMs: 320 }) },
    { id: 'example', find: '#sheet .example > p.example-ja, #sheet p.teacher-source-quote, #sheet p.sent-reader', at: 'before',
      read: (node) => ({ sentences: japaneseSentences(shownText(node)), voiceKey: sheetKey(node) }) },
    { id: 'phrase', find: '#sheet .use-phrase > p.use-ja', at: 'before',
      read: (node) => ({ sentences: japaneseSentences(node.dataset.kana || shownText(node)), voiceKey: sheetKey(node), single: true }) },
    { id: 'deck-passage', find: '.kp .kp-card .kp-eyebrow', at: 'append',
      read: (node) => ({ sentences: passageSentences(node.closest('.kp-card')?.querySelector('.kp-sentence')), voiceKey: cardVoiceKey(node) }) },
    { id: 'review-passage', find: '.review-face p.review-cloze, .review-face p.sentence-recall-cue', at: 'append',
      read: (node) => ({ sentences: passageSentences(node), voiceKey: cardVoiceKey(node) }) },
    { id: 'context-passage', find: '.cd-sheet p.cd-front, .cd-sheet p.cd-backline', at: 'before',
      read: (node) => ({ sentences: passageSentences(node), voiceKey: cardVoiceKey(node) }) },
    { id: 'context-word', find: '.cd-sheet p.cd-readings', at: 'before',
      read: (node) => {
        if (node.closest('.cd-sheet')?.dataset.cardFace !== 'answer') return null;
        const reading = shownText(node);
        if (!reading || reading.includes('・')) return null;
        return { sentences: japaneseSentences(reading), voiceKey: cardVoiceKey(node), single: true };
      } },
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
      read: (node) => ({ sentences: japaneseSentences(shownText(node.querySelector('.speak-text'))),
        voiceKey: voiceKeyOf('conv', node.closest('.speak-script')?.dataset.session || 'speak') }) },
  ];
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
  function mountMarks(root = doc) {
    // A quote can predate this async layer. Recheck its original playback path before adding any generic mark.
    if (isStoredPreview) for (const chip of root.querySelectorAll('blockquote.sentence-original + .excerpt-listen')) {
      if (chip.excerptAvailable?.() === false) dropMark(chip);
    }
    // a line whose mark has gone (the app drew its text again) goes with it
    for (const note of root.querySelectorAll('.voice-note')) if (!note.previousElementSibling?.matches?.('.voice-say, .kp-word, .excerpt-listen, .card-voice')) note.remove();
    for (const rule of RULES) {
      const authoredQuote = rule.id === 'authored-quote';
      const passage = rule.id === 'deck-passage' || rule.id === 'review-passage' || rule.id === 'context-passage' || authoredQuote;
      const manualOnly = passage || rule.id === 'context-word';
      if (manualOnly && !manualPassage) continue;
      const storedControl = isStoredPreview;
      for (const node of root.querySelectorAll(rule.find)) {
        const have = markOf(node, rule.at);
        if (authoredQuote && have && have.dataset.voiceSay !== rule.id) continue;
        if (rule.when && !rule.when(node)) { if (have) dropMark(have); continue; }
        if (have && !manualOnly && !storedControl) continue;
        let plan = null;
        try { plan = rule.read(node); } catch { /* a surface that changed shape gets no mark */ }
        if (!plan?.sentences?.length) { if (have) dropMark(have); continue; }
        if (storedControl && !hasRecording(plan.voiceKey, plan.sentences)) {
          if (have) dropMark(have);
          // The word he opened, and the opened example line, say why they are quiet. Individual examples stay quiet.
          const line = tx('この音声は未収録です。', 'No recording in this preview');
          if (rule.id === 'entry-headword' && sheetNode(node).type === 'word') previewMissingNote(node, line);
          else if (rule.id === 'example' && node.matches?.('#sheet p.sent-reader')) previewMissingNote(node, line);
          continue;
        }
        if (have) continue;
        const quoteText = authoredQuote ? plan.sentences[0].text : null;
        if (!authoredQuote) node.dataset.voiceHost = rule.id;
        const mark = makeMark(rule, passage);
        if (manualOnly || rule.id === 'card-example') onlyItsOwn(mark);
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
  }

  /* ------------------------------------------------------------------ the Speak room's lines (B4) */
  let roomRead = null;
  /** Her line in the Speak room (speak.js, speakThenListen), said through the seam before the room listens: her
   * Japanese, through a kept clip or the voice server, otherwise nothing. Resolves { state, code, line } when the read
   * ends ('done', 'stopped' or 'error'); `line` is the plain line saying why no voice was had, for the room to show. */
  function sayLine({ sentences = [], conversation = 'speak', rate = 1, node = null, saved = undefined } = {}) {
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
      session = speakFrom(mark, { sentences, room: true, saved, voiceKey: voiceKeyOf('conv', conversation), rate, toggle: false,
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
  /** What each deck card's question-side control says ({ text, voiceKey }): the ear says the same on the marked word. */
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
      if (prior && !stored) continue;
      const term = shownText(card.querySelector('.kp-term'));
      const reading = shownText(card.querySelector('.kp-reading')) || term;
      const key = manualPassage ? cardVoiceKey(card) : voiceKeyOf('word', term || card.dataset.card || 'card');
      const word = answer.querySelector('.kp-word');
      const recorded = () => hasRecording(key, answerReads(reading).filter(one => isJapaneseEnough(one.text)));
      if (stored && prior) {
        const was = answerSays.get(prior);
        if (word && was?.word === word && was.key === key && was.reading === reading && recorded()) continue;
        dropMark(prior);
      }
      if (!word || !reading || (stored && !recorded())) continue;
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
        const reads = manualPassage ? answerReads(reading) : answerReads(reading, passageSentences(card.querySelector('.kp-sentence')),
          japaneseSentences(shownText(answer.querySelector('.kp-def'))), japaneseSentences(shownText(answer.querySelector('.kp-note-passage'))));
        speakFrom(say, { sentences: reads.filter((one) => isJapaneseEnough(one.text)), voiceKey: key, single: manualPassage,
          onNote: (line) => { say.title = line || ''; note(line); } });
      });
      // at the line's end, after the word type, where the old 音 stood (tighten.css keeps its share of the line to that 音's)
      word.append(say);
      // the answer shown: its word, once, through the voice server or not at all
      const shown = card.dataset.card || term;
      if (saidCard !== shown) {
        saidCard = shown;
        if (!stored && host.bySelf?.() && isJapaneseEnough(reading)) speakFrom(say, { sentences: [{ text: reading }], voiceKey: key, single: true, automatic: true });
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
      // what it says, the ear says on the marked word (one clip: the same text under the same voice key)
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
  /* ------------------------------------------------------------------ the ear (modules/ear.mjs, 2026-11-11) */
  // one gesture that speaks any Japanese on any screen, through this seam and nothing else; its mark stands beside every
  // gate. A sentence of an article keeps the article's key, and text a listen mark reads keeps that mark's key.
  const markKey = (node) => {
    const cardKey = manualPassage && cardVoiceKey(node);
    if (cardKey) return cardKey;
    const at = node?.closest?.('[data-voice-host]');
    const rule = at && RULES.find((one) => one.id === at.dataset.voiceHost);
    try { return rule ? rule.read(at)?.voiceKey || null : null; } catch { return null; }
  };
  // Keep the bookmark puzzle and the first, unannotated encounter free of spoken clues too.
  const contextQuestion = (node) => (node?.nodeType === 3 ? node.parentElement : node)
    ?.closest?.('[inert], .paper-quest, .page-light .pl-first, .cd-sheet[data-card-face="question"], [data-practice-once-modal="true"]:not([data-practice-once-revealed="true"])');
  // A recorded-only guest has no arbitrary selection voice. The ear installs its own
  // gesture listeners and 読む chip, so keep it out of that guest entirely.
  const ear = isStoredPreview ? null : installEar({
    doc, tx,
    // `press`: a tap the ear reads (armed, held on a phone, Option-click, the 読む chip); a resting pointer is not
    speak: (unit, done, press = false) => {
      if (unit.element?.isConnected === false || contextQuestion(unit.element) || (manualPassage && !press)) {
        done('stopped'); return null;
      }
      // the ear is a deliberate act: a read of the article yields to it and takes itself up again at the same sentence
      // when the ear's voice ends, as it does for the word box's 音 (John, 2026-11-11: only pause stops a read); a read he
      // had paused yields too and stays paused
      const state = readerActive() ? reader.session.state : null;
      const yieldFrom = ['loading', 'playing', 'paused'].includes(state) ? { pid: reader.pid, index: reader.index, paused: state === 'paused' }
        : reader.yielding ? { pid: reader.yielding.pid, index: reader.yielding.index, paused: !reader.yielding.resume } : null;
      const marker = {};
      if (yieldFrom) { readerApi.stop(); reader.justStopped = null; }
      prime();
      // the ear's own limit: a sentence that has not begun to sound in EAR_FIRST_CLIP_MS is given up (the struck mark and
      // the plain line, which says the voice took too long: "busy" only when the server said so), and the read it took
      // the place of goes on; giving up is the ear's alone and blocks no one. The cut lets the sentence on its way
      // arrive and be kept, so the next tap on it plays at once (the review's K3)
      let timedOut = false;
      const limit = view.setTimeout(() => { if (!marker.over && !marker.sounding) { timedOut = true; session.cut(); } }, EAR_FIRST_CLIP_MS);
      const session = seam.read({ sentences: unit.sentences, voiceKey: unit.voiceKey,
        prefetch: !manualPassage && unit.sentences.length > 1 ? 2 : 0, gapMs: 260, rate: reader.rate, press,
        onState: (now, code) => {
          if (now === 'playing') { marker.sounding = true; view.clearTimeout(limit); }
          if (!['done', 'stopped', 'error'].includes(now)) return;
          view.clearTimeout(limit);
          marker.over = true;
          if (timedOut && now === 'stopped') done('error', EAR_SLOW); else done(now, told(code));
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
    // the ear's line is a control's line (the ear's own label takes the short form from the same vocabulary)
    plain: { line: (reason) => silenceLine(reason) },
    // the card audio's switch (Settings, 筆と声): off, the ear draws nothing on text either
    highlight: () => highlighting(),
    cannot: (unit, press = false) => {
      if (manualPassage && !press) return null;
      const why = seam.cannot(unit.voiceKey, null, { press });
      if (!why) return null;
      // a unit whose every sentence this device keeps is a voice to be had, connection or not (the offline clips, B3)
      const all = unit.sentences || [];
      return all.length && all.every((one) => !seam.cannot(unit.voiceKey, one.text, { press })) ? null : told(why);
    },
    context: () => ({ view: host.view(), keyFor: markKey,
      articleOf: (node) => (host.view() === 'reader' && node?.closest?.('#reader') ? host.passage()?.id || null : null),
      // a study card's front (a review card before its answer, a deck card on its question side)
      cardFront: (node) => {
        if (contextQuestion(node)) return true;
        if (node?.closest?.('.review-face')) return !host.cardRevealed();
        const card = node?.closest?.('.kp .kp-card');
        return !!card && !card.querySelector('.kp-answer');
      },
      // a study card's question face (the lead's ruling after the combine's review, F1): the only voice there is the card's
      // own control. The review card marks its question faces (corridor.js: data-card-face="question", the reading
      // probe's too); a deck card is on its question side until its answer is shown. There the ear may read only the
      // asked word where the face's control stands (the review card's printed word, the deck card's marked word), or that
      // control, and says what the control says; everywhere else on the face nothing (modules/ear.mjs, questionUnit)
      cardQuestion: (node) => {
        if (contextQuestion(node)) return { open: null, say: null };
        const face = node?.closest?.('.review-face');
        if (face) {
          if (face.dataset.cardFace !== 'question') return null;
          const control = face.querySelector('#card-say-front');
          const open = control ? node.closest('#card-say-front, .review-front') : null;
          return { open: open && face.contains(open) ? open : null,
            say: control ? wordVoiceRequest(control.dataset.voiceText, control.dataset.voiceWord, manualPassage ? cardVoiceKey(face) : null) : null };
        }
        const card = node?.closest?.('.kp .kp-card');
        if (!card || card.querySelector('.kp-answer')) return null;
        const control = card.querySelector('#kp-listen-front');
        const open = control ? node.closest('#kp-listen-front, .kp-sentence .kp-target') : null;
        return { open: open && card.contains(open) ? open : null, say: control ? frontSays.get(control) || null : null };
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
      ear?.refresh();
      // A read belongs to its control. The control drawn again (the same one, of the same word) takes the read over;
      // when the control's screen has gone, the read ends.
      if (spoken?.button && !spoken.button.isConnected) {
        const again = spoken.find?.();
        if (again) spoken.adopt(again);
        else { const gone = spoken; spoken = null; if (gone.session && !gone.session.ended) gone.session.stop(); }
      }
      // a control drawn again while it speaks or waits (the play bar is built anew at each change) takes its tone again
      for (const control of doc.querySelectorAll(`.listen-row[data-voice-state] > .play-mark, :is(${VOICE_CONTROL}):is(.is-speaking, [aria-busy='true'])`)) toneControl(control);
      // at rest a control keeps its own quiet ink, unless that ink would sink under 3:1 on the ground it stands on
      const look = `${doc.documentElement.getAttribute('data-theme') || ''}|${doc.documentElement.getAttribute('data-live-depth') || ''}`;
      for (const control of doc.querySelectorAll(VOICE_CONTROL)) {
        if (control.dataset.vtLook === look || !control.getClientRects().length) continue;
        control.dataset.vtLook = look;
        try {
          const ink = rgbaOf(doc.defaultView.getComputedStyle(control).color, doc), ground = groundUp(control);
          if (ink && contrast(over(ink, ground), ground) < FLOOR.rest) toneControl(control);
        } catch { /* its own ink stands */ }
      }
      // the ear's marks come last: a mark that cannot be placed throws here, with the rest of the look already done
      ear?.mount();
    }, 16);
  };
  // the ear's own writes (its marks, their struck line, its bands: [data-ear-own]) are no reason to look at the page
  // again; a rescan woken by them repaints the marks, whose writes would wake the next one
  const earOwn = (node) => !!(node?.nodeType === 1 ? node : node?.parentElement)?.closest?.('[data-ear-own]');
  const earsOnly = (change) => {
    if (earOwn(change.target)) return true;
    const nodes = [...change.addedNodes, ...change.removedNodes];
    return nodes.length > 0 && nodes.every((node) => node.nodeType === 1 && node.hasAttribute('data-ear-own'));
  };
  new doc.defaultView.MutationObserver((changes) => {
    if (changes.every(earsOnly)) return;
    // a bar the app has just drawn takes the ear's mark in the same turn, before the screen is painted: the mark is not
    // missing from a bar between its drawing and the next look at the page (on a slow machine that was many frames,
    // and the line's check on GitHub read the Learn bar inside them). A mark that cannot be placed must not cost the
    // page its look at what changed: the look is asked for whatever the placement does, and the failure is still thrown
    try { ear?.place(); } finally { rescan(); }
  }).observe(doc.body, { childList: true, subtree: true });
  ear?.place();
  rescan();
  /* One language of states for every voice control (ear.mjs toneFor): when a listen mark, a card's speaker, the word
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

  /* ------------------------------------------------------------------ Settings: pairing and the status line */
  const dollars = (cents) => `$${(cents / 100).toFixed(2)}`;
  const DAY_KEY = 'kairo-voice-day'; // the total as this device first saw it today: two numbers and a time, no secret
  const pairLine = (code) => tx(...voicePairingLine(code));
  function statusLines(status) {
    // the pairing as it stands: paired, or the cause's own line (not paired, C1; a pairing the server ended, C2)
    let state;
    if (status.paired) state = tx(...VOICE_SETTINGS.paired(status.installation.slice(-4))) + (status.durable ? '' : ` ${tx(...VOICE_SETTINGS.notKept)}`);
    else state = silenceLine(status.pairAgain ? 'authentication-required' : 'not-paired');
    // paired, and the server is not answering for a reason that lasts: the cause's line, the server's figure beside a limit
    const lasting = ['day-budget', 'budget-exhausted', 'not-in-release', 'request-rate-limit'].includes(status.blocked) ? status.blocked : null;
    const blocked = !lasting ? '' : ['day-budget', 'budget-exhausted'].includes(lasting)
      ? (({ ja, en }) => tx(ja, en))(limitLine(lasting, voiceLimits(status), newDay())) : silenceLine(lasting);
    const clock = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const said = status.last.source === 'none' ? remembered() : status.last;
    // the newest thing that happened: a sentence spoken, or a tap that found no voice, and why
    const last = status.silent && (!said || status.silent.at >= said.at)
      ? tx(...VOICE_SETTINGS.lastTap(voiceShortOf(status.silent.reason), clock(status.silent.at)))
      : !said ? tx(...VOICE_SETTINGS.nothingYet)
        : tx(...VOICE_SETTINGS.lastSentence(VOICE_SOURCES[said.source] || VOICE_SOURCES.server, clock(said.at)));
    const budget = status.budget
      ? tx(`音声の予算：${dollars(status.budget.capCents)} のうち ${dollars(status.budget.spentCents)} 使用、残り ${dollars(status.budget.remainingCents)}（Nihongo Study と共通）。`,
        `Voice budget: ${dollars(status.budget.spentCents)} of ${dollars(status.budget.capCents)} used, ${dollars(status.budget.remainingCents)} left (shared with Nihongo Study).`)
      : status.paired ? tx('音声の予算：確認中…', 'Voice budget: checking…') : tx('音声の予算：ペアリングすると表示されます。', 'Voice budget: shown once paired.');
    // today's spend beside the budget, so a session's cost can be read off
    let today = '';
    if (status.budget) {
      let kept = null;
      try { kept = JSON.parse(view.localStorage.getItem(DAY_KEY)); } catch { /* nothing kept */ }
      const spend = daySpend(status.budget, kept);
      if (spend.keep && (!kept || kept.day !== spend.keep.day || kept.spentCents !== spend.keep.spentCents)) {
        try { view.localStorage.setItem(DAY_KEY, JSON.stringify(spend.keep)); } catch { /* counted for this page only */ }
      }
      // the day's ceiling only as the server said it; with none said, no ceiling is named
      const capCents = spend.capCents ?? voiceLimits(status).dayCapCents;
      const cap = capCents === null ? null : dollars(capCents);
      const spent = dollars(spend.spentCents);
      if (spend.since === null) {
        today = cap ? tx(`今日：${spent}（上限は1日${cap}、${newDay()}に戻ります）。`, `Today: ${spent} of ${cap}. The day starts again at ${newDay()}.`)
          : tx(`今日：${spent}（${newDay()}に戻ります）。`, `Today: ${spent}. The day starts again at ${newDay()}.`);
      } else {
        today = cap ? tx(`今日：${spent}（この端末で${clock(spend.since)}から数えた分。上限は1日${cap}、${newDay()}に戻ります）。`,
          `Today: ${spent} since ${clock(spend.since)}, counted on this device. The limit is ${cap} a day and starts again at ${newDay()}.`)
          : tx(`今日：${spent}（この端末で${clock(spend.since)}から数えた分。${newDay()}に戻ります）。`,
            `Today: ${spent} since ${clock(spend.since)}, counted on this device. The day starts again at ${newDay()}.`);
      }
    }
    return { state: blocked && status.paired ? `${state} ${blocked}` : state, last, budget, today };
  }
  /** The block under Settings, 筆と声: one row (Voice, connected or not, and one control), and behind it one field for a
   * voice link (Connect) or, once paired, the status, the last sentence, the budget, Refresh and Disconnect (Details).
   * LEAN, 2026-11-22: a link "Bunki Voice" opens turns the voice on with one click (voice-connect.mjs); the field is for
   * the home-screen app, which cannot be handed a link, and still takes the line an older "Bunki Voice" prints. */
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
    const connect = el('button', 'chip', tx(...VOICE_SETTINGS.connect)); connect.type = 'button'; connect.id = 'voice-connect';
    const details = el('button', 'grammar-link', tx(...VOICE_SETTINGS.details)); details.type = 'button'; details.id = 'voice-details';
    const head = el('div', 'settings-row settings-voice-row');
    const end = el('span', 'settings-row-end');
    end.append(short, connect, details);
    const text = el('div', 'settings-row-text');
    text.append(name, el('span', 'settings-row-note', tx('音声サーバーの自然な声', 'A natural voice from a paired voice server')));
    head.append(text, end);
    const more = el('div', 'settings-voice-more'); more.id = 'voice-more';
    connect.setAttribute('aria-controls', more.id); details.setAttribute('aria-controls', more.id);
    const state = el('p', 'teacher-note'); state.id = 'voice-status'; state.setAttribute('role', 'status');
    const last = el('p', 'teacher-note'); last.id = 'voice-last';
    const budget = el('p', 'teacher-note'); budget.id = 'voice-budget';
    const today = el('p', 'teacher-note'); today.id = 'voice-today';
    const form = el('form', 'listening-form settings-report-form'); form.id = 'voice-pair-form'; form.noValidate = true;
    const field = (id, words, attrs) => {
      const wrap = el('div');
      const label = el('label', '', tx(...words)); label.htmlFor = id;
      const input = el('input', 'chat-field'); input.id = id; input.type = 'text';
      input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocorrect', 'off');
      Object.assign(input, attrs);
      wrap.append(label, input);
      return { wrap, input };
    };
    // the one field keeps the id the walks have always filled with the printed line
    const pasted = field('voice-pair-learner', VOICE_PAIRING.link, { maxLength: 2400 });
    const submit = el('button', 'chip', tx(...VOICE_PAIRING.turnOn)); submit.type = 'submit'; submit.id = 'voice-pair-submit';
    const note = el('p', 'teacher-note'); note.id = 'voice-pair-note'; note.setAttribute('role', 'status');
    form.append(pasted.wrap, submit, note);
    // a link is held to the study server this device keeps, as the link's own question holds it (voice-connect.mjs)
    const studyServer = () => import('../shared-study-pairing.mjs').then((module) => module.readStudyServerAddress(globalThis), () => null);
    const forget = el('button', 'btn-tertiary', tx(...VOICE_PAIRING.forget)); forget.type = 'button'; forget.id = 'voice-unpair';
    const refresh = el('button', 'btn-tertiary', tx(...VOICE_PAIRING.refresh)); refresh.type = 'button'; refresh.id = 'voice-budget-refresh';
    let busy = false, open = false;
    const paint = (status = seam.status()) => {
      if (!block.isConnected && block.dataset.mounted) { listeners.delete(paint); return; }
      const lines = statusLines(status);
      state.textContent = lines.state; last.textContent = lines.last; budget.textContent = lines.budget;
      today.textContent = lines.today;
      block.dataset.paired = String(status.paired); block.dataset.configured = String(status.configured);
      block.dataset.lastSource = status.last.source;
      block.dataset.silent = status.silent?.reason || '';
      short.textContent = tx(...(status.paired ? VOICE_SETTINGS.connected : VOICE_SETTINGS.notConnected));
      connect.hidden = status.paired; details.hidden = !status.paired;
      for (const button of [connect, details]) button.setAttribute('aria-expanded', String(open));
      more.hidden = !open;
      // not connected: the pairing form alone, whose own line says what to do; connected: the lines and their two controls
      state.hidden = !status.paired; last.hidden = !status.paired; budget.hidden = !status.paired;
      today.hidden = !lines.today || !status.paired;
      form.hidden = status.paired;
      forget.hidden = !status.paired; refresh.hidden = !status.paired;
      submit.disabled = busy;
    };
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (busy) return;
      busy = true; paint();
      note.textContent = tx(...VOICE_PAIRING.pairing);
      const input = voicePairingInput(pasted.input.value);
      const answer = await client.pair(input, { known: Object.hasOwn(input, 'link') ? await studyServer() : null });
      busy = false;
      if (answer.ok) {
        pasted.input.value = '';
        note.textContent = '';
        seam.repaired();
        void seam.refreshBudget();
        host.refreshListenRow?.();
      } else note.textContent = pairLine(answer.code);
      paint();
    });
    forget.addEventListener('click', async () => { seam.stop(); await client.forget(); seam.repaired(); note.textContent = ''; paint(); host.refreshListenRow?.(); });
    refresh.addEventListener('click', () => { budget.textContent = tx('音声の予算：確認中…', 'Voice budget: checking…'); void seam.refreshBudget(); });
    const toggle = () => { open = !open; paint(); if (open && !client.paired()) pasted.input.focus({ preventScroll: true }); };
    connect.addEventListener('click', toggle); details.addEventListener('click', toggle);
    more.append(state, last, budget, today, form, refresh, forget);
    block.append(head, more);
    listeners.add(paint);
    paint();
    doc.defaultView.setTimeout(() => { block.dataset.mounted = '1'; }, 0);
    void client.ready().then(() => { paint(); if (client.paired()) void seam.refreshBudget(); });
    return block;
  }

  const stopLayer = ({ keepReader = false, screenChanged = !keepReader } = {}) => {
    if (!keepReader || (readerActive() && reader.owner?.current && !reader.owner.current())) readerApi.stop();
    if (spoken) { const was = spoken; spoken = null; if (was.session && !was.session.ended) was.session.stop(); }
    else if (!keepReader || !readerActive()) seam.stop();
    // The seam also calls quiet() as it starts a read. Only a real transition cancels gestures.
    if (!screenChanged) return;
    heldUntilShown = null;
    ear.stop();
    if (!readerActive() && audio?.hasAttribute?.('src')) {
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
      if (!manualPassage) void seam.refreshBudget().catch(() => {});
    },
  };

  // Match playNarratedExcerpt's own-source rule first. Only the approved narration
  // manifest is passed here; a nameless excerpt must identify a single recording.
  function canSayExcerpt({ text, sourceId, narration }) {
    if (!isStoredPreview) return true;
    if (narration?.articles) {
      const quote = String(text || '').replace(QUOTES, '');
      const articles = sourceId ? [narration.articles[sourceId]] : Object.values(narration.articles);
      const matches = quote && articles.filter(article => Array.isArray(article?.clips) &&
        article.clips.every(clip => typeof clip?.src === 'string' && clip.src.trim()) &&
        article.clips.map(clip => String(clip.text || '').replace(QUOTES, '')).join('').includes(quote));
      if (matches.length) return matches.length === 1;
    }
    return hasRecording(sourceId ? voiceKeyOf('article', sourceId) : voiceKeyOf('word', 'sentence'), japaneseSentences(text));
  }

  return {
    reader: readerApi,
    settingsBlock,
    status: () => seam.status(),
    isStoredPreview,
    canSayExcerpt,
    canPlayLivingVoice(text, cardKey) {
      if (!isStoredPreview) return true;
      return !!text && !!cardKey && hasRecording('word:lw.' + sha256(cardKey), [{ text }]);
    },
    onStatus: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    // This button may borrow an exact existing recording, never commission one.
    playSkyRecording({ button, text, word, feedback }) {
      if (readerBusy()) { feedback('reader'); return null; }
      if (typeof seam.readKept !== 'function' || host.view() !== 'drift' || doc.hidden || !button?.isConnected || button.closest('[inert]')) return null;
      const ask = wordVoiceRequest(text, word);
      if (!ask.text) return null;
      return speakFrom(button, {
        sentences: [{ text: ask.text }], voiceKey: ask.voiceKey, single: true, keptOnly: true,
        onNote: (line, why) => feedback(!line ? '' : why === 'recording-missing' ? 'missing' : 'play'),
      });
    },
    /** A single word or reading from one of the app's own 音 buttons. (A box drawn again while its word is being said,
     * as with no connection when its dictionary worker cannot load, hands the read to its new 音: anchorOf.) */
    sayWord({ text, word, button, onNote, automatic = false, withSentence = false }) {
      // Even a detached review control must not fall back to the answer as its preview key.
      const card = manualPassage && (withSentence || button?.id === 'card-say' || button?.id === 'card-say-front');
      const ask = wordVoiceRequest(text, card ? 'card' : word, manualPassage ? cardVoiceKey(button) : null);
      // The usual answer tap adds the card sentence. The manual preview has a separate passage control.
      const sentence = withSentence && !manualPassage && !automatic ? cardSentence() : [];
      return speakFrom(button, { sentences: ask.text ? answerReads(ask.text, sentence) : [], voiceKey: ask.voiceKey,
        single: !sentence.length, onNote, automatic });
    },
    /** Whether a control is saying the turn its own tap started: a further tap stops it (corridor.js asks this before it
     * ends the card's other sounds, so that a tap during the answer's word said by itself starts the control's turn). */
    tapSpeaking,
    /** What the review card's question side may say, from plain inputs (modules/card-audio.mjs): { text, word } or null. */
    frontVoice: reviewFrontVoice,
    /** The switch "Highlight what is being read" was changed: a band that is drawn goes at once; with it on again the
     * sentence under way is lit again. */
    highlightChanged() {
      ear?.repaint();
      if (!highlighting()) { readBands.hide(); return; }
      if (reader.lit >= 0 && readerActive()) paintLit();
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
     * article is being read (or yields to a word) nothing says itself over it. */
    canSay: (text = null, word = '') => {
      if (manualPassage || readerBusy()) return false;
      if (text == null) return !seam.cannot();
      const ask = wordVoiceRequest(text, word);
      return !seam.cannot(ask.voiceKey, ask.text);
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
    mount: mountMarks,
    rates: SPEEDS,
  };
}
