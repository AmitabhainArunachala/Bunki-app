// Private coordinator only. Use a staged corridor with the normal compiled learning-core dependency.
// EDITORIAL_SITE=... node --test progression.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const site = resolve(process.env.KAIRO_SITE_DIR || 'prototypes/corridor');
assert(site);
const api = await import(pathToFileURL(resolve(site, 'sentence-practice.mjs')));
const { createTeacherContext } = await import(pathToFileURL(resolve(site, 'teacher-context.mjs')));
const source = (name) =>
  JSON.parse(
    readFileSync(resolve(site, 'data/articles/bunki-graded-n5-' + name + '.json'), 'utf8'),
  );
const morning = source('morning'),
  station = source('station');
const hash = (s) => createHash('sha256').update(s).digest('hex');
const token = station.tokens.find((t) => t.s === '窓');
assert.equal(token.r, 'まど');
const scene = (id, rest) => ({
  ...structuredClone(station),
  id,
  file: id + '.json',
  title: '窓の近く',
  tokens: [structuredClone(token), { s: rest, c: false }, { s: '。', c: false }],
  text: '窓' + rest + '。',
  chars: rest.length + 2,
});
const quiet = scene('public-ordinary', 'を開けた'),
  heavy = scene('public-heavy', 'の近くで殺人が起きた');
let serial = 0;
const uuid = () => '90000000-0000-4000-8000-' + String(++serial).padStart(12, '0');
const time = () => new Date(Date.UTC(2026, 8, 13) + ++serial * 1000).toISOString();
async function from(p) {
  const words = p.tokens.map((t) => t.s),
    index = words.indexOf('窓');
  assert(index >= 0);
  let start = index,
    end = index + 1;
  while (start > 0 && !['。', '！', '？'].includes(words[start - 1])) start--;
  while (end < words.length && !['。', '！', '？'].includes(words[end - 1])) end++;
  const context = await createTeacherContext({
    sourceKind: 'bundled-passage',
    sourceId: p.id,
    sourceDigest: hash(JSON.stringify(words)),
    unit: 'token-index',
    start,
    end,
    index,
    quote: words.slice(start, end).join(''),
    title: p.title,
    attribution: p.attribution,
    url: p.url || null,
    target: { type: 'word', id: '窓' },
  });
  const prepared = api.prepareBundledSentencePractice(context, words);
  const row = api.createSentencePractice({
    ...prepared,
    modes: ['cloze', 'production'],
    at: time(),
    id: uuid(),
  });
  return {
    sentencePractice: api.acceptSentencePractice(null, row),
    teacherContexts: { entries: [context] },
    taken: [],
    revlog: [],
    readDone: {},
  };
}
test('next sentence excludes previews and nonpublic material even when warm, without consuming the only slot', async () => {
  const record = await from(morning),
    before = structuredClone(record);
  const sources = [morning, station, quiet];
  assert.equal(api.recommendSentenceReadings(record, sources)[0].context.sourceId, quiet.id);
  assert.equal(
    api.recommendSentenceReadings(record, [morning, station])[0].context.sourceId,
    station.id,
  );
  for (const reason of [
    { libraryCandidate: { installable: false } },
    { file: 'library-candidates/abc.json' },
    { file: 'archive/abc.json' },
    { personal: true },
    { personalHost: true },
    { private: true },
    { userGenerated: true },
    { imported: true },
    { hidden: true },
    { published: false },
    { by: 'sensei' },
    { sourceContext: {} },
    { sourceContextRef: 'stale' },
  ]) {
    const bad = { ...structuredClone(quiet), ...reason };
    for (const candidateIds of [null, [bad.id, station.id]]) {
      const suggestions = api.recommendSentenceReadings(record, [morning, bad, station], {
        candidateIds,
      });
      assert.equal(suggestions[0].kind, 'new-context');
      assert.equal(suggestions[0].context.sourceId, station.id, JSON.stringify(reason));
    }
    assert.deepEqual(api.recommendSentenceReadings(record, [morning, bad]), []);
  }
  assert.deepEqual(record, before);
});
test('a real lexical match still needs an offerable line and an exact reading', async () => {
  const record = await from(morning),
    before = structuredClone(record);
  const homograph = structuredClone(quiet);
  homograph.tokens[0].r = 'そう';
  assert.deepEqual(api.recommendSentenceReadings(record, [morning, heavy, homograph]), []);
  assert.equal(
    api.recommendSentenceReadings(record, [morning, heavy, station])[0].context.sourceId,
    station.id,
  );
  assert.equal(
    api.recommendSentenceReadings(record, [morning, quiet, station])[0].context.quote,
    '窓を開けた。',
  );
  assert.deepEqual(record, before);
});
test('a deliberate saved line and its grade survive even when it would never be offered', async () => {
  const record = await from(heavy),
    entryId = record.sentencePractice.entries[0].plan.id,
    responseId = uuid();
  record.sentencePractice = api.appendSentenceResponse(record.sentencePractice, {
    entryId,
    mode: 'cloze',
    at: time(),
    id: responseId,
    text: '戸',
    revealed: false,
    latencyMs: 1500,
  });
  const at = time();
  record.sentencePractice = api.appendSentenceGrade(record.sentencePractice, {
    responseId,
    grade: 'again',
    at,
    id: uuid(),
    revlogIndex: 0,
  }).root;
  record.revlog.push([Date.parse(at), 'sentence:' + entryId, 1]);
  const before = structuredClone(record);
  const next = api.recommendSentenceReadings(record, [heavy, station], { candidateIds: [] })[0];
  assert.equal(next.kind, 'revisit');
  assert.deepEqual(next.context, record.teacherContexts.entries[0]);
  assert.deepEqual(
    api.verifyBundledSentenceSource(
      next.context,
      heavy.tokens.map((t) => t.s),
    ),
    next.context,
  );
  const changed = structuredClone(heavy);
  changed.tokens[1].s = 'を開けた';
  assert.deepEqual(
    api.recommendSentenceReadings(record, [changed, station], { candidateIds: [] }),
    [],
  );
  assert.deepEqual(record, before);
});
