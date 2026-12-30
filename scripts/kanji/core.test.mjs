/** The rule of the bars, the order of a sitting and the check of an answer. SEED=<number> repeats a random run. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../prototypes/corridor/kanji/rule.mjs';
import * as S from '../../prototypes/corridor/kanji/sitting.mjs';
import * as Q from '../../prototypes/corridor/kanji/questions.mjs';
import { studyDayKey } from '../../prototypes/corridor/modules/study-day.mjs';
const D = 864e5,
  T0 = new Date('2027-01-05T10:00:00').getTime();
const a = (char, skill, day, o = {}) => ({ at: T0 + day * D, char, skill, right: true, helped: false, given: '', ...o });
test('light, then full on a later day, never by help or on one day', () => {
  const m = (x) => R.markOf(R.daysRight(x, studyDayKey), '水', 'read');
  assert.equal(m([]), 0);
  assert.equal(m([a('水', 'read', 0)]), 1);
  assert.equal(m([a('水', 'read', 0), a('水', 'read', 0)]), 1);
  assert.equal(m([a('水', 'read', 0), a('水', 'read', 1)]), 2);
  assert.equal(m([a('水', 'read', 0, { helped: true })]), 0);
  assert.equal(m([a('水', 'read', 0), a('水', 'read', 9, { right: false })]), 1);
});
test('bars never fall over random histories, and the order of answers changes nothing', () => {
  const seed = Number(process.env.SEED ?? Date.now());
  console.log(`seed ${seed}`);
  const rnd = Q.chance(seed);
  const cs = [...'水火木金土日'];
  for (let n = 0; n < 300; n++) {
    const log = [];
    let last = 0,
      day = 0;
    for (let i = 0; i < 40; i++) {
      day += Math.floor(rnd() * 3) * Math.floor(rnd() * 30);
      log.push(a(cs[Math.floor(rnd() * 6)], ['read', 'know', 'write'][Math.floor(rnd() * 3)], day, { right: rnd() > 0.4, helped: rnd() > 0.7 }));
      const b = R.barsOf(cs, R.daysRight(log, studyDayKey));
      const sum = Object.values(b).reduce((s, x) => s + x.light + 2 * x.full, 0);
      assert.ok(sum >= last);
      last = sum;
    }
    assert.deepEqual(R.barsOf(cs, R.daysRight([...log].reverse(), studyDayKey)), R.barsOf(cs, R.daysRight(log, studyDayKey)));
  }
});
test('a level can be finished by sittings alone, and no kanji is asked twice running', () => {
  for (const size of [1, 2, 3, 5, 7]) {
    const chars = [...'一二三四五六七八九十百千'];
    const log = [];
    let day = 0,
      sittings = 0;
    for (;;) {
      const days = R.daysRight(log, studyDayKey);
      if (R.isComplete(R.barsOf(chars, days))) break;
      assert.ok(++sittings < 200);
      const today = studyDayKey(new Date(T0 + day * D));
      const c = S.chooseKanji({ chars, days, today, size });
      assert.ok(c.length <= size);
      if (!c.length) {
        day++;
        continue;
      }
      let s = S.beginSitting(S.planSitting({ chars: c, days, today }));
      let prev = null;
      while (!S.isOver(s)) {
        const st = S.stepOf(s);
        if (st.kind === 'ask' && prev?.kind === 'ask' && c.length > 1) assert.notEqual(st.char, prev.char, JSON.stringify(s.steps));
        prev = st;
        if (st.kind === 'ask') log.push(a(st.char, st.skill, day));
        s = S.goOn(s, st.kind === 'ask' ? { right: true, helped: false } : null);
      }
    }
  }
});
test('wrong: comes once more, counted as helped', () => {
  let s = S.beginSitting(S.planSitting({ chars: [...'一二三四五'], days: new Map(), today: 'x' }));
  const n = s.steps.length;
  assert.equal(n, 20);
  let asked = 0;
  while (!S.isOver(s)) {
    const st = S.stepOf(s);
    if (st.kind === 'ask') asked++;
    s = S.goOn(s, st.kind === 'ask' ? { right: false, helped: false } : null);
  }
  assert.equal(asked, 30);
  assert.ok(s.results.filter((r) => r.again).every((r) => r.helped));
});
test('readings: kana, romaji, katakana, every listed one; nothing for empty', () => {
  const q = Q.readQuestion({
    c: '日',
    label: 'Day',
    on: ['ニチ'],
    kun: ['ひ'],
    sentence: null,
    words: [
      {
        w: '日本',
        r: ['にほん', 'にっぽん'],
        split: [
          ['日', 'に'],
          ['本', 'ほん'],
        ],
        gloss: 'Japan',
      },
    ],
  });
  for (const x of ['にほん', 'nihon', 'ニホン', 'nippon', 'にっぽん', ' nihonn ']) assert.ok(Q.isReading(q, x), x);
  for (const x of ['', 'にちほん', 'n', '日本']) assert.ok(!Q.isReading(q, x), x);
});
test('nn before a vowel is understood both ways', () => {
  const q = (r) => ({ accept: [r] });
  for (const [typed, reading] of [
    ['konnan', 'こんなん'],
    ['konnnan', 'こんなん'],
    ["kin'en", 'きんえん'],
    ['kinnen', 'きんえん'],
    ['kinnen', 'きんねん'],
    ['tennou', 'てんのう'],
    ['onna', 'おんな'],
    ['shinnyuu', 'しんにゅう'],
    ['hon', 'ほん'],
    ['honn', 'ほん'],
  ])
    assert.ok(Q.isReading(q(reading), typed), `${typed} ${reading}`);
  assert.ok(!Q.isReading(q('こなん'), 'konnan'));
});
test('no option is also right', () => {
  const row = (label, ...means) => ({ label, means });
  assert.ok(Q.sharesIdea(row('Protect'), row('Protect')));
  assert.ok(Q.sharesIdea(row('Crime, Guilt', 'guilt', 'fault', 'blame'), row('Blame, Duty', 'blame', 'condemn')));
  assert.ok(!Q.sharesIdea(row('Fire', 'fire'), row('Water', 'water')));
  assert.ok(!Q.sharesIdea(row('To Go'), row('To Eat')));
});
test('writing asks for one kanji only, also where a reading belongs to the whole word', () => {
  const { cue } = Q.writeQuestion({
    c: '叔',
    label: 'Uncle',
    on: ['シュク'],
    kun: [],
    strokes: 8,
    words: [{ w: '叔父', r: ['おじ'], split: [['叔父', 'おじ']], gloss: 'uncle' }],
  });
  assert.deepEqual(cue, [{ gap: true, around: ['', '父'], kana: 'おじ' }]);
});
