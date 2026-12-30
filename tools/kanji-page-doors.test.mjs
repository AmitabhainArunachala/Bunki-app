/* global document, history, setTimeout, window */
// A kanji's own page and the Wall. The row D03 of the kanji scoreboard says that "See on the Wall" shows the kanji in the
// middle and that closing the Wall leads back to the page; R09 says that
// no form is offered that has no page. These are the promises around them: a kanji that the Wall's filter would leave out, a second kanji opened from the Wall, a hand that
// moves the Wall while its files are still coming, and a kanji that is not on the Wall at all.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  comes,
  leaveWall,
  openMenu,
  realFirstScreen,
  skyEngine,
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
  ({ open } = room.for('page-doors'));
}, 180_000);
afterAll(async () => {
  await room?.close();
  site?.remove();
});

const DOOR = '#kanji-wall-door';
const pageOf = (ch) => `?kanji=${encodeURIComponent(ch)}`;
const phoneBack = (page) => page.evaluate(() => history.back());
const onPage = (page, ch) =>
  comes(page, (one) => document.querySelector('#sheet .hero-glyph')?.textContent.includes(one), ch);
const stats = (page) =>
  page.evaluate(() => {
    const { filters, corpusScope } = window.__BUNKI_POSTER__.getStats();
    return { filters: filters.map((one) => `${one.type}:${one.value}`), corpusScope };
  });
/** The kanji whose tile the camera of the Wall stands on, once it has come to rest. */
async function inTheMiddle(page, ch) {
  return comes(
    page,
    (one) => {
      const wall = window.__BUNKI_POSTER__;
      const now = wall.getCamera();
      const before = window.__cameraWas;
      window.__cameraWas = now;
      if (!before || before.x !== now.x || before.y !== now.y || before.zoom !== now.zoom)
        return false;
      if (now.zoom < 1.5) return false;
      wall.zoomToKanji(one);
      return new Promise((done) =>
        setTimeout(() => {
          const then = wall.getCamera();
          done(Math.hypot(then.x - now.x, then.y - now.y) * now.zoom < 40);
        }, 700),
      );
    },
    ch,
    20_000,
  );
}
async function toWall(page) {
  await page.locator(DOOR).tap();
  expect(await wallShows(page)).toBe(true);
}

describe('from the page of a kanji to the Wall and back', () => {
  it('the way out is called Back and leads to the same page, with the keyboard on the door', async () => {
    const { page, errors } = await open({ go: pageOf('海') });
    await toWall(page);
    const back = page.locator('#bunki-poster-root .kp-back');
    expect((await back.innerText()).replace(/\s+/gu, ' ').trim()).toBe('← Back');
    // no part of the page under the Wall can be seen or pressed, down to the foot of the phone
    expect(
      await page.evaluate(() =>
        [0.02, 0.5, 0.99].every((part) =>
          document
            .querySelector('#bunki-poster-root')
            .contains(document.elementFromPoint(195, window.innerHeight * part)),
        ),
      ),
    ).toBe(true);
    await phoneBack(page);
    expect(await wallGone(page)).toBe(true);
    expect(await onPage(page, '海')).toBe(true);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('kanji-wall-door');
    await toWall(page);
    await page.keyboard.press('Escape');
    expect(await wallGone(page)).toBe(true);
    expect(await onPage(page, '海')).toBe(true);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 90_000);

  it.each([
    ['a kanji', false],
    ['a kanji that was opened on a word page', true],
  ])(
    'the keyboard reaches nothing under the Wall over the page of %s',
    async (_name, onWord) => {
      const { page } = await open({ go: onWord ? '?sky=0' : pageOf('音') });
      if (onWord) {
        await page.waitForFunction(() => window.__BUNKI_OPEN_ENTRY);
        await page.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('word', '音楽'));
        await page.locator('#sheet').waitFor();
        await page.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('kanji', '音'));
      }
      expect(await onPage(page, '音')).toBe(true);
      await toWall(page);
      /** Where the keyboard stands, when that is in the page or in a room and not in the Wall. */
      const under = () =>
        page.evaluate(() => {
          const at = document.activeElement;
          return at.closest('#app') ? at.id || at.className || at.tagName : '';
        });
      const way = page.locator('#bunki-poster-root [data-act="close"]');
      for (const key of ['Shift+Tab', 'Tab']) {
        await way.focus();
        for (let step = 0; step < 8; step += 1) {
          await page.keyboard.press(key);
          expect(await under()).toBe('');
        }
      }
      // the way led through the search, which opened its suggestions: they are the first thing that a Back folds
      await phoneBack(page);
      expect(
        await comes(page, () => !document.querySelector('.kp-ac-qbtn')?.checkVisibility()),
      ).toBe(true);
      expect(await wallShows(page)).toBe(true);
      await phoneBack(page);
      expect(await wallGone(page)).toBe(true);
      expect(await onPage(page, '音')).toBe(true);
      expect(await comes(page, () => document.activeElement?.id === 'kanji-wall-door')).toBe(true);
      await page.keyboard.press('Shift+Tab');
      expect(await under()).not.toBe(''); // the page is whole again
      if (onWord) {
        await phoneBack(page);
        expect(
          await comes(page, () => document.querySelector('#sheet')?.textContent.includes('音楽')),
        ).toBe(true);
      }
      await page.context().close();
    },
    90_000,
  );

  it('shows a kanji that the chosen filter leaves out, and keeps the choice for the next visit', async () => {
    const { page } = await open({ go: pageOf('日') });
    await toWall(page);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() =>
      window.__BUNKI_POSTER__.setFilter({ type: 'jlpt', value: 'N5', label: 'N5' }),
    );
    const chosen = await stats(page);
    expect(chosen).toEqual({ filters: ['jlpt:N5'], corpusScope: 'joyo' });
    await leaveWall(page);
    expect(await stats(page)).toEqual(chosen); // chosen on this very visit, it stays
    // 丐 is on the Wall only when it shows more than the everyday kanji; 日 is one of the chosen ones
    for (const [ch, seen] of [
      ['丐', { filters: [], corpusScope: 'all' }],
      ['日', chosen],
    ]) {
      await page.evaluate((one) => window.__BUNKI_OPEN_ENTRY.open('kanji', one), ch);
      expect(await onPage(page, ch)).toBe(true);
      await toWall(page);
      expect(await inTheMiddle(page, ch)).toBe(true);
      expect(await stats(page)).toEqual(seen);
      await leaveWall(page);
      expect(await stats(page)).toEqual(chosen);
    }
    await page.context().close();
  }, 120_000);

  it.each([
    ['the way out', (page) => leaveWall(page)],
    ['one Back of the phone', (page) => phoneBack(page)],
    ['Escape', (page) => page.keyboard.press('Escape')],
  ])(
    'shows on the page what was done on the Wall, after %s',
    async (_way, leave) => {
      const { page } = await open({ go: pageOf('海') });
      const save = page.locator('#sheet-take');
      expect((await save.innerText()).trim()).toBe('Save');
      await page.locator(DOOR).evaluate((node) => {
        node.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
      const place = () =>
        page.locator(DOOR).evaluate((node) => Math.round(node.getBoundingClientRect().top));
      const top = await place();
      await toWall(page);
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => window.__BUNKI_POSTER__.showDetail('海'));
      await page.locator('#bunki-poster-root button', { hasText: 'Start Review' }).first().tap();
      await comes(page, () => window.__KAIRO_SRS__.today().keys.includes('kanji:海'));
      if (await page.locator('#bunki-poster-root [data-act="close-detail"]').isVisible())
        await page.locator('#bunki-poster-root [data-act="close-detail"]').tap();
      await leave(page);
      expect(await wallGone(page)).toBe(true);
      expect(
        await comes(
          page,
          () => document.querySelector('#sheet-take')?.innerText.trim() === 'Review',
          null,
          4_000,
        ),
      ).toBe(true);
      // and the learner still stands where they stood
      expect(await page.evaluate(() => document.activeElement?.id)).toBe('kanji-wall-door');
      expect(Math.abs((await place()) - top)).toBeLessThanOrEqual(2);
      await page.context().close();
    },
    60_000,
  );

  it.each([
    ['nothing was done', false],
    ['the kanji went into Review', true],
  ])(
    'leaves the page as the learner left it when on the Wall %s',
    async (_what, starts) => {
      const { page } = await open({ go: pageOf('海') });
      await page.waitForLoadState('networkidle');
      const heads = page.locator('#sheet').locator('summary, [aria-expanded]');
      for (const name of [/同じ訓読み/u, /Books & Dictionaries/iu, /^\s*Sources/iu]) {
        const head = heads.filter({ hasText: name }).filter({ visible: true }).first();
        await head.evaluate((node) =>
          node.scrollIntoView({ block: 'center', behavior: 'instant' }),
        );
        await head.tap();
      }
      await page.locator(DOOR).evaluate((node) => {
        node.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
      const looks = () =>
        page.evaluate((door) => {
          const sheet = document.querySelector('#sheet');
          return {
            open: [...sheet.querySelectorAll('details[open], [aria-expanded="true"]')].map((node) =>
              node.innerText.trim().slice(0, 24),
            ),
            door: Math.round(document.querySelector(door).getBoundingClientRect().top),
          };
        }, DOOR);
      await page.waitForTimeout(500);
      const before = await looks();
      expect(before.open.length).toBeGreaterThanOrEqual(3);
      await toWall(page);
      if (starts) {
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => window.__BUNKI_POSTER__.showDetail('海'));
        await page.locator('#bunki-poster-root button', { hasText: 'Start Review' }).first().tap();
        await comes(page, () => window.__KAIRO_SRS__.today().keys.includes('kanji:海'));
      }
      await leaveWall(page);
      await page.waitForTimeout(500);
      const after = await looks();
      expect(after.open).toEqual(before.open);
      expect(Math.abs(after.door - before.door)).toBeLessThanOrEqual(1);
      expect((await page.locator('#sheet-take').innerText()).trim()).toBe(
        starts ? 'Review' : 'Save',
      );
      await page.context().close();
    },
    60_000,
  );

  it('a second kanji opened from the Wall closes onto the Wall, and the Wall onto the first page', async () => {
    const { page } = await open({ go: pageOf('海') });
    await toWall(page);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__BUNKI_POSTER__.showDetail('音'));
    await page.locator('#bunki-poster-root [data-act="open-page"]').tap();
    expect(await onPage(page, '音')).toBe(true);
    await phoneBack(page);
    expect(await wallShows(page)).toBe(true);
    expect(await comes(page, () => window.__BUNKI_POSTER__.state.selectedChar === '音')).toBe(true);
    await phoneBack(page); // the card of 音 folds
    expect(await comes(page, () => !window.__BUNKI_POSTER__.state.selectedChar)).toBe(true);
    await phoneBack(page);
    expect(await wallGone(page)).toBe(true);
    expect(await onPage(page, '海')).toBe(true);
    await page.context().close();
  }, 90_000);

  it('a page opened from the Wall may itself open the Wall, and each way out shows what lay below', async () => {
    const { page } = await open({ go: pageOf('海') });
    const openPageOf = async (ch) => {
      await page.waitForLoadState('networkidle');
      await page.evaluate((one) => window.__BUNKI_POSTER__.showDetail(one), ch);
      await page.locator('#bunki-poster-root [data-act="open-page"]').tap();
      expect(await onPage(page, ch)).toBe(true);
    };
    const cardOf = (ch) =>
      comes(page, (one) => window.__BUNKI_POSTER__.state.selectedChar === one, ch);
    await toWall(page);
    await openPageOf('音');
    await toWall(page);
    expect(await inTheMiddle(page, '音')).toBe(true);
    await openPageOf('日');
    await phoneBack(page); // the page of 日 closes onto the second Wall
    expect(await wallShows(page)).toBe(true);
    expect(await cardOf('日')).toBe(true);
    await leaveWall(page);
    expect(await onPage(page, '音')).toBe(true);
    await phoneBack(page); // the page of 音 closes onto the first Wall
    expect(await wallShows(page)).toBe(true);
    expect(await cardOf('音')).toBe(true);
    await leaveWall(page);
    expect(await onPage(page, '海')).toBe(true);
    await page.context().close();
  }, 120_000);

  it('does not come up again later when the learner went on from that second page', async () => {
    const { page } = await open({ go: pageOf('海') });
    await toWall(page);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__BUNKI_POSTER__.showDetail('音'));
    await page.locator('#bunki-poster-root [data-act="open-page"]').tap();
    expect(await onPage(page, '音')).toBe(true);
    await page
      .locator('#sheet button')
      .filter({ hasText: /^\s*Home\s*$/u })
      .first()
      .tap();
    await page.locator('#sheet').waitFor({ state: 'detached' });
    // the same page at the same depth, and it was not reached by a way back
    await page.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('kanji', '海'));
    expect(await onPage(page, '海')).toBe(true);
    await page.waitForTimeout(600);
    expect(await page.locator(':root[data-poster-open]').count()).toBe(0);
    await page.context().close();
  }, 90_000);

  it('stays where a hand has moved it when its later files arrive', async () => {
    const { page, context } = await open({ go: pageOf('海') });
    let release;
    const held = new Promise((done) => (release = done));
    await page.locator(DOOR).waitFor();
    await page.waitForLoadState('networkidle');
    await context.route(/share_alike\/kkld\.json/u, async (route) => {
      await held;
      await route.continue();
    });
    await toWall(page);
    await page.waitForTimeout(1500);
    const canvas = page.locator('#bunki-poster-root canvas').first();
    await canvas.dispatchEvent('wheel', { deltaX: 260, deltaY: 340, deltaMode: 0 });
    await page.waitForTimeout(800);
    const camera = () =>
      page.evaluate(() => {
        const { x, y, zoom } = window.__BUNKI_POSTER__.getCamera();
        return { x, y, zoom };
      });
    const moved = await camera();
    release();
    expect(
      await comes(page, () => window.__BUNKI_POSTER__.data.items.some((one) => one.inKkld)),
    ).toBe(true);
    await page.waitForTimeout(600);
    expect(await camera()).toEqual(moved);
    await page.context().close();
  }, 90_000);

  it('is not offered for a kanji that is not on the Wall', async () => {
    const { page } = await open({ go: pageOf('丂') });
    expect(await onPage(page, '丂')).toBe(true);
    await page.waitForLoadState('networkidle');
    expect(await page.locator(DOOR).count()).toBe(0);
    await page.context().close();
  }, 60_000);
});

describe('the other forms of a kanji on its page', () => {
  it.each([
    ['歳', '歲', false, 'old form (kyūjitai)'],
    ['肉', '⺼', false, 'its form as a radical'],
    ['並', '竝', true, ''],
  ])(
    '%s names %s, and it can be pressed only when it has a page: %s',
    async (ch, form, opens, name) => {
      const { page } = await open({ go: pageOf(ch) });
      const part = page.locator('#sheet [data-kanji-variants]').filter({ hasText: form }).first();
      await part.waitFor();
      await page.waitForLoadState('networkidle');
      expect(await part.innerText()).toContain(name);
      expect(await part.locator(`button[data-variant-target="${form}"]`).count()).toBe(
        opens ? 1 : 0,
      );
      if (!opens) expect(await part.locator('button, a, [tabindex]').count()).toBe(0);
      await page.context().close();
    },
    60_000,
  );

  it('of 海 names the printed form that nothing else is known of, and it is nothing to press', async () => {
    const { page } = await open({ go: '?room=dojo' });
    await page.locator('[data-study-door="levels"]').tap();
    await page.locator('#reference-tab-kanji').tap();
    await page.locator('[data-reference-collection="kanken:9級"]').tap();
    await page.locator('#reference-search').fill('海');
    await page.locator('.reference-entry[data-entry-id="海"]').tap();
    const forms = page.locator('#sheet .reference-related');
    await forms.waitFor();
    const named = await forms
      .locator('.entry-row')
      .evaluateAll((rows) =>
        rows.map((row) => [row.querySelector('.row-glyph').textContent, row.tagName]),
      );
    // U+FA45, the old printed form, beside the 海 of the page
    expect(named).toEqual([['\ufa45', 'DIV']]);
    expect(await forms.locator('button, a').count()).toBe(0);
    await page.context().close();
  }, 60_000);
});

describe('the Wall over the first screen', () => {
  it.each([
    ['the sky', { go: '', init: realFirstScreen }],
    ['the older first screen', { go: '?sky=0' }],
  ])(
    'leaves only the tabs in reach, and gives %s back as it was',
    async (name, how) => {
      const { page, errors } = await open(how);
      if (name === 'the sky') await skyEngine(page);
      const hello = page.locator('.pl-intro-ok:visible');
      if (await hello.count()) await hello.first().tap();
      /** What a keyboard could reach outside of the Wall and the tabs; the preview's own buttons are not the app's. */
      const inReach = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('button, a[href], input, select, summary, [tabindex="0"]')]
            .filter(
              (one) =>
                !one.closest(
                  '[inert], #bunki-poster-root, #primary-tabs, #bunki-prototype-root, #bunki-reports-root',
                ) && one.checkVisibility({ visibilityProperty: true }),
            )
            .map((one) => one.id || one.className),
        );
      const before = [...new Set(await inReach())].sort();
      expect(before).toContain('ginga-symbol');
      await openMenu(page);
      await page.locator('#nav-wall').tap();
      expect(await wallShows(page)).toBe(true);
      expect(await inReach()).toEqual([]);
      await page.locator('#bunki-poster-root [data-act="close"]').focus();
      const met = [];
      for (let step = 0; step < 12; step += 1) {
        await page.keyboard.press('Shift+Tab');
        met.push(
          await page.evaluate(() => {
            const at = document.activeElement;
            if (at.closest('#primary-tabs')) return 'tab';
            return at.closest('#app, #drift-layer') ? at.id || at.className : 'other';
          }),
        );
      }
      expect([...new Set(met)].sort()).toEqual(['other', 'tab']);
      await leaveWall(page);
      expect(await comes(page, () => document.activeElement?.id === 'ginga-symbol')).toBe(true);
      expect([...new Set(await inReach())].sort()).toEqual(before);
      // the first screen moves on
      const seen = await page.screenshot();
      await page.waitForTimeout(700);
      expect(seen.equals(await page.screenshot())).toBe(false);
      await openMenu(page); // and the gate can be pressed
      expect(errors).toEqual([]);
      await page.context().close();
    },
    90_000,
  );
});
