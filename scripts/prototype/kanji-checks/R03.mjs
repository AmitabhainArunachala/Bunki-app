/** R03 · atelier-accepts-reading-behind-a-mark. Some words in the Atelier are counters and word parts, written with a
 * wave dash: ～本, read ～ほん. A learner types ほん and is right.
 *
 * What a change must give this check: nothing new. It types into the Atelier's own field and presses its own button.
 * How it could be true for nothing: a field that takes any answer, or marked words that are no longer asked. So a wrong
 * reading has to be refused, and of the 190 kanji that stand in a word with a mark every fourth is walked: the marked
 * words have to be asked still, as many as at the ground. */
/* global document */
import { some } from './source.mjs';
import { openAtelier, openWall } from './wall.mjs';

/** Marked words the Atelier asks at the ground, over the kanji walked here. */
const ASKED = 13;

/** Runs in the page: answers every reading question of these kanji with the plain reading. */
async function walk() {
  const wall = globalThis.__BUNKI_POSTER__;
  const MARK = /[～〜~\-‐－]/gu;
  const plain = (text) =>
    text
      .replace(MARK, '')
      .replace(/[ァ-ヶ]/gu, (one) => String.fromCharCode(one.charCodeAt(0) - 0x60))
      .trim();
  const words = Object.entries(wall.data.wordsMap).map(([key, row]) => ({
    word: row.w ?? key,
    reading: row.r ?? '',
  }));
  const readings = new Map(words.map(({ word, reading }) => [word, reading]));
  const marked = words.filter(({ word, reading }) => /[～〜~\-‐－]/u.test(word + reading));
  const kanji = new Set(
    marked.flatMap(({ word }) => [...word]).filter((one) => wall.data.byChar.has(one)),
  );
  const walked = [...kanji].filter((one, at) => one === '本' || at % 4 === 0);
  const atelier = document.querySelector('.kp-at-overlay');
  const answer = (text) => {
    const field = atelier.querySelector('[data-at-read-in]');
    field.value = text;
    field.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    atelier.querySelector('[data-at-read-form] [type="submit"]').click();
    return Boolean(atelier.querySelector('[data-at="read-next"]'));
  };
  const refused = [];
  const careless = [];
  let asked = 0;
  for (const one of walked) {
    await wall.openPractice(one);
    for (let turn = 0; turn < 12 && atelier.querySelector('[data-at-read-in]'); turn += 1) {
      const frame = atelier.querySelector('.kp-at-word-box').cloneNode(true);
      for (const gloss of frame.querySelectorAll('rt')) gloss.remove();
      const word = frame.textContent.trim();
      const reading = readings.get(word);
      if (/[～〜~\-‐－]/u.test(word + (reading ?? ''))) {
        asked += 1;
        if (asked % 10 === 1 && answer('ぬぬ')) careless.push(word);
        else if (!answer(plain(reading))) refused.push(`${word} for ${plain(reading)}`);
      }
      if (!atelier.querySelector('[data-at="read-next"]'))
        atelier.querySelector('[data-at="read-reveal"]').click();
      atelier.querySelector('[data-at="read-next"]').click();
    }
  }
  return { kanji: walked.length, asked, refused, careless };
}

export const check = {
  id: 'R03',
  needs: 'browser',
  async run(t) {
    const { page } = await openWall(t);
    await openAtelier(page, '本');
    const { kanji, asked, refused, careless } = await page.evaluate(walk);
    await t.shot(page);
    if (!asked)
      throw new Error(`no marked word is asked for ${kanji} kanji, ${ASKED} at the ground`);
    const faults = [];
    if (refused.length)
      faults.push(
        `${refused.length} of the ${asked} marked words refuse their plain reading: ${some(refused)}`,
      );
    if (careless.length) faults.push(`a wrong reading is taken for ${some(careless)}`);
    if (asked < ASKED) faults.push(`only ${asked} marked words are asked, ${ASKED} at the ground`);
    return {
      ok: !faults.length,
      saw: faults.length
        ? faults.join('; ')
        : `all ${asked} marked words asked for ${kanji} kanji take their plain reading, and a wrong one is refused`,
    };
  },
};
