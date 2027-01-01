/* global document, window, process, innerWidth, innerHeight, URL, console, NodeFilter, getComputedStyle, setTimeout, clearTimeout */
// No floating button over another button. Three buttons float over the page: Notes, Look and the report sign. Two
// places were found on the build of 2026-12-27 where one of them took another button's tap:
//   - a word's page on a phone, the word kept in a list: Save printed the whole of "図書館で出会った言葉 ✓", the head let
//     every control be as wide as its words, and Save ran under Notes and the report sign. A tap on Save opened Notes;
//   - the page of one's own texts on a phone: it has the stations and no head. The old sheets kept the report sign a
//     slot at the end of the stations; the stations now take the whole width, and the sign lay on Me.
// Save is now the one control of the head that gives way, and the report sign stands above the stations on every
// page that has them and no head. This walks the pages at the widths of a phone, a tablet and a Mac and asks, at each
// point of each button, whether a floating button takes the tap the button would have had without it.
// A third place was found on the same build: a card of one's own texts has a bar of its own above the stations, and
// just above the stations the sign lay over the end of Show answer and of the fourth grade. It stands in that bar's
// first line, at its end, and the bar is no taller for it: asked in three languages, at six widths, in the page's own
// font and in two wider ones. One thing is not claimed, and the walk says where: a wider font that wraps a grade's own
// words makes the grades taller than the bar's measure, and the sign's place against them is then left open.
// On GitHub's machines Safari's engine now and then gives up on opening a page ("page.goto: WebKit encountered an
// internal error"); it turned this file red at two different places in one evening, with no claim of it failed. That
// one fault gets the one second try of scripts/prototype/second-try.mjs: a fresh browser, and the device's whole walk
// again, because the list the walk keeps lives in the browser that is gone. It is said in the log at once, and an
// overlap the first walk has seen stays seen.
import { Buffer } from 'node:buffer';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { enrichmentFixture, fixture } from '../prototypes/corridor/tools/personal-fixture.mjs';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';
import { GAVE_UP, lookAgain, saidAgain } from '../scripts/prototype/second-try.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CORRIDOR = join(REPO, 'prototypes/corridor');
const BROWSERS = !!process.env.CI || !!process.env.BUNKI_BROWSER;

/**
 * A device's whole walk, with the one second try the test browser gets. `walk` writes what it finds into the list it
 * is given. When the browser itself gave up on opening a page, that is said at once, `fresh` starts a new browser and
 * the whole walk runs once more, into the same list: an overlap the first walk has seen stays seen, whatever the second
 * walk finds. Any other failure, and a second giving up, is the walk's failure.
 */
async function walkedWithOneSecondTry(walk, fresh, where, say = console.log) {
  const faults = [];
  try {
    await lookAgain(
      () => walk(faults),
      fresh,
      () => say(saidAgain([where])),
    );
  } catch (error) {
    if (faults.length)
      say(`Seen before the walk of ${where} failed: ${[...new Set(faults)].join('; ')}.`);
    throw error;
  }
  return [...new Set(faults)];
}

const STOOD_STILL = 'stood still';
/**
 * A limit for a step of the browser that has none of its own. Opening a page, waiting and pressing fail by name
 * after 30 s; reading from the page, setting its width and closing a seat or the browser wait for ever. `call` is
 * such a step, already begun: it comes back as it would, or after `ms` the walk fails and `where()` says where it
 * stood. The helper's own timer is taken away when the step comes back, so that no run waits for it at the end.
 */
function within(where, call, ms = 45_000) {
  let timer;
  const limit = new Promise((_, refuse) => {
    timer = setTimeout(
      () => refuse(new Error(`${STOOD_STILL} for ${ms / 1000} s: ${where()}`)),
      ms,
    );
  });
  return Promise.race([call, limit]).finally(() => clearTimeout(timer));
}

const BACK = true;
/**
 * Where a walk stands, for the step that does not come back: the place and the width the page has there, always
 * both, set together in this one spot. `stands(width, place)` is "shelf at 375"; with BACK the walk is on its way
 * back to that width, "shelf, back to 320". The width comes first, so that a place without one cannot be written.
 */
function walkPlace(who) {
  let said = '';
  return {
    stands(width, place, back = false) {
      if (!Number.isFinite(width) || typeof place !== 'string' || !place)
        throw new TypeError(`a place of the walk is its width and its name: ${width}, ${place}`);
      said = back ? `${place}, back to ${width}` : `${place} at ${width}`;
    },
    said: () => `${who}: ${said}`,
  };
}

describe('a step of the browser that does not come back', () => {
  const never = () => new Promise(() => {});
  const place = () => 'a phone · webkit: shelf at 375, reading the taps';

  it('a step that comes back gives what it gave, and the helper leaves no timer behind', async () => {
    vi.useFakeTimers();
    try {
      await expect(within(place, Promise.resolve(['a tap']))).resolves.toEqual(['a tap']);
      expect(vi.getTimerCount()).toBe(0);
      // a step that fails by itself fails with its own words, not with a standstill
      await expect(within(place, Promise.reject(new Error('its own')))).rejects.toThrow('its own');
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a step that does not come back fails after 45 s and says the page, the width and the step', async () => {
    vi.useFakeTimers();
    try {
      let ended = '';
      within(place, never()).catch((error) => {
        ended = error.message;
      });
      await vi.advanceTimersByTimeAsync(44_999);
      expect(ended).toBe('');
      await vi.advanceTimersByTimeAsync(1);
      expect(ended).toBe('stood still for 45 s: a phone · webkit: shelf at 375, reading the taps');
      expect(vi.getTimerCount()).toBe(0);
      // where it stands is asked when the limit falls, not when the step begins
      let at = 'today at 320';
      within(() => at, never(), 10_000).catch((error) => {
        ended = error.message;
      });
      at = 'me at 430';
      await vi.advanceTimersByTimeAsync(10_000);
      expect(ended).toBe('stood still for 10 s: me at 430');
    } finally {
      vi.useRealTimers();
    }
  });

  it('a standstill is no giving up of the browser: it gets no second try', async () => {
    let walks = 0;
    const walk = async () => {
      walks += 1;
      await within(place, never(), 5);
    };
    await expect(
      walkedWithOneSecondTry(
        walk,
        async () => {},
        'a phone · webkit',
        () => {},
      ),
    ).rejects.toThrow(STOOD_STILL);
    expect(walks).toBe(1);
  });

  it('a place of the walk is its name and its width, always both', () => {
    const where = walkPlace('a phone · webkit');
    where.stands(320, 'keeping a word in a list');
    expect(where.said()).toBe('a phone · webkit: keeping a word in a list at 320');
    where.stands(375, 'shelf');
    expect(where.said()).toBe('a phone · webkit: shelf at 375');
    where.stands(320, 'shelf', BACK);
    expect(where.said()).toBe('a phone · webkit: shelf, back to 320');
    // a place without its width, or a width without its place, is refused where it is written
    expect(() => where.stands('shelf')).toThrow(TypeError);
    expect(() => where.stands(undefined, 'shelf')).toThrow(TypeError);
    expect(() => where.stands(375)).toThrow(TypeError);
    expect(where.said()).toBe('a phone · webkit: shelf, back to 320');
  });

  it('no place of the two walks is set without its width', () => {
    const source = readFileSync(fileURLToPath(import.meta.url), 'utf8');
    const from = source.indexOf('\ndescribe.skipIf(!BROWSERS)');
    const walks = source.slice(from);
    const line = (index) => source.slice(0, from + index).split('\n').length;
    // the place is kept by walkPlace alone: no walk keeps words of its own for it
    expect([...walks.matchAll(/\blet at\b|\bat = /gu)].map(({ index }) => line(index))).toEqual([]);
    // two walks, and one seat for the two cases on a phone
    expect(walks.match(/\bwalkPlace\(/gu)).toHaveLength(3);
    // every limit asks that one spot where the walk stands
    const limits = [...walks.matchAll(/const held = [^;]*;/gu)].map(([text]) => text);
    expect(limits).toHaveLength(2);
    for (const text of limits) expect(text).toContain('where.said()');
    // and wherever a place is set, a width stands first: a name of a width or a number, never the words
    const set = [...walks.matchAll(/\bstands\(\s*([^,)]*)([,)])/gu)];
    expect(set.length).toBeGreaterThanOrEqual(10);
    const bare = set
      .filter(([, first, next]) => next !== ',' || !/^(?:width|w|home|\d+)$/u.test(first.trim()))
      .map(({ 0: text, index }) => `${text} in line ${line(index)}`);
    expect(bare).toEqual([]);
  });

  it('no step of the two walks is left without a limit', () => {
    const source = readFileSync(fileURLToPath(import.meta.url), 'utf8');
    const from = source.indexOf('\ndescribe.skipIf(!BROWSERS)');
    const walks = source.slice(from);
    // the steps Playwright gives no time limit: each stands as the second thing handed to `held(…)` or `within(…)`
    const steps = [
      ...walks.matchAll(
        /\b(?:page|context|browser)\??\s*\.\s*(?:evaluate|setViewportSize|close|newContext|newPage|route|addInitScript)\(|\.count\(\)/gu,
      ),
    ];
    expect(steps.length).toBeGreaterThan(20);
    const bare = steps
      .filter(({ 0: step, index }) => {
        const start = step === '.count()' ? walks.lastIndexOf('page', index) : index;
        return !/,\s*$/u.test(walks.slice(0, start));
      })
      .map(
        ({ 0: step, index }) =>
          `${step} in line ${source.slice(0, from + index).split('\n').length}`,
      );
    expect(bare).toEqual([]);
  });
});

describe('the one second try of a walk', () => {
  const gaveUp = () =>
    new Error(`${GAVE_UP}\nCall log:\n  - navigating to "http://127.0.0.1/", waiting until "load"`);
  const FOUND = 'the report sign takes the tap of Me';
  const SAID = `Opened once more in a fresh browser, because the test browser itself gave up ("${GAVE_UP}"): a phone · webkit.`;
  /**
   * Walks that stand in for the real one: each finds what it is told to, then throws what it is told to. Like the real
   * walk, each writes into the list it is given.
   */
  const standIn = (walks, { freshFails } = {}) => {
    const seen = { walks: 0, browsers: 1, said: [] };
    const walk = async (faults = []) => {
      const { finds = [], throws } = walks[seen.walks] ?? {};
      seen.walks += 1;
      faults.push(...finds);
      if (throws) throw throws;
      return faults;
    };
    const fresh = async () => {
      seen.browsers += 1;
      if (freshFails) throw freshFails;
    };
    const run = () =>
      walkedWithOneSecondTry(walk, fresh, 'a phone · webkit', (line) => seen.said.push(line));
    return { run, seen };
  };

  it('the browser gives up once: the whole walk again in a fresh browser, green, and said in the log', async () => {
    const { run, seen } = standIn([{ throws: gaveUp() }, {}]);
    expect(await run()).toEqual([]);
    expect([seen.walks, seen.browsers, seen.said]).toEqual([2, 2, [SAID]]);
  });

  it('an overlap seen before the browser gave up stays red, though the second walk does not see it', async () => {
    const { run, seen } = standIn([{ finds: [FOUND], throws: gaveUp() }, {}]);
    expect(await run()).toEqual([FOUND]);
    expect([seen.walks, seen.browsers, seen.said]).toEqual([2, 2, [SAID]]);
  });

  it('an overlap the second walk sees is red, and one seen by both walks is told once', async () => {
    const second = standIn([{ throws: gaveUp() }, { finds: [FOUND] }]);
    expect(await second.run()).toEqual([FOUND]);
    const both = standIn([{ finds: [FOUND], throws: gaveUp() }, { finds: [FOUND] }]);
    expect(await both.run()).toEqual([FOUND]);
  });

  it('the browser gives up twice: red, in its own words, no third walk, and the second try is in the log', async () => {
    const { run, seen } = standIn([{ throws: gaveUp() }, { throws: gaveUp() }, {}]);
    await expect(run()).rejects.toThrow(GAVE_UP);
    expect([seen.walks, seen.browsers, seen.said]).toEqual([2, 2, [SAID]]);
  });

  it('the fresh browser does not start: red, no second walk, and the second try is in the log', async () => {
    const { run, seen } = standIn([{ finds: [FOUND], throws: gaveUp() }, {}], {
      freshFails: new Error('browserType.launch: the browser did not start'),
    });
    await expect(run()).rejects.toThrow('did not start');
    expect([seen.walks, seen.browsers]).toEqual([1, 2]);
    expect(seen.said).toEqual([SAID, `Seen before the walk of a phone · webkit failed: ${FOUND}.`]);
  });

  it('another failure, once: red at once, no fresh browser, nothing about a second try in the log', async () => {
    const { run, seen } = standIn([
      { throws: new Error('page.goto: Timeout 30000ms exceeded.') },
      {},
    ]);
    await expect(run()).rejects.toThrow('Timeout 30000ms exceeded');
    expect([seen.walks, seen.browsers, seen.said]).toEqual([1, 1, []]);
  });

  it('a claim of the walk that fails and quotes the browser’s words, once: red at once', async () => {
    const { run, seen } = standIn([
      { throws: new Error(`expected "${GAVE_UP}" to be visible`) },
      {},
    ]);
    await expect(run()).rejects.toThrow('to be visible');
    expect([seen.walks, seen.browsers, seen.said]).toEqual([1, 1, []]);
  });

  it('no walk gives up: one walk, nothing in the log', async () => {
    const { run, seen } = standIn([{}]);
    expect(await run()).toEqual([]);
    expect([seen.walks, seen.browsers, seen.said]).toEqual([1, 1, []]);
  });
});

describe('the rules that keep the floating buttons clear', () => {
  const css = readFileSync(join(CORRIDOR, 'bars.css'), 'utf8');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].map(([, selector, body]) => ({
    selector: selector.replace(/\/\*[\s\S]*?\*\//gu, '').trim(),
    body,
  }));

  it('Save is the control of the head that gives way: it may be narrower than its words, and what is over is cut', () => {
    const save = rules.filter(({ selector }) => selector === '& > :is(#chrome-keep, #sheet-take)');
    const body = save.map((rule) => rule.body).join(' ');
    expect(body).toMatch(/flex-shrink:\s*1\s*!important/u);
    expect(body).toMatch(/overflow:\s*hidden\s*!important/u);
  });

  it('the report sign stands above the stations on every page that has them and no head, not on the first screen alone', () => {
    const above = rules.filter(
      ({ selector, body }) =>
        selector.endsWith('> #bunki-reports-root > .br-rail') &&
        selector.includes('.has-primary-tabs') &&
        /--primary-tabs-height/u.test(body),
    );
    expect(above.length).toBe(1);
    expect(above[0].selector).toContain(":not(:has(#app > .chrome[data-bar='room']))");
  });

  it('the report sign’s push follows only the page whose drawer is open, and stays above the tabs on a full drawer', () => {
    const phone = css
      .split('@media (max-width: 429.98px) {')
      .slice(1)
      .map((block) => block.split('\n}')[0])
      .join('\n');
    expect(phone).not.toBe('');
    const rules = [...phone.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].map(([, sel, body]) => ({
      selector: sel.replace(/\s+/gu, ' ').trim(),
      body,
    }));
    const railPushRules = rules.filter(
      ({ selector, body }) =>
        selector.endsWith('> #bunki-reports-root > .br-rail') &&
        body.includes('--save-drawer-push'),
    );
    // only the room's sign steps with a drawer, and only under that drawer's own kind
    expect(railPushRules.length).toBe(1);
    expect(railPushRules[0].selector).toContain("html[data-save-drawer='room']");
    // on a word page no rule puts the report sign on the path's line: it stays in the head above the menu's top
    expect(
      rules.some(
        ({ selector, body }) =>
          selector.includes('body:not(.zen):has(#sheet') &&
          selector.endsWith('> #bunki-reports-root > .br-rail') &&
          /inset|top:/u.test(body),
      ),
    ).toBe(false);

    // a long list of lists can ask for the drawer's uncapped max-height (100dvh - bar - 24px); neither sign nor menu may cross the stations
    const roomSign = railPushRules[0]?.body || '';
    const roomClamp =
      /max\(0px, min\(var\(--save-drawer-push, 0px\), max\(0px, calc\(100dvh - env\(safe-area-inset-top, 0px\) - var\(--primary-tabs-height, 62px\) - (\d+)px\)\)\)\)/u.exec(
        roomSign,
      );
    expect(roomClamp, 'room push clamp').not.toBeNull();
    const roomDrawer =
      /\[data-drawer-for='room'\]\s*\{[^}]*max-height:\s*max\(0px, calc\(100dvh - var\(--drawer-top, 45px\) - var\(--primary-tabs-height, 62px\) - (\d+)px\)\)/u.exec(
        phone,
      );
    expect(roomDrawer, 'room drawer cap').not.toBeNull();
    const roomTail = Number(roomClamp[1]);
    const drawerTail = Number(roomDrawer[1]);
    for (const [vw, vh, tabsH] of [
      [393, 852, 62],
      [393, 852, 128],
      [375, 667, 62],
      [320, 568, 80],
    ]) {
      const safeTop = 0,
        barH = 45,
        signH = 44;
      const drawerH = Math.min(
        vh - barH - 24,
        Math.max(0, vh - (barH + safeTop) - tabsH - drawerTail),
      );
      const push = Math.max(0, Math.min(drawerH, Math.max(0, vh - safeTop - tabsH - roomTail)));
      const signTop = barH + safeTop + push,
        signBottom = signTop + signH;
      expect(drawerH, `${vw}x${vh}: push never exceeds the clamp's own limit`).toBeLessThanOrEqual(
        Math.max(0, vh - safeTop - tabsH - roomTail),
      );
      expect(signTop, `${vw}x${vh}: sign sits at the drawer's foot, never on the menu`).toBeCloseTo(
        barH + safeTop + drawerH,
        5,
      );
      expect(signBottom, `${vw}x${vh} tabs ${tabsH}px: above the tabs`).toBeLessThanOrEqual(
        vh - tabsH,
      );
      expect(signBottom, `${vw}x${vh}: inside the screen`).toBeLessThanOrEqual(vh);
    }
  });

  it('on a card of one’s own texts the sign stands in the card’s bar, and up to 600 wide the line keeps no room for it', () => {
    // the one rule above the stations reads two measures, and the card's bar sets them
    const above = rules.filter(
      ({ selector, body }) =>
        selector.endsWith('> #bunki-reports-root > .br-rail') &&
        /--primary-tabs-height/u.test(body),
    );
    expect(above.map(({ body }) => body).join(' ')).toMatch(/var\(--bars-sign-in, 4px\)/u);
    expect(above.map(({ body }) => body).join(' ')).toMatch(/var\(--bars-sign-up, 4px\)/u);
    const card = rules.filter(({ selector }) => selector.endsWith(':has(#app .pc-controls)'));
    expect(card.some(({ body }) => /--bars-sign-up:/u.test(body))).toBe(true);
    // the hairline that parted the sign from the stations is not drawn in the bar's line
    const hairline = rules.filter(({ selector }) =>
      selector.endsWith(':has(#app .pc-controls) > #bunki-reports-root > .br-rail::before'),
    );
    expect(hairline.map(({ body }) => body).join(' ')).toMatch(/content:\s*none\s*!important/u);
    // up to 600 wide: the key's name is not drawn, and nothing takes room from the line
    const blocks = (condition) =>
      css
        .split(`@media ${condition} {`)
        .slice(1)
        .map((rest) => rest.slice(0, rest.indexOf('\n}')))
        .filter((block) => block.includes('.pc-dock-label'));
    const narrow = blocks('(max-width: 600px)');
    expect(narrow.length).toBe(1);
    expect(narrow[0]).toMatch(
      /\.pc-dock-label > span:last-child \{ visibility: hidden !important; \}/u,
    );
    expect(narrow[0]).not.toMatch(/padding|margin|width|gap|font|display/u);
    // wider: the key's name ends before the sign
    const wide = blocks('not all and (max-width: 600px)');
    expect(wide.length).toBe(1);
    expect(wide[0]).toMatch(/\.pc-dock-label \{ padding-right: 2\.5rem !important; \}/u);
    // and outside those two, nothing in this sheet touches the line
    const elsewhere = css.split('.pc-dock-label').length - 1;
    expect(elsewhere).toBe(2);
  });
});

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/** The app from its source, with the compiled modules a build would add. */
function startSite() {
  const compiled = new Map(
    buildCorridorModules(REPO).map((entry) => [entry.path.replace(/^\/+/, ''), entry.bytes]),
  );
  compiled.set(
    'build-identity.json',
    JSON.stringify({ schemaVersion: 1, product: 'KAIRO', files: [] }),
  );
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = path === '/' ? 'index.html' : path.replace(/^\/+/, '');
    const file = resolve(CORRIDOR, rel);
    if (!file.startsWith(CORRIDOR + sep) || (!compiled.has(rel) && !existsSync(file))) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(compiled.get(rel) ?? readFileSync(file));
  });
  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () =>
      done({ server, origin: `http://127.0.0.1:${server.address().port}` }),
    ),
  );
}

let server;
let origin;
beforeAll(async () => {
  if (BROWSERS) ({ server, origin } = await startSite());
}, 120_000);
afterAll(async () => {
  await new Promise((done) => (server ? server.close(done) : done()));
});

/**
 * Where a floating button takes a button's tap. A point of a button counts when the floating button is what a tap
 * there reaches, and the button itself would have been reached with the three out of the way: so a button under the
 * head, under a word's page or scrolled out of sight is not counted, only one a reader could otherwise press.
 */
function takenTaps() {
  const shown = (n) =>
    n.getClientRects().length > 0 &&
    n.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const floats = [
    ...document.querySelectorAll('#prototype-open, #bunki-look-seal, #bunki-report-bug'),
  ].filter(shown);
  // a floating button and what carries it over the page, up to the body: a tap its carrier catches is lost as well
  const carried = new Map(
    floats.map((f) => {
      const chain = [];
      for (let n = f; n && n !== document.body; n = n.parentElement) chain.push(n);
      return [f, chain];
    }),
  );
  const name = (n) =>
    n.id
      ? `#${n.id}`
      : (n.getAttribute('aria-label') || n.textContent || n.className || n.tagName)
          .trim()
          .replace(/\s+/gu, ' ')
          .slice(0, 28);
  const controls = [
    ...document.querySelectorAll(
      'button, a[href], [role="button"], [role="tab"], [role="link"], input, select, textarea, summary',
    ),
  ].filter((n) => shown(n) && !floats.some((f) => f === n || f.contains(n) || n.contains(f)));
  const COLUMNS = 9;
  const ROWS = 5;
  const asked = [];
  for (const control of controls) {
    const r = control.getBoundingClientRect();
    const near = floats.filter((f) => {
      const b = f.getBoundingClientRect();
      return (
        Math.min(r.right, b.right) - Math.max(r.left, b.left) >= 1 &&
        Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) >= 1
      );
    });
    if (!near.length || r.width < 4 || r.height < 4) continue;
    for (let row = 0; row < ROWS; row += 1) {
      for (let column = 0; column < COLUMNS; column += 1) {
        const x = r.left + 1 + ((r.width - 2) * column) / (COLUMNS - 1);
        const y = r.top + 1 + ((r.height - 2) * row) / (ROWS - 1);
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        const hit = document.elementFromPoint(x, y);
        const float = hit && near.find((f) => f.contains(hit) || carried.get(f).includes(hit));
        if (float) {
          asked.push({
            control,
            float,
            x,
            y,
            middle: row === (ROWS - 1) / 2 && column === (COLUMNS - 1) / 2,
          });
        }
      }
    }
  }
  // the three out of the way: what would the tap have reached?
  const lifted = [...new Set([...carried.values()].flat())];
  const before = lifted.map((n) => [
    n.style.getPropertyValue('pointer-events'),
    n.style.getPropertyPriority('pointer-events'),
  ]);
  for (const n of lifted) n.style.setProperty('pointer-events', 'none', 'important');
  const found = new Map();
  for (const { control, float, x, y, middle } of asked) {
    const under = document.elementFromPoint(x, y);
    if (!under || !control.contains(under)) continue;
    const key = `${name(float)} over ${name(control)}`;
    const entry = found.get(key) || {
      float: name(float),
      control: name(control),
      // a grade of a card says which one it is, whatever the language
      grade: control.dataset.grade || '',
      // the head, a word page's bar, the stations and a card's own bar stand still: no scrolling frees a button there
      fixed: !!control.closest('#app > .chrome, #sheet > .sheet-bar, #primary-tabs, .pc-controls'),
      // the path under the head scrolls sideways and keeps room at its end for the report sign
      path: !!control.closest('.scale-thread'),
      points: 0,
      middle: false,
    };
    entry.points += 1;
    entry.middle ||= middle;
    found.set(key, entry);
  }
  lifted.forEach((n, index) => {
    if (before[index][0]) n.style.setProperty('pointer-events', ...before[index]);
    else n.style.removeProperty('pointer-events');
  });
  return [...found.values()];
}

/** Scroll what scrolls on this page to its start or to its end. */
function scrollPage(toEnd) {
  const scrollers = [
    document.scrollingElement,
    ...document.querySelectorAll('#sheet, #app, #app > main, #stroke-page'),
  ].filter((n) => n && n.scrollHeight - n.clientHeight > 1);
  for (const n of scrollers) n.scrollTop = toEnd ? n.scrollHeight : 0;
}

/** The report sign against the bar of a card of one's own texts: what of the bar it lies over, and where it stands. */
function signInCardBar() {
  const box = (n) => n.getBoundingClientRect();
  const over = (a, b) =>
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const sign = document.querySelector('#bunki-report-bug');
  const bar = document.querySelector('#app .pc-controls');
  const line = bar.querySelector(':scope > .pc-dock-label');
  const s = box(sign);
  const controls = [...bar.querySelectorAll('button')];
  // the words the line draws, each run of them where it stands
  const words = [];
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (!text.textContent.trim()) continue;
    if (getComputedStyle(text.parentElement).visibility !== 'visible') continue;
    const range = document.createRange();
    range.selectNodeContents(text);
    words.push(...[...range.getClientRects()].filter((r) => r.width && r.height));
  }
  const middle = s.top + s.height / 2;
  const at = document.elementFromPoint(s.left + s.width / 2, middle);
  // a button of the bar by what it is, whatever the language: "grade 4", "reveal"
  const called = (control) =>
    control.dataset.grade
      ? `grade ${control.dataset.grade}`
      : control.dataset.action || control.textContent.trim().slice(0, 24);
  // the bar as high as it would be with no room kept for the sign
  const high = box(bar).height;
  line.style.setProperty('padding-right', '0', 'important');
  const bare = box(bar).height;
  line.style.removeProperty('padding-right');
  return {
    controls: controls.length,
    covered: controls.filter((control) => over(s, box(control)) > 0).map(called),
    wordsUnder: words.filter((r) => over(s, r) > 0).length,
    stations: over(s, box(document.querySelector('#primary-tabs'))),
    size: [Math.round(s.width), Math.round(s.height)],
    pressed: !!at && sign.contains(at),
    inFirstLine: middle >= box(line).top && middle <= box(line).bottom,
    inBar: s.left >= box(bar).left && s.right <= box(bar).right,
    keyDrawn: getComputedStyle(line.lastElementChild).visibility === 'visible',
    tallerForIt: Math.round(high - bare),
    // the buttons taller than the bar's own measure for them (44, or 66 for a grade): their own words have wrapped
    grown: controls
      .filter((control) => box(control).height > (controls.length === 1 ? 44.5 : 66.5))
      .map(called),
    high: Math.round(Math.max(...controls.map((control) => box(control).height))),
    // the hairline that parted the sign from the stations, where the sign stood at their end
    hairline: getComputedStyle(sign.closest('.br-rail'), '::before').content !== 'none',
  };
}

/** The card's bar in another font: `style` is what every part of the bar is given, or nothing for the page's own. */
function setBarFont(style) {
  document.querySelector('#bars-test-font')?.remove();
  if (!style) return;
  const sheet = document.createElement('style');
  sheet.id = 'bars-test-font';
  sheet.textContent = `#app .pc-controls, #app .pc-controls * { ${style} }`;
  document.head.append(sheet);
}

// the card's bar at the widths of two phones, on both sides of the line at 600, on a tablet and on a Mac
const CARD_SIZES = [
  [320, 568],
  [390, 844],
  [600, 900],
  [601, 900],
  [820, 1180],
  [1440, 900],
];
// the page's own font, a font with wider letters, and every letter a seventh of its size further apart, which is
// what a wider font does to a line
const CARD_FONTS = [
  ['the page’s own font', ''],
  ['a wider font', 'font-family: ui-monospace, Menlo, "Courier New", monospace !important;'],
  ['letters a seventh further apart', 'letter-spacing: 0.14em !important;'],
];

/**
 * The one case in which the sign's place is not claimed. The sign takes its height from the bar's own measures: the
 * button is 44 high, a grade 66. On the narrowest phone, in 日本語, with every letter a seventh further apart, a
 * grade's own words wrap ("もう一\n度"); the grades are then 86 high, with or without the sign, and the sign's box
 * reaches 19 px over the top of the fourth grade (measured on 28 December 2026). This case and no other: this width,
 * these four grades, this language, this font, and the fourth grade as the one button under the sign.
 */
const NOT_CLAIMED = {
  width: 320,
  controls: 4,
  lang: 'ja',
  font: CARD_FONTS[2][0],
  button: 'grade 4',
};

/**
 * What one look at the card's bar finds wrong. `seen` is what the page says of the sign and the bar
 * (signInCardBar), `taken` the taps a floating button takes (takenTaps). Everything is asked in full everywhere but
 * in the one case above, and there only while the grades have in fact grown: then the sign may lie over the fourth
 * grade and take its tap, over nothing else, and `notClaimed` says so by name, so that nobody reads it as passed.
 */
function cardBarFaults({ what, width, lang, font, controls, seen, taken }) {
  const where = `${what} at ${width}, ${font}`;
  const asked = {
    controls,
    covered: [],
    wordsUnder: 0,
    stations: 0,
    size: [44, 44],
    pressed: true,
    inFirstLine: true,
    inBar: true,
    // up to 600 wide the key's name keeps its room and is not drawn; wider it is drawn
    keyDrawn: width > 600,
    tallerForIt: 0,
    grown: [],
    hairline: false,
  };
  const unclaimed =
    width === NOT_CLAIMED.width &&
    controls === NOT_CLAIMED.controls &&
    lang === NOT_CLAIMED.lang &&
    font === NOT_CLAIMED.font &&
    seen.grown.length > 0;
  const said = (key) => JSON.stringify(seen[key]);
  const off = Object.keys(asked)
    .filter((key) => {
      if (unclaimed && (key === 'grown' || key === 'inFirstLine')) return false;
      if (unclaimed && key === 'covered')
        return !seen.covered.every((button) => button === NOT_CLAIMED.button);
      return said(key) !== JSON.stringify(asked[key]);
    })
    .map((key) => `${key} is ${said(key)}, not ${JSON.stringify(asked[key])}`);
  const faults = off.length ? [`${where}: ${off.join('; ')}`] : [];
  // no floating button, Notes among them, takes a tap of the bar or of the stations
  for (const tap of taken) {
    if (!tap.fixed) continue;
    const its =
      unclaimed && tap.float === '#bunki-report-bug' && `grade ${tap.grade}` === NOT_CLAIMED.button;
    if (!its) faults.push(`${where}: ${tap.float} takes the tap of ${tap.control}`);
  }
  const notClaimed = unclaimed
    ? `NOT CLAIMED, and not passed · ${where}, 日本語: the grades have grown to ${seen.high} and the report sign lies over ${seen.covered.join(', ') || 'none of them'}`
    : '';
  return { faults, notClaimed };
}

describe('what the walk of a card’s bar lets through', () => {
  const FONTS = CARD_FONTS.map(([font]) => font);
  const WIDTHS = CARD_SIZES.map(([width]) => width);
  /** A made-up look at the bar: the sign over the buttons named, or over none, with the buttons grown or not. */
  const madeUp = ({ width, controls, over = [], grown = true }) => ({
    controls,
    covered: over,
    wordsUnder: 0,
    stations: 0,
    size: [44, 44],
    pressed: true,
    inFirstLine: !over.length,
    inBar: true,
    keyDrawn: width > 600,
    tallerForIt: 0,
    grown: !grown ? [] : controls === 1 ? ['reveal'] : ['grade 1', 'grade 2', 'grade 3', 'grade 4'],
    high: grown ? 86 : controls === 1 ? 44 : 63,
    hairline: false,
  });
  const judged = (lang, { width, controls, font }, seen, taken = []) =>
    cardBarFaults({
      what: controls === 1 ? 'before the answer' : 'the four grades',
      width,
      lang,
      font,
      controls,
      seen,
      taken,
    });
  // The 24 made-up overlaps of the reading of 28 December 2026: at every width, the sign over Show answer and over
  // the fourth grade, in both wider fonts, with the buttons grown. The first form of this walk let all 24 through.
  const overlaps = WIDTHS.flatMap((width) =>
    [1, 4].flatMap((controls) =>
      [FONTS[1], FONTS[2]].map((font) => ({
        width,
        controls,
        font,
        over: [controls === 1 ? 'reveal' : 'grade 4'],
      })),
    ),
  );
  const MEASURED = { width: 320, controls: 4, font: FONTS[2], over: ['grade 4'] };
  const tap = (float, grade, control) => ({ float, control, grade, fixed: true });

  it('in English and in both languages every one of the 24 made-up overlaps is a fault', () => {
    expect(overlaps).toHaveLength(24);
    for (const lang of ['en', 'bi']) {
      for (const overlap of overlaps) {
        const { faults, notClaimed } = judged(lang, overlap, madeUp(overlap));
        expect(faults.length, `${lang} ${JSON.stringify(overlap)}`).toBeGreaterThan(0);
        expect(notClaimed).toBe('');
      }
    }
  });

  it('in 日本語 23 of the 24 are faults; the one let through is the measured case, and it is said by name', () => {
    const through = overlaps.filter(
      (overlap) => judged('ja', overlap, madeUp(overlap)).faults.length === 0,
    );
    expect(through).toEqual([MEASURED]);
    expect(judged('ja', MEASURED, madeUp(MEASURED)).notClaimed).toBe(
      'NOT CLAIMED, and not passed · the four grades at 320, letters a seventh further apart, 日本語: the grades have grown to 86 and the report sign lies over grade 4',
    );
  });

  it('in the measured case itself everything else is still a fault', () => {
    const faultsOf = (seen, taken) => judged('ja', MEASURED, seen, taken).faults;
    // the sign over another grade, or over two of them
    expect(faultsOf(madeUp({ ...MEASURED, over: ['grade 3'] }))).toHaveLength(1);
    expect(faultsOf(madeUp({ ...MEASURED, over: ['grade 3', 'grade 4'] }))).toHaveLength(1);
    // nothing has grown: it is not that case, and the sign over the fourth grade is a fault
    expect(faultsOf(madeUp({ ...MEASURED, grown: false }))).toHaveLength(1);
    // a word under the sign; the bar taller for the sign; the sign out of the bar
    expect(faultsOf({ ...madeUp(MEASURED), wordsUnder: 1 })).toHaveLength(1);
    expect(faultsOf({ ...madeUp(MEASURED), tallerForIt: 20 })).toHaveLength(1);
    expect(faultsOf({ ...madeUp(MEASURED), inBar: false })).toHaveLength(1);
    // the tap of the fourth grade taken by the sign belongs to the case; every other taken tap is a fault
    expect(faultsOf(madeUp(MEASURED), [tap('#bunki-report-bug', '4', '簡単')])).toEqual([]);
    expect(faultsOf(madeUp(MEASURED), [tap('#bunki-report-bug', '3', 'できた')])).toHaveLength(1);
    expect(faultsOf(madeUp(MEASURED), [tap('#prototype-open', '4', '簡単')])).toHaveLength(1);
    expect(faultsOf(madeUp(MEASURED), [tap('#bunki-report-bug', '', '学ぶ')])).toHaveLength(1);
  });

  it('outside it a grown button is a fault in every font, and a taken tap is a fault', () => {
    for (const lang of ['en', 'ja', 'bi']) {
      for (const width of WIDTHS) {
        for (const controls of [1, 4]) {
          for (const font of FONTS) {
            const at = { width, controls, font };
            const measured = lang === 'ja' && width === 320 && controls === 4 && font === FONTS[2];
            expect(
              judged(lang, at, madeUp(at)).faults.length > 0,
              `${lang} ${JSON.stringify(at)}`,
            ).toBe(!measured);
            expect(
              judged(lang, at, madeUp({ ...at, grown: false }), [
                tap('#bunki-report-bug', '4', '簡単'),
              ]).faults,
            ).toHaveLength(1);
          }
        }
      }
    }
  });

  it('a clean look is clean and claims everything, in every language, at every width, in every font', () => {
    for (const lang of ['en', 'ja', 'bi']) {
      for (const width of WIDTHS) {
        for (const controls of [1, 4]) {
          for (const font of FONTS) {
            const at = { width, controls, font };
            expect(judged(lang, at, madeUp({ ...at, grown: false }))).toEqual({
              faults: [],
              notClaimed: '',
            });
          }
        }
      }
    }
  });
});

const LIST = '図書館で出会った言葉';
const WORD = '?read=bunki-essay-n1-city&word=%E8%81%B7%E6%A5%AD';
const ready = () => document.body.dataset.ready === '1' || !!document.documentElement.dataset.room;

// each page: its name, and how to get there
const PAGES = [
  ['first screen', async (page) => page.goto(`${origin}/?sky=1&ui=bi`)],
  ['today', async (page) => page.goto(`${origin}/?room=tray&ui=bi`)],
  ['shelf', async (page) => page.goto(`${origin}/?room=shelf&ui=bi`)],
  ['learn', async (page) => page.goto(`${origin}/?room=dojo&ui=bi`)],
  ['me', async (page) => page.goto(`${origin}/?room=me&ui=bi`)],
  ['an article', async (page) => page.goto(`${origin}/?read=bunki-essay-n1-city&ui=bi`)],
  [
    'a word kept in a list',
    async (page) => {
      await page.goto(`${origin}/${WORD}&ui=bi`);
      await page.locator('#sheet-take .save-place-label', { hasText: LIST }).waitFor();
    },
  ],
  [
    'a word kept in a list, 日本語',
    async (page) => {
      await page.goto(`${origin}/${WORD}&ui=ja`);
      await page.locator('#sheet-take .save-place-label', { hasText: LIST }).waitFor();
    },
  ],
  ['a kanji', async (page) => page.goto(`${origin}/?kanji=%E7%94%9F&ui=bi`)],
  ['a deck’s front page', async (page) => page.goto(`${origin}/?deck=n2&ui=bi`)],
  [
    'one’s own texts',
    async (page) => {
      await page.goto(`${origin}/?room=dojo&ui=bi`);
      await page.waitForFunction(ready);
      await page.locator('[data-deck="personal"]').first().click();
      await page.locator('.pc-file').waitFor({ state: 'attached' });
    },
  ],
];

const DEVICES = [
  [
    'a phone',
    { hasTouch: true },
    [
      [320, 568],
      [375, 667],
      [390, 844],
      [430, 932],
    ],
  ],
  [
    'a tablet and a Mac',
    {},
    [
      [820, 1180],
      [1180, 820],
      [1440, 900],
      [1728, 1000],
    ],
  ],
];

describe.skipIf(!BROWSERS).each([
  ['chromium', chromium],
  ['webkit', webkit],
])('no floating button takes another button’s tap · %s', (engineName, engine) => {
  let browser;
  const launch = () =>
    engine.launch({ headless: true, args: engineName === 'chromium' ? ['--mute-audio'] : [] });
  beforeAll(async () => {
    browser = await launch();
  }, 120_000);
  afterAll(async () => {
    if (browser) await within(() => `${engineName}: closing the browser`, browser.close(), 20_000);
  }, 30_000);

  /** One reader's seat for a case below: where it stands, and a limit for every step that has none of its own. */
  const seat = (width) => {
    const place = walkPlace(`a phone · ${engineName}`);
    place.stands(width, 'a seat of its own');
    return {
      stands: place.stands,
      held: (step, call, ms) => within(() => `${place.said()}, ${step}`, call, ms),
    };
  };

  it('keeps the three targets separate at 320 with larger type', async () => {
    const { held } = seat(320);
    const context = await held(
      'opening it',
      browser.newContext({
        viewport: { width: 320, height: 568 },
        hasTouch: true,
        serviceWorkers: 'block',
      }),
    );
    try {
      await held(
        'dismissing the introduction',
        context.addInitScript(() => {
          window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
        }),
      );
      const page = await held('its page', context.newPage());
      for (const [address, save] of [
        ['?read=bunki-essay-n1-city', '#chrome-keep'],
        [WORD, '#sheet-take'],
      ]) {
        await page.goto(`${origin}/${address}&ui=bi`);
        await page.waitForFunction(ready);
        await page.locator(save).waitFor();
        await page.locator('#prototype-open').waitFor();
        await page.addStyleTag({ content: 'html { font-size: 20px !important; }' });
        const targets = await held(
          'checking taps at 20px',
          page.evaluate(async (selector) => {
            await document.fonts.ready;
            return [selector, '#prototype-open', '#bunki-report-bug'].map((id) => {
              const node = document.querySelector(id);
              const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
              return {
                id,
                width,
                height,
                reachable: [left + 1, (left + right) / 2, right - 1].every((x) =>
                  node.contains(document.elementFromPoint(x, (top + bottom) / 2)),
                ),
              };
            });
          }, save),
        );
        for (const target of targets) {
          expect(target.width, target.id).toBeGreaterThanOrEqual(44);
          expect(target.height, target.id).toBeGreaterThanOrEqual(44);
          expect(target.reachable, target.id).toBe(true);
        }
      }
    } finally {
      await held('closing it', context.close());
    }
  }, 120_000);

  it('on a phone the report sign closes an article’s path line, and on a word’s page it stands in the head, after Notes', async () => {
    const sizes = DEVICES[0][2];
    const [width, height] = sizes[0];
    const { stands: at, held } = seat(width);
    const context = await held(
      'opening it',
      browser.newContext({
        viewport: { width, height },
        serviceWorkers: 'block',
        hasTouch: true,
      }),
    );
    await held(
      'keeping it silent',
      context.route('**/v1/audio/**', (route) =>
        route.request().method() === 'POST' ? route.abort() : route.continue(),
      ),
    );
    await held(
      'its first script',
      context.addInitScript(() => {
        window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
      }),
    );
    const page = await held('its page', context.newPage());
    page.setDefaultTimeout(30_000);
    const places = async (what) => {
      const found = {};
      for (const [w, h] of sizes) {
        at(w, what);
        await held('setting the width', page.setViewportSize({ width: w, height: h }));
        await page.waitForTimeout(350);
        found[w] = await held(
          'reading where they stand',
          page.evaluate(() => {
            const box = (selector) => {
              const r = document.querySelector(selector).getBoundingClientRect();
              return [r.left, r.top, r.width, r.height].map(Math.round);
            };
            return { notes: box('#prototype-open'), sign: box('#bunki-report-bug') };
          }),
        );
      }
      return found;
    };
    try {
      await page.goto(`${origin}/?read=bunki-essay-n1-city&ui=bi`);
      await page.waitForFunction(ready);
      await page.locator('#chrome-keep').waitFor();
      await page.waitForTimeout(700);
      const onArticle = await places('an article');
      at(width, 'the word’s page');
      await held('setting the width', page.setViewportSize({ width, height }));
      await page.goto(`${origin}/${WORD}&ui=bi`);
      await page.waitForFunction(ready);
      await page.locator('#sheet-take').waitFor();
      await page.waitForTimeout(700);
      const onWord = await places('the word’s page');
      for (const [w] of sizes) {
        // a word's page has no Look and no second line for the sign: both stand on the head's line, Notes first
        const [notesLeft, notesTop, notesWide] = onWord[w].notes;
        expect([notesTop, onWord[w].sign[1]], `the head's line at ${w}`).toEqual([0, 0]);
        expect(notesLeft + notesWide, `Notes ends before the sign at ${w}`).toBeLessThanOrEqual(
          onWord[w].sign[0] + 1,
        );
        expect(onWord[w].sign[0] + onWord[w].sign[2]).toBeLessThanOrEqual(w);
        const [left, top, wide] = onArticle[w].sign;
        // the sign is whole on the screen; under 430 it closes the path's line, under the head's 44
        expect(left + wide, `the sign's right edge at ${w}`).toBeLessThanOrEqual(w);
        if (w < 430) expect(top, `the sign's top at ${w}`).toBeGreaterThanOrEqual(44);
      }
    } finally {
      await held('closing it', context.close());
    }
  }, 180_000);

  it('on a phone, while Save’s menu hangs under the head, the path’s line steps down, an article’s report sign with it, and a word page’s sign stays in the head', async () => {
    const { stands: at, held } = seat(390);
    const context = await held(
      'opening it',
      browser.newContext({
        viewport: { width: 390, height: 844 },
        serviceWorkers: 'block',
        hasTouch: true,
      }),
    );
    await held(
      'keeping it silent',
      context.route('**/v1/audio/**', (route) =>
        route.request().method() === 'POST' ? route.abort() : route.continue(),
      ),
    );
    await held(
      'its first script',
      context.addInitScript(() => {
        window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
      }),
    );
    const page = await held('its page', context.newPage());
    page.setDefaultTimeout(30_000);
    /** Top and bottom of the sign, of the path's line of the page on top, and of Save's menu if it hangs there. */
    const lies = () =>
      held(
        'reading where they stand',
        page.evaluate(() => {
          const ends = (n) => {
            const r = n.getBoundingClientRect();
            return [Math.round(r.top), Math.round(r.bottom)];
          };
          const line =
            document.querySelector('#sheet > .scale-thread:not([hidden])') ||
            document.querySelector('#app > .scale-thread');
          const menu = document.querySelector('#vocabulary-list-popover.is-drawer');
          return {
            sign: ends(document.querySelector('#bunki-report-bug')),
            line: ends(line),
            menu: menu ? ends(menu) : null,
          };
        }),
      );
    try {
      for (const [what, address, save] of [
        ['an article', '?read=bunki-essay-n1-city&ui=bi', '#chrome-keep'],
        ['a word’s page', `${WORD}&ui=bi`, '#sheet-take'],
      ]) {
        for (const width of [320, 390]) {
          at(width, what);
          await held('setting the width', page.setViewportSize({ width, height: 844 }));
          await page.goto(`${origin}/${address}`);
          await page.waitForFunction(ready);
          await page.locator(save).waitFor();
          await page.waitForTimeout(700);
          // an article's Save keeps the word that was touched last: one is touched first
          if (save === '#chrome-keep') {
            await page.locator('#reader span.tok.content[data-word]').nth(3).tap();
            await page.waitForTimeout(900);
          }
          const where = `${what} at ${width}`;
          const closed = await lies();
          expect(closed.menu, `${where}: no menu yet`).toBe(null);
          // an article's sign stands on the path's line, a word page's in the head above it
          const inHead = save === '#sheet-take';
          if (inHead)
            expect(closed.sign[1], `${where}: the sign in the head`).toBeLessThanOrEqual(45);
          else {
            expect(closed.sign[0], `${where}: the sign on its line`).toBeGreaterThanOrEqual(
              closed.line[0] - 1,
            );
            expect(closed.sign[1], `${where}: the sign on its line`).toBeLessThanOrEqual(
              closed.line[1] + 1,
            );
          }

          // pressed in the page, as a reader's finger would: the first press keeps, and where that opens no menu the
          // second does
          const press = () =>
            held(
              'pressing Save',
              page.evaluate((s) => document.querySelector(s).click(), save),
            );
          await press();
          await page.waitForTimeout(1200);
          const hangs = await held(
            'looking for the menu',
            page.locator('#vocabulary-list-popover.is-drawer').count(),
          );
          if (!hangs) await press();
          await page.locator('#vocabulary-list-popover.is-drawer').waitFor();
          await page.waitForTimeout(600);
          const open = await lies();
          expect(open.menu[1] - open.menu[0], `${where}: the menu hangs there`).toBeGreaterThan(40);
          // the line has stepped down under the menu, the sign has gone with it, and it lies over nothing of the menu
          expect(open.line[0], `${where}: the line under the menu`).toBeGreaterThanOrEqual(
            open.menu[1] - 1,
          );
          if (inHead) {
            expect(open.sign, `${where}: the sign does not move`).toEqual(closed.sign);
            expect(open.sign[1], `${where}: the sign above the menu`).toBeLessThanOrEqual(
              open.menu[0] + 1,
            );
          } else {
            expect(open.sign[0] - open.line[0], `${where}: the sign on its line`).toBe(
              closed.sign[0] - closed.line[0],
            );
            expect(open.sign[0], `${where}: the sign under the menu`).toBeGreaterThanOrEqual(
              open.menu[1] - 1,
            );
          }
        }
      }
    } finally {
      await held('closing it', context.close());
    }
  }, 180_000);

  it.each(DEVICES)(
    'on %s, on every page and at every width',
    async (device, options, sizes) => {
      const [width, height] = sizes[0];
      /** The whole walk in the browser that stands now, in a seat of its own; what it finds goes into `faults`. */
      const walk = async (faults) => {
        // where the walk stands, for the step that does not come back; and one line a page into the log, so that
        // a walk that is cut off has said how far it came
        const who = `${device} · ${engineName}`;
        const where = walkPlace(who);
        where.stands(width, 'a seat of its own');
        const held = (step, call, ms) => within(() => `${where.said()}, ${step}`, call, ms);
        const context = await held(
          'opening it',
          browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', ...options }),
        );
        // silent: nothing is spoken while the pages are walked
        await held(
          'keeping it silent',
          context.route('**/v1/audio/**', (route) =>
            route.request().method() === 'POST' ? route.abort() : route.continue(),
          ),
        );
        await held(
          'its first script',
          context.addInitScript(() => {
            window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
          }),
        );
        const page = await held('its page', context.newPage());
        page.setDefaultTimeout(30_000);
        try {
          where.stands(width, 'keeping a word in a list');
          console.log(`${who}: keeping a word in a list`);
          // a word is kept in a list with a long name, the way a reader does it: Save, then its menu, New list…
          // (pressed in the page, so the state is reached even where a floating button lies over Save)
          const press = () =>
            held(
              'pressing Save',
              page.evaluate(() => document.querySelector('#sheet-take').click()),
            );
          await page.goto(`${origin}/${WORD}&ui=bi`);
          await page.waitForFunction(ready);
          await page.locator('#sheet-take').waitFor();
          await page.waitForTimeout(600);
          await press();
          // Save can open the chooser straight away or keep the word first.
          await page.waitForSelector(
            '#vocabulary-list-popover.is-drawer, #sheet-take[aria-pressed="true"]',
          );
          const chooser = await held(
            'looking for the chooser',
            page.locator('#vocabulary-list-popover.is-drawer').count(),
          );
          if (!chooser) await press();
          await page.locator('#vocabulary-list-popover.is-drawer #vocabulary-list-new').click();
          await page.locator('#vocabulary-list-popover #vocabulary-list-name').fill(LIST);
          await page.locator('#vocabulary-list-popover #vocabulary-list-create').click();
          // Do not navigate away until the list write is confirmed on this word.
          await page.waitForFunction((name) => {
            const label = document.querySelector(
              '#sheet-take[aria-pressed="true"] .save-place-label',
            );
            return label?.textContent.trim() === name && label.getClientRects().length > 0;
          }, LIST);

          const look = async (where) => {
            for (const end of [false, true]) {
              await held('scrolling', page.evaluate(scrollPage, end));
              await page.waitForTimeout(120);
              for (const taken of await held('reading the taps', page.evaluate(takenTaps))) {
                // a button of the page can be scrolled clear of a floating one; its middle may not be taken where the
                // page begins or ends. A button that stands still may not be touched at all.
                const fault = taken.fixed ? true : !taken.path && taken.middle;
                if (!fault) continue;
                faults.push(
                  `${where}${end ? ', scrolled to the end' : ''}: ${taken.float} takes the tap of ${taken.control}` +
                    ` (${taken.points} of 45 points${taken.middle ? ', its middle among them' : ''})`,
                );
              }
            }
            await held('scrolling back', page.evaluate(scrollPage, false));
          };

          for (const [pageName, go] of PAGES) {
            // back to the first width before the page is opened
            where.stands(width, pageName, BACK);
            console.log(`${who}: ${pageName}`);
            await held('setting the width', page.setViewportSize({ width, height }));
            await go(page);
            await page.waitForFunction(ready);
            await page.waitForTimeout(700);
            for (const [w, h] of sizes) {
              where.stands(w, pageName);
              await held('setting the width', page.setViewportSize({ width: w, height: h }));
              await page.waitForTimeout(350);
              await look(`${pageName} at ${w}`);
              if (pageName.startsWith('a word kept in a list')) {
                // however Save is cut, its words are one line to whoever reads them from the page
                const said = await held(
                  'reading Save’s words',
                  page.evaluate(() => document.querySelector('#sheet-take').innerText.trim()),
                );
                if (/\n/u.test(said)) {
                  faults.push(
                    `${pageName} at ${w}: Save’s words are read in ${said.split('\n').length} lines`,
                  );
                }
              }
              if (pageName !== 'an article') continue;
              // whatever the app writes into the room's Save, it stays clear: a long place, as after a word is kept
              const written = await held(
                'writing a long place into Save',
                page.evaluate((place) => {
                  const keep = document.querySelector('#chrome-keep');
                  const verb = keep?.querySelector('.save-bar-verb');
                  if (!verb) return false;
                  verb.textContent = `${place} ✓`;
                  keep.setAttribute('aria-pressed', 'true');
                  return true;
                }, LIST),
              );
              expect(written, 'the article’s head has its Save').toBe(true);
              await look(`${pageName} at ${w}, a long place written into Save`);
            }
          }
          await held('closing the seat', context.close());
        } catch (error) {
          // the failure that ended the walk is the one to be told, not that the seat of a browser that is gone
          // could not be closed after it
          await held('closing the seat after it', context.close(), 10_000).catch(() => {});
          throw error;
        }
      };
      const fresh = async () => {
        await within(
          () => `${device} · ${engineName}: closing the browser that gave up`,
          browser.close(),
          20_000,
        ).catch(() => {});
        browser = await launch();
      };
      expect(await walkedWithOneSecondTry(walk, fresh, `${device} · ${engineName}`)).toEqual([]);
    },
    // room for two walks and a fresh browser: one walk took 62 to 92 s, here and on GitHub's machines (2026-12-27)
    420_000,
  );

  it.each([
    ['English', 'en'],
    ['日本語', 'ja'],
    ['both languages', 'bi'],
  ])(
    'on a card of one’s own texts the report sign stands in the first line of the card’s bar, clear of Show answer and of the four grades, and the bar is no taller for it, in %s',
    async (language, lang) => {
      /** The card before and after the answer, at every width and in every font; what is wrong goes into `faults`. */
      const walk = async (faults) => {
        const who = `a card of one’s own texts, ${language} · ${engineName}`;
        const [home, homeHigh] = [390, 844];
        const where = walkPlace(who);
        where.stands(home, 'a seat of its own');
        const held = (step, call, ms) => within(() => `${where.said()}, ${step}`, call, ms);
        const context = await held(
          'opening it',
          browser.newContext({
            viewport: { width: home, height: homeHigh },
            serviceWorkers: 'block',
          }),
        );
        await held(
          'keeping it silent',
          context.route('**/v1/audio/**', (route) =>
            route.request().method() === 'POST' ? route.abort() : route.continue(),
          ),
        );
        await held(
          'its first script',
          context.addInitScript(() => {
            window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
          }),
        );
        const page = await held('its page', context.newPage());
        page.setDefaultTimeout(30_000);
        try {
          where.stands(home, 'bringing the made-up collection');
          // a made-up collection, brought as the file a reader would bring
          const texts = await fixture();
          await page.goto(`${origin}/?entry=shelf&ui=${lang}&deck=personal`);
          await page
            .locator('body[data-view="personaldeck"] .pc-file')
            .waitFor({ state: 'attached' });
          await page.locator('.pc-file').setInputFiles({
            name: 'own-texts.json',
            mimeType: 'application/json',
            buffer: Buffer.from(
              JSON.stringify({ ...texts, enrichment: await enrichmentFixture(texts) }),
            ),
          });
          await page.locator('[data-action="confirm-import"]').click();
          await page.locator('[data-card]').waitFor();

          const look = async (what, controls) => {
            console.log(`${who}: ${what}`);
            for (const [width, height] of CARD_SIZES) {
              where.stands(width, what);
              await held('setting the width', page.setViewportSize({ width, height }));
              for (const [font, style] of CARD_FONTS) {
                where.stands(width, `${what}, ${font}`);
                await held('setting the font', page.evaluate(setBarFont, style));
                await page.waitForTimeout(250);
                const seen = await held('reading the sign', page.evaluate(signInCardBar));
                const taken = await held('reading the taps', page.evaluate(takenTaps));
                const found = cardBarFaults({ what, width, lang, font, controls, seen, taken });
                faults.push(...found.faults);
                // the one case that is not claimed is said by name where it happens: it has not passed
                if (found.notClaimed) console.log(`${found.notClaimed} · ${engineName}`);
              }
            }
            where.stands(home, what, BACK);
            await held('setting the font', page.evaluate(setBarFont, ''));
            await held(
              'setting the width',
              page.setViewportSize({ width: home, height: homeHigh }),
            );
          };
          await look('before the answer', 1);
          where.stands(home, 'showing the answer');
          await page.locator('.pc-controls [data-action="reveal"]').click();
          await page.locator('.pc-controls [data-grade]').first().waitFor();
          await look('the four grades', 4);
          await held('closing the seat', context.close());
        } catch (error) {
          // the failure that ended the walk is the one to be told, as in the walk of the pages
          await held('closing the seat after it', context.close(), 10_000).catch(() => {});
          throw error;
        }
      };
      const fresh = async () => {
        await within(
          () =>
            `a card of one’s own texts, ${language} · ${engineName}: closing the browser that gave up`,
          browser.close(),
          20_000,
        ).catch(() => {});
        browser = await launch();
      };
      expect(
        await walkedWithOneSecondTry(
          walk,
          fresh,
          `a card of one’s own texts, ${language} · ${engineName}`,
        ),
      ).toEqual([]);
    },
    240_000,
  );
});
