/* global window */
/** L01 · one-total-per-named-set. A learner meets totals of kanji on Me, in the finder and on the Wall. Each of them says
 * which kanji it counts, and the same kanji are counted the same everywhere.
 *
 * What a change must give this check: on Me a line about kanji with "so many of so many"; in the finder the list by
 * Kanken level, with `data-kdx-kk` on each level and `data-kdx-count` on the line that says how many there are; on the
 * Wall the menu of its sets and the levels in its index. How the parts of the app share the count is left open. What
 * the seed calls one table is looked at from both ends: equal numbers on the three screens, and no script that has such
 * a total written into it by hand.
 * How it could be true for nothing, and what stands against that: totals that are simply gone, or equal numbers that are
 * both wrong. So each screen has to state them, and the check counts the data files for itself. The exam's own official
 * totals ("cum. 2,136", from `officialCum`) are another thing than the kanji Bunki holds, and are left alone.
 * The kanji that have a page of their own are a smaller set than those on the Wall. A line that says so ("201 with a
 * page", ページのある) is compared with that set; the level of a kanji is the Wall's in either case. */
import { learner } from './learner.mjs';
import { APP, appScripts, short, some, treeOf, walk } from './source.mjs';
import { openWall } from './wall.mjs';

const LEVELS = '10級 9級 8級 7級 6級 5級 4級 3級 準2級 2級 準1級 1級'.split(' ');
/** The names a set goes by, in the order they are looked for. */
const SETS = [
  ['kanji with a page', /with an? (?:\w+ )?page|ページのある/iu],
  ['Jōyō', /j[oō]y[oō]|常用/iu],
  ['Kodansha', /kkld|kodansha|講談社/iu],
  ['Kanken', /kanken|漢検|kentei/iu],
  ['all kanji', /\ball\b|全体|すべて/iu],
];
const nameIn = (text) => SETS.find(([, words]) => words.test(text))?.[0] ?? null;
const number = (text) => Number(String(text).replace(/[,，]/gu, ''));
const said = (n) => n.toLocaleString('en-US');

/** The sets as the data files hold them: the Wall's kanji with their levels, and the Kodansha numbers beside them. */
function counted(t) {
  const { wall } = t.json(`${APP}sky/star7/wall.json`);
  const kkld = Object.keys(t.json(`${APP}data/share_alike/kkld.json`).entries);
  const chars = [...wall.chars];
  const known = new Set(chars);
  const level = (i) => LEVELS[(wall.tiers[i] || LEVELS.length) - 1];
  const sets = new Map(LEVELS.map((name) => [name, 0]));
  chars.forEach((_, i) => sets.set(level(i), sets.get(level(i)) + 1));
  sets.set('Kanken', chars.length);
  sets.set(
    'Jōyō',
    LEVELS.slice(0, 10).reduce((sum, name) => sum + sets.get(name), 0),
  );
  sets.set('Kodansha', kkld.length);
  const paged = t.json(`${APP}data/share_alike/kanji.json`);
  const pages = new Set(Object.keys(paged.kanji ?? paged));
  sets.set('kanji with a page', pages.size);
  for (const name of LEVELS) sets.set(`${name} with a page`, 0);
  chars.forEach((c, i) => {
    const name = `${level(i)} with a page`;
    if (pages.has(c)) sets.set(name, sets.get(name) + 1);
  });
  sets.set('all kanji', chars.length + kkld.filter((c) => !known.has(c)).length);
  return sets;
}

/** Me's line about kanji: the set it names and the total it gives. */
async function onMe(t) {
  const { page, context } = await t.open({ go: '?room=me', record: learner({ due: '音海' }) });
  const lines = page.locator('.me-hz').filter({ hasText: /kanji|漢字/iu });
  await lines.first().waitFor();
  const found = [];
  for (const text of await lines.allInnerTexts()) {
    const total = /\/\s*([\d,]+)/u.exec(text)?.[1];
    if (total) found.push([text.split('\n')[0].trim(), nameIn(text.split('\n')[0]), number(total)]);
  }
  await t.shot(page, 'me');
  await context.close();
  return found;
}

/** The finder's levels, each with the number of kanji it says it has. */
async function inFinder(t) {
  const { page, press, context } = await t.open({ go: '?room=search' });
  await press('#words-kanji');
  await page.locator('.kdx-lenses').waitFor();
  await page
    .locator('.kdx-lens')
    .filter({ hasText: /by level|漢検/iu })
    .first()
    .tap();
  const chips = page.locator('[data-kdx-kk]');
  await chips.first().waitFor();
  const names = await chips.evaluateAll((list) => list.map((chip) => chip.dataset.kdxKk));
  const found = new Map();
  for (const name of names.filter((one) => LEVELS.includes(one))) {
    const chip = page.locator(`[data-kdx-kk="${name}"]`);
    if ((await chip.getAttribute('aria-pressed')) !== 'true') await chip.tap();
    await page.locator(`[data-kdx-kk="${name}"][aria-pressed="true"]`).waitFor();
    const line = page.locator('[data-kdx-count]').first();
    const [text, total] = [await line.innerText(), await line.getAttribute('data-kdx-count')];
    found.set(nameIn(text) === 'kanji with a page' ? `${name} with a page` : name, number(total));
  }
  await t.shot(page, 'finder');
  await context.close();
  return found;
}

/** The Wall's sets and its levels, each with its number. */
async function onTheWall(t) {
  const { page, context } = await openWall(t);
  const root = page.locator('#bunki-poster-root');
  // the full set of kanji is fetched after the Wall stands: its number says when it is there
  await page
    .waitForFunction(() => window.__BUNKI_POSTER__?.data?.hasFullKanken ?? true, null, {
      timeout: 15_000,
    })
    .catch(() => {});
  const found = new Map();
  const unnamed = [];
  await root.locator('[data-pop="scope"]').tap();
  const sets = root.locator('[data-el="pop-scope"] .kp-pop-item');
  await sets.first().waitFor();
  for (const text of await sets.allInnerTexts()) {
    const lines = text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const total = lines.find((line) => /^[\d,]+$/u.test(line));
    if (!total) continue;
    const name = nameIn(lines[0]);
    if (name) found.set(name, number(total));
    else unnamed.push(lines[0]);
    // "5,477 Kanken + 140 KKLD-only": a set that is named in passing counts as well
    const kanken = /([\d,]+)\s*Kanken|漢検\s*([\d,]+)/u.exec(lines.slice(1).join(' '));
    if (kanken) found.set('Kanken', number(kanken[1] ?? kanken[2]));
  }
  await t.shot(page, 'wall');
  await root.locator('[data-pop="filter"]').tap();
  await root.locator('[data-ftab="grades"]').tap();
  const levels = root.locator('[data-el="pop-filter"] .kp-pop-item');
  await levels.first().waitFor();
  for (const text of await levels.allInnerTexts()) {
    const name = /\((準?\d+級)\)/u.exec(text)?.[1];
    const total =
      name && /([\d,]+)(?:\s*·|\s*$)/u.exec(text.slice(text.indexOf(name) + name.length + 1))?.[1];
    if (total) found.set(name, number(total));
  }
  await context.close();
  return { found, unnamed };
}

/** Scripts of the app with one of these totals in a text of theirs or as a number of theirs. What's new tells what has
 * changed, and its rows leave with the next build; a line that only asks whether a table is as long as it should be
 * (`rows.length !== 2136`) tells the learner nothing. Both are left alone. */
function writtenByHand(t, totals) {
  const written = new RegExp(
    `(?<![\\d,.])(?:${totals.flatMap((n) => [String(n), said(n)]).join('|')})(?![\\d,])`,
    'u',
  );
  const asksLength = (node) =>
    node?.type === 'BinaryExpression' &&
    [node.left, node.right].some((side) => side.property?.name === 'length');
  const found = [];
  for (const path of appScripts(t)) {
    if (short(path) === 'whats-new.mjs') continue;
    // only texts a person can read count, not the big tables of data that some scripts carry
    walk(treeOf(t, path), (node, parent) => {
      const text =
        node.type === 'Literal'
          ? node.value
          : node.type === 'TemplateElement'
            ? node.value.cooked
            : null;
      const total =
        typeof text === 'number'
          ? totals.includes(text) && !asksLength(parent)
          : typeof text === 'string' && text.length <= 2_000 && written.test(text);
      if (!total || (parent?.type === 'Property' && parent.key.name === 'officialCum')) return;
      found.push(`${short(path)}:${node.loc.start.line}`);
    });
  }
  return [...new Set(found)];
}

export const check = {
  id: 'L01',
  needs: 'browser',
  async run(t) {
    const truth = counted(t);
    const faults = [];
    const compare = (where, name, shown) => {
      if (shown !== truth.get(name))
        faults.push(
          `${where} says ${said(shown)} for ${name}, the data holds ${said(truth.get(name))}`,
        );
    };
    const me = await onMe(t);
    if (!me.length) faults.push('Me gives no total of kanji');
    for (const [line, name, total] of me) {
      if (name) compare(`Me ("${line}")`, name, total);
      else faults.push(`Me's line "${line}" does not say which kanji it counts`);
    }
    const [finder, wall] = [await inFinder(t), await onTheWall(t)];
    if (finder.size < LEVELS.length)
      faults.push(`the finder counts ${finder.size} of the 12 Kanken levels`);
    for (const [name, total] of finder) compare('the finder', name, total);
    for (const name of [...LEVELS, 'Jōyō', 'Kodansha', 'all kanji']) {
      if (wall.found.has(name)) compare('the Wall', name, wall.found.get(name));
      else faults.push(`the Wall gives no number for ${name}`);
    }
    if (wall.found.has('Kanken')) compare('the Wall', 'Kanken', wall.found.get('Kanken'));
    if (wall.unnamed.length)
      faults.push(`the Wall counts a set without a known name: ${some(wall.unnamed)}`);
    const big = [
      ...new Set(['Kanken', 'Jōyō', 'Kodansha', 'all kanji'].map((name) => truth.get(name))),
    ];
    const typed = writtenByHand(t, big);
    if (typed.length) faults.push(`a total is written into the code by hand in ${some(typed)}`);
    return {
      ok: !faults.length,
      saw: faults.length
        ? some(faults, 3)
        : `Me, the finder and the Wall give the same totals as the data: ${said(truth.get('Jōyō'))} Jōyō, ${said(truth.get('Kanken'))} Kanken, ${said(truth.get('all kanji'))} in all, and all 12 levels`,
    };
  },
};
