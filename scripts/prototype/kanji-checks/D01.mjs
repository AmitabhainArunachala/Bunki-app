/** D01 · wall-door-lasting. Wherever the learner is, the menu leads to the Wall, and closing the Wall brings them back to
 * where they were.
 *
 * What a change must give this check: the menu's row for the Wall keeps the id the seed names, `#nav-wall`. The tabs are
 * found by their ids in `#primary-tabs`. Review is no tab of its own today: it is the menu's Review row, and that is how
 * it is reached here. The tab "SRS Study Room" is left out: it is another app in a frame over the whole phone, with a bar
 * of its own and without Bunki's menu.
 * How it could be true for nothing, and what stands against that: the row could stand on one tab only, or stand there
 * without leading anywhere. So it is pressed on all six, and each time the Wall has to cover the phone and the same tab
 * has to be there again after the Wall's own way out. */
/* global document */
import { canBePressed, closeMenu, comes, leaveWall, openMenu, wallShows } from './lib.mjs';

/** What is pressed to get there, and the name the app gives the place. */
const TABS = [
  ['Today', '#tab-today', 'tray'],
  ['Read', '#tab-read', 'shelf'],
  ['Learn', '#tab-learn', 'dojo'],
  ['Words', '#tab-words', 'search'],
  ['Me', '#tab-me', 'me'],
  ['Review', '#nav-review', 'tray'],
];

export const check = {
  id: 'D01',
  needs: 'browser',
  async run(t) {
    const { page, press } = await t.open({ go: '?room=dojo' });
    const stands = (view, timeout) =>
      comes(page, (name) => document.body.dataset.view === name, view, timeout);
    const missing = [];
    const dead = [];
    const lost = [];
    for (const [name, door, view] of TABS) {
      if (door === '#nav-review') await openMenu(page);
      await press(door);
      if (!(await stands(view, 15_000))) throw new Error(`${name} did not open`);
      await openMenu(page);
      const row = page.locator('#nav-wall');
      if (!(await row.count()) || !(await canBePressed(row.first()))) {
        missing.push(name);
        await closeMenu(page);
        continue;
      }
      await row.first().tap();
      if (!(await wallShows(page))) {
        dead.push(name);
        break;
      }
      await leaveWall(page);
      if (!(await stands(view, 5_000)) || (await page.locator('#sheet:visible').count()))
        lost.push(name);
    }
    const ok = !missing.length && !dead.length && !lost.length;
    if (ok) await t.shot(page);
    return {
      ok,
      saw: ok
        ? 'the menu has the Wall on all 5 tabs and on Review, it opens, and closing it returns to the same place'
        : [
            missing.length && `no row for the Wall in the menu on ${missing.join(', ')}`,
            dead.length && `the row does not open the Wall on ${dead.join(', ')}`,
            lost.length && `closing the Wall does not return to ${lost.join(', ')}`,
          ]
            .filter(Boolean)
            .join('; '),
    };
  },
};
