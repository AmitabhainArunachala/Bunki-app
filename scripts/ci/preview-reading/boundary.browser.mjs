/* global window, document, getComputedStyle, innerWidth, innerHeight */
// Isolated real policy, host and ungraded dialog with real styles. No study store, network service or browser user profile.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const root = resolve('prototypes/corridor');
const origin = 'http://127.0.0.1:47731';
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  args: [
    '--mute-audio',
    '--use-mock-keychain',
    '--disable-background-networking',
    '--password-store=basic',
  ],
});
const failures = [],
  all = [];
function check(name, value, detail = null) {
  all.push(name);
  if (!value) failures.push({ name, detail });
}
const html =
  '<!doctype html><html lang="ja" data-room="reader"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  ['corridor.css', 'editorial.css', 'rooms/read.css']
    .map((x) => '<link rel="stylesheet" href="/' + x + '">')
    .join('') +
  '</head><body><div id="app"></div></body></html>';
const src = '[data-article-break-offer]',
  no = '[data-article-break-skip]';
const modal = '[data-practice-once-modal]',
  reveal = '[data-practice-once-reveal]',
  exit = '[data-practice-once-return]';
async function setup(width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: width <= 390,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  });
  const health = { errors: 0, external: 0 };
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().method() !== 'GET') {
      health.external++;
      return route.abort();
    }
    const path = url.pathname.slice(1);
    if (!path) return route.fulfill({ status: 200, body: html, contentType: 'text/html' });
    const file = resolve(root, path);
    if (
      !relative(root, file).startsWith('..') &&
      (/^(?:corridor|editorial|rooms\/read)\.css$/u.test(path) ||
        /^modules\/[a-zA-Z0-9/_-]+\.mjs$/u.test(path))
    ) {
      return route.fulfill({
        status: 200,
        body: readFileSync(file),
        contentType: path.endsWith('.css') ? 'text/css' : 'text/javascript',
      });
    }
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6500);
  page.on('pageerror', () => health.errors++);
  await page.goto(origin);
  await page.evaluate(async () => {
    const { createArticlePractice } = await import('/modules/voice-layer.mjs');
    const { launchUngradedPracticeOnce, closeActivePracticeOnce } =
      await import('/modules/word-sheet.mjs');
    const field = (s) => ({ s });
    const word = (more = {}) => ({
      c: true,
      s: '話し',
      b: '話す',
      r: 'はなし',
      p: '動詞',
      seq: '1002',
      k: 0,
      ...more,
    });
    const prefix = field('語った。'),
      closing = field('」'),
      opening = field('「');
    const body = [opening, field('友と'), word(), field('た'), field('。')];
    const tail = [field('また'), field('明日'), field('。'), closing];
    window.build = (variant = 'natural', mount = false, english = false) => {
      closeActivePracticeOnce();
      const el = (tag, cls = '', text = '') => {
        const node = document.createElement(tag);
        node.className = cls;
        node.textContent = text;
        return node;
      };
      const app = document.querySelector('#app');
      app.replaceChildren();
      const main = el('main'),
        root = el('div', 'reader'),
        footer = el('footer', 'article-footer'),
        done = el('div', 'read-done');
      root.id = 'reader';
      const fin = el('button', 'chip read-fin', english ? 'mark as finished' : '読み終えた');
      fin.id = 'read-fin';
      fin.type = 'button';
      done.append(fin);
      footer.append(done);
      main.append(root, footer);
      app.append(main);
      const article = {
        id: 'source',
        tokens: [word(), field('て。'), word(), field('ません。')],
        paras: [0, 2],
      };
      const other = {
        id: 'different',
        tokens: [prefix, closing, ...body, ...tail, field('次の段落。')],
        paras: [0, 2, 11],
      };
      let start = 1,
        end = 7;
      if (variant === 'unknown') {
        other.tokens[4] = word({ k: 1 });
      }
      if (variant === 'foreign') {
        other.id = 'source';
      }
      if (variant === 'same') {
        article.tokens.push(...other.tokens.slice(2, 11).map((t) => ({ ...t })));
      }
      if (variant === 'no close') {
        other.tokens[10] = field('。');
      }
      if (variant === 'cross paragraph') {
        other.paras = [0, 2, 7, 11];
      }
      if (variant === 'mismatched close') {
        other.tokens[10] = field('』');
      }
      if (variant === 'oversized') {
        other.tokens[7] = field('遠'.repeat(500));
      }
      if (variant === 'wrong first') {
        other.tokens[3] = word({ k: 2 });
      }
      if (variant === 'plain') {
        other.tokens = [field('友と'), word(), field('た。')];
        other.paras = [0];
        start = 0;
        end = 3;
      }
      if (variant === 'ends here') {
        other.tokens = [...body, closing, field('次。')];
        other.paras = [0, 6];
        start = 0;
        end = 5;
      }
      if (variant === 'balanced') {
        other.tokens = [field('「'), word(), field('たい'), field('」'), field('と書く。')];
        other.paras = [0];
        start = 0;
        end = 5;
      }
      if (variant === 'narration') {
        other.tokens = [field('前？'), closing, field('私も'), word(), field('た。')];
        other.paras = [0, 2];
        start = 1;
        end = 5;
      }
      const example = {
        passage: other.id,
        start,
        source: 'もう一冊',
        tokens: other.tokens.slice(start, end),
      };
      if (variant === 'clone') example.tokens = example.tokens.map((t) => ({ ...t }));
      const tx = (ja, en) => (english ? en : ja);
      const view = { article, readingId: 'active', root, footer };
      window.launched = null;
      const api = createArticlePractice({
        current: () => view,
        source: (id) => (other.id === id ? other : null),
        el,
        tx,
        readingToken: (t) => ({ sense: { seq: t.seq, k: t.k, glosses: ['to speak'] } }),
        findExamples: () => [example],
        launch: (ctx) => {
          window.launched = {
            ja: ctx.transferSentence.ja,
            passage: ctx.transferSentence.passage,
            start: ctx.transferSentence.start,
            source: ctx.transferSentence.source,
          };
          if (mount) launchUngradedPracticeOnce(document.body, ctx, { tx });
        },
      });
      for (const index of [0, 2]) {
        const anchor = el('span', 'tok content', article.tokens[index].s);
        anchor.dataset.index = String(index);
        anchor.dataset.para = String(index / 2);
        root.append(anchor);
        api.lookup(article, article.tokens[index], index, anchor);
      }
      api.finish(api.begin(article), { state: 'done', from: 0, index: 1, total: 2, voiced: true });
      if (!mount) footer.querySelector('[data-article-break-offer]')?.click();
      return window.launched;
    };
  });
  return { context, page, health };
}

async function metric(page, sel) {
  const handle = page.locator(sel).first();
  if (!(await handle.count())) return null;
  await handle.scrollIntoViewIfNeeded();
  return handle.evaluate((node) => {
    const r = node.getBoundingClientRect();
    const over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      h: Math.round(r.height),
      font: parseFloat(getComputedStyle(node).fontSize),
      hit: !!over && node.contains(over),
      visible:
        r.left >= -0.5 &&
        r.right <= innerWidth + 0.5 &&
        r.bottom <= innerHeight + 0.5 &&
        r.top >= -0.5,
      text: node.textContent,
    };
  });
}
async function layout(width, height) {
  const { context, page, health } = await setup(width, height);
  const name = (label) => width + 'x' + height + ' ' + label;
  try {
    if (width === 320) {
      const good = [
        ['natural', '「友と話した。また明日。」', 2],
        ['plain', '友と話した。', 0],
        ['balanced', '「話したい」と書く。', 0],
        ['ends here', '「友と話した。」', 0],
        ['narration', '私も話した。', 2],
      ];
      for (const [variant, expected, start] of good) {
        const result = await page.evaluate((k) => window.build(k), variant);
        check(
          'real span ' + variant,
          result?.ja === expected &&
            result.start === start &&
            result.passage === 'different' &&
            result.source === 'もう一冊',
          result,
        );
      }
      for (const variant of [
        'unknown',
        'same',
        'foreign',
        'clone',
        'no close',
        'mismatched close',
        'cross paragraph',
        'oversized',
        'wrong first',
      ]) {
        const result = await page.evaluate((k) => window.build(k), variant);
        check(
          'abstains ' + variant,
          result === null && (await page.locator(src).count()) === 0,
          result,
        );
      }
    }
    const English = width === 390;
    await page.evaluate((english) => window.build('natural', true, english), English);
    check(
      name('opt in'),
      (await page.locator(src).count()) === 1 && (await page.locator(modal).count()) === 0,
    );
    if (!(await page.locator(src).count())) return;
    const label = await metric(page, '.article-break-row .article-break-word');
    check(
      name('visible exact dictionary form'),
      label?.text === '話す' && label?.font >= 28 && label?.visible && label?.hit,
      label,
    );
    const bounds = await page.evaluate(() => {
      const rect = (s) => document.querySelector(s).getBoundingClientRect();
      const [a, b, fin] = [
        '[data-article-break-offer]',
        '[data-article-break-skip]',
        '#read-fin',
      ].map(rect);
      return {
        gap: Math.round(Math.max(b.left - a.right, b.top - a.bottom)),
        finish: Math.round(fin.top - Math.max(a.bottom, b.bottom)),
        width: document.documentElement.scrollWidth <= innerWidth + 1,
      };
    });
    check(
      name('separate actions and finish'),
      bounds.gap >= 8 && bounds.finish >= 12 && bounds.width,
      bounds,
    );
    for (const [selector, text] of [
      [src, English ? 'Practice once' : '一度だけ練習'],
      [no, English ? 'Not now' : '今はしない'],
    ]) {
      const m = await metric(page, selector);
      check(name(selector), m?.text === text && m.font >= 18 && m.h >= 44 && m.hit && m.visible, m);
    }
    if (width <= 390) await page.locator(src).tap();
    else {
      await page.locator(src).focus();
      await page.keyboard.press('Enter');
    }
    await page.locator(modal).waitFor();
    const sentence = await metric(page, '.ws-practice-once-sentence');
    check(
      name('source sentence'),
      sentence?.text === '「友と話した。また明日。」' && sentence.font >= 28 && sentence.visible,
      sentence,
    );
    check(name('hidden answer'), await page.locator('[data-practice-once-answer]').isHidden());
    for (const selector of ['[data-practice-once-close]', reveal, exit]) {
      const m = await metric(page, selector);
      check(name(selector), m?.font >= 18 && m?.h >= 44 && m?.visible && m?.hit, m);
    }
    await page.locator(reveal).click();
    const word = await metric(page, '.ws-practice-once-word');
    check(
      name('answer legibility'),
      word?.text?.includes('話し') && word.font >= 28 && word.visible,
      word,
    );
    const after = await metric(page, exit);
    check(name('return after reveal'), after?.visible && after?.hit, after);
    await page.locator(exit).click();
    await page.waitForFunction(
      () => document.activeElement === document.querySelector('[data-article-break-offer]'),
    );
    check(name('returns to offer'), (await page.locator(modal).count()) === 0);
    await page.locator(no).click();
    check(
      name('dismissed and focus restored'),
      (await page.locator(src).count()) === 0 &&
        (await page.locator('#read-fin').evaluate((b) => b === document.activeElement)),
    );
    check(name('local only'), health.errors === 0 && health.external === 0, health);
  } finally {
    await context.close();
  }
}
try {
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [920, 620],
  ])
    await layout(w, h);
} finally {
  await browser.close();
}
console.log(JSON.stringify({ checked: all.length, failed: failures.length, failures }));
assert.deepEqual(failures, []);
