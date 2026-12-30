/** D01: the Kanji Wall in the menu of a tab, and the Wall over that tab. */
const menu = (page, lib) => lib.openMenu(page);
const wall = async (page, lib) => {
  await lib.openMenu(page);
  await page.locator('#nav-wall').tap();
  if (!(await lib.wallShows(page))) throw new Error('the Wall did not open');
  await page.waitForTimeout(1500);
};
export const pictures = [
  { name: 'D01-menu-en', go: '?room=dojo', before: menu, after: menu },
  { name: 'D01-menu-ja', lang: 'ja', go: '?room=dojo', before: menu, after: menu },
  { name: 'D01-wall-en', go: '?room=dojo', after: wall },
];
