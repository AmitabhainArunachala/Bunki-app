/* global URL */
// No floating button over another button: the rules, and the walk in Chromium (see bars-floats-clear.mjs).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { describe, expect, it, vi } from 'vitest';
import { GAVE_UP } from '../scripts/prototype/second-try.mjs';
import {
  BACK,
  BROWSERS,
  CARD_FONTS,
  CARD_SIZES,
  CORRIDOR,
  STOOD_STILL,
  cardBarFaults,
  floatWalks,
  walkPlace,
  walkedWithOneSecondTry,
  within,
} from './bars-floats-clear.mjs';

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
    const source = readFileSync(new URL('./bars-floats-clear.mjs', import.meta.url), 'utf8');
    const from = source.indexOf('\nexport function floatWalks(');
    const walks = source.slice(from);
    const line = (index) => source.slice(0, from + index).split('\n').length;
    // the place is kept by walkPlace alone: no walk keeps words of its own for it
    expect([...walks.matchAll(/\blet at\b|\bat = /gu)].map(({ index }) => line(index))).toEqual([]);
    expect(walks.match(/\bwalkPlace\(/gu)).toHaveLength(2);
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
    const source = readFileSync(new URL('./bars-floats-clear.mjs', import.meta.url), 'utf8');
    const from = source.indexOf('\nexport function floatWalks(');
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

describe.skipIf(!BROWSERS).each([['chromium', chromium]])(
  'no floating button takes another button’s tap · %s',
  floatWalks,
);
