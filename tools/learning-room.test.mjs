/* global document, getComputedStyle, indexedDB, localStorage, process, sessionStorage, URL, window */
/**
 * What lies behind the misses, walked in the built app: Today's sky, the lessons' first row, a sitting, the record
 * (prototypes/corridor/modules/learning-room.mjs, corridor.js learningRoom).
 *
 * The first learner is pretend and knows everything except that 電 is read でん, until the room has taught it. They missed
 * 電話, 電車 and 電気 two days ago. The app must find the one thing the three have in common, teach it, go back to the
 * words, and keep it all through a reload. The second missed 果物, which rests on nothing smaller: it is taught itself and
 * asked again in a sentence on a later day. The room writes lesson rows and nothing else.
 *
 * The app runs here as the production builder assembles it (KAIRO_SITE_DIR in CI, else assembled once for this file).
 * SHOTS_DIR=<dir> keeps a picture of every step.
 */
import assert from 'node:assert/strict';
import { createReadStream, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { chromium } from 'playwright-core';
import { afterAll, beforeAll, describe, it } from 'vitest';

import { createLearningMap } from '../prototypes/corridor/modules/learning-map.mjs';
import { lessonWord } from '../prototypes/corridor/modules/word-guide.mjs';
import { lessonKanji } from '../prototypes/corridor/data/share_alike/kanji-labels.mjs';
import { resolveCorridorSite } from '../scripts/resolve-corridor-site.mjs';

const shots = process.env.SHOTS_DIR;
if (shots) mkdirSync(shots, { recursive: true });
let site;
let server;
let origin;
let browser;
const TYPES = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
};
const serve = () =>
  createServer((request, response) => {
    let path = decodeURIComponent(new URL(request.url, 'http://site').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = join(site, path);
    if (!file.startsWith(site) || !existsSync(file)) return void response.writeHead(404).end();
    response.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(response);
  });
const DAY = 86400000;
const WORDS = ['電話', '電車', '電気'];
// what the pretend learner knows: the dictionary, all of it, except 電 = でん
const data = (name) =>
  JSON.parse(
    readFileSync(
      new URL(`../prototypes/corridor/data/share_alike/${name}.json`, import.meta.url),
      'utf8',
    ),
  );
const { words: dict, senseTags } = data('dict');
const older = data('words').words;
const word = (id) =>
  dict[id] ? lessonWord(id, dict[id], { dict, words: older, senseTags }) : null;
const kanji = lessonKanji(data('kanji').kanji);
const { soundsIn } = createLearningMap({ word, kanji });
/** The right answer to what is on the page, from the dictionary: its face, and the kanji marked in it. */
function rightOne({ face, mark, options }) {
  const rec = word(face);
  const said = mark && face !== mark ? soundsIn(face)?.find((s) => s.char === mark)?.said : '';
  const good = new Set([
    said,
    kanji[mark || face]?.m,
    ...(said ? [] : [rec?.r, rec?.m?.[0], rec && `${rec.r} · ${rec.m[0]}`]),
  ]);
  return options.findIndex((o) => good.has(o));
}
const start = Date.now() - 2 * DAY;
const record = {
  v: 1,
  taken: [],
  srs: {},
  revlog: [],
  obslog: WORDS.flatMap((w, i) => [
    [start + i * 60000, 'dojo', `word:${w}`, 1, 'kanji'],
    [start + i * 60000 + 9000, 'probe', `word:${w}`, 1, 0],
  ]),
};
/** where each answer stands on the page, and how tall it is */
const answersStand = (page) =>
  page.$$eval('.lesson-option', (all) =>
    all.map((b) => {
      const box = b.getBoundingClientRect();
      return [Math.round(box.top + window.scrollY), Math.round(box.height)];
    }),
  );
async function walk(lang) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: shots ? 2 : 1,
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  // the words' other readings: without them the room still asks, but only what cannot have a second right answer
  let readings = 0;
  page.on('response', (r) => {
    if (r.url().includes('/other-readings.mjs') && r.ok()) readings += 1;
  });
  await page.addInitScript((seed) => {
    const ahead = Number(sessionStorage.getItem('ahead')) || 0;
    const now = Date.now.bind(Date);
    const RealDate = Date;
    if (ahead)
      window.Date = class extends RealDate {
        constructor(...a) {
          if (a.length) super(...a);
          else super(now() + ahead);
        }
        static now() {
          return now() + ahead;
        }
      };
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('kairo-corridor-v1', JSON.stringify(seed));
  }, record);
  const shot = (name) =>
    shots ? page.screenshot({ path: join(shots, `${lang}-${name}.png`) }) : null;
  const seen = () => page.$eval('.cause-room', (n) => n.innerText).catch(() => '');
  const toLessons = async () => {
    await page.click('#tab-learn');
    await page
      .locator('main button')
      .filter({ hasText: /^(Lessons|レッスン)/u })
      .first()
      .click();
    await page.waitForSelector('.lesson-lane');
  };
  await page.goto(`${origin}/?ui=${lang === 'ja' ? 'ja' : 'bi'}`);
  await page.waitForSelector('#app main');
  await page
    .locator('button:text-is("OK")')
    .click({ timeout: 4000 })
    .catch(() => {});
  await page.click('#home-review');
  // Today: the shared kanji first, with the plain reason
  await page.waitForSelector('.today-star.cause', { state: 'attached', timeout: 15000 });
  const stars = await page.$$eval('.today-star', (all) =>
    all
      .map((s) => ({
        word: s.childNodes[0].textContent,
        why: s.dataset.why,
        rank: Number(s.dataset.rank),
      }))
      .sort((a, b) => a.rank - b.rank),
  );
  assert.equal(stars[0].word, '電');
  for (const w of WORDS) assert.ok(stars[0].why.includes(w), stars[0].why);
  assert.deepEqual(new Set(stars.slice(1, 4).map((s) => s.word)), new Set(WORDS));
  await shot('today');

  await toLessons();
  await page.waitForSelector('#cause-start');
  await shot('lessons');
  const door = await page.$eval('.cause-lane', (n) => n.innerText);
  for (const w of [...WORDS, '電']) assert.ok(door.includes(w), door);

  let knows = false;
  const tapped = new Set();
  const steps = [];
  async function sitting(day) {
    for (let i = 0; i < 40; i += 1) {
      await page.waitForFunction(() =>
        document.querySelector(
          '#cause-done, #cause-ask, #cause-show, #cause-next:not([disabled]), .lesson-option:not([disabled])',
        ),
      );
      if (await page.$('#cause-done')) break;
      const text = await seen();
      const act = await page.$('#cause-show, #cause-ask');
      if (act) {
        if ((await act.getAttribute('id')) === 'cause-ask') {
          if (text.includes('でん')) knows = true;
          await shot(`day${day}-teach${steps.length}`);
          const word = WORDS.find((w) => text.includes(w));
          if (word && !tapped.has('teach')) await opens(page, word);
          if (word) tapped.add('teach');
        }
        await act.click();
        continue;
      }
      const options = await page.$$eval('.lesson-option', (all) => all.map((b) => b.textContent));
      assert.equal(new Set(options).size, 4, options.join(' | '));
      const { face, mark } = await page.evaluate(() => {
        const marked = document.querySelector('.cause-room .cause-mark')?.textContent || '';
        const line = document.querySelector('.cause-sentence');
        const front = document.querySelector('.cause-front')?.textContent || '';
        return line ? { face: marked, mark: '' } : { face: front, mark: marked };
      });
      const right = rightOne({ face, mark, options });
      assert.ok(right >= 0, `no right answer among ${options.join(' | ')} for ${face} ${mark}`);
      // 電 is unknown until it has been taught: every question that needs its reading goes wrong until then
      await closed(page);
      const needs = mark
        ? mark === '電' && options.includes('でん')
        : face.includes('電') && options.some((o) => o.startsWith('でん'));
      const pick = needs && !knows ? (right + 1) % 4 : right;
      if (steps.length < 3 || day > 0) await shot(`day${day}-ask${steps.length}`);
      const stood = await answersStand(page);
      await page.locator('.lesson-option').nth(pick).click();
      await page.waitForSelector('#cause-next:not([disabled])');
      assert.deepEqual(await answersStand(page), stood, 'the answers move when one is pressed');
      const marks = await page.$$eval('.lesson-option', (all) =>
        all.map((b) => getComputedStyle(b, '::after').content.replaceAll('"', '')),
      );
      assert.equal(marks[right], '○', `the right answer is not marked: ${marks.join(' ')}`);
      if (pick !== right) assert.equal(marks[pick], '×', 'the wrong pick is not marked');
      assert.equal(marks.filter((m) => /[○×]/u.test(m)).length, pick === right ? 1 : 2);
      steps.push({ day, face, mark, prompt: text.split('\n')[0], ok: pick === right });
      if (WORDS.includes(face) && !tapped.has('answered')) {
        await opens(page, face, { entry: true });
        tapped.add('answered');
      }
      if (steps.length === 1) await shot('answered');
      await page.click('#cause-next');
    }
    await shot(`day${day}-end`);
    const listed = await page.$$eval('.lesson-enroll-word', (all) => all.map((n) => n.textContent));
    assert.equal(
      new Set(listed).size,
      listed.length,
      `the end list repeats itself: ${listed.join(' ')}`,
    );
  }
  await page.click('#cause-start');
  await sitting(0);
  assert.ok(knows, 'the reading was taught');
  assert.equal(steps[0].face.includes('電'), true);
  const kept = await page.evaluate(async () => {
    const all = await Promise.all(
      (await indexedDB.databases()).map(
        ({ name }) =>
          new Promise((done) => {
            const open = indexedDB.open(name);
            open.onsuccess = () => {
              const db = open.result;
              const stores = [...db.objectStoreNames];
              if (!stores.length) return done('');
              const tx = db.transaction(stores);
              Promise.all(
                stores.map(
                  (s) =>
                    new Promise((ok) => {
                      const get = tx.objectStore(s).getAll();
                      get.onsuccess = () => ok(JSON.stringify(get.result));
                      get.onerror = () => ok('');
                    }),
                ),
              ).then((l) => {
                db.close();
                done(l.join(''));
              });
            };
            open.onerror = () => done('');
          }),
      ),
    );
    return all.join('') + (localStorage.getItem('kairo-corridor-v1') || '');
  });
  const names = [...new Set([...kept.matchAll(/loop\|[^"\\]+/gu)].map((m) => m[0]))];
  assert.ok(
    names.some((n) => /^loop\|reading=デン\|(show|try|words)\|/u.test(n)),
    names.join('  '),
  );

  // Back leaves a sitting for the list, not the lessons for the room before
  await page.click('#cause-done');
  await page.waitForSelector('#cause-start');
  // and the list stands where it was left, whichever way the sitting ends
  const begin = () =>
    page.evaluate(() => {
      window.scrollTo(0, 60);
      document.querySelector('#cause-start').click();
      return document.querySelector('.cause-room') ? window.scrollY : 'not begun';
    });
  assert.equal(await begin(), 0, 'a sitting begins at its top');
  await page.click('#back');
  await page.waitForSelector('#cause-start');
  assert.equal(await page.evaluate(() => window.scrollY), 60);

  // two later days, each after a reload: what was answered is still there, and it comes back somewhere new
  const later = [];
  for (const day of [2, 4, 6]) {
    await page.evaluate((ahead) => sessionStorage.setItem('ahead', String(ahead)), day * DAY);
    await page.goto(`${origin}/?ui=${lang === 'ja' ? 'ja' : 'bi'}`);
    await page.waitForSelector('#app main');
    await toLessons();
    await page.waitForSelector('#cause-start', { timeout: 6000 }).catch(() => {});
    if (!(await page.$('#cause-start'))) break;
    const before = steps.length;
    await page.click('#cause-start');
    await sitting(day);
    later.push(...steps.slice(before));
  }
  assert.ok(later.length && later.every((s) => s.ok), 'the later answers hold');
  assert.ok(
    !later.some((s) => /^(Learning|What was missing)|覚える$|足りなかった/u.test(s.prompt)),
    'nothing is taught twice',
  );

  assert.deepEqual([...tapped].sort(), ['answered', 'teach'], 'a taught and an answered word open');
  assert.deepEqual(errors, []);
  assert.ok(readings > 0, 'the list of other readings is loaded');
  await context.close();
}
/** While a question waits, nothing on the page opens the dictionary or says the word: all of it counts as a card's front. */
async function closed(page) {
  const found = await page.evaluate(() => ({
    doors: document.querySelectorAll('.cause-room :is(.japanese-lookup-word, .sentence-tok)')
      .length,
    side: document.querySelector('.cause-room').dataset.cardFace,
    said: document.querySelectorAll('.cause-room [data-voice-say="lesson-word"]').length,
  }));
  assert.deepEqual(found, { doors: 0, side: 'question', said: 0 });
}
/** Once nothing is asked, a word opens whole: its reading, then its meaning, then its entry, as in any text. Nothing under
 * the word moves meanwhile, and the lesson stands as it was when the entry closes, whether it was looked at in its box or on
 * its own page. */
async function opens(page, word, { said = dict[word].r, entry = false } = {}) {
  assert.equal(await page.$eval('.cause-room', (n) => n.dataset.cardFace), undefined);
  const lesson = () =>
    page.$$eval('.cause-room :is(.card-kind, .cause-prompt, .lesson-option, .take)', (all) =>
      all.map((n) => [n.textContent, Math.round(n.getBoundingClientRect().top + window.scrollY)]),
    );
  const before = await lesson();
  const at = `.cause-room .review-face :is(.japanese-lookup-word[data-lookup-text="${word}"], .sentence-tok[data-prose-label="${word}"])`;
  assert.equal(await page.locator(at).count(), 1, `${word} is one word on the page`);
  const readingAt = () =>
    page.$eval(`${at} rt:not(.hidden-rt)`, (n) => n.getBoundingClientRect().top + window.scrollY);
  let above = null;
  for (let tap = 0; tap < 3 && !(await page.$('#mini')); tap += 1) {
    const was = await page.$eval(at, (n) => n.dataset.ladderRung || '');
    await page.locator(at).click();
    await page.waitForFunction(
      ([where, rung]) =>
        document.querySelector('#mini') ||
        (document.querySelector(where)?.dataset.ladderRung || '') !== rung,
      [at, was],
    );
    if ((await page.$eval(at, (n) => n.dataset.ladderRung)) === 'reading') {
      const shown = await page.$eval(at, (n) =>
        [...n.querySelectorAll('rt:not(.hidden-rt)')].map((rt) => rt.textContent).join(''),
      );
      assert.equal(shown, said, `${word} is read ${said} here`);
      above = await readingAt();
      if (shots) await page.screenshot({ path: join(shots, `tapped-${word}.png`) });
    }
    assert.deepEqual(await lesson(), before, `the lesson moves when ${word} is tapped`);
    // the English is read on the card's paper in the card's own ink, by day and by night, and lies over nothing
    const english = await page.evaluate((where) => {
      const text = document.querySelector('.cause-room .tok-en-text');
      if (!text) return null;
      const face = document.querySelector('.cause-room .review-face');
      const own = document.querySelector(where).closest('.review-face > *');
      const box = text.getBoundingClientRect();
      const under = [...face.children].filter((n) => {
        const b = n.getBoundingClientRect();
        return n !== own && b.height && b.top < box.bottom - 1 && b.bottom > box.top + 1;
      });
      const root = document.documentElement;
      const was = root.getAttribute('data-theme');
      const inks = ['', 'yoru', 'nami'].map((look) => {
        root.setAttribute('data-theme', look);
        return getComputedStyle(text).color === getComputedStyle(face).color;
      });
      if (was === null) root.removeAttribute('data-theme');
      else root.setAttribute('data-theme', was);
      return { covers: under.map((n) => n.className), inks };
    }, at);
    if (english) {
      assert.deepEqual(english, { covers: [], inks: [true, true, true] });
      // the reading stays where it was: a jump puts it on the line above
      if (above !== null)
        assert.ok(Math.abs((await readingAt()) - above) < 2, `the reading over ${word} jumps`);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  }
  await page.waitForSelector('#mini .mini-word');
  assert.ok((await page.locator('#mini .mini-word').first().textContent()).includes(word));
  if (entry) {
    await page.locator('#mini .mini-word').first().click();
    await page.waitForSelector('#sheet h2.headword');
    assert.ok((await page.locator('#sheet h2.headword').first().textContent()).includes(word));
    await page.click('#sheet-back');
    await page.waitForSelector('#sheet h2.headword', { state: 'detached' });
  } else await page.keyboard.press('Escape');
  await page.waitForSelector('#mini', { state: 'detached' });
  assert.deepEqual(await lesson(), before);
}
/** A word is asked in a sentence on a later day. 果物 rests on nothing smaller (it is read くだもの as a whole), so it is taught
 * itself first. `beside` is another word of the sentence, and how its source reads it. */
async function whole(word, reading, beside = null) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const at = Date.now() - 2 * DAY;
  await page.addInitScript(
    (seed) => {
      const ahead = Number(sessionStorage.getItem('ahead')) || 0;
      const now = Date.now.bind(Date);
      const RealDate = Date;
      if (ahead)
        window.Date = class extends RealDate {
          constructor(...a) {
            if (a.length) super(...a);
            else super(now() + ahead);
          }
          static now() {
            return now() + ahead;
          }
        };
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('kairo-corridor-v1', JSON.stringify(seed));
    },
    { v: 1, taken: [], srs: {}, revlog: [], obslog: [[at, 'dojo', `word:${word}`, 1, 'kanji']] },
  );
  let taught = false;
  const seen = [];
  for (const day of [0, 2, 4, 6]) {
    await page.goto(`${origin}/?ui=bi`);
    await page.evaluate((ahead) => sessionStorage.setItem('ahead', String(ahead)), day * DAY);
    await page.reload();
    await page.waitForSelector('#app main');
    await page
      .locator('button:text-is("OK")')
      .click({ timeout: 1500 })
      .catch(() => {});
    await page.click('#tab-learn');
    await page
      .locator('main button')
      .filter({ hasText: /^Lessons/u })
      .first()
      .click();
    if (!(await page.waitForSelector('#cause-start', { timeout: 5000 }).catch(() => null)))
      continue;
    await page.click('#cause-start');
    for (let i = 0; i < 30; i += 1) {
      await page.waitForFunction(() =>
        document.querySelector(
          '#cause-done, #cause-ask, #cause-show, #cause-next:not([disabled]), .lesson-option:not([disabled])',
        ),
      );
      if (await page.$('#cause-done')) break;
      const act = await page.$('#cause-show, #cause-ask');
      if (act) {
        if ((await page.$eval('.cause-room', (n) => n.innerText)).includes(reading)) taught = true;
        await act.click();
        continue;
      }
      const options = await page.$$eval('.lesson-option', (all) => all.map((b) => b.textContent));
      const { face, mark, sentence } = await page.evaluate(() => {
        const marked = document.querySelector('.cause-room .cause-mark')?.textContent || '';
        const line = document.querySelector('.cause-sentence')?.textContent || '';
        const front = document.querySelector('.cause-front')?.textContent || '';
        return line
          ? { face: marked, mark: '', sentence: line }
          : { face: front, mark: marked, sentence: '' };
      });
      const right = rightOne({ face, mark, options });
      assert.ok(right >= 0, `no right answer among ${options.join(' | ')} for ${face} ${mark}`);
      const pick =
        face === word && options.some((o) => o.startsWith(reading)) && !taught
          ? (right + 1) % 4
          : right;
      const prompt = await page.$eval('.cause-room .card-kind', (n) => n.textContent);
      await closed(page);
      if (shots && sentence) await page.screenshot({ path: join(shots, `whole-day${day}.png`) });
      const stood = await answersStand(page);
      await page.locator('.lesson-option').nth(pick).click();
      await page.waitForSelector('#cause-next:not([disabled])');
      assert.deepEqual(await answersStand(page), stood, 'the answers move when one is pressed');
      seen.push({ day, prompt, face, sentence, ok: pick === right });
      if (sentence) {
        const printed = await page.$eval('.cause-sentence', (n) => {
          const copy = n.cloneNode(true);
          for (const mark of copy.querySelectorAll('button, rt')) mark.remove();
          return copy.textContent;
        });
        assert.equal(printed, sentence, 'the sentence reads the same once its words open');
        await opens(page, face);
        if (beside && sentence.includes(beside.word)) {
          await opens(page, beside.word, { said: beside.said });
          beside.seen = true;
        }
      }
      await page.click('#cause-next');
    }
  }
  const proof = seen.find((s) => /somewhere new/u.test(s.prompt));
  const story = seen
    .map((q) => `day ${q.day} ${q.prompt} [${q.sentence || q.face}] ${q.ok ? '○' : '×'}`)
    .join('; ');
  assert.ok(proof && proof.day > 0 && proof.ok, `never asked somewhere new: ${story}`);
  assert.ok(proof.sentence.includes(word), `not in a sentence: ${story}`);
  assert.ok(taught, 'it was taught');
  assert.ok(!beside || beside.seen, `never beside ${beside?.word}: ${story}`);
  await context.close();
}

beforeAll(async () => {
  site = resolveCorridorSite();
  server = serve();
  await new Promise((done) => {
    server.listen(0, '127.0.0.1', done);
  });
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
}, 300_000);
afterAll(async () => {
  await browser?.close();
  server?.close();
});

async function checkSave(switchLearner) {
  const page = await browser.newPage();
  try {
    await page.route(`${origin}/save-case`, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<main></main><script type="module">
          import { createLearningRoom } from '/modules/learning-room.mjs';
          window.createLearningRoom = createLearningRoom;
        </script>`,
      }),
    );
    await page.goto(`${origin}/save-case`);
    await page.waitForFunction(() => !!window.createLearningRoom);
    return await page.evaluate(
      async ({ switchLearner, day }) => {
        const { promise, resolve, reject } = Promise.withResolvers();
        const words = {
          果物: { r: 'くだもの', m: ['fruit'] },
          電車: { r: 'でんしゃ', m: ['train'] },
          漫画: { r: 'まんが', m: ['comic'] },
          鉛筆: { r: 'えんぴつ', m: ['pencil'] },
        };
        const record = { obslog: [[day, 'lesson', 'word:果物', 1, 'lesson:meaning']] };
        const main = document.querySelector('main');
        const el = (tag, cls, text) => {
          const node = document.createElement(tag);
          if (cls) node.className = cls;
          if (text) node.textContent = text;
          return node;
        };
        let epoch = 1;
        let redraws = 0;
        let seed = 23;
        const writes = [];
        const characters = { 果: {} };
        const room = window.createLearningRoom({
          tx: (_ja, en) => en,
          el,
          button: (_ja, en, click, id) => {
            const button = el('button', '', en);
            button.id = id;
            button.addEventListener('click', click);
            return button;
          },
          record: () => record,
          notYet: () => [],
          save: async (rows) => {
            writes.push(rows);
            if (writes.length === 1) await promise;
            record.obslog.push(...rows);
            return true;
          },
          epoch: () => epoch,
          redraw: () => {
            redraws += 1;
            main.replaceChildren();
            room.render(main);
          },
          word: (id) => words[id],
          kanji: () => characters,
          words: () => Object.keys(words),
          sentences: () => [],
          dayOf: (at) => Math.floor(at / day),
          now: () => 2 * day,
          roll: () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32,
        });
        room.begin();
        main.querySelector('#cause-show')?.click();
        main.querySelector('#cause-ask')?.click();
        [...main.querySelectorAll('.lesson-option')].find((b) => b.textContent === 'fruit').click();
        const next = () => main.querySelector('#cause-next');
        const disabledWhileSaving = next().disabled;
        const before = redraws;
        if (switchLearner) {
          epoch += 1;
          resolve();
        } else reject(new Error('save rejected'));
        const settle = () => new Promise((done) => window.setTimeout(done, 0));
        await settle();
        const redrewAfterSave = redraws !== before;
        const active = room.active();
        const retryEnabled = next()?.disabled === false;
        if (!switchLearner && retryEnabled) {
          next().click();
          await settle();
        }
        return { disabledWhileSaving, redrewAfterSave, active, retryEnabled, writes };
      },
      { switchLearner, day: DAY },
    );
  } finally {
    await page.close();
  }
}

it('enables Next after a rejected save and retries the same answer', async () => {
  const result = await checkSave(false);
  assert.equal(result.disabledWhileSaving, true);
  assert.equal(result.retryEnabled, true);
  assert.equal(result.writes.length, 2);
  assert.deepEqual(result.writes[0], result.writes[1]);
});

it('clears a sitting without redrawing it when the learner switches mid-save', async () => {
  const result = await checkSave(true);
  assert.equal(result.disabledWhileSaving, true);
  assert.equal(result.redrewAfterSave, false);
  assert.equal(result.active, false);
});

// four learners in four browsers of their own, side by side
describe.concurrent('what lies behind the misses, in the built app', () => {
  it(
    'one kanji under three missed words is found, taught once, and the words come back',
    () => walk('en'),
    180_000,
  );
  it('the same in Japanese', () => walk('ja'), 180_000);
  it(
    'a word read as a whole is taught itself, and asked in a sentence on a later day',
    () => whole('果物', 'くだもの'),
    180_000,
  );
  // cut by itself 月見 is 月 and 見, and the dictionary's 明日 is あした; the sentence's own source says あす
  it(
    'a word asked in a sentence opens whole, and the words beside it as their source reads them',
    () => whole('月見', 'つきみ', { word: '明日', said: 'あす' }),
    180_000,
  );
  // しょくぶつ is wider than 植物: set in the line it would push the sentence from three lines to four
  it('a reading wider than its word leaves the sentence its lines', async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    // missed, and right since: so it is asked today, in its sentence
    const row = (days, value) => [
      Date.now() - days * DAY,
      'lesson',
      'word:生長',
      value,
      'loop|meaning|-|plain',
    ];
    await page.addInitScript(
      (seed) => localStorage.setItem('kairo-corridor-v1', JSON.stringify(seed)),
      { v: 1, taken: [], srs: {}, revlog: [], obslog: [row(6, 1), row(5, 3)] },
    );
    await page.goto(`${origin}/?ui=bi`);
    await page.waitForSelector('#app main');
    await page
      .locator('button:text-is("OK")')
      .click({ timeout: 1500 })
      .catch(() => {});
    await page.click('#tab-learn');
    await page
      .locator('main button')
      .filter({ hasText: /^Lessons/u })
      .first()
      .click();
    await page.click('#cause-start', { timeout: 15000 });
    await page.locator('.lesson-option').first().click();
    await page.waitForSelector('#cause-next:not([disabled])');
    await opens(page, '植物', { said: 'しょくぶつ' });
    await context.close();
  }, 60_000);
});
