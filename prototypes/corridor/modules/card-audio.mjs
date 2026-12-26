/** What a study card's audio controls say, decided from plain inputs (2026-11-11; John: "voice on the front as well").
 *
 * One quiet control stands on each face of a card. On the answer side it says the word by the card's stored reading,
 * then the card's sentence (and, on the deck card, the definition and the note, as its old 音 did). On the review card's
 * question side it stands only where the asked word is printed on that face, and says that word by the stored reading:
 * never the written form alone (a voice given 今日 or 一日 picks a reading itself), and never where the word is blanked
 * out, where the card has several readings, or on a sentence or question card. On the deck card's question side it reads
 * the whole front as printed (deckFrontReads). The hidden answer is never spoken. */

const KANA_ONLY = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;
const CLEAN = (value) => String(value ?? '').trim();

/** The review card's question side. `kind` is the card's kind ('word', 'kanji', 'sentence', 'question'); `printed` is
 * whether the asked word stands printed on this face and `blanked` whether it is blanked out of a sentence; `reading` is
 * the card's stored reading, `readings` every reading of a kanji. Returns { text, word } or null for no control. */
export function reviewFrontVoice({ kind, printed, blanked, label, reading, readings = [] }) {
  if (kind !== 'word' && kind !== 'kanji') return null;
  if (blanked || !printed) return null;
  const word = CLEAN(label);
  if (!word) return null;
  if (kind === 'kanji') {
    const all = [...new Set(readings.map(CLEAN).filter(Boolean))];
    return all.length === 1 && KANA_ONLY.test(all[0]) ? { text: all[0], word } : null;
  }
  const stored = CLEAN(reading);
  if (stored) return { text: stored, word };
  return KANA_ONLY.test(word) ? { text: word, word } : null;
}

/** The deck card's asked word on its question side, by its stored reading: what its control says, and
 * what the front's control says in the private preview. `kind` is the player's kind key ('go' a word, 'ji' one kanji,
 * 'bun' a grammar point); `printed` is whether the card's word stands marked in its passage, `blanked` whether any gap
 * stands where it was, `choices` whether the face offers choices (which print other words); `reading` is the word's
 * stored reading. A 'ji' card asks how one kanji of the word is written and prints how it is read, so its word may be
 * said with its kanji blanked out. */
export function deckFrontVoice({ kind, printed, blanked, choices, reading }) {
  if (kind !== 'ji' && (kind !== 'go' || !printed || blanked || choices)) return null;
  const text = CLEAN(reading);
  return text ? { text } : null;
}

/** What the deck card's question-side control reads in the app (the owner, 2026-11-15: "listen to the entire card, from the
 * front"; 2026-12-16: "not the whole passage!!!"): the whole front as that face prints it, sentence after sentence.
 * `pieces` are the face's printed runs in order, cut where a gap stands, so the hidden answer is never among them and
 * the read pauses at the gap (each run is read as its own sentences, with the read's pause between). `sentencesOf`
 * turns a run into the sentences the voice says (voice-seam.mjs, spokenSentences). A kanji card (kind 'ji') hides one
 * kanji of a word and prints its reading in the gap: the rest of the word read alone would be read wrongly, so its
 * passage is said `whole`, as the back says it; every sound of it is what the front already prints or does not ask.
 * Returns the sentences to read in order, or null for no control. */
export function deckFrontReads({ kind, pieces = [], whole = '' }, sentencesOf) {
  const reads = [];
  for (const piece of kind === 'ji' ? [CLEAN(whole)] : pieces) for (const one of sentencesOf(piece) || []) if (CLEAN(one?.text)) reads.push({ text: CLEAN(one.text) });
  return reads.length ? reads : null;
}

/** The answer side's one turn: the stored reading first, then each further group (the card's sentence, then on the deck
 * card its definition and note), in that order, with nothing empty. */
export function answerReads(reading, ...groups) {
  const reads = [];
  const head = CLEAN(reading);
  if (head) reads.push({ text: head });
  for (const group of groups) for (const one of group || []) if (CLEAN(one?.text)) reads.push({ text: CLEAN(one.text) });
  return reads;
}

/** "Highlight what is being read": on unless the learner turned it off (Settings, 筆と声). Only 'off' turns it off. */
export const highlightOn = (stored) => stored !== 'off';
