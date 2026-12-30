/** The quick reading practice over a slice of the Wall (`Drill Slice`), for rows R05a and R05b. */
import { openWall } from './wall.mjs';

export const CARD = '#bunki-poster-root [data-el="drill-card"]';

/** Opens the Wall, keeps the kanji of one Kanken level, and presses the practice. */
export async function openDrill(t, level, options = {}) {
  const opened = await openWall(t, options);
  const { page } = opened;
  await page.evaluate(
    (value) => globalThis.__BUNKI_POSTER__.setFilter({ type: 'kanken', value, label: value }),
    level,
  );
  const door = page.locator('#bunki-poster-root .kp-drill-btn');
  await door.waitFor({ state: 'visible' });
  await door.tap();
  await page.locator(`${CARD} .kp-spark-btn`).first().waitFor({ state: 'visible' });
  return opened;
}

/** What the card asks at this moment: the kanji, its answer, the choices, and every word of the question. */
export const question = (page) =>
  page.evaluate((selector) => {
    const { drill } = globalThis.__BUNKI_POSTER__.state;
    const card = globalThis.document.querySelector(selector);
    const choices = [...card.querySelectorAll('[data-el="drill-opts"] button')];
    const parts = [];
    for (const name of ['drill-title', 'drill-k', 'drill-q', 'drill-sub', 'drill-fb'])
      parts.push(card.querySelector(`[data-el="${name}"]`)?.innerText ?? '');
    return {
      at: drill.idx,
      of: drill.queue.length,
      kanji: drill.queue[drill.idx].char,
      answer: drill.choices[drill.idx].reading,
      choices: choices.map((one) => one.textContent),
      parts,
    };
  }, CARD);

/** Presses one answer. The finger's own way is walked once, by the button that opens the practice: the sheet behind the
 * card is drawn anew all the time, and waiting for it to rest at each answer takes seconds. */
export const press = (page, reading) =>
  page.evaluate(
    ([selector, wanted]) => {
      const choices = [
        ...globalThis.document.querySelectorAll(`${selector} [data-el="drill-opts"] button`),
      ];
      const one = choices.find(({ textContent }) => textContent === wanted);
      if (!one) throw new Error(`no answer ${wanted}`);
      one.click();
    },
    [CARD, reading],
  );

/** Waits for the question after number `at`, or for the end of the practice. */
export const next = (page, at) =>
  page.waitForFunction(
    (was) => (globalThis.__BUNKI_POSTER__.state.drill?.idx ?? was + 1) > was,
    at,
  );
