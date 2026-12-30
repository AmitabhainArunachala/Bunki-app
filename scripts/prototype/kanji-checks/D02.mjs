/** D02 · kanji-row-in-learn. Learn has a row for kanji. It opens the Wall, and Back leads to Learn again.
 *
 * What a change must give this check: a row or button on the Learn page whose words begin with "Kanji" or 「漢字」. Not
 * meant are the chips that choose what a timed practice holds ("Kanji only"): they carry `aria-pressed`; nor the
 * Lessons row, which may well be named for its kanji lessons one day. Back is meant
 * both ways a learner has it: the Wall's own way out, and one Back of the phone.
 * How it could be true for nothing, and what stands against that: a row that only says "Kanji" and leads to a list, or a
 * hidden one. The row has to be pressable where it stands, and the Wall has to cover the phone after the press. */
/* global document, history */
import { canBePressed, comes, leaveWall, wallGone, wallShows } from './lib.mjs';

export const check = {
  id: 'D02',
  needs: 'browser',
  async run(t) {
    const { page } = await t.open({ go: '?room=dojo' });
    const inLearn = (timeout) =>
      comes(
        page,
        () => document.body.dataset.view === 'dojo' && !document.querySelector('#sheet'),
        null,
        timeout,
      );
    await page.locator('#study-hall').waitFor({ state: 'visible' });
    const rows = page
      .locator('#app')
      .locator('button:visible:not([aria-pressed]):not([data-study-door="lessons"]), a:visible')
      .filter({ hasText: /^\s*(?:Kanji\b|漢字)/iu });
    const count = await rows.count();
    let row = null;
    const names = [];
    for (let i = 0; i < count; i++) {
      names.push((await rows.nth(i).innerText()).replace(/\s+/gu, ' ').trim());
      if (!row && (await canBePressed(rows.nth(i)))) row = rows.nth(i);
    }
    if (!row) {
      if (names.length)
        return { ok: false, saw: `the row "${names[0]}" in Learn cannot be pressed` };
      const all = await page.locator('#study-hall button.study-door').allInnerTexts();
      if (!all.length) throw new Error('the rows of Learn were not found');
      return {
        ok: false,
        saw: `Learn has no row that begins with Kanji among its ${all.length} rows`,
      };
    }
    await row.tap();
    if (!(await wallShows(page)))
      return { ok: false, saw: `the row "${names[0]}" in Learn does not open the Wall` };
    await t.shot(page);
    await leaveWall(page);
    if (!(await inLearn(5_000)))
      return { ok: false, saw: 'the way out of the Wall does not lead back to Learn' };
    await row.tap();
    if (!(await wallShows(page))) throw new Error('the Wall did not open a second time');
    await page.evaluate(() => history.back());
    const gone = await wallGone(page, 5_000);
    if (!gone || !(await inLearn(5_000)))
      return {
        ok: false,
        saw: `one Back of the phone from the Wall ${gone ? 'leaves Learn too' : 'leaves the Wall standing'}`,
      };
    return { ok: true, saw: `Learn's row "${names[0]}" opens the Wall, and Back leads to Learn` };
  },
};
