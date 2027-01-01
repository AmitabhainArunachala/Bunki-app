/* global URL, process, window, document, getComputedStyle, HTMLMediaElement, structuredClone, setTimeout */
// A word's art entry inside the app: it opens in the word's own page, from an article and from its address, speaks through
// the app's own voice, writes nothing itself, gives way to the old page on one touch, and when anything about it is missing
// the page is as it always was. The entry's content is invented (design/studio/dictionary/sample.mjs).
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pack, parts } from '../design/studio/dictionary/build.mjs';
import { serve } from '../design/studio/dictionary/check.mjs';
import { DISC, TONE, indexOf, packing, sample } from '../design/studio/dictionary/sample.mjs';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';
import { finishedFaults } from '../scripts/prototype/word-art-check.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const SHOTS = process.env.ART_ENTRY_SHOTS;
// an article on the shelf, and a verb that stands in it in another form than the dictionary's
const ARTICLE = 'adapt-n3:jawiki:5238864-s63';
const VERB = { word: '進む', reading: 'すすむ', seq: '1365980' };
const SIZES = { phone: { width: 390, height: 844 }, mac: { width: 1728, height: 1040 } };

let folder;
let site;
let index;
beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'art-entry-'));
  const put = (path, body) => {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), body);
  };
  for (const file of buildCorridorModules(REPO)) put(file.path.replace(/^\/+/, ''), file.bytes);
  put('build-identity.json', '{"schemaVersion":1,"product":"KAIRO","files":[]}');
  const shared = await parts();
  put('word-entries/shared/mount.mjs', shared.mount);
  put('word-entries/shared/entry.css', shared.css);
  put('word-entries/shared/fonts.css', '');
  put('word-entries/works/made-1.webp', DISC);
  const entry = sample();
  const { word } = pack(entry, packing(Object.keys(pack(entry, packing()).says)));
  index = indexOf(entry);
  index.entries.push({ ...index.entries[0], ...VERB, slug: 'susumu' });
  const verb = structuredClone(word);
  Object.assign(verb.data, { word: VERB.word, reading: VERB.reading, slug: 'susumu' });
  for (const [slug, body] of [
    ['inu', word],
    ['susumu', verb],
  ]) {
    put(`word-entries/${slug}/entry.json`, JSON.stringify(body));
    put(`word-entries/${slug}/art/open.webp`, DISC);
    for (const id of Object.values(body.voice)) put(`word-entries/${slug}/voice/${id}.mp3`, TONE);
  }
  put('word-entries/index.json', JSON.stringify(index));
  site = await serve(folder, join(REPO, 'prototypes/corridor'));
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
}, 120_000);
afterAll(async () => {
  await site?.close();
  if (folder && existsSync(folder)) rmSync(folder, { recursive: true, force: true });
});

/** Runs in the page before the app: keeps the room silent and writes down every sound that was asked for and that ran. */
function listen() {
  window.__sounds = { asked: [], ran: [], device: 0 };
  const media = HTMLMediaElement.prototype;
  const play = media.play;
  media.play = function () {
    const src = this.currentSrc || this.src;
    window.__sounds.asked.push(src);
    this.addEventListener('playing', () => window.__sounds.ran.push(src), { once: true });
    return play.call(this);
  };
  if (window.speechSynthesis)
    Object.getPrototypeOf(window.speechSynthesis).speak = () => (window.__sounds.device += 1);
}

const art = () => document.querySelector('#sheet > .art-entry')?.shadowRoot;
const stands = (page, slug = 'inu') =>
  page.waitForFunction(
    (slug) =>
      document
        .querySelector(`#sheet[data-art="on"] > .art-entry[data-slug="${slug}"]`)
        ?.shadowRoot?.querySelector('.hall'),
    slug,
  );
/** An invented page that hands every word of its one sentence to the app, as a newer page does: drawn in its own tree, it
 * says which word was touched, draws reading and English itself, takes the app's speaker and tells when it scrolls. */
const HANDS_OVER = String(function mount(host, word, app) {
  const hall = document.createElement('div');
  hall.className = 'hall';
  hall.style.cssText =
    'position:absolute;inset:0;overflow:auto;background:#fff;color:#000;font-size:22px';
  const line = document.createElement('p');
  line.style.cssText = 'margin:320px 24px 1600px';
  for (const [surface, base, spoken, english] of [
    ['犬', '犬', 'いぬ', 'dog'],
    ['見た', '見た', 'みた', 'saw'],
    ['ぬぺぽ', 'ぬぺぽ', 'ぬぺぽ', 'a word nobody has'],
  ]) {
    const w = document.createElement('span');
    w.className = 'wd word';
    w.textContent = surface;
    const drawn = (text) => () => {
      const n = document.createElement('small');
      n.textContent = text;
      w.append(n);
      return () => n.remove();
    };
    w.addEventListener('click', (e) =>
      app.word(w, {
        surface,
        word: base,
        reading: spoken,
        spoken,
        here: base === word.data.word,
        helper: false,
        english,
        read: drawn(spoken),
        mean: drawn(english),
        keyboard: e.detail === 0,
      }),
    );
    line.append(w, '。');
  }
  const sign = app.sign('犬を見た。');
  if (sign) line.append(sign);
  // a look at the whole picture, as the page opens it: a dialog in its own tree
  const look = document.createElement('button');
  look.className = 'look';
  look.textContent = 'look';
  look.addEventListener('click', () => {
    const d = document.createElement('dialog');
    d.textContent = 'the whole picture';
    d.addEventListener('close', () => d.remove());
    hall.append(d);
    d.showModal();
  });
  hall.append(look, line);
  hall.addEventListener('scroll', () => app.moved(hall));
  host.attachShadow({ mode: 'open' }).append(hall);
  return { refresh() {} };
});
const handsOver = (r) =>
  r.request().url().endsWith('/word-entries/shared/mount.mjs')
    ? r.fulfill({ contentType: 'text/javascript', body: `export ${HANDS_OVER}` })
    : r.continue();
/** The page's bar is a strip at the upper edge: one touch on its handle brings it down, with the app's own Save in it. */
const STRIP = '#sheet > .sheet-bar > .drop-bar';
const bringDown = async (page) => {
  await page.locator(`${STRIP} .handle`).click();
  await page.locator(`${STRIP} .down [data-go="save"]`).waitFor();
  await page.waitForTimeout(350); // its motion is a quarter of a second
};
const box = (page, selector) =>
  page.evaluate((selector) => {
    const r = document.querySelector(selector)?.getBoundingClientRect();
    return r && { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width };
  }, selector);

describe.skipIf(!process.env.CI && !process.env.BUNKI_BROWSER).each([
  ['chromium', chromium, ['--mute-audio', '--autoplay-policy=no-user-gesture-required']],
  ['webkit', webkit, []],
])('a word’s art entry in the app, %s', (name, engine, args) => {
  let browser;
  beforeAll(async () => {
    browser = await engine.launch({ headless: true, args });
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
  });

  /** Opens the app on a clean record, then `use`. `route` may change what it is served. */
  async function visit(
    size,
    use,
    { look = '', query = '', route = null, voice = false, first = false } = {},
  ) {
    const context = await browser.newContext({
      viewport: SIZES[size],
      hasTouch: size === 'phone',
      serviceWorkers: 'block',
    });
    const errors = [];
    try {
      await context.route('**/v1/audio/**', (r) =>
        r.request().method() === 'POST' ? r.abort() : r.continue(),
      );
      if (route) await context.route('**/word-entries/**', route);
      // the files alone say "no voice here", and the app then draws no speaker; the real address says this
      if (voice)
        await context.route('**/api/voice-route.json', (r) => r.fulfill({ json: { voice: true } }));
      await context.addInitScript(listen);
      await context.addInitScript(
        ([look, first]) => {
          if (!window.location.origin.startsWith('http')) return;
          // the strip has shown itself on this device before
          if (!first) window.localStorage.setItem('bunki.entry.bar', '1');
          window.localStorage.setItem('kairo-ui-lang', 'bi');
          if (look) window.localStorage.setItem('kairo-theme', look);
          window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
        },
        [look, first],
      );
      const page = await context.newPage();
      page.setDefaultTimeout(30_000);
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`${site.origin}/index.html${query}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !!window.__BUNKI_OPEN_ENTRY);
      const open = async (word) => {
        await page.waitForFunction((w) => window.__BUNKI_OPEN_ENTRY.has('word', w), word);
        await page.evaluate((w) => window.__BUNKI_OPEN_ENTRY.open('word', w), word);
        await page.waitForSelector('#sheet:has(> h2.headword) [data-word-sheet-footer="true"]', {
          state: 'attached',
        });
      };
      await use(page, open);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }
  const shot = (page, title) =>
    SHOTS && page.screenshot({ path: join(SHOTS, `${name}-${title}.png`) });

  it.each(['phone', 'mac'])(
    'fills the word page, with the one Save and no other study button, on a %s',
    async (size) => {
      await visit(size, async (page, open) => {
        await open('犬');
        await stands(page);
        await page.waitForTimeout(600);
        await shot(page, `${size}-1`);
        if (size === 'phone')
          expect(await page.locator('#sheet > .art-entry #gist').textContent()).toBe(
            'いぬan invented dog',
          );
        const host = await box(page, '#sheet > .art-entry');
        expect(host.left).toBeLessThan(1);
        expect(host.width).toBeGreaterThan(SIZES[size].width - 2);
        // on a phone nothing stands above it any more, neither the bar's line nor the thread of rooms; on a Mac this sample
        // has its line of parts inside the paper, so the page keeps its bar
        const bar = size === 'mac' ? await box(page, '#sheet > .sheet-bar') : { bottom: 0 };
        expect(Math.abs(host.top - bar.bottom)).toBeLessThan(2);
        if (size === 'phone')
          expect(await page.locator('#sheet > .scale-thread').isVisible()).toBe(false);
        else expect(bar.bottom).toBeGreaterThan(40);
        expect(Math.abs(host.bottom - SIZES[size].height)).toBeLessThan(2);
        expect(await page.locator('#sheet > .ws-footer-frame').isVisible()).toBe(false);
        // one Save: the app's own in its bar, or the strip's after one touch on the handle
        expect(await page.locator('#sheet-take').isVisible()).toBe(size === 'mac');
        expect(await page.locator(STRIP).count()).toBe(size === 'mac' ? 0 : 1);
        if (size === 'phone') {
          await bringDown(page);
          await shot(page, 'phone-strip');
          const save = await page.locator(`${STRIP} [data-go="save"]`).boundingBox();
          expect(save.y).toBeGreaterThanOrEqual(0);
          expect(save.y + save.height).toBeLessThan(80);
          expect(await box(page, '#sheet > .art-entry')).toEqual(host);
          await page.keyboard.press('Escape');
          await page.locator(`${STRIP} .handle[aria-expanded="false"]`).waitFor();
        }
        // on a phone the pictures end where the strip begins: it covers nothing
        if (size === 'phone') {
          const [wall, strip] = await page.evaluate(() => {
            const r = document.querySelector('#sheet > .art-entry').shadowRoot;
            return ['.wall', '#gist'].map((s) => r.querySelector(s).getBoundingClientRect());
          });
          expect(Math.abs(wall.bottom - strip.top)).toBeLessThan(1.5);
        }
        // a screen reader still finds the app's own headword
        expect(await page.locator('#sheet > h2.headword').textContent()).toContain('犬');
        // the entry's own study buttons stay away: the app's are there
        expect(await page.locator('#sheet > .art-entry .study').first().isVisible()).toBe(false);
        const wall = await page.evaluate(
          ([art]) => {
            const at = new Function(`return (${art})()`)().querySelector('.wall');
            at.scrollTo({ top: 120, behavior: 'instant' });
            return { room: at.scrollHeight - at.clientHeight, top: at.scrollTop };
          },
          [art.toString()],
        );
        if (wall.room > 120) expect(wall.top).toBe(120);
      });
    },
    90_000,
  );

  it('speaks through the app, in the word’s own recording, and the record of study is untouched', async () => {
    await visit('phone', async (page, open) => {
      await open('犬');
      await stands(page);
      await page.waitForTimeout(800);
      const record = () => page.evaluate(() => window.localStorage.getItem('kairo-corridor-v1'));
      const before = await record();
      await page.locator('#sheet > .art-entry #word').click();
      await page
        .waitForFunction(() => window.__sounds.ran.some((s) => s.includes('/inu/voice/')))
        .catch(async (e) => {
          throw new Error(
            `no sound: ${JSON.stringify(await page.evaluate(() => window.__sounds))}`,
            { cause: e },
          );
        });
      await page.locator('#sheet > .art-entry #full').click();
      await page.locator('#sheet > .art-entry [data-trust="verified"]').first().click();
      expect(await page.evaluate(() => window.__sounds.device)).toBe(0);
      expect(await record()).toBe(before);
    });
  }, 90_000);

  it('reads the whole entry through the app’s own reader until its button is pressed', async () => {
    await visit('phone', async (page, open) => {
      await open('犬');
      await stands(page);
      await page.locator('#sheet > .art-entry #full').click();
      const hear = page.locator('#sheet > .art-entry #hear');
      await hear.click();
      const heard = () => page.evaluate(() => new Set(window.__sounds.ran).size);
      await expect.poll(heard, { timeout: 15_000 }).toBeGreaterThan(2);
      await page.locator('#sheet > .art-entry .sents .ja').first().click();
      expect(await hear.getAttribute('aria-pressed')).toBe('true');
      await hear.click();
      await expect.poll(() => hear.getAttribute('aria-pressed')).toBe('false');
      const then = await heard();
      await page.waitForTimeout(900);
      expect(await heard()).toBe(then);
    });
  }, 90_000);

  it('stands through a redraw, gives way to the old page and comes back', async () => {
    await visit('phone', async (page, open) => {
      await open('犬');
      await stands(page);
      await page.evaluate(() => (document.querySelector('#sheet > .art-entry').__same = true));
      // a mark on the page that waits behind the entry draws the page again
      await page.evaluate(() =>
        document.querySelector('#sheet [data-familiarity-tap="unsure"]').click(),
      );
      await page.waitForTimeout(900);
      expect(
        await page.evaluate(() => [
          document.querySelectorAll('.art-entry').length,
          document.querySelector('#sheet > .art-entry').__same,
          document.querySelectorAll('.sheet-art-toggle').length,
        ]),
      ).toEqual([1, true, 1]);
      await page.locator('#sheet > .art-entry #full').click();
      await page.locator('#sheet > .art-entry #old').click();
      await page.locator('#sheet .dictionary-senses').first().waitFor();
      expect(await page.locator('#sheet > .art-entry').isVisible()).toBe(false);
      // the old page has its whole bar again, and the strip is gone with everything it changed
      expect(await page.locator(STRIP).count()).toBe(0);
      expect(await page.locator('#sheet-take').isVisible()).toBe(true);
      expect(
        await page.evaluate(() => {
          document.querySelector('#sheet-take').focus();
          return document.activeElement?.id;
        }),
      ).toBe('sheet-take');
      await shot(page, 'phone-old');
      await page.locator('#sheet .sheet-art-toggle').click();
      await stands(page);
      expect(await page.locator('#sheet > .art-entry').isVisible()).toBe(true);
    });
  }, 90_000);

  it('Save puts the word in a list, on the art page itself', async () => {
    await visit('phone', async (page, open) => {
      await open('犬');
      await stands(page);
      await bringDown(page);
      await page.locator(`${STRIP} [data-go="save"]`).click();
      const menu = page.locator('#vocabulary-list-popover');
      await menu.getByText('New list…').click();
      await menu.locator('input[type="text"]').fill('Dogs');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() =>
        document.querySelector('#sheet-take')?.textContent.includes('Dogs'),
      );
      // and the strip says so by itself, at rest as well
      await page.locator(`${STRIP} .is-kept .ribbon.gold`).waitFor({ state: 'attached' });
      await stands(page);
      expect(await page.locator('#sheet > .art-entry').isVisible()).toBe(true);
      await shot(page, 'phone-saved');
    });
  }, 90_000);

  it('Save in the strip asks where: a second touch folds it, the keyboard goes in and comes back to it', async () => {
    await visit('phone', async (page, open) => {
      await open('犬');
      await stands(page);
      await bringDown(page);
      const save = page.locator(`${STRIP} [data-go="save"]`);
      const menu = page.locator('#vocabulary-list-popover');
      await save.click();
      await menu.waitFor();
      await save.click();
      await menu.waitFor({ state: 'detached' });
      await page.locator(`${STRIP} .handle[aria-expanded="false"]`).waitFor();
      await page.locator(`${STRIP} .handle`).focus();
      await page.keyboard.press('Enter');
      await page.locator(`${STRIP} .handle[aria-expanded="true"]`).waitFor();
      await save.focus();
      await page.keyboard.press('Enter');
      await menu.waitFor();
      expect(await menu.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      await page.keyboard.press('Escape');
      await menu.waitFor({ state: 'detached' });
      expect(await save.evaluate((el) => el.getRootNode().activeElement === el)).toBe(true);
      // asked twice and never told: nothing was kept
      expect(await page.locator('#sheet-take').getAttribute('aria-pressed')).not.toBe('true');
      expect(await page.locator(`${STRIP} .is-kept`).count()).toBe(0);
    });
  }, 90_000);

  it('comes down by itself the first time, goes up again and stays up from then on', async () => {
    await visit(
      'phone',
      async (page, open) => {
        await open('犬');
        await stands(page);
        await page.locator(`${STRIP} .handle[aria-expanded="true"]`).waitFor();
        await page.locator(`${STRIP} .handle[aria-expanded="false"]`).waitFor();
        await open('進む');
        await stands(page, 'susumu');
        for (let i = 0; i < 20; i += 1) {
          expect(await page.locator(`${STRIP} .handle[aria-expanded="true"]`).count()).toBe(0);
          await page.waitForTimeout(100);
        }
      },
      { first: true },
    );
  }, 90_000);

  it('Back from another word finds the pictures where they were left', async () => {
    await visit('phone', async (page, open) => {
      await page.setViewportSize({ width: 390, height: 460 });
      await open('犬');
      await stands(page);
      await page.waitForTimeout(500);
      const top = (to = null) =>
        page.evaluate((to) => {
          const wall = document
            .querySelector('#sheet > .art-entry')
            .shadowRoot.querySelector('.wall');
          if (to !== null) wall.scrollTo({ top: to, behavior: 'instant' });
          return Math.round(wall.scrollTop);
        }, to);
      const left = await top(180);
      expect(left).toBeGreaterThan(60);
      await page.waitForTimeout(300);
      await open('猫');
      await page.locator('#sheet .dictionary-senses').first().waitFor();
      await page.locator('#sheet-back').click();
      await stands(page);
      await expect.poll(() => top()).toBe(left);
    });
  }, 90_000);

  it('opens from a verb as an article writes it, and Back returns to the same line', async () => {
    await visit(
      'phone',
      async (page) => {
        const token = page.locator(`#reader .tok.content[data-word="${VERB.word}"]`).first();
        await token.waitFor();
        // it stands there in another form than the entry's own
        expect(await token.evaluate((t) => t.dataset.word === t.textContent)).toBe(false);
        await token.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        // presses climb: the reading, the meaning, then the small card, whose word is the door to the page
        const door = page.locator('button.mini-word');
        for (let i = 0; i < 4 && !(await door.isVisible()); i += 1) {
          await token.click();
          await door.waitFor({ timeout: 1500 }).catch(() => {});
        }
        // the app flies the pressed word to the old page's headline: it has no business over the pictures
        await token.evaluate((token) => {
          // where the line stands as the door is pressed: that is the line Back owes the reader
          window.addEventListener(
            'pointerdown',
            () => (window.__left = { y: token.getBoundingClientRect().y, scroll: window.scrollY }),
            { capture: true, once: true },
          );
          window.__flown = 0;
          const look = () => {
            const word = document.querySelector('.cut-word');
            // its flight to the small card, before the page opens, is right
            if (document.getElementById('sheet') && word?.getClientRects().length)
              window.__flown += 1;
            window.requestAnimationFrame(look);
          };
          look();
        });
        // Pressed as a finger does. While the card is still arriving, door.click() finds its door "not stable", and from the
        // fourth try on it scrolls the article to reach it, up to its first line on a slow machine.
        await (await door.elementHandle()).waitForElementState('stable');
        const seat = await door.boundingBox();
        await page.mouse.click(seat.x + seat.width / 2, seat.y + seat.height / 2);
        await stands(page, 'susumu');
        // the page was built ahead and is only put on the screen now: its strip stands there all the same
        await expect.poll(() => page.locator(STRIP).count()).toBe(1);
        const at = await page.evaluate(() => window.__left);
        expect(at.scroll, 'the article is scrolled, so there is a line to lose').toBeGreaterThan(
          100,
        );
        await shot(page, 'phone-from-article');
        await page.waitForTimeout(500);
        expect(await page.evaluate(() => window.__flown)).toBe(0);
        await page.locator('#sheet-back').click();
        await page.waitForFunction(() => !document.getElementById('sheet'));
        // on a slow machine the page takes a moment to go, and then the line must hold
        const off = async () => Math.abs((await token.boundingBox()).y - at.y);
        await expect.poll(off, { timeout: 5000, interval: 100 }).toBeLessThan(4);
        await page.waitForTimeout(400);
        expect(await off()).toBeLessThan(4);

        // The browser's storage fails as the page opens again: the app lays its own notice above the text ("Your learning is
        // not being saved") and takes room for it there. Back owes the reader the line, not the old number of pixels.
        await page.evaluate(() => {
          window.IDBDatabase.prototype.transaction = () => {
            throw new window.DOMException(
              'Connection to Indexed Database server lost',
              'UnknownError',
            );
          };
        });
        const room = () =>
          page.evaluate(() =>
            parseFloat(getComputedStyle(document.querySelector('#app > .chrome')).marginBottom),
          );
        const taller = (px) =>
          page.addStyleTag({ content: `#app > main { padding-top: ${px}px !important; }` });
        await door.waitFor();
        await (await door.elementHandle()).waitForElementState('stable');
        const again = await door.boundingBox();
        await page.mouse.click(again.x + again.width / 2, again.y + again.height / 2);
        await stands(page, 'susumu');
        await page.locator('#record-band:visible').waitFor();
        expect(await room()).toBeGreaterThan(40);
        await page.locator('#sheet-back').click();
        await page.waitForFunction(() => !document.getElementById('sheet'));
        await expect.poll(off, { timeout: 5000, interval: 100 }).toBeLessThan(4);
        // and it holds when something above the text gets its height only now
        await taller(80);
        await page.waitForTimeout(400);
        expect(await off()).toBeLessThan(4);
        // and it lets go at the reader's own move (WebKit takes the wheel here but does not scroll by it)
        const before = await page.evaluate(() => window.scrollY);
        await page.mouse.move(195, 700);
        await page.mouse.wheel(0, 1);
        await page.evaluate(() => window.scrollBy(0, 240));
        await taller(160);
        await page.waitForTimeout(400);
        expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 200);
      },
      { query: `?read=${encodeURIComponent(ARTICLE)}` },
    );
  }, 90_000);

  it.each(['yoru', 'sumi', 'shu'])(
    'stands in the look %s, and the way back from the old page is readable',
    async (look) => {
      await visit(
        'mac',
        async (page, open) => {
          await open('犬');
          await stands(page);
          await page.waitForTimeout(600);
          await shot(page, `mac-${look}`);
          await page.locator('#sheet > .art-entry #old').click();
          await page.waitForSelector('#sheet .sheet-art-toggle');
          const pale = await page.evaluate(() => {
            const b = document.querySelector('.sheet-art-toggle');
            const dot = document
              .createElement('canvas')
              .getContext('2d', { willReadFrequently: true });
            // whatever way the browser writes a colour, read it as red, green, blue and how solid it is
            const n = (c) => {
              dot.clearRect(0, 0, 1, 1);
              dot.fillStyle = c;
              dot.fillRect(0, 0, 1, 1);
              const d = dot.getImageData(0, 0, 1, 1).data;
              return [d[0], d[1], d[2], d[3] / 255];
            };
            const lum = (c) =>
              c
                .slice(0, 3)
                .map((v) => v / 255)
                .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
                .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
            let q = b;
            let back = [255, 255, 255];
            while (q) {
              const c = n(getComputedStyle(q).backgroundColor);
              if (c[3] > 0.9) {
                back = c;
                break;
              }
              q = q.parentElement;
            }
            const [x, y] = [lum(n(getComputedStyle(b).color)), lum(back)].sort((p, r) => r - p);
            return (x + 0.05) / (y + 0.05);
          });
          expect(pale).toBeGreaterThan(4.5);
        },
        { look },
      );
    },
    90_000,
  );

  it('leaves a word without an entry as it was', async () => {
    await visit('phone', async (page, open) => {
      await open('猫');
      await page.locator('#sheet .dictionary-senses').first().waitFor();
      expect(await page.locator('#sheet .art-entry, #sheet .sheet-art-toggle').count()).toBe(0);
      expect(
        await page.evaluate(() => document.querySelector('#sheet').dataset.art ?? null),
      ).toBeNull();
    });
  }, 60_000);

  it('keeps the page’s own text when the dictionary fails before the entry has arrived', async () => {
    const late = async (route) => {
      if (route.request().url().endsWith('/entry.json'))
        await new Promise((r) => setTimeout(r, 2500));
      if (!route.request().url().endsWith('/index.json')) return route.continue();
      const only = structuredClone(index); // the one entry of its spelling: drawn before the dictionary has given its number
      only.entries[0].sole = true;
      return route.fulfill({ json: only });
    };
    await visit(
      'phone',
      async (page, open) => {
        let refused = 0;
        await page.route(/\/dict[^?]*\/[0-9a-f]{2}\.json/u, (r) => {
          refused += 1;
          return r.fulfill({ status: 503 });
        });
        const came = page.waitForResponse((r) => r.url().endsWith('/inu/entry.json'));
        await open('犬');
        await came;
        await page.waitForTimeout(900);
        expect(refused).toBeGreaterThan(0);
        const seen = await page.evaluate(() => {
          const sheet = document.querySelector('#sheet');
          const art = Boolean(sheet.querySelector(':scope > .art-entry')?.shadowRoot);
          return { said: sheet.dataset.art ?? null, art, text: sheet.innerText.trim().length };
        });
        expect(seen.said === 'on').toBe(seen.art);
        if (!seen.art) expect(seen.text).toBeGreaterThan(20);
      },
      { route: late },
    );
  }, 60_000);

  const other = (change) => (route) => {
    if (!route.request().url().endsWith('/index.json')) return route.continue();
    const q = structuredClone(index);
    change(q);
    return route.fulfill({ json: q });
  };
  const broken = (end) => (route) =>
    route.request().url().endsWith(end) ? route.fulfill({ status: 404 }) : route.continue();
  it.each([
    ['there is no list', broken('/index.json')],
    ['the entry will not load', broken('/entry.json')],
    ['the shared code will not load', broken('/mount.mjs')],
    ['the list names another dictionary entry', other((q) => (q.entries[0].seq = '9999999'))],
    ['the list names another reading', other((q) => (q.entries[0].reading = 'けん'))],
  ])(
    'shows the page as it was when %s',
    async (_, route) => {
      await visit(
        'phone',
        async (page, open) => {
          await page.evaluate(() => {
            globalThis.__hidden = 0;
            new globalThis.MutationObserver((list) => {
              for (const m of list)
                if (m.target.dataset.art === 'opening' && m.oldValue !== 'opening')
                  globalThis.__hidden += 1;
            }).observe(document.body, {
              subtree: true,
              attributes: true,
              attributeFilter: ['data-art'],
              attributeOldValue: true,
            });
          });
          await open('犬');
          await page.locator('#sheet .dictionary-senses').first().waitFor();
          await expect.poll(() => page.locator('#sheet .art-entry').count()).toBe(0);
          expect(await page.locator('#sheet .dictionary-senses').first().isVisible()).toBe(true);
          // the page waits for its entry once; the redraws that follow never take it away again
          await page.waitForTimeout(900);
          expect(await page.evaluate(() => globalThis.__hidden)).toBeLessThanOrEqual(1);
          expect(await page.locator('#sheet .dictionary-senses').first().isVisible()).toBe(true);
        },
        { route },
      );
    },
    60_000,
  );

  it('says the word in the app’s own voice when its entry has no recordings, and nothing else can be pressed for sound', async () => {
    await visit(
      'phone',
      async (page, open) => {
        await open('犬');
        await stands(page);
        await page
          .locator('#sheet > .voice-say[data-voice-say="entry-headword"]')
          .waitFor({ state: 'attached' });
        await page.evaluate(() => {
          window.__own = 0;
          document.addEventListener(
            'click',
            (e) => {
              if (e.target.closest?.('[data-voice-say="entry-headword"]')) window.__own += 1;
            },
            true,
          );
        });
        await page.locator('#sheet > .art-entry #word').click();
        await expect.poll(() => page.evaluate(() => window.__own)).toBe(1);
        const { asked, device } = await page.evaluate(() => window.__sounds);
        expect(asked.filter((s) => s.includes('/word-entries/'))).toEqual([]);
        expect(device).toBe(0);
      },
      {
        voice: true,
        route: async (r) => {
          const url = r.request().url();
          if (url.endsWith('/word-entries/index.json')) {
            const own = structuredClone(index);
            for (const e of own.entries) e.sound = null;
            return r.fulfill({ json: own });
          }
          if (!url.endsWith('/inu/entry.json')) return r.continue();
          const body = await (await r.fetch()).json();
          return r.fulfill({ json: { ...body, voice: {} } });
        },
      },
    );
  }, 60_000);

  it('stays silent when a recording is not in an approved voice', async () => {
    await visit(
      'phone',
      async (page, open) => {
        await open('犬');
        await stands(page);
        await page.locator('#sheet > .art-entry #word').click();
        await page.waitForTimeout(1200);
        const { asked, device } = await page.evaluate(() => window.__sounds);
        expect(asked.filter((s) => s.includes('/word-entries/'))).toEqual([]);
        expect(device).toBe(0);
      },
      { route: other((q) => (q.entries[0].sound.model = 'some other machine')) },
    );
  }, 60_000);

  it('leaves a page that says nothing of single words exactly as it was', async () => {
    await visit(
      'phone',
      async (page, open) => {
        await open('犬');
        await stands(page);
        await page.locator('#sheet > .art-entry #full').click();
        const line = page.locator('#sheet > .art-entry p.ja[data-say]').first();
        await line.scrollIntoViewIfNeeded();
        await line.click();
        await page.locator('#sheet > .art-entry .gloss').first().waitFor();
        expect(await page.locator('#mini').count()).toBe(0);
        expect(await page.locator('#sheet > .art-entry [data-ladder-rung]').count()).toBe(0);
        expect(await page.locator('#sheet > .art-entry .play-mark').count()).toBe(0);
      },
      { voice: true },
    );
  }, 90_000);

  it.each(['phone', 'mac'])(
    'closes the large view of a picture first when the device goes Back, then the word page, on a %s',
    async (size) => {
      await visit(
        size,
        async (page, open) => {
          await open('犬');
          await stands(page);
          await page.locator('#sheet > .art-entry .look').click();
          const view = page.locator('#sheet > .art-entry dialog');
          await view.waitFor();
          await page.evaluate(() => window.history.back());
          await view.waitFor({ state: 'detached' });
          await page.waitForTimeout(900);
          expect(await page.locator('#sheet > .art-entry .word').first().isVisible()).toBe(true);
          await page.evaluate(() => window.history.back());
          await page.waitForSelector('#sheet', { state: 'detached' });
        },
        { route: handsOver },
      );
    },
    90_000,
  );

  it.each(['phone', 'mac'])(
    'gives a page that hands over its words the app’s own steps, card and speaker, on a %s',
    async (size) => {
      await visit(
        size,
        async (page, open) => {
          await open('犬');
          await stands(page);
          const words = page.locator('#sheet > .art-entry .word');
          const rung = () => words.nth(1).getAttribute('data-ladder-rung');
          // its reading is not printed, so it comes first; then the English, then the card
          await words.nth(1).click();
          await expect.poll(rung).toBe('reading');
          expect(await words.nth(1).textContent()).toBe('見たみた');
          await words.nth(1).click();
          await expect.poll(rung).toBe('gloss');
          expect(await words.nth(1).textContent()).toBe('見たみたsaw');
          expect(await page.locator('#mini').count()).toBe(0);
          await words.nth(1).click();
          await page.locator('#mini .mini-word').waitFor();
          expect(await page.locator('#mini .mini-word').textContent()).toContain('見る');
          expect(await page.locator('#mini #mini-take').isEnabled()).toBe(true);
          // the page scrolls in a tree of its own, and the card goes with its word
          const top = () =>
            page.evaluate(() => document.querySelector('#mini').getBoundingClientRect().top);
          // measured once it has arrived: a card slides the last few pixels into its place
          await page.evaluate(() =>
            Promise.all(
              document
                .querySelector('#mini')
                .getAnimations()
                .map((a) => a.finished),
            ),
          );
          const from = await top();
          await page.evaluate(() => {
            document
              .querySelector('#sheet > .art-entry')
              .shadowRoot.querySelector('.hall').scrollTop += 24;
          });
          await expect.poll(async () => Math.round(from - (await top()))).toBe(24);
          // the next press on the word opens its page, and Back returns to the sentence
          await words.nth(1).click();
          await expect
            .poll(() => page.locator('#sheet h2.headword').last().textContent())
            .toContain('見る');
          await page.locator('#sheet-back').click();
          await stands(page);
          // the page's own word has a card and no door to where the reader already is
          for (const step of ['reading', 'gloss', 'stage']) {
            await words.nth(0).click();
            await expect.poll(() => words.nth(0).getAttribute('data-ladder-rung')).toBe(step);
          }
          await page.locator('#mini').waitFor();
          expect(await page.locator('#mini button.mini-word').count()).toBe(0);
          await page.keyboard.press('Escape');
          // a word without an entry: the page's own English on its card, no way on, nothing to save
          for (const step of ['gloss', 'stage']) {
            await words.nth(2).click();
            await expect.poll(() => words.nth(2).getAttribute('data-ladder-rung')).toBe(step);
          }
          await page.locator('#mini').waitFor();
          expect(await page.locator('#mini .mini-gloss').textContent()).toBe('a word nobody has');
          const more = '#mini button.mini-word, #mini .mini-take, #mini .mini-take-reason';
          expect(await page.locator(more).count()).toBe(0);
          await page.keyboard.press('Escape');
          // the sentence is heard through the app's own speaker at its end, and the speaker opens nothing
          const [asked] = await Promise.all([
            page.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/v1/audio/')),
            page.locator('#sheet > .art-entry .play-mark').click(),
          ]);
          expect(asked.postData()).toContain('犬を見た');
          expect(await page.locator('#mini').count()).toBe(0);
        },
        {
          voice: true,
          route: handsOver,
        },
      );
    },
    90_000,
  );

  it('is judged by the release check as it stands on the glass, not by what the server answered', async () => {
    const row = { word: '犬' };
    const answered = new Map([['inu', [200]]]);
    for (const size of ['phone', 'mac'])
      await visit(size, async (page, open) => {
        const faults = () => finishedFaults(page, row, SIZES[size], answered);
        await open('犬');
        expect(await faults()).toEqual([]);
        // one fault at a time, each put into the open page and taken out again
        const spoiled = async (css) => {
          await page.evaluate((css) => {
            const style = document.createElement('style');
            style.id = 'spoiled';
            style.textContent = css;
            document.querySelector('.art-entry').shadowRoot.append(style);
          }, css);
          const found = (await faults()).join('\n');
          await page.evaluate(() =>
            document.querySelector('.art-entry').shadowRoot.querySelector('#spoiled').remove(),
          );
          return found;
        };
        expect(await spoiled('#word { position: relative; top: 3000px !important; }')).toContain(
          'the word is not whole on the first screen',
        );
        expect(await spoiled('#word { display: none !important; }')).toContain(
          'does not show the word',
        );
        expect(
          await spoiled(
            ":is(.hall, .wall)::after { content: ''; display: block; width: 4000px; height: 1px; }",
          ),
        ).toContain('past the side of its own panel');
        expect(await spoiled('#open img { display: none !important; }')).toContain(
          'is not on the first screen',
        );
        expect(await faults()).toEqual([]);
      });
    // a picture file that answers 200 and is no picture
    await visit(
      'phone',
      async (page, open) => {
        await open('犬');
        expect((await finishedFaults(page, row, SIZES.phone, answered)).join('\n')).toContain(
          'was not drawn',
        );
      },
      {
        route: (r) =>
          r.request().url().endsWith('/inu/art/open.webp')
            ? r.fulfill({ status: 200, contentType: 'image/webp', body: 'no picture' })
            : r.continue(),
      },
    );
  }, 180_000);

  it('leads a word to the entry the page names, a bent form to its word, and nothing to a word spelled alike', async () => {
    await visit('mac', async (page, open) => {
      // a page that stands has its dictionary
      await open('犬');
      await stands(page);
      // as text: the test tool would rewrite an import inside a function
      const found = await page.evaluate(`(async () => {
        const { wordTouches } = await import('/modules/entry-words.mjs');
        const { entryWord } = wordTouches(await import('/modules/dictionary.mjs'));
        const led = async (word, reading, named) => {
          const { text, context, alone } = await entryWord(word, reading ? { reading } : {}, named);
          return [text, context.sense?.door.seq ?? '', !!alone];
        };
        return {
          plain: await led('空', 'そら'),
          bent: await led('見た', 'みた'),
          named: await led('もつ', '', ['持つ', 'もつ', '1315720']),
          none: await led('もつ', '', 0),
          part: await led('中です', 'なかです'),
          otherwise: await led('空', 'ぬぺ'),
          unknown: await led('ぬぺぽ', ''),
        };
      })()`);
      expect(found).toEqual({
        plain: ['空', '', false],
        bent: ['見た', '', false],
        named: ['持つ', '1315720', false],
        none: ['もつ', '', true],
        part: ['中です', '', true],
        otherwise: ['空', '', true],
        unknown: ['ぬぺぽ', '', true],
      });
    });
  }, 60_000);
});
