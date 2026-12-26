/** The voice seam: everything Bunki says aloud goes through here, one sound at a time.
 *
 * Real voices or silence (John, 2026-11-10). For each sentence:
 *   1. an approved recorded clip, when the surface has one for that sentence; else the host's own recording of exactly
 *      these words (`recordings`, voice-client.mjs, createRecordings): the clip the server would make, already there;
 *   2. a clip this device has kept (modules/voice-clip-store.mjs, B3): a clip the server made never changes, so a kept
 *      one plays at once, online or offline, and the server is not asked;
 *   3. the voice server (modules/voice-client.mjs), when this device is paired and the server takes the text; a
 *      successful audio answer is kept on the device, an error never;
 *   4. nothing. No other voice stands in: the read ends, silent, and names the reason, so the screen can say it in
 *      plain words (unpaired, offline, out of budget, the server refusing).
 * The store never breaks speech: an error from it is a miss; a wait over 1.5 seconds is a miss and switches the store
 * off for the rest of the page, so no later sentence waits for it.
 * Only a sentence's Japanese is asked for, its English left out (spokenText below); a sentence with no Japanese in it is
 * passed over without a word and the read goes on.
 *
 * The contract's error codes each have one behaviour here (speech team's contract v1):
 *   401 authentication-required   the client drops the token; the status says "pair again"
 *   402 budget-exhausted          the server is not asked again (its total budget is used; the server sets the amount)
 *   404 not-in-release            the server is not asked again on this page (its dynamic mode is off)
 *   413 speech-input-too-large    the sentence is split further and its parts are asked for in order
 *   429 day-budget                the server is not asked again until 00:00 UTC
 *   429 request-rate-limit        no request for 60 s
 *   503 voice-unavailable         once more after 2 s (at once while the page is hidden: L1, fix round 1)
 *   400 (client bug), 500         that sentence is not asked twice in the read
 * In every one of these the read ends with the code as its reason. One answer is about a sentence and not about the voice:
 *   502 sentence-refused          the voice's maker will not say this text: it is passed over, the read goes on and says
 *                                 so at its end ('done', 'sentence-left-out'); it is not asked for again on this page.
 *                                 A sentence read alone, or three refused before anything is heard, ends the read
 *
 * Whether anything may start by itself is the app's rule, not this module's (corridor.js, WORD_VOICE).
 * The queue, the gap between sentences, the two-ahead fetch and the three speeds are the speech team's own
 * (./nihongo-speech/audio/speech-queue.mjs, unchanged). Nothing here touches the DOM. */
import { CLIP_STORE_VERSION } from './voice-clip-store.mjs';
import { SPEEDS, createSpeechQueue } from './nihongo-speech/audio/speech-queue.mjs';
import { isJapaneseEnough, isVoiceKey, normaliseSpeechText, splitSentences } from './nihongo-speech/audio/speech-text.mjs';

export { SPEEDS };
const DAY = 24 * 3600 * 1000;
const CACHE_CLIPS = 64;
const KINDS = new Set(['article', 'conv', 'word']);

/** The private manual-QA passage capability: an explicitly opted-in, top-level local preview only.
 *
 * It is deliberately narrower than pairing: a frozen `{ client, study }` on the window, both adapters opting in,
 * and a client that says it is unpaired, unscoped and bound to this page's own origin. Anything missing, malformed,
 * mutable or changed since the last look is no capability at all. This never creates a client, reads a credential or
 * touches the DOM; callers must re-check it before every deliberate act. */
export function resolveManualPassage(env = globalThis) {
  try {
    const page = env?.window;
    if (!page || page.isSecureContext !== true || !page.self || page.top !== page.self) return null;
    const location = page.location;
    if (!location || location.protocol !== 'http:' || location.hostname !== '127.0.0.1' || location.hash) return null;
    if (location.pathname !== '/next/' && location.pathname !== '/next/index.html') return null;
    const port = location.port;
    if (typeof port !== 'string' || !/^\d{1,5}$/u.test(port)) return null;
    const number = Number(port);
    if (number < 1 || number > 65535 || number === 80) return null;
    const capability = page.__BUNKI_PASSAGE_QA__;
    if (!capability || typeof capability !== 'object' || !Object.isFrozen(capability)) return null;
    const names = Reflect.ownKeys(capability);
    if (names.length !== 2 || !names.includes('client') || !names.includes('study')) return null;
    const { client, study } = capability;
    if (!client || typeof client !== 'object' || !study || typeof study !== 'object') return null;
    if (client.manualPassage !== true || study.manualPassage !== true || study.web !== true) return null;
    if (typeof client.configured !== 'function' || client.configured() !== true) return null;
    if (typeof client.paired !== 'function' || client.paired() !== false) return null;
    if (typeof client.scope !== 'function' || client.scope() !== null) return null;
    if (typeof client.origin !== 'function' || client.origin() !== location.origin) return null;
    if (typeof client.speak !== 'function') return null;
    return { client, study };
  } catch {
    return null;
  }
}

/** A voice key the server accepts: kind `article`, `conv` or `word`, and an id without spaces or control characters,
 * at most 120 code points. One key keeps one narrator. */
export function voiceKeyOf(kind, id) {
  const cleaned = [...String(id ?? '').normalize('NFC').replace(/[\s\p{Cc}]+/gu, '')].slice(0, 120).join('') || 'bunki';
  const key = `${KINDS.has(kind) ? kind : 'word'}:${cleaned}`;
  return isVoiceKey(key) ? key : 'word:bunki';
}

/** Text as sentences the server takes: canonical form, at most 400 code points each. */
export function sentencesOf(text) {
  try { return splitSentences(normaliseSpeechText(String(text ?? ''))).map((piece) => ({ text: piece.text })); } catch { return []; }
}

/* What the voice says of a line (M3, M14: "every line's Japanese is read"; "no English is ever voiced"). One rule for
 * every surface, applied here to every sentence before it is asked for:
 *   - web and mail addresses are left out;
 *   - a run of Latin words (with the digits and joining marks inside it) is left out when it holds an English word:
 *     a run of four or more letters that is not a capital abbreviation, or two short words side by side with a small
 *     one among them ("So you can say", "Go to"), which are English too however short each is;
 *   - what stays is what a Japanese voice reads as Japanese: a single letter (Tシャツ, X線, ビタミンC), a short form
 *     of up to three letters (Web, pH, km), a capital abbreviation of up to five letters (AI, NHK, JAXA, SDGs, G7), a
 *     number with its unit (5km, 500kcal), and every number;
 *   - brackets and quotes left empty, and the commas, colons and dashes that only joined the English, go with it;
 *   - should the line still be too little Japanese for the server, every Latin letter is left out; a line with no
 *     Japanese left, or only one kana left from among English words (a particle being talked about), is not read.
 * A line with no English word is sent exactly as it stands. */
const LATIN = 'A-Za-zＡ-Ｚａ-ｚ';
const ALNUM = `${LATIN}0-9０-９`;
const TOKEN = `[${ALNUM}](?:[${ALNUM}'’&+.\\-/_]*[${ALNUM}+])?`;
const LATIN_PHRASE = new RegExp(`${TOKEN}(?:\\s+${TOKEN})*`, 'gu');
const LATIN_TOKEN = new RegExp(TOKEN, 'gu');
const HAS_LATIN = new RegExp(`[${LATIN}]`, 'u');
const ADDRESS = /(?:https?:\/\/|www\.)[!-~]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gu;
const KANA_OR_KANJI = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/gu;
const CUT = '\uE000';
const JOINERS = '\\s:：;；,，、\\-–—/／&＆+＋|・·';
const OPENERS = '「『（(【［〔〈《“‘';
const CLOSERS_JA = '」』）)】］〕〉》”’';
const escaped = (text) => text.replace(/[\\^$.*+?()[\]{}|/-]/gu, '\\$&');
const EMPTY_PAIR = new RegExp(['「」', '『』', '（）', '()', '【】', '［］', '〔〕', '〈〉', '《》', '“”', '‘’', '""', "''"]
  .map(([a, b]) => `${escaped(a)}[\\s、，,。・:：;；]*${escaped(b)}`).join('|'), 'gu');
const TIDY = [
  [new RegExp(`${CUT}\\s*[.!?]+`, 'gu'), CUT],
  [new RegExp(`\\s*${CUT}\\s*`, 'gu'), CUT],
  [new RegExp(`${CUT}(?:[${JOINERS}]*${CUT})+`, 'gu'), CUT],
  [new RegExp(`[${JOINERS}]+${CUT}(?=$|[${OPENERS}${CLOSERS_JA}。！？!?、，,.])`, 'gu'), CUT],
  [new RegExp(`(^|[${OPENERS}])${CUT}[${JOINERS}]+`, 'gu'), (_, before) => before + CUT],
  [new RegExp(`([:：;；,，、・·/／|])${CUT}[${JOINERS}]+`, 'gu'), (_, before) => before + CUT],
];
const AFTER = [
  [/（\s*（([^（）]*)）\s*）/gu, (_, inner) => `（${inner}）`],
  [/\(\s*\(([^()]*)\)\s*\)/gu, (_, inner) => `(${inner})`],
  [new RegExp(`[、，,]+(?=[${CLOSERS_JA}。！？!?])`, 'gu'), ''],
  [new RegExp(`([${OPENERS}])[、，,。・]+`, 'gu'), (_, opener) => opener],
  [/([、，,])[、，,]+/gu, (_, mark) => mark],
  [/^[\s、，,。・:：;；]+/u, ''],
];
/** A Latin word a Japanese voice says as Japanese: a number, short letters, a capital abbreviation, a number's unit. */
function spokenAsJapanese(token) {
  const plain = token.normalize('NFKC');
  if (/^[0-9][0-9.,]*[A-Za-z]{1,4}$/u.test(plain)) return true;
  return (plain.match(/[A-Za-z]+/gu) || []).every((run) => run.length <= 3 || /^[A-Z]{1,5}s?$/u.test(run));
}
/** Small letters that are no English word on their own: the units (a number may stand before them, or a list of units),
 * and the names a Japanese line writes in small letters beside another word (NHK NEWS web, au PAY). */
const SMALL_NOT_ENGLISH = new Set(['km', 'cm', 'mm', 'nm', 'kg', 'mg', 'ml', 'dl', 'kl', 'cc', 'ha', 'kw', 'hz', 'db', 'kb', 'mb',
  'gb', 'tb', 'bps', 'dpi', 'rpm', 'ppm', 'ppb', 'cal', 'kcal', 'fps', 'px', 'pt', 'web', 'au']);
/** English that is English even alone ("So 昨日は…", "the 森"); in capitals (IT) it is an abbreviation and stays. */
const ALWAYS_ENGLISH = /^(?:the|an|and|or|but|so|if|is|are|was|it|its|we|you|he|she|can|not|yes|oh)$/u;
const smallWord = (token) => {
  const plain = token.normalize('NFKC');
  return /^[a-z]{2,}$/u.test(plain) ? !SMALL_NOT_ENGLISH.has(plain) : /^[A-Za-z]+['’][a-z]+$/u.test(plain);
};
const shortWord = (token) => smallWord(token) || /^[A-Z][a-z]{1,2}$/u.test(token.normalize('NFKC'));
/** Whether a run of Latin tokens is English for all its short words: two words or more, one of them small (or one word that is
 * English even alone). A number and
 * its unit are neither (5 km, 10 cm). */
function shortEnglish(tokens) {
  // B to B, Q and A: capitals joined into one abbreviation
  if (tokens.length === 3 && /^[A-Z][a-z]+[A-Z]$/u.test(tokens.join('').normalize('NFKC')) && tokens[0].length === 1) return false;
  if (tokens.length === 1) return ALWAYS_ENGLISH.test(tokens[0].normalize('NFKC').replace(/^[A-Z](?=[a-z])/u, (c) => c.toLowerCase()));
  const words = tokens.filter((token, at) => /[A-Za-z]/u.test(token.normalize('NFKC')) &&
    !(at > 0 && /^[0-9][0-9.,]*$/u.test(tokens[at - 1].normalize('NFKC')) && !smallWord(token)));
  return words.length > 1 && words.some(smallWord);
}
/** The short English words that only a comma or a stop parts from more of them ("Yes, you can say"; "Oh, no"), as the
 * indexes of `runs` ({ start, end, tokens, cut }). An abbreviation beside them stays (WHO). */
function shortEnglishBeside(raw, runs) {
  const more = [];
  const word = (run) => run.tokens.length === 1 && shortWord(run.tokens[0]);
  for (const [at, run] of runs.entries()) {
    if (run.cut || !word(run)) continue;
    const near = [[runs[at - 1], run], [run, runs[at + 1]]].flatMap(([a, b], side) =>
      a && b && /^[\s,.;:!?'"…-]+$/u.test(raw.slice(a.end, b.start)) ? [side ? b : a] : []);
    if (near.some((other) => other.cut || (word(other) && [run, other].some((one) => smallWord(one.tokens[0]))))) more.push(at);
  }
  return more;
}
/** Where `raw` goes unsaid, as [start, end) ranges. `all` leaves out every Latin word, not only the English ones. */
function unsaid(raw, all) {
  const cuts = [];
  let masked = raw;
  for (const match of raw.matchAll(ADDRESS)) {
    const length = match[0].replace(/[.,;:!?'")\]]+$/u, '').length;
    cuts.push([match.index, match.index + length]);
    masked = masked.slice(0, match.index) + ' '.repeat(length) + masked.slice(match.index + length);
  }
  const runs = [];
  for (const match of masked.matchAll(all ? LATIN_TOKEN : LATIN_PHRASE)) {
    if (!HAS_LATIN.test(match[0])) continue;
    const tokens = match[0].match(LATIN_TOKEN) || [];
    // half of a word with an accent in it (Pokémon GO) is no short English word
    const end = match.index + match[0].length;
    const whole = !/\p{Script=Latin}/u.test((raw[match.index - 1] || '') + (raw[end] || ''));
    runs.push({ start: match.index, end, text: match[0], tokens,
      cut: all || (whole && shortEnglish(tokens)) || !tokens.every((token, at) => spokenAsJapanese(token) ||
        (at > 0 && /^[0-9０-９][0-9０-９.,]*$/u.test(tokens[at - 1]) && SMALL_NOT_ENGLISH.has(token.normalize('NFKC')))) });
  }
  if (!all) for (const at of shortEnglishBeside(masked, runs)) runs[at].cut = true;
  for (const run of runs) {
    if (!run.cut) continue;
    // a number that ends the English and leads straight into a kanji counts with that kanji (KABUTO ONE 4階: the floor stays)
    const counted = /\p{Script=Han}/u.test(raw[run.end] || '') ? run.text.match(/(?<=[^0-9０-９])[0-9０-９]+$/u) : null;
    cuts.push([run.start, run.end - (counted ? counted[0].length : 0)]);
  }
  return cuts.sort((a, b) => a[0] - b[0]);
}
/** `raw` without its cuts, and without what only joined them to the rest. */
function withoutCuts(raw, cuts) {
  let text = '', at = 0;
  for (const [a, b] of cuts) {
    if (a >= at) text += raw.slice(at, a) + CUT;
    at = Math.max(at, b);
  }
  text += raw.slice(at);
  for (const [pattern, to] of TIDY) text = text.replace(pattern, to);
  text = text.replaceAll(CUT, '');
  for (let before = ''; before !== text;) { before = text; text = text.replace(EMPTY_PAIR, ''); }
  for (const [pattern, to] of AFTER) text = text.replace(pattern, to);
  return text;
}
function spokenPlan(text) {
  const raw = String(text ?? '');
  const none = { text: '', cuts: raw ? [[0, raw.length]] : [] };
  let said = '';
  try { said = normaliseSpeechText(raw); } catch { return none; }
  if (!(said.match(KANA_OR_KANJI) || []).length) return none;
  if (!HAS_LATIN.test(said)) return isJapaneseEnough(said) ? { text: said, cuts: [] } : none;
  for (const all of [false, true]) {
    const cuts = unsaid(raw, all);
    said = normaliseSpeechText(cuts.length ? withoutCuts(raw, cuts) : raw);
    const japanese = said.match(KANA_OR_KANJI) || [];
    if (!japanese.length || (cuts.length && japanese.length === 1 && !/\p{Script=Han}/u.test(japanese[0]))) return none;
    if (isJapaneseEnough(said)) return { text: said, cuts };
  }
  return none;
}
/** The words of one line the voice says (the rule above), in canonical form; '' when nothing in it is to be said. */
export function spokenText(text) {
  return spokenPlan(text).text;
}
/** The parts of a line the voice leaves out, as [start, end) offsets into `text` as given: what the read-along light leaves
 * alone. The whole line when nothing in it is said. */
export function unspokenRanges(text) {
  return spokenPlan(text).cuts;
}
/** Text as the sentences the voice says: each sentence by the rule above, and none with nothing in it to say. */
export function spokenSentences(text) {
  return sentencesOf(text).map((sentence) => ({ text: spokenText(sentence.text) })).filter((sentence) => sentence.text);
}

const LEVEL_WAIT_MS = 1500;
/** How long a sentence waits for the host's list of recordings, and for one of its files, before the next place is asked. */
const LIST_WAIT_MS = 1500;
const FILE_WAIT_MS = 4000;
/** How many clips are brought near ahead of a press (ahead, below). */
export const AHEAD_CLIPS = 4;

/** `gapSleep` is the pause between two sentences of a read (the queue's `sleep`); the page gives one that does not wait
 * while it is hidden (modules/reader-pocket.mjs, L1). The one retry after a 503 waits on it too (fix round 1, the
 * review's F2: hidden, the retry goes at once; shown, after 2 s as before). Without it the seam's own `sleep` is both.
 * `after(ms, run)` is the clock of the device store's wait (storeWaitMs); the page gives one that a hidden page's held
 * timers cannot hold (reader-pocket.mjs, pageTimer); it returns a cancel.
 * `level` (modules/voice-level.mjs) brings a clip to the voices' common loudness before its turn comes.
 * `recordings` ({ ready, find, load }: voice-client.mjs, appVoiceEndpoint) are the files this host carries. */
export function createVoiceSeam({ client, player, recorded = null, store = null, storeWaitMs = 250, quiet = () => {},
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), gapSleep = null, now = () => Date.now(),
  after = (ms, run) => { const timer = setTimeout(run, ms); return () => clearTimeout(timer); },
  online = () => globalThis.navigator?.onLine !== false, onStatus = () => {}, level = null, recordings = null } = {}) {
  if (!client || !player) throw new TypeError('the seam needs a client and a player');
  const cache = new Map();   // `${voiceKey}|${text}` → clip, most recent last (this page's own; the device store is below)
  let session = null;        // the one read that may sound
  let last = { source: 'none', reason: null, at: 0 };   // the last sentence that was spoken
  let silent = null;         // { reason, at }: why the last read ended without a voice; cleared by the next spoken sentence
  // the 15 s wait after a request that ran out of time or lost the connection keeps its cause's name (L1 fix round 2, the
  // re-check's F3); neither is shown as blocked. It holds back only what would start by itself: his press ends it and
  // asks, and a press that fails again starts it again from that failure (the ruling's rule 8, 2026-11-14). The minute's
  // wait is the one a line names, and a press does not end it. A refusal for money holds nothing back (note, below).
  let blockedUntil = { 'request-rate-limit': 0, 'network-failed': 0, 'voice-timeout': 0 };
  const WAITS = new Set(['network-failed', 'voice-timeout']);
  const endWaits = () => { for (const wait of WAITS) blockedUntil[wait] = 0; };
  let off = null;            // 'not-in-release' for this page (a host with no voice route)
  let pairAgain = false;
  let budget = null;
  let limits = null;         // { dayCapCents?, capCents? } a refusal named in its own words
  let playing = null;        // the clip the player is on
  // The manual QA client is accepted only while the whole capability still resolves and names this exact client.
  const manualCapability = () => {
    const found = resolveManualPassage(globalThis);
    return found && found.client === client ? found : null;
  };

  const blocked = () => {
    if (off) return off;
    const at = now();
    for (const [code, until] of Object.entries(blockedUntil)) if (until > at) return WAITS.has(code) ? null : code;
    return null;
  };
  const status = () => ({
    configured: !!client.configured(),
    paired: !!client.paired(),
    // a 401 the seam saw, or one the client saw on a request nobody waited for (the combine's I13)
    pairAgain: (pairAgain || !!client.ended?.()) && !client.paired(),
    installation: client.scope()?.installation || null,
    durable: typeof client.durable === 'function' ? !!client.durable() : true,
    blocked: blocked(),
    last: { ...last },
    silent: silent ? { ...silent } : null,
    budget: budget ? { ...budget } : null,
    limits: limits ? { ...limits } : null,
  });
  const tell = () => { try { onStatus(status()); } catch { /* a listener's own fault */ } };
  // A wait Settings shows (the minute's, the day's) tells the listeners once when it ends, so a Settings left open shows
  // the state as it is (the first review's C2). One timer per wait on the page's clock (`after`), moved when the wait is
  // replaced and cleared when the pairing changes; no polling.
  const waitTimers = {};
  function endsLater(code) {
    waitTimers[code]?.();
    const fire = () => {
      const left = blockedUntil[code] - now();
      if (left > 0) { waitTimers[code] = after(left, fire); return; }
      waitTimers[code] = null;
      tell();
    };
    waitTimers[code] = after(Math.max(0, blockedUntil[code] - now()), fire);
  }
  const clearWaitTimers = () => { for (const code of Object.keys(waitTimers)) { waitTimers[code]?.(); waitTimers[code] = null; } };

  /** Why the server is not asked right now, or null when it may be. `press`: his press, which the short wait does not hold. */
  function serverSkips(voiceKey, press = false) {
    // The opted-in manual QA client is unpaired by design. It may only be asked from a deliberate press, so it never
    // claims a kept voice as a pairing, and automatic reads refuse it before reaching here.
    if (manualCapability()) {
      if (!isVoiceKey(voiceKey)) return 'not-speakable';
      if (off) return off;
      const at = now();
      for (const [code, until] of Object.entries(blockedUntil)) if (until > at && !(press && WAITS.has(code))) return code;
      if (!online()) return 'offline';
      return null;
    }
    if (!client.configured() || !client.paired()) return 'not-paired';
    if (!isVoiceKey(voiceKey)) return 'not-speakable';
    if (off) return off;
    const at = now();
    for (const [code, until] of Object.entries(blockedUntil)) if (until > at && !(press && WAITS.has(code))) return code;
    if (!online()) return 'offline';
    return null;
  }
  /** What a refusal means for the sentences after it. A refusal for money belongs to the press it answered and to
   * nothing after it (M18, the owner, 2026-12-19: no voice spending ceiling): the read it ended says why, and the next press
   * asks the server again. The page never keeps a day's or a total's ceiling of its own. */
  function note(code) {
    const at = now();
    if (code === 'authentication-required') pairAgain = true;
    else if (code === 'not-in-release') off = code;
    else if (code === 'day-budget' || code === 'budget-exhausted') {
      // the line that says so names the server's own ceiling: its figures are read (free) when it refuses
      void refreshBudget();
    }
    else if (code === 'request-rate-limit') { blockedUntil['request-rate-limit'] = at + 60000; endsLater(code); }
    else if (WAITS.has(code)) {
      // the last cause names the wait
      for (const wait of WAITS) blockedUntil[wait] = 0;
      blockedUntil[code] = at + 15000;
    }
  }
  const remember = (key, clip) => {
    cache.delete(key);
    cache.set(key, clip);
    while (cache.size > CACHE_CLIPS) cache.delete(cache.keys().next().value);
  };
  /* A host that makes nothing new for now (no credit, or no key: voice-client.mjs, makesNew) still says all it has: its
   * recordings and every clip it keeps. What it said it has not is remembered here, so pressing again asks nobody. */
  const makesNew = () => client.makesNew?.() !== false;
  const missing = new Set();   // `${voiceKey}|${text}`
  // the texts the voice's maker refused on this page: not asked for again
  const refusedTexts = new Set();   // `${voiceKey}|${text}`
  const abortError = () => { const error = new Error('aborted'); error.name = 'AbortError'; return error; };
  const aborted = (signal) => { if (signal?.aborted) throw abortError(); };
  /** No voice for this sentence: the read ends, and `code` is the reason the screen will give. */
  const silence = (code) => Object.assign(new Error(code), { code });
  /** A store's fault is never the read's: what it throws is swallowed. */
  const quietly = (work) => { try { const out = work(); if (out && typeof out.catch === 'function') out.catch(() => {}); } catch { /* the store's own */ } };

  // Bypass slow storage only while its overdue reads are actually outstanding. Several
  // prefetches can expire together. A late answer reopens storage but cannot restart sound.
  const stalled = new Set();
  const storeOn = () => !!store && !stalled.size;
  async function keptClip(key, signal, article = false) {
    const near = cache.get(key);
    if (near) { remember(key, near); if (storeOn()) quietly(() => store.touch?.(key)); return near; }
    if (!store) return null;
    const peeked = typeof store.peek === 'function' ? store.peek(key) : null;
    if (peeked?.bytes instanceof Uint8Array && peeked.bytes.length) {
      const kept = { bytes: peeked.bytes, contentType: peeked.contentType || 'audio/mpeg', voiceId: peeked.voiceId ?? null, inputKey: null, source: 'server', kept: true, key };
      remember(key, kept);
      return kept;
    }
    // A pressed article may already be on device. Allow a cold index or an indexed clip
    // time to load. A timeout is not permission to remake an existing recording.
    let indexed = false, opening = false;
    if (article) {
      try { indexed = store.has?.(key) === true; opening = store.isReady?.() === false; } catch { /* optional hints */ }
    }
    if (!storeOn()) {
      if (indexed || opening) throw silence('voice-timeout');
      return null;
    }
    aborted(signal);
    const timeout = {};
    const read = Promise.resolve().then(() => { aborted(signal); return store.get(key); });
    let cancel, leave, clip, failed = false;
    try {
      clip = await Promise.race([read, new Promise((resolve) => {
        leave = () => resolve(null);
        signal?.addEventListener('abort', leave, { once: true });
        cancel = after(indexed || opening ? Math.max(1500, storeWaitMs) : storeWaitMs, () => resolve(timeout));
      })]);
    } catch { failed = true; } finally {
      cancel?.();
      signal?.removeEventListener('abort', leave);
    }
    aborted(signal);
    if (clip === timeout) {
      stalled.add(read);
      const clear = () => stalled.delete(read);
      read.then(clear, clear);
      if (indexed || opening) throw silence('voice-timeout');
      return null;
    }
    if (!(clip?.bytes instanceof Uint8Array) || !clip.bytes.length) {
      // An opening index can now identify the row even when its byte read failed.
      if (opening) {
        try { indexed ||= store.has?.(key) === true; } catch { /* optional hint */ }
        if (failed && !indexed) throw silence('voice-timeout');
      }
      if (indexed) throw silence('recording-missing');
      return null;
    }
    const kept = { bytes: clip.bytes, contentType: clip.contentType || 'audio/mpeg', voiceId: clip.voiceId ?? null, inputKey: null, source: 'server', kept: true, key };
    remember(key, kept);
    return kept;
  }

  /* The host's own recordings (voice-client.mjs, createRecordings). They cost nothing and nobody is asked to speak, so they
   * come first. A talk's lines (conv:) are kept with the talk under their own names and never come from here. */
  const within = (work, ms) => new Promise((resolve) => {
    const cancel = after(ms, () => resolve(null));
    const end = (value) => { cancel?.(); resolve(value ?? null); };
    Promise.resolve(work).then(end, () => end(null));
  });
  /** The file that says exactly this, or null. `single`: nothing else is said with it. */
  function fileOf(text, reading, voiceKey, single) {
    if (!recordings || !text || !isVoiceKey(voiceKey) || voiceKey.startsWith('conv:') || manualCapability()) return null;
    try { return recordings.find({ text, reading, voiceKey, single, any: !client.configured(), lone: !makesNew() }); } catch { return null; }
  }
  const arriving = new Map();   // the files on their way: each is fetched once, whoever waits for it
  async function bring(file) {
    const kept = await keptClip(file.key).catch(() => null);
    if (kept) return kept;
    const { bytes, contentType, voiceId } = await recordings.load(file);
    const clip = { bytes, contentType, voiceId, inputKey: null, source: 'server', key: file.key };
    remember(file.key, clip);
    if (storeOn()) quietly(() => store.put(file.key, clip));
    return clip;
  }
  /** The recording of exactly these words, or null: none, or its file cannot be had now. */
  async function recording(text, reading, voiceKey, single) {
    if (!recordings || manualCapability()) return null;
    if (recordings.edition === null) await within(recordings.ready(), LIST_WAIT_MS);
    const file = fileOf(text, reading, voiceKey, single);
    if (!file) return null;
    const near = cache.get(file.key);
    if (near) { remember(file.key, near); return near; }
    if (!arriving.has(file.key)) {
      const coming = bring(file);
      arriving.set(file.key, coming);
      const landed = () => arriving.delete(file.key);
      coming.then(landed, landed);
    }
    return within(arriving.get(file.key), FILE_WAIT_MS);
  }

  async function fromServer(text, voiceKey, signal, onAudio = null, cacheOnly = false, reading = '') {
    const key = `${voiceKey}|${text}`;
    const kept = cache.get(key);
    if (kept) return kept;
    const manual = !!manualCapability();
    // Fail fast on 503 voice-unavailable: no 2 s blind sleep and no automatic regeneration.
    // The UI immediately offers a plain-language retry on tap (matching Nihongo Study).
    const clip = await client.speak({ text, voiceKey, signal, ...(cacheOnly ? { cacheOnly: true } : {}), ...(onAudio ? { onAudio } : {}), ...(reading && !manual ? { reading } : {}) });
    // Eligibility that changed while the request travelled is refused, never played.
    if (manual && !manualCapability()) throw silence('not-paired');
    const served = { ...clip, source: 'server', key };
    remember(key, served);
    // only a successful audio answer reaches here (the client throws every error): it is kept on the device
    if (storeOn()) quietly(() => store.put(key, served));
    return served;
  }
  async function splitFurther(text, voiceKey, signal, cacheOnly = false) {
    const half = Math.max(1, Math.ceil([...text].length / 2));
    const pieces = splitSentences(text, { max: Math.min(200, half) });
    if (pieces.length < 2) throw silence('speech-input-too-large');
    const parts = [];
    for (const [index, piece] of pieces.entries()) {
      aborted(signal);
      // a split may leave punctuation beyond its size cut: the piece before it keeps the source's exact spelling
      const start = index === 0 ? 0 : piece.start;
      const end = index + 1 < pieces.length ? pieces[index + 1].start : text.length;
      parts.push(await fromServer(text.slice(start, end), voiceKey, signal, null, cacheOnly));
    }
    return { parts, source: 'server' };
  }
  async function serverClip(text, voiceKey, signal, manualOnly = false, onAudio = null, cacheOnly = false, reading = '') {
    try {
      return await fromServer(text, voiceKey, signal, onAudio, cacheOnly, reading);
    } catch (error) {
      // manual QA is one request for this sentence: a typed refusal is final, never split or retried. An ordinary
      // 413 splits again, each piece with the same permission: a read-only lookup never turns into a synthesis.
      if (error?.code !== 'speech-input-too-large' || manualOnly || !!manualCapability()) throw error;
      return splitFurther(text, voiceKey, signal, cacheOnly);
    }
  }

  /* A sentence on its way to the server is one request, whoever asks for it while it travels (the re-check's R1, fr2).
   * Each asker waits for it, leaves it (its read stopped: a request nobody waits for and nobody kept is aborted, as
   * before) or gives it up (its read was cut by a selection's own time limit: the request runs on, and its clip is kept so
   * the next ask plays at once, the review's K3). Asking again while it travels joins it: never a second request.
   * A request its only asker gave up on belongs to nobody: however it ends, nothing is recorded against the server,
   * nothing is told and nothing else is paused. While anyone waits, its end is theirs, as it always was: a refusal is
   * recorded once and each asker's read ends with it. One end is not the joiner's: the time a request ran out of, or the
   * connection it lost, was its sender's; when the sender no longer waits, whoever joined it asks once on its own, now
   * that the first is over, and that request's end is theirs (otherwise a selection's lost request ends the read that
   * reached its sentence: John, 2026-11-11, only pause stops a read). */
  const flights = new Map();   // transport key → { key, transport, askers, sender, kept, stop }
  const ON_THE_WAY = new Set(['voice-timeout', 'network-failed']);
  // A cache-only lookup and a pressed request are different authorizations even for the same sentence: they travel
  // separately. The stored clip keeps its stable key (`${voiceKey}|${text}`); only the in-flight map is split.
  const transportOf = (key, cacheOnly) => `${cacheOnly ? 'cache' : 'regular'}|${key}`;
  function launch(key, text, voiceKey, manualOnly = false, cacheOnly = false, reading = '') {
    const flight = { key, transport: transportOf(key, cacheOnly), cacheOnly, askers: new Set(), sender: null, kept: false,
      stop: new AbortController() };
    flights.set(flight.transport, flight);
    const answer = serverClip(text, voiceKey, flight.stop.signal, manualOnly,
      manualOnly && player.live === true ? (heard) => early(flight, heard, answer) : null, cacheOnly, reading);
    answer.then(
      (clip) => land(flight, { clip }),
      (error) => land(flight, error?.name === 'AbortError' ? { aborted: true }
        : { code: typeof error?.code === 'string' ? error.code : 'speak-failed', figures: error?.figures }));
    return flight;
  }
  /** The recording has begun to arrive. Whoever asked for it may start it now; anyone who joined waits for the whole.
   * From here on the request runs to its end whoever leaves: it is already being made, and only the whole is kept. */
  function early(flight, { stream, contentType, voiceId }, whole) {
    const first = flight.sender;
    if (!flight.askers.delete(first)) { stream.cancel().catch(() => {}); return; }
    flight.kept = true;
    first.resolve({ clip: { stream, whole, contentType, voiceId, inputKey: null, source: 'server', key: flight.key } });
  }
  function join(flight, signal, owner) {
    return new Promise((resolve, reject) => {
      const asker = { resolve };
      flight.sender ||= asker;
      flight.askers.add(asker);
      const leave = () => {
        if (!flight.askers.delete(asker)) return;
        if (owner.keep) flight.kept = true;
        else if (!flight.askers.size && !flight.kept) {
          if (flights.get(flight.transport) === flight) flights.delete(flight.transport);
          flight.stop.abort();
        }
        reject(abortError());
      };
      if (signal?.aborted) leave(); else signal?.addEventListener('abort', leave, { once: true });
    });
  }
  function land(flight, outcome) {
    if (flights.get(flight.transport) === flight) flights.delete(flight.transport);
    const waiting = [...flight.askers];
    flight.askers.clear();
    if (outcome.clip || !waiting.length) { for (const asker of waiting) asker.resolve(outcome); return; }
    if (outcome.aborted || (ON_THE_WAY.has(outcome.code) && !waiting.includes(flight.sender))) {
      for (const asker of waiting) asker.resolve({ again: true, code: outcome.code });
      return;
    }
    // a ceiling the refusal names in its own words is kept beside the budget (the server's figure, never Bunki's)
    const figures = outcome.figures && typeof outcome.figures === 'object' ? outcome.figures : {};
    for (const name of ['dayCapCents', 'capCents']) if (Number.isSafeInteger(figures[name])) limits = { ...(limits || {}), [name]: figures[name] };
    note(outcome.code);
    tell();
    for (const asker of waiting) asker.resolve(outcome);
  }

  /** Under what a word's clip was kept while it was still asked for in kana; null where no reading goes with the text. */
  const keyOfKana = (voiceKey, reading) => { const kana = reading ? spokenText(reading) : ''; return kana ? `${voiceKey}|${kana}` : null; };
  /** The clip for one sentence: its recording, a clip this device has kept, or the server's; otherwise the read ends with the
   * reason. */
  async function clipFor(sentence, voiceKey, signal, owner) {
    if (sentence.recorded && typeof recorded === 'function') return { recorded: sentence.recorded, source: 'recorded' };
    // a manual capability that went away mid-read stops the read before it asks or plays anything more
    if (owner.manual && !manualCapability()) throw silence('not-paired');
    // only the sentence's Japanese is asked for (spokenText); a line with none (a line of Latin letters in an article) is
    // passed over, never sent
    const text = typeof sentence.text === 'string' ? spokenText(sentence.text) : '';
    if (!text) return { skip: true, source: 'none', reason: 'not-japanese' };
    const file = await recording(text, sentence.reading, voiceKey, owner.single);
    aborted(signal);
    if (file) return file;
    const key = `${voiceKey}|${text}`;
    // a clip this device has kept plays at once, with no request, online or offline (B3): this page's memory, then the store
    const kept = await keptClip(key, signal, owner.press && !owner.manual && isVoiceKey(voiceKey) && voiceKey.startsWith('article:'));
    if (kept) return kept;
    // A word is asked for as it is written, with its kana beside it (voice-readings.mjs). Where that sound is not to be had,
    // the one this device holds under the kana is heard: a clip of before, or one of the star sky's own recordings.
    const orKana = async (why) => {
      const earlier = keyOfKana(voiceKey, sentence.reading);
      const clip = earlier ? await keptClip(earlier, signal) : null;
      if (clip) return clip;
      if (why === 'sentence-refused') {
        refusedTexts.add(key);
        owner.leftOut = (owner.leftOut || 0) + 1;
        if (!owner.single && !owner.reader && (owner.voiced || owner.leftOut < 3)) return { skip: true, source: 'none', reason: why };
      }
      if (why === 'no-recording') {
        missing.add(key);
        // a card or an example says what is recorded of it and passes over the rest; a text that is read through stops here
        if (voiceKey.startsWith('word:') || voiceKey.startsWith('card:')) { owner.unrecorded = true; return { skip: true, source: 'none', reason: why }; }
      }
      throw silence(why);
    };
    // Stop before the remote-cache path, including when an identical request is already in flight.
    if (owner.keptOnly) return orKana('recording-missing');
    if (!makesNew() && missing.has(key)) return orKana('no-recording');
    if (refusedTexts.has(key)) return orKana('sentence-refused');
    // A read that no press authorized may only look; a pressed read uses the regular route it always had.
    const cacheOnly = owner.cacheOnly !== false;
    for (;;) {
      aborted(signal);
      // a read that has ended at a sentence it held (`due`, in read) asks nothing more: what its queue asked for in that
      // same turn is given up here, before it leaves, as the queue's own abort did when the sentence had failed at once
      if (owner.over) throw abortError();
      if (owner.reader && !owner.reader.current()) throw silence('not-paired');
      // a sentence this page already holds never needs the server: a block on the server (a refusal of another turn a
      // moment ago, the minute's limit) does not silence it (the review's B3: a refusal belongs to the turn refused)
      const near = cache.get(key);
      if (near) return near;
      const why = serverSkips(voiceKey);
      if (why) return orKana(why);
      const transport = transportOf(key, cacheOnly);
      const answer = await join(flights.get(transport) || launch(key, text, voiceKey, owner.manual, cacheOnly, sentence.reading), signal, owner);
      if (owner.manual && !manualCapability()) throw silence('not-paired');
      if (answer.clip) return answer.clip;
      if (!answer.again) return orKana(answer.code);
      if (owner.reader) throw silence(answer.code || 'speak-failed');
    }
  }

  /** A recording that began to arrive for a read that has gone: its sound is let go, its whole is still kept. */
  const unheard = (clip) => { if (clip?.stream && !clip.stream.locked) clip.stream.cancel().catch(() => {}); };

  /** One slot for the pressed manual Reader. A playing event can fill it early, but only the queue takes it,
   * after the usual gap. Keep the controller until the answer is taken, including while the queue waits for it. */
  function readerContinuation(owner, reader, sentences, voiceKey) {
    let pending = null, unwatch = null;
    const current = () => session === owner && !owner.ended && reader.current();
    function request(index) {
      const controller = new AbortController();
      const result = clipFor(sentences[index], voiceKey, controller.signal, owner).then(
        (clip) => ({ clip }), (error) => ({ error }));
      return { index, controller, result };
    }
    function watch() {
      const index = owner.queue.index;
      if (index + 1 >= sentences.length) return;
      const remove = reader.watch(index, () => {
        if (unwatch !== remove || owner.queue.index !== index || owner.queue.state !== 'playing') return;
        remove();
        unwatch = null;
        if (!current()) { owner.queue.stop(); return; }
        pending = request(index + 1);
      });
      unwatch = remove;
      return () => {
        if (unwatch === remove) { remove?.(); unwatch = null; }
        if (pending?.index === index + 1 && !current()) pending.controller.abort();
      };
    }
    function retire() {
      unwatch?.();
      unwatch = null;
      pending?.controller.abort();
      pending?.result.then(({ clip }) => unheard(clip));
      pending = null;
    }
    async function take(_, index, signal) {
      if (!current() || (pending && pending.index !== index)) { retire(); throw silence('not-paired'); }
      const entry = pending ||= request(index);
      const cancel = () => entry.controller.abort();
      signal.addEventListener('abort', cancel, { once: true });
      try {
        const { clip, error } = await entry.result;
        if (entry.controller.signal.aborted || !current()) unheard(clip);
        aborted(entry.controller.signal);
        if (error) throw error;
        if (!current()) throw silence('not-paired');
        return clip;
      } finally {
        signal.removeEventListener('abort', cancel);
        if (pending === entry) pending = null;
      }
    }
    return { current, watch, take, retire, loading: () => pending?.index === owner.queue.index };
  }

  /** The loudness step has LEVEL_WAIT_MS: a clip whose decoder has not answered by then plays as it came. */
  const levelInTime = (clip) => new Promise((resolve) => {
    const cancel = after(LEVEL_WAIT_MS, resolve);
    Promise.resolve(level.prepare(clip)).catch(() => {}).then(() => { cancel?.(); resolve(); });
  });
  /** A fetched clip, or each part of a split sentence, at the common loudness. A recording that is still arriving and the
   * app's own recordings play as they are. */
  const levelled = (fetchClip) => (!level ? fetchClip : async (sentence, index, signal) => {
    const clip = await fetchClip(sentence, index, signal);
    await Promise.all((clip?.parts || [clip]).map((part) => (part?.bytes ? levelInTime(part) : null)));
    aborted(signal);
    return clip;
  });
  const said = (clip) => {
    last = { source: clip.source || 'none', reason: null, at: now() };
    silent = null;
    tell();
  };
  /** Another lane stopped the recording this read was on (the app's own stop): the read ends with it, so it never
   * stands "playing" with nothing to hear. */
  const endedFromOutside = (owner) => { Promise.resolve().then(() => { if (!owner.ended) owner.queue.stop(); }); };
  /** The whole of a recording that was heard as it arrived. One that never became whole is a lost connection. */
  const wholeOf = (clip) => clip.whole.catch((error) => {
    throw Object.assign(new Error('network-failed'), { code: error?.code || 'network-failed', interrupted: true });
  });
  async function playOne(clip, rate, owner) {
    // A synchronous observer can retire the queue just before media dispatch. A split
    // sentence can also finish a part in the same turn as Stop. Neither may own audio.
    if (session !== owner || owner.ended || owner.over) { unheard(clip); return 'stopped'; }
    owner.passed = clip.skip === true && (clip.reason === 'no-recording' || clip.reason === 'sentence-refused');
    if (clip.skip) return 'ended';
    owner.voiced = true;
    const turn = owner.turn = {};
    owner.held = false;
    owner.lost = null;
    playing = clip;
    said(clip);
    if (owner.turn !== turn || session !== owner) { unheard(clip); return 'stopped'; }
    // the read learns where this sentence comes from as it starts (onSentence comes first and does not know yet)
    try { owner.onSource?.(clip.source || 'none', null); } catch { /* a listener's own fault */ }
    if (owner.turn !== turn || session !== owner) { unheard(clip); return 'stopped'; }
    if (clip.recorded) {
      const stops = owner.recordedStops;
      const outcome = await recorded(clip.recorded.src, rate);
      if (outcome === true) return 'ended';
      // paused by nobody in this app (a call, another app, the lock screen), or a start the browser would not allow (a
      // locked phone may refuse a new element: fix round 1, as for a server clip): the read holds at this sentence and
      // says it again on play; nothing takes it up by itself (L1, John: only pause stops a read, and a pause is a pause)
      if (outcome === 'paused') { owner.queue.pause(); return 'stopped'; }
      if (outcome === null) { if (owner.recordedStops === stops) endedFromOutside(owner); return 'stopped'; }
      throw new Error('audio-error');
    }
    let unwatch;
    try {
      if (owner.reader && !owner.reader.current()) { owner.queue.stop(); return 'stopped'; }
      // a live recording is heard once as it arrives; saying the sentence again waits for the whole one, and nothing
      // sounds late: a stop, a jump or another read ends that wait, a pause holds it until he plays on (composite, below)
      if (clip.stream?.locked) {
        const whole = await wholeOf(clip);
        if (level) await levelInTime(whole);
        while (owner.held && owner.turn === turn) await new Promise((resolve) => { owner.letGo = resolve; });
        if (owner.turn !== turn) return 'stopped';
        if (owner.reader && !owner.reader.current()) { owner.queue.stop(); return 'stopped'; }
        playing = clip = whole;
      }
      // The shared queue has three reader speeds. Bridge's single slower repeat belongs only to Speak.
      const pending = player.play(clip, owner.bridgeRepeat ? 0.85 : rate);
      unwatch = owner.reader?.watch();
      const outcome = await pending;
      // its end counts only once all of it is here: a clean end whose whole was refused goes no further
      if (outcome === 'ended' && clip.whole) clip = await wholeOf(clip);
      if (outcome === 'ended' && owner.roomClips && !owner.ended) {
        const { key, bytes, contentType, voiceId } = clip;
        owner.roomClips.push({ key, bytes, contentType, voiceId });
      }
      return outcome;
    } catch (error) {
      if (error?.name === 'AbortError') {
        if (owner.reader) throw error;
        return 'stopped';
      }
      // a clip the player could not play (a media error, or WebKit's play() refusing its source) is kept no longer, in this
      // page or on the device: the next ask goes to the server again (the combine's review). A play the browser does not
      // allow yet (no tap: NotAllowedError) is not the clip's fault, and it stays. The read ends; its reason is the
      // queue's 'decode', whose line says the clip could not play (voice-layer.mjs), not that the server could not say it.
      // (During the article's read a NotAllowedError never comes here: the page's player makes it a pause, L1.)
      // nobody waits for a live recording's request any more when it breaks off: the loss is told here, as the sound stops
      // (the queue names every failed play 'decode': `lost` keeps the true name for the read's end)
      if (error?.interrupted) {
        // (one that fails after the read went elsewhere is nobody's reason any more)
        if (owner.turn === turn) { owner.lost = error.code || 'network-failed'; note(owner.lost); tell(); }
      } else if (error?.name !== 'NotAllowedError' && clip.key && !clip.saved) forget(clip);
      throw error;
    } finally { unwatch?.(); }
  }
  /** A clip that would not play leaves this page's memory and the device's store. */
  function forget(clip) {
    // what is kept of a live recording is its whole: that is what has to go, as soon as it is there
    if (clip.whole) { clip.whole.then(forget, () => {}); return; }
    if (cache.get(clip.key) === clip) cache.delete(clip.key);
    if (store) quietly(() => store.drop?.(clip.key));
  }
  /** The player the queue drives: one clip may be a recorded file, a server clip, or the parts of a split sentence. */
  const composite = (owner) => ({
    async play(clip, rate) {
      if (!clip.parts) return playOne(clip, rate, owner);
      for (const part of clip.parts) {
        const outcome = await playOne(part, owner.queue.rate, owner);
        if (outcome !== 'ended') return outcome;
      }
      return 'ended';
    },
    // a recorded clip cannot be held mid-word: a pause ends it and resume says the sentence again
    pause() {
      if (playing?.recorded) { owner.recordedStops += 1; owner.stopRecorded?.(); }
      else { owner.held = true; player.pause?.(); }
    },
    resume() { owner.held = false; owner.letGo?.(); if (playing && !playing.recorded) player.resume?.(); },
    stop() { owner.turn = null; owner.letGo?.(); owner.recordedStops += 1; owner.stopRecorded?.(); player.stop?.(); playing = null; },
    setRate(rate) { player.setRate?.(rate); owner.rateRecorded?.(rate); },
  });

  /** Read sentences aloud. `sentences` is [{ text, reading?, recorded? }] (a word's reading goes with the request); one read at a time: this one ends whatever was speaking.
   * `onSentence(index)` says which sentence starts; `onSource(source)` then says where it comes from ('recorded' or
   * 'server'). A read that cannot be voiced ends with onState('error', reason). Returns the read's own controls.
   * `press`: the read is his press (a tap on a voice control, the Listen button beside a selection, play on the bar or the lock screen),
   * which ends the short wait after a lost connection or a slow answer and asks; a read that starts by itself does not.
   * Without `press` the server is only asked for its read-only cache; such a read never synthesizes. */
  function read({ sentences, voiceKey, from = 0, rate = 1, prefetch = 2, gapMs = 260, onSentence = () => {}, onState = () => {},
    onSource = null, stopRecorded = null, rateRecorded = null, press = false, keptOnly = false, room = false, saved = undefined, manualReader = null } = {}) {
    const manual = !!manualCapability();
    const localOnly = saved !== undefined ||
      (typeof recorded === 'function' && Array.isArray(sentences) && sentences.length > 0 && sentences.every((one) => one.recorded));
    // A manual QA read is always his deliberate press. Automatic reads abstain before they stop anything; a saved or
    // recorded read is local playback, never a provider request, and keeps working as it did.
    if ((manual && press !== true && !localOnly) || (manualReader && !manual)) {
      try { onState('error', 'not-paired'); } catch { /* a listener's own fault */ }
      return { pause() {}, resume() {}, stop() {}, cut() {}, jump() {}, setRate() {},
        state: 'error', index: 0, rate, ended: true, roomAudio: null };
    }
    stop();
    try { quiet(); } catch { /* another lane's fault */ }
    // the queue gives up a sentence still on its way when the read ends (`keep`: after cut(), see join above)
    const owner = { queue: null, stopRecorded, rateRecorded, onSource, ended: false, over: false, recordedStops: 0, keep: false,
      manual, keptOnly: keptOnly === true, press: press === true, cacheOnly: press !== true, single: sentences?.length === 1 };
    if (manualReader && manual && press === true && !localOnly && !room)
      owner.reader = readerContinuation(owner, manualReader, sentences, voiceKey);
    let restart = false;
    const conversation = room && isVoiceKey(voiceKey) && voiceKey.startsWith('conv:');
    if (conversation) {
      owner.roomClips = [];
      owner.bridgeRepeat = rate === 0.85;
    }
    // A saved read is local only. Validate every sentence before playing any of them. Old unbound
    // WAVs and clips from another voice roster, conversation or line cannot enter the player.
    const bound = (clips) => conversation && Array.isArray(clips) && clips.length === sentences.length &&
      sentences.every(({ text }, i) => !!spokenText(text) && clips[i]?.key === `${voiceKey}|${spokenText(text)}` &&
        clips[i].bytes instanceof Uint8Array && clips[i].bytes.length > 0 && /^audio\/[a-z0-9.+-]+(?:;|$)/iu.test(clips[i].contentType));
    /* A sentence of this read that met the short wait (its own request lost the connection or ran out of time, or the
     * wait held it back) before the read came to it is held, not failed at once (the re-review's F1, rule 8). When the
     * read comes to it with no press since, it ends there with that cause, as before; his play on the paused read
     * (resume with `press`) ends the wait and asks for it again, so the read goes on. */
    const held = new Map(); // index → { error, sentence, signal, resolve, reject }
    const fetchOne = (sentence, index, signal) => clipFor(sentence, voiceKey, signal, owner).catch((error) => {
      const q = owner.queue;
      // Only a deliberate Resume can revisit an offline miss in the existing
      // article window. Reconnection alone never asks for a recording.
      const offlineAhead = error?.code === 'offline' && owner.press && !manual && !room &&
        isVoiceKey(voiceKey) && voiceKey.startsWith('article:') && index > q.index;
      if ((!offlineAhead && !WAITS.has(error?.code)) || signal.aborted ||
          (q.state === 'loading' && q.index === index)) throw error;
      return new Promise((resolve, reject) => {
        const entry = { error, sentence, signal, resolve, reject };
        held.set(index, entry);
        signal.addEventListener('abort', () => { if (held.get(index) === entry) held.delete(index); reject(abortError()); }, { once: true });
      });
    });
    /** A state of the read, told to its caller. An end is kept: the read is over, the seam is free, and why it was silent. */
    const told = (state, code) => {
      if (state === 'paused' && owner.reader) {
        // The queue retains even a cancelled fetch on pause. Only a new press can restart that sentence.
        restart = owner.reader.loading();
        owner.reader.retire();
      }
      if (['done', 'stopped', 'error'].includes(state)) {
        owner.reader?.retire();
        owner.ended = true;
        if (session === owner) session = null;
      }
      // a pairing the server ended is named so as the tap happens, and reads so afterwards ("pair again", not "not
      // paired": the amendment of 2026-11-14), wherever the tap is shown
      if (state === 'done' && owner.unrecorded) { if (owner.voiced) code = 'no-recording'; else { state = 'error'; code = 'no-recording'; } }
      else if (state === 'done' && owner.leftOut) { if (owner.voiced) code = 'sentence-left-out'; else { state = 'error'; code = 'sentence-refused'; } }
      if (state === 'error') { silent = { reason: code === 'not-paired' && status().pairAgain ? 'authentication-required' : code || 'speak-failed', at: now() }; tell(); }
      onState(state, code);
    };
    /** The read has come to a held sentence with no press since: it ends there, now, with that cause (true), exactly as
     * it did when the sentence had failed at once: no sentence is lit and the end is told before this returns (the
     * follow-up review's M1). The queue learns it through the sentence's own promise and ends a few microtasks later;
     * until then it is not paused, stopped or cut again (the controls below), what it asks is not sent (clipFor) and
     * what it says is not passed on (it would be this same end, a second time). */
    const due = () => {
      const q = owner.queue, entry = held.get(q.index);
      if (!entry || q.state !== 'loading') return false;
      held.delete(q.index);
      owner.over = true;
      entry.reject(entry.error);
      onSentence(-1);
      told('error', entry.error.code);
      return true;
    };
    /** His press on the paused read: the short wait ends, and the sentences it held back are asked again. */
    const askAgain = () => {
      endWaits();
      for (const [index, entry] of [...held]) {
        if (index < owner.queue.index) continue;
        if (entry.error.code === 'offline' && index > owner.queue.index + prefetch) continue;
        held.delete(index);
        fetchOne(entry.sentence, index, entry.signal).then(entry.resolve, entry.reject);
      }
    };
    const queue = createSpeechQueue({
      // The manual Reader takes its one result directly. A refusal never enters held or askAgain.
      fetchClip: levelled(saved === undefined ? (owner.reader?.take || fetchOne) : (_, index) => {
        const { key, bytes, contentType, voiceId } = saved.clips[index];
        return { key, bytes, contentType, voiceId, source: 'server', saved: true };
      }),
      player: composite(owner),
      // End must be able to retire an unsent second sentence while the first is pending.
      // (a sentence passed over for want of a recording leaves no pause after it)
      prefetch: manual || conversation ? 0 : prefetch, gapMs, sleep: (ms) => (owner.passed ? Promise.resolve() : (gapSleep || sleep)(ms)),
      onSentence: (index) => { if (!owner.over && (session === owner || index < 0)) onSentence(index); },
      onState: (state, code) => {
        // the queue ending after its read ended at a held sentence: that end was told then (`due`)
        if (owner.over) return;
        // come to a held sentence: the read ends there at once, as before
        if (state === 'loading' && due()) return;
        told(state, state === 'error' && owner.lost ? owner.lost : code);
      },
    });
    owner.queue = queue;
    // pause, stop and cut leave a read that has ended alone, as the queue itself does once it has ended: after `due`
    // the queue is still on its way to its own end, and must reach it
    const controls = {
      pause: () => { if (!owner.ended) queue.pause(); },
      /** `press`: his play (the bar, the lock screen, the earphones), which ends the short wait and asks again for what
       * it held back; a resume nobody pressed goes on as before. */
      resume: ({ press = false } = {}) => {
        if (owner.reader && !press) return;
        if (press && !owner.ended && queue.state === 'paused') {
          if (owner.reader && !owner.reader.current()) { queue.stop(); return; }
          if (owner.reader) endWaits(); else askAgain();
          if (restart) { restart = false; queue.start(sentences, queue.index); return; }
        }
        queue.resume();
      },
      stop: () => { if (!owner.ended) queue.stop(); },
      /** The read ends now, as stop() does, but a sentence already asked of the server is still received and kept, so
       * asking for it again plays at once (a selection's own time limit, the review's K3); if nobody else asks for it, its
       * end, whatever it is, is nobody's (the re-check's R1). */
      cut: () => { if (!owner.ended) { owner.keep = !owner.reader; queue.stop(); } },
      jump: (index) => {
        if (owner.ended) return;
        // Jump pumps immediately unless paused. Moving the manual Reader is not a press to speak.
        if (owner.reader) queue.pause();
        queue.jump(index);
        due();
      },
      setRate: (next) => queue.setRate(next),
      get state() { return owner.over ? 'error' : queue.state; },
      get index() { return queue.index; },
      get rate() { return queue.rate; },
      get ended() { return owner.ended; },
      get roomAudio() {
        if (queue.state !== 'done' || !bound(owner.roomClips)) return null;
        return { version: CLIP_STORE_VERSION, clips: owner.roomClips };
      },
    };
    owner.controls = controls;
    session = owner;
    if (!Array.isArray(sentences) || !sentences.length) { owner.ended = true; session = null; onState('error', 'nothing-to-say'); return controls; }
    if (saved !== undefined && (saved?.version !== CLIP_STORE_VERSION || !bound(saved.clips))) {
      told('error', 'current-source-required');
      return controls;
    }
    if (press && !keptOnly) endWaits();
    queue.setRate(SPEEDS.includes(rate) ? rate : 1);
    queue.start(sentences, Math.min(Math.max(0, from | 0), sentences.length - 1));
    return controls;
  }
  function stop() {
    const owner = session;
    session = null;
    if (owner && !owner.ended) owner.queue.stop();
  }
  async function refreshBudget() {
    try {
      await client.ready();
      if (!client.configured() || !client.paired()) { budget = null; return null; }
      budget = await client.budget();
    } catch (error) {
      if (error?.code === 'authentication-required') pairAgain = true;
      budget = null;
    }
    tell();
    return budget;
  }
  /** Silently look up one sentence in the server's read-only cache, ahead of a tap.
   * Sends only a cache query, never a synthesis or a regular request; joins the same cache-only request if one is
   * already travelling. Respects all server blocks/rate limits, never stops playback, and never emits UI failure
   * lines. Resolves true if cached, false otherwise (a miss is quiet and blocks no later press). */
  async function warm({ text, voiceKey, signal = null } = {}) {
    // No warm, speculative fetch or background charge in manual QA.
    if (manualCapability()) return false;
    const normal = spokenText(text);
    if (!normal || !isVoiceKey(voiceKey)) return false;
    const key = `${voiceKey}|${normal}`;
    if (cache.has(key) || (storeOn() && store.has?.(key))) return true;
    if (serverSkips(voiceKey)) return false;
    const transport = transportOf(key, true);
    const existing = flights.get(transport);
    // A lookup that was already given up is not worth sending.
    if (!existing && signal?.aborted) return false;
    const flight = existing || launch(key, normal, voiceKey, false, true);
    flight.kept = true;
    try {
      const answer = await join(flight, signal, { keep: true, over: false });
      return !!answer?.clip;
    } catch { return false; }
  }
  /** What stands on the screen brought near, in silence: each sentence's recording, or the clip this device has kept,
   * fetched and set to its loudness, so that a press sounds at once. It never asks the voice (nothing here can cost
   * anything), takes at most AHEAD_CLIPS, and a new call takes the place of the one before. `sentences`:
   * [{ text, reading?, voiceKey, single? }]. */
  let aheadTurn = 0;
  async function ahead(sentences = []) {
    const turn = aheadTurn += 1;
    for (const { text, reading = '', voiceKey, single = false } of sentences.slice(0, AHEAD_CLIPS)) {
      if (turn !== aheadTurn || manualCapability()) return;
      const normal = spokenText(text);
      if (!normal || !isVoiceKey(voiceKey)) continue;
      try {
        const clip = await recording(normal, reading, voiceKey, single) || await keptClip(`${voiceKey}|${normal}`);
        if (clip && level) await levelInTime(clip);
      } catch { /* the press asks for itself */ }
    }
  }
  return {
    read, stop, warm, ahead, status, refreshBudget,
    /** Whether the host carries a recording of exactly this, said by itself. */
    recorded: (text, voiceKey, reading = '') => !!fileOf(spokenText(text), reading, voiceKey, true),
    /** Whether this can be heard, as far as this page knows without asking: true (its recording or a kept clip), false (the
     * host makes nothing new and keeps none of it), or null (not known). */
    known: (text, voiceKey, reading = '') => {
      const normal = spokenText(text), key = `${voiceKey}|${normal}`;
      let held = cache.has(key);
      try { held ||= storeOn() && store.has?.(key) === true; } catch { /* the store's own */ }
      if (held || fileOf(normal, reading, voiceKey, true)) return true;
      return makesNew() ? null : missing.has(key) ? false : recordings?.kept?.(normal, voiceKey) ?? null;
    },
    /** Why a sentence could not be voiced right now ('not-paired', 'offline', 'day-budget', …), or null when the
     * server may be asked. Asking is free: a read that would start by itself looks here first, and when there is no
     * voice to be had it does not start, so it stops no other sound. Given the sentence's `text`, a recording the host
     * carries or a clip this device keeps for it is a voice to be had, with or without the server. `press`: asked for his
     * press, which the short wait after a lost connection or a slow answer does not hold. */
    cannot: (voiceKey = 'word:bunki', text = null, { press = false, reading = '' } = {}) => {
      const why = serverSkips(voiceKey, press) || (text !== null && !makesNew() && missing.has(`${voiceKey}|${spokenText(text)}`) ? 'no-recording' : null);
      if (!why || text == null) return why;
      const normal = spokenText(text);
      const held = (key) => !!key && (cache.has(key) || (storeOn() && !!store.has?.(key)));
      let kept = false;
      try { kept = !!normal && (!!fileOf(normal, reading, voiceKey, true) || held(`${voiceKey}|${normal}`) || held(keyOfKana(voiceKey, reading))); } catch { kept = false; }
      return kept ? null : why;
    },
    active: () => (session && !session.ended ? session.controls : null),
    // Separate capability so a stale seam cannot silently ignore a local-only option.
    readKept({ sentences, voiceKey, onSource, onState, rate }) {
      return read({ sentences: [{ text: sentences?.[0]?.text, reading: sentences?.[0]?.reading }], voiceKey, onSource, onState,
        rate, press: true, keptOnly: true, prefetch: 0, gapMs: 0 });
    },
    /** Pairing changed (paired, or the token was dropped): what was blocked is asked again. */
    repaired() { pairAgain = false; off = null; silent = null; blockedUntil = { 'request-rate-limit': 0, 'network-failed': 0, 'voice-timeout': 0 }; clearWaitTimers(); tell(); },
  };
}
