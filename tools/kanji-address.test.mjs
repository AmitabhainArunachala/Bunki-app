/* global document, history, location, window */
// The address `?room=kanji`. The rows A01 to A03 of the kanji scoreboard say that it opens the Wall with no press, keeps its
// place over a reload and works without a network. These are the promises around it: where the way out leads, what the
// address says at each step, and that no other start of Bunki is touched.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  comes,
  leaveWall,
  openMenu,
  startRoom,
  wallGone,
  wallShows,
} from '../scripts/prototype/kanji-checks/lib.mjs';
import { siteOf } from '../scripts/prototype/kanji-scoreboard.mjs';

let site;
let room;
let open;
beforeAll(async () => {
  site = siteOf();
  room = await startRoom({ site: site.path });
  ({ open } = room.for('address'));
}, 180_000);
afterAll(async () => {
  await room?.close();
  site?.remove();
});

const phoneBack = (page) => page.evaluate(() => history.back());
/** The address comes to say this, from its `?` on. */
const says = (page, search) =>
  comes(page, (want) => location.search === want, search).then(async (yes) =>
    yes ? search : page.evaluate(() => location.search),
  );
const on = (page, view) => comes(page, (want) => document.body.dataset.view === want, view);

describe('the address of the kanji module', () => {
  it('opens the Wall over Learn, and the way out leads to its row there', async () => {
    const { page, errors } = await open({ go: '?room=kanji' });
    expect(await wallShows(page)).toBe(true);
    expect(await says(page, '?room=kanji')).toBe('?room=kanji');
    await phoneBack(page);
    expect(await wallGone(page)).toBe(true);
    expect(await on(page, 'dojo')).toBe(true);
    expect(await says(page, '?room=dojo')).toBe('?room=dojo');
    expect(await page.evaluate(() => document.activeElement?.dataset.studyDoor)).toBe('wall');
    await page.locator('[data-study-door="wall"]').tap(); // and in again
    expect(await wallShows(page)).toBe(true);
    expect(await says(page, '?room=kanji')).toBe('?room=kanji');
    expect(errors).toEqual([]);
    await page.context().close();
  }, 90_000);

  it('follows a learner who goes on from a page that was opened on the Wall', async () => {
    const { page } = await open({ go: '?room=kanji&ui=ja' });
    expect(await wallShows(page)).toBe(true);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__BUNKI_POSTER__.showDetail('海'));
    await page.locator('#bunki-poster-root [data-act="open-page"]').tap();
    await page.locator('#sheet').waitFor();
    // the page lies over the Wall: a reload would show the Wall
    expect(await says(page, '?room=kanji&ui=ja')).toBe('?room=kanji&ui=ja');
    await page.locator('#sheet-gate').tap();
    await page.locator('#nav-review').tap();
    expect(await on(page, 'tray')).toBe(true);
    expect(await says(page, '?room=tray&ui=ja')).toBe('?room=tray&ui=ja');
    await page.locator('#tab-me').tap();
    expect(await on(page, 'me')).toBe(true);
    expect(await says(page, '?room=me&ui=ja')).toBe('?room=me&ui=ja');
    await page.locator('.bar-home-word:visible').first().tap();
    expect(await on(page, 'drift')).toBe(true);
    expect(await says(page, '?ui=ja')).toBe('?ui=ja'); // the first screen, as on every plain visit
    await page.context().close();
  }, 90_000);

  it('lets go of the row of the list that led to it, and keeps the rest', async () => {
    const { page } = await open({ go: '?room=kanji&pl=kanji-address&dials=1,1,1' });
    expect(await wallShows(page)).toBe(true);
    await leaveWall(page);
    expect(await says(page, '?room=dojo&dials=1%2C1%2C1')).toBe('?room=dojo&dials=1%2C1%2C1');
    await page.context().close();
  }, 60_000);

  it('leaves every other start alone', async () => {
    const { page } = await open({ go: '?room=me' });
    await page.locator('#tab-words').tap();
    expect(await on(page, 'search')).toBe(true);
    await openMenu(page);
    await page.locator('#nav-wall').tap();
    expect(await wallShows(page)).toBe(true);
    await leaveWall(page);
    expect(await page.evaluate(() => location.search)).toBe('?room=me');
    await page.context().close();
  }, 60_000);

  it('says so and shows Learn when the Wall cannot be had', async () => {
    const { page, context } = await open({ go: '?room=shelf' });
    await context.route(/\/poster\//u, (route) => route.abort());
    await page.goto(page.url().replace('room=shelf', 'room=kanji'), { waitUntil: 'load' });
    expect(await on(page, 'dojo')).toBe(true);
    await page.locator('#reader-toast', { hasText: 'Unavailable right now' }).waitFor();
    expect(await says(page, '?room=dojo')).toBe('?room=dojo');
    await page.context().close();
  }, 60_000);
});
