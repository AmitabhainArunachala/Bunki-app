import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { courseWords } from '../../prototypes/corridor/tools/course-word-lines.mjs';
const course = createRequire(import.meta.url)('../../prototypes/corridor/kanji-course.js');
const cases = [
  ['outlines', '入る', 'はいる', 'いる', 'イル'],
  ['marks', '月末', 'げつまつ', 'つきずえ', 'ツキズエ'],
  ['numbers', '三つ', 'みっつ', 'みつ', 'ﾐﾂ'],
  ['numbers', '四つ', 'よっつ', 'よつ', 'ヨツ'],
];
for (const [id, word, main, other, kana] of cases)
  test(word + ' keeps its authored reading and accepts the other whole-word reading', () => {
    const target = course.getUnit(id).targets.find((t) => t.wordKey === word);
    const until = (kind) => {
      let r = course.createRun(id, { targets: [kind] });
      while (!r.complete && course.currentPrompt(r).wordKey !== word) r = course.skip(r);
      assert.equal(r.complete, false);
      return JSON.parse(JSON.stringify(r));
    };
    const original = until('reading');
    const prompt = course.currentPrompt(original);
    assert.deepEqual(prompt.acceptedAnswers, [main]);
    assert.equal(prompt.correctAnswer, main);
    assert.deepEqual(
      course.summary(course.reveal(original)).results.at(-1).correctAnswer.split(' / '),
      [main, other],
    );
    assert.equal(prompt.id, original.promptIds[original.cursor]);
    assert.ok(Object.isFrozen(prompt.acceptedAnswers));
    assert.ok(!prompt.prompt.includes(other));
    assert.deepEqual(prompt.choices, []);
    for (const response of [main, other, kana, 'ちがう', other + 'た']) {
      let r = JSON.parse(JSON.stringify(course.answer(original, response)));
      const ok = [main, other, kana].includes(response);
      const status = course.summary(r).results.at(-1);
      assert.equal(status.status, ok ? 'correct' : 'wrong');
      assert.equal(status.response, response);
      assert.deepEqual(status.correctAnswer.split(' / '), [main, other]);
      while (!r.complete) r = course.skip(r);
      assert.equal(!!course.retry(r), !ok);
      const { obslog, lessonsDone } = course.toLessonEvidence(r, 12345);
      assert.equal(obslog.length, 1);
      assert.deepEqual(obslog[0].slice(0, 4), [12345, 'lesson', 'word:' + word, ok ? 3 : 1]);
      assert.deepEqual(lessonsDone, {});
    }
    assert.deepEqual(course.currentPrompt(until('meaning')).acceptedAnswers, [target.id]);
    assert.deepEqual(target.readings, [main]);
    assert.equal(course.summary(course.reveal(original)).results.at(-1).status, 'revealed');
  });

test('unrelated homographs do not silently become correct, and existing variants survive', () => {
  const target = (id, w) => {
    let r = course.createRun(id, { targets: ['reading'] });
    while (course.currentPrompt(r).wordKey !== w) r = course.skip(r);
    return course.currentPrompt(r).acceptedAnswers;
  };
  assert.deepEqual(target('shapes', '本'), ['ほん']);
  assert.deepEqual(target('word-readings', '行く'), ['いく', 'ゆく']);
});

test('all 96 prompt contracts remain fixed and every word is attested in the installed dictionary', () => {
  const sha = (s) => createHash('sha256').update(s).digest('hex');
  const raw = readFileSync(
    new URL('../../prototypes/corridor/data/share_alike/words.json', import.meta.url),
    'utf8',
  );
  assert.equal(course.catalog().sources.words.sha256, sha(raw));
  const words = courseWords(JSON.parse(raw).words);
  const all = [];
  for (const unit of course.listUnits().slice(0, 12)) {
    for (const t of unit.targets)
      for (const x of [t, ...t.examples]) {
        assert.equal(words[x.wordKey].g, x.wordMeaning);
        assert.deepEqual(
          words[x.wordKey].r.split(';').map((s) => s.trim()),
          x.readings,
        );
      }
    let run = course.createRun(unit.id);
    while (!run.complete) {
      const prompt = course.currentPrompt(run);
      all.push({
        lessonId: course.lessonId(unit.id, prompt.kind),
        revision: run.revision,
        ...prompt,
      });
      run = course.answer(run, prompt.acceptedAnswers[0]);
    }
  }
  assert.equal(all.length, 96);
  assert.equal(
    sha(JSON.stringify(all)),
    'f32dbc9332e180f6abc54df7b121d1dfc3143b014b0895035611b0ee766dc5f5',
  );
  const source = readFileSync(
    new URL('../../prototypes/corridor/corridor.js', import.meta.url),
    'utf8',
  );
  assert.ok(
    source.includes(
      "main.append(el('p', 'review-sense', result.correctAnswer ?? prompt.correctAnswer))",
    ),
  );
});
