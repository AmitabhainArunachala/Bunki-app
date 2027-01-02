import { createServer, type Server } from 'node:http';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

import { chromium, webkit, type Browser, type BrowserType, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// @ts-expect-error a plain script of this repository, without types
import { PICTURES, buildJournal } from '../../../scripts/build-journal.mjs';
import { KEY, parse, type Ask, type Book } from '../src/index';

/** Set to a folder, the test leaves its pictures there. */
const SHOTS = process.env['BUNKI_JOURNAL_PICTURES'];
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
};
const engines: readonly [string, BrowserType][] = [
  ['chromium', chromium],
  ['webkit', webkit],
];

/** The folder that the whole app lays at /journal/, and a stand-in for the app around it. */
describe.each(engines)('the journal inside the app, %s', (engine, type) => {
  let folder: string;
  let server: Server;
  let origin: string;
  let browser: Browser;
  /** whether the journal's helper stands behind /api/journal/ */
  let helper = false;
  let called: string[] = [];

  beforeAll(async () => {
    const work = await mkdtemp(join(tmpdir(), 'journal-app-'));
    const pictures = join(work, 'pictures');
    await mkdir(pictures);
    for (const name of PICTURES as string[]) await writeFile(join(pictures, `${name}.webp`), 'x');
    folder = join(work, 'journal');
    await buildJournal({ pictures, out: folder });
    server = createServer((q, a) => {
      const path = new URL(q.url ?? '/', 'http://x').pathname;
      if (path === '/index.html')
        return a.writeHead(200, { 'content-type': 'text/html' }).end('<h1>app</h1>');
      if (path.startsWith('/api/journal/')) {
        called.push(`${q.method} ${path.slice(13)}`);
        if (!helper) return a.writeHead(404).end();
        const head = { 'content-type': 'text/plain; charset=utf-8', 'x-journal': '1' };
        if (q.method !== 'POST') return a.writeHead(404, head).end('none');
        let body = '';
        q.setEncoding('utf8');
        q.on('data', (d: string) => (body += d));
        q.on('end', () => {
          const lead = path.endsWith('/ask') && (JSON.parse(body) as Ask).kind === 'lead';
          a.writeHead(200, head).end(lead ? '1|家[いえ]にいました。|I was at home.\n' : '');
        });
        return undefined;
      }
      if (!path.startsWith('/journal/')) return a.writeHead(404).end();
      return void readFile(join(folder, path.slice(9))).then(
        (b) => a.writeHead(200, { 'content-type': TYPES[extname(path)] ?? '' }).end(b),
        () => a.writeHead(404).end(),
      );
    });
    await new Promise<void>((go) => server.listen(0, '127.0.0.1', go));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('no address');
    origin = `http://127.0.0.1:${address.port}`;
    browser = await type.launch({ headless: true });
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
    await new Promise((done) => server?.close(done));
  });

  async function visit(there: boolean, phone: boolean, use: (page: Page) => Promise<void>) {
    helper = there;
    called = [];
    const context = await browser.newContext({
      viewport: phone ? { width: 390, height: 844 } : { width: 1728, height: 1000 },
      hasTouch: phone,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${origin}/journal/index.html?from=dojo`);
      await page.locator('#page').waitFor();
      await use(page);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }
  const book = async (page: Page): Promise<Book> => {
    const b = parse(await page.evaluate((k) => localStorage.getItem(k), KEY));
    if (!b) throw new Error('no book');
    return b;
  };
  const shot = async (page: Page, name: string) => {
    if (SHOTS)
      await page.screenshot({ path: join(SHOTS, `${engine}-${name}.png`), fullPage: true });
  };
  const lead = (page: Page) => page.getByRole('radio', { name: /Lead me/ });
  const alone = (page: Page) => page.getByRole('radio', { name: /On my own/ });

  it('carries everything it needs, and says that it’s there', async () => {
    expect(JSON.parse(await readFile(join(folder, 'door.json'), 'utf8'))).toEqual({
      v: 1,
      open: true,
    });
    for (const file of [
      'index.html',
      'page.js',
      'page.css',
      'img/kyoto.webp',
      'img/washi-soft.webp',
    ])
      expect((await stat(join(folder, file))).size, file).toBeGreaterThan(0);
  });

  it('lets one write alone where nobody answers, and says what’s missing before it’s pressed', async () => {
    await visit(false, true, async (page) => {
      expect(await alone(page).getAttribute('aria-checked')).toBe('true');
      expect(await lead(page).isDisabled()).toBe(true);
      expect(await lead(page).textContent()).toContain('needs the Mac');
      expect(await alone(page).textContent()).not.toContain('Help comes after');
      expect(await page.locator('.path').textContent()).toMatch(/your page stays here.*helper/u);
      expect(await page.getByRole('button', { name: /Look together/ }).count()).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        390,
      );
      await page.locator('#page').pressSequentially('今日は寒かったです。');
      await shot(page, 'phone-alone');
      await page.reload();
      expect(await page.locator('#page').inputValue()).toBe('今日は寒かったです。');
      await page.getByRole('button', { name: /That’s it for today/ }).click();
      await page.locator('.printed').waitFor();
      expect(await page.locator('.path').textContent()).toContain(
        'Today’s page is written and kept',
      );
      // nobody has read it, so no line of it is promised for the next time
      expect(await page.locator('.morrow').textContent()).toBe('');
      await shot(page, 'phone-done');
      const kept = await book(page);
      // it was written alone, and the wish to be led is only waiting for a place where that works
      expect(kept.pages.at(-1)?.halves?.map((h) => h.half)).toEqual(['alone']);
      expect(kept.led).toBe(true);
      expect([...new Set(called)]).toEqual(['GET book']);
    });
  }, 60_000);

  it('leads as ever where the helper answers, under the app’s own address', async () => {
    await visit(true, false, async (page) => {
      expect(await lead(page).getAttribute('aria-checked')).toBe('true');
      await page.getByRole('button', { name: /I was at home/ }).click();
      expect(await page.locator('#page').inputValue()).toBe('家にいました。');
      await expect.poll(() => called, { timeout: 5000 }).toContain('POST book');
      expect(called).toContain('POST ask');
      expect(await page.getByRole('button', { name: /Look together/ }).count()).toBe(1);
      await shot(page, 'mac-led');
    });
  }, 60_000);

  it('finds the helper again when one comes back to the page', async () => {
    await visit(false, false, async (page) => {
      await page.locator('#page').pressSequentially('雨です。');
      helper = true;
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await page.locator('[role=radio][aria-checked=true]', { hasText: 'Lead me' }).waitFor();
      expect(await page.locator('#page').inputValue()).toBe('雨です。');
    });
  }, 60_000);

  it.each([
    ['dojo', 'dojo', /Back to Learn/],
    ['tests', 'tests', /Back to Tests/],
    ['javascript:alert(1)', 'dojo', /Back to Learn/],
  ])(
    'leads back to the room it was opened from, %s',
    async (from, room, words) => {
      await visit(false, true, async (page) => {
        await page.goto(`${origin}/journal/index.html?from=${encodeURIComponent(from)}`);
        await page.getByRole('link', { name: words }).click();
        await page.waitForURL(`${origin}/index.html?room=${room}#write`);
      });
    },
    60_000,
  );
});
