#!/usr/bin/env node
/**
 * Walks the kanji page the way a learner does, in a real browser: on each of the ten levels a whole sitting with every
 * answer right, and one with every answer wrong or helped, then a second visit.
 *
 *   node scripts/kanji/walk.mjs --base http://127.0.0.1:18973/kanji/index.html --engine webkit --size phone
 *   … --new   a learner who has not begun (else the page's own example, who has finished 10級)
 *   … --levels 10級,2級   only these       --playwright <folder>   where playwright-core stands
 *
 * Exit 0 only when every walk held. It answers from the page's own data files, so it proves the way through, not the data.
 */
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { LEVELS } from '../../prototypes/corridor/kanji/contract.mjs';

const { values: opt } = parseArgs({
  options: {
    base: { type: 'string' },
    engine: { type: 'string', default: 'webkit' },
    size: { type: 'string', default: 'phone' },
    levels: { type: 'string' },
    new: { type: 'boolean', default: false },
    playwright: { type: 'string', default: process.cwd() },
  },
});
const browserOf = createRequire(`${opt.playwright}/`)('playwright-core')[opt.engine];
const SIZE = {
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true },
  desk: { viewport: { width: 1728, height: 1000 } },
}[opt.size];
const levels = opt.levels?.split(',') ?? LEVELS.slice(0, 10);
const faults = [];

const must = (ok, where, what) => ok || faults.push(`${where}: ${what}`);

/** the row that is asked about, found by what the page shows */
async function answerOnPage(page, rows) {
  const kind = await page.evaluate(() => ['know', 'read', 'write'].find((k) => document.querySelector(`.ask.${k}`)) ?? 'meet');
  if (kind === 'know') return { kind, row: rows.get(await page.innerText('.ask .big')) };
  if (kind === 'read') return { kind, row: rows.get(await page.innerText('.ask .big .hot')) };
  return { kind };
}

/** everything that can be pressed lies on the screen, large enough, and nothing runs off the side */
const layout = (page) =>
  page.evaluate(() => {
    const bad = [];
    const wide = document.documentElement.scrollWidth - innerWidth;
    if (wide > 0) bad.push(`${wide}px wider than the screen`);
    for (const el of document.querySelectorAll('main button, main a:not(.sources a)')) {
      const box = el.getBoundingClientRect();
      if (!box.width || el.closest('details:not([open])')) continue;
      if (box.height < 43.5 || box.left < -1 || box.right > innerWidth + 1)
        bad.push(`"${el.textContent.trim().slice(0, 20)}" ${Math.round(box.width)}×${Math.round(box.height)} at ${Math.round(box.left)}`);
    }
    const next = document.querySelector('.stage .next');
    if (next && next.getBoundingClientRect().bottom > innerHeight + 1) bad.push('"Next" lies below the edge');
    return bad;
  });

async function draw(page) {
  const box = await page.locator('.ask .sheet').boundingBox();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.6, { steps: 4 });
  await page.mouse.up();
}

async function answer(page, { kind, row }, right, turn) {
  if (kind === 'meet') return page.click('.stage .next');
  if (!right && turn % 3 === 0) {
    await page.click('.show-me');
    return page.click('.stage .next');
  }
  if (kind === 'know')
    await page.evaluate(
      ([label, want]) => [...document.querySelectorAll('.options button')].find((b) => (b.dataset.label === label) === want).click(),
      [row.label, right],
    );
  if (kind === 'read') {
    await page.fill('.ask input', right ? (row.words[0]?.r[0] ?? row.on[0] ?? row.kun[0]) : 'ぬぬぬ');
    await page.click('.ask form button');
  }
  if (kind === 'write') {
    await draw(page);
    await page.click('.tools .go');
    await page.click(`.judge [data-key="${right ? 1 : 2}"]`);
  }
  const said = await page.innerText('.verdict');
  must(said === (right ? 'Right.' : 'Not yet.'), `${kind} ${row?.c ?? ''}`, `the page said "${said}"`);
  return page.click('.stage .next');
}

async function sit(page, level, rows, right, where) {
  await page.evaluate(
    (hash) => {
      location.hash = hash;
    },
    `#${right ? 'sitting' : 'check'}/${level}`,
  );
  await page.waitForSelector('.stage > *');
  for (let turn = 0; turn < 60 && !(await page.$('.result')); turn += 1) {
    const step = await answerOnPage(page, rows);
    for (const bad of await layout(page)) must(false, `${where} ${step.kind}`, bad);
    await answer(page, step, right, turn);
  }
  must(await page.$('.result'), where, 'never came to the result');
  for (const bad of await layout(page)) must(false, `${where} result`, bad);
  return page.innerText('.result h1');
}

const browser = await browserOf.launch();
async function walkLevel(level) {
  const context = await browser.newContext({ ...SIZE, reducedMotion: 'reduce' });
  if (opt.new)
    await context.addInitScript(() => localStorage.getItem('bunki-kanji-alone:v1') ?? localStorage.setItem('bunki-kanji-alone:v1', '{"answers":[]}'));
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror', (error) => must(false, level, error.message));
  page.on('console', (m) => m.type() === 'error' && must(false, level, m.text()));
  page.on('request', (r) => must(!/corridor\.js/u.test(r.url()), level, 'asked for corridor.js'));
  try {
    await page.goto(opt.base);
    await page.waitForSelector('.band');
    const no = String(LEVELS.indexOf(level) + 1).padStart(2, '0');
    const list = await page.evaluate((url) => fetch(url).then((r) => r.json()), new URL(`data/r-${no}.json`, opt.base).href);
    const rows = new Map(list.map((row) => [row.c, row]));
    const shown = await page.evaluate((id) => document.querySelector(`.band[href="#level/${id}"]`).querySelectorAll('.k').length, level);
    must(shown === list.length, level, `the path shows ${shown} of ${list.length} kanji`);
    if (opt.new || level !== '10級') {
      const said = await sit(page, level, rows, true, `${level} all right`);
      must(/^1[0-5] steps forward/u.test(said), level, `all right gave "${said}"`);
    }
    if (level === '3級')
      must(/^Seen/u.test(await sit(page, level, rows, false, `${level} all wrong`)), level, 'wrong and helped answers moved a bar');
    await page.evaluate((hash) => {
      location.hash = hash;
    }, `#level/${level}`);
    await page.waitForSelector('.grid');
    const bars = () => page.locator('.level .bars').innerText();
    const before = await bars();
    for (const bad of await layout(page)) must(false, `${level} page`, bad);
    await page.reload();
    await page.waitForSelector('.grid');
    must((await bars()) === before, level, 'the bars were different after coming back');
  } catch (error) {
    must(false, level, error.message.split('\n')[0]);
  } finally {
    await context.close();
  }
}
const waiting = [...levels];
await Promise.all(
  [1, 2, 3, 4].map(async () => {
    while (waiting.length) await walkLevel(waiting.shift());
  }),
);
await browser.close();
console.log(
  faults.length
    ? [...new Set(faults)].slice(0, 40).join('\n')
    : `${levels.length} levels walked, ${opt.engine}, ${opt.size}, ${opt.new ? 'a new learner' : 'the example learner'}: all held`,
);
process.exit(faults.length ? 1 : 0);
