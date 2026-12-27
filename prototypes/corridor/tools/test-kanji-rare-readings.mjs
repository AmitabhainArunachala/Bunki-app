// Public data and synthetic in-memory snapshots only. No boot, transport or storage.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import process from 'node:process';
import vm from 'node:vm';
import { dictionaryReadingComplement } from '../../../tools/build-reference-data.mjs';
import { buildWallKanjiRecord, createKanjiSheetController } from '../modules/kanji-sheet.mjs';

const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const sha = (s) => createHash('sha256').update(s).digest('hex');
const plain = (v) => JSON.parse(JSON.stringify(v));
const core = createRequire(import.meta.url)('../reference-core.js');
const input = read('data/share_alike/reference-extra.json');
const prior = JSON.parse(input);
const source = read('data/share_alike/skip.json');
const skip = JSON.parse(source);
const kanji = JSON.parse(read('data/share_alike/kanji.json')).kanji;
const indexes = JSON.parse(read('data/share_alike/kanji-indexes.json'));
const add = dictionaryReadingComplement({ skip, ...prior });
const extra = { ...prior, ...add };

test('same licensed source and deterministic byte identity', () => {
  assert.equal(sha(source), '9605a24687dc8a24179089670e7ffa95cefa1a887b19ee7d951cb77dbc61aa74');
  assert.equal(sha(source), extra.audit.sourceHashes.skip.sha256);
  assert.equal(extra.pool, 'share_alike');
  assert.equal(add.dictionaryReadings.length, 3833);
  for (const row of add.dictionaryReadings) assert.equal(row.length, 3);
  assert.equal(sha(JSON.stringify(add.dictionaryReadings) + '\n'),
    'cc60d27ad8600f4fd1bb4f1883f8210258867748d524795f2b823750bc07c90e');
  if (process.argv.includes('--source-only')) {
    // Isolated source judge can use the admitted previous projection before regeneration.
    assert.equal(sha(input), 'afc5a15205f129813ce183d5e3ef81c46ffe83d265bb8c075d02e3c27b2f889e');
  } else {
    assert.deepEqual(prior.dictionaryReadings, add.dictionaryReadings);
    assert.deepEqual(prior.dictionaryReadingProjection, add.dictionaryReadingProjection);
    assert.equal(sha(input), 'e180334f611d322b74bc70fbc7f3146104ab495b188086fef412f20c589ab8dc');
    const manifest = JSON.parse(read('data/manifest.json'));
    const wall = JSON.parse(read('sky/star7/wall.json'));
    assert.equal(wall.sources.find((r) => r.path.endsWith('/reference-extra.json')).sha256, sha(input));
    assert.equal(manifest.poolFileDigests.share_alike['reference-extra.json'].sha256, sha(input));
  }
});

test('every pinned literal has the exact typed lists, in order, including source empties', () => {
  const rows = [];
  const counts = [0, 0, 0, 0];
  for (const entry of skip.entries) {
    const k = core.dictionaryKanjiRecord(extra, entry.literal, indexes);
    assert.equal(k.c, entry.literal);
    assert.deepEqual(k.on, entry.readings.on, entry.literal);
    assert.deepEqual(k.kun, entry.readings.kun, entry.literal);
    assert.deepEqual(k.meanings, entry.meanings, entry.literal);
    assert.equal(k.rad, entry.radical);
    assert.equal(k.st, entry.strokeCounts[0]);
    assert.equal(k.sourceVersion.archiveSha256, prior.audit.kanjiFacts.archiveSha256);
    counts[(k.on.length ? 2 : 0) + (k.kun.length ? 1 : 0)]++;
    rows.push([k.c, k.on, k.kun]);
  }
  assert.deepEqual(counts, [277, 159, 1968, 7980]);
  assert.equal(sha(JSON.stringify(rows) + '\n'), '8bffc849a86b7f2abd8dda9d4fb1d7a0bc10ad670d1d23cb670e90f227dcf4e5');
  for (const glyph of ['壩\uFE00', '壩壩', '壩 ', '\ud800', '劦']) {
    assert.equal(core.dictionaryKanjiRecord(extra, glyph, indexes), null);
  }
  assert.deepEqual(core.dictionaryKanjiRecord(extra, '隆').on, []);
  assert.deepEqual(core.dictionaryKanjiRecord(extra, '隆').on, ['リュウ']);
  assert.deepEqual(core.dictionaryKanjiRecord(extra, '碵').kun, []);
  assert.deepEqual(core.dictionaryKanjiRecord(extra, '㹠').kun, ['トン']);
  assert.deepEqual(core.dictionaryKanjiRecord(extra, '𡱖').kun, ['つび', 'くぼ']);
  const copy = core.dictionaryKanjiRecord(extra, '壩');
  copy.on.length = 0;
  copy.meanings[0] = 'changed';
  assert.deepEqual(core.dictionaryKanjiRecord(extra, '壩').on, ['ハ', 'ヘ']);
  assert.equal(core.dictionaryKanjiRecord(extra, '壩').meanings[0], 'embankment');
});

test('missing, duplicate, invalid, substituted or stale evidence cannot assert coverage', () => {
  const rows = extra.dictionaryReadings;
  const shape = { ...extra, dictionaryReadings: undefined };
  const swapped = rows.slice();
  swapped[0] = rows[1];
  for (const variant of [
    shape, { ...shape, dictionaryReadings: rows.slice(1) }, { ...shape, dictionaryReadings: swapped },
    { ...shape, dictionaryReadings: [[rows[0][0], ['!'], []], ...rows.slice(1)] },
    { ...extra, dictionaryReadingProjection: { ...extra.dictionaryReadingProjection, sha256: '0'.repeat(64) } },
    { ...extra, audit: { ...extra.audit, kanjiFacts: { ...extra.audit.kanjiFacts, release: 'stale' } } },
  ]) assert.equal(core.dictionaryKanjiRecord(variant, '壩', indexes), null);
  const stale = { ...indexes, provenance: { ...indexes.provenance, databaseVersion: 'stale' } };
  assert.equal(core.dictionaryKanjiRecord(extra, '壩', stale).st, null);
  const tampered = { ...skip, entries: skip.entries.map((e) => e.literal === '壩'
    ? { ...e, readings: { ...e.readings, on: ['ハ', 'バ'] } } : e) };
  assert.throws(() => dictionaryReadingComplement({ ...prior, skip: tampered }));
});

// Lift named, column-zero declarations from the host. Avoid booting the app.
const worlds = read('modules/worlds.mjs');
const studyHost = read('modules/study-host.mjs');
const app = read('corridor.js');
const sheet = read('modules/kanji-sheet.mjs');
function lift(text, names) {
  return names.map((name) => {
    const start = text.indexOf('\nfunction ' + name + '(');
    const end = text.indexOf('\n}', start);
    assert(start >= 0 && end > start, name);
    return text.slice(start, end + 2);
  }).join('\n');
}
function host(saved = []) {
  const S = { stack: [], taken: saved };
  const D = { kanji, referenceExtra: extra, kanjiIndexes: indexes };
  const fail = () => assert.fail('Unexpected network or SKIP load');
  const context = { D, S, window: { BunkiReferenceCore: core, BunkiSkipUI: { getKanji: () => null, ensureData: fail } },
    fetch: fail, referenceLibrary: null, buildWallKanjiRecord };
  const api = vm.runInNewContext([
    'let kanjiReferenceIndexFor = null, kanjiReferenceIndex = null;',
    'const finiteNumber = Number.isFinite, nonEmptyString = s => typeof s === "string" && s.length > 0;',
    lift(app, ['plainRecord', 'safeJsonValue', 'validKanjiRecord', 'retainedKanjiRecord',
      'kanjiReferenceRows', 'kanjiDisplayRecord', 'reviewVoiceTarget']),
    lift(studyHost, ['reviewKanjiReadings']),
    lift(worlds, ['kanjiReference', 'kanjiEntryRecord', 'strokeRoomRecord']),
    '({kanjiReference,kanjiDisplayRecord,kanjiEntryRecord,strokeRoomRecord,validKanjiRecord,retainedKanjiRecord,reviewVoiceTarget})',
  ].join('\n'), context);
  return { ...api, D, S };
}
function hero(display, ja, transient = null) {
  const doc = { createElement: () => ({
    dataset: {}, children: [], textContent: '', append(...values) { this.children.push(...values); },
  }) };
  const start = sheet.indexOf("  const kv = ksEl(doc, 'dl', 'kv kj-readings');");
  const end = sheet.indexOf('  hero.append(kv, meta);', start);
  assert(start >= 0 && end > start);
  const readText = (el) => el.textContent + el.children.map(readText).join('');
  const kv = vm.runInNewContext(lift(sheet, ['ksEl', 'ksTx']) + '\n' + sheet.slice(start, end) + '\nkv', {
    doc, display, deps: { tx: (j, e) => ja ? j : e, kanjiReadingsState: () => transient },
    retained: null, coreKanji: null, referenceRecord: transient ? null : display, skipRecord: null,
  });
  return kv.children.map(readText);
}
test('cold rare sheet, hero and save input agree without data from SKIP UI', () => {
  const h = host();
  const k = h.kanjiEntryRecord('壩');
  assert.deepEqual(hero({ on: [], kun: [] }, false, 'pending'), ['Readings', 'Loading…']);
  assert.deepEqual(hero({ on: [], kun: [] }, false, 'failed'), ['Readings', 'Readings are unavailable.']);
  assert.deepEqual(hero(k, false), ['on', 'ハ・ヘ', 'kun', 'せき']);
  assert.deepEqual(hero(k, true), ['音', 'ハ・ヘ', '訓', 'せき']);
  assert.match(hero(h.kanjiEntryRecord('㐆'), false).join(''), /lists no on or kun/);
  assert.match(hero(h.kanjiEntryRecord('碵'), true).join(''), /記載がありません/);
  assert.equal(h.reviewVoiceTarget({ t: 'kanji', id: '壩' }), null);
  assert.equal(h.reviewVoiceTarget({ t: 'kanji', id: '㐆' }), null);
  assert.deepEqual(plain(h.strokeRoomRecord('壩')), plain(k));
  assert.deepEqual(plain(h.kanjiEntryRecord('剝').joyoKun).map((s) => s.replaceAll('.', '')),
    extra.joyoKun.find((r) => r[0] === '剝')[1]);
  assert.deepEqual(plain(h.kanjiEntryRecord('上').lessonKun), kanji.上.kun);
  const controller = createKanjiSheetController(h);
  assert.deepEqual(plain(controller.resolveRecord('壩')), plain(k));
  const fallback = buildWallKanjiRecord('壩', {
    referenceRecord: k, wallData: { info: { 壩: ['ダ', 'よみ', 'wrong'] } }, kanjiIndexes: indexes,
  });
  assert.deepEqual(plain(fallback), plain(k));
  const { c, meanings, on, kun, st, rad, sourceVersion } = fallback;
  assert(h.validKanjiRecord({ version: 1, c, meanings, on, kun, st, rad, sourceVersion }, '壩'));
  assert.deepEqual(h.S.taken, []);
});
test('a saved answer from an earlier release remains authoritative, including empty lists', () => {
  const answer = { ...core.dictionaryKanjiRecord(extra, '壩', indexes), version: 1 };
  const record = { version: 1, c: '壩', meanings: ['saved gloss'], on: [], kun: [], st: 24, rad: 32,
    sourceVersion: { ...answer.sourceVersion, archiveSha256: '1'.repeat(64) } };
  const taken = [{ t: 'kanji', id: '壩', kanjiRecord: record }];
  const before = JSON.stringify(taken);
  const h = host(taken);
  for (const lookup of [h.kanjiEntryRecord, h.kanjiDisplayRecord, h.strokeRoomRecord, createKanjiSheetController(h).resolveRecord]) {
    const k = lookup('壩');
    assert.deepEqual(plain(k.meanings), ['saved gloss']);
    assert.deepEqual(plain(k.on), []);
    assert.deepEqual(plain(k.kun), []);
    assert.equal(k.sourceVersion.archiveSha256, record.sourceVersion.archiveSha256);
  }
  assert.equal(h.reviewVoiceTarget(taken[0]), null);
  assert.equal(JSON.stringify(taken), before);
});
