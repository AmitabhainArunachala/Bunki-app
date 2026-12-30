/* global document, URL, window */
// The kanji finder's lens for the Kanken levels. Row L01 of the kanji scoreboard says that its totals are the Wall's;
// these are the promises around it: a kanji stands under the Wall's level, no number is given before the list is there,
// the list arrives without moving the learner, and a list that cannot be had is told and can be asked for again.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comes, startRoom } from '../scripts/prototype/kanji-checks/lib.mjs';
import { siteOf } from '../scripts/prototype/kanji-scoreboard.mjs';

let site;
let room;
let open;
beforeAll(async () => {
  site = siteOf();
  room = await startRoom({ site: site.path });
  ({ open } = room.for('finder-levels'));
}, 180_000);
afterAll(async () => {
  await room?.close();
  site?.remove();
});

const app = new URL('../prototypes/corridor/', import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, app), 'utf8'));
const { wall } = json('sky/star7/wall.json');
const pages = json('data/share_alike/kanji.json').kanji;
/** The kanji with a page that the Wall's file puts into a level. */
const onLevel = (level) =>
  [...wall.chars].filter((ch, at) => wall.levels[wall.tiers[at] - 1] === level && pages[ch]);

const HITS = '#kdx-level-hits';
const chip = (page, level) => page.locator(`[data-kdx-kk="${level}"]:not(.kdx-glyph)`);
async function toLens(options) {
  const one = await open({ go: '?room=search', ...options });
  await one.press('#words-kanji');
  await one.page
    .locator('.kdx-lens')
    .filter({ hasText: /by level|漢検/iu })
    .first()
    .tap();
  return one;
}
const shown = (page) =>
  page.evaluate((hits) => {
    const line = document.querySelector(`${hits} [data-kdx-count]`);
    return line && { text: line.textContent, count: Number(line.dataset.kdxCount) };
  }, HITS);
const counted = (page) =>
  comes(page, (hits) => !!document.querySelector(`${hits} [data-kdx-count]`), HITS, 20_000);
const LIST = /sky\/star7\/wall\.json/u;

describe('the finder by Kanken level', () => {
  it('has the exam’s twelve levels and puts a kanji where the Wall has it', async () => {
    const { page, errors } = await toLens();
    await chip(page, '7級').tap();
    expect(await counted(page)).toBe(true);
    expect(
      await page
        .locator('[data-kdx-kk]:not(.kdx-glyph)')
        .evaluateAll((all) => all.map((one) => one.dataset.kdxKk)),
    ).toEqual([...wall.levels, '配当外']);
    const own = onLevel('7級');
    expect(own).toContain('芸');
    expect(await shown(page)).toEqual({ text: `${own.length} with a page`, count: own.length });
    const there = await page
      .locator(`${HITS} [data-kdx-hit]`)
      .evaluateAll((all) => all.map((one) => [one.dataset.kdxHit, one.dataset.level]));
    expect(there.map(([ch]) => ch).sort()).toEqual([...own].sort());
    expect(new Set(there.map(([, level]) => level))).toEqual(new Set(['7級']));
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);

  it('keeps the kanji that the Wall’s list does not know behind one last button, and counts them for no level', async () => {
    const { page } = await toLens();
    await chip(page, '配当外').tap();
    expect(await counted(page)).toBe(true);
    const known = new Set(wall.chars);
    // the ones that the finder could show by level before, under 配当外 and 1/準1級
    const rest = Object.keys(pages).filter((ch) => pages[ch].kk && !known.has(ch));
    expect(rest.length).toBeGreaterThan(0);
    expect(await shown(page)).toEqual({ text: `${rest.length} found`, count: rest.length });
    const there = await page
      .locator(`${HITS} [data-kdx-hit]`)
      .evaluateAll((all) => all.map((one) => [one.dataset.kdxHit, one.dataset.level]));
    expect(there.map(([ch]) => ch).sort()).toEqual(rest.sort());
    expect(there.filter(([, level]) => level)).toEqual([]);
    await page.context().close();
  }, 60_000);

  it('says in Japanese, too, which kanji it counts', async () => {
    const { page } = await toLens({ go: '?room=search&ui=ja' });
    await chip(page, '10級').tap();
    expect(await counted(page)).toBe(true);
    expect((await shown(page)).text).toBe(`ページのある字 — ${onLevel('10級').length}`);
    await page.context().close();
  }, 60_000);

  it('gives no number before the list is there, and lets it arrive without a jump', async () => {
    const { page, context, press } = await open({ go: '?room=search' });
    let free;
    const held = new Promise((done) => (free = done));
    await context.route(LIST, async (route) => {
      await held;
      await route.continue();
    });
    await page.reload();
    await press('#words-kanji');
    const lens = (name) => page.locator('.kdx-lens').filter({ hasText: name }).first();
    await lens(/by level/iu).tap();
    await chip(page, '7級').tap();
    await page.locator(`${HITS} [role="status"]`).waitFor();
    expect(await shown(page)).toBe(null);
    await page.evaluate(() => (window.__chip = document.querySelector('[data-kdx-kk="7級"]')));
    free();
    expect(await counted(page)).toBe(true);
    // the row of levels is the very same: only what stands under it was filled in
    expect(
      await page.evaluate(() => window.__chip === document.querySelector('[data-kdx-kk="7級"]')),
    ).toBe(true);
    await page.context().close();
  }, 60_000);

  it('says so when the list cannot be had, asks no more by itself, and tries again on a press', async () => {
    const { page, context, press } = await open({ go: '?room=search' });
    let asked = 0;
    let broken = true;
    await context.route(LIST, (route) => {
      asked += 1;
      return broken ? route.abort() : route.continue();
    });
    await page.reload();
    await press('#words-kanji');
    await page
      .locator('.kdx-lens')
      .filter({ hasText: /by level/iu })
      .first()
      .tap();
    await chip(page, '7級').tap();
    const again = page.locator('#kdx-level-retry');
    await again.waitFor();
    expect(await shown(page)).toBe(null);
    const then = asked;
    expect(then).toBeGreaterThan(0);
    await page.waitForTimeout(1_500);
    expect(asked).toBe(then);
    broken = false;
    await again.tap();
    expect(await counted(page)).toBe(true);
    expect((await shown(page)).count).toBe(onLevel('7級').length);
    await page.context().close();
  }, 60_000);

  it('writes the level under the kanji of another lens as soon as the list is there', async () => {
    const { page, context, press } = await open({ go: '?room=search' });
    let free;
    const held = new Promise((done) => (free = done));
    await context.route(LIST, async (route) => {
      await held;
      await route.continue();
    });
    await page.reload();
    await press('#words-kanji');
    await page
      .locator('.kdx-lens')
      .filter({ hasText: /by reading/iu })
      .first()
      .tap();
    await page.locator('#kdx-textfield').fill('げい');
    const art = page.locator('#kdx-results [data-kdx-hit="芸"]');
    await art.waitFor();
    // the readings that arrive later draw the list again: it is looked at once they are all there
    await comes(page, () => !document.querySelector('[data-kdx-readings="loading"]'));
    expect(await art.getAttribute('data-level')).toBe(null);
    const place = await art.boundingBox();
    free();
    expect(
      await comes(
        page,
        () => document.querySelector('#kdx-results [data-kdx-hit="芸"]')?.dataset.level === '7級',
        null,
        20_000,
      ),
    ).toBe(true);
    expect(await art.boundingBox()).toEqual(place);
    await page.context().close();
  }, 60_000);
});
