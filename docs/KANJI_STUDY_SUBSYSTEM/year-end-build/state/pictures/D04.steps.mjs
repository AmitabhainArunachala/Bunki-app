/** D04: the column of characters at the right edge of the first screen, and the sign that reports a fault. */
const repo = process.env.KANJI_REPO;
const { realFirstScreen, skyEngine } = await import(
  `file://${repo}/scripts/prototype/kanji-checks/lib.mjs`
);
const sky = async (page) => {
  await skyEngine(page);
  await page.locator('#bunki-sky .tools button').first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(4000);
};
const low = async (page) => {
  await sky(page);
  await page.setViewportSize({ width: 390, height: 664 });
  await page.waitForTimeout(3000);
};
export const pictures = [
  {
    name: 'D04-first-screen-en',
    lang: 'en',
    go: '',
    init: realFirstScreen,
    before: sky,
    after: sky,
  },
  {
    name: 'D04-first-screen-ja',
    lang: 'ja',
    go: '',
    init: realFirstScreen,
    before: sky,
    after: sky,
  },
  { name: 'D04-low-window-en', lang: 'en', go: '', init: realFirstScreen, before: low, after: low },
];
