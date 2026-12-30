/* global document, history, window */
// The line "Kanji · N waiting" on the Review home and the sitting it starts. The rows V01, V02 and V03 of the kanji
// scoreboard say that the line counts right, starts the sitting of Learn and ends with the number of kanji; these are the
// promises around them: when the line is not there, which kanji come first, and where each way out of the sitting leads.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { kanjiSittingDone, waitingKanjiLine } from '../prototypes/corridor/modules/kanji-doors.mjs';
import { readAppRecord } from '../prototypes/corridor/tools/record-test-support.mjs';
import {
  answerCards,
  comes,
  openReviewHome,
  startKanjiSitting,
  startReview,
  startRoom,
  turnCard,
} from '../scripts/prototype/kanji-checks/lib.mjs';
import { learner } from '../scripts/prototype/kanji-checks/learner.mjs';
import { siteOf } from '../scripts/prototype/kanji-scoreboard.mjs';

let site;
let room;
let open;
beforeAll(async () => {
  site = siteOf();
  room = await startRoom({ site: site.path });
  ({ open } = room.for('review-door'));
}, 180_000);
afterAll(async () => {
  await room?.close();
  site?.remove();
});

const LINE = '#review-kanji';
const mixed = { due: '日月火', later: '水木', fresh: '金', dueWords: ['学校', '先生'] };
const view = (page, name) => page.waitForFunction((v) => document.body.dataset.view === v, name);
const phoneBack = (page) => page.evaluate(() => history.back());
/** The kanji of today's queue, in the order the app itself would serve them. */
const waiting = (page) =>
  page.evaluate(() =>
    window.__KAIRO_SRS__
      .today()
      .keys.filter((key) => key.startsWith('kanji:'))
      .map((key) => key.slice(6)),
  );
/** Puts the page's clock forward, past the end of the sitting. */
const timeIsUp = async (page) => {
  await page.evaluate(() => {
    const Real = Date;
    const now = () => Real.now() + 60 * 60_000;
    globalThis.Date = new Proxy(Real, {
      construct: (target, args) => new target(...(args.length ? args : [now()])),
      get: (target, key) => (key === 'now' ? now : Reflect.get(target, key)),
    });
  });
  await page.locator('.focus-hud.done').waitFor();
};
const fromToday = async (page) => {
  await openReviewHome(page);
  await page.locator(LINE).tap();
  await page.locator('#reveal').waitFor();
};
const pill = async (page) =>
  (await page.locator('.focus-hud-end').innerText()).replace(/\s+/gu, ' ').trim();

describe('the line on the Review home', () => {
  it('is not there while a shared study runs, and not before the scheduler has loaded', async () => {
    const record = learner(mixed);
    const usual = await open({ go: '?room=tray', record });
    await usual.page.locator(LINE).waitFor();
    await usual.page.context().close();

    const shared = await open({ go: '?room=tray&sharedStudy=preview', record });
    await view(shared.page, 'tray');
    expect(await shared.page.locator('.today-hero').count()).toBe(1);
    expect(await shared.page.locator(LINE).count()).toBe(0);
    await shared.page.context().close();

    const without = await open({ record });
    await without.context.route(/\/ts-fsrs\.mjs/u, (route) => route.abort());
    await without.page.goto(`${room.origin}?room=tray`);
    await without.page.waitForFunction(() => document.body.dataset.ready === '1');
    await view(without.page, 'tray');
    expect(await without.page.locator('.today-hero').count()).toBe(1);
    expect(await waiting(without.page)).toHaveLength(4); // they wait, but nothing could ask them yet
    expect(await without.page.locator(LINE).count()).toBe(0);
    await without.page.context().close();
  }, 120_000);

  it('stands right under the line for all waiting cards, big enough for a finger, in both languages', async () => {
    for (const [lang, words] of [
      ['en', 'Kanji · 4 waiting'],
      ['ja', '漢字 · 4 枚 待っている'],
    ]) {
      const { page } = await open({ go: '?room=tray', lang, record: learner(mixed) });
      const line = page.locator(LINE);
      expect((await line.innerText()).trim()).toBe(words);
      const box = await line.boundingBox();
      const all = await page.locator('#review-start').boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(box.y - all.y - all.height)).toBeLessThan(2);
      expect([box.x, box.width]).toEqual([all.x, all.width]);
      await page.context().close();
    }
  }, 60_000);
});

describe('the sitting it starts', () => {
  it('begins with the kanji that wait, also when others were saved before them and the day holds some back; one at rest never comes', async () => {
    // 14 reviews are due and the day takes 10; one kanji rests, and seven that do not wait were saved first
    const record = learner({
      due: '日月火水木金土山川',
      later: '一二三四五六七',
      resting: '海',
      dueWords: ['学校', '先生', '電車', '時間', '天気'],
      more: { srsPrefs: { newPerDay: 20, reviewsPerDay: 10 } },
    });
    record.taken.reverse();
    // the words are the most overdue ones, so the day's room ends among the kanji
    for (const [key, card] of Object.entries(record.srs))
      if (key.startsWith('word:'))
        card.due = new Date(new Date(card.due).getTime() - 5 * 86_400_000).toISOString();
    const { page } = await open({ go: '?room=dojo', record });
    const first = await waiting(page);
    expect(first).toHaveLength(5);
    await fromToday(page);
    await phoneBack(page);
    await view(page, 'tray');
    expect(await page.locator(LINE).innerText()).toContain('5 waiting');
    await page.locator(LINE).tap();
    await page.locator('#reveal').waitFor();
    expect(await answerCards(page, 5)).toEqual(first);
    // then the other eleven saved ones, and the first from the common kanji; 海 takes no answer while it rests
    const then = await answerCards(page, 12);
    expect(new Set([...first, ...then]).size).toBe(17);
    expect(
      [...'日月火水木金土山川一二三四五六七'].filter((ch) => ![...first, ...then].includes(ch)),
    ).toEqual([]);
    expect(then).not.toContain('海');
    await page.context().close();
  }, 90_000);

  it('leads back to the Review home by the phone’s Back, by its End and when the time is up', async () => {
    const { page, errors } = await open({ go: '?room=dojo', record: learner(mixed) });
    const kept = async () => JSON.stringify(await readAppRecord(page));
    await openReviewHome(page);
    const before = await kept();
    await page.locator(LINE).tap();
    await page.locator('#reveal').waitFor();
    await phoneBack(page);
    await view(page, 'tray');
    await page.locator(LINE).tap();
    await turnCard(page);
    await page.locator('.focus-hud-end').tap();
    await view(page, 'tray');
    // starting, looking at a card and leaving write nothing
    expect(await kept()).toBe(before);
    await page.locator(LINE).tap();
    await page.locator('#reveal').waitFor();
    await timeIsUp(page);
    expect(await pill(page)).toBe('Back to Today');
    await page.locator('.focus-hud-end').tap();
    await view(page, 'tray');
    // one more Back is the screen the Review home was opened from
    await phoneBack(page);
    await view(page, 'dojo');
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);

  it('started in Learn it leads back to Learn', async () => {
    const { page } = await open({ go: '?room=dojo', record: learner(mixed) });
    await startKanjiSitting(page);
    await phoneBack(page);
    await view(page, 'dojo');
    await startKanjiSitting(page);
    await timeIsUp(page);
    expect(await pill(page)).toBe('Back to Learn');
    await page.locator('.focus-hud-end').tap();
    await view(page, 'dojo');
    await page.context().close();
  }, 60_000);

  it('closes on a screen that nothing covers; an answer taken back there comes again, and is not counted', async () => {
    const { page, errors } = await open({ go: '?room=dojo', record: learner(mixed) });
    await fromToday(page);
    const fronts = await answerCards(page, 3);
    await timeIsUp(page);
    fronts.push(...(await answerCards(page, 60)));
    const title = page.locator('.review-complete .review-clear-count');
    expect(new Set(fronts).size).toBe(fronts.length);
    expect(await title.innerText()).toBe(`Session done — ${fronts.length} kanji`);
    expect(await page.locator('.focus-hud').count()).toBe(0);
    await page.locator('.review-undo').tap();
    await page.locator('#reveal').waitFor();
    expect(await page.locator('.focus-hud.done').count()).toBe(1);
    await answerCards(page, 1);
    expect(await title.innerText()).toBe(`Session done — ${fronts.length} kanji`);
    await phoneBack(page);
    await view(page, 'tray');
    expect(errors).toEqual([]);
    await page.context().close();
  }, 90_000);

  it('ends with its own rules: today’s review after it has no clock and no practice cards', async () => {
    const { page } = await open({ go: '?room=dojo', record: learner(mixed) });
    await fromToday(page);
    await answerCards(page, 1);
    await timeIsUp(page);
    await answerCards(page, 60);
    // left by the tabs, not by its own way back
    await page.locator('#tab-learn').tap();
    await view(page, 'dojo');
    await page.locator('#tab-today').tap();
    await view(page, 'tray');
    await startReview(page);
    expect(await page.locator('.focus-hud').count()).toBe(0);
    expect(await page.locator('#zen-exit').count()).toBe(1);
    await page.locator('#zen-exit').tap();
    expect(await comes(page, () => document.body.dataset.view === 'tray')).toBe(true);
    await page.context().close();
  }, 90_000);
});

describe('the words, with stand-ins for the page', () => {
  const node = (tag, className, text = '') => ({
    ...{ tag, className, text, children: [] },
    append(...more) {
      this.children.push(...more);
    },
    addEventListener(kind, run) {
      this[kind] = run;
    },
  });
  const line = (order, start = () => {}) =>
    waitingKanjiLine(order, {
      el: node,
      biLabel: (tag, className, ja, en) => node(tag, className, `${ja} | ${en}`),
      start,
    });

  it('the line counts the kanji of the queue it is given, starts once, and is nothing without one', () => {
    const start = vi.fn();
    expect(line([])).toBe(null);
    expect(line([{ t: 'word', id: '漢字' }])).toBe(null);
    const one = line(
      [
        { t: 'kanji', id: '日' },
        { t: 'word', id: '日' },
      ],
      start,
    );
    expect(one.text).toBe('漢字 · 1 枚 待っている | Kanji · 1 waiting');
    one.click();
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('the end names different kanji, and reviews only when there were more of them', () => {
    const done = { again: 0, hard: 0, good: 0, easy: 0 };
    const says = (answers, reviews) => {
      const history = answers.map(([id, key]) => ({ key, item: { t: 'kanji', id } }));
      return ['ja', 'en'].map((lang) =>
        kanjiSittingDone({ done, history }, reviews, (ja, en) => (lang === 'ja' ? ja : en)),
      );
    };
    const once = [
      ['日', 'good'],
      ['月', 'easy'],
      ['火', 'suspend'], // let rest, not answered
    ];
    expect(says(once, 2)).toEqual(['漢字の練習おわり — 2 字', 'Session done — 2 kanji']);
    expect(says([['日', 'again'], ...once], 3)).toEqual([
      '漢字の練習おわり — 2 字（3 回）',
      'Session done — 2 kanji, 3 reviews',
    ]);
  });
});
