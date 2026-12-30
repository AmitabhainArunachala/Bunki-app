import test from 'node:test';
import { EventEmitter } from 'node:events';
import assert from 'node:assert/strict';
import { attachIdentityAudit, checkNativeReading, nativeHeading, nativeReadingPlan, nativeShelfIssues, nativeStageMatches } from './native-shelf-proof.mjs';

test('equal shelf counts cannot conceal a missing card, a swapped tag or a candidate out of place', () => {
  const story = { id: 'story', candidate: false, labels: [], className: 'story-lead', today: false, day: null };
  const today = { ...story, id: 'today', className: 'story-row', today: true, day: '2026-10-01' };
  const candidate = { ...story, id: 'candidate', candidate: true, className: 'story-row', labels: ['候補'] };
  const catalog = { stories: [story.id, today.id], candidates: [candidate.id], day: today.day, picks: 1, label: '候補' };
  const audit = cards => nativeShelfIssues(cards, catalog);
  assert.deepEqual(audit([story, today, candidate]), []);
  assert.deepEqual(nativeShelfIssues([story, today], { ...catalog, candidates: [] }), []);
  assert.deepEqual(nativeShelfIssues([story, today, { ...candidate, labels: ['candidate'] }],
    { ...catalog, label: 'candidate' }), []);
  for (const cards of [
    [story, story, candidate],
    [story, today, { ...candidate, id: 'foreign' }],
    [story, { ...today, candidate: true }, { ...candidate, candidate: false }],
    [story, candidate, today],
    [story, today, { ...candidate, labels: ['candidate'] }],
    [story, today, { ...candidate, labels: ['候補', '候補'] }],
    [story, { ...today, day: '2026-10-02' }, candidate],
    [story, { ...today, today: false, day: null }, candidate],
    [story, { ...today, className: 'story-teaser' }, candidate],
    [{ ...story, className: 'story-row' }, today, candidate],
    [today, story],
    [story, today, candidate, candidate],
  ]) assert(audit(cards).length > 0, JSON.stringify(cards));
  assert(nativeShelfIssues([story, today, candidate], { ...catalog, candidates: [today.id] }).length > 0);
});

test('a display heading must still identify the exact original and its English title', () => {
  const source = { id: 'rain', title: '雨', titleEn: 'Rain' };
  const copy = { ja: '雨の日', en: 'A rainy day' };
  const row = { ...source, editorialHeading: { ...source, ...copy } };
  assert.deepEqual(nativeHeading(source), { ja: '雨', en: 'Rain' });
  assert.deepEqual(nativeHeading(row), copy);
  for (const key of ['id', 'title', 'titleEn', 'ja', 'en'])
    assert.throws(() => nativeHeading({ ...row, editorialHeading: { ...row.editorialHeading, [key]: ' ' } }));
});

test('reader words carry every source position, including both ends of a dictionary compound', () => {
  const tokens = [
    { s: '日本', r: 'ニホン', p: '名詞' }, { s: '語', r: 'ご', p: '名詞' }, { s: '。' },
  ];
  const core = { 日本語: { r: 'にほんご' } };
  const plan = nativeReadingPlan({ tokens }, core);
  assert.throws(() => nativeReadingPlan({ tokens: [...tokens, { s: '' }] }, core), /Missing source spelling/);
  const compound = { start: 0, end: 1, text: '日本語' };
  const stop = { start: 2, end: 2, text: '。' };
  checkNativeReading(plan, [compound, stop]);
  const source = { occurrenceIndex: 0, surface: '日本語', readingSegments: ['にほん', 'ご'] };
  const ruby = source.readingSegments.map(text => ({ text, visible: true }));
  const stage = { index: 0, surface: '日本語', ruby };
  assert(nativeStageMatches(stage, source));
  for (const wrong of [
    { index: 1 }, { surface: '日本' }, { ruby: ruby.slice(0, 1) }, { ruby: ruby.slice(1) },
    { ruby: ruby.toReversed() }, { ruby: [...ruby, ruby[1]] },
    { ruby: [ruby[0], { ...ruby[1], visible: false }] },
    { ruby: [{ text: 'にほんご', visible: true }] },
  ]) assert.equal(nativeStageMatches({ ...stage, ...wrong }, source), false);
  for (const broken of [
    [compound], [compound, compound], [stop, compound],
    [{ ...compound, end: 0 }, stop], [{ ...compound, text: '日本' }, stop],
    [{ ...compound, start: 1 }, stop], [{ start: 0, end: 2, text: '日本語。' }],
  ]) assert.throws(() => checkNativeReading(plan, broken));
  for (const separate of [
    nativeReadingPlan({ tokens, paras: [1] }, core),
    nativeReadingPlan({ tokens }, core, { 0: ['first-sense', 0] }),
    nativeReadingPlan({ tokens }, core, { 1: ['second-sense', 0] }),
    nativeReadingPlan({ tokens }, {}),
    nativeReadingPlan({ tokens }, { 日本語: { r: 'にっぽんご' } }),
  ]) {
    assert.deepEqual(separate, [{ start: 0, end: 0, text: '日本' }, { start: 1, end: 1, text: '語' }, stop]);
    assert.throws(() => checkNativeReading(separate, [compound, stop]));
  }
});

test('film captions replace only catalog references and keep all following source coordinates', () => {
  const tokens = ['映像', '（', 'V', '1', '）', 'の', 'V', '2', '。', 'V', '3', '。', 'AV', '4'].map(s => ({ s }));
  const body = { id: 'bunki-essay-n1-film', source: 'bunki-original-reading-catalog', tokens };
  const plan = nativeReadingPlan(body, {});
  assert.deepEqual(plan.map(word => word.start), [0, 5, 6, 8, 9, 10, 11, 12, 13]);
  assert.equal(plan.map(word => word.text).join(''), '映像の動画。この映像。AV4');
  assert.throws(() => checkNativeReading(plan, plan.map(word => word.start === 6 ? { ...word, text: 'V2' } : word)));
  for (const other of [{ ...body, id: 'other' }, { ...body, source: 'other' }]) {
    const unchanged = nativeReadingPlan(other, {});
    assert.deepEqual(unchanged.map(word => word.text), tokens.map(token => token.s));
  }
});

test('native shelf accepts only the app’s own stop after both digests reached its reader', async () => {
  const base = 'http://127.0.0.1:4000', uri = base + '/build-identity.json';
  const expected = { gitSha: 'a'.repeat(40), artifactSha256: 'b'.repeat(64) };
  const observed = { ...expected, status: 200, received: 256, cancelled: 1 };
  const fixture = async (read = observed) => {
    const main = {}, noise = [];
    const page = Object.assign(new EventEmitter(), {
      mainFrame: () => main, addInitScript: async () => {}, waitForFunction: async () => {},
      evaluate: async () => [read],
    });
    const prove = await attachIdentityAudit(page, base, expected, noise);
    const request = (url = uri, status = 200, errorText = 'net::ERR_ABORTED') => {
      const req = { url: () => url, method: () => 'GET', frame: () => main,
        resourceType: () => 'fetch', failure: () => ({ errorText }) };
      if (status) page.emit('response', { request: () => req, status: () => status });
      return () => page.emit('requestfailed', req);
    };
    return { request, noise, prove };
  };
  for (const cuts of [[true, true], [true, false], [false, true], [false, false]]) {
    const { request, noise, prove } = await fixture();
    for (const [i, stops] of cuts.entries()) {
      const fail = request();
      if (stops) fail();
      assert.deepEqual(await prove(i + 1), [observed]);
    }
    assert.deepEqual(noise, []);
  }
  for (const corrupt of [{ gitSha: '0'.repeat(40) }, { artifactSha256: '0'.repeat(64) },
    { received: 0 }, { status: 404 }, { cancelled: 0 }, { cancelled: 2 }]) {
    const { request, prove } = await fixture({ ...observed, ...corrupt });
    request()();
    await assert.rejects(prove(1), /identity/);
  }
  const { request, noise, prove } = await fixture();
  request(uri + '?other')();
  request(uri, 0)();
  request(uri, 403)();
  request(uri, 200, 'net::ERR_FAILED')();
  assert.deepEqual(noise.map(row => row.kind), Array(4).fill('requestfailed'));
  const duplicate = await fixture();
  const fail = duplicate.request();
  fail(); fail();
  await assert.rejects(duplicate.prove(1), /duplicate/);
  await assert.rejects(prove(2), /response count/);
});

test('kana affixes join only a dictionary reading with a written kanji and no protected boundary', () => {
  const prefix = { s: 'お', r: 'お', p: '接頭辞' };
  const suffix = { s: 'さん', r: 'さん', p: '接尾辞' };
  const tea = { s: '茶', r: 'ちゃ', p: '名詞' };
  const father = { s: '父', r: 'トウ', p: '名詞' };
  const core = { お茶: { r: 'オチャ' }, お父さん: { r: 'おとうさん' } };
  const together = [{ start: 0, end: 1, text: 'お茶' }];
  const tokens = [prefix, tea];
  const plan = nativeReadingPlan({ tokens }, core);
  checkNativeReading(plan, together);
  const separate = tokens.map(({ s }, start) => ({ start, end: start, text: s }));
  assert.throws(() => checkNativeReading(plan, separate));
  assert.throws(() => checkNativeReading(plan, [{ ...together[0], end: 0 }]));
  for (const split of [
    nativeReadingPlan({ tokens: [{ ...prefix, p: '助詞' }, tea] }, core),
    nativeReadingPlan({ tokens: [{ ...prefix, p: '名詞' }, tea] }, core),
    nativeReadingPlan({ tokens, paras: [1] }, core),
    nativeReadingPlan({ tokens }, core, { 1: ['tea', 0] }),
    nativeReadingPlan({ tokens }, { お茶: { r: 'おさ' } }),
  ]) checkNativeReading(split, separate);
  const forms = (parts, dict) => nativeReadingPlan({ tokens: parts }, dict).map(word => word.text);
  assert.deepEqual(forms([prefix, father, suffix], core), ['お父さん']);
  assert.deepEqual(forms([prefix, suffix], { おさん: { r: 'おさん' } }), ['お', 'さん']);
  // An unmatched kana prefix lets the following compound stand. A kanji prefix binds its run.
  const language = [{ s: '日本', r: 'にほん', p: '名詞' }, { s: '語', r: 'ご', p: '名詞' }];
  const dictionary = { 日本語: { r: 'にほんご' } };
  assert.deepEqual(forms([prefix, ...language], dictionary), ['お', '日本語']);
  assert.deepEqual(forms([{ s: '新', r: 'しん', p: '接頭辞' }, ...language], dictionary), ['新', '日本', '語']);
});
