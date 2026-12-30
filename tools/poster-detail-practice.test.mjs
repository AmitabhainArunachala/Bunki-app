/* global URL, process */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const src = readFileSync(
  new URL('../prototypes/corridor/poster/poster-app.mjs', import.meta.url),
  'utf8',
);
const a = src.indexOf('// === PRACTICE-ONLY QUICK READING CHECK'),
  b = src.indexOf('// === TYPEABLE SMART COMMAND BAR', a);
assert.ok(a >= 0 && b > a);

// Exercise the real choice and scoring handlers with inert audio and no persistence.
function fixture(ch, preferred, on, kun, pool, english = true) {
  function node() {
    const buttons = [],
      flags = new Set();
    return {
      buttons,
      textContent: '',
      checked: false,
      disabled: false,
      classList: {
        add: (s) => flags.add(s),
        remove: (s) => flags.delete(s),
        contains: (s) => flags.has(s),
      },
      append: (x) => buttons.push(x),
      appendChild: (x) => buttons.push(x),
      addEventListener(k, fn) {
        this[k] = fn;
      },
      set innerHTML(s) {
        buttons.length = 0;
        this.textContent = '';
      },
    };
  }
  const boxes = new Map(),
    logs = [],
    calls = [];
  const el = (k) => {
    if (!boxes.has(k)) boxes.set(k, node());
    return boxes.get(k);
  };
  const it = {
    char: ch,
    meaning: 'sample',
    reading: preferred,
    on,
    kun,
    gradeMeta: { label: '1' },
    radObj: { displayChar: ch },
    kanjiStudy: { canEnroll: false },
  };
  const noop = () => {},
    state = { filters: [], corpusScope: 'joyo' };
  const env = {
    el,
    it,
    state,
    document: { createElement: node, body: { classList: { contains: () => english } } },
    host: {
      findReadingDistractors: (...args) => {
        calls.push(args);
        return pool;
      },
    },
    data: { recordLocalPractice: (x) => logs.push(x) },
    canvasEngine: { setSelected: noop, zoomToKanji: noop },
    renderPoster: noop,
    showDetail: noop,
    setTimeout: noop,
    audio: { playWoodblock: noop, playKoto: noop },
    enrollKanjiExplicitly: () => assert.fail('must not enroll'),
  };
  vm.runInNewContext(src.slice(a, b), env, { timeout: 700 });
  return { env, el, logs, calls, read: (k) => el(k + '-opts').buttons.map((x) => x.textContent) };
}
test('Quick Check and Slice Drill do not reject another listed pronunciation, including equivalent kana', async () => {
  for (const k of ['spark', 'drill']) {
    const { env, el, logs, read } = fixture(
      '中',
      'なか',
      ['チュウ'],
      ['なか'],
      ['ちゅう', 'ナカ', 'きん', 'きん', 'せい', 'あお'],
    );
    if (k === 'spark') env.openQuickSpark(env.it);
    else env.startSliceDrill([env.it]);
    const opts = read(k);
    assert.ok(opts.length >= 2 && opts.length <= 4);
    assert.ok(opts.includes('なか') && !opts.includes('ナカ') && !opts.includes('ちゅう'));
    assert.equal(new Set(opts).size, opts.length);
    const buttons = el(k + '-opts').buttons;
    await buttons.find((x) => x.textContent !== 'なか').click();
    assert.equal(logs.length, 0);
    await buttons.find((x) => x.textContent === 'なか').click();
    assert.equal(logs.length, 1);
    assert.equal(logs[0].target, '中');
    assert.equal(logs[0].retries, 1);
    assert.equal(logs[0].finalAttempt, 'なか');
  }
});
test('voicing, long vowels and original form survive comparison, including halfwidth input', () => {
  const { env, read } = fixture(
    '青',
    'あお',
    ['セイ', 'ショウ'],
    ['あお'],
    ['ｼｮｳ', 'せい', 'シ' + 'ョウ', 'じょう', 'しょ', 'だい'],
  );
  env.openQuickSpark(env.it);
  const opts = read('spark');
  for (const item of ['せい', 'ｼｮｳ', 'ショウ']) assert.ok(!opts.includes(item), item);
  assert.ok(opts.includes('じょう') && opts.includes('しょ') && opts.includes('あお'));
});
test('without a reading the current view clears prior choices and offers no invented answer or grade', () => {
  const { env, el, read, calls, logs } = fixture('檔', '', [], [], ['しん', 'せい', 'こう'], false);
  el('spark-opts').buttons.push({ textContent: 'stale' });
  env.openQuickSpark(env.it);
  assert.equal(read('spark').length, 0);
  assert.equal(calls.length, 0);
  assert.match(el('spark-q').textContent + el('spark-fb').textContent, /読み/);
  env.startSliceDrill([env.it]);
  assert.equal(read('drill').length, 0);
  assert.equal(logs.length, 0);
});
test('an exhausted candidate pool cannot turn a one-button prompt into successful practice', () => {
  const { env, read, logs } = fixture(
    '森',
    'もり',
    ['しん', 'せい', 'こう'],
    ['もり'],
    ['しん', 'せい', 'こう'],
  );
  env.openQuickSpark(env.it);
  env.startSliceDrill([env.it]);
  for (const k of ['spark', 'drill']) {
    const labels = read(k);
    assert.notEqual(labels.length, 1);
    assert.ok(labels.every((x) => !['しん', 'せい', 'こう'].includes(x)));
  }
  assert.equal(logs.length, 0);
});
test('a reading found after a miss is kept as not passed, and one found at once as passed', async () => {
  for (const k of ['spark', 'drill'])
    for (const [misses, outcome] of [
      [0, 'correct'],
      [1, 'retry'],
      [2, 'retry'],
    ]) {
      const { env, el, logs } = fixture('海', 'うみ', ['カイ'], ['うみ'], ['やま', 'かわ', 'そら']);
      if (k === 'spark') env.openQuickSpark(env.it);
      else env.startSliceDrill([env.it]);
      const { buttons } = el(k + '-opts');
      for (const wrong of buttons.filter((x) => x.textContent !== 'うみ').slice(0, misses))
        await wrong.click();
      await buttons.find((x) => x.textContent === 'うみ').click();
      assert.deepEqual(
        logs.map((x) => [x.outcome, x.retries, x.finalAttempt]),
        [[outcome, misses, 'うみ']],
        `${k}, ${misses} missed`,
      );
      // only what was right at once is counted as right
      if (k === 'drill') assert.equal(env.state.drill.correct, misses ? 0 : 1);
    }
});
test('the name of a kanji’s part leaves the question when it holds the answer, and stays when it does not', () => {
  for (const [ch, reading, partName, shown] of [
    ['力', 'ちから', 'ちから', false],
    ['木', 'き', 'きへん', false],
    ['口', 'コウ', 'くち', true],
    ['海', 'うみ', 'さんずい', true],
  ]) {
    const { env, el } = fixture(ch, reading, [], [reading], ['やま', 'かわ', 'そら']);
    env.it.radObj = { displayChar: ch, jaName: partName };
    env.startSliceDrill([env.it]);
    const line = el('drill-sub').textContent;
    assert.equal(line.includes(partName), shown, line);
    assert.ok(line.includes(ch) && line.includes('choose reading'), line);
  }
});
