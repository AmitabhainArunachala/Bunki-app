/** R05a, R05b: the Wall's reading drill on the kanji of 10級: the question for 力, and the end of a round with three misses. */
const repo = process.env.KANJI_REPO;
const drill = await import(`file://${repo}/scripts/prototype/kanji-checks/drill.mjs`);
const { wallLearner } = await import(`file://${repo}/scripts/prototype/kanji-checks/wall.mjs`);

const open = async (page) => {
  await page.waitForFunction(() => globalThis.__BUNKI_POSTER__, null, { timeout: 60_000 });
  await page.evaluate(() => globalThis.__BUNKI_POSTER__.open());
  await page.locator('#bunki-poster-root [data-el="search"]').waitFor({ state: 'visible' });
  await page.evaluate(() =>
    globalThis.__BUNKI_POSTER__.setFilter({ type: 'kanken', value: '10級', label: '10級' }),
  );
  await page.locator('#bunki-poster-root .kp-drill-btn').tap();
  await page.locator(`${drill.CARD} .kp-spark-btn`).first().waitFor({ state: 'visible' });
};
/** Begins a new round until it holds the kanji, then answers until its question stands there. */
const until = (kanji) => async (page) => {
  await open(page);
  const held = () =>
    page.evaluate(
      (one) => globalThis.__BUNKI_POSTER__.state.drill.queue.some(({ char }) => char === one),
      kanji,
    );
  while (!(await held())) {
    await page.locator('#bunki-poster-root [data-act="close-drill"]').tap();
    await page.locator('#bunki-poster-root .kp-drill-btn').tap();
    await page.locator(`${drill.CARD} .kp-spark-btn`).first().waitFor({ state: 'visible' });
  }
  for (;;) {
    const one = await drill.question(page);
    if (one.kanji === kanji) return;
    await drill.press(page, one.answer);
    await drill.next(page, one.at);
  }
};
/** A whole round in which the first three kanji are missed once. */
const round = async (page) => {
  await open(page);
  for (;;) {
    const one = await drill.question(page);
    if (one.at < 3)
      await drill.press(
        page,
        one.choices.find((choice) => choice !== one.answer),
      );
    await drill.press(page, one.answer);
    if (one.at === one.of - 1) break;
    await drill.next(page, one.at);
  }
  await page.locator(`${drill.CARD} .kp-dd-row`).first().waitFor({ state: 'visible' });
};
const record = wallLearner({ due: '一右雨' });
const two = (name, lang, step) => ({ name, lang, record, before: step, after: step });
export const pictures = [
  two('R05-question-en', 'en', until('力')),
  two('R05-question-ja', 'ja', until('力')),
  two('R05-end-en', 'en', round),
  two('R05-end-ja', 'ja', round),
];
