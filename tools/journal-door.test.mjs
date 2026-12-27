/* global document, window, URL, process, requestAnimationFrame, setTimeout */
// The journal's door: 書く stands right beside 話す in the row of rooms, in both layouts, but only in a build that
// carries the journal. A press goes to the journal's own page, and the way back leads to the row it was pressed in.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serve } from '../design/studio/dictionary/check.mjs';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const APP = join(REPO, 'prototypes/corridor');
const SHOTS = process.env.JOURNAL_DOOR_SHOTS;
const SIZES = { phone: { width: 390, height: 844 }, mac: { width: 1728, height: 1040 } };

let folder;
const sites = {};
beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'journal-door-'));
  const put = (path, body) => {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), body);
  };
  for (const file of buildCorridorModules(REPO))
    put(`site/${file.path.replace(/^\/+/, '')}`, file.bytes);
  put('site/build-identity.json', '{"schemaVersion":1,"product":"KAIRO","files":[]}');
  put('with/journal/door.json', '{"v":1,"open":true}');
  put(
    'with/journal/index.html',
    '<!doctype html><meta charset="utf-8"><title>日記</title><h1>日記</h1>',
  );
  put(
    'with/row.html',
    `<!doctype html><meta charset="utf-8"><title>row</title><main></main><script type="module">
    import { askForJournal, studyDoors } from './modules/study-doors.mjs';
    const el = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
    const high = () => Object.assign(el('div', ''), { style: 'height:3000px' });
    window.draw = () => {
      const doors = studyDoors({ el, tx: (ja) => ja, bi: () => false, due: 0, counts: {}, places: false, guided: '', speaks: true, room: 'dojo', go: {} });
      window.scrollTo(0, 0);
      document.querySelector('main').replaceChildren(high(), ...[doors.speak, doors.write].filter(Boolean), high());
    };
    askForJournal(window.draw);
    </script>`,
  );
  sites.without = await serve(join(folder, 'site'), APP);
  sites.with = await serve(join(folder, 'with'), join(folder, 'site'), APP);
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
}, 120_000);
afterAll(async () => {
  await Promise.all(Object.values(sites).map((s) => s.close()));
  if (folder && existsSync(folder)) rmSync(folder, { recursive: true, force: true });
});

describe.skipIf(!process.env.CI && !process.env.BUNKI_BROWSER).each([
  ['chromium', chromium, ['--mute-audio']],
  ['webkit', webkit, []],
])('the door to the journal, %s', (name, engine, args) => {
  let browser;
  beforeAll(async () => {
    browser = await engine.launch({ headless: true, args });
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
  });

  /** Opens the app on a clean record and goes to the room that holds the row. */
  async function row(site, size, layout, use, before) {
    const context = await browser.newContext({
      viewport: SIZES[size],
      hasTouch: size === 'phone',
      serviceWorkers: 'block',
    });
    const errors = [];
    try {
      await context.addInitScript((layout) => {
        window.localStorage.setItem('kairo-ui-lang', layout === 'places' ? 'ja' : 'bi');
        window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
        if (layout === 'places') window.localStorage.setItem('kairo-layout', 'places');
      }, layout);
      const page = await context.newPage();
      page.setDefaultTimeout(20_000);
      page.on('pageerror', (e) => errors.push(e.message));
      await before?.(page);
      await page.goto(`${sites[site].origin}/index.html?entry=shelf`, {
        waitUntil: 'domcontentloaded',
      });
      const tab = layout === 'places' ? 'tests' : 'learn';
      await page.locator(`#primary-tabs #tab-${tab}`).click();
      await page.locator('[data-study-door="speak"]').waitFor();
      await use(page);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }
  /** The room draws itself again while the decks' counts arrive; this waits for the last time. */
  const settled = (page) =>
    page.waitForFunction(() => {
      const now = document.querySelector('[data-study-door="write"]');
      if (!now || window.__door !== now) {
        window.__door = now;
        window.__since = Date.now();
      }
      return !!now && Date.now() - window.__since > 700;
    });
  /** Puts the button down on the door and leaves that very door in `window.__door`. On a slow machine two counts can
   * come further apart than `settled` waits, and the row is drawn once more before the press. So the door is looked up
   * in the same breath as its place, and the one under the finger is the one that has to stay. */
  const pressDown = async (page) => {
    const place = await page.waitForFunction(() => {
      const now = document.querySelector('[data-study-door="write"]');
      now?.scrollIntoView({ block: 'center', behavior: 'instant' });
      const { x, y, width, height } = now?.getBoundingClientRect() ?? {};
      return height ? { x, y, width, height } : null;
    });
    const at = await place.jsonValue();
    await page.evaluate(() => {
      window.__door = null;
      const pressed = (e) => (window.__door = e.target.closest('[data-study-door="write"]'));
      window.addEventListener('pointerdown', pressed, { capture: true, once: true });
    });
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
    await page.mouse.down();
    expect(await page.evaluate(() => !!window.__door)).toBe(true);
    return at;
  };
  const names = (page) =>
    page.evaluate(() =>
      [...document.querySelectorAll('[data-study-door]')].map((d) => d.dataset.studyDoor),
    );

  it.each(['current', 'places'])(
    'isn’t there in a build without the journal, %s',
    async (layout) => {
      await row('without', 'mac', layout, async (page) => {
        await page.waitForTimeout(1200);
        expect(await names(page)).not.toContain('write');
      });
    },
    30_000,
  );

  it('stays in view while the room draws itself again, and lets go at the first touch', async () => {
    const page = await browser.newPage();
    try {
      await page.goto(`${sites.with.origin}/row.html?room=dojo#write`);
      const seen = () =>
        page.evaluate(async () => {
          const door = document.querySelector('[data-study-door="write"]');
          await new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)));
          const { top, bottom } = door.getBoundingClientRect();
          return top >= 0 && bottom <= window.innerHeight && document.activeElement === door;
        });
      await page.locator('[data-study-door="write"]').waitFor();
      expect(await seen()).toBe(true);
      expect(new URL(page.url()).hash + new URL(page.url()).search).toBe('');
      await page.evaluate(() => window.draw());
      expect(await seen()).toBe(true);
      await page.keyboard.press('Shift');
      await page.evaluate(() => window.draw());
      expect(await seen()).toBe(false);
    } finally {
      await page.close();
    }
  }, 30_000);

  it.each([
    ['current', 'opens at the first press', 'data/assessment/catalog.json'],
    ['places', 'opens at the first press', 'data/assessment/catalog.json'],
    ['current', 'draws them once the press is over', 'data/assessment/catalog.json'],
    ['current', 'opens at the first press', 'decks/kotoba-mine/deck.json'],
    ['current', 'draws them once the press is over', 'decks/kotoba-mine/deck.json'],
  ])(
    'when the counts arrive under a press, %s: %s (%s)',
    async (layout, then, late) => {
      let arrive;
      const held = new Promise((go) => (arrive = go));
      const press = async (page) => {
        await settled(page);
        const { y, height } = await pressDown(page);
        const answered = page.waitForResponse(`**/${late}`);
        arrive();
        await answered;
        await page.waitForTimeout(700);
        const same = () => page.evaluate(() => window.__door.isConnected);
        expect(await same()).toBe(true);
        if (then.startsWith('opens')) {
          await page.mouse.up();
          await page.waitForURL(/\/journal\/index\.html\?from=(?:dojo|tests)$/u);
          return;
        }
        await page.mouse.move(2, y + height / 2);
        await page.mouse.up();
        await page.waitForFunction(() => !window.__door.isConnected);
        expect(await names(page)).toContain('write');
      };
      await row('with', 'mac', layout, press, (page) =>
        page.route(`**/${late}`, async (route) => {
          await held;
          await route.continue();
        }),
      );
    },
    45_000,
  );

  it('counts that arrive in the very moment of the press leave the door under it', async () => {
    // The answer comes between two listeners of one press: the window has heard it, the document hasn't yet.
    const holdCounts = () => {
      const pressed = new Promise((go) =>
        window.addEventListener(
          'pointerdown',
          (e) => e.target.closest('[data-study-door="write"]') && go(),
          true,
        ),
      );
      const own = window.fetch;
      window.fetch = (url, ...rest) =>
        String(url).endsWith('mock/index.json')
          ? pressed.then(() => ({ ok: true, json: () => Promise.resolve({ sets: [] }) }))
          : own(url, ...rest);
    };
    const use = async (page) => {
      await settled(page);
      await pressDown(page);
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => window.__door.isConnected)).toBe(true);
      await page.mouse.up();
      await page.waitForURL(/\/journal\/index\.html\?from=dojo$/u);
    };
    await row('with', 'mac', 'current', use, (page) => page.addInitScript(holdCounts));
  }, 45_000);

  it.each([
    ['its click', 'are drawn after it', 0],
    ['no click at all', 'are drawn half a second later', 0],
    ['its click', 'are drawn after it', 900],
    ['no click at all', 'are drawn half a second later', 900],
  ])(
    'counts that arrive between the lifted finger and %s %s, on a page that stands still for %i ms',
    async (then, _drawn, still) => {
      // A phone sends the click a moment after the finger is up, and none after a long press. How long that takes
      // varies, so the case plays the tap. A page that stands still for longer than the half second may not count
      // that time: the click is told only once the page goes on.
      const holdCounts = () => {
        const lifted = new Promise((go) => (window.__answer = go));
        const own = window.fetch;
        window.fetch = (url, ...rest) =>
          String(url).endsWith('mock/index.json')
            ? lifted.then(() => ({ ok: true, json: () => Promise.resolve({ sets: [] }) }))
            : own(url, ...rest);
      };
      const use = async (page) => {
        await settled(page);
        const stands = await page.evaluate(async (still) => {
          // the door that stands now, as in pressDown
          const door = (window.__door = document.querySelector('[data-study-door="write"]'));
          const finger = { bubbles: true, isPrimary: true, pointerId: 7, pointerType: 'touch' };
          for (const type of ['pointerdown', 'pointerup'])
            door.dispatchEvent(new window.PointerEvent(type, finger));
          window.__answer();
          setTimeout(() => {
            for (const end = Date.now() + still; Date.now() < end;);
          }, 10);
          await new Promise((go) => setTimeout(go, 120));
          return door.isConnected;
        }, still);
        expect(stands).toBe(true);
        // the click lands elsewhere, so the room still stands
        if (then === 'its click') await page.evaluate(() => document.body.click());
        const drawn = page.waitForFunction(() => !window.__door.isConnected, null, {
          timeout: 5000,
        });
        expect(await (await drawn).jsonValue()).toBe(true);
        expect(await names(page)).toContain('write');
      };
      await row('with', 'phone', 'current', use, (page) => page.addInitScript(holdCounts));
    },
    45_000,
  );

  it.each([
    ['after', 'row.html'],
    ['just before', 'row.html?room=dojo#write'],
  ])(
    'keeps the way back when the room draws itself again %s the press',
    async (when, from) => {
      const page = await browser.newPage();
      const greeted = () =>
        page.waitForFunction(() => document.activeElement?.dataset.studyDoor === 'write', null, {
          timeout: 10_000,
        });
      try {
        // a slow answer: the page has been left, and still stands
        await page.route('**/journal/index.html*', async (route) => {
          await new Promise((go) => setTimeout(go, 600));
          await route.continue();
        });
        await page.goto(`${sites.with.origin}/${from}`);
        const door = page.locator('[data-study-door="write"]');
        await door.waitFor();
        if (when === 'just before') await greeted();
        // from within the page, which no longer answers the test once it is being left
        await page.evaluate((first) => {
          setTimeout(() => {
            if (first) window.draw();
            document.querySelector('[data-study-door="write"]').click();
            if (!first) window.draw();
          }, 50);
        }, when === 'just before');
        await page.waitForURL('**/journal/index.html*');
        await page.goBack();
        await greeted();
      } finally {
        await page.close();
      }
    },
    45_000,
  );

  it.each([
    ['current', 'mac'],
    ['current', 'phone'],
    ['places', 'mac'],
    ['places', 'phone'],
  ])(
    'stands beside 話す and leads there and back, %s on a %s',
    async (layout, size) => {
      await row('with', size, layout, async (page) => {
        const door = page.locator('[data-study-door="write"]');
        await settled(page);
        const all = await names(page);
        expect(all[all.indexOf('speak') + 1]).toBe('write');
        expect(all.filter((n) => n === 'write')).toHaveLength(1);
        expect(await door.innerText()).toMatch(
          layout === 'places' ? /^書く\s+今日の一枚/u : /^Write\s+Today’s page/u,
        );
        const [speak, write] = await page.evaluate(() =>
          ['speak', 'write'].map((n) => {
            const { width, height } = document
              .querySelector(`[data-study-door="${n}"]`)
              .getBoundingClientRect();
            return { width, height };
          }),
        );
        expect(write.height).toBeGreaterThanOrEqual(44);
        expect(Math.abs(write.width - speak.width)).toBeLessThan(1.5);
        if (SHOTS) {
          await door.scrollIntoViewIfNeeded();
          await page.screenshot({ path: join(SHOTS, `${name}-${layout}-${size}.png`) });
        }
        // the press scrolls by itself, and finds the new door when the room draws itself again
        await door.click();
        await page.waitForURL(/\/journal\/index\.html\?from=(?:dojo|tests)$/u);
        expect(await page.locator('h1').textContent()).toBe('日記');
        await page.goBack();
        await settled(page);
        // The door that stands is found and asked in one breath. A late count can draw the row again between the two,
        // and a door that has left the page has no focus and measures 0 by 0.
        const seen = await page.evaluate(() => {
          const d = document.querySelector('[data-study-door="write"]');
          const r = d.getBoundingClientRect();
          return {
            inView: r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight,
            focused: document.activeElement === d,
            address: window.location.search + window.location.hash,
          };
        });
        expect(seen).toEqual({ inView: true, focused: true, address: '' });
      });
    },
    60_000,
  );
});
