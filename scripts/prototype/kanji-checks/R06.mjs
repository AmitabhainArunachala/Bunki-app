/** R06 · practice-writing-is-what-it-says. The kanji page's writing control does what its words promise: "Practice
 * writing" leads to a pad that takes the learner's strokes, or the control is named for the stroke order it shows.
 *
 * What a change must give this check: the control on the kanji page keeps its id `#strokes-door`, or its words speak of
 * writing or stroke order. It speaks of practice when it says practice, 練習 or 書き取り; it is named for what it shows when
 * it says stroke order, 筆順 or 書き順 and nothing of practice.
 * How it could be true for nothing, and what stands against that: a pad that only looks like one. So a stroke is drawn
 * by finger where the pad is, and ink has to stay under it. The quiet writing room is looked at as well: a pad must not
 * have been put into it, nor any other control beside its own. A control named for the stroke order is pressed and has to
 * open that room; when the control leads to a pad, the room is entered by 筆 on the Wall. */
/* global document, getComputedStyle */
import { comes, openWallAt, pressWallBrush } from './lib.mjs';

/** What stands in the sleeping room: prototypes/corridor/tools/verify-writing-room.mjs, ROOM_FIXED and the trigger. */
const ROOM = [
  'strokes-back',
  'stroke-world-seal',
  'stroke-numbers',
  'stroke-speed-range',
  'bunki-report-bug',
  'prototype-open',
];

const PRACTICE = /practi[cs]e|練習|書き取り/iu;
const ORDER = /stroke order|筆順|書き順|how .* written/iu;

/** The control of the kanji page and its words, or null. */
async function writingControl(page) {
  const own = page.locator('#sheet #strokes-door:visible');
  const byWords = page
    .locator('#sheet')
    .locator('button:visible, a:visible')
    .filter({ hasText: /practi[cs]e writing|stroke order|筆順|書き順|書き取り|書く練習/iu });
  const control = (await own.count()) ? own.first() : byWords.first();
  if (!(await control.count())) return null;
  return { control, says: (await control.innerText()).replace(/\s+/gu, ' ').trim() };
}

/** Draws one stroke by finger over the largest drawing surface and says whether ink stayed there. */
async function takesStroke(page) {
  const surface = () =>
    page.evaluate(() => {
      const boxes = [...document.querySelectorAll('canvas, svg')]
        .map((node) => ({ node, box: node.getBoundingClientRect() }))
        .filter(({ node, box }) => {
          if (box.width < 150 || box.height < 150) return false;
          const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
          return top && (top === node || node.contains(top));
        })
        .map(({ box }) => ({ x: box.x, y: box.y, width: box.width, height: box.height }))
        .sort((a, b) => b.width * b.height - a.width * a.height);
      return boxes[0] || null;
    });
  if (!(await comes(page, () => document.querySelector('canvas, svg'), null, 5_000))) return false;
  let box = null;
  for (let i = 0; i < 10 && !box; i++) {
    box = await surface();
    if (!box) await page.waitForTimeout(200);
  }
  if (!box) return false;
  // a strip along the stroke; what moves there by itself must have come to rest before the finger does
  const from = { x: box.x + box.width * 0.2, y: box.y + box.height * 0.16 };
  const length = box.width * 0.6;
  const clip = { x: from.x, y: from.y - 8, width: length, height: 16 };
  const look = async () =>
    (await page.screenshot({ clip, animations: 'disabled' })).toString('base64');
  let before = await look();
  for (let still = 0, i = 0; still < 3; i++) {
    if (i > 60) return false; // something else keeps drawing there: that is no pad
    await page.waitForTimeout(250);
    const now = await look();
    still = now === before ? still + 1 : 0;
    before = now;
  }
  const client = await page.context().newCDPSession(page);
  const touch = (type, touchPoints) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', [from]);
  for (let i = 1; i <= 12; i++)
    await touch('touchMove', [{ x: from.x + (length * i) / 12, y: from.y }]);
  await touch('touchEnd', []);
  await page.waitForTimeout(400);
  return (await look()) !== before;
}

/** The controls that can be seen in the sleeping writing room and do not belong there. */
async function strangersInRoom(page) {
  await page.locator('#stroke-page').waitFor({ state: 'visible', timeout: 10_000 });
  return page.evaluate((allowed) => {
    const room = document.querySelector('#stroke-page');
    const all = room.querySelectorAll(
      'button, a[href], input, select, textarea, [contenteditable="true"], [role="button"]',
    );
    return (
      [...all]
        .filter(
          (node) => node.getClientRects().length && !node.closest('[inert]') && !node.disabled,
        )
        .filter((node) => getComputedStyle(node).visibility !== 'hidden')
        // words for a screen reader alone are no control
        .filter((node) => !node.matches('.visually-hidden'))
        .filter(
          (node) =>
            !allowed.includes(node.id) && !node.matches('.stroke-chrome-trigger, #stroke-page'),
        )
        .map((node) => node.id || node.getAttribute('aria-label') || node.textContent.trim())
    );
  }, ROOM);
}

export const check = {
  id: 'R06',
  needs: 'browser',
  async run(t) {
    const said = [];
    for (const [ch, lang] of [
      ['海', 'en'],
      ['一', 'ja'],
    ]) {
      const { page } = await t.open({ go: `?kanji=${ch}`, lang });
      let room = page;
      await page.locator('#sheet').waitFor({ state: 'visible' });
      const found = await writingControl(page);
      if (!found) return { ok: false, saw: `the page of ${ch} has no control for writing` };
      const { control, says } = found;
      said.push(says);
      if (PRACTICE.test(says) || !ORDER.test(says)) {
        await control.tap();
        const pad = await takesStroke(page);
        await t.shot(page, `${ch}-pad`);
        if (!pad)
          return {
            ok: false,
            saw: `the control on the page of ${ch} says "${says}" and opens ${
              (await page.locator('#stroke-page').count())
                ? 'the writing room, which'
                : 'a screen that'
            } takes no stroke`,
          };
        await page.context().close();
        if (lang === 'ja') continue;
        ({ page: room } = await t.open({ go: '?sky=0', lang }));
        await openWallAt(room, ch);
        await pressWallBrush(room);
      } else {
        await control.tap();
        const opens = await comes(
          page,
          (one) => document.querySelector('#stroke-page')?.dataset.kanji === one,
          ch,
        );
        if (!opens)
          return {
            ok: false,
            saw: `the control on the page of ${ch} says "${says}" and shows no stroke order when it is pressed`,
          };
      }
      const strangers = await strangersInRoom(room);
      if (strangers.length)
        return {
          ok: false,
          saw: `the quiet writing room holds more than its own: ${strangers.join(', ')}`,
        };
    }
    return {
      ok: true,
      saw: `the kanji page says ${said.map((one) => `"${one}"`).join(' and ')} and does so; the writing room holds only its own controls`,
    };
  },
};
