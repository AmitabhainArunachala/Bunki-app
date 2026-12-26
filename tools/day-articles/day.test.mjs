/* global fetch */
/**
 * The making of a day's articles (tools/day-articles/). Every article, source and site here is made up; no model, no
 * voice and no site is asked. The whole run needs python3 with the corpus's own tools and is skipped, saying why, where
 * they are missing (CI has them).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readDays } from '../../services/day-articles/node.mjs';
import { makeDay } from './day.mjs';
import {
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
      english: ['One.', 'Two.', 'Three.'],
      faults: [],
    });
  });

  it('records each line as the page cuts it: a heading is a line of its own', async () => {
    const tokens = ['橋の話', '橋', 'は', '古い', '。', '長い', '。'].map((s) => ({ s }));
    const lines = await spokenLines([{ id: 'made-up', tokens, paras: [0, 1] }]);
    expect(lines.map(({ say }) => say)).toEqual(['橋の話', '橋は古い。', '長い。']);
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

const python = process.env.BUNKI_PYTHON || 'python3';
const probe = spawnSync(python, ['-c', 'import fugashi, unidic_lite, jreadability'], {
  encoding: 'utf8',
});
const missing =
  probe.status === 0
    ? ''
    : ` (skipped: ${(probe.error?.message ?? probe.stderr.trim().split('\n').pop()).slice(0, 90)})`;

describe.skipIf(missing)(`a day from folder to shelf${missing}`, () => {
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
    makeDay(work, { days, python, most: 1, falKey: 'made-up', synthesize, ...options });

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
    // the page prints the pieces: the space between two Latin words is one of them
    const body = JSON.parse(readFileSync(join(days, '2026-01-05', articles[0].file), 'utf8'));
    expect(body.tokens.map(({ s }) => s).join('')).toContain('Old Bridge');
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
    const checker = `cat > /dev/null; echo '{"findings":[]}'`;
    const made = await run({ writer, checker });
    expect(made.dropped).toEqual([]);
    expect(readFileSync(join(work, 'writer.asked'), 'utf8')).toContain('橋は1903年に作られた');

    put('made-up-bridge/draft.json', {
      ...draft,
      lines: '橋は1999年に作られた。|It was built in 1999.',
    });
    await run({ writer, checker, again: true });
    expect(readFileSync(join(work, 'writer.asked'), 'utf8')).toContain(
      'the number 1999 stands in no claim',
    );

    put('robots/archive.example.net.txt', 'User-agent: ClaudeBot\nDisallow: /');
    await expect(run({ again: true })).rejects.toThrow('no article is left');
    expect(existsSync(join(days, '2026-01-05', 'day.json'))).toBe(true);
    expect(() => fetch()).toThrow();
  });
});
