/** R04 · atelier-names-the-true-level. Whoever practises a kanji of 5級 in the Atelier reads 5級, and never that this is
 * practice for 10級. A kanji that stands in no level is given none.
 *
 * What a change must give this check: nothing new. It reads what the four steps of the Atelier say, the words that appear
 * under a held finger included, for three kanji of each level and three outside the levels, with the list of kanji closed.
 * The levels are the ones the Wall itself sorts by.
 * How it could be true for nothing: no level named at all. So the header has to name the kanji's own. Or the kanji's own
 * level printed on everything: so the button for the next kanji is pressed wherever it stands, and when it named a level,
 * the kanji that comes is of that level; a word marked as strict for a level has only kanji of that level in it, and so
 * have all the words that are left when the strict choice is switched on. The word or the button may name no level. The marks a learner
 * already has are kept under `atelier-10kyu-v1`; one is laid in before, and it and a new one have to carry that name
 * still. */
/* global document */
import { some } from './source.mjs';
import { openAtelier, openWall, PRACTICE_KEY } from './wall.mjs';

const VERSION = 'atelier-10kyu-v1';
const KEPT = {
  v: 1,
  target: '音',
  scope: 'atelier-10kyu',
  itemVersion: VERSION,
  family: 'reading',
  mode: 'typed-unaided',
  firstAttempt: 'おと',
  finalAttempt: 'おと',
  retries: 0,
  helpUsed: false,
  outcome: 'correct',
  timestamp: 1790000000000,
};

/** Runs in the page: what each step of the Atelier says for one kanji after the other. */
async function walk(list) {
  const atelier = document.querySelector('.kp-at-overlay');
  const said = {};
  for (const one of list) {
    await globalThis.__BUNKI_POSTER__.openPractice(one);
    const steps = [];
    for (const step of ['reading', 'strokes', 'writing', 'summary']) {
      atelier.querySelector(`.kp-at-steps [data-at-step="${step}"]`).click();
      const words = [atelier.innerText];
      for (const node of atelier.querySelectorAll('[title], [aria-label], [placeholder]'))
        for (const name of ['title', 'aria-label', 'placeholder'])
          if (node.hasAttribute(name)) words.push(node.getAttribute(name));
      steps.push(words.join('\n'));
    }
    said[one] = { head: atelier.querySelector('.kp-at-kpick-btn').innerText, steps };
  }
  return said;
}

/** Runs in the page: what the button for the next kanji and the strict marks promise, and what then stands there. */
async function promises(list) {
  const wall = globalThis.__BUNKI_POSTER__;
  const atelier = document.querySelector('.kp-at-overlay');
  const levels = (node) => [
    ...new Set(`${node.innerText} ${node.title}`.match(/準?\d+級/gu) ?? []),
  ];
  const at = (step) => atelier.querySelector(`.kp-at-steps [data-at-step="${step}"]`).click();
  const word = () => {
    const frame = atelier.querySelector('.kp-at-word-box').cloneNode(true);
    for (const gloss of frame.querySelectorAll('rt')) gloss.remove();
    return frame.textContent.trim();
  };
  const kept = { next: [], strict: [], buttons: 0, words: 0 };
  /** Every word of one kanji that is asked now, with the levels its strict mark names. */
  const words = (named, all) => {
    for (let turn = 0; turn < 12 && atelier.querySelector('[data-at-read-in]'); turn += 1) {
      const pill = atelier.querySelector('.kp-at-pill.is-strict');
      for (const level of all ? named : pill ? levels(pill) : []) kept.strict.push([word(), level]);
      kept.words += 1;
      if (!atelier.querySelector('[data-at="read-next"]'))
        atelier.querySelector('[data-at="read-reveal"]').click();
      atelier.querySelector('[data-at="read-next"]').click();
    }
  };
  for (const one of list) {
    for (const step of ['reading', 'summary']) {
      await wall.openPractice(one);
      at(step);
      for (let index = 0; ; index += 1) {
        await wall.openPractice(one);
        at(step);
        const button = atelier.querySelectorAll('[data-at="next-k"]')[index];
        if (!button) break;
        const named = levels(button);
        button.click();
        kept.buttons += 1;
        const now = atelier.querySelector('.kp-at-kpick-k').textContent.trim();
        for (const level of named) kept.next.push([one, now, level]);
      }
    }
    await wall.openPractice(one);
    at('reading');
    words([], false);
    await wall.openPractice(one);
    at('reading');
    const strict = () => atelier.querySelector('[data-at="strict10"]');
    if (!strict()) continue;
    const named = levels(strict().closest('label') ?? strict());
    strict().click();
    words(named, true);
    if (strict()?.checked) strict().click();
  }
  return kept;
}

export const check = {
  id: 'R04',
  needs: 'browser',
  async run(t) {
    const { page } = await openWall(t, {
      store: { [PRACTICE_KEY]: JSON.stringify({ v: 1, entries: [KEPT] }) },
    });
    await openAtelier(page, '音');
    const levels = await page.evaluate(() =>
      globalThis.__BUNKI_POSTER__.data.items.map(({ char, kk }) => [char, kk || '']),
    );
    const own = new Map(levels);
    const picked = [];
    for (const level of new Set(own.values())) {
      const all = levels.filter(([, one]) => one === level).map(([char]) => char);
      picked.push(all[0], all[Math.floor(all.length / 2)], all.at(-1));
    }
    const said = await page.evaluate(walk, picked);
    const other = [];
    const silent = [];
    for (const [char, { head, steps }] of Object.entries(said)) {
      const level = own.get(char);
      if (level && !head.includes(level)) silent.push(`${char} (${level})`);
      const named = new Set(steps.join('\n').match(/準?\d+級/gu) ?? []);
      named.delete(level);
      if (named.size)
        other.push(`${char} (${level || 'no level'}) is called ${[...named].join(', ')}`);
    }

    // one more answer, by the learner's own way to be told, and the marks are read again
    await openAtelier(page, picked[4]);
    await page.locator('.kp-at-overlay [data-at="read-reveal"]').evaluate((node) => node.click());
    await page.locator('.kp-at-overlay [data-at="read-next"]').waitFor();
    const marks = await page.evaluate(
      (key) => JSON.parse(globalThis.localStorage.getItem(key)).entries,
      PRACTICE_KEY,
    );
    // from a kanji of 9級, of 5級 and of 準1級: what a button or a mark names has to be so
    const from = ['9級', '5級', '準1級'].map((level) => levels.find(([, one]) => one === level)[0]);
    const kept = await page.evaluate(promises, from);
    if (!kept.buttons) throw new Error('no button leads to the next kanji');
    const wrongNext = kept.next
      .filter(([, now, level]) => own.get(now) !== level)
      .map(
        ([one, now, level]) =>
          `from ${one} the button for the next ${level} kanji leads to ${now} (${own.get(now) || 'no level'})`,
      );
    const wrongWord = kept.strict
      .filter(([word, level]) => [...word].some((one) => own.has(one) && own.get(one) !== level))
      .map(([word, level]) => `${word} is marked strict ${level}`);

    const versions = new Set(marks.map(({ itemVersion }) => itemVersion));
    const same =
      marks.length === 2 &&
      versions.size === 1 &&
      versions.has(VERSION) &&
      JSON.stringify(marks[0]) === JSON.stringify(KEPT);
    const faults = [];
    if (other.length) faults.push(`${other.length} of ${picked.length} kanji: ${some(other)}`);
    if (silent.length) faults.push(`the header does not name the level of ${some(silent)}`);
    if (wrongNext.length) faults.push(some([...new Set(wrongNext)], 2));
    if (wrongWord.length) faults.push(some([...new Set(wrongWord)], 3));
    if (!same)
      faults.push(
        `the kept marks changed: ${marks.length} marks under ${[...versions].join(', ')}`,
      );
    return {
      ok: !faults.length,
      saw: faults.length
        ? faults.join('; ')
        : `${picked.length} kanji of ${new Set(own.values()).size - 1} levels and of none are each called by their own level; the marks stay under ${VERSION}`,
    };
  },
};
