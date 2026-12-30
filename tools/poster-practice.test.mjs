/** The writing studio of the kanji Wall: which readings are right, which level it names, and what it keeps.
 * The real module runs here on a stand-in for its overlay; the words and the marks are invented. */
/* global process */
import assert from 'node:assert/strict';
import { carriedPlace, writesPart } from '../prototypes/corridor/modules/device-copy.mjs';
import { loadStrokeAtlas } from '../prototypes/corridor/modules/stroke-player.mjs';
import {
  createPosterPractice,
  levelRank,
  plainReadings,
} from '../prototypes/corridor/poster/poster-practice.mjs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const LEVELS = { 本: '10級', 一: '10級', 海: '9級', 岸: '8級', 域: '5級', 地: '9級', 鬱: '2級' };
Object.assign(LEVELS, { 疊: '1級', 丐: '' });
// without a level here, so that they stand in no other kanji's list
Object.assign(LEVELS, { 金: '', 持: '', 回: '', 行: '' });
const WORDS = {
  '～本': '～ほん',
  海: 'うみ',
  海岸: 'かいがん',
  地域: 'ちいき',
  海域: 'かいいき',
  本域: 'ほんいき; もといき',
  鬱域: 'うついき',
  // three entries as the app's list has them
  お金持ち: 'かねもち; おかねもち',
  '回る、回す': 'まわる、まわす',
  行く: 'いく; ゆく',
};

/** Opens the studio for one kanji. `see` gives the text of the first element with this attribute. */
async function studio(kanji, { english = true, strict = false } = {}) {
  const marks = [];
  let html = '';
  let nodes = new Map();
  const node = (key) => {
    if (!nodes.has(key)) {
      const on = {};
      nodes.set(key, {
        on,
        value: '',
        dataset: {},
        innerHTML: '',
        classList: { add() {} },
        addEventListener: (name, run) => (on[name] = run),
        focus() {},
      });
    }
    return nodes.get(key);
  };
  const overlay = {
    classList: { add() {}, remove() {} },
    setAttribute() {},
    get innerHTML() {
      return html;
    },
    set innerHTML(text) {
      html = text;
      nodes = new Map();
    },
    querySelector(selector) {
      const [, name] = /^\[([^\]]+)\]$/u.exec(selector) ?? [];
      return name && name !== 'data-at-canvas' && html.includes(name) ? node(name) : null;
    },
    querySelectorAll(selector) {
      const [, name, value] = /^\[([\w-]+)(?:="([^"]+)")?\]$/u.exec(selector) ?? [];
      const values = [...html.matchAll(new RegExp(`${name}="([^"]*)"`, 'gu'))].map(
        ([, one]) => one,
      );
      return [...new Set(values)]
        .filter((one) => value === undefined || one === value)
        .map((one) => {
          const made = node(`${name}="${one}"`);
          made.dataset[name.slice(5).replace(/-(\w)/gu, (_, c) => c.toUpperCase())] = one;
          return made;
        });
    },
  };
  globalThis.document = {
    body: { classList: { contains: (name) => name === 'ui-bi' && english } },
    createElement: () => overlay,
  };
  globalThis.requestAnimationFrame = () => 0;
  const items = Object.entries(LEVELS).map(([char, kk], strokes) => ({
    char,
    kk,
    strokes,
    meaning: char,
    on: [],
    kun: [],
    reading: 'よみ',
    radNum: 1,
    gradeMeta: { label: kk ? 'Grade' : 'Beyond Jōyō (Pre-1/1)' },
  }));
  await loadStrokeAtlas({ atlas: {} });
  const host = { findReadingDistractors: () => ['～ほん', 'もといき', 'ほね', 'まくら'] };
  const practice = createPosterPractice(host, {
    root: { append() {}, dataset: {} },
    data: {
      items,
      byChar: new Map(items.map((it) => [it.char, it])),
      wordsMap: Object.fromEntries(
        Object.entries(WORDS).map(([w, r]) => [w, { w, r, m: 'sample', jlpt: 5 }]),
      ),
      recordLocalPractice: (mark) => marks.push(mark),
    },
  });
  await practice.open(kanji, { strict10Only: strict });
  const press = (name) => node(name).on.click();
  return {
    marks,
    press,
    html: () => html,
    state: practice.getState,
    choices: () => [...html.matchAll(/data-at-choice="([^"]*)"/gu)].map(([, one]) => one),
    said: () => node('data-at-read-fb').innerHTML,
    word: () =>
      html.match(/kp-at-word-box">(.*?)<\/span><span>/u)[1].replace(/<rt>.*?<\/rt>|<[^>]+>/gu, ''),
    type(text) {
      node('data-at-read-in').value = text;
      node('data-at-read-form').on.submit({ preventDefault() {} });
    },
    levels: () => [...new Set(html.match(/準?\d+級/gu) ?? [])],
    step: (name) => press(`data-at-step="${name}"`),
  };
}

test('the plain reading is right for a word written with a mark, and a wrong one is not', async () => {
  assert.deepEqual(plainReadings('～ほん'), ['ほん']);
  assert.deepEqual(plainReadings('いく; ゆく'), ['いく', 'ゆく']);
  assert.deepEqual(plainReadings('けっこん (する)'), ['けっこん']);
  assert.deepEqual(plainReadings('コーヒー'), ['こーひー']);
  for (const right of ['ほん', '～ほん', 'ホン', 'hon', '~hon']) {
    const at = await studio('本');
    assert.equal(at.word(), '～本');
    at.type('ぬぬ');
    assert.equal(at.marks.length, 0, 'a wrong reading keeps no mark');
    assert.match(at.said(), /\(2 kana, begins with 「ほ」\)/u, 'the hint counts the reading');
    at.type(right);
    assert.equal(at.marks.length, 1, `${right} is right`);
    assert.equal(at.marks[0].finalAttempt, 'ほん');
  }
});

test('a reading has to read all that stands in the frame', async () => {
  assert.deepEqual(plainReadings('かねもち; おかねもち', 'お金持ち'), ['おかねもち']);
  assert.deepEqual(plainReadings('まわる、まわす', '回る、回す'), ['まわるまわす']);
  assert.deepEqual(plainReadings('いく; ゆく', '行く'), ['いく', 'ゆく']);
  assert.deepEqual(plainReadings('ほんいき; もといき', '本域'), ['ほんいき', 'もといき']);
  assert.deepEqual(plainReadings('かわ', '川; 河'), ['かわ']);
  assert.deepEqual(plainReadings('なん、なに', '何'), ['なん', 'なに']);
  assert.deepEqual(plainReadings('ち; もちて; もち', '持ち'), ['もち'], 'each kanji is read');
  assert.deepEqual(plainReadings('かおて; おて', 'お手'), ['おて']);
  assert.deepEqual(
    plainReadings('さんかげつ', '三ヶ月'),
    ['さんかげつ'],
    'where none fits, all stay',
  );
  const pair = [
    'まわる、まわす',
    'まわる,まわす',
    'まわる，まわす',
    'まわる､まわす',
    'まわるまわす',
  ];
  pair.push('mawaru mawasu', 'mawaru, mawasu', 'mawaru、mawasu');
  for (const [kanji, word, half, rights, hint, shown] of [
    [
      '持',
      'お金持ち',
      'かねもち',
      ['おかねもち', 'okanemochi'],
      '5 kana, begins with 「お」',
      'おかねもち',
    ],
    ['回', '回る、回す', 'まわる', pair, '6 kana, begins with 「ま」', 'まわる、まわす'],
  ])
    for (const right of [...rights, 'choice', 'reveal']) {
      const at = await studio(kanji);
      assert.equal(at.word(), word);
      assert.ok(!at.html().includes(shown), 'nothing shows the reading before it is asked for');
      at.type(half);
      assert.equal(at.marks.length, 0, `${half} reads only a part of ${word}`);
      assert.ok(at.said().includes(hint), at.said());
      if (right === 'choice') {
        at.press('data-at-rmode="choice"');
        assert.ok(
          at.choices().includes(shown) && !at.choices().includes(half),
          at.choices().join(),
        );
        at.press(`data-at-choice="${shown}"`);
      } else if (right === 'reveal') at.press('data-at="read-reveal"');
      else at.type(right);
      assert.equal(at.marks.length, 1, `${right} is right for ${word}`);
      assert.equal(at.marks[0].finalAttempt, shown.replace('、', ''), 'one form is kept');
      assert.ok(at.said().includes(`${word}（${shown}）`), at.said());
    }
  for (const right of ['いく', 'ゆく']) {
    const at = await studio('行');
    at.type(right);
    assert.equal(at.marks.length, 1, `${right} is right for 行く`);
  }
});

test('the choices show the plain reading once and no second right answer', async () => {
  const at = await studio('本');
  at.press('data-at-rmode="choice"');
  assert.ok(at.choices().includes('ほん'));
  assert.equal(new Set(at.choices()).size, at.choices().length);
  assert.ok(at.choices().every((one) => !/[～〜~]/u.test(one)));
  at.press('data-at-choice="ほん"');
  assert.equal(at.marks[0].mode, 'choice-assisted');

  const two = await studio('域', { strict: true });
  while (two.word() !== '本域') {
    two.press('data-at="read-reveal"');
    two.press('data-at="read-next"');
  }
  two.press('data-at-rmode="choice"');
  assert.ok(two.choices().includes('ほんいき'));
  assert.ok(!two.choices().includes('もといき'), 'the other right reading is no wrong choice');
  two.press('data-at-rmode="typed"');
  two.type('もといき');
  assert.equal(two.marks.at(-1).outcome, 'correct');
});

test('every step names the level the kanji has, and none where it has none', async () => {
  for (const [kanji, level] of [
    ['一', '10級'],
    ['域', '5級'],
    ['疊', '1級'],
  ]) {
    const at = await studio(kanji);
    at.press('data-at="toggle-picker"');
    for (const step of ['reading', 'strokes', 'writing', 'summary']) {
      at.step(step);
      assert.deepEqual(at.levels(), [level], `${kanji}, ${step}`);
    }
  }
  assert.equal(levelRank({ kk: '' }), -1);
  for (const english of [true, false]) {
    const none = await studio('丐', { english });
    for (const step of ['reading', 'strokes', 'writing', 'summary']) {
      none.step(step);
      assert.deepEqual(none.levels(), []);
      assert.ok(!none.html().includes('Pre-1'), 'the school line names no level either');
      assert.ok(none.html().includes(english ? 'No Kanken level' : '漢検の級なし'));
    }
    none.step('reading');
    assert.ok(!none.html().includes('data-at="strict10"'), 'there is no level to be strict about');
  }
});

test('the arrows and the list stay in the level of the kanji', async () => {
  const at = await studio('海');
  at.press('data-at="toggle-picker"');
  const listed = [...at.html().matchAll(/data-at-pick="(.)"/gu)].map(([, one]) => one);
  assert.deepEqual(listed, ['海', '地']);
  assert.match(at.html(), /Kanken 9級 · 1\/2/u);
  at.press('data-at="next-k"');
  assert.equal(at.state().char, '地');
  at.press('data-at="next-k"');
  assert.equal(at.state().char, '海');
});

test('strict keeps the words whose kanji are all of this level or an easier one', async () => {
  const words = async (kanji) => {
    const at = await studio(kanji, { strict: true });
    const seen = [];
    while (at.state().step === 'reading') {
      seen.push(at.word());
      at.press('data-at="read-reveal"');
      at.press('data-at="read-next"');
    }
    return seen;
  };
  assert.deepEqual(await words('海'), ['海']); // 岸 is of 8級 and 域 of 5級
  assert.deepEqual((await words('域')).sort(), ['地域', '本域', '海域'].sort()); // 鬱 is of 2級
});

test('a new mark carries the version and the scope the kept ones have', async () => {
  for (const [strict, scope] of [
    [false, 'atelier-10kyu'],
    [true, 'atelier-10kyu-strict'],
  ]) {
    const at = await studio('域', { strict });
    at.press('data-at="read-reveal"');
    const [mark] = at.marks;
    assert.equal(mark.itemVersion, 'atelier-10kyu-v1');
    assert.equal(mark.scope, scope);
    assert.deepEqual(Object.keys(mark).sort(), [
      'family',
      'finalAttempt',
      'firstAttempt',
      'helpUsed',
      'itemVersion',
      'mode',
      'outcome',
      'retries',
      'scope',
      'target',
    ]);
  }
});

test('one plain sentence says where the marks are, in both languages', async () => {
  const en = await studio('海');
  assert.ok(en.html().includes('Your practice marks are kept only on this device.'));
  const ja = await studio('海', { english: false });
  assert.ok(ja.html().includes('練習の印は、この端末にだけ残ります。'));
  for (const at of [en, ja]) assert.ok(!at.html().includes('bunki.poster'), 'no storage name');
});

test('and it is so: no backup holds the marks yet', () => {
  // the list of what a backup can carry names them, and Export does not write that part yet
  assert.ok(carriedPlace('bunki.poster.practice.v1', 'one:learner'));
  assert.ok(!writesPart(), 'the marks are in a backup now: "only on this device" has to change');
});
