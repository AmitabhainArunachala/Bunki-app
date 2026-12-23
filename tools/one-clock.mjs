/* global process */
/** One day for every test (John, 2026-12-22: "let's fix this at a first principles level").
 *
 * A check in the gate must give the same answer for the same change whatever day it runs. On 22 December one test read
 * the calendar, got a word it could not grade, and turned away six finished changes that had nothing to do with it.
 *
 * So the calendar is no longer an input: every test starts at noon in Japan on TEST_DAY, and the clock ticks on from
 * there. That holds for the test itself, for app code it runs in a `node:vm` context (each context has a Date of its
 * own), for the pages it opens in a browser, and for the Node programs it starts. A test that brings its own Date, or
 * vitest's fake timers, keeps them.
 *
 * What the app does on other days is still a test's business: hand the day in and walk through every case, as the word
 * of the day does in word-web-kanji-order.test.mjs. BUNKI_TEST_DAY=2027-02-28 (or a full time, or `today` for the real
 * clock) runs any test on another day. */
import vm from 'node:vm';
import Module, { syncBuiltinESMExports } from 'node:module';

export const TEST_DAY = '2026-12-21';

/** Milliseconds for a day (noon in Japan) or a full time; null for the real clock. */
export function startOf(day) {
  if (day === 'today') return null;
  const at = Date.parse(/^\d{4}-\d\d-\d\d$/u.test(day) ? `${day}T03:00:00Z` : day);
  if (Number.isNaN(at)) throw new Error(`BUNKI_TEST_DAY is not a day: ${day}`);
  return at;
}

/** Run inside a realm (this one or a vm context): its Date tells `now()` wherever it told the real time. */
const setClock = `(function (now) {
  const Real = Date;
  const Clock = new Proxy(Real, {
    construct: (target, args, as) =>
      Reflect.construct(target, args.length ? args : [now()], as === Clock ? target : as),
    apply: () => new Real(now()).toString(),
  });
  const put = (on, key, value) =>
    Object.defineProperty(on, key, { value, writable: true, configurable: true, enumerable: false });
  put(Real, 'now', () => now());
  put(Real.prototype, 'constructor', Clock);
  put(globalThis, 'Date', Clock);
})`;

const INSTALLED = Symbol.for('bunki.one-clock');
const start = startOf(process.env.BUNKI_TEST_DAY || TEST_DAY);

if (start !== null && !globalThis[INSTALLED]) {
  const realNow = Date.now;
  const began = realNow();
  const now = () => start + (realNow() - began);
  const { createContext, runInContext } = vm;

  vm.runInThisContext(setClock)(now);

  vm.createContext = (box = {}, options) => {
    if (typeof box === 'object' && vm.isContext(box)) return box;
    const own = typeof box === 'object' && Object.hasOwn(box, 'Date');
    const context = createContext(box, options);
    if (!own) runInContext(setClock, context)(now);
    return context;
  };
  const fresh = (box, options) =>
    vm.createContext(box, {
      name: options?.contextName,
      origin: options?.contextOrigin,
      codeGeneration: options?.contextCodeGeneration,
      microtaskMode: options?.microtaskMode,
    });
  vm.runInNewContext = (code, box, options) => runInContext(code, fresh(box, options), options);
  vm.Script.prototype.runInNewContext = function (box, options) {
    return this.runInContext(fresh(box, options), options);
  };

  // Playwright's pages: every browser it opens starts its pages on the same clock
  const inPage = `${setClock}(((real, ahead) => () => real() + ahead)(Date.now, ${start - began}));`;
  const opened = new WeakSet();
  const onOneClock = (opens, name) => {
    const open = opens[name].bind(opens);
    opens[name] = async (...args) => {
      const made = await open(...args);
      await made.addInitScript(inPage);
      return made;
    };
  };
  const load = Module._load;
  Module._load = function (request, ...rest) {
    const found = load.call(this, request, ...rest);
    if (!/(?:^|[\\/])playwright(?:-core)?(?:[\\/]index\.js)?$/u.test(request)) return found;
    for (const browser of [found.chromium, found.webkit, found.firefox]) {
      if (!browser || opened.has(browser)) continue;
      opened.add(browser);
      onOneClock(browser, 'launchPersistentContext');
      const launch = browser.launch.bind(browser);
      browser.launch = async (...args) => {
        const running = await launch(...args);
        onOneClock(running, 'newContext'); // browser.newPage opens its own through this
        return running;
      };
    }
    return found;
  };
  syncBuiltinESMExports();

  // the Node programs a test starts read the same clock
  const self = `--import=${import.meta.url}`;
  if (!process.env.NODE_OPTIONS?.includes(self))
    process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS || ''} ${self}`.trim();
  globalThis[INSTALLED] = now;
}
