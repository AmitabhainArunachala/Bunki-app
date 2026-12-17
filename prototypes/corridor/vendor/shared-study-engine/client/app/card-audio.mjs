/** N6 (owner 2026-11-11: "the duplication gone, the gawdy buttons more subtle, and simplified, voice on the front as well
 * and the option to have no highlighting at all"): one audio control on each face of a study card, in the top bar, which
 * is also the key P. Pure decisions; the caller does the speaking, the painting and the storage.
 *
 * Fix round 1 (lead, 2026-11-12): a control that stands always answers: it speaks, or it shows the one plain line that says
 * why not. Question side: the control stands where the word or pattern asked is printed on that face and speech is set up
 * on this device; a tap asks the bridge (which answers from the device's kept clips before the network). Answer side:
 * online and allowed the control reads the card (the word, then the passage sentence by sentence); otherwise it tries the
 * read from what the device kept, then the card's kept whole-passage clip, then the line. A tap pauses the read and takes
 * it up again at the same place; the whole clip keeps stop and restart.
 *
 * N8 (owner 2026-11-15: "i asked to be able to listen to the entire card, from the front"; replaces N6-3): the question
 * side's control is the card's read too, with the answer side's states, pause and resume, paths and light. It reads the
 * card as that face prints it (cardFrontRead); the whole clip is also used for an exact visible passage on the paired web app. */
import {splitSentences, normaliseSpeechText, MAX_DYNAMIC_CODEPOINTS} from '../audio/speech-text.mjs';
import {cardSpeakTarget, cardSpeakEligible, speechInputFor} from '../audio/speak-keys.mjs';

const speakable = value => typeof value === 'string' && /\S/u.test(value) ? value.trim() : null;
const MEANING = 'grammar.meaning.v1', CLOZE = 'grammar.cloze.v1', VOCABULARY = 'vocabulary.read.v1';

const SLOTS = /[〜～~…]+/gu;
// A kana bracket straight after a kanji holds either an optional part (〜際（に）, 〜以上（は）) or that kanji's reading
// (〜上（じょう）). These words are optional parts; any other kana there is a reading. tests/player/card-audio-patterns.test.mjs
// walks the shipped catalog and makes every such bracket a decision by hand.
const OPTIONAL_AFTER_KANJI = new Set(['に', 'は', 'も', 'の', 'を', 'が', 'て', 'で', 'と', 'へ', 'には', 'では', 'とも', 'して']);

function formSpeech(form) {
  return form.replace(/(\p{Script=Han})[（(]([\p{Script=Hiragana}ー]+)[）)]/gu, (all, kanji, kana) => OPTIONAL_AFTER_KANJI.has(kana) ? kanji + kana : kana)
    .replace(/[（）()［］\[\]]/gu, '').replace(/\s+/gu, ' ').trim()
    .replace(SLOTS, '〜').replace(/^〜+|〜+$/gu, '').replace(/\s*〜\s*/gu, '、');
}

/** A grammar pattern as said (fix round 1, F2): a 〜 at the start or the end goes; a 〜 inside is a pause (、), never a
 * join; a bracket that holds the reading of the kanji before it is said in place of that kanji; a bracket that holds an
 * optional part keeps its words; forms joined by ／ are said with a pause between them. */
export function patternSpeech(pattern) {
  if (typeof pattern !== 'string') return null;
  const text = pattern.split(/[／/]/u).map(formSpeech).filter(Boolean).join('、').replace(/、{2,}/gu, '、').replace(/^、+|、+$/gu, '');
  return /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(text) ? text : null;
}

/** A stored reading (or a written term) as said (fix round 1, C3/C4): a 〜 at its start or end goes (～そく is said そく);
 * readings joined by ・ are said with a pause between them (こうよう・もみじ). */
export function readingSpeech(value) {
  const text = speakable(value);
  if (!text) return null;
  const said = text.split(/\s*[・･]\s*/u).map(part => part.replace(/^[〜～~]+|[〜～~]+$/gu, '').trim()).filter(Boolean).join('、');
  return said || null;
}

/** What the card's word is said by, on either face: its stored reading, else its written term; a grammar card's pattern. */
export function cardWordSpeech(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (typeof entry.contractId === 'string' && entry.contractId.startsWith('grammar.')) return patternSpeech(entry.grammarRecord?.pattern);
  return readingSpeech(entry.reading) ?? readingSpeech(entry.term);
}

// A fill-in card's blank as client/grammar/renderer.mjs prints it (［　　］): said as a pause.
const GAP = /［[\s\u3000]*］/gu;
const WORD = /[\p{L}\p{N}]/u;

function blankAsPause(raw) {
  let text;
  try {text = normaliseSpeechText(raw.replace(GAP, '、'));} catch {return null;}
  text = text.replace(/、(?:\s*、)+/gu, '、').replace(/^[、\s]+/u, '').replace(/[、\s]+(?=[。！？!?」』）)]|$)/gu, '');
  return WORD.test(text) ? text : null;
}

// The printed passage's sentences as the answer side's read splits them (one text, one clip), each where it is printed.
function printedSentences(text, say = (raw, piece) => piece) {
  if (typeof text !== 'string' || !text) return [];
  let pieces;
  try {pieces = splitSentences(text);} catch {return [];}
  return pieces.map(({start, end, text: piece}) => ({part: 'passage', start, end, text: say(text.slice(start, end), piece)})).filter(item => item.text);
}

/** N8: what the question side reads, as that face prints it, or null where the card has no question-side read. `printed`
 * holds the speakable text of what the face prints: `pattern` (a meaning card's pattern heading) and `passage`. Each item
 * is what is asked (text) and where it is printed (start and end in that text; part 'word' for the pattern heading,
 * 'passage' for the passage), so the light follows the read.
 *  - a vocabulary card: its printed passage, sentence by sentence (the answer side reads the word, then the same
 *    sentences); a face that prints only the word: the word by its stored reading, as N6-3 said it;
 *  - a meaning card: the pattern as patternSpeech says it, then each sentence of the example it prints;
 *  - a fill-in card: the printed sentence with the blank as a pause. Its answer is never asked: a sentence that holds it
 *    is left out, and an answer that cannot be found leaves nothing to ask.
 * No items: nothing to say (the control answers with that line). */
export function cardFrontRead(entry, {pattern = null, passage = null, manualPassage = false} = {}) {
  if (!entry || typeof entry !== 'object') return null;
  const printed = typeof passage === 'string' ? passage : '';
  if (entry.contractId === VOCABULARY) {
    // Even a one-word manual passage uses the printed text, never a hidden reading.
    const word = speakable(entry.form) ?? speakable(entry.term), said = manualPassage ? null : cardWordSpeech(entry);
    if (word && said && printed.trim() === word) {
      const start = printed.indexOf(word);
      return {kind: 'word', items: [{part: 'passage', start, end: start + word.length, text: said}]};
    }
    return {kind: 'passage', items: printedSentences(printed)};
  }
  if (!entry.grammarRecord || typeof entry.grammarRecord !== 'object') return null;
  if (entry.contractId === MEANING) {
    const heading = typeof pattern === 'string' && pattern.trim() ? pattern : null, said = heading ? patternSpeech(entry.grammarRecord.pattern) : null;
    return {kind: 'pattern', items: [...(said ? [{part: 'word', start: 0, end: heading.length, text: said}] : []), ...printedSentences(printed)]};
  }
  if (entry.contractId === CLOZE) {
    const examples = Array.isArray(entry.grammarRecord.examples) ? entry.grammarRecord.examples : [];
    const passageId = entry.grammarTask?.passageId ?? entry.passageId;
    const answer = speakable(examples.find(example => example?.exampleId === passageId)?.cloze);
    if (!answer) return {kind: 'cloze', items: []};
    return {kind: 'cloze', items: printedSentences(printed, blankAsPause).filter(item => !item.text.includes(answer))};
  }
  return null;
}

/** The answer side's path, chosen before anything starts (fix round 1, F3): 'read' online and allowed; 'kept' where a
 * read exists but free text cannot be asked for now (offline, refused for the day): the read from what the device kept,
 * then the card's whole clip, then the line; 'clip' (the card's kept whole-passage clip) where there is no read; else
 * 'line'. With a read there is always something to ask the bridge before any line. */
export function answerAudioPath({freeText = false, reader = false, cardClip = false} = {}) {
  if (reader) return freeText ? 'read' : 'kept';
  if (cardClip) return 'clip';
  return 'line';
}

/** Where a read stands: 'going' (loading, playing, or held while a speaker he pressed has its turn), 'paused' (he paused
 * it) or 'idle' (not started, ended, stopped, failed). */
export function readStatus({state = 'idle', turn = false} = {}) {
  if (turn || state === 'loading' || state === 'playing') return 'going';
  return state === 'paused' ? 'paused' : 'idle';
}

/** What one tap (or P) on the answer side does (fix round 1, C1). A read that is going pauses; a paused read is taken up
 * again at the same place; a clip he started stops; otherwise the path starts (during the automatic reveal clip the read
 * starts from the top; on the clip path the clip restarts, as P did before). N7 fix 1: the whole clip held by its audio
 * context (stopped in the middle from outside) is resumed and goes on from the same place. */
export function answerAudioPress({path, read = 'idle', clipPlaying = false, clipAuto = false, clipHeld = false} = {}) {
  if (clipHeld) return 'resume-clip';
  if (read === 'going') return 'pause-read';
  if (read === 'paused') return 'resume-read';
  if (clipPlaying && !clipAuto) return 'stop-clip';
  if (path === 'read') return 'start-read';
  if (path === 'kept') return 'start-kept';
  if (path === 'clip') return 'play-clip';
  return 'line';
}

/** The mark's three states, told apart by shape as well as colour: at rest, speaking, paused (a paused read, or the whole
 * clip held by its audio context). */
export function answerAudioMode({read = 'idle', clipPlaying = false, clipHeld = false} = {}) {
  if (clipHeld) return 'paused';
  if (read === 'going' || clipPlaying) return 'speaking';
  return read === 'paused' ? 'paused' : 'rest';
}

/** A read that failed: tried from kept clips with nothing of it answered yet, it goes on to the card's whole clip, else
 * the line; a read that had been answered ends there with the line for its reason. */
export function readFailure({kept = false, played = false, cardClip = false} = {}) {
  return kept && !played && cardClip ? 'clip' : 'line';
}

export function isRecordedOnly(bridge) {
  return bridge?.web === true && typeof bridge.speak === 'function' && typeof bridge.recordedOnly?.plan === 'function';
}

/** The local index chooses the exact visible excerpts. Only an ordinary bridge may use the usual read paths. */
export function recordedRead(session, bridge) {
  if (!isRecordedOnly(bridge)) return null;
  const missing = {state: 'missing', items: []};
  if (!session) return missing;
  try {
    const items = bridge.recordedOnly.plan(session);
    if (!Array.isArray(items) || !items.length) return missing;
    let word = false, passage = false;
    for (const {part, text, start, end} of items) {
      if (!speakable(text) || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start) return missing;
      // A cloze front can only say the printed fragment, with its blank as a pause.
      if (session.kind === 'cloze' && (part !== 'passage' || text !== blankAsPause(session.text.slice(start, end)))) return missing;
      if (part === 'word') word = true;
      else if (part === 'passage') passage = true;
      else return missing;
    }
    return {state: word ? (passage ? 'word-excerpt' : 'word') : 'excerpt', items};
  } catch {return missing;}
}

// The exact visible passage the paired web app may group into one recording. Cloze fronts, excerpts and word-only faces
// must never acquire an answer here.
function groupedPassage(entry, session, bridge) {
  if (!entry || !bridge?.web || typeof bridge.local !== 'function' || entry.taskKey !== session.cardKey ||
      (session.face === 'front' && (entry.contractId !== VOCABULARY || session.kind !== 'passage'))) return null;
  const target = cardSpeakTarget(entry);
  if (!target || !session.text || normaliseSpeechText(target.text) !== normaliseSpeechText(session.text)) return null;
  const items = session.originalItems;
  const passage = items.filter(item => item.part === 'passage');
  const size = [...target.text].length;
  if (!passage.length || size > 2000 || (size > MAX_DYNAMIC_CODEPOINTS && !cardSpeakEligible(entry))) return null;
  if (passage.length === 1 && passage[0].text === target.text) return null;
  return {items, passage, target};
}

// The one grouped recording of the visible passage, with its headword where the face prints it.
function groupedPlan(session, grouped) {
  return [...session.originalItems.filter(item => item.part === 'word'),
    {part:'passage', text:grouped.target.text, start:0, end:session.text.length, whole:true}];
}

// The paired web app prepares a recording of the whole passage. Use that
// exact identity on both faces so preparation, play, repeat and reveal converge.
// Preserve sentence timing when the complete older set is already on the phone.
export function recordingPlan(entry, session, bridge) {
  const items = session.originalItems;
  const grouped = groupedPassage(entry, session, bridge);
  if (!grouped) return items;
  const {passage} = grouped;
  try {
    if (passage.every(item => bridge.has?.(session.voiceKey, speechInputFor(item.text, session.profile)))) return items;
  } catch { /* The index is only a hint. The bridge still checks storage. */ }
  return groupedPlan(session, grouped);
}

/** The complete sentence set a grouped passage may fall back to once a bounded local check proves every exact clip is
 * still on the device. Only the same visible, eligible passage recordingPlan groups qualifies; otherwise null. */
export function savedPassagePlan(entry, session, bridge) {
  return groupedPassage(entry, session, bridge)?.items ?? null;
}

/** The one eligible grouped whole-passage plan (with the headword where the face prints it), or null. The caller may
 * pair it with savedPassagePlan: the complete sentence set stays preferred whenever a fresh device read proves it. */
export function wholePassagePlan(entry, session, bridge) {
  const grouped = groupedPassage(entry, session, bridge);
  return grouped ? groupedPlan(session, grouped) : null;
}

// One gate per press. Normally the opener releases the rest of the queue's window.
// A manual passage asks one sentence ahead, and only once the one before it really sounds (`sounded`) and all of its
// recording is here: a read paused before its first sound asks for nothing more, and a refusal also ends the asks.
// While the read is held (`hold`, until `go`) nothing new is asked either.
export function openingSentence({serial = false} = {}) {
  let gate, held = false, waiting = [];
  const heard = new Map();
  const sound = index => {
    if (!heard.has(index)) heard.set(index, Promise.withResolvers());
    return heard.get(index);
  };
  const request = (index, signal, ask) => {
    const ready = index === 0 ? Promise.resolve() : gate;
    const clip = ready.then(() => {
      if (signal.aborted) throw new Error('stopped');
      return ask();
    });
    if (serial) gate = clip.then(async whole => {
      await whole?.whole;
      await sound(index).promise;
      while (held) await new Promise(resolve => waiting.push(resolve));
    });
    else if (index === 0) gate = clip;
    gate.catch(() => {});
    return clip;
  };
  request.sounded = index => { if (serial) sound(index).resolve(); };
  request.hold = () => { held = true; };
  request.go = () => { held = false; for (const resolve of waiting.splice(0)) resolve(); };
  return request;
}

/** No gate: every ask goes out as the queue makes it. */
openingSentence.plain = Object.assign((index, signal, ask) => ask(), {sounded() {}, hold() {}, go() {}});

/** `player` for a queue whose clips may still be arriving ({stream, whole}). Such a clip is heard once as it arrives; saying
 * it again waits for its whole, and nothing sounds late: a stop or another clip ends that wait, a pause holds it until the
 * resume. Its end counts only once its whole is here: a recording that never became whole is a lost connection, whatever
 * was heard of it. */
export function wholePlayer(player) {
  let turn = null, held = false, release = null;
  const letGo = () => { release?.(); release = null; };
  const wholeOf = clip => clip.whole.catch(error => {
    throw Object.assign(new Error('network-failed'),
      {name: 'NetworkError', code: error?.code ?? 'network-failed', interrupted: true});
  });
  return {
    ...player,
    stop() { turn = null; letGo(); player.stop(); },
    pause() { held = true; player.pause(); },
    resume() { held = false; letGo(); player.resume(); },
    async play(clip, rate, hooks) {
      const mine = turn = {};
      held = false;
      letGo();
      if (clip.stream?.locked) {
        clip = await wholeOf(clip);
        while (held && turn === mine) await new Promise(resolve => { release = resolve; });
        if (turn !== mine) return 'stopped';
      }
      const outcome = await player.play(clip, rate, hooks);
      if (outcome === 'ended' && clip.whole) await wholeOf(clip);
      return outcome;
    },
  };
}

// A whole recording may replace a failed first sentence only when it reads
// precisely the visible vocabulary passage. Never speak a cloze solution,
// a word-only prompt, a different revision, or a passage already in progress.
export function savedFrontPassage(entry, session, code) {
  if (entry?.contractId !== VOCABULARY || session.face !== 'front' || session.kind !== 'passage' ||
      session.played || session.recovery || session.cardKey !== entry.taskKey ||
      !speakable(entry.ja) || normaliseSpeechText(entry.ja) !== normaliseSpeechText(session.text)) return null;
  if (!['voice-unavailable', 'voice-access', 'voice-storage', 'voice-media', 'voice-setup', 'voice-service',
    'offline', 'voice-timeout', 'network-failed', 'speak-failed', 'day-budget', 'request-rate-limit', 'budget-exhausted'].includes(code)) return null;
  return {part:'passage', text:entry.ja, start:0, end:session.text.length, originalError:code};
}

/** Free text (a word's reading, a sentence) can be asked of the network now: a speak bridge, dynamic speech not switched
 * off, the device online, and not refused for today by the day's budget. Where it cannot, the read is still tried from
 * the device's kept clips (answerAudioPath 'kept'), on either face. */
export function freeTextAvailable({bridge = false, dynamicSpeech = 'unknown', online = true, refusedDay = null, today = null} = {}) {
  return !!bridge && dynamicSpeech !== 'off' && online !== false && (refusedDay === null || refusedDay !== today);
}

/** The clips of the card on screen, kept so that a second tap (or the answer side after the question side) asks again for
 * nothing. Bounded; the caller clears it when the card changes. */
export function createClipMemo({limit = 48} = {}) {
  const clips = new Map();
  return Object.freeze({
    get(key) {return typeof key === 'string' ? clips.get(key) : undefined;},
    set(key, clip) {
      if (typeof key !== 'string' || !key || !clip) return;
      clips.delete(key); clips.set(key, clip);
      while (clips.size > limit) clips.delete(clips.keys().next().value);
    },
    /** N7: a clip that would not play leaves the memo, so the next tap asks again. */
    delete(key) {if (typeof key === 'string') clips.delete(key);},
    clear() {clips.clear();},
    get size() {return clips.size;},
  });
}

export const READING_LIGHT_KEY = 'nihongo.highlight-reading.v1';
export const READING_LIGHT_COLORS = Object.freeze({
  off: ['なし', 'Off'],
  gold: ['金色', 'Gold'],
  blue: ['青', 'Blue'],
  green: ['緑', 'Green'],
  rose: ['バラ色', 'Rose'],
});

export function readingLightColor(stored) {
  if (stored === 'true') return 'gold';
  return typeof stored === 'string' && Object.hasOwn(READING_LIGHT_COLORS, stored) ? stored : 'off';
}

export function readingLightOn(stored) {
  return readingLightColor(stored) !== 'off';
}
