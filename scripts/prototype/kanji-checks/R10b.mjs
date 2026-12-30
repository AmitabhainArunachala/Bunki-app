/** R10b · course-offers-its-kanji-to-review. At the end of a unit of the kanji course one press puts the unit's kanji
 * into Review, and nothing goes there without it.
 *
 * What a change must give this check: on the closing screen of a unit one button whose words speak of adding to Review
 * ("Add these 4 kanji to Review", 復習に入れる). Its id is free.
 * How it could be true for nothing, and what stands against that: the button could do nothing, or add rows of a kind of
 * its own, or a second row for a kanji the learner has. So the study record is read before and after the press. One of
 * the four kanji is saved already and has to keep its one row; each of the others has to get the row that Save and then
 * Review on a kanji's own page makes, no more and no less. All four have to be started, or Review never shows them. Words of the unit are not added. */
/* global document */
import { comes } from './lib.mjs';
import { learner } from './learner.mjs';

const UNIT = '日月明田';
const HAD = '日';

const kindOf = (row) => JSON.stringify(Object.keys(row).sort());

/** Reads the record when it holds what is waited for and has been the same for half a second, or after ten seconds. */
async function settled(page, read, enough) {
  let last = '';
  let since = Date.now();
  for (const until = since + 10_000; ;) {
    const own = await read(page);
    const now = JSON.stringify([own.taken, own.srs]);
    if (now !== last) [last, since] = [now, Date.now()];
    if ((enough(own) && Date.now() - since >= 500) || Date.now() > until) return own;
    await page.waitForTimeout(100);
  }
}

export const check = {
  id: 'R10b',
  needs: 'browser',
  async run(t) {
    const { readAppRecord } = await t.load('prototypes/corridor/tools/record-test-support.mjs');
    const { page, press } = await t.open({ go: '?room=dojo', record: learner({ saved: HAD }) });
    await press('[data-study-door="lessons"]');
    await page.locator('#kanji-course-menu button').filter({ hasText: UNIT }).first().tap();
    await press('#kanji-course-preview');
    // every question is answered by asking for its answer; what counts here is the end
    for (let i = 0; i < 40 && !(await page.locator('#kanji-course-retake').count()); i++) {
      const next = page.locator('#kanji-course-next');
      const here = await page.locator('#app main').first().innerText();
      await ((await next.count()) ? next : page.locator('#kanji-course-reveal')).tap();
      await comes(
        page,
        (old) => document.querySelector('#app main').innerText !== old,
        here,
        5_000,
      );
    }
    await page.locator('#kanji-course-retake').waitFor({ state: 'visible', timeout: 5_000 });
    await t.shot(page);
    // the learner keeps the result first; that alone adds nothing, and the screen says so
    if (await page.locator('#kanji-course-keep-result').count()) {
      await press('#kanji-course-keep-result');
      await comes(page, () => !document.querySelector('#kanji-course-keep-result'), null, 3_000);
    }
    const offers = page
      .locator('#app main')
      .locator('button:visible:enabled')
      .filter({ hasText: /review|復習/iu })
      .filter({ hasText: /\b(?:add|put|save|send|keep|start)\b|入れ|加え|追加|送る|登録|始め/iu });
    const count = await offers.count();
    if (!count)
      return {
        ok: false,
        saw: `the end of the unit ${UNIT} offers no way to put its kanji into Review`,
      };
    if (count > 1)
      return {
        ok: false,
        saw: `the end of the unit ${UNIT} offers Review ${count} times, not once`,
      };
    const before = await readAppRecord(page);
    if (before.taken.length !== 1)
      return {
        ok: false,
        saw: `${before.taken.length - 1} rows were added before the offer was pressed`,
      };
    const says = (await offers.first().innerText()).replace(/\s+/gu, ' ').trim();
    await offers.first().tap();
    const after = await settled(page, readAppRecord, (own) => own.taken.length >= UNIT.length);
    const screen = await page.locator('#app main').first().innerText();

    // the row that the app's own way in makes: a kanji's page, Save, Review
    const other = await t.open({ go: `?kanji=${UNIT[1]}` });
    await other.press('#sheet-take');
    await other.press('#mini-review');
    const own = await settled(other.page, readAppRecord, ({ taken }) => taken.length);
    const model = own.taken.find((one) => one.t === 'kanji' && one.id === UNIT[1]);
    if (!model) throw new Error('Save and Review on the kanji page made no row');

    const wrong = [];
    for (const ch of UNIT) {
      const rows = after.taken.filter((row) => row.t === 'kanji' && row.id === ch);
      if (rows.length !== 1) wrong.push(`${ch} has ${rows.length} rows`);
      else if (ch !== HAD && kindOf(rows[0]) !== kindOf(model))
        wrong.push(`the row of ${ch} is not the one the kanji page makes`);
      else if (!Number.isFinite(rows[0].started) && !after.srs?.[`kanji:${ch}`])
        wrong.push(`${ch} is saved and not started, so Review never shows it`);
    }
    if (after.taken.length !== UNIT.length)
      wrong.push(`the record holds ${after.taken.length} saved things, not ${UNIT.length}`);
    const denial =
      /[^.。\n]*(?:\bno (?:review )?cards? (?:was|were) added|追加していません)[^.。\n]*/iu;
    if (denial.test(screen)) wrong.push(`the screen still says "${denial.exec(screen)[0].trim()}"`);
    return {
      ok: !wrong.length,
      saw: wrong.length
        ? `after "${says}" ${wrong.slice(0, 3).join(', ')}`
        : `"${says}" at the end of the unit gives each of ${UNIT} its one row in Review; before the press there was none new`,
    };
  },
};
