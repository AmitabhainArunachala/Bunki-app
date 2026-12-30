/** L02 · level-view-from-existing-counts. On the Wall a learner opens one view of the twelve levels and sees for each how
 * many kanji it has, how many of them are in Review, how many of those are due, and how they stand: learning, growing, strong.
 *
 * What a change must give this check:
 *   data-act="open-levels"   the control that opens the view; it can be seen on the Wall, or in one of its menus or trays
 *   data-el="levels"         the view
 *   data-level="10級"        one row for each level, in the order of the levels, 10級 first
 *   data-count="total", "review", "due", "learning", "growing", "strong"   the element of each number in its row
 * The numbers are read as they stand on the screen.
 * How it could be true for nothing: zeros, or numbers from a tally of its own. So the record is invented with kanji in
 * every state on five levels, and the numbers have to be those of the app's own answer about each kanji,
 * getKanjiStanding, sorted by the steps of the Wall's tiers: strong from 21 days, growing from 4, learning before that,
 * and due when it can be served now. Kanji that are saved and not started are in no count.
 * No number falls with time. A kanji that falls due keeps its step, so due stands beside the three steps and not in the
 * place of one, and the steps together are the kanji in Review. The same learner is looked at once more thirty days later
 * with no answer given in between: only the number that is due may have changed.
 * (Until 30 December 2026 this check asked for the tiers one beside the other. There a kanji leaves "strong" on the day it
 * falls due, and the number drops although nothing was forgotten.)
 * The view may not judge. One level of the record is strong to its last kanji: its row has to look like every other, and
 * no word of the view may say done, passed or how many percent. And the count of places that judge the learner
 * (scripts/ci/four-walls.mjs) may not be higher than at the ground. */
/* global document */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GROUND, runScript, some } from './source.mjs';
import { openWall, wallLearner } from './wall.mjs';

const COUNTS = ['total', 'review', 'due', 'learning', 'growing', 'strong'];
const JUDGING =
  /\b(?:finish\w*|complet\w*|master(?:ed|y)|pass(?:ed)?|done|clear(?:ed)?|achiev\w*|goal|next level)\b|%|％|完了|達成|修了|合格|制覇|習得|目標/iu;

/** Runs in the page: each row of the view, its numbers, and its make without its numbers. */
function read() {
  const view = document.querySelector('#bunki-poster-root [data-el="levels"]');
  const rows = [...view.querySelectorAll('[data-level]')].map((row) => {
    const counts = {};
    for (const one of row.querySelectorAll('[data-count]'))
      counts[one.dataset.count] = Number(
        /\d[\d,]*/u.exec(one.innerText)?.[0].replace(/,/gu, '') ?? NaN,
      );
    const make = [row, ...row.querySelectorAll('*')].map(
      (node) => `${node.localName}.${node.className?.baseVal ?? node.className}`,
    );
    return {
      level: row.dataset.level,
      counts,
      named: row.innerText.includes(row.dataset.level),
      shown: row.checkVisibility(),
      make: make.join(' '),
      words: row.innerText
        .replace(row.dataset.level, '')
        .replace(/[\d,\s]+/gu, ' ')
        .trim(),
    };
  });
  return { rows, text: view.innerText };
}

export const check = {
  id: 'L02',
  needs: 'browser',
  async run(t) {
    const { out, err } = await runScript(t, ['scripts/ci/four-walls.mjs', GROUND]);
    const judges = `${out}${err}`
      .split(/\n|%0A/u)
      .find((line) => line.includes('places that judge the learner'));
    if (!judges) throw new Error('the count of judging places could not be read');
    const [was, now = was] = judges.match(/\d+/gu).map(Number);

    // the kanji of each level, by the table of the levels in the built site
    const table = JSON.parse(readFileSync(join(t.site, 'sky/star7/wall.json'), 'utf8')).wall;
    const order = table.levels;
    const sets = Object.fromEntries(order.map((level) => [level, []]));
    [...table.chars].forEach((char, at) => sets[order[table.tiers[at] - 1]].push(char));
    const part = (level, from, to) => sets[level].slice(from, to);
    const groups = {
      strong: [...sets['10級'].slice(5), ...part('9級', 0, 3), ...part('2級', 0, 1)],
      dueStrong: [...part('10級', 0, 5), ...part('8級', 5, 9)],
      dueLearning: [...part('5級', 8, 11)],
      due: [...part('9級', 3, 8), ...part('8級', 0, 2), ...part('準2級', 4, 7)],
      growing: [...part('9級', 8, 12), ...part('5級', 0, 6)],
      learning: [...part('9級', 12, 14), ...part('8級', 2, 5)],
      started: [...part('5級', 6, 8)],
      saved: [...part('9級', 14, 24), ...part('2級', 1, 9)],
    };
    const tally = (level, later = false) => {
      const count = (...names) =>
        names.flatMap((name) => groups[name]).filter((one) => sets[level].includes(one)).length;
      const steps = {
        learning: count('learning', 'started', 'dueLearning'),
        growing: count('growing', 'due'),
        strong: count('strong', 'dueStrong'),
      };
      return {
        total: sets[level].length,
        review: steps.learning + steps.growing + steps.strong,
        due: count('due', 'dueStrong', 'dueLearning', ...(later ? ['growing', 'learning'] : [])),
        ...steps,
      };
    };

    /** The Wall as this learner meets it so many days after the record was made, and the control that opens the view. */
    const visit = async (days) => {
      const { page } = await openWall(t, { record: wallLearner(groups, days) });
      return { page, door: page.locator('#bunki-poster-root [data-act="open-levels"]').first() };
    };
    const view = async ({ page, door }) => {
      if (!(await door.isVisible())) {
        const menu = await door.evaluate((node) => {
          const pop = node.closest('.kp-pop, .kp-tray');
          return pop?.id
            ? `[aria-controls="${pop.id}"]`
            : `[data-pop="${pop?.dataset.el?.replace('pop-', '')}"]`;
        });
        await page.locator(`#bunki-poster-root ${menu}`).first().tap();
      }
      await door.tap();
      await page.locator('#bunki-poster-root [data-el="levels"]').waitFor({ state: 'visible' });
      return page.evaluate(read);
    };

    const today = await visit(0);
    const judged =
      now > was ? `; places that judge the learner: ${was} at the ground, ${now} now` : '';
    if (!(await today.door.count()))
      return { ok: false, saw: `no control on the Wall opens a view of the levels${judged}` };
    // the invented record says what it is meant to, by the app's own answer
    const stands = await today.page.evaluate(() =>
      Object.fromEntries(
        globalThis.__BUNKI_POSTER__.data.items
          .filter(({ kanjiStudy }) => kanjiStudy.enrolled)
          .map(({ char, srsTier }) => [char, srsTier]),
      ),
    );
    const tiers = {
      strong: 'mastered',
      due: 'due',
      dueStrong: 'due',
      dueLearning: 'due',
      growing: 'growing',
      learning: 'learning',
      started: 'learning',
    };
    for (const [group, tier] of Object.entries(tiers))
      for (const one of groups[group])
        if (stands[one] !== tier) throw new Error(`${one} was to be ${tier} and is ${stands[one]}`);
    const { rows, text } = await view(today);
    await t.shot(today.page);

    const faults = [];
    if (rows.map(({ level }) => level).join() !== order.join())
      faults.push(
        `the rows are ${
          some(
            rows.map(({ level }) => level),
            12,
          ) || 'none'
        }, not the ${order.length} levels in order`,
      );
    const unseen = rows.filter(({ named, shown }) => !named || !shown).map(({ level }) => level);
    if (unseen.length) faults.push(`rows without their level's name: ${some(unseen)}`);
    const compare = (seen, later) => {
      for (const { level, counts } of seen) {
        if (!sets[level]) continue;
        const truth = tally(level, later);
        const wrong = COUNTS.filter((one) => counts[one] !== truth[one]);
        if (wrong.length)
          faults.push(
            `${level}${later ? ' thirty days later' : ''}: ${wrong.map((one) => `${one} ${counts[one] ?? 'missing'} for ${truth[one]}`).join(', ')}`,
          );
      }
    };
    compare(rows, false);
    compare((await view(await visit(30))).rows, true);
    const makes = new Set(rows.map(({ make, words }) => `${make} ${words}`));
    if (makes.size > 1)
      faults.push('a level that is strong throughout, or empty, looks different from the others');
    const verdict = JUDGING.exec(text);
    if (verdict) faults.push(`the view judges: “${verdict[0]}”`);
    if (judged) faults.push(judged.slice(2));
    return {
      ok: !faults.length,
      saw: faults.length
        ? some(faults, 5)
        : `${rows.length} levels with ${COUNTS.length} numbers each, all as getKanjiStanding has them; the level that is strong throughout looks like the others; ${now} places judge the learner, as at the ground`,
    };
  },
};
