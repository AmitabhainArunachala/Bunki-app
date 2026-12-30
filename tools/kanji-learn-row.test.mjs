/* global document, history, performance, scrollY, setTimeout, window, IDBObjectStore, DOMException */
// Learn's own row for kanji, and the end of a unit of the kanji course. The rows D02, R10a and R10b of the kanji scoreboard
// say that the row opens the Wall, that the course's doors are named and that one press puts a unit's kanji into Review;
// these are the promises around them: where a keyboard and the page stand after the Wall, what the button does for a
// learner who has some or all of the kanji already, and what a save that fails leaves behind.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  courseUnitFoot,
  hostKanjiDoors,
  openWall,
} from '../prototypes/corridor/modules/kanji-doors.mjs';
import {
  readAppRecord,
  waitForAppRecord,
} from '../prototypes/corridor/tools/record-test-support.mjs';
import {
  comes,
  leaveWall,
  startRoom,
  wallGone,
  wallShows,
} from '../scripts/prototype/kanji-checks/lib.mjs';
import { learner } from '../scripts/prototype/kanji-checks/learner.mjs';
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
const OFFER = '#kanji-course-review';
const DONE = '#kanji-course-in-review';
const UNIT = '日月明田';
const kanjiOf = (record) => record.taken.filter((row) => row.t === 'kanji').map((row) => row.id);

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

/** Walks to the end of the unit 日月明田 by asking for every answer. */
async function endOfUnit(options) {
  const one = await open({ go: '?room=dojo', ...options });
  const { page, press } = one;
  await press('[data-study-door="lessons"]');
  await page.locator('#kanji-course-menu button').filter({ hasText: UNIT }).first().tap();
  await press('#kanji-course-preview');
  for (let i = 0; i < 40 && !(await page.locator('#kanji-course-retake').count()); i++) {
    const next = page.locator('#kanji-course-next');
    const here = await page.locator('#app main').first().innerText();
    await ((await next.count()) ? next : page.locator('#kanji-course-reveal')).tap();
    await comes(page, (old) => document.querySelector('#app main').innerText !== old, here, 5_000);
  }
  await page.locator('#kanji-course-retake').waitFor();
  return one;
}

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

describe('the end of a unit of the kanji course', () => {
  it('with none of its kanji saved offers all of them, once, and says afterwards that they are in', async () => {
    const { page, errors } = await endOfUnit();
    expect((await page.locator(OFFER).innerText()).trim()).toBe('Add these 4 kanji to Review');
    expect(kanjiOf(await readAppRecord(page))).toEqual([]);
    await page.locator(OFFER).tap();
    await page.locator(DONE).waitFor();
    expect(await page.locator(OFFER).count()).toBe(0);
    expect((await page.locator(DONE).innerText()).trim()).toBe('All 4 kanji are in Review.');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('kanji-course-in-review');
    const record = await waitForAppRecord(page, (own) => own.taken.length === 4);
    expect(kanjiOf(record).join('')).toBe(UNIT);
    // nothing was graded: they are new cards of the one scheduler
    expect(record.srs).toEqual({});
    // the result of the practice is still the learner's own choice, and stays apart
    expect(record.lessonsDone).toEqual({});
    expect(await page.locator('#kanji-course-keep-result').count()).toBe(1);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 90_000);

  it('with some saved asks only for the others and leaves the cards that are there alone', async () => {
    const { page } = await endOfUnit({ record: learner({ due: '日', later: '明' }) });
    const before = await readAppRecord(page);
    expect((await page.locator(OFFER).innerText()).trim()).toBe('Add the other 2 kanji to Review');
    await page.locator(OFFER).tap();
    await page.locator(DONE).waitFor();
    const after = await waitForAppRecord(page, (own) => own.taken.length === 4);
    expect(after.taken.slice(0, 2)).toEqual(before.taken);
    expect(kanjiOf(after).slice(2).join('')).toBe('月田');
    expect(after.srs).toEqual(before.srs);
    await page.context().close();
  }, 90_000);

  it('with all of them in Review says so and has no button for it', async () => {
    const { page } = await endOfUnit({ record: learner({ due: '日月', fresh: '明田' }) });
    expect((await page.locator(DONE).innerText()).trim()).toBe('All 4 kanji are in Review.');
    expect(await page.locator(OFFER).count()).toBe(0);
    await page.context().close();
  }, 90_000);

  it.each([
    ['en', { due: '日月', resting: '明田' }, '2 kanji are in Review, 2 are resting.'],
    ['ja', { due: '日月明', resting: '田' }, '3 字は復習に入っていて、1 字は休み中です。'],
    ['en', { resting: '日月明田' }, 'All 4 kanji are resting.'],
    ['ja', { resting: '日月明田' }, '4 字とも休み中です。'],
  ])(
    'with some at rest says so, and wakes none (%s)',
    async (lang, has, says) => {
      const { page } = await endOfUnit({ lang, record: learner(has) });
      expect((await page.locator(DONE).innerText()).trim()).toBe(says);
      expect(await page.locator(OFFER).count()).toBe(0);
      const { suspended } = await readAppRecord(page);
      expect(Object.keys(suspended)).toHaveLength([...has.resting].length);
      await page.context().close();
    },
    90_000,
  );

  it('a save that the phone refuses adds nothing and is told', async () => {
    const { page } = await endOfUnit({ record: learner({ fresh: '日' }) });
    await page.evaluate(() => {
      IDBObjectStore.prototype.put = () => {
        throw new DOMException('no room', 'QuotaExceededError');
      };
    });
    await page.locator(OFFER).tap();
    // the app writes nothing until it is loaded again, so nobody is told to press once more
    await page.locator('#reader-toast').waitFor();
    expect(await page.locator('#reader-toast').innerText()).toBe(
      'Your record is protected. Reload before retrying.',
    );
    expect(await page.locator('body').innerText()).not.toMatch(/try again/iu);
    expect(await page.locator(DONE).count()).toBe(0);
    expect(await page.locator(OFFER).isEnabled()).toBe(true);
    expect(kanjiOf(await readAppRecord(page))).toEqual(['日']);
    await page.context().close();
  }, 90_000);
});

describe('the button and the door themselves, with stand-ins', () => {
  /** An element as far as these two need one. */
  const el = (tag, cls, text = '') => {
    const kids = [];
    const node = {
      ...{ tag, cls, text, kids, id: '', disabled: false },
      append: (...more) => kids.push(...more),
      setAttribute() {},
      focus: vi.fn(),
    };
    return node;
  };
  let screen;
  beforeAll(() => {
    vi.stubGlobal('document', {
      getElementById: (id) => screen?.kids.find((one) => one.id === id) || null,
      querySelector: () => null,
    });
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    hostKanjiDoors({});
  });

  it('a press that failed can be pressed again, and the second one finishes the work in one write', async () => {
    const refused = vi.fn();
    const had = new Set(['日']);
    const visit = { saved: true };
    const writes = [];
    let works = false;
    const draw = () => {
      screen = el('main');
      const button = (id, ja, en, action) => Object.assign(el('button', '', en), { id, action });
      courseUnitFoot(screen, {
        ...{ visit, button, el, tx: (ja, en) => en, go() {}, kanjiCourseEntryNode() {} },
        unit: { targets: [...UNIT].map((kanji) => ({ id: kanji, kanji })) },
        busy: false,
        inReview: (ch) => had.has(ch),
        resting: () => false,
        refused,
        async add(nodes) {
          writes.push(nodes.map((node) => `${node.t}:${node.id}`).join(' '));
          if (works) for (const node of nodes) had.add(node.id);
          draw();
          return works;
        },
      });
    };
    draw();
    const offer = () => screen.kids.find((one) => one.id === 'kanji-course-review');
    await offer().action();
    expect(refused).toHaveBeenCalledTimes(1);
    expect(offer().focus).toHaveBeenCalledTimes(1);
    works = true;
    await offer().action();
    expect(refused).toHaveBeenCalledTimes(1);
    expect(offer()).toBeUndefined();
    expect(writes).toEqual(['kanji:月 kanji:明 kanji:田', 'kanji:月 kanji:明 kanji:田']);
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
