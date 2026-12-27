import { execFile } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GAVE_UP, gaveUp } from '../scripts/prototype/second-try.mjs';

/**
 * The two checks that say whether a build can be shown open a page once more, in a fresh browser, when the test browser
 * itself gave up on opening it. Only on exactly that message, only once, and they say so. Both are run here as they are,
 * on a page that has just what one of their checks looks for, in a browser that gives up when it is told to.
 */
const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const TIMEOUT = 'page.goto: Timeout 30000ms exceeded.';
let folder;

const put = (path, body) => writeFileSync(join(folder, path), body);
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'second-try-'));
  mkdirSync(join(folder, 'site'));
  put('site/build-identity.json', '{"gitSha":"abcdef1234567890"}');
  put(
    'site/index.html',
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>t</title><link rel="icon" href="data:,">
    <body data-ready="1"><button id="prototype-open">＋</button><p class="pl-intro-text">試作版</p>
    <button id="kanji-world-door">間</button><iframe data-study-room-frame srcdoc='<p class="today-plan">今日</p>'></iframe>
    <dialog id="prototype-sheet"><p class="pl-nav"><button>この版の新しいもの</button><button>気になるところを書く</button></p>
    <p class="pl-new">新</p><p class="pl-build" data-pl-build="1">abcdef1</p></dialog><script src="open.js"></script>`,
  );
  put(
    'site/open.js',
    `document.getElementById('prototype-open').onclick = () => document.getElementById('prototype-sheet').showModal();`,
  );
  put(
    'give-up.mjs',
    `import { createRequire } from 'node:module';
    const { chromium } = createRequire(process.env.REPO + '/package.json')('playwright-core');
    const { SAYS, AT } = process.env;
    let left = Number(process.env.TIMES);
    const wrap = (on, name, then) => { const own = on[name].bind(on); on[name] = async (...all) => then(await own(...all)); };
    const page = (one) => {
      const own = one.goto.bind(one);
      one.goto = async (to, ...rest) => {
        if (to.includes(AT) && left-- > 0) throw new Error(SAYS + '\\nCall log:\\n  - navigating');
        return own(to, ...rest);
      };
      return one;
    };
    const context = (one) => { wrap(one, 'newPage', page); return one; };
    wrap(chromium, 'launch', (one) => { console.log('A BROWSER STARTS'); wrap(one, 'newContext', context); return one; });`,
  );
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

let run = 0;
const start = (script, only, { times, says = GAVE_UP, at = '' }) =>
  new Promise((done) => {
    const shots = join(folder, `shots-${(run += 1)}`);
    execFile(
      process.execPath,
      [
        ...['--import', join(folder, 'give-up.mjs'), join(REPO, script), '--engine', 'chromium'],
        ...['--site', join(folder, 'site'), '--only', only, '--shots', shots],
      ],
      { env: { ...process.env, REPO, TIMES: String(times), SAYS: says, AT: at } },
      (error, out, err) =>
        done({
          code: error ? error.code : 0,
          out: out + err,
          browsers: out.split('A BROWSER STARTS').length - 1,
          read: (file) => readFileSync(join(shots, file), 'utf8'),
        }),
    );
  });

describe('a test browser that gives up on opening a page', () => {
  it('is known by exactly its own words', () => {
    expect(gaveUp(new Error(`${GAVE_UP}\nCall log:\n  - navigating`))).toBe(true);
    expect(gaveUp(new Error(`opening /: ${GAVE_UP}`, { cause: new Error(GAVE_UP) }))).toBe(true);
    for (const other of [TIMEOUT, `${GAVE_UP} in the app`, `opening /: ${GAVE_UP}`, ''])
      expect(gaveUp(new Error(other))).toBe(false);
    expect(gaveUp(undefined)).toBe(false);
  });
});

describe.skipIf(!process.env.CI && !process.env.BUNKI_BROWSER)('preview-gate.mjs', () => {
  const gate = async (how) => {
    const ran = await start('scripts/prototype/preview-gate.mjs', 'build', how);
    const { results, again } = JSON.parse(ran.read('results.json'));
    const passes = results.map((row) => `${row.visit} ${row.pass}`).join(', ');
    return { ...ran, passes, again, results, summary: ran.read('summary.md') };
  };
  it('opens the page once more in a fresh browser, and says so', async () => {
    const ran = await gate({ times: 1 });
    expect(ran.passes).toBe('first true, later true');
    expect(ran.again).toEqual(['first · build']);
    expect(ran.summary).toMatch(/once more in a fresh browser.*first · build/u);
    expect(ran.browsers).toBe(2);
  }, 60_000);
  it('does the same for the visit of three days ago', async () => {
    const ran = await gate({ times: 1, at: 'room=study-room' });
    expect(ran.passes).toBe('first true, later true');
    expect(ran.again).toEqual(['later · three days ago']);
  }, 60_000);
  it('is red the second time', async () => {
    const ran = await gate({ times: 2 });
    expect(ran.passes).toBe('first false, later true');
    expect(ran.results[0].detail).toContain(GAVE_UP);
    expect(ran.summary).toMatch(/once more in a fresh browser.*first · build/u);
    expect(ran.browsers).toBe(2);
  }, 60_000);
  it('gives no other fault a second try', async () => {
    const ran = await gate({ times: 1, says: TIMEOUT });
    expect(ran.passes).toBe('first false, later true');
    expect(ran.again).toEqual([]);
    expect(ran.summary).not.toContain('once more');
    expect(ran.browsers).toBe(1);
  }, 60_000);
});

describe.skipIf(!process.env.CI && !process.env.BUNKI_BROWSER)('check-prototype-layer.mjs', () => {
  const layer = (how) =>
    start('prototypes/corridor/tools/check-prototype-layer.mjs', 'japanese', how);
  it('opens the page once more in a fresh browser, and says so', async () => {
    const ran = await layer({ times: 1 });
    expect(ran.out).toContain('1 passed, 0 failed.');
    expect(ran.out).toMatch(/once more in a fresh browser.*japanese @ phone/u);
    expect([ran.code, ran.browsers]).toEqual([0, 2]);
  }, 60_000);
  it('is red the second time', async () => {
    const ran = await layer({ times: 2 });
    expect(ran.out).toContain('0 passed, 1 failed.');
    expect(ran.out).toMatch(/once more in a fresh browser.*japanese @ phone/u);
    expect([ran.code, ran.browsers]).toEqual([1, 2]);
  }, 60_000);
  it('gives no other fault a second try', async () => {
    const ran = await layer({ times: 1, says: TIMEOUT });
    expect(ran.out).toContain('0 passed, 1 failed.');
    expect(ran.out).not.toContain('once more');
    expect([ran.code, ran.browsers]).toEqual([1, 1]);
  }, 60_000);
});
