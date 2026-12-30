/** V01, V02, V03: the line for waiting kanji on Today, and the end of a kanji sitting. */
const repo = process.env.KANJI_REPO;
const { learner } = await import(`file://${repo}/scripts/prototype/kanji-checks/learner.mjs`);
const { openReviewHome, startKanjiSitting, answerCards, comes } = await import(
  `file://${repo}/scripts/prototype/kanji-checks/lib.mjs`
);
const home = async (page) => {
  await openReviewHome(page);
  await page.waitForTimeout(1200);
};
// The sitting's time is up after the second card: the page's clock is put forward, as in the check of V03.
const over = async (page) => {
  await page.locator('.focus-chip', { hasText: /^\s*5/u }).tap();
  await startKanjiSitting(page);
  await answerCards(page, 2);
  await page.evaluate(() => {
    const Real = Date;
    const ahead = 6 * 60_000;
    globalThis.Date = new Proxy(Real, {
      construct: (target, args) =>
        args.length ? new target(...args) : new target(target.now() + ahead),
      get: (target, key) => (key === 'now' ? () => target.now() + ahead : Reflect.get(target, key)),
    });
  });
  await comes(page, () => !document.querySelector('#reveal'), null, 3_000);
  await answerCards(page, 60);
  await page.waitForTimeout(2500);
};
const waiting = learner({ due: '日月火水', dueWords: ['学校', '電車'] });
const sitting = learner({ due: '日月火', dueWords: ['学校'] });
export const pictures = [
  { name: 'V-today-en', lang: 'en', go: '?room=tray', record: waiting, before: home, after: home },
  { name: 'V-today-ja', lang: 'ja', go: '?room=tray', record: waiting, before: home, after: home },
  { name: 'V-end-en', lang: 'en', go: '?room=dojo', record: sitting, before: over, after: over },
  { name: 'V-end-ja', lang: 'ja', go: '?room=dojo', record: sitting, before: over, after: over },
];
