/** node --test tools/test-example-evidence.mjs. Entirely local, synthetic fixtures. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  exampleAlternates, exampleEmbeddedNoun, exampleFit, exampleHits, exampleIndexFile, exampleIndexShard, exampleLemma,
  exampleOccurrenceTarget,
  examplePackMatches, exampleRowMatches, exampleSenseIndex, exampleTarget, readExampleIndex, readExampleManifest,
} from '../modules/example-evidence.mjs';
import { createExampleIndex, emitExampleIndex } from './build-example-evidence.mjs';

const sha = text => createHash('sha256').update(text).digest('hex');
const token = (s, r, b = s, p = '名詞', pairs = [[s, r]]) => [s, b, r, 1, p, pairs];
const other = s => [s, s, '', 0, '補助記号', [[s]]];
const sentence = (tokens, en = '', source = 0) => [[...tokens, other('。')], en, source];
const entry = (seq, forms, readings, allowed = [['*']]) => [
  seq, forms.map(form => [form, 1, []]), readings.map(y => [y, 1, [], ['*']]),
  allowed.map(scope => [['n'], ['*'], scope, [], [], [], [], [], [], [], [['fixture']]]),
];
const entries = [
  entry('1308300', ['市場'], ['いちば']),
  entry('1308305', ['市場'], ['しじょう']),
  entry('1508750', ['米'], ['こめ']),
  entry('2150610', ['米'], ['べい']),
  entry('1584660', ['明日'], ['あした', 'あす'], [['*'], ['あす']]),
  entry('1581270', ['早急'], ['そうきゅう', 'さっきゅう']),
  entry('1520570', ['防犯'], ['ぼうはん'], [['*'], ['*']]),
  entry('1514320', ['歩く'], ['あるく']),
  entry('1589080', ['押さえる', '押える', '圧さえる'], ['おさえる']),
  entry('88', ['酒'], ['さけ']),
  entry('89', [], ['えっと']),
];
const core = Object.fromEntries(entries.slice().reverse().map(row => [
  row[1][0]?.[0] || row[2][0][0], { r: row[2][0][0] },
]));
const dictionaryPin = { release: 'fixture-pin', licence: 'test only', edrdgLicenceUrl: 'fixture' };
function data(rows, extra = {}) {
  const packs = [];
  for (let i = 0; i < rows.length; i += 2) packs.push(rows.slice(i, i + 2));
  const sources = ['first', 'second', 'third'].map(name => ({ name, attribution: 'fixture ' + name, licence: 'fixture' }));
  const manifest = { v: 1, sources, sharding: { sentsPerShard: 2, sentenceShards: packs.length },
    coverage: { sentences: rows.length } };
  return { core, dictionaryPin, manifest, entries, packs, ...extra };
}
const bookFor = (result, key) => result.books[exampleIndexShard(key)];
function confirm(row, index, seq, reading, sense) {
  const chunks = row[0].map(t => t[0]), [surface, base, storedReading] = row[0][index];
  const start = [...chunks.slice(0, index).join('')].length;
  return { id: 'fixture-' + index, reason: 'independent fixture annotation', authority: 'review',
    source: row[2], pin: dictionaryPin.release, jaHash: sha(chunks.join('')), start,
    end: start + [...surface].length, unit: 'codepoint', surface, base, storedReading, action: 'confirm', seq, reading, sense };
}

test('zero-based senses, missing evidence, alternate controls and prompt separation', () => {
  const t = { seq: '1', reading: 'あした', form: '明日', senses: [0] };
  const o = { ...t, reading: 'あす' };
  for (const [label, target, occurrence, purpose, result] of [
    ['identity', t, t, 'reading', 'exact'],
    ['kana normalization', t, { ...t, reading: 'アシタ' }, 'example', 'exact'],
    ['no reading', t, { ...t, reading: '' }, 'example', null],
    ['no seq', t, { ...t, seq: undefined }, 'example', null],
    ['no base', t, { ...t, form: undefined }, 'example', null],
    ['unrelated spelling', t, { ...t, form: '今日' }, 'example', null],
    ['different entry', t, { ...t, seq: '2' }, 'example', null],
    ['same senses', t, o, 'example', 'alternate'],
    ['same senses but graded', t, o, 'reading', null],
    ['partial overlap', t, { ...o, senses: [0, 1] }, 'example', null],
    ['actual sense outside target', t, { ...o, senses: [0, 1], sense: 1 }, 'example', null],
    ['actual zero', t, { ...o, senses: [0, 1], sense: 0 }, 'example', 'alternate'],
    ['unattested zero', { ...t, sense: 0 }, t, 'example', null],
    ['known zero', { ...t, sense: 0 }, { ...t, sense: { seq: '1', k: 0 } }, 'sense', 'exact'],
    ['conflicting sense sequence', t, { ...t, sense: { seq: '2', k: 0 } }, 'example', null],
    ['unconverted sense number', t, { ...t, sense: 1, senseBase: 1 }, 'example', null],
    ['missing allowed senses', t, { ...o, senses: null }, 'example', null],
    ['unrecognized purpose', t, t, 'display', null],
  ]) assert.equal(exampleFit(target, occurrence, purpose), result, label);
  assert.equal(exampleSenseIndex(1, 1), 0);
  assert.equal(exampleSenseIndex(0, 0), 0);
  assert.equal(exampleSenseIndex(0, 1), null);
  assert.equal(exampleSenseIndex(1), null);
});

test('competing entries stay private even when the guessed reading agrees with its own ruby', () => {
  const rows = [
    sentence([token('酒', 'さけ'), other('は'), token('米', 'べい')], 'rice', 1),
    sentence([token('米', 'こめ')], 'rice'),
    sentence([token('市場', 'しじょう')]),
    sentence([token('中央', 'ちゅうおう'), token('防犯', 'ぼうはん'), token('サッカー', 'さっかー')]),
  ];
  const snapshot = JSON.stringify(rows);
  const queue = [];
  const output = createExampleIndex(data(rows, { onReview: item => queue.push(item) }));
  assert.equal(JSON.stringify(rows), snapshot);
  assert.equal(output.metrics.scanned.rejected['competing-entries'], 3);
  assert.equal(output.metrics.scanned.rejected['possible-name-or-compound'], 1);
  assert.equal(output.metrics.scanned.positive, 1);
  const rice = bookFor(output, '米');
  assert.deepEqual(exampleHits(rice, '米', { reading: 'べい' }), []);
  assert.deepEqual(exampleHits(rice, '米', { reading: 'こめ' }), []);
  assert.equal(exampleTarget(rice, '米', { reading: 'こめ' }).seq, '1508750');
  assert.equal(exampleHits(bookFor(output, '酒'), '酒', { reading: 'さけ' })[0].offset, 0);
  const rejected = queue.find(item => item.sid === 0 && item.offset === 2);
  assert.equal(rejected.jaHash, sha('酒は米。'));
  assert.equal(rejected.candidates.length, 2);
  assert.equal(rejected.source, 1);
  assert.ok(!JSON.stringify(output.books).includes('酒は米。'));
});

test('review binds occurrence and source, never an SID; stale or contradictory evidence stops creation', () => {
  const line = sentence([other('𠀀'), token('米', 'べい'), other('と'), token('米', 'こめ')], 'fixture', 1);
  const otherLine = sentence([token('市場', 'いちば')]);
  const proof = confirm(line, 3, '1508750', 'こめ', 0);
  assert.equal(proof.start, 3);
  for (const rows of [[line, otherLine], [otherLine, line]]) {
    const output = createExampleIndex(data(rows, { proofs: [proof] }));
    const index = bookFor(output, '米');
    const hits = exampleHits(index, '米', { reading: 'こめ', sense: 0 }, 'sense');
    assert.equal(hits.length, 1);
    assert.equal(hits[0].offset, 3);
    assert.equal(hits[0].sid, rows.indexOf(line));
    assert.equal(hits[0].source, 1);
    assert.equal(exampleRowMatches(hits[0], line), true);
    assert.equal(exampleRowMatches({ ...hits[0], offset: 1 }, line), false);
    assert.equal(examplePackMatches(index, 0, rows, sha), true);
    assert.equal(examplePackMatches(index, 0, [...rows].reverse(), sha), false);
    assert.equal(exampleHits(index, '米', { reading: 'べい' }).length, 0);
    assert.equal(output.metrics.selected.attestedSenses, 1);
  }
  for (const change of [{ pin: 'wrong' }, { source: 0 }, { start: 1, end: 2 }, { seq: '2150610' },
    { reading: 'べい' }, { sense: 1 }, { jaHash: '0'.repeat(64) }, { senseBase: 1 }]) {
    assert.throws(() => createExampleIndex(data([line], { proofs: [{ ...proof, ...change }] })));
  }
  assert.throws(() => createExampleIndex(data([line], { proofs: [proof, { ...proof, id: 'another' }] })), /duplicate/);
});

test('bank flags withhold or rank last, a pinned token waits, and every listed source is credited', t => {
  const sources = [...['first', 'second', 'third', 'fourth'].map(name =>
    ({ name, attribution: 'fixture ' + name, licence: 'fixture', url: 'https://example.org/' + name })),
  { name: 'own', attribution: 'fixture own', licence: '', url: '' }];
  const pinned = ([tokens, en, source]) => [[[...tokens[0], '88'], ...tokens.slice(1)], en, source];
  const rows = [
    [...sentence([token('酒', 'さけ')], 'sensitive', 0), 'g'],
    sentence([token('酒', 'さけ'), other('も')], 'plain', 4),
    [...sentence([token('酒', 'さけ'), other('を')], 'crude', 1), 'x'],
    [...sentence([token('酒', 'さけ'), other('が')], 'doubtful', 3), 'w'],
    pinned(sentence([token('酒', 'さけ'), other('で')], 'pinned', 0)),
    sentence([token('歩く', 'あるく')], 'walk', 4),
  ];
  const input = (list, extra = {}) => {
    const base = data(list, extra);
    return { ...base, manifest: { ...base.manifest, sources: extra.sources || sources } };
  };
  const queue = [];
  const out = createExampleIndex(input(rows, { onReview: item => queue.push(item) }));
  assert.deepEqual({ ...out.metrics.scanned.flaggedRows }, { g: 1, x: 1, w: 1 });
  assert.equal(out.metrics.scanned.rejected['bank-withheld'], 2);
  assert.equal(out.metrics.scanned.rejected['pinned-sequence'], 1);
  assert.deepEqual(queue.map(item => [item.sid, item.reason]),
    [[2, 'bank-withheld'], [3, 'bank-withheld'], [4, 'pinned-sequence']]);
  const sake = exampleHits(bookFor(out, '酒'), '酒', { reading: 'さけ' });
  assert.deepEqual(sake.map(hit => [hit.sid, hit.source]), [[1, 4], [0, 0]], 'g ranks after a longer unflagged line');
  assert.deepEqual(exampleHits(bookFor(out, '歩く'), '歩く', { reading: 'あるく' }).map(hit => hit.source), [4]);
  assert.throws(() => createExampleIndex(input([[...rows[1], 'z']])), /malformed bank row/);
  assert.throws(() => createExampleIndex(input(rows, { proofs: [confirm(rows[4], 0, '88', 'さけ')] })), /pinned sequence/);
  const borrowed = sources.map((s, i) => i === 4 ? { ...s, url: 'https://example.org/own' } : s);
  assert.throws(() => createExampleIndex(input(rows, { sources: borrowed })), /unsupported example manifest/);
  assert.throws(() => createExampleIndex(input(rows, { sources: [] })), /unsupported example manifest/);
  const root = mkdtempSync(join(tmpdir(), 'bunki-examples-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bytes = emitExampleIndex(out, { create: join(root, 'new') });
  const raw = readFileSync(join(root, 'new', 'lex-manifest.json'), 'utf8');
  assert.equal(readExampleManifest(raw, sha, bytes.manifestSha256).sources.length, 5);
  for (const edit of [m => { m.sources[4].url = 'https://example.org/own'; }, m => { m.sources = []; },
    m => { m.sources[0].licence = ''; }, m => { delete m.sources[4].licence; }]) {
    const changed = JSON.parse(raw);
    edit(changed);
    const text = JSON.stringify(changed);
    assert.equal(readExampleManifest(text, sha, sha(text)), null);
  }
});

test('all rows compete before cap, including unused SIDs and explicitly attested sense zero', () => {
  const rows = Array.from({ length: 7 }, (_, i) => sentence([token('防犯', 'ぼうはん'), other(String(i))],
    i === 6 ? 'new bilingual fixture' : '', i === 6 ? 0 : 2));
  const oldIndex = new Map([['防犯', [0, 1, 2, 3, 4, 5]]]);
  const out = createExampleIndex(data(rows, { oldIndex }));
  const index = bookFor(out, '防犯'), target = { reading: 'ぼうはん' };
  assert.deepEqual(exampleHits(index, '防犯', target).map(hit => hit.sid), [6, 0, 1, 2, 3, 4]);
  assert.equal(out.metrics.oldEligible.occurrences, 6);
  assert.equal(out.metrics.allEligible.occurrences, 7);
  assert.equal(out.metrics.selected.occurrences, 6);
  assert.deepEqual(out.metrics.changeAfterCap.occurrences, { retained: 5, added: 1, removed: 1 });
  assert.equal(out.metrics.selected.possibleSenses, 2);
  assert.equal(out.metrics.selected.attestedSenses, 0);
  assert.equal(exampleHits(index, '防犯', { ...target, sense: 0 }).length, 0);
  const reviewed = createExampleIndex(data(rows, { oldIndex, proofs: [confirm(rows[5], 0, '1520570', 'ぼうはん', 0)] }));
  assert.equal(exampleHits(bookFor(reviewed, '防犯'), '防犯', { ...target, sense: 0 }, 'sense')[0].sid, 5);
});

test('explicit alternate path is bounded, never assumes a shared gloss, and tolerates multiple written variants', () => {
  const rows = [0, 1, 2].map(i => sentence([token('早急', 'さっきゅう'), other(String(i))]));
  const tomorrow = sentence([token('明日', 'あす')]);
  rows.push(tomorrow);
  const out = createExampleIndex(data(rows));
  const urgent = bookFor(out, '早急');
  assert.deepEqual(exampleHits(urgent, '早急', { reading: 'そうきゅう' }), []);
  assert.equal(exampleHits(urgent, '早急', { reading: 'さっきゅう' }).length, 3);
  assert.equal(exampleAlternates(urgent, '早急', { reading: 'そうきゅう' }, 99).length, 2);
  const next = bookFor(out, '明日');
  assert.equal(exampleAlternates(next, '明日', { reading: 'あした' }).length, 0);
  const fixed = createExampleIndex(data(rows, { proofs: [confirm(tomorrow, 0, '1584660', 'あす', 0)] }));
  const alternatives = exampleAlternates(bookFor(fixed, '明日'), '明日', { reading: 'あした' });
  assert.equal(alternatives[0].reading, 'あす');
  assert.equal(alternatives[0].fit, 'alternate');
  assert.equal(exampleTarget(next, '明日', { reading: 'あした', sense: 1 }), null);
  assert.equal(exampleTarget(next, '明日', { reading: 'あした', pin: 'wrong' }), null);
  assert.equal(exampleTarget(next, '明日', { reading: 'あした', seq: '42' }), null);
  assert.equal(exampleTarget(next, '明日', {}), null);
});

test('supported stems and same-kanji variants survive; unrelated variants and broken ruby do not', () => {
  const walk = token('歩い', 'あるい', '歩く', '動詞', [['歩', 'ある'], ['い']]);
  const press = token('押さえ', 'おさえ', '押さえる', '動詞', [['押', 'お'], ['さえ']]);
  const broken = token('歩く', 'あるく', '歩く', '動詞', [['歩', 'み'], ['く']]);
  const kana = token('えっと', 'えっと', 'えっと', '感動詞', [['えっと']]);
  assert.equal(exampleLemma(walk), 'あるく');
  assert.equal(exampleLemma(press), 'おさえる');
  assert.equal(exampleLemma(broken), '');
  const out = createExampleIndex(data([sentence([walk]), sentence([press]), sentence([broken]), sentence([kana])]));
  assert.equal(exampleHits(bookFor(out, '歩く'), '歩く', { reading: 'あるく' }).length, 1);
  assert.equal(exampleHits(bookFor(out, '押える'), '押える', { reading: 'おさえる' })[0].form, '押さえる');
  assert.equal(exampleHits(bookFor(out, '圧さえる'), '圧さえる', { reading: 'おさえる' }).length, 0);
  assert.equal(exampleHits(bookFor(out, 'えっと'), 'えっと', { reading: 'えっと' }).length, 1);
  assert.equal(out.metrics.scanned.rejected['unproved-form-or-ruby'], 1);
});

test('same spelling and reading shared by two sequences cannot infer an owner', () => {
  const row = sentence([token('米', 'こめ')]);
  const out = createExampleIndex(data([row], {
    entries: [...entries, entry('99', ['米'], ['こめ'])], proofs: [confirm(row, 0, '1508750', 'こめ', 0)],
  }));
  const index = bookFor(out, '米');
  assert.equal(exampleTarget(index, '米', { reading: 'こめ' }), null);
  assert.equal(exampleHits(index, '米', { reading: 'こめ', seq: '1508750' }).length, 1);
  assert.equal(exampleHits(index, '米', { reading: 'こめ', seq: '99' }).length, 0);
});


test('observed inflection has a slot, even if every earlier sentence is plain', () => {
  const plain = () => token('歩く', 'あるく', '歩く', '動詞');
  const inflected = () => token('歩い', 'あるい', '歩く', '動詞', [['歩', 'ある'], ['い']]);
  const rows = Array.from({ length: 7 }, (_, i) => sentence([plain(), other(String(i))], 'walk'));
  rows.push(sentence([inflected(), other('た')], 'walked'));
  const out = createExampleIndex(data(rows, { oldIndex: new Map([['歩く', [0, 1, 2, 3, 4, 5]]]) }));
  const hits = exampleHits(bookFor(out, '歩く'), '歩く', { reading: 'あるく' });
  assert.equal(hits.length, 6);
  assert.deepEqual(hits.map(hit => rows[hit.sid][0][hit.offset][0]), ['歩く', '歩く', '歩く', '歩く', '歩く', '歩い']);
  assert.deepEqual(out.metrics.changeAfterCap.inflectedOccurrences, { retained: 0, added: 1, removed: 0 });
  assert.equal(out.metrics.inflections.restored, 1);
  const repeated = sentence([plain(), other('と'), inflected(), other('た')], 'fixture');
  const repeat = createExampleIndex(data([repeated]));
  const one = exampleHits(bookFor(repeat, '歩く'), '歩く', { reading: 'あるく' });
  assert.equal(one.length, 1);
  assert.equal(one[0].offset, 2);
  assert.equal(exampleRowMatches(one[0], repeated), true);
  const protect = createExampleIndex(data([...rows.slice(0, 6), sentence([inflected()])]));
  assert.equal(protect.metrics.inflections.protected, 1);
  assert.deepEqual(protect.metrics.inflections.protectedDetails[0].reasons, ['preserve-translation']);
  assert.equal(protect.metrics.inflections.protectedDetails[0].bestInflection.sid, 6);
  const proofs = rows.slice(0, 6).map((line, i) => ({
    ...confirm(line, 0, '1514320', 'あるく', null), id: 'walk-' + i,
  }));
  const reviewed = createExampleIndex(data(rows, { proofs }));
  assert.equal(reviewed.metrics.inflections.protected, 1);
  assert.deepEqual(reviewed.metrics.inflections.protectedDetails[0].reasons, ['preserve-review']);
  assert.equal(reviewed.metrics.selected.inflectedOccurrences, 0);
});

function tagged(sequence, spelling, reading, roles) {
  const row = entry(sequence, spelling ? [spelling] : [], [reading], roles.map(() => ['*']));
  roles.forEach((tags, i) => { row[3][i][0] = tags; });
  return row;
}

test('a quick-core kana alias cannot hide competing written homophones', () => {
  const present = tagged('310', '居る', 'いる', [['v1'], ['aux-v']]);
  const needed = tagged('311', '要る', 'いる', [['v5r']]);
  const words = { ...core, いる: { r: 'いる', alt: '要る' } };
  const line = sentence([token('いる', 'いる', 'いる', '動詞', [['いる']])]);
  const kana = { reading: 'いる' };
  const queue = [];
  const setup = { entries: [...entries, present, needed], core: words };
  const out = createExampleIndex(data([line, sentence([token('要る', 'いる', '要る', '動詞')])], {
    ...setup, onReview: item => queue.push(item),
  }));
  const book = bookFor(out, 'いる');
  assert.equal(book.owners['いる'].length, 1);
  assert.equal(exampleTarget(book, 'いる', kana), null);
  assert.equal(exampleTarget(book, 'いる', { ...kana, pos: '動詞' }), null);
  assert.equal(exampleOccurrenceTarget(book, 'いる', { ...kana, pos: '動詞' }), null);
  assert.equal(exampleTarget(book, 'いる', { ...kana, seq: '310' }), null, 'homophone is not an extra owner');
  assert.deepEqual(exampleHits(book, 'いる', kana), []);
  assert.deepEqual(exampleHits(book, 'いる', { ...kana, seq: '311', forms: new Set(['いる', '要る']) })
    .map(hit => hit.sid), [1], 'explicit written evidence survives with a named sequence');
  assert.equal(queue[0].reason, 'competing-kana-or-bound-role');
  assert.equal(queue[0].kanaContenders.length, 2);
  assert.equal(queue[0].pos, '動詞');
  const reviewed = createExampleIndex(data([line], { ...setup, proofs: [confirm(line, 0, '311', 'いる', 0)] }));
  assert.equal(exampleHits(bookFor(reviewed, 'いる'), 'いる', { ...kana, seq: '311', sense: 0 }, 'sense').length, 1);
});

test('exclude only competitors with exclusively bound, incompatible evidence', () => {
  const primary = tagged('700', '', 'ほら', [['int']]);
  for (const [roles, pos, accepted] of [
    [[['suf']], '感動詞', true],
    [[['pref']], '感動詞', true],
    [[['aux-v']], '感動詞', true],
    [[['aux-adj'], ['aux-v']], '感動詞', true],
    [[['aux-v']], '動詞', false],
    [[['aux-adj']], '形容詞', false],
    [[['suf']], '名詞', false],
    [[['aux-v'], ['v1']], '感動詞', false],
    [[['suf', 'n']], '感動詞', false],
    [[['suf']], '未知', false],
    [[[]], '感動詞', false],
    [[['unknown']], '感動詞', false],
  ]) {
    const second = tagged('701', '洞', 'ホラ', roles);
    const out = createExampleIndex(data([sentence([token('ほら', 'ほら', 'ほら', pos, [['ほら']])])], {
      entries: [primary, second], core: { ほら: { r: 'ほら' } },
    }));
    const book = bookFor(out, 'ほら');
    assert.equal(exampleTarget(book, 'ほら', { reading: 'ほら' }), null, 'no POS means unresolved');
    assert.equal(exampleHits(book, 'ほら', { reading: 'ほら', pos }).length, Number(accepted), JSON.stringify([roles, pos]));
    assert.equal(Boolean(exampleOccurrenceTarget(book, 'ほら', { reading: 'ほら', pos })), accepted);
    assert.equal(out.metrics.scanned.kanaResolvedByPOS, Number(accepted));
    assert.equal(out.metrics.selected.byUnambiguousCoreReading.none, 1);
  }
  const legallyUnavailable = tagged('702', '洞', 'ほら', [['n']]);
  legallyUnavailable[2][0][3] = ['違う表記'];
  const out = createExampleIndex(data([sentence([token('ほら', 'ほら')])], { entries: [primary, legallyUnavailable] }));
  assert.equal(exampleHits(bookFor(out, 'ほら'), 'ほら', { reading: 'ほら' }).length, 1);
});

test('automatic shelf and bank uses share a rule distinct from a requested word', () => {
  const out = createExampleIndex(data([sentence([token('市場', 'しじょう')]), sentence([token('防犯', 'ぼうはん')])]));
  const market = bookFor(out, '市場'), safety = bookFor(out, '防犯');
  const observed = { reading: 'しじょう', pos: '名詞', embeddedNoun: false };
  const target = exampleTarget(market, '市場', { reading: 'しじょう' });
  assert.equal(target.seq, '1308305', 'a requested reading may identify an owner');
  assert.equal(exampleOccurrenceTarget(market, '市場', observed), null, 'an occurrence cannot choose a competing entry');
  assert.equal(exampleOccurrenceTarget(market, '市場', { ...observed, ...target }), null, 'a request is not proof');
  assert.equal(exampleOccurrenceTarget(market, '市場', { ...observed, seq: '1308305' }), null);
  const proof = { seq: '1308305', reading: 'しじょう', sense: { seq: '1308305', k: 0 } };
  const attested = exampleOccurrenceTarget(market, '市場', { ...observed, proof });
  assert.equal(attested.seq, '1308305');
  assert.equal(attested.sense, 0);
  for (const change of [{ seq: '1308300' }, { reading: 'いちば' }, { pin: 'old' }, { sense: 2 }, { senseBase: 1 },
    { sense: { seq: '1308300', k: 0 } }, { action: 'withhold' }]) {
    assert.equal(exampleOccurrenceTarget(market, '市場', { ...observed, proof: { ...proof, ...change } }), null);
  }
  const noun = { reading: 'ぼうはん', pos: '名詞' };
  assert.equal(exampleOccurrenceTarget(safety, '防犯', noun), null, 'missing nominal context is not affirmative evidence');
  const club = exampleEmbeddedNoun('名詞', '名詞', '名詞');
  const ordinary = exampleEmbeddedNoun('名詞', '助詞', '名詞');
  assert.equal(club, true);
  assert.equal(ordinary, false);
  assert.equal(exampleOccurrenceTarget(safety, '防犯', { ...noun, embeddedNoun: club }), null);
  const accepted = exampleOccurrenceTarget(safety, '防犯', { ...noun, embeddedNoun: ordinary });
  assert.equal(accepted.seq, '1520570');
  assert.equal(accepted.sense, null);
  assert.deepEqual(accepted.senses, [0, 1]);
  assert.equal(exampleOccurrenceTarget(safety, '防犯', { ...noun, pos: '', embeddedNoun: false }), null);
  assert.equal(exampleOccurrenceTarget(safety, '防犯', { ...noun, embeddedNoun: true,
    proof: { seq: '1520570', reading: 'ぼうはん', sense: 1 } }).sense, 1);
});

test('shelf-only owners retain restrictions, never granting a manufactured bank use', () => {
  const extra = entry('800', ['朝顔'], ['あさがお', 'あさがほ'], [['あさがお'], ['あさがほ']]);
  const rows = [sentence([token('酒', 'さけ')])];
  const config = { entries: [...entries, extra] };
  const before = createExampleIndex(data(rows, config));
  assert.equal(exampleTarget(bookFor(before, '朝顔'), '朝顔', { reading: 'あさがお' }), null);
  const forms = ['朝顔', '酒', '未知の見出し', '朝顔'];
  const out = createExampleIndex(data(rows, { ...config, shelfForms: new Set(forms) }));
  const again = createExampleIndex(data(rows, { ...config, shelfForms: [...forms].reverse() }));
  assert.deepEqual(out.books, again.books);
  assert.equal(out.metadata.shelfDigest, again.metadata.shelfDigest);
  assert.deepEqual(out.metrics.shelfCoverage, {
    requested: 3, owners: 2, additionalOwners: 1, kanaConstrained: 0, withRows: 1, unmapped: 1,
  });
  assert.deepEqual(out.metrics.selected, before.metrics.selected);
  const book = bookFor(out, '朝顔');
  assert.deepEqual(exampleTarget(book, '朝顔', { reading: 'あさがお' }).senses, [0]);
  assert.deepEqual(exampleTarget(book, '朝顔', { reading: 'あさがほ' }).senses, [1]);
  assert.equal(exampleTarget(book, '朝顔', { reading: 'あさがお', sense: 1 }), null);
  assert.deepEqual(exampleHits(book, '朝顔', { reading: 'あさがお' }), []);
  for (const invalid of ['朝顔', {}, null, [1], ['']]) {
    assert.throws(() => createExampleIndex(data(rows, { ...config, shelfForms: invalid })), /shelf form/);
  }
});

test('create, cancel and compare in a private temporary directory only', t => {
  const root = mkdtempSync(join(tmpdir(), 'bunki-examples-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'new'), controller = new AbortController();
  const rows = [sentence([token('市場', 'しじょう')]), sentence([token('歩く', 'あるく')])];
  const out = createExampleIndex(data(rows));
  const signal = controller.signal;
  assert.throws(() => createExampleIndex(data(rows, { signal, onReview() { controller.abort(); } })), { name: 'AbortError' });
  assert.throws(() => emitExampleIndex(out, { create: dir, signal }), { name: 'AbortError' });
  assert.equal(existsSync(dir), false);
  const bytes = emitExampleIndex(out, { create: dir });
  assert.ok(bytes.maxLookup > 0 && bytes.maxLookup < bytes.total);
  assert.equal(readdirSync(dir).length, 17);
  const m = JSON.parse(readFileSync(join(dir, 'lex-manifest.json'), 'utf8'));
  assert.equal(m.sources[0].attribution, 'fixture first');
  assert.equal(m.dictionary.licence, 'test only');
  const rawManifest = readFileSync(join(dir, 'lex-manifest.json'), 'utf8');
  assert.equal(bytes.manifestSha256, sha(rawManifest));
  const checked = readExampleManifest(rawManifest, sha, bytes.manifestSha256);
  assert.ok(checked && Object.isFrozen(checked.files[0]));
  assert.equal(readExampleManifest(rawManifest + ' ', sha, bytes.manifestSha256), null);
  assert.equal(readExampleManifest(rawManifest, sha), null, 'production pin rejects unrelated fixture');
  const text = readFileSync(join(dir, exampleIndexFile('歩く')), 'utf8');
  assert.equal(readExampleIndex(text, m, '歩く', sha), null, 'parsed object cannot replace anchored manifest');
  const verified = readExampleIndex(text, checked, '歩く', sha);
  assert.ok(verified && Object.isFrozen(verified.rows['歩く']));
  assert.equal(exampleHits(verified, '歩く', { reading: 'あるく' })[0].sid, 1);
  assert.equal(readExampleIndex(text.replace('あるく', 'あるけ'), checked, '歩く', sha), null);
  assert.equal(readExampleIndex(text, checked, '', sha), null);
  const wrongKey = exampleIndexShard('米') === verified.shard ? '市場' : '米';
  assert.equal(readExampleIndex(text, checked, wrongKey, sha), null);
  assert.equal(exampleIndexFile('市場'), 'lex-05.json');
  assert.equal(exampleIndexFile('米'), 'lex-02.json');
  assert.equal(exampleIndexFile('防犯'), 'lex-00.json');
  assert.throws(() => emitExampleIndex(out, { create: dir }), { code: 'EEXIST' });
  assert.deepEqual(emitExampleIndex(createExampleIndex(data(rows)), { compare: dir }), bytes);
  const path = join(dir, exampleIndexFile('米'));
  writeFileSync(path, 'changed fixture');
  assert.throws(() => emitExampleIndex(out, { compare: dir }), /differs/);
  assert.equal(readFileSync(path, 'utf8'), 'changed fixture');
});
