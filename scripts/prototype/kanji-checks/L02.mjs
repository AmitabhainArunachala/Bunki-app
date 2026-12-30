/** L02 · level-view-from-existing-counts. On the Wall a learner opens one view of the twelve levels and sees for each how
 * many kanji it has, how many of them are in Review, how many of those are due, and how they stand: learning, growing, strong.
 *
 * What a change must give this check:
 *   data-act="open-levels"   the control that opens the view; it can be seen on the Wall, or in one of its menus or trays
 *   data-el="levels"         the view
 *   data-level="10級"        one row for each level, in the order of the levels, 10級 first
 *   data-count="total", "review", "due", "learning", "growing", "strong"   the element of each number in its row
 * Beside each number stands its word, the one the Wall's own legend has for it (SRS_TIERS), in both languages: for the
 * three steps all before their numbers or all after them, and the same for "in Review" and "due".
 *
 * The numbers are the app's own answer about each kanji, getKanjiStanding, sorted by the steps of the Wall's tiers: strong
 * from 21 days, growing from 4, learning before that, by the longer of the days between two reviews and the stability; and
 * due when it can be served now.
 * No number falls with time. A kanji that falls due keeps its step, so due stands beside the three steps and not in the
 * place of one, and the steps together are the kanji in Review. The same learner is looked at once more thirty days later
 * with no answer given in between: only the number that is due may have changed, and nothing else that can be read.
 * The list is made anew each time it is opened, and it counts every kanji, whatever the Wall shows just then: at the end a
 * level is pressed, a kanji of another level is put into Review on the Wall, and the list is opened once more.
 * A kanji that the learner lets rest stays in Review with the step it has reached ("Paused in Review" is what its own panel
 * says) and is never due. Kanji that are saved and not started, or taken out of Review again, are in no count.
 * (Until 30 December 2026 this check asked for the tiers one beside the other. There a kanji leaves "strong" on the day it
 * falls due, and the number drops although nothing was forgotten.)
 *
 * How it could be true for nothing: zeros, or numbers from a tally of its own that only fits these kanji. So the invented
 * record has kanji in Review on every level, with cards on both sides of each border.
 * The view may not judge. One level of the record is strong to its last kanji with nothing due, and thirty days later half
 * of it is due: its row has to look like every other on both days, and no word of the view may say done, passed or how many
 * percent, neither one that can be seen nor one in a name for reading aloud (aria-label, aria-description, title, alt). No
 * number but the six may be seen in a row. And the count of places that judge the learner (scripts/ci/four-walls.mjs) may
 * not be higher than at the ground. */
/* global document */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GROUND, runScript, some } from './source.mjs';
import { CARDS, openWall, wallLearner } from './wall.mjs';

const COUNTS = ['total', 'review', 'due', 'learning', 'growing', 'strong'];
const JUDGING =
  /\b(?:finish\w*|complet\w*|master(?:ed|y)|pass(?:ed)?|done|clear(?:ed)?|achiev\w*|goal|next level)\b|%|％|完了|達成|修了|合格|制覇|習得|目標/iu;

/** Cards at the borders between two steps, and two whose days and stability lie on different sides of one. */
const BORDERS = {
  threeDays: [3, 3],
  fourDays: [4, 4],
  twentyDays: [20, 20],
  threeWeeks: [21, 21],
  steadier: [5, 5, 25],
  farther: [22, 22, 9],
  soon: [25, 25],
};
const KINDS = { ...CARDS, ...BORDERS };

/** The record: how many kanji of each level stand in which group, dealt from the first kanji of the level on. */
const DEALT = {
  '10級': { strong: 40, soon: 40 },
  '9級': {
    ...{ due: 5, threeDays: 1, fourDays: 2, twentyDays: 1, threeWeeks: 2, steadier: 1, farther: 1 },
    ...{ learning: 2, growing: 4, strong: 3, saved: 10 },
  },
  '8級': { due: 2, dueStrong: 4, learning: 3 },
  '7級': { resting: 2, restingStrong: 3, growing: 1 },
  '6級': { removed: 2, threeDays: 3, twentyDays: 2 },
  '5級': { growing: 6, started: 2, dueLearning: 3 },
  '4級': { learning: 1, removed: 1 },
  '3級': { fourDays: 1, restingStrong: 1 },
  準2級: { due: 3, threeWeeks: 1 },
  '2級': { strong: 1, saved: 8 },
  準1級: { strong: 2, due: 1 },
  '1級': { dueStrong: 1, learning: 2, farther: 1 },
};
const counted = (group) => group !== 'saved' && group !== 'removed';
const step = (group) => {
  const [days, , stability = days] = KINDS[group] ?? [0];
  return Math.max(days, stability) >= 21
    ? 'strong'
    : Math.max(days, stability) >= 4
      ? 'growing'
      : 'learning';
};
const isDue = (group, later = 0) =>
  counted(group) && !group.startsWith('resting') && KINDS[group]?.[1] <= later;

/** Runs in the page: the view, with each number replaced by its name, and each row's numbers and make. */
function read(names) {
  const view = document.querySelector('#bunki-poster-root [data-el="levels"]');
  const rows = [...view.querySelectorAll('[data-level]')];
  const numbers = rows.map((row) => {
    const counts = {};
    for (const one of row.querySelectorAll('[data-count]'))
      if (one.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
        const { count } = one.dataset;
        const number = Number(/\d[\d,]*/u.exec(one.innerText)?.[0].replace(/,/gu, '') ?? NaN);
        counts[count] = count in counts ? NaN : number; // two of one name: nobody can know which one counts
      }
    return counts;
  });
  // only the number itself gives way to its name; what stands beside it, or in a counter of another name, is read and judged
  for (const one of view.querySelectorAll('[data-count]')) {
    const inside = document.createTreeWalker(one, 4);
    while (names.includes(one.dataset.count) && inside.nextNode())
      if (/\d/u.test(inside.currentNode.data)) {
        inside.currentNode.data = inside.currentNode.data.replace(
          /\d[\d,]*/u,
          `<${one.dataset.count}>`,
        );
        break;
      }
  }
  return {
    text: view.innerText,
    aloud: [view, ...view.querySelectorAll('*')]
      .flatMap((node) =>
        ['aria-label', 'aria-description', 'title', 'alt'].map((name) => node.getAttribute(name)),
      )
      .filter(Boolean)
      .join('\n'),
    rows: rows.map((row, at) => {
      const plain = (text) => text.replaceAll(row.dataset.level, '').replace(/\s+/gu, ' ').trim();
      return {
        level: row.dataset.level,
        named: row.innerText.includes(row.dataset.level) && row.checkVisibility(),
        counts: numbers[at],
        words: plain(row.innerText),
        make: [row, ...row.querySelectorAll('*')]
          .map((node) =>
            [node.localName, ...[...node.attributes].map((one) => `${one.name}=${one.value}`)]
              .map((one) => plain(one).replace(/-?\d[\d,]*/gu, '0'))
              .join(' '),
          )
          .join('\n'),
      };
    }),
  };
}

/** Which of the counts a stretch of text names. A longer word goes first: 定着 also stands in 定着中. */
const namesIn = (words, text) => {
  let rest = text.toLowerCase();
  return words
    .filter(([word]) => {
      const there = rest.includes(word);
      rest = rest.replaceAll(word, ' ');
      return there;
    })
    .map(([, name]) => name);
};
/** The numbers of a row that do not have their word beside them. */
function misnamed(words, text) {
  const parts = text.split(/<(\w+)>/u); // words, a number's name, words, …
  const beside = (name, side) =>
    namesIn(words, parts[parts.indexOf(name, 1) + side] ?? '').includes(name);
  return [
    ['review', 'due'],
    ['learning', 'growing', 'strong'],
  ].filter((group) => ![-1, 1].some((side) => group.every((name) => beside(name, side))));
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
    const groups = {};
    const standing = new Map();
    for (const [level, dealt] of Object.entries(DEALT)) {
      const hand = [...sets[level]];
      for (const [group, many] of Object.entries(dealt))
        for (const char of hand.splice(0, many)) {
          (groups[group] ??= []).push(char);
          standing.set(char, group);
        }
    }
    const tally = (level, later) => {
      const inReview = sets[level]
        .map((char) => standing.get(char))
        .filter((one) => one && counted(one));
      const on = (name) => inReview.filter((one) => step(one) === name).length;
      return {
        total: sets[level].length,
        review: inReview.length,
        due: inReview.filter((one) => isDue(one, later)).length,
        learning: on('learning'),
        growing: on('growing'),
        strong: on('strong'),
      };
    };
    const { SRS_TIERS } = await import(pathToFileURL(join(t.site, 'poster/poster-data.mjs')).href);
    const words = [
      ['in review', 'review'],
      ['復習中', 'review'],
      ...SRS_TIERS.filter(({ id }) =>
        ['due', 'learning', 'growing', 'mastered'].includes(id),
      ).flatMap(({ id, short, shortJa, labelJa }) =>
        // the Japanese ones are missing until the Wall is Japanese; the row then says that there is no list, and not "broken"
        [short, shortJa, labelJa]
          .filter(Boolean)
          .map((word) => [word.toLowerCase(), id === 'mastered' ? 'strong' : id]),
      ),
    ].sort(([one], [other]) => other.length - one.length);

    /** The Wall as this learner meets it so many days after the record was made, and the control that opens the view. */
    const visit = async (daysAgo, lang = 'en') => {
      const record = wallLearner(groups, { daysAgo, cards: BORDERS });
      const { page } = await openWall(t, { record, lang });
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
      if (page === today.page) await t.shot(page);
      return page.evaluate(read, COUNTS);
    };

    const today = await visit(0);
    const judged =
      now > was ? `; places that judge the learner: ${was} at the ground, ${now} now` : '';
    if (!(await today.door.count()))
      return { ok: false, saw: `no control on the Wall opens a view of the levels${judged}` };
    // the invented record says what it is meant to, by the app's own answer
    const answers = await today.page.evaluate(() =>
      Object.fromEntries(
        globalThis.__BUNKI_POSTER__.data.items.map(({ char, kanjiStudy }) => [char, kanjiStudy]),
      ),
    );
    for (const [char, group] of standing) {
      const { enrolled, isServableDue, days, stability } = answers[char] ?? {};
      const [apart, , holds = apart] = KINDS[group] ?? [];
      const right =
        enrolled === counted(group) &&
        (!enrolled || isServableDue === isDue(group)) &&
        (!enrolled || !apart || (days === apart && stability === holds));
      if (!right)
        throw new Error(
          `${char} was to be ${group} and the app says ${JSON.stringify({ enrolled, isServableDue, days, stability })}`,
        );
    }

    const faults = [];
    const wantAll = (shown, when) => {
      const levels = shown.map(({ level }) => level);
      if (levels.join() !== order.join())
        faults.push(
          `the rows${when} are ${some(levels, 12) || 'none'}, not the ${order.length} levels in order`,
        );
    };
    const seen = [
      ['', 0, await view(today)],
      [' thirty days later', 30, await view(await visit(30))],
      [' in Japanese', 0, await view(await visit(0, 'ja'))],
    ];
    const [, , { rows, text }] = seen[0];
    for (const [when, later, one] of seen) {
      wantAll(one.rows, when);
      const unnamed = one.rows.filter(({ named }) => !named).map(({ level }) => level);
      if (unnamed.length) faults.push(`rows without their level's name${when}: ${some(unnamed)}`);
      for (const { level, counts } of one.rows) {
        if (!sets[level]) continue;
        const truth = tally(level, later);
        const wrong = COUNTS.filter((name) => counts[name] !== truth[name]);
        if (wrong.length)
          faults.push(
            `${level}${when}: ${wrong.map((name) => `${name} ${counts[name] ?? 'missing'} for ${truth[name]}`).join(', ')}`,
          );
      }
      const off = misnamed(words, one.rows[0]?.words ?? '');
      if (off.length)
        faults.push(`numbers without their word beside them${when}: ${off.flat().join(', ')}`);
      if (one.rows.some((row) => /[\d０-９]/u.test(row.words)))
        faults.push(`a row has a number that is none of the six${when}`);
      if (new Set(one.rows.map((row) => `${row.make}\n${row.words}`)).size > 1)
        faults.push(`the rows of the levels do not all look and read alike${when}`);
      const verdict = JUDGING.exec(`${one.text}\n${one.aloud}`);
      if (verdict) faults.push(`the view judges${when}: “${verdict[0]}”`);
    }
    if (seen[1][2].text !== text || seen[1][2].rows[0]?.make !== rows[0]?.make)
      faults.push(
        'thirty days later the view reads or looks otherwise, beside the number that is due',
      );
    // opened again: another level pressed, and one kanji more in Review
    const { page } = today;
    const wall = page.locator('#bunki-poster-root');
    await wall.locator(`[data-el="levels"] [data-level="${order[0]}"]`).tap();
    if (await wall.locator('[data-el="levels"]').isVisible()) await page.keyboard.press('Escape');
    const taken = sets[order[1]].findLast((char) => !standing.has(char));
    await page.evaluate((char) => globalThis.__BUNKI_POSTER__.showDetail(char), taken);
    await wall.locator('[data-el="detail"] [data-act="start-review"]').tap();
    const answer = await page.waitForFunction((char) => {
      const { kanjiStudy } = globalThis.__BUNKI_POSTER__.data.items.find((it) => it.char === char);
      return kanjiStudy?.enrolled && { due: !!kanjiStudy.isServableDue };
    }, taken);
    await wall.locator('[data-act="close-detail"]').first().tap();
    const { due } = await answer.jsonValue();
    const again = (await view(today)).rows;
    wantAll(again, ', opened again,');
    for (const { level, counts } of again) {
      if (!sets[level]) continue;
      const truth = tally(level, 0);
      if (level === order[1])
        for (const name of ['review', 'learning', ...(due ? ['due'] : [])]) truth[name] += 1;
      const wrong = COUNTS.filter((name) => counts[name] !== truth[name]);
      if (wrong.length)
        faults.push(
          `${level}, opened again after a press on ${order[0]} and with ${taken} put into Review: ${wrong.map((name) => `${name} ${counts[name] ?? 'missing'} for ${truth[name]}`).join(', ')}`,
        );
    }
    if (judged) faults.push(judged.slice(2));
    return {
      ok: !faults.length,
      saw: faults.length
        ? some(faults, 5)
        : `${rows.length} levels with ${COUNTS.length} numbers each, all as getKanjiStanding has them; thirty days later only what is due has changed; opened again it counts anew; the level that is strong throughout looks like the others; ${now} places judge the learner, as at the ground`,
    };
  },
};
