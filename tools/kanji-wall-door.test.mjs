/* global document, history, scrollTo, scrollY, setTimeout, window */
// The kanji Wall over the screens of Bunki. The menu opens it anywhere; it stands over the screen it was opened on, and
// whatever a learner does there leads back to that screen, step by step. Nothing on the Wall reaches the page under it.
// Row D01 of the kanji scoreboard says that the row stands in every menu; these are the promises around it.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { openWall as openDoor } from '../prototypes/corridor/modules/kanji-doors.mjs';
import { startRoom } from '../scripts/prototype/kanji-checks/lib.mjs';
import { learner } from '../scripts/prototype/kanji-checks/learner.mjs';
import { siteOf } from '../scripts/prototype/kanji-scoreboard.mjs';

let site;
let room;
let open;
beforeAll(async () => {
  site = siteOf();
  room = await startRoom({ site: site.path });
  ({ open } = room.for('wall-door'));
}, 180_000);
afterAll(async () => {
  await room?.close();
  site?.remove();
});

const until = (page, test, arg) => page.waitForFunction(test, arg, { timeout: 15_000 });
const wall = (page, stands) =>
  until(page, (on) => document.documentElement.hasAttribute('data-poster-open') === on, stands);
/** The phone's own Back. */
const phoneBack = (page) => page.evaluate(() => history.back());
const chosen = (page, ch) =>
  until(page, (one) => window.__BUNKI_POSTER__.state.selectedChar === one, ch);
const place = (page) =>
  page.evaluate(() => ({
    view: document.body.dataset.view,
    page: !!document.querySelector('#sheet'),
    top: Math.round(scrollY),
    keyboard: document.activeElement?.id || '',
  }));
async function openWall(page) {
  // a page that lies over a screen has a bar of its own, and its menu is the one in reach
  const onPage = page.locator('#sheet-gate:visible');
  await ((await onPage.count()) ? onPage : page.locator('#bar-gate')).tap();
  await page.locator('#nav-wall').tap();
  await wall(page, true);
}

describe('the kanji Wall over a screen of Bunki', () => {
  it('stands while the page under it is drawn again, and one Back shows that page as it was', async () => {
    const { page, errors } = await open({ go: '?room=dojo' });
    await page.evaluate(() => scrollTo(0, 240));
    await openWall(page);
    expect((await page.locator('#bunki-poster-root .kp-back').innerText()).trim()).toMatch(
      /^←\s*Back$/u,
    );
    await page.evaluate(() => {
      document.body.dataset.view = 'dojo'; // what every new drawing of the page does
      return new Promise((done) => setTimeout(done, 50));
    });
    await wall(page, true);
    await phoneBack(page);
    await wall(page, false);
    expect(await place(page)).toEqual({
      view: 'dojo',
      page: false,
      top: 240,
      keyboard: 'bar-gate',
    });
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);

  it('a kanji opened from it closes onto the same Wall, and each Back folds one step', async () => {
    const { page } = await open({ go: '?room=search' });
    await openWall(page);
    await page.evaluate(() => window.__BUNKI_POSTER__.showDetail('海'));
    await page.locator('#bunki-poster-root [data-act="open-page"]').tap();
    await page.locator('#sheet').waitFor();
    await phoneBack(page);
    await wall(page, true);
    await chosen(page, '海');
    await phoneBack(page);
    await chosen(page, null);
    await wall(page, true);
    await phoneBack(page);
    await wall(page, false);
    expect(await place(page)).toMatchObject({ view: 'search', page: false });
    await page.context().close();
  }, 60_000);

  it('the writing room over it closes first', async () => {
    const { page } = await open({ go: '?room=dojo' });
    await openWall(page);
    await page.evaluate(() => window.__BUNKI_POSTER__.showDetail('海'));
    await page.locator('#bunki-poster-root button:visible', { hasText: '筆' }).first().tap();
    await page.locator('#stroke-page').waitFor();
    await phoneBack(page);
    await page.locator('#stroke-page').waitFor({ state: 'detached' });
    await wall(page, true);
    await chosen(page, '海');
    await page.context().close();
  }, 60_000);

  it('over a kanji page the page closes, and the Wall stands over the tab below it', async () => {
    const { page } = await open({ go: '?room=shelf&kanji=%E9%9F%B3' });
    await page.locator('#sheet').waitFor();
    await openWall(page);
    expect(await place(page)).toMatchObject({ view: 'shelf', page: false });
    await page.locator('#bunki-poster-root [data-act="close"]').tap();
    await wall(page, false);
    expect(await place(page)).toMatchObject({ view: 'shelf', page: false });
    await page.context().close();
  }, 60_000);

  it('covers all of an article, also the seal and the bar that the article keeps at its foot', async () => {
    const { page } = await open({ go: '?read=wikinews:1403' });
    await page.locator('#layers-mark').waitFor();
    await openWall(page);
    const above = await page.evaluate(() => {
      const root = document.querySelector('#bunki-poster-root');
      const { top, bottom } = root.getBoundingClientRect();
      const seen = new Set();
      for (let x = 6; x < window.innerWidth; x += 12)
        for (let y = top + 6; y < bottom; y += 12) {
          const node = document.elementFromPoint(x, y);
          if (node && !root.contains(node)) seen.add(node.id || node.className);
        }
      return [...seen];
    });
    expect(above).toEqual([]);
    await page.context().close();
  }, 60_000);

  it('a press on the tab it stands over leaves it', async () => {
    const { page } = await open({ go: '?room=dojo' });
    await openWall(page);
    await page.locator('#tab-learn').tap();
    await wall(page, false);
    expect(await place(page)).toMatchObject({ view: 'dojo' });
    await page.context().close();
  }, 60_000);

  it('over a card in a review it covers the whole phone, and no key grades the card under it', async () => {
    const { page } = await open({ go: '?room=tray', record: learner({ due: '音海' }) });
    await page.locator('#review-start').tap();
    await page.locator('#reveal').tap();
    const grades = page.locator('.grade-row .grade');
    await grades.first().waitFor();
    // the card's own way to the whole entry, whose bar has the menu
    await page.locator('.zen-more').tap();
    await page.locator('#review-full-entry').tap();
    await page.locator('#sheet').waitFor();
    await openWall(page);
    expect(
      await page.evaluate(() => {
        const root = document.querySelector('#bunki-poster-root').getBoundingClientRect();
        return { top: root.top, bottom: root.bottom - window.innerHeight };
      }),
    ).toEqual({ top: 0, bottom: 0 });
    for (const key of ['1', '3', 'z', 'u']) await page.keyboard.press(key);
    await phoneBack(page);
    await wall(page, false);
    expect(await place(page)).toMatchObject({ view: 'review', page: false });
    expect(await grades.count()).toBe(4); // the same card still waits for its answer
    await page.keyboard.press('3'); // in sight again, it hears the key
    await page.locator('#reveal').waitFor();
    await page.context().close();
  }, 60_000);
});

describe('the door itself, with stand-ins for the Wall and the screen', () => {
  const at = (ms) => new Promise((done) => setTimeout(done, ms));
  /** Presses the door on one screen; `arrive` lets the Wall come. */
  function press({ wall: gives = { open: vi.fn() } } = {}) {
    let screen = 'learn';
    let arrive;
    const lines = [];
    const coming = new Promise((done) => (arrive = () => done(gives)));
    const opened = openDoor({
      boot: () => coming,
      place: () => screen,
      say: (ja, en) => {
        const line = { ja, en, hidden: false };
        lines.push(line);
        return line;
      },
    });
    return { gives, lines, arrive, opened, go: (other) => (screen = other) };
  }
  beforeAll(() => {
    vi.stubGlobal('document', { getElementById: () => null, querySelector: () => null });
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('says nothing when the Wall comes at once', async () => {
    const one = press();
    one.arrive();
    await one.opened;
    expect(one.gives.open).toHaveBeenCalledTimes(1);
    expect(one.lines).toEqual([]);
  });

  it('answers the press while a slow line still fetches the Wall, and takes the line away with it', async () => {
    const one = press();
    await at(450);
    expect(one.lines).toEqual([
      { ja: '漢字一覧表を開いています…', en: 'Opening the Kanji Wall…', hidden: false },
    ]);
    expect(one.gives.open).not.toHaveBeenCalled();
    one.arrive();
    await one.opened;
    expect(one.lines[0].hidden).toBe(true);
    expect(one.gives.open).toHaveBeenCalledTimes(1);
  });

  it('does not open over another screen that the learner went to in the meantime', async () => {
    const one = press();
    await at(450);
    one.go('read');
    one.arrive();
    await one.opened;
    expect(one.gives.open).not.toHaveBeenCalled();
    expect(one.lines.map((line) => line.hidden)).toEqual([true]);
  });

  it('says so when there is no Wall to be had', async () => {
    const one = press({ wall: null });
    one.arrive();
    await one.opened;
    expect(one.lines.map((line) => line.en)).toEqual(['Unavailable right now. Try Search.']);
  });
});
