/* global HTMLMediaElement, MutationObserver, document, window */
// Presses everything on the finished page that speaks or is a button, at phone size, and hears what each one says.
import { openCard } from './browser.mjs';

export async function press(browser, path) {
  const { page, errors } = await openCard(browser, path, {
    scale: 1,
    calm: false,
    before: () => {
      window.said = [];
      window.changes = 0;
      new MutationObserver((list) => (window.changes += list.length)).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
      HTMLMediaElement.prototype.play = function () {
        window.said.push(this.title);
        return Promise.resolve();
      };
    },
  });
  const bad = [];
  const said = [];
  for (const el of await page.$$('[data-say], button, [role=button]')) {
    if (!(await el.isVisible()) || (await el.evaluate((e) => Boolean(e.closest('[inert]'))))) continue;
    const name = (await el.getAttribute('data-say')) || (await el.textContent()).trim() || (await el.getAttribute('aria-label')) || 'a button with no name';
    const count = () => page.evaluate(() => [window.said.length, window.changes]);
    const before = await count();
    // The middle of a tall column can lie between its characters, so a miss there is tried again on each character.
    let pressed = false;
    for (const spot of [el, ...(await el.$$('i:not(.rb)'))]) if ((pressed = await spot.click({ timeout: 1200 }).then(() => true, () => false))) break;
    await page.waitForTimeout(90);
    const after = await count();
    const heard = after[0] > before[0] ? await page.evaluate(() => window.said.at(-1)) : null;
    const speaks = (await el.getAttribute('data-say')) !== null;
    if (!pressed) bad.push(`"${name}" can’t be pressed: something covers it, or it never stops moving.`);
    else if (!heard && (speaks || after[1] === before[1])) bad.push(`"${name}" ${speaks ? 'says nothing' : 'says nothing and changes nothing in the page'} when pressed.${speaks ? ' It has no recording yet: studio voice <word>.' : ' Give it data-say, or let it set a class or an attribute.'}`);
    said.push({ press: name, heard });
  }
  if (!said.length) bad.push('Nothing on the page speaks. At least the word itself should.');
  const { wide, broken } = await page.evaluate(() => ({
    wide: document.documentElement.scrollWidth,
    broken: [...document.images].filter((i) => !i.naturalWidth).map((i) => i.getAttribute('src')),
  }));
  if (wide > 390) bad.push(`The page is ${wide} wide, and the phone is 390.`);
  for (const src of broken) bad.push(`The picture ${src} doesn’t load.`);
  for (const e of errors) bad.push(`The page throws: ${e}`);
  await page.close();
  return { bad, said };
}
