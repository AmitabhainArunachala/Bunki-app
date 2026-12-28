/* global URL, process */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const article = (file) => JSON.parse(read('prototypes/corridor/data/articles/' + file));
const index = article('index.json').articles;
const articles = new Map(index.map(({ id, file }) => [id, article(file)]));
const compact = (s) => s.replace(/\s+/gu, '');
const notice = 'Bunkiによる書き換え（N3向け。原文ではありません）';

// Keep the corpus samples as the independent sources. The original ja.wikinews
// article includes four link labels dropped by the extractor in sample 1403.
const samples = new Map();
for (const source of ['aozora', 'wikinews']) {
  for (const line of read('corpus/samples/' + source + '/sample.jsonl')
    .trim()
    .split(/\r?\n/u)) {
    const { id, text } = JSON.parse(line);
    assert(!samples.has(id), 'Duplicate sample ' + id);
    samples.set(id, compact(text));
  }
}
function original(id) {
  const source = samples.get(id);
  assert(source, 'Missing sample ' + id);
  if (id !== 'wikinews:1403') return source;
  const gap = '取り消されたのは、のサンガイ国立公園、の、のブトリント';
  assert.equal(source.split(gap).length, 2, 'Expected one missing-link sequence in ' + id);
  return source.replace(
    gap,
    '取り消されたのは、エクアドルのサンガイ国立公園、マリのトンブクトゥ、アルバニアのブトリント',
  );
}
function checkOriginal({ id, text }) {
  assert(compact(text) === original(id), 'Original text changed in ' + id);
}
function checkExcerpt({ id, title, truncated }) {
  assert(title.endsWith('（抄）'), 'Missing excerpt label in ' + id);
  assert.equal(truncated, true, 'Missing truncation flag in ' + id);
}
function checkAttribution({ id, adaptation, attribution }) {
  const credit = attribution ?? '';
  if (adaptation) {
    assert(credit.startsWith(notice), 'Missing adaptation notice in ' + id);
    const parent = articles.get(adaptation.basedOn);
    assert(parent && !parent.adaptation, 'Missing original for ' + id);
  } else {
    assert(!credit.includes(notice), 'Adaptation notice without adaptation in ' + id);
  }
}

test('all 156 published texts match their tokens and identify every adaptation', () => {
  assert.equal(index.length, 156);
  assert.equal(articles.size, index.length);
  let adapted = 0;
  for (const entry of index) {
    const body = articles.get(entry.id);
    assert.equal(body.id, entry.id);
    const joined = body.tokens
      .map(({ s }) => {
        assert.equal(typeof s, 'string', 'Missing token surface in ' + body.id);
        return s;
      })
      .join('');
    assert(
      compact(body.text) && compact(joined) === compact(body.text),
      'Token mismatch in ' + body.id,
    );
    checkAttribution(body);
    checkAttribution(entry);
    assert.equal(
      body.adaptation?.basedOn,
      entry.adaptation?.basedOn,
      'Adaptation mismatch in ' + body.id,
    );
    if (body.adaptation) adapted++;
  }
  assert.equal(adapted, 6);
});

for (const id of [
  'aozora:051034',
  'aozora:000628',
  'aozora:046605',
  'wikinews:6460',
  'wikinews:12024',
  'wikinews:20090',
  'wikinews:45227',
  'wikinews:1403',
]) {
  test(
    id + ' preserves the source apart from whitespace and the four known link labels in 1403',
    () => {
      checkOriginal(articles.get(id));
    },
  );
}

// These are the two published cut points in the Aozora candidate texts, after whitespace removal.
for (const [number, end] of [
  ['002359', 1837],
  ['004668', 1841],
]) {
  const id = 'aozora:' + number + '-1';
  test(id + ' marks the exact opening excerpt in the index and reader', () => {
    const source = compact(
      read('docs/content/library-candidates-2026-10-03/texts/aozora-' + number + '.txt'),
    );
    const body = articles.get(id);
    checkExcerpt(body);
    checkExcerpt(index.find((entry) => entry.id === id));
    assert(
      source.length > end && compact(body.text) === source.slice(0, end),
      'Excerpt changed in ' + id,
    );
  });
}

test('rejects a one-character edit to ごん狐', () => {
  const story = articles.get('aozora:000628');
  assert.throws(
    () => checkOriginal({ ...story, text: story.text.replace('ごん', 'こん') }),
    /Original text changed in aozora:000628/u,
  );
});
test('rejects an adaptation with its disclosure removed', () => {
  const body = [...articles.values()].find((row) => row.adaptation);
  assert.throws(
    () => checkAttribution({ ...body, attribution: body.attribution.slice(notice.length) }),
    { message: 'Missing adaptation notice in ' + body.id },
  );
});
test('rejects an excerpt with （抄） removed from the title', () => {
  const body = articles.get('aozora:002359-1');
  assert.throws(
    () => checkExcerpt({ ...body, title: body.title.replace('（抄）', '') }),
    /Missing excerpt label in aozora:002359-1/u,
  );
});
