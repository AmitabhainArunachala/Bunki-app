/* global document, getComputedStyle, history, scrollTo, scrollY, setTimeout, window */
// The kanji Wall over the screens of Bunki. The menu opens it anywhere; it stands over the screen it was opened on, and
// whatever a learner does there leads back to that screen, step by step. Nothing on the Wall reaches the page under it.
// Row D01 of the kanji scoreboard says that the row stands in every menu; these are the promises around it.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { openWall as openDoor } from '../prototypes/corridor/modules/kanji-doors.mjs';
import { readAppRecord } from '../prototypes/corridor/tools/record-test-support.mjs';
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

/** From the Wall to the page of one kanji. */
async function openPage(page, ch) {
  await page.evaluate((one) => window.__BUNKI_POSTER__.showDetail(one), ch);
  await page.locator('#bunki-poster-root [data-act="open-page"]').tap();
  await page.locator('#sheet').waitFor();
}
/** The Wall is closed and does not come by itself: it is given the time in which it used to. */
async function noWall(page) {
  await wall(page, false);
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.__BUNKI_POSTER__.isOpen())).toBe(false);
}
/** What of the page beneath lies over the Wall, by its id or class: the places a press would not reach the Wall. */
const overTheWall = (page) =>
  page.evaluate(() => {
    const root = document.querySelector('#bunki-poster-root');
    const { top, bottom } = root.getBoundingClientRect();
    const seen = new Set();
    for (let x = 6; x < window.innerWidth; x += 12)
      for (let y = top + 6; y < bottom - 1; y += 12) {
        const node = document.elementFromPoint(x, y);
        if (node && !root.contains(node)) seen.add(node.id || node.className);
      }
    return [...seen];
  });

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

  it('closing all pages at once leads to the Wall they lie over', async () => {
    const { page } = await open({ go: '?room=dojo' });
    await openWall(page);
    await openPage(page, '海');
    await page.locator('#sheet .compound').first().tap(); // a word that is written with it
    await page.locator('#sheet-close').tap();
    await wall(page, true);
    await chosen(page, '海');
    await page.context().close();
  }, 60_000);

  it('whoever leaves that page by another door goes where the door leads, and the Wall stays away', async () => {
    const { page } = await open({ go: '?room=dojo', record: learner({ due: '音海' }) });
    // the menu of the page, to Today
    await openWall(page);
    await openPage(page, '海');
    await page.locator('#sheet-gate').tap();
    await page.locator('#nav-review').tap();
    await noWall(page);
    expect(await place(page)).toMatchObject({ view: 'tray', page: false });
    // a tab, back to the screen the Wall stood over
    await page.locator('#tab-learn').tap();
    await noWall(page);
    expect(await place(page)).toMatchObject({ view: 'dojo', page: false });
    // the menu of the page, to the place the Wall stands over
    await openWall(page);
    await openPage(page, '海');
    await page.locator('#sheet-gate').tap();
    await page.locator('#gate-menu .nav-dojo').tap();
    await noWall(page);
    // Home, and from there by the tabs
    await page.locator('#tab-learn').tap();
    await openWall(page);
    await openPage(page, '海');
    await page.locator('#sheet-home').tap();
    await noWall(page);
    for (const [tab, view] of [
      ['#tab-me', 'me'],
      ['#tab-learn', 'dojo'],
    ]) {
      await page.locator(tab).tap();
      await noWall(page);
      expect(await place(page)).toMatchObject({ view, page: false });
    }
    await page.context().close();
  }, 90_000);

  it('after such a detour Back still leads to that page, and from the page to the Wall', async () => {
    const { page } = await open({ go: '?room=dojo', record: learner({ due: '音海' }) });
    await openWall(page);
    await openPage(page, '海');
    await page.locator('#sheet-gate').tap();
    await page.locator('#nav-review').tap();
    await noWall(page);
    await phoneBack(page);
    await page.locator('#sheet').waitFor();
    await noWall(page);
    await phoneBack(page);
    await wall(page, true);
    await chosen(page, '海');
    await page.locator('#bunki-poster-root [data-act="close"]').tap();
    await wall(page, false);
    expect(await place(page)).toMatchObject({ view: 'dojo', page: false });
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
    expect(await overTheWall(page)).toEqual([]);
    await page.context().close();
  }, 60_000);

  it.each([
    ['on a phone', { width: 390, height: 844 }],
    ['in a wide window', { width: 1280, height: 800 }],
  ])(
    'an article under it stays where the learner reads, wherever a finger, a wheel or a key begins (%s)',
    async (_, size) => {
      const { page } = await open({ go: '?read=wikinews:1403' });
      await page.setViewportSize(size);
      await page.locator('#layers-mark').waitFor();
      const top = () => page.evaluate(() => Math.round(scrollY));
      const kept = async () => (await readAppRecord(page)).readerPos?.['wikinews:1403'];
      await until(page, () => (scrollTo(0, 1500), scrollY === 1500)); // the article is still growing
      await expect.poll(kept, { timeout: 5_000 }).toBe(1500);
      const glass = await page.context().newCDPSession(page);
      const touch = (type, ...touchPoints) =>
        glass.send('Input.dispatchTouchEvent', { type, touchPoints });
      const push = {
        async finger({ x, y }) {
          await touch('touchStart', { x, y });
          for (let up = 20; up <= 300; up += 20)
            await touch('touchMove', { x, y: Math.max(2, y - up) });
          await touch('touchEnd');
        },
        async wheel({ x, y }) {
          await page.mouse.move(x, y);
          for (let step = 0; step < 5; step += 1) await page.mouse.wheel(0, 300);
        },
        async key({ selector }) {
          await page.locator(`${selector} button:visible`).last().focus();
          for (const key of ['PageDown', 'End', 'ArrowDown']) await page.keyboard.press(key);
        },
      };
      /** Where the article stands after each kind of push that begins on this part of the glass. */
      const pushed = async (selector) => {
        const seen = {};
        for (const kind of Object.keys(push)) {
          const box = await page.locator(selector).boundingBox();
          await push[kind]({ selector, x: box.x + box.width / 2, y: box.y + box.height / 2 });
          await page.waitForTimeout(250); // what a finger has thrown rolls on
          seen[kind] = await top();
        }
        return seen;
      };
      const still = { finger: 1500, wheel: 1500, key: 1500 };
      await openWall(page);
      expect(await pushed('#primary-tabs')).toEqual(still);
      expect(await pushed('#bunki-poster-root .kp-head')).toEqual(still);
      // the kanji of its words, lifted off the Wall: another head, and nothing there that scrolls by itself
      await page.evaluate(() => window.__BUNKI_POSTER__.showDetail('海'));
      await page.locator('#bunki-poster-root [data-el="detail"] [data-rel-lens="words"]').click();
      await page.locator('#bunki-poster-root[data-elevated="1"] [data-el="elev-bar"]').waitFor();
      expect(await pushed('#bunki-poster-root [data-el="elev-bar"]')).toEqual(still);
      expect(await pushed('#primary-tabs')).toEqual(still);
      while (await page.evaluate(() => document.documentElement.hasAttribute('data-poster-open')))
        await phoneBack(page).then(() => page.waitForTimeout(200));
      await page.waitForTimeout(1_200); // the reading place is stored a while after the page has moved
      expect([await top(), await kept()]).toEqual([1500, 1500]);
      // and it can be read on
      await push.wheel({ x: size.width / 2, y: size.height / 2 });
      await expect.poll(top).toBeGreaterThan(1500);
      await page.context().close();
    },
    90_000,
  );

  it.each(['en', 'ja'])(
    'looks as it does over the sky, on a phone and in a wide window (%s)',
    async (lang) => {
      const { page } = await open({ go: '?room=dojo', lang });
      await openWall(page);
      for (const [width, height] of [
        [390, 844],
        [1280, 800],
      ]) {
        await page.setViewportSize({ width, height });
        await until(page, () => document.querySelector('#primary-tabs').getClientRects().length);
        expect(await overTheWall(page)).toEqual([]);
        const seen = await page.evaluate(() => {
          const box = (selector) => document.querySelector(selector).getBoundingClientRect();
          const [chosen, other] = ['.is-active', ':not(.is-active)'].map((which) =>
            window
              .getComputedStyle(document.querySelector(`#bunki-poster-root [data-sheet]${which}`))
              .getPropertyValue('background-color'),
          );
          const gap = box('#primary-tabs').top - box('#bunki-poster-root').bottom;
          return { line: gap > 0, marked: chosen !== other };
        });
        // no line of the page between the Wall and the tabs, and the layout that is chosen can be told from the others
        expect(seen).toEqual({ line: false, marked: true });
      }
      await page.context().close();
    },
    60_000,
  );

  it('a kanji put into Review on it counts in the room below, by either way out', async () => {
    const waiting = (page, says) =>
      until(page, (line) => document.querySelector('main').innerText.includes(line), says);
    for (const out of [
      (page) => phoneBack(page),
      (page) => page.locator('#tab-learn').tap(), // the tab it stands over: the room itself does not change
    ]) {
      const { page } = await open({ go: '?room=dojo', record: learner({ due: '音' }) });
      await waiting(page, '1 card waiting');
      await page.evaluate(() => scrollTo(0, 120));
      await openWall(page);
      await page.evaluate(() => window.__BUNKI_POSTER__.showDetail('海'));
      await page.locator('#bunki-poster-root [data-act="start-review"]').tap();
      await vi.waitFor(
        async () => expect((await readAppRecord(page)).taken.map((one) => one.id)).toContain('海'),
        { timeout: 15_000 },
      );
      await page.locator('#bunki-poster-root [data-act="close-detail"]').tap();
      await out(page);
      await wall(page, false);
      await waiting(page, '2 cards waiting');
      expect(await place(page)).toMatchObject({ view: 'dojo', page: false, top: 120 });
      await page.context().close();
    }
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

  it('the keyboard reaches nothing that lies under it, and finds its way back to it afterwards', async () => {
    const { page } = await open({ go: '?room=tray', record: learner({ due: '音海' }) });
    await page.locator('#review-start').tap();
    await page.locator('#reveal').tap();
    await page.locator('.zen-more').tap();
    await page.locator('#review-full-entry').tap();
    await page.locator('#sheet').waitFor();
    await openWall(page);
    const { srs } = await readAppRecord(page);
    /** Where the keyboard stands, when that is in the page and not in the Wall or on the tabs. */
    const under = () =>
      page.evaluate(() => {
        const at = document.activeElement;
        return at.closest('#app') && !at.closest('#primary-tabs') ? at.className || at.id : '';
      });
    // One step back from the way out of the Wall stood "Easy", the last grade of the covered card. The second time round
    // the app has drawn its page anew under the open Wall.
    for (const drawnAgain of [false, true]) {
      if (drawnAgain) {
        // the page's own code, read as text: the runner of the tests would rewrite an import that stands in a function
        await page.evaluate(
          `import(document.querySelector('script[type="module"][src*="corridor.js"]').src).then((app) => app.render())`,
        );
        await page.locator('#bunki-poster-root [data-act="close"]').focus();
      }
      for (let step = 0; step < 6; step += 1) {
        await page.keyboard.press('Shift+Tab');
        expect(await under()).toBe('');
      }
    }
    await phoneBack(page);
    await wall(page, false);
    expect((await readAppRecord(page)).srs).toEqual(srs);
    await page.locator('.grade-row .grade').first().focus();
    expect(await under()).toMatch(/grade/u); // in sight again, it can be reached again
    await page.context().close();
  }, 60_000);

  it('over the first screen too the keyboard stands on the gate again when it goes', async () => {
    const { page } = await open({});
    for (const leave of [
      () => page.locator('#bunki-poster-root [data-act="close"]').tap(),
      () => page.keyboard.press('Escape'),
      () => phoneBack(page),
    ]) {
      await page.locator('#ginga-symbol').tap();
      await page.locator('#nav-wall').tap();
      await wall(page, true);
      await leave();
      await wall(page, false);
      await until(page, () => document.activeElement?.id === 'ginga-symbol');
    }
    await page.context().close();
  }, 60_000);

  it('its way out says back in Japanese as large as kanji that can be pressed have to be', async () => {
    const { page } = await open({ go: '?room=dojo', lang: 'ja' });
    await openWall(page);
    const word = page.locator('#bunki-poster-root [data-act="close"] [data-el="out-name"]');
    expect(await word.innerText()).toBe('戻る');
    const size = await word.evaluate((node) => Number.parseFloat(getComputedStyle(node).fontSize));
    expect(size).toBeGreaterThanOrEqual(18);
    await page.context().close();
  }, 60_000);

  it('one tap opens the kanji under the finger and presses nothing of its panel', async () => {
    const { page, errors } = await open({ go: '?room=dojo' });
    // on a phone of this size "+ Start Review" comes to stand where kanji of the sheet were
    await page.setViewportSize({ width: 430, height: 932 });
    await openWall(page);
    const panel = '#bunki-poster-root [data-el="detail"]';
    const close = () => page.locator(`${panel} [data-act="close-detail"]`).tap();
    await page.evaluate(() => window.__BUNKI_POSTER__.showDetail('庫'));
    const start = await page.locator(`${panel} [data-act="start-review"]`).boundingBox();
    await close();
    await page.evaluate((inside) => {
      window.__pressed = [];
      const note = ({ target }) =>
        target.closest(inside) && window.__pressed.push(target.outerHTML);
      window.addEventListener('click', note, true);
    }, panel);
    let opened = 0;
    for (let across = 6; across < start.width; across += 9) {
      await page.locator('#bunki-poster-root [data-el="search"]').focus();
      await page.touchscreen.tap(start.x + across, start.y + 10);
      await page.waitForTimeout(400); // the click of a tap comes after it
      expect(await page.evaluate(() => window.__pressed)).toEqual([]);
      // a tap beside a field takes the phone's keyboard away
      expect(await page.evaluate(() => document.activeElement.nodeName)).not.toBe('INPUT');
      if (!(await page.locator(panel).isVisible())) continue;
      opened += 1;
      await close();
      await page.evaluate(() => (window.__pressed.length = 0));
    }
    expect(opened).toBeGreaterThan(3);
    expect((await readAppRecord(page)).taken).toEqual([]);
    expect(errors).toEqual([]);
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
