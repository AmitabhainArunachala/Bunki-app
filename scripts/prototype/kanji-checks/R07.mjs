/** R07 · level-lists-are-honest. In the reference library no list of kanji is offered that has nothing in it, and the
 * number a list promises is the number of kanji it shows.
 *
 * What a change must give this check: the library keeps its cards (`.reference-level`, with the number printed), its
 * rows (`.reference-entry`), the line above them ("1–100 of 858") and the button to the last page. A list that cannot be
 * pressed is not offered.
 * How it could be true for nothing, and what stands against that: lists could simply be taken away. So the ten levels
 * of the Kanji Kentei and the JLPT levels that have kanji today still have to be there. Every list is opened, and the
 * rows are counted on its first and on its last page; nothing is asked of the names of the lists but their level. */
/* global document, requestAnimationFrame */
const JLPT = ['N1', 'N2', 'N4', 'N5'];
const KENTEI = 10;

export const check = {
  id: 'R07',
  needs: 'browser',
  async run(t) {
    const { page, press } = await t.open({ go: '?room=dojo' });
    await press('[data-study-door="levels"]');
    await press('#reference-tab-kanji');
    await page.locator('.reference-level').first().waitFor({ state: 'visible' });
    await t.shot(page);
    // the page is walked from within: twenty lists by finger would take too long
    const lists = await page.evaluate(async () => {
      const settle = async (test) => {
        for (let i = 0; i < 240; i++) {
          const found = test();
          if (found) return found;
          await new Promise((next) => requestAnimationFrame(next));
        }
        throw new Error('a list of the library did not open or close');
      };
      const number = (text) => Number(text.replace(/,/gu, ''));
      const cards = () =>
        [...document.querySelectorAll('.reference-level')].filter(
          (card) =>
            card.getClientRects().length && !card.disabled && /kanji/iu.test(card.innerText),
        );
      const total = (await settle(cards)).length;
      const out = [];
      for (let i = 0; i < total; i++) {
        const card = (await settle(() => cards().length === total && cards()))[i];
        const says = card.innerText.replace(/\s+/gu, ' ').trim();
        const promised = /([\d,]+)\s*kanji/iu.exec(says)?.[1];
        const name = says.slice(0, says.indexOf(promised)).trim();
        card.click();
        const line = await settle(() => document.querySelector('#reference-results-count'));
        const rows = () => document.querySelectorAll('.reference-entry').length;
        const first = rows();
        const range = /([\d,]+)\D+([\d,]+)\D+([\d,]+)/u.exec(line.innerText);
        const stated = range
          ? number(range[3])
          : number(/[\d,]+/u.exec(line.innerText)?.[0] || '0');
        // the title above the list repeats the number
        const title = document.querySelector('#reference-library')?.innerText || '';
        const above = /([\d,]+)\s*kanji/iu.exec(title.replace(/\s+/gu, ' '))?.[1];
        let shown = first;
        if (first && first < stated) {
          const top = document.querySelector('.reference-entry');
          document.querySelector('#reference-page-last').click();
          await settle(() => !top.isConnected && rows());
          const last = document.querySelector('#reference-results-count').innerText;
          const from = number(/[\d,]+/u.exec(last)[0]);
          // whole pages before the last one, each as long as the first
          shown = (from - 1) % first === 0 ? from - 1 + rows() : NaN;
        }
        out.push({
          name,
          promised: number(promised),
          stated: above && number(above) !== stated ? number(above) : stated,
          shown,
        });
        document.querySelector('#reference-back').click();
        await settle(() => cards().length === total);
      }
      return out;
    });
    if (!lists.length) throw new Error('no list of kanji was found in the library');
    const wrong = lists.flatMap(({ name, promised, stated, shown }) =>
      !shown && !promised
        ? [`the list ${name} is offered and has nothing in it`]
        : shown !== promised || stated !== promised
          ? [
              `the list ${name} promises ${promised} kanji, says ${stated} when it is open and shows ${shown}`,
            ]
          : [],
    );
    const names = lists.map(({ name }) => name);
    const lost = JLPT.filter((level) => !names.some((name) => name.includes(level)));
    if (lost.length) wrong.push(`the lists ${lost.join(', ')} are gone`);
    const graded = lists.filter(({ name }) => /grade|kentei|kanken|級/iu.test(name)).length;
    if (graded < KENTEI) wrong.push(`only ${graded} lists of the Kanji Kentei are left`);
    return {
      ok: !wrong.length,
      saw: wrong.length
        ? `${wrong.slice(0, 3).join('; ')} (${lists.length} lists looked at)`
        : `all ${lists.length} lists of kanji have something in them and show as many kanji as they promise`,
    };
  },
};
