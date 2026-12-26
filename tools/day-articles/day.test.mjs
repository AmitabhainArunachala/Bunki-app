/* global fetch */
/**
 * The making of a day's articles (tools/day-articles/). Every article, source and site here is made up; no model, no
 * voice and no site is asked. The cutter is Python (mint.py) and has its own test, corpus/tests/test_day_mint.py; here a
 * small one stands in for it, so that the whole run is tested wherever these tests run.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readDays } from '../../services/day-articles/node.mjs';
import { makeDay } from './day.mjs';
import { publishDay } from './publish.mjs';
import {
  digestOf,
  draftFaults,
  factsFaults,
  readLines,
  reviewFaults,
  robotsSays,
  sharedWording,
  topicOrder,
} from './rules.mjs';
import { spokenLines } from './voices.mjs';

const facts = {
  sources: [
    {
      id: 'a',
      title: '橋の記録',
      who: 'Made-up Gazette',
      url: 'https://gazette.example.org/bridge',
    },
    { id: 'b', title: '町の年表', who: 'Made-up Archive', url: 'https://archive.example.net/town' },
  ],
  claims: [
    { text: '橋は1903年に作られた', from: ['a', 'b'], main: true },
    { text: '長さは12メートル', from: ['a'] },
  ],
};
const draft = {
  by: 'writer-one',
  title: '町の小さな橋',
  titleEn: 'The small bridge in town',
  easyTitle: '小さい橋',
  easyTitleEn: 'A small bridge',
  lines:
    '町の真ん中に、古い橋がある。|In the middle of town there is an old bridge.\n1903年に作られ、長さは12メートルである。|It was built in 1903 and is 12 metres long.\n\n毎朝、多くの人々がこの橋を渡って仕事に向かう。|Every morning many people cross it on their way to work.\n地図には Old Bridge と書いてある。|Maps call it Old Bridge.',
  easyLines:
    '町に古い橋があります。|There is an old bridge in town.\n1903年にできました。|It was made in 1903.\n\n朝、人が橋を歩きます。|In the morning people walk over the bridge.',
};
const PAGE = 'この橋は1903年に町の人々が力を合わせて作り上げたもので、長さは12メートルある。';

describe('the tests that decide', () => {
  it('reads a site’s rules before anything else of it', () => {
    const open = (text, path) => robotsSays(text, path).open;
    expect(open('')).toBe(true);
    expect(open('User-agent: *\nDisallow: /admin/', '/news/1')).toBe(true);
    expect(open('User-agent: *\nDisallow: /news', '/news/1')).toBe(false);
    expect(open('User-agent: *\nDisallow: /\nAllow: /news/', '/news/1')).toBe(true);
    expect(
      open(
        'User-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /\n\nUser-agent: *\nDisallow:',
        '/',
      ),
    ).toBe(false);
    expect(open('User-agent: GPTBot\nDisallow: /\nAllow: /news/', '/news/1')).toBe(false);
    expect(open('User-agent: SomeShop\nDisallow: /', '/')).toBe(true);
    expect(open('User-agent: *\nDisallow: /*.pdf$', '/a.pdf')).toBe(false);
    expect(open('User-agent: *\nDisallow: /*.pdf$', '/a.pdf.html')).toBe(true);
    expect(open('<!doctype html><html>denied')).toBe(false);
  });

  it('wants a source for every claim and two for a main one', () => {
    expect(factsFaults(facts)).toEqual([]);
    expect(factsFaults(facts, (host) => host !== 'gazette.example.org')).toHaveLength(1);
    const spoil = (change) => factsFaults({ ...facts, ...change });
    expect(spoil({ sources: [facts.sources[0]] })).toHaveLength(2);
    expect(spoil({ claims: [{ text: 'x', from: [] }] })).toEqual(['no known source: x']);
    expect(spoil({ claims: [{ text: 'x', from: ['a'], main: true }] })).toHaveLength(1);
    expect(spoil({ claims: [{ text: 'x', from: ['a'], main: true, named: true }] })).toEqual([]);
  });

  it('refuses a number, a quotation or a wording that is not the article’s to have', () => {
    expect(draftFaults(draft, facts, [PAGE])).toEqual([]);
    const spoil = (line, more = {}, pages = [PAGE]) =>
      draftFaults({ ...draft, lines: `${line}|English.` }, { ...facts, ...more }, pages);
    expect(spoil('橋は1904年に作られた。')).toEqual(['the number 1904 stands in no claim']);
    expect(spoil('町の人々が力を合わせて作り上げたもので、長さは短い。')).toHaveLength(1);
    expect(spoil('町長は「この橋は町のみんなの宝物だ」と言った。')).toHaveLength(1);
    const quotes = [{ ja: 'この橋は町のみんなの宝物だ', original: 'a treasure of us all' }];
    expect(
      spoil('町長は「この橋は町のみんなの宝物だ」と言った。', { quotes }, [
        PAGE,
        'It is a treasure of us all.',
      ]),
    ).toEqual([]);
    expect(spoil('町長は「この橋は町のみんなの宝物だ」と言った。', { quotes })).toHaveLength(1);
    expect(draftFaults({ ...draft, easyLines: '英語がない。' }, facts, [])).toHaveLength(1);
    expect(sharedWording(PAGE, [PAGE], { names: [PAGE] })).toEqual([]);
    expect(readLines('一。|One.\n二。|Two.\n\n三。|Three.')).toEqual({
      text: '一。二。\n\n三。',
      lines: ['一。', '二。', '三。'],
      english: ['One.', 'Two.', 'Three.'],
      faults: [],
    });
  });

  it('records each line as the page cuts it: a heading is a line of its own', async () => {
    const tokens = ['橋の話', '橋', 'は', '古い', '。', '長い', '。'].map((s) => ({ s }));
    const lines = await spokenLines([{ id: 'made-up', tokens, paras: [0, 1] }]);
    expect(lines.map(({ say }) => say)).toEqual(['橋の話', '橋は古い。', '長い。']);
  });

  it('records a line with a printed reading both ways: the page leaves out one it knows', async () => {
    const tokens = [
      '古い',
      '霊璽簿',
      '（',
      'れいじぼ',
      '）',
      'を',
      '読む',
      '。',
      '橋',
      '（',
      '木',
      '）',
      '。',
    ];
    const body = { id: 'made-up', tokens: tokens.map((s) => ({ s })), paras: [0] };
    expect((await spokenLines([body])).map(({ say }) => say)).toEqual([
      '古い霊璽簿（れいじぼ）を読む。',
      '橋（木）。',
      '古い霊璽簿を読む。',
    ]);
  });

  it('wants another family’s check with nothing left open', () => {
    expect(reviewFaults({ by: 'reader-two', findings: [] }, draft)).toEqual([]);
    expect(
      reviewFaults({ by: 'reader-two', findings: [{ where: 'a', why: 'b', open: false }] }, draft),
    ).toEqual([]);
    expect(reviewFaults({ by: 'reader-two', findings: [{ where: 'a', why: 'b' }] }, draft)).toEqual(
      ['a: b'],
    );
    expect(reviewFaults({ by: 'writer-one', findings: [] }, draft)).toHaveLength(1);
    expect(reviewFaults({ by: 'reader-two' }, draft)).toHaveLength(1);
    expect(reviewFaults(null, draft)).toHaveLength(1);
    const read = { by: 'reader-two', findings: [], of: digestOf(draft) };
    expect(reviewFaults(read, draft)).toEqual([]);
    expect(reviewFaults(read, { ...draft, title: '別の橋' })).toEqual([
      'the check was of another text',
    ]);
  });

  it('lets the reader’s last answer to an article change the order of the topics', () => {
    const topics = { one: 'rivers', two: 'bridges', three: 'bridges' };
    const answers = [
      { id: 'one', kind: 'more' },
      { id: 'one', kind: 'not' },
      { id: 'two', kind: 'more' },
      { id: 'three', kind: 'remark', value: 'x' },
    ];
    expect(topicOrder(['rivers', 'roads', 'bridges'], answers, (id) => topics[id])).toEqual([
      { topic: 'bridges', more: 1, not: 0, score: 1 },
      { topic: 'roads', more: 0, not: 0, score: 0 },
      { topic: 'rivers', more: 0, not: 1, score: -1 },
    ]);
  });
});

/** Stands in for mint.py, which corpus/tests/test_day_mint.py tests: every sign is a piece, and none is a word. */
const cut = (texts, out) => {
  mkdirSync(join(out, 'en'), { recursive: true });
  return JSON.parse(readFileSync(texts, 'utf8')).articles.map(({ row, text, lines, english }) => {
    const paras = [];
    const tokens = [];
    for (const part of text.split('\n\n')) {
      paras.push(tokens.length);
      tokens.push(...[...part].map((s) => ({ s, b: s, p: '', r: '', f: [{ t: s }], c: false })));
    }
    expect(lines).toHaveLength(english.length);
    const file = `${row.id.replaceAll(':', '-')}.json`;
    writeFileSync(join(out, file), JSON.stringify({ ...row, file, text, tokens, paras }));
    writeFileSync(join(out, 'en', file), JSON.stringify({ id: row.id, rows: [] }));
    const grading = { signals: { jreadability: { score: row.adaptation ? 2 : 1 } } };
    return { ...row, file, chars: text.length, grading, readingFacets: {} };
  });
};

// 1.6 seconds on a Mac, over the usual 5 on a shared runner that draws two browsers beside it
describe('a day from folder to shelf', { timeout: 30_000 }, () => {
  let work;
  let days;
  const put = (path, value) => {
    mkdirSync(join(work, path, '..'), { recursive: true });
    writeFileSync(join(work, path), typeof value === 'string' ? value : JSON.stringify(value));
  };
  /** A model as the runner sees it: a command that takes a question and prints its answer. */
  const model = (name, answer) => {
    put(`${name}.json`, answer);
    put(
      name,
      `#!/bin/sh\ncat > "${join(work, `${name}.asked`)}"\necho "Here it is:"\ncat "${join(work, `${name}.json`)}"\n`,
    );
    return `sh ${join(work, name)} && : ${name}`;
  };
  beforeEach(() => {
    work = mkdtempSync(join(tmpdir(), 'day-making-'));
    days = join(work, 'days');
    mkdirSync(days);
    put('plan.json', {
      day: '2026-01-05',
      topics: ['bridges', 'rivers'],
      articles: [
        { id: 'made-up-bridge', kind: 'own', topic: 'bridges', lane: 'news', level: 'N2' },
        { id: 'made-up-river', kind: 'own', topic: 'rivers', lane: 'news', level: 'N2' },
      ],
    });
    for (const id of ['made-up-bridge', 'made-up-river']) {
      put(`${id}/facts.json`, facts);
      put(`${id}/pages/a.txt`, PAGE);
      put(`${id}/draft.json`, draft);
      put(`${id}/review.json`, { by: 'reader-two', findings: [] });
    }
    for (const host of ['gazette.example.org', 'archive.example.net'])
      put(`robots/${host}.txt`, '');
    vi.stubGlobal('fetch', () => {
      throw new Error('nothing may be asked of the net here');
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    rmSync(work, { recursive: true, force: true });
  });
  const said = [];
  const synthesize = async (text) => {
    said.push(text);
    if (text.includes('毎朝'))
      throw Object.assign(new Error('refused'), { refusesText: true, billed: false });
    return { bytes: new Uint8Array([1, 2, 3]), contentType: 'audio/mpeg' };
  };
  const run = (options = {}) =>
    makeDay(work, { days, cut, most: 1, falKey: 'made-up', synthesize, ...options });

  it('makes a whole day that the host takes, spends nothing it may not, and names the silent line', async () => {
    await expect(run({ most: 0 })).rejects.toThrow('voices: 1 to mend');
    await expect(run({ falKey: null })).rejects.toThrow('voices: 1 to mend');
    expect(said).toEqual([]);
    expect(await readDays(days)).toEqual({ days: [], leftOut: [] });

    const made = await run();
    expect(made.dropped).toEqual([]);
    expect(made.spent).toBeGreaterThan(0);
    const { days: found, leftOut } = await readDays(days);
    expect(leftOut).toEqual([]);
    const { articles, files } = found[0].sheet;
    expect(articles.map((one) => one.id)).toEqual([
      'made-up-bridge',
      'adapt-n3:made-up-bridge',
      'made-up-river',
      'adapt-n3:made-up-river',
    ]);
    expect(articles[0].day.silent).toEqual(['毎朝、多くの人々がこの橋を渡って仕事に向かう。']);
    expect(articles[1].day.silent).toEqual([]);
    expect(articles.map((one) => one.readingFacets.jlpt)).toEqual(['N2', 'N3', 'N2', 'N3']);
    expect(articles[0].attribution).toBe(
      'Bunki original text. 参考：Made-up Gazette、Made-up Archive',
    );
    expect(articles[0].day.sources[0]).toEqual([
      '橋の記録',
      'Made-up Gazette',
      'https://gazette.example.org/bridge',
    ]);
    expect(Object.keys(files).filter((path) => path.startsWith('voices/')).length).toBeGreaterThan(
      3,
    );

    // a second run asks the voice for nothing, and does not replace a standing day unasked
    const before = said.length;
    await expect(run()).rejects.toThrow('stands already');
    expect((await run({ again: true })).spent).toBe(0);
    expect(said).toHaveLength(before);
  });

  it('drops an article that fails, goes on with the other, and lets the answers choose', async () => {
    put('made-up-bridge/facts.json', { ...facts, claims: [{ text: '12 1903', from: [] }] });
    const made = await run();
    expect(made.dropped.map((one) => [one.id, one.step])).toEqual([['made-up-bridge', 'facts']]);
    expect((await readDays(days)).days[0].sheet.articles.map((one) => one.id)).toEqual([
      'made-up-river',
      'adapt-n3:made-up-river',
    ]);

    put('made-up-bridge/facts.json', facts);
    put('plan.json', {
      ...JSON.parse(readFileSync(join(work, 'plan.json'), 'utf8')),
      day: '2026-01-06',
      count: 1,
    });
    writeFileSync(
      join(days, 'answers.jsonl'),
      '{"id":"made-up-bridge","kind":"not","value":"yes"}\n',
    );
    await run();
    expect((await readDays(days)).days[0].sheet.articles[0].id).toBe('made-up-river');
  });

  it('asks the writer once more with the faults, and leaves a site alone that says no', async () => {
    rmSync(join(work, 'made-up-bridge/draft.json'));
    rmSync(join(work, 'made-up-bridge/review.json'));
    const { by, ...answer } = draft;
    expect(by).toBe('writer-one');
    const writer = model('writer', answer);
    const checker = `env ${model('checker', { findings: [] })}`;
    const made = await run({ writer, checker });
    expect(made.dropped).toEqual([]);
    expect(readFileSync(join(work, 'writer.asked'), 'utf8')).toContain('橋は1903年に作られた');

    put('made-up-bridge/draft.json', {
      ...draft,
      lines: '橋は1999年に作られた。|It was built in 1999.',
    });
    // a clean check of the text before is no check of the new one
    rmSync(join(work, 'checker.asked'));
    await expect(run({ writer, again: true })).rejects.toThrow('no --checker to ask');
    await run({ writer, checker, again: true });
    expect(readFileSync(join(work, 'writer.asked'), 'utf8')).toContain(
      'the number 1999 stands in no claim',
    );
    expect(readFileSync(join(work, 'checker.asked'), 'utf8')).toContain('1903年に作られ');

    put('robots/archive.example.net.txt', 'User-agent: ClaudeBot\nDisallow: /');
    await expect(run({ again: true })).rejects.toThrow('no article is left');
    expect(existsSync(join(days, '2026-01-05', 'day.json'))).toBe(true);
    expect(() => fetch()).toThrow();
  });

  it('leaves the standing day whole when its replacement breaks off', async () => {
    await run();
    const before = await readDays(days);
    const { articles } = before.days[0].sheet;
    const file = join(work, 'new.json');
    writeFileSync(file, '{"text":"新しい"}');
    const files = { [articles[0].file]: file, 'pictures/lost.webp': join(work, 'lost.webp') };
    const again = { to: days, day: '2026-01-05', articles, files, again: true };
    await expect(publishDay(again)).rejects.toThrow('ENOENT');
    await expect(publishDay({ ...again, files: { [articles[0].file]: file } })).rejects.toThrow(
      'is not among its files',
    );
    expect(await readDays(days)).toEqual(before);
    expect(readdirSync(days)).toEqual(['2026-01-05']);
  });

  it('takes a republished article only with all its page needs', async () => {
    const plan = JSON.parse(readFileSync(join(work, 'plan.json'), 'utf8'));
    const real = { id: 'made-up:real', kind: 'real', topic: 'rivers', lane: 'news' };
    put('plan.json', { ...plan, articles: [...plan.articles, real] });
    put('made-up:real/facts.json', { sources: [facts.sources[0]], claims: [] });
    const whole = {
      title: '川の話',
      titleEn: 'About a river',
      text: '川がある。',
      english: ['There is a river.'],
      lines: ['川がある。'],
      source: 'gazette.example.org',
      sourceLabel: 'Made-up Gazette',
      pool: 'proprietary_safe',
      licence: 'CC BY 4.0',
      licenceUrl: 'https://licence.example.org/by',
      attribution: 'Made-up Gazette, Made-up Author',
      url: 'https://gazette.example.org/river',
      englishUrl: 'https://gazette.example.org/river-en',
      englishBy: 'Made-up Gazette',
      date: '2026-01-04',
    };
    const { source, ...short } = whole;
    expect(source).toBeTruthy();
    put('made-up:real/draft.json', short);
    const made = await run();
    expect(made.dropped).toEqual([
      { id: 'made-up:real', step: 'real article', faults: ['its source is missing'] },
    ]);
    put('made-up:real/draft.json', whole);
    expect((await run({ again: true })).dropped).toEqual([]);
    expect((await readDays(days)).days[0].sheet.articles.at(-1).day.englishBy).toBe(
      'Made-up Gazette',
    );
  });
});
