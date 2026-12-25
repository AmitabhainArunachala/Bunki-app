/** The word lines the kanji course keeps.
 *
 * The course (kanji-course.js) is frozen, revisioned content that saved lessons refer to. It copied its word lines from
 * data/share_alike/words.json before the list was corrected in December 2026 (word-corrections.json). For the words
 * below the list now says it better; the course keeps the line it was written with until it gets a revision of its own.
 * Its tests read the word list through courseWords, so every line of the course is still attested, word for word. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** word: [reading, meaning] as the course took them over */
export const COURSE_LINES = Object.freeze({
  日本: ['にっぽん', 'Japan'],
  人: ['ひと', 'man, person'],
  入る: ['はいる', 'to enter, to contain'],
  休む: ['やすむ', 'to rest, to have a break'],
  休憩: ['きゅうけい', 'rest, break'],
  日: ['ひ', 'sun, sunshine'],
  明るい: ['あかるい', 'light; bright; well-lit; well-lighted; bright (colour); cheerful'],
  土: ['つち', 'earth, soil'],
  未定: ['みてい', 'not yet fixed, undecided'],
  青年: ['せいねん', 'youth, young man'],
  清い: ['きよい', 'clear, pure'],
  晴れる: ['はれる', 'to be sunny'],
  学校: ['がっこう', 'a school'],
  先: ['さき', 'future; recent, previous'],
  先生: ['せんせい', 'teacher; instructor; master; sensei; title or form of address for a teacher, master, doctor, lawyer, etc.; intimate or teasing form of address'],
  行う: ['おこなう', 'to perform; to do; to conduct oneself; to carry out'],
  四つ: ['よっつ', 'four things'],
  四角: ['しかく', 'square'],
  上: ['うえ', 'above…'],
  上着: ['うわぎ', 'coat, jacket'],
  左: ['ひだり', 'left hand side'],
  左右: ['さゆう', 'left and right; influence'],
  南: ['みなみ', 'South'],
  見る: ['みる', 'to see, to look'],
  見物: ['けんぶつ', 'sightseeing'],
  聞く: ['きく', 'to hear, to listen'],
  出る: ['でる', 'to appear, to leave'],
  出口: ['でぐち', 'an exit'],
  読書: ['どくしょ', 'reading'],
  職業: ['しょくぎょう', 'occupation, business'],
});

export function courseWords(words) {
  const table = JSON.parse(readFileSync(new URL('./word-corrections.json', import.meta.url), 'utf8')).words;
  const corrected = new Set(table.map(([word]) => word));
  const out = { ...words };
  for (const [word, [r, g]] of Object.entries(COURSE_LINES)) {
    assert(corrected.has(word), `${word}: only a corrected word may keep an earlier line`);
    assert.notDeepEqual([words[word].r, words[word].g], [r, g], `${word}: the list says this itself`);
    out[word] = { ...words[word], r, g };
  }
  return out;
}
