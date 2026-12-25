/* global URL, structuredClone */
/** The signed corrections of the sky's sentences, a second time and on their own: what
 * prototypes/corridor/tools/correct_sky_context.py does to the three stored files is done here to a joined context, so
 * that a test can compare the two. The rule: a word that only stands inside a longer word written with more kanji is
 * not an example of it (国語 in 中国語). The longer words are the app's own dictionary. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { CORRIDOR } from './corridor-declarations.mjs';

const json = (path) => JSON.parse(readFileSync(new URL(path, CORRIDOR), 'utf8'));
export const CORRECTIONS = json('tools/sky-context-corrections.json');
export const sha256 = (text) => createHash('sha256').update(text).digest('hex');

export function knownWords() {
  return new Set([
    ...Object.keys(json('data/share_alike/words.json').words),
    ...Object.keys(json('data/share_alike/dict.json').words),
    ...json('data/share_alike/reference-extra.json').extraWords.map((row) => row[0]),
  ]);
}

const kanjiIn = (text) => (text.match(/[㐀-鿿豈-﫿々]/gu) || []).length;

export function longerWord(text, start, length, words) {
  const own = kanjiIn(text.slice(start, start + length));
  let best = null;
  for (let a = Math.max(0, start - 6); a <= start; a += 1)
    for (let b = start + length; b <= Math.min(text.length, start + length + 6); b += 1) {
      const whole = text.slice(a, b);
      if (whole.length <= length || !words.has(whole) || kanjiIn(whole) <= own) continue;
      if (!best || whole.length > best.length) best = whole;
    }
  return best;
}

export function onlyInside(word, texts, words) {
  let found = 0;
  for (const text of texts)
    for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) {
      if (!longerWord(text, at, word.length, words)) return false;
      found += 1;
    }
  return found > 0;
}

/** The joined context as it was approved, with the corrections put in. */
export function correctedContext(context, skyWords, fix = CORRECTIONS, words = knownWords()) {
  const out = structuredClone(context);
  const off = new Set(fix.off.map((item) => item.sentence));
  for (const { sentence, textSha256 } of fix.off) {
    if (sha256(out.sentences[sentence][1]) !== textSha256)
      throw new Error(`sentence ${sentence} is not the one that was read`);
    out.sentences[sentence] = [out.sentences[sentence][0], '', ''];
  }
  for (const { sentence, was, now } of fix.english) {
    if (out.sentences[sentence][2] !== was) throw new Error(`sentence ${sentence}: another line`);
    out.sentences[sentence][2] = now;
  }
  const wrong = new Set(fix.links.map((item) => `${item.word} ${item.sentence}`));
  for (const key of Object.keys(out.wordSent)) {
    const word = skyWords[Number(key)][0];
    const keep = out.wordSent[key].map((sid, i) => {
      const [start, length] = out.wordSentAt[key][i];
      if (off.has(sid) || wrong.has(`${word} ${sid}`)) return false;
      return !longerWord(out.sentences[sid][1], start, length, words);
    });
    out.wordSent[key] = out.wordSent[key].filter((_, i) => keep[i]);
    out.wordSentAt[key] = out.wordSentAt[key].filter((_, i) => keep[i]);
    if (!out.wordSent[key].length) {
      delete out.wordSent[key];
      delete out.wordSentAt[key];
    }
  }
  for (const row of out.grammar) {
    const texts = row[6].map(([ja]) => ja);
    row[7] = row[7].filter((wi) => !onlyInside(skyWords[wi][0], texts, words));
  }
  out.counts.wordsWithSentence = Object.keys(out.wordSent).length;
  out.counts.sentencesWithEnglish = out.sentences.filter((row) => row[2]).length;
  out.counts.wordSentenceLinks = Object.values(out.wordSent).reduce(
    (n, list) => n + list.length,
    0,
  );
  return out;
}
