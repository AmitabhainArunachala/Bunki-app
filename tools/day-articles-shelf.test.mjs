/* global Response, URL, Buffer, fetch */
/**
 * The articles of a day beside the sealed shelf (modules/day-articles.mjs, services/day-articles/node.mjs). The two
 * promises of the slice come first: with no day folder the shelf is as it was, and a folder that is unreadable or half
 * finished is left out while the shelf still opens. Every article here is made up.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { startStaticHost } from '../prototypes/bunki-desktop/lib/static-host.cjs';
import {
  createDayHost,
  dayVoice,
  readDays,
  sha256,
  DAY_KIND,
  DAY_LIST,
} from '../services/day-articles/node.mjs';
import { createNodeVoice } from '../services/voice/node.mjs';
import { VOICE_MODEL, voiceForSeed } from '../services/voice/speak.mjs';
import { corridorDeclarations } from './corridor-declarations.mjs';

const TEXT = '紙の町に、小さな橋がある。\n橋は動かない。';
const TOKENS = [
  '紙',
  'の',
  '町',
  'に',
  '、',
  '小さな',
  '橋',
  'が',
  'ある',
  '。',
  '橋',
  'は',
  '動か',
  'ない',
  '。',
];
const SAID = '橋は動かない。';
const QUIET = '紙の町に、小さな橋がある。';

const credit = {
  source: 'bunki-original-reading-catalog',
  pool: 'original',
  licence: 'Bunki original',
  attribution: 'Made up for a test.',
  url: '',
};
const row = (id, extra = {}) => ({
  id,
  file: `${id}.json`,
  title: `${id} の橋`,
  titleEn: `The bridge of ${id}`,
  ...credit,
  date: '2026-01-05',
  chars: TEXT.length,
  grading: { band: 'n3' },
  readingFacets: { jlpt: 'N3' },
  day: {
    sources: [['紙の町', 'Made-up Gazette', 'https://example.org/bridge']],
    silent: [QUIET],
    pictures: [],
  },
  ...extra,
});
const body = (one) => ({
  ...one,
  day: undefined,
  text: TEXT,
  tokens: TOKENS.map((s) => ({ s })),
  paras: [0, 10],
});

let dir;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'day-articles-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllGlobals();
  vi.resetModules();
});

const clip = async (line, id) =>
  sha256(JSON.stringify([line, await voiceForSeed(`article:${id}`), VOICE_MODEL]));

/** A whole made-up day on disk; `spoil` changes the folder afterwards. */
async function layDay(day, ids, spoil = () => {}) {
  const root = join(dir, day);
  for (const part of ['en', 'pictures', 'voices']) mkdirSync(join(root, part), { recursive: true });
  const files = {};
  const put = (path, bytes) => {
    writeFileSync(join(root, path), bytes);
    files[path] = sha256(Buffer.from(bytes));
  };
  const articles = [];
  for (const id of ids) {
    const pic = { src: `pictures/${id}.webp`, alt: 'a paper bridge', w: 4, h: 3 };
    const one = row(id, { picture: pic });
    articles.push(one);
    put(one.file, JSON.stringify(body(one)));
    put(`en/${one.file}`, JSON.stringify({ id, rows: [[0, 10, 'There is a small bridge.']] }));
    put(pic.src, 'not really a picture');
    put(`voices/${await clip(SAID, id)}.mp3`, `the voice of ${id}`);
  }
  const words = [['91000001', '紙橋', 'かみばし', 'n', '', 'paper bridge', '', '', ['紙|橋']]];
  writeFileSync(
    join(root, 'day.json'),
    JSON.stringify({ schemaVersion: 1, kind: DAY_KIND, day, articles, words, ways: [], files }),
  );
  spoil(root);
}

/** The app's own host with the days of the folder, as scripts/serve-corridor-dev.mjs puts them together. */
async function openHost() {
  const site = join(dir, 'site');
  mkdirSync(join(site, 'api'), { recursive: true });
  writeFileSync(join(site, 'index.html'), 'the sealed build');
  const found = await readDays(dir);
  const voice = createNodeVoice({ cacheDir: join(dir, 'clips'), ...dayVoice(found) });
  const host = await startStaticHost({
    site,
    port: 0,
    voice: found.days.length
      ? createDayHost({ dir, days: found.days, voice, now: () => new Date('2026-01-05T08:00:00Z') })
      : voice,
  });
  return { ...host, found };
}

/** The page: its own globals, the requests it made, and a cache that outlives a visit. */
function openPage(origin, answer = fetch) {
  const asked = [];
  const stores = new Map();
  const caches = {
    has: async (name) => stores.has(name),
    delete: async (name) => stores.delete(name),
    open: async (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        put: async (address, response) => void store.set(address, await response.text()),
        match: async (address) =>
          store.has(address) ? new Response(store.get(address)) : undefined,
      };
    },
  };
  const page = { online: true };
  vi.stubGlobal('window', {});
  vi.stubGlobal('location', { protocol: 'http:' });
  vi.stubGlobal('document', { baseURI: `${origin}/` });
  vi.stubGlobal('caches', caches);
  vi.stubGlobal('fetch', async (address, options) => {
    asked.push(new URL(address).pathname);
    if (!page.online) throw new TypeError('offline');
    return answer(address, options);
  });
  return Object.assign(page, { asked, stores });
}
const visit = async () => {
  vi.resetModules();
  return import('../prototypes/corridor/modules/day-articles.mjs');
};
const SHELF = [
  { id: 'shelf-one', file: 'shelf-one.json' },
  { id: 'shelf-two', file: 'shelf-two.json' },
];
const shelf = () => ({ passages: SHELF.map((p) => ({ ...p })) });

describe('host discovery when the network indicator is off', () => {
  it.each([
    ['http://127.0.0.1:4321', false, true],
    ['http://localhost:4321', false, true],
    ['http://[::1]:4321', false, true],
    ['https://example.org', false, false],
    ['https://localhost.example.org', false, false],
    ['https://example.org', true, true],
  ])('shares the route at %s when onLine is %s', async (origin, onLine, reachable) => {
    const item = row('bridge');
    const day = { day: '2026-01-05', articles: [item], words: [], ways: [] };
    const list = { schemaVersion: 1, kind: DAY_KIND, days: [day] };
    const path = '/api/day-articles/2026-01-05/bridge.json';
    const replies = new Map([
      [
        '/api/voice-route.json',
        { voice: true, recordings: 'api/recordings/index.json', dayArticles: DAY_LIST },
      ],
      [
        '/api/recordings/index.json',
        { schemaVersion: 1, edition: 'bridge', model: 'test', voices: ['reader'], rows: '' },
      ],
      ['/' + DAY_LIST, list],
      [path, { text: TEXT }],
    ]);
    const page = openPage(origin, async (address) =>
      Response.json(replies.get(new URL(address).pathname)),
    );
    vi.stubGlobal('location', new URL(origin));
    vi.stubGlobal('navigator', { onLine });
    if (!reachable) {
      page.stores.set(
        'bunki-day-articles',
        new Map([
          [origin + '/' + DAY_LIST, JSON.stringify(list)],
          [origin + path, JSON.stringify({ text: 'kept' })],
        ]),
      );
    }
    const { installDayArticles } = await visit();
    const { appVoiceEndpoint } = await import('../prototypes/corridor/modules/voice-client.mjs');
    const voice = appVoiceEndpoint();
    const D = shelf();
    await Promise.all([installDayArticles(D), voice.recordings.ready()]);
    expect(await voice.available()).toBe(reachable);
    expect(voice.recordings.edition).toBe(reachable ? 'bridge' : null);
    const article = D.passages.find((p) => p.id === item.id);
    expect(await article.dayBody()).toEqual({ text: reachable ? TEXT : 'kept' });
    expect(page.asked.sort()).toEqual(reachable ? [...replies.keys()].sort() : []);
  });
});

it('keeps the last shelf without starting another request when route discovery is retired', async () => {
  const origin = 'https://example.org';
  const day = { day: '2026-01-05', articles: [row('bridge')], words: [], ways: [] };
  const list = JSON.stringify({ schemaVersion: 1, kind: DAY_KIND, days: [day] });
  const page = openPage(origin, async (address) => {
    if (new URL(address).pathname === '/api/voice-route.json') {
      throw Object.assign(new Error('retired'), { name: 'AbortError' });
    }
    return Response.json({ schemaVersion: 1, kind: DAY_KIND, days: [] });
  });
  const saved = new Map([[origin + '/' + DAY_LIST, list]]);
  page.stores.set('bunki-day-articles', saved);
  const { dayArticles } = await visit();
  const days = await dayArticles();
  expect(page.asked).toEqual(['/api/voice-route.json']);
  expect(saved.get(origin + '/' + DAY_LIST)).toBe(list);
  expect(days).toEqual([day]);
});

describe('a host with no day folder', () => {
  it('leaves the shelf exactly as it was and is asked for nothing more', async () => {
    const host = await openHost();
    try {
      const page = openPage(host.origin);
      const { installDayArticles, dayArticles, dayArticleFoot, neverHeard } = await visit();
      const D = shelf();
      const before = D.passages;
      await installDayArticles(D);
      expect(D.passages).toBe(before);
      expect(D).toEqual({ passages: SHELF });
      expect(await dayArticles()).toEqual([]);
      expect(page.asked).toEqual(['/api/voice-route.json']);
      expect(page.stores.size).toBe(0);
      expect(dayArticleFoot(D.passages[0], {})).toEqual([]);
      expect(neverHeard(QUIET, (line) => line)).toBe(false);
      const said = await (await fetch(`${host.origin}/api/voice-route.json`)).json();
      expect(Object.hasOwn(said, 'dayArticles')).toBe(false);
    } finally {
      await host.close();
    }
  });

  it('is the same with an answer that names nothing, one that is broken, none at all, and the single file', async () => {
    const answers = [
      async () => Response.json({ schemaVersion: 1, voice: false }),
      async () => new Response('<!doctype html>'),
      async () => new Response('', { status: 404 }),
      async () => {
        throw new TypeError('offline');
      },
    ];
    for (const answer of answers) {
      const page = openPage('http://127.0.0.1:1', answer);
      const D = shelf();
      await (await visit()).installDayArticles(D);
      expect(D).toEqual({ passages: SHELF });
      expect(page.asked).toEqual(['/api/voice-route.json']);
    }
    const page = openPage('http://127.0.0.1:1');
    globalThis.window.__CORRIDOR_BUNDLE__ = {};
    const D = shelf();
    await (await visit()).installDayArticles(D);
    expect(D).toEqual({ passages: SHELF });
    expect(page.asked).toEqual([]);
  });

  it('takes back what was kept of the days when the host has none any more', async () => {
    const page = openPage('http://127.0.0.1:1', async () => Response.json({ voice: true }));
    page.stores.set('bunki-day-articles', new Map([[`http://127.0.0.1:1/${DAY_LIST}`, '{}']]));
    const D = shelf();
    await (await visit()).installDayArticles(D);
    expect(D).toEqual({ passages: SHELF });
    expect(page.stores.has('bunki-day-articles')).toBe(false);
  });
});

describe('a day that is unreadable or half finished', () => {
  it('is left out by the host, which says why, and the whole day beside it still opens', async () => {
    await layDay('2026-01-05', ['whole']);
    await layDay('2026-01-06', ['half'], (root) => rmSync(join(root, 'day.json')));
    await layDay('2026-01-07', ['cut'], (root) =>
      writeFileSync(join(root, 'day.json'), '{"schemaVersion":1,'),
    );
    await layDay('2026-01-08', ['gone'], (root) => rmSync(join(root, 'en/gone.json')));
    await layDay('2026-01-09', ['changed'], (root) =>
      writeFileSync(join(root, 'changed.json'), '{}'),
    );
    await layDay('2026-01-10', ['unnamed'], (root) => {
      const sheet = JSON.parse(readFileSync(join(root, 'day.json'), 'utf8'));
      delete sheet.files['pictures/unnamed.webp'];
      writeFileSync(join(root, 'day.json'), JSON.stringify(sheet));
    });
    const host = await openHost();
    try {
      expect(host.found.leftOut).toEqual([
        { day: '2026-01-10', why: 'pictures/unnamed.webp is not among its files' },
        { day: '2026-01-09', why: 'changed.json is not the file the day names' },
        { day: '2026-01-08', why: 'en/gone.json is missing' },
        { day: '2026-01-07', why: 'its day.json cannot be read' },
        { day: '2026-01-06', why: 'not finished: it has no day.json' },
      ]);
      openPage(host.origin);
      const D = shelf();
      await (await visit()).installDayArticles(D);
      expect(D.passages.map((p) => p.id)).toEqual(['shelf-one', 'shelf-two', 'whole']);
      for (const path of ['2026-01-06/half.json', '2026-01-09/changed.json'])
        expect((await fetch(`${host.origin}/api/day-articles/${path}`)).status).toBe(404);
    } finally {
      await host.close();
    }
  });

  it('is left out by the page too, whatever a host hands it', async () => {
    const good = { day: '2026-01-05', articles: [row('good')], words: [], ways: [] };
    const spoiled = [
      null,
      { ...good, day: 'today' },
      { ...good, articles: [] },
      { ...good, articles: [row('a'), { ...row('b'), title: '' }] },
      { ...good, articles: [row('c', { file: '../c.json' })] },
      { ...good, articles: [row('d', { day: undefined })] },
      { ...good, articles: [row('e', { day: { sources: [['x', 'y', 'javascript:1']] } })] },
      {
        ...good,
        articles: [row('f')],
        words: [['90000001', '橋', 'はし', 'n', '', 'bridge']],
        ways: [['a']],
      },
      // fields of another kind than they should be hide their own day only
      { ...good, articles: [row('g', { day: { ...row('g').day, silent: QUIET } })] },
      { ...good, articles: [row('h', { day: { ...row('h').day, pictures: {} } })] },
      { ...good, articles: [row('i')], words: {} },
      { ...good, articles: [row('j')], ways: 'none' },
    ];
    const lists = [...spoiled.map((one) => [one, good]), 'no list', null];
    for (const days of lists) {
      openPage('http://127.0.0.1:1', async (address) =>
        Response.json(
          address.endsWith('voice-route.json')
            ? { dayArticles: DAY_LIST }
            : { schemaVersion: 1, kind: DAY_KIND, days },
        ),
      );
      const D = shelf();
      await (await visit()).installDayArticles(D);
      expect(D.passages.map((p) => p.id)).toEqual(
        Array.isArray(days) ? ['shelf-one', 'shelf-two', 'good'] : ['shelf-one', 'shelf-two'],
      );
    }
  });
});

it('sets loading and responsive sizes before the shelf can start a picture request', () => {
  const render = new Function(
    'window',
    'el',
    corridorDeclarations('modules/worlds.mjs', [
      'storyPictureSource',
      'storyHeroKanji',
      'storyPicture',
    ]) + '\nreturn storyPicture;',
  );
  for (const eager of [false, true]) {
    for (const day of [false, true]) {
      const src = day
        ? '../api/day-articles/2026-01-05/pictures/bridge.webp'
        : 'articles/pictures/bridge.webp';
      const picture = { src, w: 800, h: 600 };
      if (!day)
        Object.assign(picture, { srcSmall: 'articles/pictures/bridge-small.webp', wSmall: 400 });
      const requests = [];
      const img = {
        addEventListener(event) {
          if (event === 'error') this.fallback = true;
        },
        set srcset(value) {
          this.candidates = value;
          requests.push(['srcset', this.loading, this.sizes, this.fallback]);
        },
        set src(value) {
          requests.push(['src', this.loading, this.candidates, this.fallback, value]);
        },
      };
      const storyPicture = render({}, (tag) => (tag === 'img' ? img : { append() {} }));
      storyPicture({ picture }, { eager });
      const loading = eager ? 'eager' : 'lazy';
      const candidates = day
        ? undefined
        : 'data/articles/pictures/bridge-small.webp 400w, data/articles/pictures/bridge.webp 800w';
      const expected = [['src', loading, candidates, true, 'data/' + src]];
      if (!day) expected.unshift(['srcset', loading, '(max-width: 520px) 100vw, 50vw', true]);
      expect(requests).toEqual(expected);
      expect([img.alt, img.width, img.height, img.decoding]).toEqual(['', 800, 600, 'async']);
    }
  }
});

it('keeps the shelf controls still when a missing thumbnail has no key kanji', () => {
  const render = new Function(
    'window',
    'el',
    corridorDeclarations('modules/worlds.mjs', [
      'storyPictureSource',
      'storyHeroKanji',
      'storyPicture',
    ]) + '\nreturn storyPicture;',
  );
  let before = 0;
  let after = 0;
  for (const height of [96, 121.75, 109.5]) {
    let removed = false;
    const row = { style: {}, getBoundingClientRect: () => ({ height: removed ? 86 : height }) };
    const frame = {
      append() {},
      closest: (selector) => (selector === '.shelf-row' ? row : null),
      remove() {
        removed = true;
      },
    };
    const img = {
      addEventListener(event, fn) {
        if (event === 'error') this.fail = fn;
      },
    };
    const picture = render({}, (tag) => (tag === 'img' ? img : frame));
    picture(
      { picture: { src: 'articles/pictures/bridge.webp' } },
      { cls: 'story-picture shelf-row-thumb' },
    );
    before += row.getBoundingClientRect().height;
    img.fail();
    expect(removed).toBe(true);
    after += Math.max(row.getBoundingClientRect().height, parseFloat(row.style.minBlockSize) || 0);
  }
  expect(after).toBe(before);
});

describe('a whole day', () => {
  it('stands on the shelf, opens through the reader’s own loader, and opens again without a connection', async () => {
    await layDay('2026-01-05', ['bridge', 'shelf-two']);
    const host = await openHost();
    const page = openPage(host.origin);
    const D = shelf();
    await (await visit()).installDayArticles(D);
    // what the shelf has already stays the shelf's
    expect(D.passages.map((p) => p.id)).toEqual(['shelf-one', 'shelf-two', 'bridge']);
    const p = D.passages[2];
    expect(p.picture.src).toBe('../api/day-articles/2026-01-05/pictures/bridge.webp');
    const load = corridorDeclarations('corridor.js', ['ensureArticleEnglish', 'bundledArticle']);
    const { ensureArticleEnglish, bundledArticle } = new Function(
      'window',
      'fetch',
      `${load}\nreturn { ensureArticleEnglish, bundledArticle };`,
    )(globalThis.window, globalThis.fetch);
    expect((await bundledArticle(p)).text).toBe(TEXT);
    expect(await ensureArticleEnglish(p)).toEqual([[0, 10, 'There is a small bridge.']]);
    await host.close();

    page.online = false;
    const later = shelf();
    await (await visit()).installDayArticles(later);
    expect(later.passages.map((one) => one.id)).toEqual(['shelf-one', 'shelf-two', 'bridge']);
    expect((await bundledArticle(later.passages[2])).text).toBe(TEXT);
  });

  it('plays its own clips, and a line with no clip has no button', async () => {
    await layDay('2026-01-05', ['bridge']);
    const host = await openHost();
    try {
      openPage(host.origin);
      const { installDayArticles, neverHeard } = await visit();
      await installDayArticles(shelf());
      expect(neverHeard(` ${QUIET}`, (line) => line.trim())).toBe(true);
      expect(neverHeard(SAID, (line) => line)).toBe(false);
      const said = await (await fetch(`${host.origin}/api/voice-route.json`)).json();
      expect(said.dayArticles).toBe(DAY_LIST);
      expect(said.kept).toBe((await clip(SAID, 'bridge')).slice(0, 8));
      const layer = readFileSync(
        new URL('../prototypes/corridor/modules/voice-layer.mjs', import.meta.url),
        'utf8',
      );
      expect(layer).toContain('plan.sentences.some((one) => neverHeard(one.text, spokenText))');
      expect(layer).toContain(
        'articleSentences(p).filter((one) => !neverHeard(one.text, spokenText));',
      );
      expect(layer.match(/\barticleSentences\(p\)/gu)).toHaveLength(2);
    } finally {
      await host.close();
    }
  });

  it('brings its words into the dictionary’s own list, in rising order, and refuses a number with two words', async () => {
    vi.resetModules();
    const words = await import('../prototypes/corridor/modules/article-words.mjs');
    const before = words.articleWordRows().length;
    words.addDayWords(
      [['91000002', '紙船', 'かみぶね', 'n', '', 'paper boat', '', '', ['紙|船']]],
      [],
    );
    words.addDayWords(
      [
        ['91000001', '紙橋', 'かみばし', 'n', '', 'paper bridge', '', '', ['紙|橋']],
        ['91000002', '紙船', 'かみぶね', 'n', '', 'paper boat', '', '', ['紙|船']],
      ],
      [['小橋=おばし', '小橋', 'こばし', '1000000']],
    );
    const numbers = words.articleWordRows().map((one) => Number(one[0]));
    expect(numbers).toHaveLength(before + 2);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    const near = { passage: 'x', at: (k) => ({ '-1': { s: '紙' }, 1: { s: '橋' } })[k] };
    expect(words.articleWordAt({ s: '紙' }, near)?.b).toBe('紙橋');
    expect(words.addArticleWordDetails(new Map()).get('91000002')[1][0][0]).toBe('紙船');
    expect(() =>
      words.addDayWords([['90000001', '橋', 'はし', 'n', '', 'bridge']], [['a']]),
    ).toThrow();
    const other = (id, word) => [id, word, 'べつ', 'n', '', 'something else', '', ''];
    expect(() => words.addDayWords([other('91000002', '別物')])).toThrow('two words');
    expect(() => words.addDayWords([other('91000003', '別物'), other('91000003', '別人')])).toThrow(
      'two words',
    );
    expect(words.articleWordRows()).toHaveLength(before + 2);
  });

  it('keeps an answer, and nothing else can be read or written there', async () => {
    await layDay('2026-01-05', ['bridge']);
    const host = await openHost();
    const at = `${host.origin}/api/day-articles/`;
    const post = (value, headers = {}) =>
      fetch(`${at}answers`, { method: 'POST', headers, body: JSON.stringify(value) });
    try {
      const sent = await post({ id: 'bridge', kind: 'remark', value: '橋の話をもっと' });
      expect(await sent.json()).toEqual({ kept: true });
      expect(readFileSync(join(dir, 'answers.jsonl'), 'utf8')).toBe(
        '{"at":"2026-01-05T08:00:00.000Z","id":"bridge","kind":"remark","value":"橋の話をもっと"}\n',
      );
      const refused = [
        await post({ id: 'nobody', kind: 'more', value: 'yes' }),
        await post({ id: 'bridge', kind: 'rm', value: 'yes' }),
        await post({ id: 'bridge', kind: 'more', value: 'yes' }, { origin: 'https://example.org' }),
        await post({ id: 'bridge', kind: 'remark', value: 'x'.repeat(30_000) }),
        await fetch(`${at}answers`),
        await fetch(`${at}answers.jsonl`),
        await fetch(`${at}2026-01-05/day.json`),
        await fetch(`${at}2026-01-05/%2e%2e/answers.jsonl`),
      ];
      expect(refused.map((one) => one.status)).toEqual([400, 400, 403, 413, 405, 404, 404, 404]);
      expect(readFileSync(join(dir, 'answers.jsonl'), 'utf8').split('\n')).toHaveLength(2);
      expect((await fetch(`${host.origin}/`)).status).toBe(200);
    } finally {
      await host.close();
    }
  });
});
