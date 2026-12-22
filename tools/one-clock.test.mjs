/* global process, setTimeout */
/** The gate's one clock (tools/one-clock.mjs): each place a test can ask the time gives the same day, on any day. */
import { execFileSync } from 'node:child_process';
import vm, { createContext, runInNewContext, Script } from 'node:vm';
import { chromium } from 'playwright';
import { expect, test, vi } from 'vitest';
import { startOf, TEST_DAY } from './one-clock.mjs';

const DAY = 'new Date().toISOString().slice(0, 10)';
const day = process.env.BUNKI_TEST_DAY || TEST_DAY;
const expected = (startOf(day) === null ? new Date() : new Date(startOf(day)))
  .toISOString()
  .slice(0, 10);

test('the test, every kind of vm context and the programs it starts are on the one day', () => {
  expect(new Date().toISOString().slice(0, 10)).toBe(expected);
  expect(new Date(Date.now()).toISOString().slice(0, 10)).toBe(expected);
  expect(runInNewContext(DAY)).toBe(expected);
  expect(vm.runInNewContext(DAY, {}, 'named.js')).toBe(expected);
  expect(vm.runInContext(DAY, createContext({}))).toBe(expected);
  expect(new Script(DAY).runInNewContext()).toBe(expected);
  expect(execFileSync(process.execPath, ['-p', DAY]).toString().trim()).toBe(expected);
});

test('a page in a browser is on the one day too, in its frames and after it moves on', async () => {
  const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  try {
    for (const page of [await browser.newPage(), await (await browser.newContext()).newPage()]) {
      await page.goto('data:text/html,<iframe src="data:text/html,framed"></iframe>');
      expect(await page.evaluate(DAY)).toBe(expected);
      expect(await page.frames()[1].evaluate(DAY)).toBe(expected);
      await page.goto('data:text/html,next');
      expect(await page.evaluate(DAY)).toBe(expected);
      const apart = (await page.evaluate('Date.now()')) - Date.now();
      expect(Math.abs(apart)).toBeLessThan(2000);
    }
  } finally {
    await browser.close();
  }
});

test('it is still a Date: it ticks, keeps given dates, and shows nothing of itself in a context', async () => {
  const before = Date.now();
  await new Promise((done) => setTimeout(done, 20));
  expect(Date.now() - before).toBeGreaterThanOrEqual(15);
  expect(new Date(5).getTime()).toBe(5);
  expect(Date.UTC(2020, 0, 1)).toBe(1577836800000);
  expect(new Date()).toBeInstanceOf(Date);
  expect(new Date().constructor).toBe(Date);
  class Later extends Date {}
  expect(new Later()).toBeInstanceOf(Later);
  expect(Object.keys(createContext({ a: 1 }))).toEqual(['a']);
});

test('a test’s own Date, its own Date.now and fake timers win over it', () => {
  class Fixed extends Date {
    constructor(...args) {
      super(...(args.length ? args : [0]));
    }
  }
  expect(runInNewContext('new Date().getTime()', { Date: Fixed })).toBe(0);
  const { now } = Date;
  Date.now = () => 7;
  expect(Date.now()).toBe(7);
  Date.now = now;
  expect(runInNewContext('Date.now = () => 8; Date.now()')).toBe(8);
  vi.useFakeTimers({ now: 1000 });
  expect(Date.now()).toBe(1000);
  vi.useRealTimers();
  expect(new Date().toISOString().slice(0, 10)).toBe(expected);
});
