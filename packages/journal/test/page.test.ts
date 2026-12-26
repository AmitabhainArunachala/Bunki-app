import { createServer, type Server } from 'node:http';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';
import {
  chromium,
  webkit,
  type BrowserContext,
  type BrowserType,
  type Page,
} from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { KEY, parse, type Ask, type Book } from '../src/index';

/** Set to a folder, the test leaves a picture of every state there. */
const PICTURES = process.env['BUNKI_JOURNAL_PICTURES'];
const at = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const engines: readonly [string, BrowserType][] = [
  ['chromium', chromium],
  ['webkit', webkit],
];

const slip = (quote: string, better: string, hint = 'もう一度読んでみてください。'): object => ({
  quote,
  better,
  hint,
  why: 'The form changes here.',
});

/** Ten invented pages and what comes back for each. */
const PAGES: Record<
  string,
  { text: string; slips?: object[]; missing?: object[]; care?: boolean }
> = {
  right: { text: '映画はとても面白いでした。', slips: [slip('面白いでした', '面白かったです')] },
  nothing: { text: '今朝は早く起きて、散歩をしました。' },
  show: { text: 'カフェにコーヒーを飲みました。', slips: [slip('カフェに', 'カフェで')] },
  many: {
    text: '赤いだ。青いだ。白いだ。黒いだ。丸いだ。',
    slips: ['赤い', '青い', '白い', '黒い', '丸い'].map((w) => slip(`${w}だ`, `${w}です`)),
  },
  words: {
    text: '駅で receipt と umbrella をなくしました。',
    missing: [
      { en: 'receipt', ja: 'レシート', reading: 'れしーと' },
      { en: 'umbrella', ja: '傘', reading: 'かさ' },
    ],
  },
  silent: { text: 'つながらない日です。' },
  stuck: { text: '昨日、友達に会いました。' },
  hostile: {
    text: '犬が走るました。',
    slips: [
      slip('猫が走るました', '猫が走りました'),
      slip('走るました', '走りました', '<img src=x onerror="document.title=1">形は？'),
    ],
  },
  care: { text: 'もう消えてしまいたいです。', slips: [slip('消えて', '消え')], care: true },
  own: { text: '母は電話で話しました。', slips: [slip('母は', '母と')] },
};

describe.each(engines)('the journal page in %s', (engine, type) => {
  let server: Server;
  let origin: string;
  let profile: string;
  let context: BrowserContext;
  let page: Page;
  let silent = false;
  const errors: string[] = [];
  const asked: Ask[] = [];

  const answer = (ask: Ask): string | null => {
    asked.push(ask);
    if (silent) return null;
    if (ask.kind === 'question') return '{"question":"どこで会いましたか。"}';
    if (ask.kind === 'also') return '{"fits":true,"why":"It says the same thing."}';
    const known = Object.values(PAGES).find((p) => p.text === ask.page);
    const { slips = [], missing = [], care = false } = known ?? {};
    return JSON.stringify({ slips, missing, care });
  };

  async function launch(): Promise<void> {
    context = await type.launchPersistentContext(profile, {
      headless: true,
      viewport: { width: 1728, height: 1000 },
    });
    page = context.pages()[0] ?? (await context.newPage());
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(origin);
    await page.locator('#sheet > *').first().waitFor();
  }
  const button = (name: RegExp) => page.getByRole('button', { name });
  const book = async (): Promise<Book> => {
    const b = parse(await page.evaluate((k) => localStorage.getItem(k), KEY));
    if (!b) throw new Error('no book');
    return b;
  };
  async function write(text: string): Promise<void> {
    await page.locator('textarea').pressSequentially(text);
  }
  async function shot(name: string): Promise<void> {
    if (!PICTURES) return;
    await mkdir(PICTURES, { recursive: true });
    for (const [size, width, height] of [
      ['mac', 1728, 1000],
      ['phone', 390, 844],
    ] as const) {
      await page.setViewportSize({ width, height });
      const wide = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(wide, `${name} fits ${size}`).toBeLessThanOrEqual(width);
      await page.waitForTimeout(800);
      await page.screenshot({
        path: join(PICTURES, `${engine}-${size}-${name}.png`),
        fullPage: true,
      });
    }
    await page.setViewportSize({ width: 1728, height: 1000 });
  }
  const together = () => button(/Go through it together/).click();
  const enough = () => button(/That’s it for today/).click();
  const onward = () => button(/a new page/).click();

  beforeAll(async () => {
    profile = await mkdtemp(join(tmpdir(), `journal-${engine}-`));
    const made = await build({
      entryPoints: [at('../src/page/main.ts')],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'browser',
      target: ['safari17', 'chrome120'],
    });
    const files: Record<string, [string, string | Uint8Array]> = {
      '/': ['text/html; charset=utf-8', await readFile(at('../src/page/index.html'))],
      '/page.css': ['text/css; charset=utf-8', await readFile(at('../src/page/page.css'))],
      '/page.js': ['text/javascript; charset=utf-8', made.outputFiles[0]?.contents ?? ''],
    };
    server = createServer((q, a) => {
      const file = files[q.url ?? ''];
      if (file) return a.writeHead(200, { 'content-type': file[0] }).end(file[1]);
      if (q.url?.startsWith('/img/')) {
        a.writeHead(200, { 'content-type': 'image/svg+xml' });
        return a.end(
          '<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="982"><rect width="1500" height="982" fill="#e9dcc0"/><rect width="1500" height="120" fill="#1d4e7e"/></svg>',
        );
      }
      if (q.method !== 'POST') return a.writeHead(404).end();
      let body = '';
      q.setEncoding('utf8');
      q.on('data', (d: string) => (body += d));
      q.on('end', () => {
        const said = q.url === '/ask' ? answer(JSON.parse(body) as Ask) : 'kept';
        a.writeHead(said === null ? 502 : 200, { 'content-type': 'text/plain; charset=utf-8' });
        a.end(said ?? '');
      });
      return undefined;
    });
    await new Promise<void>((go) => server.listen(0, '127.0.0.1', go));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('no address');
    origin = `http://127.0.0.1:${address.port}/`;
    await launch();
  }, 60_000);

  afterAll(async () => {
    await context?.close();
    await new Promise((done) => server?.close(done));
  });

  it('opens on an empty sheet, with nothing to fill in first', async () => {
    await shot('01-first');
    expect(await page.locator('input').count()).toBe(0);
    expect(await page.locator('#sheet > *').first().getAttribute('aria-label')).toBe('Your page');
  }, 30_000);

  it('goes through ten invented sessions, one after another', async () => {
    // 1. a slip, mended by the learner's own hand
    await write(PAGES['right']!.text);
    await together();
    await shot('02-looking');
    await page.getByLabel('Your own version').fill('面白かったです');
    await button(/Try mine/).click();
    await page.getByText('You had it.').waitFor();
    await enough();
    await shot('03-done');
    expect(await page.locator('mark').allTextContents()).toEqual(['面白かったです']);
    // the time and the place are asked for once, at the end of the first page
    await page.getByLabel(/Where/).fill('台所');
    await button(/That’s my time/).click();
    await expect.poll(() => page.locator('.habit').textContent()).toContain('台所で、10分');
    expect((await book()).habit).toMatchObject({ where: '台所', minutes: 10 });
    await onward();
    expect(await page.locator('.when').count()).toBe(0);

    // 2. nothing to mend, and the page says so
    expect(await page.locator('blockquote').textContent()).toContain(
      '映画はとても面白かったです。',
    );
    await write(PAGES['nothing']!.text);
    await shot('04-writing');
    await together();
    await page.getByText('There’s nothing to mend.').waitFor();
    await enough();
    await onward();

    // 3. the learner would rather be shown
    await write(PAGES['show']!.text);
    await together();
    await button(/Show me/).click();
    expect(await page.locator('.now').textContent()).toBe('カフェで');
    await enough();
    await onward();

    // 4. five slips: three together, the other two only if wanted
    await write(PAGES['many']!.text);
    await together();
    await page.locator('.mark').first().waitFor();
    expect(await page.locator('.mark').count()).toBe(3);
    for (let n = 0; n < 3; n += 1) {
      await button(/Show me/).click();
      if (n < 2) await button(/The next one/).click();
    }
    await button(/2 more, if you want them/).click();
    expect(await page.locator('.mark').count()).toBe(5);
    await enough();
    await onward();

    // 5. words that wouldn't come: one is kept, one isn't
    await write(PAGES['words']!.text);
    await together();
    await page.getByLabel(/umbrella/).uncheck();
    await shot('05-words');
    await enough();
    expect(await page.getByLabel(/umbrella/).isChecked()).toBe(false);
    expect(await page.getByLabel(/receipt/).isChecked()).toBe(true);
    expect(await page.locator('.printed').last().textContent()).toBe(
      '駅でレシートと傘をなくしました。',
    );
    await onward();

    // 6. nobody answers: the page stays as it is and can be sent again
    silent = true;
    await write(PAGES['silent']!.text);
    await together();
    await page.getByText(/Your page is safe here/).waitFor();
    expect(await page.locator('textarea').inputValue()).toBe(PAGES['silent']!.text);
    await button(/I’m stuck/).click();
    await page.locator('.asked').waitFor();
    silent = false;
    await together();
    await enough();
    await onward();

    // 7. stuck: one question, and the writing goes on
    await button(/I’m stuck/).click();
    await page.getByText('どこで会いましたか。').waitFor();
    await write(PAGES['stuck']!.text);
    await shot('06-asked');
    await together();
    await enough();
    await onward();

    // 8. an answer that lies about the page, with markup in it
    await write(PAGES['hostile']!.text);
    await together();
    await page.locator('.hint').waitFor();
    expect(await page.locator('.mark').allTextContents()).toEqual(['走るました']);
    expect(await page.locator('.hint').textContent()).toContain('<img src=x');
    expect(await page.locator('.hint img').count()).toBe(0);
    await enough();
    await onward();

    // 9. somebody may be in danger: nothing is mended, nothing comes back tomorrow
    await write(PAGES['care']!.text);
    await together();
    await page.getByText(/don’t stay alone/).waitFor();
    expect(await page.locator('.mark').count()).toBe(0);
    await enough();
    await onward();
    expect(await page.locator('blockquote').textContent()).not.toContain('消えて');

    // 10. another way of saying it is good too
    await write(PAGES['own']!.text);
    await together();
    await page.getByLabel('Your own version').fill('母とは');
    await button(/Try mine/).click();
    await page.getByText(/Works too/).waitFor();
    await shot('07-also');
    await enough();

    const all = (await book()).pages;
    expect(all.map((p) => p.text)).toEqual(Object.values(PAGES).map((p) => p.text));
    expect(all.map((p) => p.station)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(all.every((p) => p.step === 'done')).toBe(true);
    expect(asked.filter((a) => a.kind === 'look')).toHaveLength(11);
  }, 120_000);

  it('opens an older page to be read, and comes back', async () => {
    await page.getByRole('button', { name: 'Hiratsuka' }).click();
    await page.getByText('Mended').waitFor();
    expect(await page.locator('mark').allTextContents()).toEqual(['カフェで']);
    await button(/Back to today/).click();
    await onward();
    expect(await page.locator('textarea').inputValue()).toBe('');
  }, 30_000);

  it('keeps the page when the browser closes in the middle of a word', async () => {
    await write('今日は');
    if (type === chromium) {
      const line = await context.newCDPSession(page);
      await line.send('Input.imeSetComposition', {
        text: 'さんぽ',
        selectionStart: 3,
        selectionEnd: 3,
      });
    } else
      await page.locator('textarea').evaluate((a: HTMLTextAreaElement) => {
        a.dispatchEvent(new CompositionEvent('compositionstart'));
        a.value += 'さんぽ';
        a.dispatchEvent(new InputEvent('input', { isComposing: true, bubbles: true }));
      });
    await context.close();
    await launch();
    expect(await page.locator('textarea').inputValue()).toBe('今日はさんぽ');
  }, 60_000);

  it('lets only one window write', async () => {
    const second = await context.newPage();
    await second.goto(origin);
    await second.getByText(/open in another window/).waitFor();
    expect(await second.locator('textarea').count()).toBe(0);
    await second.close();
  }, 30_000);

  it('ran without a fault in the page', () => {
    expect(errors).toEqual([]);
  });
});
