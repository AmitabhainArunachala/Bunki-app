// The production selectors, without boot, learner storage or enrollment.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { gradesFor, levelCode, LEVELS } from '../modules/learning-level.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const data = path => JSON.parse(read('data/' + path + '.json'));
const corridor = read('corridor.js');
const study = read('modules/study-host.mjs');
function block(text, from, to) {
  const start = text.indexOf(from), end = text.indexOf(to, start + from.length);
  assert.ok(start >= 0 && end > start, from);
  return text.slice(start, end);
}
const declaration = (text, name) => block(text, 'function ' + name + '(', '\n}') + '\n}';
const program = new vm.Script([
  block(corridor, 'const JLPT_LANES = ', '/* --------------------------------------------------------------- lessons'),
  block(corridor, 'const LESSON_SIZE = ', '/** K08'),
  declaration(read('modules/dictionary.mjs'), 'lookup'),
  ...['lessonLaneIds', 'lessonPlan', 'lessonGloss', 'lessonChoices', 'lessonMissedLast', 'nextLevelLesson']
    .map(name => declaration(study, name)),
].join('\n'));

function fixture(D, S = {}) {
  const context = { D, S, gradesFor, levelCode, srsKey: (kind, word) => kind + ':' + word };
  program.runInNewContext(context);
  return context;
}

test('an empty lane stays empty without the same dictionary spelling, reading, usable gloss and level evidence', () => {
  const D = { dict: { 明白: { r: 'めいはく', m: ['obvious'] } }, kanken: {} };
  const app = fixture(D);
  const row = { w: '明白', r: 'めいはく', jlpt: 1 };
  const offered = () => app.lessonLaneIds('word', 'N1');
  assert.equal(offered().length, 0);
  for (const wrong of [{ w: '別' }, { r: 'あからさま' }, { r: '' }, { jlpt: 9 }, { jlpt: null }, { jlpt: 2 }]) {
    D.words = { 明白: { ...row, ...wrong } };
    assert.equal(offered().length, 0, JSON.stringify(wrong));
  }
  D.words = { 明白: row };
  const old = D.dict;
  for (const core of [{ r: '' }, { r: '別' }, { m: undefined }, { m: [] }, { m: 'obvious' }, { m: [' '] }, { jlpt: 'N5' }]) {
    D.dict = { 明白: { ...old.明白, ...core } };
    assert.equal(offered().length, 0);
  }
  D.dict = {};
  assert.equal(offered().length, 0);
  D.dict = old;
  assert.deepEqual([...offered()], ['明白']);
  D.words = {};
  assert.equal(offered().length, 0);
});

test('every missing level can be supplied but an existing graded list keeps its original contents', () => {
  for (const level of LEVELS) {
    const D = { kanken: {}, dict: { 星: { r: 'ほし', m: ['star'] } },
      words: { 星: { w: '星', r: 'ほし', jlpt: Number(level.slice(1)) } } };
    const app = fixture(D);
    assert.deepEqual([...app.lessonLaneIds('word', level)], ['星']);
    for (const other of LEVELS.filter(l => l !== level)) assert.equal(app.lessonLaneIds('word', other).length, 0);
    D.dict = { ...D.dict, 宙: { r: 'ちゅう', jlpt: level, m: ['sky'] } };
    assert.deepEqual([...app.lessonLaneIds('word', level)], ['宙']);
    assert.equal(D.dict.星.jlpt, undefined);
  }
});

test('the actual N1 lessons work without changing any previously scored item, ID, or original dictionary tag', () => {
  const D = { dict: data('share_alike/dict').words, kanken: data('proprietary_safe/kanken').levels };
  const S = { lessonsDone: {}, obslog: [] };
  const app = fixture(D, S);
  const prior = new Map();
  for (const [family, lanes] of Object.entries(app.laneMembers())) {
    const kind = family === 'jlpt' ? 'word' : 'kanji';
    for (const code of Object.keys(lanes)) {
      for (const lesson of app.lessonPlan(kind, code)) {
        assert.ok(!prior.has(lesson.id));
        prior.set(lesson.id, lesson);
      }
    }
  }
  assert.equal(app.lessonPlan('word', 'N1').length, 0);
  const first = prior.get('N5-1');
  S.lessonsDone[first.id] = { score: 9, total: 10, ts: 9 };
  S.obslog.push([9, 'lesson', 'word:' + first.words[8], 1, first.id]);
  const record = JSON.stringify(S);
  D.words = data('share_alike/words').words;
  const expected = Object.keys(D.dict).filter(w => D.words[w]?.jlpt === 1 && D.words[w].w === w &&
    D.words[w].r === D.dict[w].r && D.dict[w].r && !D.dict[w].jlpt && D.dict[w].m?.[0]?.trim()).sort();
  const plan = app.lessonPlan('word', 'N1');
  assert.ok(expected.length > 0);
  assert.deepEqual([...plan.flatMap(lesson => lesson.words)], expected);
  assert.equal(plan.length, Math.ceil(expected.length / 10));
  assert.equal(app.nextLevelLesson('N1').id, 'N1-1');
  for (const lesson of plan) {
    assert.equal(prior.has(lesson.id), false);
    for (const ix of new Set([0, lesson.words.length - 1])) {
      const word = lesson.words[ix];
      const quiz = app.lessonChoices({ ...lesson, ix });
      assert.equal(quiz.right, D.dict[word].m[0]);
      assert.equal(new Set(quiz.opts).size, 4);
      assert.equal(quiz.opts.length, 4);
      assert.ok(quiz.opts.every(answer => answer.trim()));
      assert.ok(quiz.opts.includes(quiz.right));
      assert.equal(app.lookup(word).jlpt, undefined);
    }
  }
  for (const [id, lesson] of prior) {
    const live = app.lessonPlan(lesson.kind, lesson.lvl).find(item => item.id === id);
    assert.deepEqual(live, lesson, id);
  }
  assert.deepEqual([...app.lessonMissedLast(app.lessonPlan('word', 'N5')[0])], [first.words[8]]);
  assert.equal(JSON.stringify(S), record);
});
