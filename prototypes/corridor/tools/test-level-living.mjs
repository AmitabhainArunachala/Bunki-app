// Run the real Living World host and entry resolver with in-memory data only.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLearningLevel, gradesFor, LEVELS, levelCode } from '../modules/learning-level.mjs';
import {
  acceptedReadings, cardIdentity, indexComparison, plainReadingPrompt, resolveLivingEntry, resolveSheetWord,
} from '../living-world/lw-data.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const app = read('corridor.js');
function declaration(name) {
  const start = app.indexOf('\nfunction ' + name + '(');
  const end = app.indexOf('\n}', start);
  assert.ok(start >= 0 && end > start, name);
  return app.slice(start, end + 2);
}
const source = [
  app.slice(app.indexOf('const KANA_VOWEL_ROWS ='), app.indexOf('function kanaReadingKey(')),
  ...['kataToHira', 'kanaReadingKey', 'discoveryWordGrade', 'livingWorldHost', 'livingVisitHost'].map(declaration),
  '({ visit: livingVisitHost, plain: livingWorldHost, grade: discoveryWordGrade })',
].join('\n');
function fixture(D, index = null, lines = []) {
  const level = createLearningLevel();
  const api = runInNewContext(source, {
    learningLevel: level, D, gradesFor, levelCode, KATA_TO_HIRA_OFFSET: 96, tx: (_, en) => en,
    currentRadicals: () => index, livingReadingLines: () => lines,
  });
  return { ...api, level };
}

test('all five stops offer distinct attested words for 学 without changing its answer or identity', () => {
  const data = key => JSON.parse(read('data/share_alike/' + key + '.json'));
  const D = { dict: data('dict').words, words: data('words').words, kanji: data('kanji').kanji };
  D.kanjiWords = { 学: Object.keys(D.dict).filter(w => w.includes('学')) };
  const { level, visit, grade, plain } = fixture(D);
  const original = resolveLivingEntry('学', plain());
  const examples = new Set();
  for (const code of LEVELS) {
    level.choose(code);
    const host = visit();
    const entry = resolveLivingEntry('学', host);
    const { word, reading } = entry.beginnerWord;
    assert.equal(grade(word, reading), code);
    assert.equal(reading, D.dict[word].r);
    assert.ok(entry.wordSpec.warmPassage.includes(word));
    assert.deepEqual(acceptedReadings(entry), acceptedReadings(original));
    assert.deepEqual(cardIdentity(entry), { kind: 'kanji', id: '学' });
    examples.add(word);
    const distractors = Array.from(host.findReadingDistractors('がっこう', 3, false));
    assert.equal(new Set(distractors).size, 3);
    assert.ok(!distractors.includes('がっこう'));
    const eligible = new Set(Object.keys(D.dict).filter(w => grade(w, D.dict[w].r) === code).map(w => D.dict[w].r));
    for (const r of distractors) assert.ok(eligible.has(r), code + ' ' + r);
    level.choose('all');
    assert.equal(host.findBeginnerWord('学').word, word, 'an in-progress visit is stable');
    assert.deepEqual(Array.from(host.findReadingDistractors('がっこう', 3)), distractors);
    assert.equal(visit().findBeginnerWord('学').word, original.beginnerWord.word);
  }
  assert.equal(examples.size, LEVELS.length);
});

test('homographs, explicit off-level entries and flagship challenges retain exact evidence', () => {
  const D = {
    kanji: { 年: { on: ['ネン'], kun: ['とし'], m: 'year' }, 一: { on: ['イチ'] } },
    kanjiWords: { 年: ['一昨年'] },
    dict: { 一昨年: { r: 'おととし', m: ['two years ago'], jlpt: 'N5' } },
    words: { 一昨年: { r: 'いっさくねん', jlpt: 2 } },
  };
  const lines = [{ text: '一昨年の話です。', proof: Object.freeze({ id: 1 }) },
    { text: '一昨年の冬でした。', proof: Object.freeze({ id: 2 }) }];
  const { level, visit } = fixture(D, null, lines);
  level.suggest({ level: 'N5' });
  level.preview('N2');
  assert.equal(visit().findBeginnerWord('年').reading, 'おととし');
  level.choose('N2');
  const host = visit();
  assert.equal(host.findBeginnerWord('年'), null, 'do not borrow the other reading’s grade');
  assert.deepEqual(Array.from(host.findReadingDistractors('ねん', 3)), []);
  const word = Object.freeze({
    id: '一昨年', term: '一昨年', reading: 'おととし', meaning: 'two years ago', identity: { kind: 'core' },
  });
  const exact = resolveSheetWord(word.term, word, host);
  assert.equal(exact.sheetWord, word);
  assert.deepEqual(acceptedReadings(exact), ['おととし']);
  assert.deepEqual(cardIdentity(exact), { kind: 'word', id: '一昨年' });
  assert.equal(plainReadingPrompt(exact, host), lines[1]);
  const flagship = resolveLivingEntry('清', host);
  assert.equal(flagship.term, '清水');
  assert.equal(flagship.reading, 'しみず');
  assert.ok(flagship.hasScene);
  level.choose('N5');
  assert.deepEqual(resolveLivingEntry('清', visit()), flagship);
});

test('project neighbours before ranking or limiting, preserve the selected kanji and check every radical', () => {
  // Synthetic rankings and grades isolate the ordering contract.
  const rows = [['学', 39], ['字', 39], ['季', 39], ['孫', 39], ['日', 72], ['月', 74]];
  const radInfo = { 39: { c: '子' }, 72: { c: '日' }, 74: { c: '月' } };
  const D = { dict: {}, words: {}, kanji: {}, radInfo, kanjiIndexes: { entries: {} } };
  const forms = new Map();
  for (const [ch, number] of rows) {
    const easy = ch === '学' || ch === '字';
    D.kanji[ch] = { m: ch, kk: easy ? '10級' : '2級', kr: easy ? 1 : 10, st: 7, parts: [] };
    D.kanjiIndexes.entries[ch] = { radicals: { classical: number } };
    forms.set(ch, { number, glyph: radInfo[number].c });
  }
  const table = {
    forKanji: ch => forms.get(ch),
    group: n => ({ chars: rows.filter(([, r]) => r === n).map(([c]) => c) }),
  };
  const { level, visit } = fixture(D, table);
  level.choose('N1');
  const host = visit();
  const entry = resolveLivingEntry('学', host);
  assert.deepEqual(entry.familyChars, ['学', '季', '孫']);
  assert.equal(host.findRadicalSiblings('子', '学', 1)[0].char, '季');
  const check = indexComparison(entry, host);
  assert.equal(check.answer, '季');
  assert.equal(new Set(check.choices.map(c => c.number)).size, 3);
  level.choose('N5');
  assert.deepEqual(resolveLivingEntry('学', visit()).familyChars, ['学', '字']);
  assert.deepEqual(indexComparison(entry, host), check);
  level.choose('N3');
  assert.deepEqual(resolveLivingEntry('学', visit()).familyChars, ['学']);
  assert.equal(indexComparison(entry, visit()), null);
});
