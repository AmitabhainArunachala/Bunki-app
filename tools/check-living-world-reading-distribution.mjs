// Full generated bank, not a uniformity test on repeated reshuffles of one question.
import console from 'node:console';
import { URL } from 'node:url';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import {
  acceptedReadings,
  cardIdentity,
  practisedInWord,
  resolveLivingEntry,
  resolveSheetWord,
} from '../prototypes/corridor/living-world/lw-data.mjs';
import { normalizeReadingAnswer as norm } from '../prototypes/corridor/modules/romaji-kana.mjs';
import { learnerGlosses } from '../prototypes/corridor/modules/word-guide.mjs';
import { kanjiExampleWord } from '../prototypes/corridor/modules/kanji-example-words.mjs';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';

const data = (name) =>
  JSON.parse(readFileSync(new URL('data/share_alike/' + name + '.json', CORRIDOR)));
const dict = data('dict').words,
  words = data('words').words,
  kanji = data('kanji').kanji;
const entries = data('dict-v2/index').entries;
const forms = new Map(),
  byReading = new Map();
function add(map, key, value) {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
}
for (const row of entries) {
  for (const name of new Set([row[1], ...row[4], ...row[5]])) add(forms, name, row);
}
for (const [term, record] of Object.entries(dict))
  if (record.r) add(byReading, norm(record.r), term);
const characters = Object.keys(kanji).filter((c) => kanjiExampleWord(c));
const bank = new Set(characters.map(kanjiExampleWord));
const D = {
  dict,
  words,
  kanji,
  dictionaryIndex: { entries },
  dictionaryBySeq: new Map(),
  dictionaryMode: 'main',
};
const declarations =
  corridorDeclarations('corridor.js', [
    'KATA_TO_HIRA_OFFSET',
    'kataToHira',
    'KANA_VOWEL_ROWS',
    'kanaReadingKey',
    'dictionaryRowBySeq',
    'kanjiReferenceIndexFor',
    'kanjiReferenceIndex',
    'kanjiReferenceRows',
    'livingWorldHost',
  ]) +
  '\n' +
  corridorDeclarations('living-world/lw-modal.mjs', ['readingChoices']);
const rows = (form) => forms.get(form) || [];
const {
  host: picker,
  options,
  sound,
} = compileFunction(
  declarations +
    '\nreturn { host: livingWorldHost(), options: readingChoices, sound: kanaReadingKey };',
  [
    'D',
    'dictionaryRowsForForm',
    'ensureDictionaryRowsForForm',
    'acceptedReadings',
    'normalizeReadingAnswer',
    'learnerGlosses',
  ],
)(D, rows, async (form) => rows(form), acceptedReadings, norm, learnerGlosses);
const lookup = (entry, single = false) =>
  host.findReadingDistractors(entry.reading, 3, single, entry);
// Use the app's word/kanji readers without the scene, graphics or sentence hosts.
const host = {
  getWord: picker.getWord,
  getKanji: picker.getKanji,
  findReadingDistractors: picker.findReadingDistractors,
  findBeginnerWord: (c) => picker.getWord(kanjiExampleWord(c)),
};
const positions = [0, 0, 0, 0],
  triples = new Set(),
  endings = [],
  exposed = [];
let same = 0,
  similar = 0,
  shared = 0,
  near = 0;
function audit(entry, pool) {
  const { term, reading, sheetWord } = entry;
  const target = norm(reading);
  const quiz = options(entry, pool);
  if (!quiz.length) {
    assert.ok(pool.length < 3, term + ' discarded a complete dictionary pool');
    return [];
  }
  const labels = quiz.map((q) => q.label);
  assert.ok(
    labels.every((x) => /^[ぁ-ゖー]+$/.test(x)),
    term + ' mixed script ' + labels,
  );
  assert.equal(new Set(labels.map(sound)).size, labels.length, term + ' duplicated sound');
  assert.deepEqual(
    quiz.filter((o) => o.label === target),
    [{ reading, label: target }],
    term + ' lost original',
  );
  const forbidden = new Set();
  const ban = (r) => {
    if (r) forbidden.add(sound(norm(r)));
  };
  acceptedReadings(entry).forEach(ban);
  for (const form of new Set([term, sheetWord?.id].filter(Boolean))) {
    for (const rec of [dict[form], words[form]]) {
      ban(rec?.r);
      rec?.altReadings?.forEach(ban);
    }
    for (const row of rows(form)) row[5].forEach(ban);
    for (const r of [...(kanji[form]?.on || []), ...(kanji[form]?.kun || [])]) {
      ban(r.split('.')[0]);
      ban(r.replaceAll('.', ''));
    }
  }
  for (const x of labels.filter((x) => x !== target)) {
    assert.ok(byReading.has(x), term + ' invented ' + x);
    assert.ok(!forbidden.has(sound(x)), term + ' attested alternate ' + x);
  }
  return labels;
}

assert.ok(bank.size >= 1000, 'expected the real generated word bank');
for (const term of bank) {
  const entry = resolveLivingEntry(term, host);
  assert.ok(entry?.reading, 'missing answer ' + term);
  const pool = await lookup(entry);
  const labels = audit(entry, pool),
    answer = norm(entry.reading);
  assert.equal(labels.length, 4, term + ' lacks three distinct distractors');
  assert.deepEqual(
    options(entry, pool).map((q) => q.label),
    labels,
    term + ' unstable order',
  );
  positions[labels.indexOf(answer)]++;
  const others = labels.filter((x) => x !== answer);
  triples.add(others.slice().sort().join(','));
  if (others.every((x) => Math.abs(x.length - answer.length) <= 1)) near++;
  if (others.filter((x) => x.length === answer.length).length >= 2) same++;
  const alike = (x) =>
    x[0] === answer[0] ||
    x.at(-1) === answer.at(-1) ||
    [...answer].filter((c, i) => c === x[i]).length >= 2;
  if (others.filter(alike).length >= 2) similar++;
  if (
    others.some((x) =>
      byReading.get(x).some((w) => w !== term && [...term].some((c) => kanji[c] && w.includes(c))),
    )
  )
    shared++;
  const suffix = term.match(/[ぁ-ゖー]+$/)?.[0];
  if (suffix && answer.endsWith(suffix)) {
    endings.push(term);
    if (!others.some((x) => x.endsWith(suffix))) exposed.push(term);
  }
  if (term === '場合') {
    assert.ok(others.every(alike));
    assert.ok(!others.some((r) => ['ええ', 'おかし', 'おかね'].includes(r)));
    console.log(term, labels.join(' / '));
  }
}
const n = bank.size;
console.log(
  JSON.stringify({
    kanji: characters.length,
    words: n,
    positions,
    triples: triples.size,
    withinOne: near,
    atLeastTwoEqualLength: same,
    atLeastTwoSoundMatches: similar,
    atLeastOneSharedKanji: shared,
    visibleEndings: endings.length,
    exposed,
  }),
);
assert.ok(
  positions.every((x) => x >= n * 0.19 && x <= n * 0.31),
  'answer position skew ' + positions,
);
assert.ok(triples.size >= n * 0.85, 'repeated sets of wrong answers');
assert.ok(near >= n * 0.98 && same >= n * 0.9, 'poor length match');
assert.ok(similar >= n * 0.86 && shared >= n * 0.62, 'weak sound or character match');
assert.ok(
  endings.length > 100 && exposed.length <= endings.length * 0.035,
  'visible endings give answers away',
);

const choice = (term, reading, id = term, seq = '') => ({
  term,
  id,
  reading,
  seq,
  meaning: 'selected',
  identity: { kind: seq ? 'seq' : 'core', seq, reading },
});
const mixed = Object.entries(dict).filter(
  ([w, r]) => /\p{Script=Han}/u.test(w) && /[ァ-ヶ]/.test(r.r),
);
assert.ok(mixed.length >= 100);
const mixedSizes = [0, 0, 0, 0, 0],
  hints = [];
for (const [term, rec] of mixed) {
  const word = Object.freeze(choice(term, rec.r));
  const e = resolveSheetWord(term, word, host);
  assert.equal(e.sheetWord, word);
  assert.equal(e.reading, rec.r);
  const pool = await lookup(e);
  const labels = audit(e, pool);
  assert.equal(labels.length, pool.length === 3 ? 4 : 0, term + ' incomplete options');
  if (!labels.length) hints.push(term);
  const healthy = options(e, ['いっこう', 'まなび', 'かんじ', 'けいけん', 'かいわ']);
  assert.deepEqual(
    healthy.filter((o) => o.reading === rec.r),
    [{ reading: rec.r, label: norm(rec.r) }],
  );
  assert.ok(healthy.every((o) => !/[ァ-ヶ]/.test(o.label)));
  mixedSizes[labels.length]++;
}
console.log(JSON.stringify({ mixed: mixed.length, mixedSizes, hints }));
assert.ok(hints.length <= 1, 'unexpected short mixed pools ' + hints);
assert.ok(
  hints.every((t) => t === '新型コロナウイルス感染症'),
  'lost mixed-script quiz ' + hints,
);
assert.equal(mixedSizes[4] + hints.length, mixed.length);

for (const c of ['場', '組', '林', '地', '語', '参', '清', '上']) {
  const e = practisedInWord(resolveLivingEntry(c, host), host);
  if (e.term !== c) assert.deepEqual(cardIdentity(e), { kind: 'word', id: e.term });
  audit(e, await lookup(e, e.term === c));
}
for (const c of ['生', '行', '下', '水', '空', '金']) {
  const e = resolveLivingEntry(c, { ...host, findBeginnerWord: () => null });
  if (e.term !== c) continue;
  assert.deepEqual(cardIdentity(e), { kind: 'kanji', id: c });
  audit(e, await lookup(e, true));
}
// A selected row, a different spelling, and a listed alternate each forbid a different first-round answer.
const term = '場合',
  word = choice(term, 'ばあい', '別表記', '90000001');
const entry = resolveSheetWord(term, word, host);
assert.equal(resolveSheetWord('別物', word, host), null);
assert.deepEqual(await lookup({ ...entry, sheetWord: { ...word, term: '別物' } }), []);
const [a, b, c] = await lookup(entry);
entry.altReadings = [a];
D.dictionaryBySeq.set(word.seq, [word.seq, term, '', '', [term], [b]]);
forms.set(word.id, [[99, word.id, '', '', [word.id], [c]]]);
const replaced = await lookup(entry);
assert.equal(replaced.length, 3);
assert.ok(
  replaced.every((x) => ![a, b, c].includes(x)),
  'alternate, sequence or alias leak',
);
D.dictionaryMode = 'worker';
assert.deepEqual(await lookup(entry), replaced, 'cold worker and warm main index disagree');
assert.deepEqual(options(entry, [entry.reading, a, 'バアイ', '', {}, false]), []);
assert.deepEqual(cardIdentity(entry), { kind: 'word', id: word.id });
console.log(
  'PASS. Full bank, mixed labels, aliases, alternate readings, standalone and word identities.',
);
