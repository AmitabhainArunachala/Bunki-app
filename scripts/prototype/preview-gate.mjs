#!/usr/bin/env node
/** A build is ready to show the owner only when this passes. It does what anyone does first, in a real browser at iPhone
 * size, on the exact address (or on a built site served the way a preview address serves it: files only, no voice).
 *
 * Twice, once as a first visit and once in a browser that first opened the address three days earlier:
 *   build      the app is the build it says it is, and "New in this build" names that build
 *   whats-new  the list shows every row this address can do, and says first what it cannot do
 *   go:<row>   pressing the row's Go lands on the changed thing itself, with nothing missing and no error
 *   card       a card in the Study Room can be started, turned and answered, and the count goes down
 *   rooms      no main room is empty: each has words and something to press
 *   speaker    a pressed speaker makes a sound; an address with nothing to hear shows no speaker
 *   note       a note can be sent, or copied where it cannot be sent
 *   word-art   once: a word with a picture opens with it, and its entry is the same as without (word-art-check.mjs): a few
 *              of each kind here, and all of them with --only word-art, or a share of them with --part 2/4
 *
 *   node scripts/prototype/preview-gate.mjs --base https://preview.example/index.html
 *   node scripts/prototype/preview-gate.mjs --site <built site>     serves that folder itself
 *   ... --engine webkit|chromium   (webkit is what an iPhone runs; it is the default)
 *   ... --shots <dir>              screenshots, results.json and summary.md, outside the checkout
 *   ... --only <check,check>       only these checks (go: for every Go); a part never makes a build ready to show
 *
 * Every run uses a new browser profile that is thrown away. Nothing reaches a learner's record: the Study Room is the
 * address's own trial record in that profile. When the test browser itself gives up on opening a page (second-try.mjs), that
 * check runs once more in a fresh browser and profile, and the summary names it. Exit 0 only when every check was run and passes in both visits.
 */
/* global window, document, HTMLMediaElement, getComputedStyle, NodeFilter, innerWidth, URL */
import { createReadStream, mkdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import playwright from 'playwright-core';
import { voiceLineOf, voiceShortOf } from '../../prototypes/corridor/modules/voice-lines.mjs';
import { ROWS } from '../../prototypes/corridor/whats-new.mjs';
import { lookAgain, saidAgain } from './second-try.mjs';
import { checkWordArt, finishedPage, finishedPages } from './word-art-check.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (name, fallback = '') => {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const ENGINE = arg('--engine', 'webkit');
const ONLY = arg('--only').split(',').filter(Boolean);
const SHOTS = resolve(
  arg('--shots', join(process.env.RUNNER_TEMP || tmpdir(), 'preview-gate', ENGINE)),
);
const away = relative(realpathSync(ROOT), SHOTS);
if (!away || (away !== '..' && !away.startsWith(`..${sep}`) && !isAbsolute(away))) {
  console.error(`--shots must be outside the checkout: ${SHOTS}`);
  process.exit(2);
}
mkdirSync(SHOTS, { recursive: true });

/** A preview address as it is: files by their own names. A folder, or a file that is not there, is a 404. */
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.gz': 'application/gzip',
  '.m4a': 'audio/mp4',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
async function fileHost(site) {
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    const file = resolve(site, `.${path}`);
    let size = -1;
    try {
      const info = statSync(file);
      if (file.startsWith(site + sep) && info.isFile() && !path.endsWith('/')) size = info.size;
    } catch {
      /* not there */
    }
    if (size < 0 || !['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
      return response.end('<h1>Not found</h1>');
    }
    response.writeHead(200, {
      'content-type': TYPES[extname(file)] || 'application/octet-stream',
      'content-length': size,
      'cache-control': 'no-cache',
    });
    if (request.method === 'HEAD') return response.end();
    return createReadStream(file).pipe(response);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return {
    base: `http://127.0.0.1:${server.address().port}/index.html`,
    close: () => server.close(),
  };
}

const site = arg('--site');
const host = site ? await fileHost(realpathSync(resolve(site))) : null;
const BASE = host ? host.base : arg('--base');
if (!/^https?:\/\/.+\.html$/u.test(BASE)) {
  console.error(
    'Name the built site (--site <dir>) or the exact page (--base https://.../index.html).',
  );
  process.exit(2);
}
const ORIGIN = new URL(BASE).origin;
const DAY = 24 * 3600e3;
const NOW = Date.now();
const results = [];
const again = []; // what was looked at once more, because the test browser gave up
const PHONE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  hasTouch: true,
  ...(ENGINE === 'firefox' ? {} : { isMobile: true }),
  locale: 'en-US',
  timezoneId: 'Asia/Tokyo',
};
const must = (ok, message) => {
  if (!ok) throw new Error(message);
};

/** Runs before the app: keeps the room quiet and writes down every sound that was asked for. */
function listen() {
  window.__sound = [];
  const media = HTMLMediaElement.prototype;
  const play = media.play;
  media.play = function () {
    // `src` is what is asked for now; right after a change `currentSrc` still names the clip before it (both engines)
    const src = String(this.src || this.currentSrc || '');
    // the app's own silent clip that opens the player on an iPhone is not a voice
    if (!src.startsWith('data:audio/wav')) window.__sound.push(src.slice(0, 120));
    this.muted = true;
    return play.call(this);
  };
}

/** The sky draws on a graphics card and stands aside for the old first screen where there is none, as on a test machine.
 * A phone has one, and its first screen is this same sky. So, on the sky's own address only, the machine's software drawing is let through: what is judged is
 * the sky, not the screen that replaces it. */
function drawTheSky() {
  if (!new window.URLSearchParams(window.location.search).has('skydir')) return;
  // the app keeps its older first screen for a browser that says it is driven; a person's browser never says so
  Object.defineProperty(window.Navigator.prototype, 'webdriver', { get: () => false });
  const canvas = window.HTMLCanvasElement.prototype;
  const getContext = canvas.getContext;
  canvas.getContext = function (kind, options) {
    return kind === 'webgl2'
      ? getContext.call(this, kind, { ...options, failIfMajorPerformanceCaveat: false })
      : getContext.call(this, kind, options);
  };
  const gl = window.WebGL2RenderingContext?.prototype;
  if (!gl) return;
  const getParameter = gl.getParameter;
  gl.getParameter = function (name) {
    const said = getParameter.call(this, name);
    return name === 0x9246 || name === this.RENDERER ? 'preview gate' : said;
  };
}

async function profile() {
  const context = await browser.newContext(PHONE);
  await context.addInitScript(listen);
  await context.addInitScript(drawTheSky);
  return context;
}
async function openPage(context, query = '') {
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const log = [];
  page.on('console', (message) => {
    if (message.type() === 'error')
      log.push(
        `console: ${message.text().slice(0, 240)} ${message.location()?.url?.replace(ORIGIN, '') || ''}`.trim(),
      );
  });
  page.on('pageerror', (error) =>
    log.push(`uncaught: ${String(error.message || error).slice(0, 240)}`),
  );
  page.on('response', (response) => {
    if (response.status() >= 400)
      log.push(`http ${response.status()} ${response.url().replace(ORIGIN, '')}`);
  });
  await page.goto(BASE + query, { waitUntil: 'load' });
  await up(page);
  return { page, log };
}
const up = async (page) => {
  await page.waitForFunction(() => document.body?.dataset.ready === '1', null, { timeout: 60000 });
  await page.locator('#prototype-open').waitFor({ state: 'attached' });
};
const room = (page) => page.frameLocator('iframe[data-study-room-frame]');
const place = (page, land) => (land.room ? room(page) : page).locator(land.see).first();
/** Safari's engine reports a request that leaving the page cut off as an error of "access control checks". Access control
 * is only ever asked between two origins, so on a file of this very address the sentence means the cut and nothing else; a
 * file that is missing or refused still answers with its number and is caught by that. */
const HOST = new URL(BASE).host;
const cutOff = (line) => {
  const file = /^uncaught: (.*) due to access control checks\.?$/.exec(line)?.[1];
  return !!file && (file.includes(`/${HOST}/`) || file.startsWith(`${HOST}/`));
};
/** the notes are asked for at /__feedback, and an address without them answers 404: that is not a fault of a screen */
const faults = (log) =>
  log.filter(
    (line) =>
      !/__feedback/.test(line) &&
      !/^console: Failed to load resource/.test(line) &&
      !(ENGINE === 'webkit' && cutOff(line)),
  );

/** How far the page, and the Study Room in it, runs past the side of the screen, in pixels. */
const pastTheSide = (page) =>
  page.evaluate((wide) => {
    const inner = document.querySelector('iframe[data-study-room-frame]')?.contentDocument;
    return [document, inner]
      .filter((doc) => doc?.scrollingElement)
      .map((doc) => doc.scrollingElement.scrollWidth - wide)
      .reduce((most, one) => Math.max(most, one), 0);
  }, PHONE.viewport.width);

async function openList(page, tab = 'new') {
  await page.locator('#prototype-open').tap();
  await page.locator('#prototype-sheet[open]').waitFor();
  if (tab !== 'new') await page.locator(`[data-pl-tab="${tab}"]`).tap();
  await page.waitForFunction(
    () => document.querySelector('#prototype-sheet .pl-build')?.dataset.plBuild,
  );
}
/** the words a person can see on the screen, without the furigana */
const seenWords = (page) =>
  page.evaluate(() => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.parentElement;
      if (
        !node.nodeValue.trim() ||
        at.closest(
          'script, style, rt, #bunki-prototype-root, #bunki-reports-root, #primary-tabs, .chrome',
        )
      )
        continue;
      const box = at.getBoundingClientRect();
      const style = getComputedStyle(at);
      if (
        box.width > 1 &&
        box.height > 1 &&
        box.right > 0 &&
        box.left < innerWidth &&
        style.visibility === 'visible' &&
        Number(style.opacity) > 0.05
      )
        out.push(node.nodeValue.trim());
    }
    return out.join(' ');
  });

async function check(name, visit, seat, query, run) {
  if (ONLY.length && !ONLY.some((one) => name === one || (one === 'go:' && name.startsWith('go:'))))
    return;
  const row = { name, visit, pass: false, detail: '' };
  let session = null;
  const look = async () => {
    session = await openPage(seat.context, query);
    row.detail = String((await run(session)) || '');
    const found = faults(session.log);
    must(!found.length, `${found.length} error(s) on the way: ${found[0]}`);
    const past = await pastTheSide(session.page);
    must(past <= 1, `the screen runs ${past} px past the side of the phone`);
  };
  try {
    await lookAgain(look, seat.fresh, () => again.push(`${visit} · ${name}`));
    row.pass = true;
  } catch (error) {
    row.detail = `${row.detail ? `${row.detail}; ` : ''}${String(error.message || error)
      .split('\n')[0]
      .slice(0, 300)}`;
  }
  const file = `${row.pass ? '' : 'FAILED-'}${visit}-${name.replace(/[^a-z0-9-]+/gi, '-')}.png`;
  await session?.page.screenshot({ path: join(SHOTS, file) }).catch(() => {});
  await session?.page.close().catch(() => {});
  results.push(row);
  console.log(`${row.pass ? 'PASS' : 'FAIL'}  ${visit} · ${name}: ${row.detail}`);
}

async function visit(name, seat) {
  const asked = async (page, path) =>
    page.evaluate(async (to) => {
      const r = await window.fetch(to, { cache: 'no-store' });
      return r.ok ? r.json() : null;
    }, new URL(path, BASE).href);
  // asked outside the checks, so that `--only speaker` knows it too
  const route = await seat.context.request.get(new URL('api/voice-route.json', BASE).href);
  const voice = route.ok() && (await route.json().catch(() => null))?.voice === true;

  await check('build', name, seat, '', async ({ page }) => {
    const identity = await asked(page, 'build-identity.json');
    must(identity?.gitSha, 'the address does not say which build it is');
    await openList(page);
    const says = await page.locator('.pl-build').innerText();
    must(
      says.includes(identity.gitSha.slice(0, 7)),
      `the list is about "${says}", the build is ${identity.gitSha.slice(0, 7)}`,
    );
    return `${identity.gitSha.slice(0, 9)}, ${voice ? 'with' : 'without'} a voice`;
  });

  const finished = await finishedPages(BASE);
  const offered = ROWS.filter((row) => row.needs !== 'voice' || voice);
  await check('whats-new', name, seat, '', async ({ page }) => {
    await openList(page);
    const rows = await page
      .locator('[data-pl-item]')
      .evaluateAll((all) => all.map((row) => row.dataset.plItem));
    must(rows.join() === offered.map((row) => row.id).join(), `the list shows ${rows.join(', ')}`);
    const top = await page.locator('.pl-body, #prototype-sheet').last().innerText();
    if (!voice)
      must(
        /There is no voice at this address/.test(top),
        'it does not say that there is no voice here',
      );
    return `${rows.length} rows`;
  });

  for (const row of offered)
    await check(`go:${row.id}`, name, seat, '', async ({ page }) => {
      await openList(page);
      await page.locator(`[data-pl-go="${row.id}"]`).tap();
      await page.waitForURL((url) =>
        url.search.includes(row.go.slice(1).split('&')[0].split('=')[0]),
      );
      await up(page);
      // a whole build opens a word with its finished page where it has one: then that page, with this word, is the place
      const word = new URL(row.go, BASE).searchParams.get('word');
      const plain = place(page, row.land);
      const own = finished.words.has(word) && page.locator(finishedPage(word)).first();
      const thing = own ? plain.or(own).filter({ visible: true }).first() : plain;
      if (row.land.see === '#bunki-sky')
        await page
          .waitForFunction(
            () => ['mounted', 'gave-back', 'off'].includes(window.__bunkiSkyApp?.state),
            null,
            { timeout: 60000 },
          )
          .catch(() => null)
          .then(async () => {
            const sky = await page.evaluate(() => ({ ...window.__bunkiSkyApp }));
            must(sky.state === 'mounted', `the sky did not come up: ${JSON.stringify(sky)}`);
          });
      await thing.waitFor({ state: 'visible', timeout: 60000 });
      let through = '';
      if (own && (await own.isVisible()) && !(await plain.isVisible())) {
        // a row about the word's page is met by its finished page. Any other row names a thing of its own (a kanji's
        // reading, a sentence taken apart, the choice of a place to save): the finished page is not that thing, so it is
        // looked for where it stands, on the plain page one press behind ("Old page", the entry's last line)
        if (row.land.see === '#sheet') return `lands on the finished page of ${word}`;
        await own.locator('#old').click({ timeout: 15000 });
        await plain.waitFor({ state: 'visible', timeout: 30000 });
        through = `, behind the finished page of ${word}`;
      }
      // the thing stands on the page already: Go owes it a place on the glass, not below its edge
      if (row.arrive?.show)
        await page
          .waitForFunction(
            (see) => {
              const box = document.querySelector(see)?.getBoundingClientRect();
              return box?.height > 0 && box.top >= 0 && box.bottom <= window.innerHeight;
            },
            row.land.see,
            { timeout: 15000 },
          )
          .catch(() => must(false, `${row.land.see} stays off the screen`));
      const words = row.land.room
        ? await room(page).locator('body').innerText()
        : await seenWords(page);
      must(
        words.replace(/\s/g, '').length > 20,
        `it lands on an empty screen: "${words.slice(0, 60)}"`,
      );
      return `lands on ${row.land.see}${through}`;
    });

  await check('card', name, seat, '?room=study-room', async ({ page }) => {
    const study = room(page);
    await study.locator('.today-plan').waitFor({ timeout: 90000 });
    const counts = (await study.locator('.today-counts').innerText()).replace(/\s+/g, ' ');
    const start = study.locator('[data-start]');
    must(await start.count(), `nothing can be started: "${counts}"`);
    await page.screenshot({ path: join(SHOTS, `${name}-study-room.png`) });
    await start.tap();
    const left = async () =>
      Number(/\d+/.exec(await study.locator('[data-study-remaining]').innerText())?.[0]);
    await study.locator('[data-reveal]').waitFor();
    const before = await left();
    await study.locator('[data-reveal]').tap({ position: { x: 40, y: 40 } });
    await study.locator('[data-grade="3"]').waitFor();
    await page.screenshot({ path: join(SHOTS, `${name}-card-turned.png`) });
    await study.locator('[data-grade="3"]').tap();
    await page.waitForFunction((was) => {
      const doc = document.querySelector('iframe[data-study-room-frame]')?.contentDocument;
      const now = /\d+/.exec(doc?.querySelector('[data-study-remaining]')?.textContent || '')?.[0];
      return doc?.querySelector('[data-reveal]') && Number(now) !== was;
    }, before);
    return `"${counts}"; ${before} left, then ${await left()}`;
  });

  await check('rooms', name, seat, '', async ({ page }) => {
    const thin = [];
    for (const id of ['tray', 'shelf', 'dojo', 'search', 'me']) {
      await page.goto(`${BASE}?room=${id}`, { waitUntil: 'load' });
      await up(page);
      await page.waitForTimeout(1500);
      const words = (await seenWords(page)).replace(/\s/g, '').length;
      const doors = await page
        .locator('main button:visible, main a:visible, main input:visible')
        .count();
      if (words < 40 || !doors) thin.push(`${id} (${words} letters, ${doors} things to press)`);
      await page.screenshot({ path: join(SHOTS, `${name}-room-${id}.png`) });
    }
    must(!thin.length, `empty: ${thin.join(', ')}`);
    return 'Today, Read, Learn, Words and Me all have something on them';
  });

  /** A speaker that can be seen can be heard: pressed, it sounds. Where the address has nothing to hear, none is shown. */
  const pressed = async (page, speaker) => {
    if (!voice) {
      await page.waitForTimeout(2500); // the app has asked the address what it can say
      must(!(await speaker.isVisible()), 'a speaker is shown where nothing can be heard');
      return 'nothing can be heard here, and no speaker is shown';
    }
    await page.evaluate(() => (window.__sound = []));
    await speaker.tap();
    const lines = [voiceLineOf('not-paired')[1], voiceShortOf('not-paired')[1]];
    const heard = await page
      .waitForFunction(
        (lines) =>
          window.__sound.length
            ? 'sound'
            : lines.find((line) => document.body.innerText.includes(line)) || false,
        lines,
        { timeout: 15000 },
      )
      .then(
        (handle) => handle.jsonValue(),
        () => '',
      );
    must(heard, 'the speaker was pressed, and nothing was heard and nothing said');
    must(heard === 'sound', `the address has a voice, and the speaker said only "${heard}"`);
    return 'a voice was asked to play';
  };
  const READING = '?read=bunki-essay-n1-city';
  await check('speaker', name, seat, `${READING}&word=%E8%81%B7%E6%A5%AD`, async ({ page }) => {
    const speaker = page.locator('#sheet .voice-say:visible').first();
    await (voice ? speaker : page.locator('#sheet')).waitFor();
    await page.waitForTimeout(1200); // the slip has landed
    return pressed(page, speaker);
  });
  await check('speaker-in-a-box', name, seat, READING, async ({ page }) => {
    const word = page.locator('.reader .tok.content').first();
    await word.waitFor();
    await page.waitForTimeout(1500);
    const box = page.locator('#mini');
    let taps = 0;
    while (taps < 3 && !(await box.isVisible())) {
      await word.tap();
      taps += 1;
      await page.waitForTimeout(900);
    }
    if (!(await box.isVisible())) {
      const stands = await page.evaluate(() => {
        const at = document.querySelector('.reader .tok.content')?.getBoundingClientRect();
        const top = at && document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2);
        const open = [...document.querySelectorAll('#sheet, dialog[open], [role="dialog"]')];
        return `on the word: ${top?.id || top?.className || top?.tagName}; open: ${open.map((one) => one.id || one.className).join(', ') || 'nothing'}`;
      });
      throw new Error(`a tap on a word opened no box (${stands})`);
    }
    return `${await pressed(page, page.locator('#mini-voice'))}, after ${taps} tap(s) on the word`;
  });
  await check('read-aloud', name, seat, READING, async ({ page }) => {
    await page.locator('.reader .tok.content').first().waitFor();
    await page.waitForTimeout(2500);
    await page.keyboard.press('Escape'); // the demonstration box, if it opened
    const bar = page.locator('#listen-open');
    if (!voice) return pressed(page, bar);
    await bar.scrollIntoViewIfNeeded();
    await bar.tap();
    return pressed(page, page.locator('#listen-toggle'));
  });

  await check('note', name, seat, '', async ({ page }) => {
    await openList(page, 'notes');
    await page.locator('#pl-text').fill('A note from the check.');
    const way = page
      .locator('[data-pl-action="copy"], [data-pl-action="send"]:not([disabled])')
      .first();
    await way.waitFor();
    return (await way.innerText()).trim();
  });
}

// (Chromium gives a machine without a graphics card no WebGL at all unless its software drawing is asked for)
const launch = () =>
  playwright[ENGINE].launch({
    headless: true,
    ...(ENGINE === 'chromium' ? { args: ['--enable-unsafe-swiftshader'] } : {}),
  });
let browser = await launch();
async function freshBrowser() {
  await browser.close().catch(() => {});
  browser = await launch();
}
/** One visitor's profile, made by `make`; `fresh` makes it again in a fresh browser. */
async function visitor(make, note) {
  const seat = { context: null };
  const sit = async () => {
    seat.context = await make();
  };
  seat.fresh = async () => {
    await freshBrowser();
    await sit();
  };
  await lookAgain(sit, freshBrowser, () => again.push(note));
  return seat;
}
try {
  const first = await visitor(profile, 'first · its profile');
  await visit('first', first);
  await first.context.close();

  // The later visit: the same profile opened the address, and its Study Room, three days ago.
  const threeDaysAgo = async () => {
    const context = await profile();
    await context.clock.setSystemTime(NOW - 3 * DAY);
    const { page } = await openPage(context, '?room=study-room');
    await room(page).locator('.today-plan').waitFor({ timeout: 90000 });
    await page.close();
    await context.clock.setSystemTime(NOW);
    return context;
  };
  const later = await visitor(threeDaysAgo, 'later · three days ago');
  await visit('later', later);
  await later.context.close();

  if (!ONLY.length || ONLY.includes('word-art')) {
    const row = { name: 'word-art', visit: 'first', pass: false, detail: '' };
    try {
      // every word is a long walk: here a few of each kind, and all of them in word-art.yml when the pictures change
      const part = ONLY.includes('word-art') ? arg('--part') || '1/1' : 'few';
      row.detail = await checkWordArt({ browser, engine: ENGINE, base: BASE, shots: SHOTS, part });
      row.pass = true;
    } catch (error) {
      row.detail = String(error.message || error).slice(0, 4000);
    }
    results.push(row);
    console.log(`${row.pass ? 'PASS' : 'FAIL'}  first · word-art: ${row.detail}`);
  }
} finally {
  await browser.close();
  host?.close();
}

const failed = results.filter((row) => !row.pass);
const part = ONLY.length ? ` (only ${ONLY.join(', ')} was run)` : '';
const ready = !part && results.length > 0 && !failed.length;
const summary = [
  `## ${ready ? 'Ready to show' : 'NOT ready to show'}${part}: ${host ? 'the built site' : BASE} (${ENGINE}, 390 × 844)`,
  '',
  `${results.length - failed.length} of ${results.length} checks passed, on a first visit and on a visit three days later.`,
  ...(again.length ? ['', saidAgain(again)] : []),
  ...(failed.length
    ? ['', ...failed.map((row) => `- **${row.visit} · ${row.name}**: ${row.detail}`)]
    : []),
  '',
].join('\n');
writeFileSync(
  join(SHOTS, 'results.json'),
  `${JSON.stringify({ base: host ? 'site' : BASE, engine: ENGINE, ready, again, results }, null, 2)}\n`,
);
writeFileSync(join(SHOTS, 'summary.md'), summary);
console.log(`\n${summary}`);
process.exit(ready ? 0 : 1);
