/** Opens every word that has a picture, on a phone and on a desk, and once more with the pictures taken away.
 *
 *   the entry    its words and its buttons are the same with the picture and without it
 *   a phone      the picture runs from edge to edge, its reading is on the first screen, and scrolling reaches the entry
 *   no jump      the picture's space is there from the first moment (each picture is held back a little to see it)
 *   dark look    the phone once more with the system set to dark
 *   a desk       the picture stands at the left and nothing of the entry, its path or its buttons lies over it
 *   the letters  a word laid over a picture stays inside the picture
 *
 * A whole build gives most of these words a finished page of their own (word-entries/index.json). Such a word is opened
 * once on a phone and once on a desk: its page comes up, its picture has been drawn and not only answered, nothing runs
 * past the side of the panel that would cut it, and the word stands whole on the first screen.
 *
 * Part of preview-gate.mjs, which opens a few of the words; word-art.yml opens all of them. A photograph of every page goes to <shots>/word-art. */
/* global URL, clearTimeout, document, getComputedStyle, setTimeout, window */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RECORD = fileURLToPath(
  new URL('../../prototypes/corridor/word-art/index.json', import.meta.url),
);
const PHONE = { width: 390, height: 844 };
/** the finished page of a word, open and in the place of the plain one (prototypes/corridor/modules/art-entry.mjs) */
export const finishedPage = (word) => `#sheet[data-art="on"] > .art-entry[aria-label^="${word} "]`;
/** the words that have a finished page at this address, by their spelling and by their number; none where it has no such pages */
export async function finishedPages(base) {
  const answer = await globalThis.fetch(new URL('word-entries/index.json', base));
  if (answer.status === 404) return { words: new Set(), numbers: new Set() };
  if (!answer.ok) throw new Error(`word-entries/index.json answers ${answer.status}`);
  const { entries } = await answer.json();
  return {
    words: new Set(entries.map((entry) => entry.word)),
    numbers: new Set(entries.map((entry) => String(entry.seq))),
  };
}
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

async function openApp(browser, base, viewport, engine, withArt, dark, calm) {
  const phone = viewport.width < 600;
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: phone ? 2 : 1,
    hasTouch: phone,
    ...(engine === 'firefox' ? {} : { isMobile: phone }),
    colorScheme: dark ? 'dark' : 'light',
    reducedMotion: calm ? 'reduce' : 'no-preference',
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
  // Today, not the first screen: its moving words are drawn without a graphics card here and take the machine's time
  await page.goto(new URL('?room=tray', base).href, { waitUntil: 'load' });
  await page.waitForFunction(
    () => typeof window.__openForCheck === 'function' && document.body?.dataset.ready === '1',
    null,
    { timeout: 60000 },
  );
  // its answer, not its end: Chrome never calls a file finished whose text the page does not read (the 404 above)
  await record;
  await page.waitForTimeout(300);
  return { page, context };
}
const openWord = (page, row) =>
  page.evaluate(
    ({ word, reading, seq }) => {
      document.querySelector('#sheet-close')?.click();
      window.__openForCheck({ t: 'word', id: word, reading, seq }, { instant: true });
      const sheet = document.querySelector('#sheet');
      return sheet?.querySelector(':scope > .word-art')?.getBoundingClientRect().bottom ?? null;
    },
    { word: row.word, reading: row.reading, seq: row.seq },
  );

/** the words of one share ("2/4"), or a few that stand for each way a picture is laid out */
function wordsOf(words, part) {
  if (part !== 'few') {
    const [at, of] = part.split('/').map(Number);
    if (!(at >= 1 && at <= of)) throw new Error(`no such share: ${part}`);
    return words.filter((_, i) => i % of === at - 1);
  }
  const kinds = [
    (row) => row.kind === 'lettered' && !row.whole,
    (row) => row.whole,
    (row) => row.kind === 'open' && !row.down && !row.over,
    (row) => row.down,
    (row) => row.over,
  ];
  return kinds.map((is) => words.find(is)).filter(Boolean);
}

/** where two readings of one entry part, in a few words */
function difference(a, b) {
  const [one, two] = [a, b].map((entry) =>
    entry ? `${entry.words} ¦ ${entry.doors.join(' ¦ ')}` : 'no entry',
  );
  let at = 0;
  while (at < one.length && one[at] === two[at]) at += 1;
  const near = (text) => text.slice(Math.max(0, at - 20), at + 60);
  return `with "${near(one)}", without "${near(two)}"`;
}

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
      seen.picture.left - seen.art.left > 1 || seen.art.right - seen.picture.right > 1,
      `the picture is framed: ${seen.picture.left} to ${seen.picture.right}`,
    );
    say(
      seen.say.top < seen.bar.bottom - 1 ||
        seen.say.bottom > (seen.foot?.top ?? viewport.height) + 1,
      `its reading is off the first screen (${Math.round(seen.say.top)} to ${Math.round(seen.say.bottom)})`,
    );
    say(seen.head.top < seen.art.bottom - 1, 'the entry lies over the picture');
  } else {
    say(seen.art.left > 1, `the picture starts at ${seen.art.left}`);
    for (const [name, part] of [
      ['entry', seen.head],
      ['path', seen.path],
      ['answer row', seen.foot],
    ])
      if (part && part.top < seen.art.bottom - 1 && part.bottom > seen.art.top + 1)
        say(part.left < seen.art.right - 1, `the ${name} lies over the picture`);
    say(seen.head.right > viewport.width, 'the entry runs past the side');
    say(seen.head.width < 480, `the entry is only ${Math.round(seen.head.width)} px wide`);
  }
  if (seen.word)
    say(
      seen.word.left < seen.say.left - 2 || seen.word.right > seen.say.right + 2,
      `its letters leave their place (${Math.round(seen.word.left)} to ${Math.round(seen.word.right)})`,
    );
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

/** what is wrong with the finished page of a word that is open, in words. `pictures`: how each entry's pictures were answered */
export const finishedFaults = async (page, row, viewport, pictures) => {
  const own = page.locator(finishedPage(row.word)).first();
  const came = await own.waitFor({ state: 'visible', timeout: 30000 }).then(
    () => true,
    () => false,
  );
  if (!came) return ['its finished page did not open'];
  const slug = await own.getAttribute('data-slug');
  for (let turn = 0; !pictures.has(slug) && turn < 40; turn += 1) await page.waitForTimeout(150);
  const wrong = [];
  const answers = pictures.get(slug) || [];
  if (!answers.length) wrong.push('its finished page asked for no picture');
  if (answers.some((status) => status !== 200))
    wrong.push(`a picture of its finished page was answered ${answers.join(', ')}`);
  // an answer is not a picture: the page is read as it stands, inside the entry's own root
  const seen = await own.evaluate(async (host) => {
    const root = host.shadowRoot;
    const opening = root?.querySelector('#open');
    const pause = (ms) => new Promise((done) => setTimeout(done, ms));
    const drawn = (img) => img.complete && img.naturalWidth > 0;
    const first = [...(opening?.querySelectorAll('img') ?? [])];
    await Promise.race([
      Promise.all(first.map((img) => img.decode().catch(() => null))),
      pause(15000),
    ]);
    await document.fonts.ready;
    // where things stand is read once they have stopped moving
    const box = (node) => {
      const r = node?.getBoundingClientRect();
      return r && r.width > 0 && r.height > 0
        ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
        : null;
    };
    const read = () => ({
      opening: Boolean(opening),
      pictures: first.map((img) => ({
        name: (img.currentSrc || img.src).split('/').at(-1),
        drawn: drawn(img),
        box: box(img),
      })),
      broken: [...(root?.querySelectorAll('img') ?? [])]
        .filter(
          (img) => !first.includes(img) && img.complete && img.currentSrc && !img.naturalWidth,
        )
        .map((img) => img.currentSrc.split('/').at(-1)),
      word: box(root?.querySelector('#word')),
      panels: ['.hall', '.wall']
        .map((name) => [name, root?.querySelector(name)])
        .filter(([, node]) => node)
        .map(([name, node]) => ({
          name,
          box: box(node),
          over: node.scrollWidth - node.clientWidth,
        })),
      wide: document.scrollingElement.scrollWidth,
      height: host.getBoundingClientRect().height,
      top: host.getBoundingClientRect().top,
    });
    let last = '';
    for (let turn = 0, still = 0; turn < 40 && still < 4; turn += 1) {
      await pause(150);
      const now = JSON.stringify(read());
      still = now === last ? still + 1 : 0;
      last = now;
    }
    return JSON.parse(last);
  });
  return [...wrong, ...standingFaults(seen, viewport)];
};

/** what is wrong with a finished page as it stands on the glass. `seen` is what finishedFaults read from it */
export function standingFaults(seen, viewport) {
  const wrong = [];
  const say = (bad, line) => bad && wrong.push(line);
  say(
    seen.height < 200 || seen.top >= viewport.height / 2,
    `its finished page is not on the first screen (from ${seen.top}, ${seen.height} high)`,
  );
  say(seen.wide > viewport.width + 1, `its finished page is ${seen.wide} px wide`);
  for (const panel of seen.panels)
    say(panel.over > 1, `its finished page runs ${panel.over} px past the side of its own panel`);
  if (!seen.opening) return [...wrong, 'its finished page has no opening scene'];
  say(!seen.pictures.length, 'its opening scene has no picture');
  for (const picture of seen.pictures) {
    say(!picture.drawn, `the picture ${picture.name} of its finished page was not drawn`);
    const shown =
      picture.box &&
      Math.min(picture.box.bottom, viewport.height) - Math.max(picture.box.top, 0) >= 100 &&
      Math.min(picture.box.right, viewport.width) - Math.max(picture.box.left, 0) >= 100;
    say(picture.drawn && !shown, `the picture ${picture.name} is not on the first screen`);
  }
  for (const name of seen.broken) wrong.push(`the picture ${name} of its finished page is broken`);
  const { word } = seen;
  const panel = seen.panels.at(-1)?.box ?? { left: 0, right: viewport.width };
  if (!word) wrong.push('its opening scene does not show the word');
  else
    say(
      word.left < Math.max(0, panel.left) - 1 ||
        word.right > Math.min(viewport.width, panel.right) + 1 ||
        word.top < 0 ||
        word.bottom > viewport.height,
      `the word is not whole on the first screen (${[word.left, word.top, word.right, word.bottom].map(Math.round).join(', ')})`,
    );
  return wrong;
}

export async function checkWordArt({ browser, engine, base, shots, part = '1/1' }) {
  const { numbers } = await finishedPages(base);
  const record = JSON.parse(readFileSync(RECORD, 'utf8')).words;
  const isFinished = (row) => numbers.has(String(row.seq));
  const words = wordsOf(
    record.filter((row) => !isFinished(row)),
    part,
  );
  const finished = wordsOf(record.filter(isFinished), part);
  const out = join(shots, 'word-art');
  mkdirSync(out, { recursive: true });
  const began = Date.now();
  const wrong = [];
  for (const viewport of finished.length ? [PHONE, DESKS[1]] : []) {
    const look = viewport === PHONE ? 'phone' : 'desk';
    const { page, context } = await openApp(browser, base, viewport, engine, true, false, true);
    const pictures = new Map(); // the entry's own folder -> the answers its pictures got
    page.on('response', (response) => {
      const slug = /\/word-entries\/([^/]+)\/art\//u.exec(response.url())?.[1];
      if (slug) pictures.set(slug, [...(pictures.get(slug) || []), response.status()]);
    });
    for (const row of finished) {
      await openWord(page, row);
      const faults = await finishedFaults(page, row, viewport, pictures);
      wrong.push(...faults.map((line) => `${row.word} (${look} ${viewport.width}): ${line}`));
      const file = join(out, `${look}-${viewport.width}-${row.seq}-${row.word}-finished.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 72 });
    }
    await context.close();
  }
  const entries = new Map();
  const stands = {};
  const walk = async (view, viewport, withArt, dark = false) => {
    const name = `${view} ${viewport.width}${dark ? ' dark' : ''}${withArt ? '' : ' without'}`;
    stands[name] = 'opening the app';
    const calm = view === 'desk' || dark || !withArt;
    const { page, context } = await openApp(browser, base, viewport, engine, withArt, dark, calm);
    // a word opened before the app has read the record gets its picture a moment later, so one word is opened first
    await openWord(page, words[0]);
    await settled(page, withArt);
    for (const row of words) {
      stands[name] = row.word;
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
    stands[name] = 'closing';
    await context.close();
    stands[name] = 'done';
  };
  // a page that never answers must not take the gate's whole time with it
  const limit = part === 'few' ? 8 : 30;
  let timer;
  const late = new Promise((_, fail) => {
    timer = setTimeout(
      () => fail(new Error(`not done in ${limit} minutes: ${JSON.stringify(stands)}`)),
      limit * 60000,
    );
  });
  const walks = Promise.all(
    !words.length
      ? []
      : [
          walk('phone', PHONE, true),
          walk('phone', PHONE, false),
          walk('phone', PHONE, true, true),
          ...DESKS.map((desk) => walk('desk', desk, true)),
        ],
  );
  walks.catch(() => {});
  await Promise.race([walks, late]).finally(() => clearTimeout(timer));
  // parts of an entry arrive late on a busy machine, so a pair that differs is opened once more with nothing else running
  const differs = ({ with: a, without: b } = {}) => JSON.stringify(a) !== JSON.stringify(b);
  const again = words.filter((row) => differs(entries.get(row.seq)));
  for (const withArt of again.length ? [true, false] : []) {
    const { page, context } = await openApp(browser, base, PHONE, engine, withArt, false, true);
    for (const row of again) {
      await openWord(page, row);
      await settled(page, withArt);
      await page.waitForTimeout(1500);
      const { entry } = await settled(page, withArt);
      entries.set(row.seq, { ...entries.get(row.seq), [withArt ? 'with' : 'without']: entry });
    }
    await context.close();
  }
  for (const row of again) {
    const pair = entries.get(row.seq);
    if (differs(pair))
      wrong.push(
        `${row.word}: the entry is not the same with its picture: ${difference(pair.with, pair.without)}`,
      );
  }
  if (wrong.length) throw new Error(`${wrong.length} fault(s): ${wrong.slice(0, 40).join(' | ')}`);
  const pages = finished.length
    ? `${finished.length} words with a finished page, on a phone and a desk; `
    : '';
  return `${pages}${words.length} words, each on a phone, light and dark, and two desks; nothing moved; with the same entry as without a picture (${Math.round((Date.now() - began) / 1000)} s)`;
}
