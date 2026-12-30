/* global document, history, performance, scrollY, setTimeout, window */
// Learn's own row for kanji. The row D02 of the kanji scoreboard says that it opens the Wall; these are the promises
// around it: where a keyboard and the page stand after the Wall, and that a build without the Wall has no such row.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hostKanjiDoors, openWall } from '../prototypes/corridor/modules/kanji-doors.mjs';
import {
  leaveWall,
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
  ({ open } = room.for('learn-row'));
}, 180_000);
afterAll(async () => {
  await room?.close();
  site?.remove();
});

const ROW = '[data-study-door="wall"]';

/** Learn draws itself again as its counts arrive, each time with new rows. It rests when one row has stood for a second. */
const learnRests = async (page) => {
  await page.locator(ROW).waitFor();
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(
    (door) => {
      const row = document.querySelector(door);
      if (window.__row !== row) [window.__row, window.__since] = [row, performance.now()];
      return row && performance.now() - window.__since > 1000;
    },
    ROW,
    { timeout: 20_000 },
  );
};

describe('the row for kanji in Learn', () => {
  it('stands first under Reference; leaving the Wall shows Learn where it was, with the keyboard on the row', async () => {
    const { page, errors } = await open({ go: '?room=dojo' });
    await learnRests(page);
    expect(
      await page
        .locator('[data-learn-section="more"] [data-study-door]')
        .evaluateAll((rows) => rows.map((row) => row.dataset.studyDoor)),
    ).toEqual(['wall', 'levels']);
    await page
      .locator(ROW)
      .evaluate((row) => row.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const top = await page.evaluate(() => Math.round(scrollY));
    expect(top).toBeGreaterThan(0);
    const standing = () =>
      page.evaluate(() => ({
        view: document.body.dataset.view,
        door: document.activeElement?.dataset.studyDoor,
        top: Math.round(scrollY),
      }));
    await page.locator(ROW).tap();
    expect(await wallShows(page)).toBe(true);
    await leaveWall(page);
    expect(await standing()).toEqual({ view: 'dojo', door: 'wall', top });
    await page.locator(ROW).tap();
    expect(await wallShows(page)).toBe(true);
    await page.evaluate(() => history.back());
    expect(await wallGone(page)).toBe(true);
    expect(await standing()).toEqual({ view: 'dojo', door: 'wall', top });
    expect(errors).toEqual([]);
    await page.context().close();
  }, 90_000);

  it('is not there in a build without the Wall', async () => {
    const { page } = await open({ go: '?room=dojo' });
    await page.locator(ROW).waitFor();
    // the whole-app bundle marks itself so; Learn is then drawn anew
    await page.evaluate(() => {
      window.__CORRIDOR_BUNDLE__ = {};
    });
    await page.locator('#tab-words').tap();
    await page.locator('#tab-learn').tap();
    await page.locator('[data-study-door="levels"]').waitFor();
    expect(await page.locator(ROW).count()).toBe(0);
    await page.context().close();
  }, 60_000);
});

describe('the door itself, with stand-ins', () => {
  beforeAll(() => {
    vi.stubGlobal('document', { querySelector: () => null });
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    hostKanjiDoors({});
  });

  it('every door opens the Wall with what Bunki handed in once', async () => {
    const wall = { open: vi.fn() };
    hostKanjiDoors({ boot: async () => wall, place: () => 'learn', say: vi.fn() });
    await openWall();
    await openWall({ back: ROW });
    expect(wall.open).toHaveBeenCalledTimes(2);
    await new Promise((done) => setTimeout(done, 0));
    vi.stubGlobal('document', { querySelector: vi.fn(() => null) });
    for (const [{ onWallExit }] of wall.open.mock.calls) onWallExit();
    expect(document.querySelector).not.toHaveBeenCalled(); // what the Wall covered is still out of reach
    await Promise.resolve();
    expect(document.querySelector.mock.calls.map(([door]) => door)).toEqual([
      '#bar-gate, #ginga-symbol',
      ROW,
    ]);
  });
});
