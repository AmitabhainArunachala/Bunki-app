/** Pure course and native record-root contract checks. No browser or storage.
 * Run: node --test prototypes/corridor/tools/test-kanji-course.mjs
 * Uses the repository's TypeScript parser solely to extract actual corridor
 * validators. NODE_PATH may point to an existing checkout's dependencies.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { courseWords } from './course-word-lines.mjs';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { owns } from '../modules/host.mjs';

const require = createRequire(import.meta.url);
const course = require('../kanji-course.js');
const legacyUnits = () => course.listUnits().slice(0, 12);
const ts = require('typescript');
const read = relative => readFileSync(new URL(relative, import.meta.url), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));
const wordsText = read('../data/share_alike/words.json');
const kanjiText = read('../data/share_alike/kanji.json');
const words = courseWords(JSON.parse(wordsText).words);
const kanji = JSON.parse(kanjiText).kanji;
const sha = value => createHash('sha256').update(value).digest('hex');
const source = read('../corridor.js');
const ast = ts.createSourceFile('corridor.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const declarations = new Map();
for (const statement of ast.statements) {
  if (ts.isFunctionDeclaration(statement) && statement.name) declarations.set(statement.name.text, statement.getText(ast));
  if (ts.isVariableStatement(statement)) {
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name)) declarations.set(declaration.name.text, `const ${declaration.getText(ast)};`);
    }
  }
}
const roots = ast.statements.flatMap(statement => ts.isVariableStatement(statement)
  ? [...statement.declarationList.declarations] : []).find(declaration => declaration.name.getText(ast) === 'STORE_ROOT_VALIDATORS');
assert.ok(roots && ts.isObjectLiteralExpression(roots.initializer), 'actual native root validator object');
const rootProperties = roots.initializer.properties.filter(property =>
  ['obslog', 'lessonsDone'].includes(property.name.getText(ast)));
assert.equal(rootProperties.length, 2);
const names = ['plainRecord', 'finiteNumber', 'nonEmptyString', 'optional',
  'safeJsonValue', 'validObservationRow', 'validLessonResult'];
const context = vm.createContext({ owns });
vm.runInContext(`${names.map(name => {
  assert.ok(declarations.has(name), `native function ${name}`);
  return declarations.get(name);
}).join('\n')}
const selectedRoots = {${rootProperties.map(property => property.getText(ast)).join(',')}};
globalThis.native = {
  observation: validObservationRow,
  lesson: validLessonResult,
  roots: value => selectedRoots.obslog(value.obslog) && selectedRoots.lessonsDone(value.lessonsDone)
};`, context);
const native = context.native;
const allCorrect = run => {
  let next = run;
  while (!next.complete) next = course.answer(next, course.currentPrompt(next).acceptedAnswers[0]);
  return next;
};
const completeWith = (run, answers) => {
  let next = run;
  for (const action of answers) {
    if (action === 'skip') next = course.skip(next);
    else if (action === 'reveal') next = course.reveal(next);
    else if (action === 'wrong') {
      const prompt = course.currentPrompt(next);
      next = course.answer(next, prompt.kind === 'meaning'
        ? prompt.choices.find(choice => choice.id !== prompt.answerId).id : 'ちがう');
    } else next = course.answer(next, course.currentPrompt(next).acceptedAnswers[0]);
  }
  return next;
};

test('exact twelve-unit/48-character inventory and all primary/alternate word answers are attested', () => {
  const units = legacyUnits();
  assert.deepEqual(units.map(unit => unit.id), ['shapes', 'outlines', 'combinations', 'marks', 'sound-clues', 'word-readings',
    'numbers', 'positions', 'directions', 'daily-actions', 'nature', 'more-actions']);
  assert.equal(units.flatMap(unit => unit.targets).map(target => target.kanji).join(''),
    '木林森本人入大休日月明田土天未末青清晴情生学先行一二三四上下左右東西南北食飲見聞山水火雨出来読書');
  assert.equal(new Set(units.flatMap(unit => unit.targets.map(target => target.kanji))).size, 48);
  assert.equal(sha(wordsText), course.catalog().sources.words.sha256);
  assert.equal(sha(kanjiText), course.catalog().sources.kanji.sha256);
  let wordCount = 0;
  for (const [index, unit] of units.entries()) {
    assert.equal(unit.targets.length, 4);
    assert.equal(unit.revision, index < 6 ? 2 : 3);
    assert.equal(new Set(unit.prerequisites).size, unit.prerequisites.length);
    assert.ok(unit.prerequisites.every(id => units.slice(0, index).some(previous => previous.id === id)));
    for (const target of unit.targets) {
      assert.equal(target.meaning, kanji[target.kanji].m);
      assert.ok(target.examples.length >= 1);
      assert.ok(target.examples.every(example => example.wordKey !== target.wordKey));
      for (const example of [target, ...target.examples]) {
        assert.ok(words[example.wordKey], example.wordKey);
        assert.ok(example.wordKey.includes(target.kanji), `${target.kanji} occurs in ${example.wordKey}`);
        assert.ok(example.wordMeaning.trim(), `${example.wordKey} has an attested nonempty gloss`);
        assert.equal(example.wordMeaning, words[example.wordKey].g);
        assert.deepEqual(example.readings, words[example.wordKey].r.split(';').map(value => value.trim()));
        assert.ok(example.readings.every(reading => reading.trim().length > 0));
        wordCount++;
      }
      assert.deepEqual(target.writing, { optional: true, assessment: 'self-comparison' });
    }
  }
  assert.equal(wordCount, 97);
});

test('original units retain exact authored content and r2 sessions when the catalog expands', () => {
  const originalUnits = legacyUnits().slice(0, 6).map(({ revision, ...unit }) => {
    assert.equal(revision, 2);
    return unit;
  });
  // Canonical JSON of all six units from accepted 1eddfdb3, before per-unit revisions.
  assert.equal(sha(JSON.stringify(originalUnits)), '50124294c857b7a2bbf93eccb40ea4ea60c388a3066345da4dd785c9a5593fd3');
  assert.equal(course.catalog().id, 'kanji-foundations-24', 'stable persisted course identity');
  assert.equal(course.catalog().revision, 4);
  const legacyRun = {
    schemaVersion: 1, courseId: 'kanji-foundations-24', revision: 2, unitId: 'shapes', mode: 'check',
    targets: ['meaning', 'reading'],
    promptIds: ['shapes/木/meaning', 'shapes/木/reading', 'shapes/林/meaning', 'shapes/林/reading',
      'shapes/森/meaning', 'shapes/森/reading', 'shapes/本/meaning', 'shapes/本/reading'],
    responses: [{ promptId: 'shapes/木/meaning', action: 'answer', value: '木' }],
    cursor: 1, complete: false,
  };
  const before = clone(legacyRun);
  assert.equal(course.currentPrompt(legacyRun).id, 'shapes/木/reading');
  const resumed = course.answer(legacyRun, 'き');
  assert.equal(resumed.revision, 2);
  assert.equal(course.summary(resumed).correct, 2);
  assert.deepEqual(legacyRun, before);
  for (const unit of legacyUnits()) {
    assert.equal(course.createRun(unit.id).revision, unit.revision);
    assert.equal(course.lessonId(unit.id, 'meaning'), `kanji-foundations-24:r${unit.revision}:${unit.id}:meaning`);
    const wrongRevision = { ...clone(course.createRun(unit.id)), revision: unit.revision === 2 ? 3 : 2 };
    assert.throws(() => course.currentPrompt(wrongRevision), /run-invalid/);
  }
});

test('character lookup returns only its exact authored unit and immutable counts include word examples', () => {
  assert.deepEqual(course.counts(), { units: 13, characters: 51, wordExamples: 103 });
  assert.strictEqual(course.counts(), course.catalog().counts);
  assert.ok(Object.isFrozen(course.counts()));
  for (const unit of legacyUnits()) {
    for (const target of unit.targets) {
      assert.strictEqual(course.unitForCharacter(target.kanji), unit);
      assert.ok(Object.isFrozen(course.unitForCharacter(target.kanji).targets));
    }
  }
  for (const input of ['川', '角', '未来', ' 木 ', '', null, undefined, 1, {}, ['木']]) {
    assert.equal(course.unitForCharacter(input), null, 'absent/support/malformed input has no invented unit');
  }
});

test('reference-assisted previews become practice without losing answers, cursor, unit revision or evidence', () => {
  for (const unitId of ['shapes', 'numbers']) {
    let preview = course.createRun(unitId, { mode: 'preview' });
    preview = completeWith(preview, ['correct', 'wrong', 'reveal']);
    const before = clone(preview);
    const practice = course.asPractice(preview);
    assert.equal(practice.mode, 'check');
    assert.equal(practice.revision, course.getUnit(unitId).revision);
    assert.deepEqual(practice, { ...before, mode: 'check' });
    assert.deepEqual(preview, before);
    assert.deepEqual(course.summary(practice), { ...course.summary(preview), mode: 'check' });
    assert.equal(course.currentPrompt(practice).id, course.currentPrompt(preview).id);
    assert.deepEqual(course.toLessonEvidence(allCorrect(practice), 1000),
      course.toLessonEvidence(allCorrect(preview), 1000));
    assert.ok(Object.isFrozen(practice.responses[0]));
    assert.strictEqual(course.asPractice(practice), practice);
    const repair = course.retry(allCorrect(preview));
    assert.strictEqual(course.asPractice(repair), repair);
    const copied = clone(preview);
    copied.revision = 99;
    assert.throws(() => course.asPractice(copied), /run-invalid/);
  }
  assert.throws(() => course.asPractice(null), /run-invalid/);
  const badCursor = { ...clone(course.createRun('shapes')), cursor: 7 };
  assert.throws(() => course.asPractice(badCursor), /cursor-invalid/);
});

test('catalog withholds explanations, source transfer and delayed-memory claims', () => {
  assert.equal(course.catalog().sourceTransfer.enabled, false);
  assert.equal(course.catalog().sourceTransfer.status, 'candidate-only');
  assert.equal(course.catalog().explanations.enabled, false);
  assert.ok(Object.isFrozen(course.catalog().units[0].targets[0].readings));
  assert.throws(() => course.listUnits().push({}));
  assert.throws(() => course.getUnit('missing'), /unit-unknown/);
});

test('editorial word meanings are explicit selections while raw glosses and readings remain attested', () => {
  const selected = {
    '未来': 'future',
    '先': 'before; ahead',
    '先生': 'teacher',
    '情報': 'information',
    '学校': 'school',
    '上': 'above; top',
    '出る': 'to go out; to leave',
    '左右': 'left and right',
    '東西': 'East and West',
  };
  const records = legacyUnits().flatMap(unit =>
    unit.targets.flatMap(target => [target, ...target.examples]));
  assert.deepEqual(Object.fromEntries(records.filter(record => Object.hasOwn(record, 'displayMeaning'))
    .map(record => [record.wordKey, record.displayMeaning])), selected);
  assert.equal(records.filter(record => Object.hasOwn(record, 'displayMeaning')).length, 10,
    'all selected occurrences are covered, including both 左右 alternate examples');
  for (const record of records) {
    assert.equal(record.wordMeaning, words[record.wordKey].g, record.wordKey);
    assert.deepEqual(record.readings, words[record.wordKey].r.split(';').map(value => value.trim()));
    if (Object.hasOwn(selected, record.wordKey)) {
      assert.equal(record.displayMeaning, selected[record.wordKey]);
      assert.notEqual(record.displayMeaning, record.wordMeaning);
    }
  }
  for (const unit of legacyUnits()) {
    let run = course.createRun(unit.id);
    while (!run.complete) {
      const prompt = course.currentPrompt(run);
      assert.equal(prompt.wordMeaning, words[prompt.wordKey].g);
      assert.equal(prompt.displayMeaning, selected[prompt.wordKey] || prompt.wordMeaning);
      run = course.answer(run, prompt.acceptedAnswers[0]);
    }
  }
  const before = course.getUnit('word-readings').targets.find(target => target.id === '先');
  assert.equal(before.meaning, 'Before', 'character keyword is distinct from the selected word meaning');
  assert.equal(before.examples[0].displayMeaning, 'teacher', 'editorial selection also reaches the teaching example');
});

test('teaching-gloss corrections retain all 96 graded prompts, lesson IDs and unit revisions', () => {
  assert.equal(course.catalog().revision, 4);
  const graded = [];
  for (const unit of legacyUnits()) {
    let run = course.createRun(unit.id);
    while (!run.complete) {
      const prompt = { ...course.currentPrompt(run) };
      delete prompt.displayMeaning;
      graded.push({ lessonId: course.lessonId(unit.id, prompt.kind), revision: run.revision, ...prompt });
      run = course.answer(run, prompt.acceptedAnswers[0]);
    }
    assert.equal(course.summary(run).targets.meaning.correct, 4);
    assert.equal(course.summary(run).targets.reading.correct, 4);
  }
  assert.equal(graded.length, 96);
  // Actual pre-correction prompt contract at accepted slice-3 head 0186490e.
  assert.equal(sha(JSON.stringify(graded)), 'eea2d371bc4e12e1ea00bbfdcde279ede1ed5ea62d5629d23ac3c9abff7c0410');
});

test('original revision two lesson IDs do not reuse or replace revision one observations and scores', () => {
  const legacy = { obslog: [], lessonsDone: {} };
  const fresh = { obslog: [], lessonsDone: {} };
  for (const unit of legacyUnits().slice(0, 6)) {
    const run = course.createRun(unit.id);
    const oldRun = { ...clone(run), revision: 1 };
    assert.throws(() => course.currentPrompt(oldRun), /run-invalid/);
    const evidence = clone(course.toLessonEvidence(allCorrect(run), 2000));
    fresh.obslog.push(...evidence.obslog);
    Object.assign(fresh.lessonsDone, evidence.lessonsDone);
    for (const kind of ['meaning', 'reading']) {
      const id = `kanji-foundations-24:r2:${unit.id}:${kind}`;
      assert.equal(course.lessonId(unit.id, kind), id);
      const oldId = id.replace(':r2:', ':r1:');
      legacy.lessonsDone[oldId] = { score: 1, total: 4, ts: 1000 };
      legacy.obslog.push([1000, 'lesson', 'kanji:木', 1, oldId]);
    }
  }
  const before = clone(legacy);
  const merged = {
    obslog: [...legacy.obslog, ...fresh.obslog],
    lessonsDone: { ...legacy.lessonsDone, ...fresh.lessonsDone },
  };
  assert.equal(Object.keys(fresh.lessonsDone).length, 12);
  assert.equal(Object.keys(merged.lessonsDone).length, 24);
  for (const [id, score] of Object.entries(legacy.lessonsDone)) assert.deepEqual(merged.lessonsDone[id], score);
  assert.deepEqual(legacy, before);
  assert.ok(fresh.obslog.every(row => row[4].includes(':r2:')));
  assert.equal(native.roots(merged), true, 'actual native validators retain both curriculum revisions');
});

test('meaning choices use a finite explicit nonoverlapping keyword set, independent of word translation', () => {
  for (const unit of legacyUnits()) {
    let run = course.createRun(unit.id, { targets: ['meaning'] });
    while (!run.complete) {
      const prompt = course.currentPrompt(run);
      assert.equal(prompt.kind, 'meaning');
      assert.equal(prompt.scope, 'selected-character-keyword');
      assert.equal(prompt.choices.length, 4);
      assert.equal(new Set(prompt.choices.map(choice => choice.id)).size, 4);
      assert.equal(new Set(prompt.choices.map(choice => choice.label)).size, 4);
      assert.equal(prompt.choices.filter(choice => choice.id === prompt.answerId).length, 1);
      // Known semantically overlapping pairs must never be competing answers.
      const choiceIds = prompt.choices.map(choice => choice.id);
      assert.ok(!(choiceIds.includes('林') && choiceIds.includes('森')));
      assert.ok(!(choiceIds.includes('明') && choiceIds.includes('晴')));
      run = course.answer(run, prompt.answerId);
    }
    assert.equal(course.summary(run).targets.meaning.correct, 4);
  }
  const prompt = course.currentPrompt(course.createRun('word-readings', { targets: ['meaning'] }));
  assert.equal(prompt.correctAnswer, 'Life');
  assert.equal(prompt.wordMeaning, 'to live');
  assert.throws(() => course.answer(course.createRun('shapes'), 'invented choice'), /choice-invalid/);
});

test('new groups contrast distinct keywords and accept only the selected target choice', () => {
  const expected = [
    ['One', 'Two', 'Three', 'Four'],
    ['Above', 'Below', 'Left', 'Right'],
    ['East', 'West', 'South', 'North'],
    ['Eat', 'Drink', 'See', 'Hear'],
    ['Mountain', 'Water', 'Fire', 'Rain'],
    ['Exit', 'Come', 'Read', 'Write'],
  ];
  for (const [index, unit] of legacyUnits().slice(6).entries()) {
    assert.deepEqual(unit.targets.map(target => target.meaning), expected[index]);
    let run = course.createRun(unit.id, { targets: ['meaning'] });
    while (!run.complete) {
      const prompt = course.currentPrompt(run);
      assert.deepEqual([...prompt.choices.map(choice => choice.label)].sort(), [...expected[index]].sort());
      for (const choice of prompt.choices) {
        assert.equal(course.summary(course.answer(run, choice.id)).results.at(-1).status,
          choice.id === prompt.targetId ? 'correct' : 'wrong');
      }
      run = course.answer(run, prompt.answerId);
    }
  }
});

test('new unit evidence uses r3 and missed-only repairs preserve its full score', () => {
  const run = completeWith(course.createRun('more-actions'),
    ['correct', 'wrong', 'wrong', 'correct', 'correct', 'correct', 'correct', 'correct']);
  const original = course.toLessonEvidence(run, 1000);
  const meaningId = 'kanji-foundations-24:r3:more-actions:meaning';
  const readingId = 'kanji-foundations-24:r3:more-actions:reading';
  assert.deepEqual(Object.keys(original.lessonsDone), [meaningId, readingId]);
  assert.equal(original.lessonsDone[meaningId].score, 3);
  assert.equal(original.lessonsDone[readingId].score, 3);
  const repair = course.retry(run);
  assert.equal(repair.revision, 3);
  assert.deepEqual(repair.promptIds, ['more-actions/出/reading', 'more-actions/来/meaning']);
  const delta = course.toLessonEvidence(allCorrect(repair), 2000);
  assert.deepEqual(delta.lessonsDone, {});
  assert.deepEqual(delta.obslog.map(row => row[4]), [`${readingId}:missed`, `${meaningId}:missed`]);
  assert.equal(native.roots(clone(original)), true);
  assert.equal(native.roots(clone(delta)), true);
});

test('confusable marks and sound-clue siblings are actual wrong alternatives, not accepted synonyms', () => {
  const keywords = { '未': 'Un-', '末': 'End', '青': 'Blue', '清': 'Pure', '晴': 'Clear Up', '情': 'Feelings' };
  const family = ['青', '清', '晴', '情'];
  for (const unitId of ['marks', 'sound-clues']) {
    let run = course.createRun(unitId, { targets: ['meaning'] });
    while (!run.complete) {
      const prompt = course.currentPrompt(run);
      if (Object.hasOwn(keywords, prompt.targetId)) {
        const required = family.includes(prompt.targetId) ? family : ['未', '末'];
        for (const id of required) {
          assert.ok(prompt.choices.some(choice => choice.id === id && choice.label === keywords[id]));
        }
        assert.equal(prompt.correctAnswer, keywords[prompt.targetId]);
        assert.deepEqual(prompt.acceptedAnswers, [prompt.targetId]);
        for (const choice of prompt.choices) {
          const result = course.summary(course.answer(run, choice.id)).results.at(-1);
          assert.equal(result.status, choice.id === prompt.targetId ? 'correct' : 'wrong');
        }
      }
      run = course.answer(run, prompt.answerId);
    }
  }
});

test('all lesson prompts have exact scope, target identity and independent results', () => {
  let run = course.createRun('shapes');
  assert.equal(run.cursor, 0);
  assert.equal(run.promptIds.length, 8);
  assert.equal(course.currentPrompt(run).targetId, '木');
  run = completeWith(run, ['correct', 'wrong', 'wrong', 'correct', 'correct', 'correct', 'correct', 'correct']);
  const result = course.summary(run);
  assert.equal(result.complete, true);
  assert.equal(result.targets.meaning.correct, 3);
  assert.equal(result.targets.reading.correct, 3);
  assert.deepEqual(result.missedPromptIds, ['shapes/木/reading', 'shapes/林/meaning']);
  assert.equal(course.currentPrompt(run), null);
  assert.throws(() => course.answer(run, '木'), /run-complete/);
});

test('reading accepts both attested 行く variants, folded kana and surrounding whitespace', () => {
  for (const response of ['いく', 'ゆく', '  イク  ', 'ﾕｸ']) {
    let run = course.createRun('word-readings', { targets: ['reading'] });
    for (let i = 0; i < 3; i++) run = course.answer(run, course.currentPrompt(run).acceptedAnswers[0]);
    assert.deepEqual(course.currentPrompt(run).acceptedAnswers, ['いく', 'ゆく']);
    run = course.answer(run, response);
    assert.equal(course.summary(run).targets.reading.correct, 4);
  }
  const run = course.answer(course.createRun('shapes', { targets: ['reading'] }), 'ki');
  assert.equal(course.summary(run).targets.reading.wrong, 1, 'romanized guess is not quietly transliterated');
});

test('reading checks whole word, not only the target character syllable', () => {
  const run = course.answer(course.createRun('combinations', { targets: ['reading'] }), 'にち');
  assert.equal(course.summary(run).targets.reading.wrong, 1);
  assert.equal(course.summary(run).results[0].correctAnswer, 'にちようび');
});

test('reveal and self-reported skip grant no answer observation or completion credit', () => {
  const run = completeWith(course.createRun('shapes', { mode: 'preview' }),
    ['skip', 'reveal', 'correct', 'correct', 'correct', 'correct', 'correct', 'correct']);
  const result = course.summary(run);
  assert.equal(result.mode, 'preview');
  assert.equal(result.correct, 6);
  assert.equal(result.targets.meaning.skipped, 1);
  assert.equal(result.targets.reading.revealed, 1);
  assert.deepEqual(result.skippedPromptIds, ['shapes/木/meaning']);
  assert.deepEqual(result.missedPromptIds, ['shapes/木/reading']);
  const evidence = course.toLessonEvidence(run, 1000);
  assert.equal(evidence.obslog.length, 6);
  assert.deepEqual(evidence.lessonsDone, {});
  assert.ok(evidence.obslog.every(row => !['kanji:木', 'word:木'].includes(row[2])));
  assert.deepEqual(course.retry(run).promptIds, ['shapes/木/reading']);
});

test('all-skipped session creates zero evidence and no repair; partial run cannot serialize', () => {
  let run = course.createRun('outlines');
  assert.throws(() => course.toLessonEvidence(run, 1000), /run-incomplete/);
  assert.throws(() => course.retry(run), /run-incomplete/);
  while (!run.complete) run = course.skip(run);
  assert.deepEqual(course.toLessonEvidence(run, 1000), { obslog: [], lessonsDone: {} });
  assert.equal(course.retry(run), null);
});

test('missed-only repair preserves original run, previous scores and unrelated canonical roots', () => {
  const original = completeWith(course.createRun('shapes'), ['wrong', 'reveal', 'correct', 'correct', 'correct', 'correct', 'correct', 'correct']);
  const originalBytes = JSON.stringify(original);
  const first = course.toLessonEvidence(original, 1000);
  assert.deepEqual(first.lessonsDone[course.lessonId('shapes', 'meaning')], { score: 3, total: 4, ts: 1000 });
  assert.ok(!Object.hasOwn(first.lessonsDone, course.lessonId('shapes', 'reading')));
  const repair = allCorrect(course.retry(original));
  assert.equal(repair.promptIds.length, 2);
  const delta = course.toLessonEvidence(repair, 2000);
  assert.deepEqual(delta.lessonsDone, {});
  assert.ok(delta.obslog.every(row => row[4].endsWith(':missed')));
  const previous = { v: 1, taken: [{ t: 'kanji', id: '木' }], srs: { 'kanji:木': { original: true } },
    revlog: [['retained']], lessonsDone: { ...first.lessonsDone, other: { score: 2, total: 4, ts: 500 } }, obslog: first.obslog };
  const before = clone(previous);
  const merged = { ...previous, lessonsDone: { ...previous.lessonsDone, ...delta.lessonsDone }, obslog: [...previous.obslog, ...delta.obslog] };
  assert.deepEqual(previous, before);
  assert.deepEqual(merged.lessonsDone, previous.lessonsDone);
  for (const key of ['taken', 'srs', 'revlog']) assert.strictEqual(merged[key], previous[key]);
  assert.equal(JSON.stringify(original), originalBytes);
});

test('native corridor observation and completion validators accept JSON-round-tripped evidence', () => {
  for (const unit of legacyUnits()) {
    const run = allCorrect(course.createRun(unit.id));
    const evidence = clone(course.toLessonEvidence(run, 1760000000000));
    assert.equal(native.roots(evidence), true);
    assert.equal(evidence.obslog.length, 8);
    assert.equal(Object.keys(evidence.lessonsDone).length, 2);
    assert.ok(evidence.obslog.every(native.observation));
    assert.ok(Object.values(evidence.lessonsDone).every(native.lesson));
    assert.deepEqual(evidence.obslog.map(row => row[4]), unit.targets.flatMap(() => [
      course.lessonId(unit.id, 'meaning'), course.lessonId(unit.id, 'reading'),
    ]));
  }
  const evidence = clone(course.toLessonEvidence(allCorrect(course.createRun('shapes')), 1234));
  evidence.obslog[0][3] = 4;
  assert.equal(native.roots(evidence), false, 'actual parser rejects an invented lesson grade');
  evidence.obslog[0][3] = 3;
  evidence.lessonsDone[course.lessonId('shapes', 'reading')].score = '4';
  assert.equal(native.roots(evidence), false, 'actual parser rejects nonnumeric score');
});

test('input objects, prior runs and copied JSON runs remain unchanged through transitions', () => {
  const options = { mode: 'check', targets: ['reading', 'meaning'] }, beforeOptions = clone(options);
  const run = course.createRun('shapes', options), beforeRun = JSON.stringify(run);
  const copied = clone(run), copiedBefore = clone(copied);
  const next = course.answer(copied, course.currentPrompt(copied).answerId);
  assert.deepEqual(options, beforeOptions);
  assert.deepEqual(copied, copiedBefore);
  assert.equal(JSON.stringify(run), beforeRun);
  assert.equal(run.cursor, 0);
  assert.equal(next.cursor, 1);
  assert.ok(Object.isFrozen(next.responses[0]));
});

test('malformed narrowing, cursor, answers and timestamps fail closed', () => {
  for (const targets of [[], ['meaning', 'meaning'], ['writing'], ['transfer'], 'meaning']) {
    assert.throws(() => course.createRun('shapes', { targets }), /targets-invalid/);
  }
  assert.throws(() => course.createRun('shapes', { mode: 'repair' }), /mode-invalid/);
  assert.throws(() => course.createRun('shapes', { extra: true }), /options-invalid/);
  for (const response of ['', ' ', null, 4, 'x'.repeat(201)]) {
    assert.throws(() => course.answer(course.createRun('shapes', { targets: ['reading'] }), response), /answer-invalid/);
  }
  const run = clone(course.createRun('shapes'));
  run.promptIds.pop();
  assert.throws(() => course.summary(run), /prompts-incomplete/);
  const cursor = clone(course.createRun('shapes'));
  cursor.cursor = 1;
  assert.throws(() => course.currentPrompt(cursor), /cursor-invalid/);
  const finished = allCorrect(course.createRun('shapes'));
  for (const at of [NaN, Infinity, -1, 1.5, '123']) assert.throws(() => course.toLessonEvidence(finished, at), /time-invalid/);
});

test('UMD browser export initializes without browser, storage, timers or scheduling APIs', () => {
  const sandbox = vm.createContext({});
  vm.runInContext(read('../kanji-course.js'), sandbox);
  assert.equal(sandbox.BunkiKanjiCourse.catalog().id, course.catalog().id);
  assert.equal(sandbox.BunkiKanjiCourse.listUnits().length, 13);
  assert.equal(sandbox.BunkiKanjiCourse.unitForCharacter('東').id, 'directions');
  assert.equal(sandbox.BunkiKanjiCourse.counts().characters, 51);
});

const familyRun = (targets = ['meaning', 'reading']) => course.createRun('shiki-shoku', { sessionId: 'pure-session', targets });
const familyAnswer = (run, value, at = 100) => course.answer(run,
  value === undefined ? course.currentPrompt(run).acceptedAnswers[0] : value,
  { attemptId: course.currentAttempt(run).attemptId, at });
const familyComplete = (input, at = 1000) => {
  let run = input;
  while (!run.complete) run = familyAnswer(run, undefined, at++);
  return run;
};

test('slice 5 retains the exact twelve-unit bytes and all 96 complete prompt contracts', () => {
  assert.equal(sha(JSON.stringify(legacyUnits())), 'd1661d6e24839975571442f2376a807084f7eaebe6e8a76cddcb01a1644b8b59');
  const graded = [];
  for (const unit of legacyUnits()) {
    let run = course.createRun(unit.id);
    assert.equal(run.schemaVersion, 1);
    while (!run.complete) {
      const prompt = course.currentPrompt(run);
      graded.push({ lessonId: course.lessonId(unit.id, prompt.kind), revision: run.revision, ...prompt });
      run = course.answer(run, prompt.acceptedAnswers[0]);
    }
  }
  assert.equal(graded.length, 96);
  assert.equal(sha(JSON.stringify(graded)), 'f32dbc9332e180f6abc54df7b121d1dfc3143b014b0895035611b0ee766dc5f5');
});

test('first family has three exact dictionary targets and three attributed bundled examples', () => {
  const unit = course.getUnit('shiki-shoku');
  assert.equal(course.listUnits().length, 13);
  assert.equal(unit.revision, 4);
  assert.deepEqual(unit.targets.map(target => target.kanji), ['職', '識', '織']);
  assert.deepEqual(unit.targets.map(target => [target.wordKey, ...target.readings]),
    [['職業', 'しょくぎょう'], ['知識', 'ちしき'], ['組織', 'そしき']]);
  const familyText = read('../data/share_alike/kanji-family.json');
  assert.equal(sha(familyText), course.catalog().sources.family.sha256);
  const examples = JSON.parse(familyText).examples;
  for (const [index, target] of unit.targets.entries()) {
    assert.equal(target.meaning, kanji[target.kanji].m);
    for (const word of [target, ...target.examples]) {
      assert.equal(word.wordMeaning, words[word.wordKey].g);
      assert.deepEqual(word.readings, words[word.wordKey].r.split(';').map(value => value.trim()));
    }
    assert.equal(target.teachingSentence.text, examples[index].sentence);
    assert.equal(target.teachingSentence.english, examples[index].english);
    assert.deepEqual(target.teachingSentence.reference, examples[index].reference);
    assert.deepEqual(target.teachingSentence.sourceAttribution, examples[index].sourceAttribution);
    assert.deepEqual(target.writing, { optional: true, assessment: 'self-comparison' });
  }
  assert.match(unit.targets[1].teachingSentence.note, /literary set saying/);
  assert.equal(unit.targets[1].teachingSentence.register, 'literary-set-saying');
  assert.equal(course.catalog().sourceTransfer.enabled, false);
});

test('family display keywords preserve raw meanings and agree across choices, answers and grading', () => {
  const labels = { 職: 'Job; position', 識: 'Knowing; awareness', 織: 'Weave', 木: 'Tree' };
  const unit = course.getUnit('shiki-shoku');
  assert.deepEqual(unit.targets.map(target => [target.kanji, target.meaning, target.displayKeyword ?? null]),
    [['職', 'Post', labels.職], ['識', 'Discriminating', labels.識], ['織', 'Weave', null]]);
  let run = familyRun(['meaning']);
  while (!run.complete) {
    const prompt = course.currentPrompt(run);
    assert.equal(prompt.correctAnswer, labels[prompt.targetId]);
    assert.deepEqual(prompt.acceptedAnswers, [prompt.targetId], 'display text never becomes an answer identity');
    assert.equal(prompt.choices.length, 4);
    for (const choice of prompt.choices) assert.equal(choice.label, labels[choice.id], 'sibling distractors use the same label');
    assert.deepEqual(course.plainPrompt(run).choices, prompt.choices);
    assert.throws(() => familyAnswer(run, prompt.correctAnswer), /choice-invalid/);
    const wrong = familyAnswer(run, prompt.choices.find(choice => choice.id !== prompt.targetId).id);
    assert.equal(course.summary(wrong).results.at(-1).status, 'wrong');
    run = familyAnswer(run, prompt.targetId);
    const result = course.summary(run).results.at(-1);
    assert.equal(result.status, 'correct');
    assert.equal(result.correctAnswer, labels[prompt.targetId]);
  }
  assert.equal(course.summary(run).correct, 3);
  for (const target of unit.targets) assert.equal(target.meaning, kanji[target.kanji].m);
  let readings = familyRun(['reading']);
  while (!readings.complete) {
    const prompt = course.currentPrompt(readings);
    const target = unit.targets.find(value => value.id === prompt.targetId);
    assert.equal(prompt.wordMeaning, words[target.wordKey].g);
    assert.equal(prompt.correctAnswer, target.readings[0]);
    readings = familyAnswer(readings);
  }
});

test('family task binding is exact kanji or whole primary word plus raw reading, never inferred from a part or sentence', () => {
  for (const target of course.getUnit('shiki-shoku').targets) {
    for (const [reference, kind] of [[{ type: 'kanji', id: target.kanji }, 'meaning'],
      [{ type: 'word', id: target.wordKey, reading: target.readings[0] }, 'reading']]) {
      assert.strictEqual(course.unitForTask(reference), course.getUnit('shiki-shoku'));
      assert.deepEqual(course.taskTarget(reference), { courseId: course.catalog().id, unitId: 'shiki-shoku',
        revision: 4, targetId: target.id, promptIds: [`shiki-shoku/${target.id}/${kind}`] });
    }
  }
  for (const reference of [null, '職', { type: 'kanji', id: '戠' }, { type: 'component', id: '職' },
    { type: 'sentence-occurrence', id: '職業' }, { type: 'word', id: '職業' },
    { type: 'word', id: '職業', reading: 'ショクギョウ' }, { type: 'word', id: '職業', reading: 'しょくぎょう ' },
    { type: 'word', id: '職場', reading: 'しょくば' }, { type: 'kanji', id: '職', reading: 'しょく' }]) {
    assert.equal(course.taskTarget(reference), null);
    assert.equal(course.unitForTask(reference), null);
  }
});

test('plain family presentation exposes whole text and recognition choices, never an answer/readings/parts field', () => {
  let run = familyRun();
  assert.equal(run.schemaVersion, 2);
  assert.equal(run.promptIds.length, 6);
  while (!run.complete) {
    const shown = course.plainPrompt(run), prompt = course.currentPrompt(run), attempt = course.currentAttempt(run);
    assert.deepEqual(Object.keys(shown), ['attemptId', 'promptId', 'kind', 'text', 'choices']);
    assert.equal(shown.text, prompt.kind === 'meaning' ? prompt.kanji : prompt.wordKey);
    assert.equal(attempt.tests, prompt.kind);
    assert.equal(attempt.attemptId, `pure-session/0/${prompt.id}`);
    assert.deepEqual(attempt.item, prompt.kind === 'meaning' ? { kind: 'kanji', literal: prompt.kanji }
      : { kind: 'word', term: prompt.wordKey, reading: prompt.acceptedAnswers[0] });
    assert.equal(shown.choices.length, prompt.kind === 'meaning' ? 4 : 0);
    run = familyAnswer(run);
  }
  assert.equal(course.plainPrompt(run), null);
  assert.equal(course.currentAttempt(run), null);
});

test('ordered canonical help is immutable, exact-duplicate idempotent, and guards the answer cutoff', () => {
  let run = familyRun(), id = course.currentAttempt(run).attemptId;
  const help = { what: 'dictionary', about: { kind: 'kanji', literal: '職' }, reveals: ['meaning'], at: 10 };
  const before = clone(help), original = clone(run);
  run = course.recordHelp(run, id, help);
  assert.deepEqual(help, before);
  assert.equal(Object.isFrozen(help), false);
  assert.deepEqual(original.attempts[0].help, []);
  assert.strictEqual(course.recordHelp(run, id, clone(help)), run);
  const multi = course.recordHelp(familyRun(), id, { what: 'two facets', reveals: ['meaning', 'reading'], at: 1 });
  assert.strictEqual(course.recordHelp(multi, id, { what: 'two facets', reveals: ['reading', 'meaning'], at: 1 }), multi);
  assert.throws(() => course.recordHelp(run, id, { what: 'late-arrival', reveals: [], at: 9 }), /help-order/);
  run = course.recordHelp(run, id, { what: 'general hint', reveals: [], at: 10 });
  assert.deepEqual(course.currentAttempt(run).help.map(row => row.what), ['dictionary', 'general hint']);
  assert.throws(() => familyAnswer(run, '職', 9), /answer-before-help/);
  run = familyAnswer(run, '職', 10);
  assert.equal(course.summary(run).results[0].assisted, true);
  assert.throws(() => course.recordHelp(run, id, help), /attempt-closed/);
  assert.throws(() => course.answer(run, 'しょくぎょう', { attemptId: id, at: 11 }), /attempt-stale/);
  for (const invalid of [{ what: '', reveals: [], at: 1 }, { what: 'x', reveals: ['sense'], at: 1 },
    { what: 'x', reveals: ['meaning', 'meaning'], at: 1 }, { what: 'x', reveals: [], at: NaN },
    { what: 'x', reveals: [] }, { what: 'x', reveals: [], at: Infinity },
    { what: 'x', reveals: [], at: 1, about: { kind: 'component', literal: '戠' } }]) {
    const fresh = familyRun();
    assert.throws(() => course.recordHelp(fresh, course.currentAttempt(fresh).attemptId, invalid), /help-/);
  }
});

test('hook candidates need real response, shown feedback and explicit self-check, with same-millisecond feedback excluded from help', () => {
  // an answer picked from a list of choices is practice that doesn't count (22 December 2026, PR #219): never a candidate
  let picked = familyRun(), pickedId = course.currentAttempt(picked).attemptId;
  picked = course.showFeedback(familyAnswer(picked, '職', 100), pickedId, 100);
  assert.strictEqual(course.selfCheck(picked, pickedId, 'knew', 100), picked);
  assert.strictEqual(course.selfCheck(picked, pickedId, 'missed', 101), picked);
  assert.equal(course.hookCandidate(picked, pickedId), null);
  assert.equal(course.reviewable(picked, pickedId), false);
  let run = familyRun(['reading']), id = course.currentAttempt(run).attemptId;
  assert.equal(course.hookCandidate(run, id), null);
  assert.throws(() => course.showFeedback(run, id, 100), /feedback-invalid/);
  assert.throws(() => course.selfCheck(run, id, 'knew', 100), /self-check-invalid/);
  run = familyAnswer(run, 'しょくぎょう', 100);
  assert.equal(course.hookCandidate(run, id), null);
  run = course.showFeedback(run, id, 100);
  assert.strictEqual(course.showFeedback(run, id, 101), run);
  assert.equal(course.hookCandidate(run, id), null);
  run = course.selfCheck(run, id, 'knew', 100);
  assert.deepEqual(course.hookCandidate(run, id), { kind: 'attempt', item: { kind: 'word', term: '職業', reading: 'しょくぎょう' },
    surface: 'course:kanji-shiki-shoku-r1', tests: 'reading', answer: { selfCheck: 'knew' },
    revealed: true, answeredAt: 100, help: [] });
  const result = course.summary(run).results[0];
  assert.equal(result.assisted, false);
  assert.equal(result.exposure[0].at, result.answeredAt);
  assert.equal(result.help.length, 0);
  assert.equal(result.feedbackAt, 100);
  assert.equal(result.selfCheck, 'knew');
  assert.equal(Object.hasOwn(course.hookCandidate(run, id), 'rating'), false);
  assert.equal(Object.hasOwn(course.hookCandidate(run, id), 'card'), false);
});

test('known-wrong answers cannot be laundered by knew; reveals/skips produce no hook candidate', () => {
  let run = familyRun(['reading']), id = course.currentAttempt(run).attemptId;
  run = familyAnswer(run, 'しょく', 100);
  run = course.showFeedback(run, id, 100);
  assert.throws(() => course.selfCheck(run, id, 'knew', 100), /self-check-invalid/);
  run = course.selfCheck(run, id, 'missed', 100);
  assert.deepEqual(course.hookCandidate(run, id).answer, { selfCheck: 'missed' });
  for (const action of ['reveal', 'skip']) {
    let exposure = familyRun(['reading']);
    const attemptIds = [];
    while (!exposure.complete) {
      const attemptId = course.currentAttempt(exposure).attemptId;
      attemptIds.push(attemptId);
      exposure = course[action](exposure, { attemptId, at: 100 });
    }
    for (const attemptId of attemptIds) assert.equal(course.hookCandidate(exposure, attemptId), null);
    assert.deepEqual(course.toLessonEvidence(exposure, 1000), { obslog: [], lessonsDone: {} });
  }
});

test('retry preserves relevant prior help and answer exposure without carrying previous response or self-check', () => {
  let run = familyRun(['reading']), first = course.currentAttempt(run);
  run = course.recordHelp(run, first.attemptId, { what: 'hint', reveals: [], at: 5 });
  run = familyAnswer(run, 'しょく', 10);
  run = course.showFeedback(run, first.attemptId, 10);
  const second = course.currentAttempt(run);
  run = course.reveal(run, { attemptId: second.attemptId, at: 12 });
  run = familyComplete(run, 20);
  const before = clone(run), retry = course.retry(run);
  assert.deepEqual(run, before);
  assert.equal(retry.round, 1);
  assert.equal(retry.mode, 'repair');
  assert.deepEqual(retry.promptIds, ['shiki-shoku/職/reading', 'shiki-shoku/識/reading']);
  assert.deepEqual(retry.attempts[0].help.map(row => row.what), ['hint', 'answer-feedback']);
  assert.deepEqual(retry.attempts[1].help.map(row => row.what), ['revealed-answer']);
  assert.equal(retry.attempts[0].answeredAt, null);
  assert.equal(retry.attempts[0].selfCheck, null);
  assert.notEqual(retry.attempts[0].attemptId, first.attemptId);
  assert.throws(() => course.answer(retry, 'しゅくぎょう', { attemptId: first.attemptId, at: 50 }), /attempt-stale/);
  const complete = familyComplete(retry, 50), evidence = course.toLessonEvidence(complete, 1000);
  assert.ok(course.summary(complete).results.every(row => row.assisted));
  assert.ok(evidence.obslog.every(row => row[4].endsWith(':assisted:missed')));
  assert.deepEqual(evidence.lessonsDone, {});
});

test('family lesson observations distinguish assisted buckets and satisfy actual old native root validators', () => {
  let run = familyRun(), id = course.currentAttempt(run).attemptId;
  run = course.recordHelp(run, id, { what: 'reference', reveals: ['meaning'], at: 1 });
  run = familyComplete(run, 10);
  const evidence = clone(course.toLessonEvidence(run, 1000));
  assert.equal(evidence.obslog.length, 6);
  assert.equal(evidence.obslog[0][4], 'kanji-foundations-24:r4:shiki-shoku:meaning:assisted');
  assert.deepEqual(evidence.lessonsDone['kanji-foundations-24:r4:shiki-shoku:meaning:assisted'], { score: 1, total: 1, ts: 1000 });
  assert.deepEqual(evidence.lessonsDone['kanji-foundations-24:r4:shiki-shoku:meaning'], { score: 2, total: 2, ts: 1000 });
  assert.deepEqual(evidence.lessonsDone['kanji-foundations-24:r4:shiki-shoku:reading'], { score: 3, total: 3, ts: 1000 });
  assert.equal(native.roots(evidence), true);
  assert.deepEqual(Object.keys(evidence), ['obslog', 'lessonsDone']);
  assert.ok(evidence.obslog.every(row => row[1] === 'lesson'));
});

test('family malformed sessions, metadata and copied histories fail closed without changing legacy schema1', () => {
  assert.throws(() => course.createRun('shiki-shoku'), /session-invalid/);
  assert.throws(() => course.createRun('shiki-shoku', { sessionId: '../foreign' }), /session-invalid/);
  assert.throws(() => course.createRun('shapes', { sessionId: 'old' }), /options-invalid/);
  const run = familyRun();
  assert.throws(() => course.answer(run, '職'), /meta-invalid/);
  const altered = clone(run); altered.schemaVersion = 1;
  assert.throws(() => course.currentPrompt(altered), /run-invalid/);
  const foreign = clone(run); foreign.unitId = 'shapes';
  assert.throws(() => course.currentPrompt(foreign), /run-invalid/);
  const forged = clone(run); forged.attempts[0].attemptId = 'forged';
  assert.throws(() => course.currentPrompt(forged), /attempt-invalid/);
  const preview = course.createRun('shiki-shoku', { sessionId: 'preview', mode: 'preview' });
  const helped = course.recordHelp(preview, course.currentAttempt(preview).attemptId, { what: 'opened reference', reveals: ['meaning'], at: 1 });
  const practice = course.asPractice(helped);
  assert.deepEqual(practice, { ...clone(helped), mode: 'check' });
  assert.equal(practice.attempts[0].help.length, 1);
  const copied = clone(helped);
  course.asPractice(copied);
  assert.equal(Object.isFrozen(copied.attempts[0].help), false, 'conversion does not freeze caller-owned JSON');
});
