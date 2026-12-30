/** R05a · drill-prompt-hides-the-answer. In the quick reading practice the question never holds its own answer. Today the
 * line under 力 names the part ちから, and ちから is the answer.
 *
 * What a change must give this check: nothing new. As in tools/poster-detail-practice.test.mjs, the practice is taken out
 * of poster-app.mjs between its two headings (`PRACTICE-ONLY QUICK READING CHECK` and `TYPEABLE SMART COMMAND BAR`), and
 * runs with the names that test hands it.
 * How it could be true for nothing: a look at one lucky slice. So the practice asks every kanji of the Wall that has a
 * question, with the app's own data, in English and in Japanese, and the first card is read off the screen as well.
 * Words that stand in every question alike, such as よみ in よみは？, give nothing away and are not counted. */
/* global document */
import { openDrill, question } from './drill.mjs';
import { some } from './source.mjs';

const BEGIN = '// === PRACTICE-ONLY QUICK READING CHECK';
const END = '// === TYPEABLE SMART COMMAND BAR';

/** Runs in the page: the question of every kanji of the Wall, as [kanji, answer, title, kanji, question, line below]. */
function askAll([practice, english]) {
  document.body.classList.toggle('ui-bi', english);
  const { data } = globalThis.__BUNKI_POSTER__;
  const boxes = new Map();
  const el = (name) => {
    if (!boxes.has(name))
      boxes.set(name, document.createElement(name.endsWith('srs') ? 'input' : 'div'));
    return boxes.get(name);
  };
  const quiet = () => {};
  const state = { filters: [], corpusScope: 'all' };
  const { startSliceDrill } = new globalThis.Function(
    ...['el', 'state', 'document', 'host', 'data', 'canvasEngine', 'renderPoster', 'showDetail'],
    ...['setTimeout', 'audio', 'enrollKanjiExplicitly'],
    `${practice}\nreturn { startSliceDrill };`,
  )(
    el,
    state,
    document,
    { findReadingDistractors: () => ['ぬぬ', 'へへ', 'るる', 'ぞぞ', 'びび'] },
    data,
    { setSelected: quiet, zoomToKanji: quiet },
    quiet,
    quiet,
    quiet,
    { playKoto: quiet, playWoodblock: quiet },
    quiet,
  );
  const asked = [];
  for (const item of data.items) {
    state.drill = null;
    startSliceDrill([item]);
    const drill = state.drill;
    if (!drill?.choices?.[0]) continue;
    const words = ['drill-title', 'drill-k', 'drill-q', 'drill-sub'].map(
      (one) => el(one).textContent,
    );
    asked.push([item.char, drill.choices[0].reading, ...words]);
  }
  return asked;
}

const kana = (text) =>
  text
    .normalize('NFKC')
    .replace(/[ァ-ヶ]/gu, (one) => String.fromCharCode(one.charCodeAt(0) - 0x60))
    .replace(/[\s・.-]/gu, '');
/** Takes the words away that all the texts begin with and end with. */
function withoutFrame(texts) {
  const ends = (list) => {
    let [first] = list;
    for (const one of list) while (!one.startsWith(first)) first = first.slice(0, -1);
    return first.length;
  };
  const start = ends(texts);
  const rest = texts.map((one) => one.slice(start));
  const end = ends(rest.map((one) => [...one].reverse().join('')));
  return rest.map((one) => one.slice(0, one.length - end));
}

export const check = {
  id: 'R05a',
  needs: 'browser',
  async run(t) {
    const source = t.read('prototypes/corridor/poster/poster-app.mjs');
    const practice = source.slice(
      source.indexOf(BEGIN),
      source.indexOf(END, source.indexOf(BEGIN)),
    );
    if (!practice.includes('function startSliceDrill'))
      throw new Error('the practice does not stand between its two headings in poster-app.mjs');
    const { page } = await openDrill(t, '10級');
    const shown = await question(page);
    await t.shot(page);
    const found = [];
    let asked = 0;
    for (const english of [true, false]) {
      const all = await page.evaluate(askAll, [practice, english]);
      asked = all.length;
      const same = all.find(([kanji]) => kanji === shown.kanji);
      const [title, , ...lines] = shown.parts;
      if (english && (!same || lines[0] !== same[4] || lines[1] !== same[5] || !title))
        throw new Error(
          'the card on the screen asks something else than the practice in the source',
        );
      const fields = [2, 4, 5].map((at) => withoutFrame(all.map((row) => row[at])));
      all.forEach(([kanji, answer], at) => {
        const line = fields
          .map((field) => field[at])
          .find((one) => kana(one).includes(kana(answer)));
        if (line) found.push(`${kanji} (${answer}) in “${line.trim()}”`);
      });
    }
    if (asked < 2000) throw new Error(`only ${asked} kanji have a question`);
    return {
      ok: !found.length,
      saw: found.length
        ? `${found.length} of ${asked * 2} questions hold their answer: ${some(found)}`
        : `none of the questions for ${asked} kanji, in English and in Japanese, holds its answer`,
    };
  },
};
