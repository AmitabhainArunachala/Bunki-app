/** R11 · living-world-counts-its-questions. When the Living World says how many short questions the practice has, that is
 * how many it asks.
 *
 * A question is a step in which the learner has to answer: choose one of several, or type. A step that only shows
 * something and goes on is no question. What a change must give this check: the announcement keeps its place beside the
 * practice button (`data-el="to-master-note"`), and the panels of the practice keep `data-spanel`. A note that names no
 * number promises none and is fine.
 * How it could be true for nothing, and what stands against that: one kind of kanji can be right while the other is
 * wrong. So two kanji with a built scene and two without are practised to the end. */
/* global CustomEvent, dispatchEvent, document, window */
import { comes } from './lib.mjs';

const KANJI = ['清', '晴', '海', '森'];
const NUMBERS = Object.fromEntries(
  [
    ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'],
    [...'一二三四五六七八九十'],
  ].flatMap((words) => words.map((word, i) => [word, i + 1])),
);

const announced = (note) => {
  const word =
    /\d+|\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\b|[一二三四五六七八九十](?=つ|問|$)/iu.exec(
      note,
    )?.[0];
  return word ? (NUMBERS[word.toLowerCase()] ?? Number(word)) : null;
};

/** Goes through the practice of one kanji and counts the steps that wait for an answer. */
async function practise(page) {
  let asked = 0;
  const steps = [];
  for (let i = 0; i < 6; i++) {
    const panel = page
      .locator('.lw-dialog [data-spanel]:visible, dialog [data-spanel]:visible')
      .first();
    await panel.waitFor({ state: 'visible' });
    const step = await panel.getAttribute('data-spanel');
    if (steps.includes(step)) throw new Error(`the practice stands still at step ${step}`);
    steps.push(step);
    const choices = panel.locator('[data-el$="-choices"] button:visible');
    const field = panel.locator('input:visible:enabled, textarea:visible:enabled');
    const answers = (await choices.count()) > 1 || (await field.count()) > 0;
    if (answers) asked += 1;
    if (await field.count()) return { asked, steps }; // the recall is the last one
    const next = panel.locator('[data-act$="-next"]:visible').first();
    if ((await choices.count()) > 1)
      for (let k = 0; k < (await choices.count()); k++) {
        if ((await next.count()) || !(await panel.isVisible())) break;
        await choices.nth(k).tap();
        await page.waitForTimeout(80);
      }
    else if (await next.count()) await next.tap();
    else return { asked, steps };
    if ((await panel.isVisible()) && (await next.count())) await next.tap().catch(() => {});
    await comes(
      page,
      (old) =>
        ![...document.querySelectorAll(`[data-spanel="${old}"]`)].some(
          (node) => node.getClientRects().length,
        ),
      step,
      5_000,
    );
  }
  return { asked, steps };
}

/** The scene is left out, as on a phone that cannot draw it: the practice asks the same and does not wait for it. */
function noScene() {
  const canvas = window.HTMLCanvasElement.prototype;
  const getContext = canvas.getContext;
  canvas.getContext = function (kind, ...rest) {
    return /webgl/u.test(kind) ? null : getContext.call(this, kind, ...rest);
  };
}

export const check = {
  id: 'R11',
  needs: 'browser',
  async run(t) {
    const wrong = [];
    const right = [];
    for (const ch of KANJI) {
      const { page, context } = await t.open({ go: `?kanji=${ch}`, init: noScene });
      await page.locator('#sheet').waitFor({ state: 'visible' });
      await page.evaluate(
        (char) =>
          dispatchEvent(
            new CustomEvent('bunki:sky-dive', { detail: { kind: 'kanji', char, stage: 'deeper' } }),
          ),
        ch,
      );
      // a kanji with a scene opens on its story; the announcement stands one step further, beside its parts
      const line = page.locator('[data-el="to-master-note"]').first();
      const start = page.locator('[data-act="to-master"]:visible').first();
      await start.waitFor({ state: 'visible' });
      if (!(await line.isVisible())) await page.locator('.lw-tab[data-view="craft"]').first().tap();
      await line.waitFor({ state: 'visible' });
      const note = (await line.innerText()).trim();
      await t.shot(page, ch);
      const says = announced(note);
      await start.tap();
      const { asked } = await practise(page);
      if (!asked) throw new Error(`the practice of ${ch} asked nothing`);
      if (says !== null && says !== asked) wrong.push(`${ch} says "${note}" and asks ${asked}`);
      else right.push(`${ch} ${asked}`);
      await context.close();
    }
    return {
      ok: !wrong.length,
      saw: wrong.length
        ? `the practice announces another number than it asks: ${wrong.join('; ')}`
        : `the practice asks as many questions as it announces (${right.join(', ')})`,
    };
  },
};
