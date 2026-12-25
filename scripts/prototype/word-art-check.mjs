/** Opens every word that has a picture, on a phone and on a desk, and once more with the pictures taken away.
 *
 *   the entry    its words and its buttons are the same with the picture and without it
 *   a phone      the picture spans the screen, its reading is on the first screen, and scrolling reaches the entry
 *   no jump      the picture's space is there from the first moment (each picture is held back a little to see it)
 *   dark look    the phone once more with the system set to dark
 *   a desk       the picture stands at the left and nothing of the entry, its path or its buttons lies over it
 *   the letters  a word laid over a picture stays inside the picture
 *
 * Part of preview-gate.mjs (`--only word-art`). A photograph of every page goes to <shots>/word-art. */
/* global URL, document, getComputedStyle, setTimeout, window */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RECORD = fileURLToPath(
  new URL('../../prototypes/corridor/word-art/index.json', import.meta.url),
);
const PHONE = { width: 390, height: 844 };
const DESKS = [
  { width: 1728, height: 1080 },
  { width: 1280, height: 800 },
];

/** the page of one word, once it has stopped changing: what it says, what can be pressed, and where things stand */
const settled = (page, wantsArt) =>
  page.evaluate(async (wants) => {
    const pause = (ms) => new Promise((done) => setTimeout(done, ms));
    const read = () => {
      const sheet = document.querySelector('#sheet');
      if (!sheet?.querySelector(':scope > h2.headword')) return null;
      const copy = sheet.cloneNode(true);
      copy.querySelectorAll('.word-art, .word-art-credit').forEach((part) => part.remove());
      const words = copy.textContent.replace(/\s+/g, ' ').trim();
      const doors = [...copy.querySelectorAll('button, a[href], summary')].map((door) =>
        (door.getAttribute('aria-label') || door.textContent).replace(/\s+/g, ' ').trim(),
      );
      return { words, doors };
    };
    let last = '';
    let still = 0;
    for (let turn = 0; turn < 60 && still < 4; turn += 1) {
      await pause(150);
      const now = JSON.stringify(read());
      const image = document.querySelector('#sheet > .word-art img');
      const shown = !wants || (image?.complete && image.naturalWidth > 0);
      still = now !== 'null' && now === last && shown ? still + 1 : 0;
      last = now;
    }
    const sheet = document.querySelector('#sheet');
    const box = (part) => {
      const found = typeof part === 'string' ? sheet?.querySelector(part) : part;
      if (!found) return null;
      const { left, right, top, bottom, width, height } = found.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    };
    const image = sheet?.querySelector(':scope > .word-art img');
    return {
      entry: JSON.parse(last || 'null'),
      arts: sheet?.querySelectorAll('.word-art').length ?? 0,
      loaded: image?.naturalWidth ?? 0,
      art: box(':scope > .word-art'),
      picture: box(':scope > .word-art img'),
      say: box('.word-art-say'),
      word: box('.word-art-word'),
      head: box(':scope > h2.headword'),
      path: box(':scope > .scale-thread'),
      foot: box(':scope > .ws-footer-frame'),
      bar: box(':scope > .sheet-bar'),
      face: sheet?.querySelector('.word-art-word')
        ? getComputedStyle(sheet.querySelector('.word-art-word')).fontFamily
        : '',
      credit: sheet?.querySelector('.word-art-credit')?.textContent ?? '',
    };
  }, wantsArt);

async function openApp(browser, base, viewport, engine, withArt, dark) {
  const phone = viewport.width < 600;
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: phone ? 2 : 1,
    hasTouch: phone,
    ...(engine === 'firefox' ? {} : { isMobile: phone }),
    colorScheme: dark ? 'dark' : 'light',
    locale: 'en-US',
    timezoneId: 'Asia/Tokyo',
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  // the app has no address for any word at all, so its own way of opening one is handed to the check
  await page.route(/\/corridor\.js(\?|$)/u, async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: `${await response.text()}\nwindow.__openForCheck = go;`,
    });
  });
  if (!withArt)
    await page.route(/\/word-art\/index\.json/u, (route) =>
      route.fulfill({ status: 404, body: '' }),
    );
  await page.route(/\/word-art\/\d+\.webp/u, async (route) => {
    await new Promise((done) => setTimeout(done, 250));
    await route.continue();
  });
  const record = page.waitForResponse(/\/word-art\/index\.json/u, { timeout: 60000 });
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForFunction(
    () => typeof window.__openForCheck === 'function' && document.body?.dataset.ready === '1',
    null,
    { timeout: 60000 },
  );
  await (await record).finished().catch(() => {});
  await page.waitForTimeout(300);
  return { page, context };
}
const openWord = (page, row) =>
  page.evaluate(
    ({ word, reading }) => {
      document.querySelector('#sheet-close')?.click();
      window.__openForCheck({ t: 'word', id: word, reading }, { instant: true });
      const sheet = document.querySelector('#sheet');
      const art = sheet?.querySelector(':scope > .word-art');
      return art?.getBoundingClientRect().bottom ?? null;
    },
    { word: row.word, reading: row.reading },
  );

/** what is wrong with one page, in words */
function faultsOf(row, view, seen, viewport) {
  const wrong = [];
  const say = (bad, line) => bad && wrong.push(line);
  if (!seen.entry) return ['no entry opened'];
  if (seen.arts !== 1) return [`${seen.arts} pictures on the page`];
  say(!seen.loaded, 'the picture did not load');
  say(!seen.credit, 'Sources does not say whose picture it is');
  if (view === 'phone') {
    say(
      Math.abs(seen.art.left) > 1 || Math.abs(seen.art.right - viewport.width) > 1,
      `the picture runs from ${seen.art.left} to ${seen.art.right}`,
    );
    say(
      seen.say.top < seen.bar.bottom - 1 ||
        seen.say.bottom > (seen.foot?.top ?? viewport.height) + 1,
      `its reading is off the first screen (${Math.round(seen.say.top)} to ${Math.round(seen.say.bottom)})`,
    );
    say(seen.head.top < seen.art.bottom - 1, 'the entry lies over the picture');
    if (row.kind === 'open')
      say(
        seen.head.top > (seen.foot?.top ?? viewport.height),
        'nothing of the entry shows under the picture',
      );
  } else {
    say(seen.art.left > 1, `the picture starts at ${seen.art.left}`);
    for (const [name, part] of [
      ['entry', seen.head],
      ['path', seen.path],
      ['answer row', seen.foot],
    ])
      if (part && part.top > seen.bar.bottom - 1)
        say(part.left < seen.art.right - 1, `the ${name} lies over the picture`);
    say(seen.head.right > viewport.width, 'the entry runs past the side');
    say(seen.head.width < 480, `the entry is only ${Math.round(seen.head.width)} px wide`);
  }
  if (seen.word)
    say(
      seen.word.left < seen.art.left ||
        seen.word.right > seen.art.right ||
        seen.word.top < seen.art.top ||
        seen.word.bottom > seen.art.bottom,
      'its letters leave the picture',
    );
  return wrong;
}

export async function checkWordArt({ browser, engine, base, shots }) {
  const { words } = JSON.parse(readFileSync(RECORD, 'utf8'));
  const out = join(shots, 'word-art');
  mkdirSync(out, { recursive: true });
  const wrong = [];
  const entries = new Map();
  const walk = async (view, viewport, withArt, dark = false) => {
    const { page, context } = await openApp(browser, base, viewport, engine, withArt, dark);
    for (const row of words) {
      const first = await openWord(page, row);
      const seen = await settled(page, withArt);
      const was = entries.get(row.seq) ?? {};
      if (view === 'phone' && !dark)
        entries.set(row.seq, { ...was, [withArt ? 'with' : 'without']: seen.entry });
      if (!withArt) {
        if (seen.arts) wrong.push(`${row.word}: a picture without its record`);
        continue;
      }
      wrong.push(
        ...faultsOf(row, view, seen, viewport).map(
          (line) => `${row.word} (${view} ${viewport.width}): ${line}`,
        ),
      );
      if (first === null)
        wrong.push(`${row.word} (${view}): it opened without its picture's space`);
      else if (seen.art && Math.abs(first - seen.art.bottom) > 1)
        wrong.push(`${row.word} (${view}): the page moved, from ${first} to ${seen.art.bottom}`);
      const look = `${view}${dark ? '-dark' : ''}`;
      const file = (part) =>
        join(out, `${look}-${viewport.width}-${row.seq}-${row.word}${part}.jpg`);
      await page.screenshot({ path: file(''), type: 'jpeg', quality: 72 });
      if (view === 'phone') {
        const reached = await page.evaluate(() => {
          const sheet = document.querySelector('#sheet');
          const head = sheet.querySelector(':scope > h2.headword');
          sheet.scrollTop += head.getBoundingClientRect().top - 60;
          return head.getBoundingClientRect().top;
        });
        if (reached > viewport.height / 2)
          wrong.push(`${row.word}: scrolling does not reach the entry`);
        await page.screenshot({ path: file('-entry'), type: 'jpeg', quality: 60 });
      }
    }
    await context.close();
  };
  await Promise.all([
    walk('phone', PHONE, true),
    walk('phone', PHONE, false),
    walk('phone', PHONE, true, true),
    (async () => {
      for (const desk of DESKS) await walk('desk', desk, true);
    })(),
  ]);
  for (const row of words) {
    const pair = entries.get(row.seq);
    if (JSON.stringify(pair?.with) !== JSON.stringify(pair?.without))
      wrong.push(`${row.word}: the entry is not the same with its picture and without it`);
  }
  if (wrong.length) throw new Error(`${wrong.length} fault(s): ${wrong.slice(0, 40).join(' | ')}`);
  return `${words.length} words, each on a phone, light and dark, and two desks; nothing moved; with the same entry as without a picture`;
}
