/**
 * Today's one next step (sprint 2026-12-17), on the staged artifact, phone and desktop:
 *   N1 a new learner: today's reading with its own picture; no skyline, no dark band; the day's word stands with its
 *      meaning and its own sentence, and the way there opens the article at that word;
 *   N2 stopped in two articles: the one he last tapped a word in stands first, and one tap opens it where he stopped;
 *   N3 a card due: the review stands first, the article he stopped in second, then the day's reading;
 *   N4 the words under the reading are whole words of the story, none a piece of a longer one, and no two controls overlap;
 *   N5 a first tap on a word moves nothing else; nothing runs off the side; no page errors.
 * Negative control: TODAY_NEXT_NEGATIVE=order gives the older article the later tap → N2 goes red.
 */
/* global document, window, innerWidth, getComputedStyle */
import assert from 'node:assert/strict';
import console from 'node:console';
import process from 'node:process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { startCorridorDev } from '../../../scripts/serve-corridor-dev.mjs';
import { resolveCorridorEvidence } from '../../../scripts/resolve-corridor-site.mjs';
import { silenceBrowserAudio } from './browser-audio-silence.mjs';
import { restoreAppFixture } from './record-fixture-support.mjs';

const NEGATIVE = process.env.TODAY_NEXT_NEGATIVE || '';
const out = resolveCorridorEvidence();
mkdirSync(out, { recursive: true });
const host = await startCorridorDev(0);
const FIRST = 'bunki-essay-n2-rain';
const LAST = 'bunki-essay-n2-handwriting';
const checks = [];
const check = (name, pass, detail = '') => {
  checks.push(!!pass);
  console.log(`${pass ? '  ok  ' : ' FAIL '} ${name}${detail ? `  — ${String(detail).slice(0, 300)}` : ''}`);
};
const record = (now, extra = {}) => ({ v: 1, taken: [], srs: {}, revlog: [], obslog: [], ...extra });
const stopped = (now) => record(now, {
  // LAST is the older bookmark in the list, and the article he tapped in last
  readerPos: { [LAST]: 900, [FIRST]: 1400 },
  obslog: [
    [now - 2 * 86400000, 'tap', 'word:雨', 2, NEGATIVE === 'order' ? LAST : FIRST],
    [now - 3600000, 'tap', 'word:手', 2, NEGATIVE === 'order' ? FIRST : LAST],
  ],
});
const due = (now) => ({ ...stopped(now),
  taken: [{ t: 'word', id: '学校', label: '学校', kind: '語', kindEn: 'word', from: null, ts: now - 9 * 86400000 }],
  srs: { 'word:学校': { due: new Date(now - 3600000).toISOString(), last_review: new Date(now - 5 * 86400000).toISOString(),
    stability: 3, difficulty: 5, elapsed_days: 4, scheduled_days: 4, reps: 3, lapses: 0, learning_steps: 0, state: 2 } } });
const top = (page, selector) => page.evaluate((s) => {
  const node = [...document.querySelectorAll(s)].find((n) => n.getClientRects().length);
  return node ? Math.round(node.getBoundingClientRect().top + window.scrollY) : null;
}, selector);

try {
  for (const [engine, type] of Object.entries({ chromium, webkit })) {
    if (process.env.KAIRO_BROWSER && process.env.KAIRO_BROWSER !== engine) continue;
    const browser = await type.launch({ headless: true });
    try {
      for (const [size, viewport] of [['narrow', { width: 320, height: 700 }], ['phone', { width: 390, height: 844 }], ['desktop', { width: 1728, height: 1050 }]]) {
        const open = async (make) => {
          const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block', timezoneId: 'Asia/Tokyo' });
          await silenceBrowserAudio(context);
          const page = await context.newPage();
          page.setDefaultTimeout(20_000);
          const errors = [];
          page.on('pageerror', (error) => errors.push(error.message));
          if (make) {
            await page.goto(`${host.origin}/index.html?entry=shelf&ui=bi`);
            await page.waitForFunction(() => document.body.dataset.ready === '1');
            await restoreAppFixture(page, make(await page.evaluate(() => Date.now())));
          }
          await page.goto(`${host.origin}/index.html?room=tray&ui=bi`);
          await page.waitForFunction(() => document.querySelector('.today-hero .dw-sentence') && document.querySelector('.today-star:not([hidden])'));
          await page.waitForFunction(() => { const i = document.querySelector('.today-print .story-img'); return !i || i.naturalWidth > 0; });
          return { context, page, errors };
        };
        const at = `${engine} ${size}`;
        // the finished size on the page, not the rule in the sheet: a later rule once set a title back to 16 px.
        // The reading under the day's word (.dw-r) is a reading aid like furigana and may be smaller.
        const smallJapanese = (page) => page.evaluate(() => {
          const small = [];
          for (const root of document.querySelectorAll('.today-hero, .today-scene')) {
            const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            for (let node = walk.nextNode(); node; node = walk.nextNode()) {
              const box = node.parentElement;
              if (!/[\u3040-\u30ff\u3400-\u9fff]/u.test(node.data) || box.closest('rt, rp, .dw-r, [hidden], .sr-only') || !box.getClientRects().length) continue;
              const px = parseFloat(getComputedStyle(box).fontSize);
              if (px < 18) small.push(`${node.data.trim().slice(0, 12)} ${px} .${String(box.className).split(' ')[0]}`);
            }
          }
          return [...new Set(small)];
        });
        {
          const { context, page, errors } = await open(null);
          const seen = await page.evaluate(() => {
            const word = [...document.querySelectorAll('.dw-glyph .dw-k')].map((n) => n.textContent).join('');
            const sky = document.querySelector('.today-sky');
            const controls = [...document.querySelectorAll('.today-hero button')].filter((n) => n.getClientRects().length).map((n) => ({ n, r: n.getBoundingClientRect() }));
            const over = [];
            for (const a of controls) for (const b of controls) if (a !== b && !a.n.contains(b.n) && !b.n.contains(a.n)
              && a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) over.push([a.n.className, b.n.className]);
            return { word, here: document.querySelector('.dw-here')?.textContent, meaning: document.querySelector('.dw-m')?.textContent || '',
              city: document.querySelectorAll('.today-hero .today-city').length, picture: document.querySelector('.today-print .story-img')?.naturalWidth || 0,
              band: getComputedStyle(sky).backgroundImage, over, wide: document.documentElement.scrollWidth - innerWidth,
              story: [...document.querySelectorAll('.today-star.read:not([hidden])')].map((n) => n.textContent) };
          });
          check(`${at} · N1 the reading has its picture; no skyline, no dark band`, seen.picture > 0 && seen.city === 0 && seen.band === 'none', JSON.stringify([seen.picture, seen.city, seen.band]));
          check(`${at} · N1 the day's word has its meaning and stands in its own sentence`, !!seen.word && !!seen.meaning && !!seen.here, JSON.stringify([seen.word, seen.here, seen.meaning]));
          const ends = await page.evaluate(() => {
            const line = document.querySelector('.dw-sentence');
            const walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
            const glyphs = [];
            for (let node = walk.nextNode(); node; node = walk.nextNode()) {
              for (let i = 0; i < node.length; i += 1) {
                const range = document.createRange(); range.setStart(node, i); range.setEnd(node, i + 1);
                const box = range.getClientRects()[0];
                if (box) glyphs.push({ ch: node.data[i], bottom: box.bottom });
              }
            }
            const breaks = [];
            glyphs.forEach((g, i) => { if (i && g.bottom > glyphs[i - 1].bottom + 12) breaks.push([i, glyphs.slice(Math.max(0, i - 4), i).map((x) => x.ch).join(''), glyphs.slice(i, i + 4).map((x) => x.ch).join('')]); });
            return { breaks, allowed: [...line.querySelectorAll('wbr')].length, mark: line.querySelector('mark')?.textContent, text: line.textContent };
          });
          const inside = ends.breaks.filter(([, before, after]) => /^[\u3041-\u3096]/u.test(after) && /[\u3400-\u9fff]$/u.test(before));
          check(`${at} · N7 the day's sentence ends its lines between phrases, and only the day's word is marked`, ends.allowed > 0 && inside.length === 0 && ends.mark === seen.word, JSON.stringify(ends));
          { const small = await smallJapanese(page); check(`${at} · N6 Japanese to read is 18 px or more`, small.length === 0, small.join(' | ')); }
          check(`${at} · N4 no two controls overlap; nothing runs off the side`, seen.over.length === 0 && seen.wide <= 0, JSON.stringify([seen.over, seen.wide]));
          check(`${at} · N4 no piece of a longer word (導体 of 半導体)`, seen.story.length > 0 && !seen.story.includes('導体'), seen.story.join(' '));
          const star = page.locator('.today-star:not([hidden])').first();
          await star.scrollIntoViewIfNeeded();
          const places = () => page.evaluate(() => [...document.querySelectorAll('.today-star:not([hidden]), .today-universe')].map((n) => Math.round(n.getBoundingClientRect().bottom)));
          const before = await places();
          await star.click();
          await page.waitForTimeout(400);
          check(`${at} · N5 the reading a first tap shows moves nothing`, JSON.stringify(before) === JSON.stringify(await places()), `${before} / ${await places()}`);
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: join(out, `today-new-${engine}-${size}.png`), fullPage: true });
          await page.locator('.dw-there').click();
          await page.waitForFunction(() => document.body.dataset.view === 'reader' && document.querySelector('#reader .tok'));
          await page.waitForTimeout(900);
          const landed = await page.evaluate((word) => [...document.querySelectorAll('#reader .tok')].some((n) => {
            const r = n.getBoundingClientRect();
            return n.textContent.replace(/[ぁ-ん]+/gu, '').includes(word.replace(/[ぁ-ん]+/gu, '')) && r.top > 0 && r.bottom < window.innerHeight;
          }), seen.word);
          check(`${at} · N1 "Read it there" opens the article with the word in view`, landed, seen.word);
          check(`${at} · N5 no page errors`, errors.length === 0, errors.join(' | '));
          await context.close();
        }
        {
          const { context, page } = await open(stopped);
          const title = await page.locator('.today-resume-title').textContent().catch(() => '');
          const want = await page.evaluate(async (id) => { const data = await (await fetch('data/articles/index.json')).json(); return (Array.isArray(data) ? data : data.passages || data.articles).find((p) => p.id === id).title; }, LAST);
          check(`${at} · N2 the article he last tapped in stands first`, title === want && (await top(page, '.today-resume')) < (await top(page, '.today-then')), `${title} / ${want}`);
          await page.locator('.today-resume').click();
          await page.waitForFunction(() => document.body.dataset.view === 'reader' && document.querySelector('#reader .tok'));
          await page.waitForTimeout(900);
          const y = await page.evaluate(() => Math.round(window.scrollY));
          check(`${at} · N2 one tap opens it where he stopped`, y > 300, String(y));
          await context.close();
        }
        {
          const { context, page } = await open(due);
          const [review, resume, scene] = [await top(page, '#review-start'), await top(page, '.today-resume'), await top(page, '.today-scene')];
          { const small = await smallJapanese(page); check(`${at} · N6 Japanese to read is 18 px or more, with a due card and an open article`, small.length === 0, small.join(' | ')); }
          check(`${at} · N3 the due card stands first, the article he stopped in second`, review !== null && resume !== null && review < resume && resume < scene, JSON.stringify([review, resume, scene]));
          await page.screenshot({ path: join(out, `today-due-${engine}-${size}.png`), fullPage: true });
          await context.close();
        }
      }
    } finally { await browser.close(); }
  }
} finally { await host.close(); }
assert(checks.length > 0, 'at least one check ran');
const failed = checks.filter((pass) => !pass).length;
console.log(failed ? `TODAY NEXT FAIL — ${failed} of ${checks.length}` : `TODAY NEXT PASS — ${checks.length} checks`);
if (failed) process.exitCode = 1;
