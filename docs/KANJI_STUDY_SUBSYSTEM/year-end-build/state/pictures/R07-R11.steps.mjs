/** R07: the kanji lists of the reference library. R11: what the practice inside a kanji says it will ask. */
const press = (page, selector) => page.locator(selector).first().tap();
const lists = async (page) => {
  await press(page, '[data-study-door="levels"]');
  await press(page, '#reference-tab-kanji');
  const first = page.locator('.reference-level').first();
  await first.waitFor({ state: 'visible' });
  // the five levels stand at the head of the list; the one that was empty is the third
  await first.evaluate((row) => {
    row.scrollIntoView({ block: 'center' });
  });
  await page.waitForTimeout(800);
};
function noScene() {
  const canvas = window.HTMLCanvasElement.prototype;
  const getContext = canvas.getContext;
  canvas.getContext = function (kind, ...rest) {
    return /webgl/u.test(kind) ? null : getContext.call(this, kind, ...rest);
  };
}
const craft = async (page) => {
  await page.locator('#sheet').waitFor({ state: 'visible' });
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent('bunki:sky-dive', { detail: { kind: 'kanji', char: '海', stage: 'deeper' } }),
    ),
  );
  const line = page.locator('[data-el="to-master-note"]').first();
  await page.locator('[data-act="to-master"]:visible').first().waitFor({ state: 'visible' });
  if (!(await line.isVisible())) await page.locator('.lw-tab[data-view="craft"]').first().tap();
  await line.waitFor({ state: 'visible' });
  await line.scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
};
export const pictures = [
  { name: 'R07-lists-en', lang: 'en', go: '?room=dojo', before: lists, after: lists },
  { name: 'R07-lists-ja', lang: 'ja', go: '?room=dojo', before: lists, after: lists },
  {
    name: 'R11-craft-en',
    lang: 'en',
    go: '?kanji=%E6%B5%B7',
    init: noScene,
    before: craft,
    after: craft,
  },
  {
    name: 'R11-craft-ja',
    lang: 'ja',
    go: '?kanji=%E6%B5%B7',
    init: noScene,
    before: craft,
    after: craft,
  },
];
