/** R03, R04, L03: the writing studio of the kanji Wall. */
const studio = (ch, answer) => async (page) => {
  // the studio lies inside the Wall, so the Wall is opened first
  await page.waitForFunction(() => window.__BUNKI_POSTER__, null, { timeout: 60_000 });
  await page.evaluate(() => window.__BUNKI_POSTER__.open());
  await page.locator('#bunki-poster-root [data-el="search"]').waitFor({ state: 'visible' });
  await page.evaluate((one) => window.__BUNKI_POSTER__.openPractice(one), ch);
  const room = page.locator('.kp-at-overlay');
  await room.waitFor({ state: 'visible' });
  if (answer) {
    // the word that is asked first may be another one: go on until the marked word stands there
    for (let i = 0; i < 12; i++) {
      const word = (await room.locator('.kp-at-word-box').innerText()).replace(/\s+/gu, '');
      if (word.includes(answer.word)) break;
      await room.locator('[data-at="read-reveal"]').click();
      await room.locator('[data-at="read-next"]').click();
    }
    await room.locator('[data-at-read-in]').fill(answer.reading);
    await room.locator('[data-at-read-form] [type="submit"]').click();
    await room.locator('.kp-at-main').evaluate((part) => {
      part.scrollTop = part.scrollHeight;
    });
  }
  await page.waitForTimeout(1200);
};
const five = studio('誤');
const marked = studio('本', { word: '～本', reading: 'ほん' });
const both = studio('回', { word: '回る、回す', reading: 'まわる、まわす' });
export const pictures = [
  { name: 'studio-level-en', lang: 'en', go: '', before: five, after: five },
  { name: 'studio-level-ja', lang: 'ja', go: '', before: five, after: five },
  { name: 'studio-hon-en', lang: 'en', go: '', before: marked, after: marked },
  { name: 'studio-both-en', lang: 'en', go: '', before: both, after: both },
];
