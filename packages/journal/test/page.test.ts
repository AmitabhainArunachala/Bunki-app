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

import {
  dayOf,
  emptyBook,
  KEY,
  noteWritten,
  open,
  parse,
  put,
  signed,
  type Ask,
  type Book,
  type Page as JournalPage,
} from '../src/index';

/** Set to a folder, the test leaves a picture of every state there. */
const PICTURES = process.env['BUNKI_JOURNAL_PICTURES'];
const at = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const engines: readonly [string, BrowserType][] = [
  ['chromium', chromium],
  ['webkit', webkit],
];

const slip = (
  quote: string,
  better: string,
  hint = 'もう一度読んでみてください。',
  point = 'other',
): object => ({
  quote,
  better,
  hint,
  hintEn: 'Read it once more.',
  point,
  why: 'The form changes here.',
});

/** Ten invented pages and what comes back for each. */
const PAGES: Record<
  string,
  { text: string; slips?: object[]; missing?: object[]; care?: boolean }
> = {
  right: {
    text: '映画はとても面白いでした。',
    slips: [slip('面白いでした', '面白かったです', undefined, 'i-adjective')],
  },
  nothing: { text: '今朝は早く起きて、散歩をしました。' },
  show: {
    text: 'カフェにコーヒーを飲みました。',
    slips: [slip('カフェに', 'カフェで', undefined, 'ni-de-place')],
  },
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
  led: { text: '昨日、友達に会いました。' },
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

/** An invented tree: what can come next hangs on how the page ends. */
function branches(ask: Extract<Ask, { kind: 'lead' }>): string {
  const lines = ask.question ? [] : ['?|どこで会いましたか。|Where did you meet?'];
  if (ask.typed && ask.page.includes('友達を会い'))
    lines.push('!|友達を会い|友達に会い|ni-person|会う takes に.');
  if (ask.used.length > 0) lines.push('1|寝[ね]ました。|I slept.');
  else if (ask.page.endsWith('行って、'))
    lines.push(
      '1|本[ほん]を買[か]いました。|I bought a book.',
      '2|駅[えき]でお茶[ちゃ]を飲[の]みました。|I had tea at the station.',
      '3|雨[あめ]だったので、|It rained, so',
    );
  else
    lines.push(
      '1|家[いえ]にいました。|I was at home.',
      '2|友達[ともだち]と町[まち]へ行[い]って、|I went to town with a friend and',
      '3|寒[さむ]かったので、|It was cold, so',
      '1|<img src=x>水|markup',
      '>2|本[ほん]を買[か]いました。|I bought a book.',
      '>2|すぐ帰[かえ]りました。|I soon went home.',
    );
  return `${lines.join('\n')}\n`;
}

/** The end of a page: a question for tomorrow, and where the gaps of a borrowed piece are. */
const close = (ask: Extract<Ask, { kind: 'close' }>): string =>
  JSON.stringify({
    question:
      ['それから、どうしましたか。', '町で何を見ましたか。'].find((q) => !ask.asked.includes(q)) ??
      '',
    en: 'What then?',
    fits: ask.fits.map((_, i) => i + 1),
    open: ask.open.map(
      (x) => `${x.replace('友達と町へ', '友達{と}町{へ}')}|to-with|an outing, and with whom`,
    ),
    uses: ask.own.map(() => 'verb-past'),
    shows: 'N3',
    care: false,
  });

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
    if (ask.kind === 'lead') return branches(ask);
    if (ask.kind === 'drill')
      return '{"line":"旅行は楽しいでした。","en":"The trip was fun.","answer":"旅行は楽しかったです。","others":[],"why":"The ending changes."}';
    if (ask.kind === 'judge') return '{"fits":false,"why":"Not yet."}';
    if (ask.kind === 'close') return close(ask);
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
    await page.locator('#page').pressSequentially(text);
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
  const together = () => button(/Look together/).click();
  const enough = () => button(/That’s it for today/).click();
  const stop = enough;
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
      '/nohelper': [
        'text/html; charset=utf-8',
        (await readFile(at('../src/page/index.html'), 'utf8')).replace(
          '<html lang="ja">',
          '<html lang="ja" data-helper="/absent/">',
        ),
      ],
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

  it('opens with where you are, two ways in and a first step, and nothing to fill in', async () => {
    await shot('01-first');
    expect(await page.locator('input').count()).toBe(0);
    expect(await page.locator('.path [aria-current=step]').textContent()).toContain('Write');
    expect(await page.getByRole('radio').count()).toBe(2);
    await page.locator('.trunk .ask').waitFor();
    expect(await page.locator('#page').inputValue()).toBe('');
    // the two ways share one page: nothing is lost on the way from one to the other
    await button(/I was at home/).click();
    await page.getByRole('radio', { name: /On my own/ }).click();
    expect(await page.locator('.tree').count()).toBe(0);
    expect(await page.locator('#page').inputValue()).toBe('家にいました。');
    await page.locator('#page').fill('');
  }, 30_000);

  it('leads along a tree of choices: by touch, by key and by typing along', async () => {
    const sheet = page.locator('#page');
    const grey = page.locator('.ghost b');
    const has = (text: string) => expect.poll(() => sheet.inputValue()).toBe(text);
    const shows = (text: string) => expect.poll(() => grey.allTextContents()).toEqual([text]);
    await page.getByRole('radio', { name: /Lead me/ }).click();
    await shows('家にいました。');
    expect(await page.locator('.levels .choice').count()).toBe(4);
    expect(await page.locator('.tree img').count()).toBe(0);
    expect(
      await button(/went to town/)
        .locator('rt')
        .allTextContents(),
    ).toEqual(['ともだち', 'まち', 'い']);
    // the sheet is the same one all the way, or a word being converted on it would be lost
    await sheet.evaluate((e) => e.setAttribute('data-same', 'yes'));

    // by key: another one, then take it; where it leads was there already
    await sheet.focus();
    await page.keyboard.press('ArrowDown');
    await shows('友達と町へ行って、');
    expect(await page.locator('.then .choice').count()).toBe(2);
    await page.keyboard.press('ArrowRight');
    await has('友達と町へ行って、');
    await shows('本を買いました。');
    await button(/had tea at the station/).waitFor();
    await shot('06-tree');

    // back, and two steps in one touch
    await button(/Back one/).click();
    await has('');
    await button(/went to town/).click();
    await has('友達と町へ行って、');
    await button(/Back one/).click();
    await button(/I was at home/).hover();
    await button(/went to town/).hover();
    await shows('友達と町へ行って、');
    await button(/soon went home/).click();
    await has('友達と町へ行って、すぐ帰りました。');
    await button(/Back one/).click();
    await has('友達と町へ行って、');

    // typing along, with kana that isn't converted yet; the arrow belongs to the input method then
    await shows('本を買いました。');
    await sheet.evaluate((e: HTMLTextAreaElement) => {
      e.value += 'ほん';
      e.dispatchEvent(new InputEvent('input', { isComposing: true, bubbles: true }));
      const way = { key: 'ArrowRight', isComposing: true, bubbles: true };
      e.dispatchEvent(new KeyboardEvent('keydown', way));
    });
    await shows('を買いました。');
    await has('友達と町へ行って、ほん');
    await sheet.evaluate((e: HTMLTextAreaElement) => {
      e.value = '友達と町へ行って、本';
      e.dispatchEvent(new InputEvent('input', { bubbles: true }));
    });
    await sheet.press('End');
    await page.keyboard.type('を買いました。');
    await has('友達と町へ行って、本を買いました。');
    // the piece stayed in the column it stood in, so that is still the depth to go on with
    await shows('友達と町へ行って、');

    // something of one's own: the choices follow it, and a slip is offered, not changed
    await page.keyboard.type('友達を会いました。');
    await page.getByText(/Did you mean/).waitFor();
    await has('友達と町へ行って、本を買いました。友達を会いました。');
    await shot('06-mend');
    await button(/Did you mean/).click();
    await has('友達と町へ行って、本を買いました。友達に会いました。');
    expect((await book()).pages.at(-1)?.mends).toMatchObject([{ point: 'ni-person' }]);

    // others, and another question
    await button(/Other choices/).click();
    await shows('寝ました。');
    await button(/Another question/).click();
    await page.getByText('どこで会いましたか。').waitFor();
    expect(asked.at(-1)).toMatchObject({ kind: 'lead', question: null });
    await page.keyboard.press('Escape');
    await expect.poll(() => grey.count()).toBe(0);

    // nobody answers: there are still words to go on with, and the page can be written on
    silent = true;
    await button(/Another question/).click();
    await page.getByText(/No answer right now/).waitFor();
    expect(await page.locator('.levels .choice').count()).toBeGreaterThan(0);
    silent = false;
    expect(await sheet.getAttribute('data-same')).toBe('yes');
    await page.getByRole('radio', { name: /On my own/ }).click();
    await sheet.fill('');
    expect(errors).toEqual([]);
  }, 60_000);

  it('goes through ten invented sessions, one after another', async () => {
    // 1. a slip, mended by the learner's own hand
    await write(PAGES['right']!.text);
    await together();
    await shot('02-looking');
    await page.getByLabel('Your own version').fill('面白かったです');
    await button(/Check mine/).click();
    await page.getByText('You had it.').waitFor();
    // and once more as a whole, with the mended words covered
    await button(/without looking/).click();
    expect(await page.locator('.slip').textContent()).not.toContain('面白かったです');
    await page.getByLabel('The whole line once more').fill('映画はとても面白かったです');
    await button(/Check mine/).click();
    await page.getByText('Every letter right.').waitFor();
    await button(/That was all/).click();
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
    expect(await page.locator('.now').textContent()).toBe('カフェでコーヒーを飲みました。');
    await enough();
    await onward();

    // 4. five slips: three together, the other two only if wanted
    await write(PAGES['many']!.text);
    await together();
    await page.locator('.mark').first().waitFor();
    expect(await page.locator('.mark').count()).toBe(3);
    for (let n = 0; n < 3; n += 1) {
      await button(/Show me/).click();
      if (n < 2) await button(/Mend it, and on to the next one/).click();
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
    expect(await page.locator('.printed').first().textContent()).toBe(
      '駅でレシートと傘をなくしました。',
    );
    await onward();

    // 6. nobody answers: the page stays as it is and can be sent again
    silent = true;
    await write(PAGES['silent']!.text);
    await together();
    await page.getByText(/Your page is safe here/).waitFor();
    expect(await page.locator('#page').inputValue()).toBe(PAGES['silent']!.text);
    await page.getByRole('radio', { name: /Lead me/ }).click();
    await page.locator('.trunk .ask').waitFor();
    silent = false;
    await together();
    await enough();
    await onward();

    // 7. led: a sentence of one's own, and the next question goes on from it
    await write(PAGES['led']!.text);
    await button(/Another question/).click();
    await page.getByText('どこで会いましたか。').waitFor();
    expect(asked.at(-1)).toMatchObject({ kind: 'lead', page: PAGES['led']!.text });
    expect(await page.locator('#page').inputValue()).toBe(PAGES['led']!.text);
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
    await button(/Check mine/).click();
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
    expect(await page.locator('.place small').textContent()).toMatch(
      /^Hiratsuka · [A-Z][a-z]+day \d{1,2} [A-Z][a-z]+$/,
    );
    await page.getByText('Your page, put right').waitFor();
    expect(await page.locator('.printed mark').allTextContents()).toEqual(['カフェで']);
    await button(/Back to today/).click();
    await onward();
    expect(await page.locator('#page').inputValue()).toBe('');
  }, 30_000);

  it('brings a point back the next day, first in the learner’s own line, then in another', async () => {
    await context.clock.setSystemTime(Date.now() + 86_400_000);
    await page.reload();
    await page.getByText('A line of yours from last time').waitFor();
    expect(await page.locator('.tree').count()).toBe(0);
    expect(await page.locator('.drill .line').textContent()).toBe('映画はとても面白。');
    await shot('08-back');
    // wrong once: the rule and a second try; the answer isn't given away yet
    await page.locator('.hole').fill('いでした');
    await button(/Check mine/).click();
    await page.getByText(/Not quite/).waitFor();
    await page.locator('.hole').fill('かったです');
    await button(/Check mine/).click();
    await page.getByText('That’s it.').waitFor();
    await button(/Another one/).click();
    await page.getByText(/One thing is off/).waitFor();
    await page.locator('.drill textarea').fill('旅行は楽しかったです。');
    await button(/Check mine/).click();
    await page.getByText('That’s it.').waitFor();
    await button(/On to today’s page/).click();
    expect(await page.locator('.drill').count()).toBe(0);
    const met = (await book()).notes.filter((n) => n.kind === 'encounter').slice(-2);
    expect(met).toMatchObject([
      { on: 'pattern:i-adjective', as: 'gap', help: 'hint', right: true },
      { on: 'pattern:i-adjective', as: 'mend', help: 'none', right: true },
    ]);
  }, 60_000);

  it('lets the grey fade from day to day, and keeps the two halves apart', async () => {
    const sheet = page.locator('#page');
    const grey = page.locator('.ghost b');
    const line = () => page.locator('.how').textContent();
    const tomorrow = async (): Promise<void> => {
      await expect.poll(() => page.locator('.morrow').textContent()).toMatch(/「.+」/u);
      const now = await page.evaluate(() => Date.now());
      await context.clock.setSystemTime(now + 86_400_000);
      await onward();
      if (await page.locator('.drill').count()) await button(/Not today|today’s page/).click();
    };
    const shows = (text: string) => expect.poll(() => grey.allTextContents()).toEqual([text]);
    const went = page.locator('.levels > div:nth-child(2) .choice').first();
    await page.getByRole('radio', { name: /Lead me/ }).click();

    // a click, and the page may end there
    await button(/went to town/).click();
    await expect.poll(() => sheet.inputValue()).toBe('友達と町へ行って、');
    await stop();
    expect(await line()).toContain('今日は一つ借りました。');
    await shot('09-end');
    await tomorrow();

    // the next day the question that grew out of it, and the piece with its gaps, before any answer
    await page.locator('.trunk .ask').getByText('町で何を見ましたか。').waitFor();
    await expect.poll(() => went.locator('.piece').textContent()).toContain('＿');
    expect(await went.locator('.piece').textContent()).toBe('友達ともだち＿町まち＿行いって、');
    await sheet.focus();
    await shows('友達＿町＿行って、');
    await shot('10-gaps');
    await page.keyboard.type('友達');
    await shows('＿町＿行って、');
    await page.keyboard.type('と町へ行って、本を買いました。');
    await stop();
    expect((await book()).notes.at(-1)).toMatchObject({
      ...{ kind: 'written', half: 'led', way: 'along' },
      pieces: [
        { way: 'along', less: 1 },
        { way: 'along', less: 0 },
      ],
    });
    await tomorrow();

    // then only the English; the arrow still gives all of it
    await went.waitFor();
    await expect.poll(() => went.textContent()).toBe('I went to town with a friend and');
    await went.hover();
    await expect.poll(() => page.locator('.ghost i').textContent()).toContain('went to town');
    await shot('11-english');
    await sheet.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => sheet.inputValue()).toBe('友達と町へ行って、');
    expect((await book()).pages.at(-1)?.pieces).toMatchObject([{ way: 'arrow', less: 2 }]);

    // the other half: nothing on it but the sheet, and what is written there is noted as such
    await page.getByRole('radio', { name: /On my own/ }).click();
    const before = asked.length;
    expect(await page.locator('.tree, .ghost, .mend').count()).toBe(0);
    await sheet.press('End');
    await page.keyboard.type('帰りました。雨を降りました。');
    await shot('12-alone');
    await page.waitForTimeout(1200);
    expect(asked.length).toBe(before);
    await stop();
    expect((await book()).notes.slice(-2)).toMatchObject([
      { half: 'led', way: 'arrow' },
      { half: 'alone', way: 'own', pieces: [] },
    ]);
    // the rest of the borrowed sentence, and the sentence after it
    expect(await line()).toContain('今日は一つ借りて、二つは自分で。');
    await tomorrow();

    // written out from its English, it comes back with nothing but what it's for
    await page.getByRole('radio', { name: /Lead me/ }).click();
    await went.waitFor();
    await sheet.focus();
    await page.keyboard.type('友達と町へ行って、');
    await stop();
    await tomorrow();
    const empty = page.locator('.levels .choice', { hasText: 'an outing, and with whom' });
    await empty.waitFor();
    expect(await empty.textContent()).toBe('an outing, and with whom');
    await shot('13-cue');
    // one touch brings the English back where it stands and takes nothing, the next one takes all
    const stands = await empty.boundingBox();
    await empty.click();
    const back = page.locator('.levels .choice', { hasText: 'I went to town with a friend and' });
    await back.waitFor();
    expect(await back.boundingBox()).toEqual(stands);
    expect(await sheet.inputValue()).toBe('');
    await expect.poll(() => page.locator('.ghost i').textContent()).toContain('went to town');
    await back.click();
    await expect.poll(() => sheet.inputValue()).toBe('友達と町へ行って、');
    expect((await book()).pages.at(-1)?.pieces).toMatchObject([{ way: 'click', less: 2 }]);
    await stop();
    await tomorrow();
    expect(errors).toEqual([]);
  }, 60_000);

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
      await page.locator('#page').evaluate((a: HTMLTextAreaElement) => {
        a.dispatchEvent(new CompositionEvent('compositionstart'));
        a.value += 'さんぽ';
        a.dispatchEvent(new InputEvent('input', { isComposing: true, bubbles: true }));
      });
    await context.close();
    await launch();
    expect(await page.locator('#page').inputValue()).toBe('今日はさんぽ');
  }, 60_000);

  it('lets only one window write', async () => {
    const second = await context.newPage();
    await second.goto(origin);
    await second.getByText(/open in another window/).waitFor();
    expect(await second.locator('textarea').count()).toBe(0);
    await second.close();
  }, 30_000);

  async function seedBook(rawBook: unknown): Promise<void> {
    const tag = `seed-${Math.random()}`;
    await page.addInitScript(
      ([k, raw, t]) => {
        if (sessionStorage.getItem(t as string) !== '1') {
          localStorage.setItem(k as string, raw as string);
          sessionStorage.setItem(t as string, '1');
        }
      },
      [KEY, JSON.stringify(rawBook), tag],
    );
  }

  it('advises from the book, and teaches a small lesson or leaves it', async () => {
    const browserNow = await page.evaluate(() => Date.now());
    const day = dayOf(new Date(browserNow));
    const when = { at: browserNow, day };
    let b = emptyBook();
    const ids: string[] = [];
    for (let i = 1; i <= 3; i += 1) {
      const id = `coach-${engine}-${i}`;
      ids.push(id);
      const o = open(b, new Date(`${day}T09:00:0${i}Z`), id);
      const text =
        i === 3
          ? '雨なので出かけました。駅のカフェに入りました。'
          : `雨なので、${i}日目を過ごしました。`;
      const putText = i === 3 ? 'ので' : 'ので';
      const pageSeed: JournalPage = signed({
        ...o.page,
        day,
        text,
        pieces: [
          {
            ja: 'ので',
            parts: [],
            en: 'so',
            level: 1,
            put: putText,
            way: 'click',
            less: 0,
            open: null,
            points: ['link-sentences'],
            cue: null,
          },
        ],
        halves: [{ text, half: 'led' }],
      });
      const closed: JournalPage =
        i === 3
          ? {
              ...pageSeed,
              step: 'done',
              looks: [
                {
                  quote: 'カフェに',
                  better: 'カフェで',
                  hint: 'どこ？',
                  hintEn: 'Where?',
                  why: 'で marks an action place.',
                  point: 'ni-de-place',
                  at: text.indexOf('カフェに'),
                  tries: [],
                  shown: true,
                  also: null,
                  again: null,
                  stands: false,
                },
              ],
            }
          : { ...pageSeed, step: 'done' };
      b = noteWritten(put(o.book, closed), closed, when);
    }
    const last = b.pages.at(-1)!;
    await seedBook(b);
    await page.reload();
    await page.locator('.coach .advice').waitFor();
    expect(await page.locator('.coach .advice').textContent()).toContain('ので');
    expect(await page.locator('.coach .advice').textContent()).toContain('three');

    const originalText = (await book()).pages.find((p) => p.id === last.id)!.text;

    // the three-minute lesson from the writer's own sentences
    await page.getByRole('button', { name: /Three minutes now/ }).click();
    await page.locator('.pair-lines p').first().waitFor();
    expect(await page.locator('.pair-lines p').count()).toBe(2);
    await page.getByRole('button', { name: /^Next$|次へ/ }).click();
    await page.getByText('How does it go on?').waitFor();
    await page.locator('.lesson-card .foot button').first().click();
    if (await page.getByText('Once more.').isVisible())
      await page.locator('.lesson-card .foot button').nth(1).click();
    await page.getByLabel('Finish this line alone').waitFor();
    await page.getByLabel('Finish this line alone').fill('ので、一人で書きました。');
    await page.getByRole('button', { name: /I wrote it/ }).click();
    await page.locator('.own-lines .own-line').waitFor();
    const afterLesson = await book();
    const lp = afterLesson.pages.find((p) => p.id === last.id)!;
    expect(lp.text).toBe(originalText);
    expect(lp.ownLines?.length).toBeGreaterThanOrEqual(1);
    expect(afterLesson.notes.some((n) => n.kind === 'offer' && n.event === 'alone')).toBe(true);
    await page.getByRole('button', { name: /^Close$|とじる/ }).click();
    expect(await page.getByRole('button', { name: /Three minutes now/ }).count()).toBe(0);
    expect(afterLesson.notes.some((n) => n.kind === 'offer' && n.event === 'taken')).toBe(true);
  }, 60_000);

  it('keeps Not now across a restart', async () => {
    // fresh book on today's page with borrowed pieces and one advice
    const browserNow = await page.evaluate(() => Date.now());
    const day = dayOf(new Date(browserNow));
    let b = emptyBook();
    for (let i = 1; i <= 3; i += 1) {
      const id = `off-${engine}-${i}`;
      const o = open(b, new Date(`${day}T10:00:0${i}Z`), id);
      const text = '雪なので歩きました。';
      const seed: JournalPage = signed({
        ...o.page,
        id,
        day,
        step: 'done',
        text,
        pieces: [
          {
            ja: 'ので',
            parts: [],
            en: 'so',
            level: 1,
            put: 'ので',
            way: 'click',
            less: 0,
            open: null,
            points: [],
            cue: null,
          },
        ],
      });
      b = noteWritten(put(o.book, seed), seed, { at: browserNow, day });
    }
    await seedBook(b);
    await page.reload();
    await page.getByRole('button', { name: /Not now/ }).waitFor();
    await page.getByRole('button', { name: /Not now/ }).click();
    expect(await page.getByRole('button', { name: /Three minutes now/ }).count()).toBe(0);
    await page.reload();
    await page.locator('.coach .advice').waitFor();
    expect(await page.getByRole('button', { name: /Three minutes now/ }).count()).toBe(0);

    // with no helper, the advice still stands from the book alone
    await page.goto(`${origin}nohelper`);
    await page.locator('.coach .advice').waitFor();
    expect(await page.getByRole('button', { name: /Three minutes now/ }).count()).toBe(0);
    await page.goto(origin);
    await page.locator('#sheet > *').first().waitFor();
  }, 60_000);

  it('ran without a fault in the page', () => {
    expect(errors).toEqual([]);
  });
});
