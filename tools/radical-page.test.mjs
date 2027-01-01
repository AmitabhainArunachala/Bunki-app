// The radical page: every one of them answers a touch, its red is the radical itself, the chosen level stands open, and
// what one learner folded open stays with that learner. Real page functions and data, no browser (support/radical-page-app.mjs).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { CORRIDOR, DATA, look, makeApp, settle } from './support/radical-page-app.mjs';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 }); // whole pages of hundreds of tiles, on a busy machine

// Counted by eye on the drawn strokes, not taken from the data file: [page, kanji, strokes that must be red]
const RED = [
  [7, '五', [0, 3]],
  [178, '違', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]],
  [86, '鳥', []],
  [86, '魚', []],
  [86, '馬', []],
  [86, '鳴', []],
  [86, '点', [5, 6, 7, 8]],
  [86, '秋', [5, 6, 7, 8]],
  [86, '畑', [0, 1, 2, 3]],
  [86, '黒', [7, 8, 9, 10]],
  [32, '吉', []],
  [32, '声', []],
  [32, '売', []],
  [33, '吉', [0, 1, 2]],
  [33, '周', []],
  [32, '地', [0, 1, 2]],
  [32, '堂', [8, 9, 10]],
  [74, '組', []],
  [74, '助', []],
  [74, '前', []],
  [74, '青', []],
  [74, '肺', []],
  [74, '朝', [8, 9, 10, 11]],
  [74, '明', [4, 5, 6, 7]],
  [130, '肺', [0, 1, 2, 3]],
  [130, '朝', []],
  [130, '有', []],
  [72, '書', []],
  [72, '曲', []],
  [72, '時', [0, 1, 2, 3]],
  [72, '白', []],
  [72, '暗', [0, 1, 2, 3]],
  [11, '輸', []],
  [7, '語', []],
  [7, '次', []],
  [15, '冷', [0, 1]],
  [15, '弱', []],
  [12, '兄', []],
  [12, '光', []],
  [12, '元', []],
  [12, '公', [0, 1]],
  [10, '兄', [3, 4]],
  [27, '広', []],
  [27, '店', []],
  [27, '原', [0, 1]],
  [9, '行', []],
  [9, '待', []],
  [9, '休', [0, 1]],
  [14, '安', []],
  [14, '空', []],
  [14, '写', [0, 1]],
  [40, '空', []],
  [40, '安', [0, 1, 2]],
  [24, '囲', []],
  [24, '協', [0, 1]],
  [56, '成', []],
  [56, '代', [2, 3, 4]],
  [109, '貝', []],
  [109, '道', []],
  [109, '眠', [0, 1, 2, 3, 4]],
  [75, '秋', []],
  [75, '校', [0, 1, 2, 3]],
  [146, '酒', []],
  [146, '要', [0, 1, 2, 3, 4, 5]],
  [154, '頭', []],
  [154, '財', [0, 1, 2, 3, 4, 5, 6]],
  [37, '犬', []],
  [37, '知', []],
  [36, '死', []],
  [36, '外', [0, 1, 2]],
  [119, '番', []],
  [117, '音', []],
  [117, '竜', [0, 1, 2, 3, 4]],
  [117, '滝', []],
  [163, '院', []],
  [170, '都', []],
  [163, '都', [8, 9, 10]],
  [170, '院', [0, 1, 2]],
  [30, '兄', [0, 1, 2]],
  [30, '品', [0, 1, 2, 3, 4, 5, 6, 7, 8]],
  [47, '川', [0, 1, 2]],
  [146, '西', [0, 1, 2, 3, 4, 5]],
  [72, '東', [1, 2, 3, 4]],
  [72, '凍', [3, 4, 5, 6]],
  [140, '満', [3, 4, 5]],
];

/** the large sign is drawn, and a touch writes it again from its first stroke to its last */
function answers(app, name) {
  const page = look(app);
  expect(page.strokes, `${name}: the large sign is a dead letter`).toBeGreaterThan(0);
  app.play(20000);
  expect(page.written(), `${name}: written to the end`).toBe(page.strokes);
  page.glyph.click();
  app.play(40);
  expect(look(app).written(), `${name}: the touch does nothing`).toBeLessThan(page.strokes);
}
const level = (c) =>
  ({ '10級': 5, '9級': 5, '8級': 4, '7級': 4, '6級': 3, '5級': 3, '4級': 2, '3級': 2 })[
    DATA.kanji[c]?.kk
  ] ?? (DATA.kanji[c]?.kk ? 1 : null);
const unfold = async (app, i = 0) => {
  look(app).folds[i].el.querySelector('summary').click();
  await app.settle();
  expect(look(app).folds[i].open).toBe(true);
};
const anyOpen = (app) => look(app).folds.some((fold) => fold.open);

describe('every radical page of a visit answers', () => {
  test('two, three, and the same one twice', async () => {
    const app = await makeApp();
    for (const [n, c] of [
      [30, '口'],
      [85, '氵'],
      [86, '火'],
      [86, '火'],
    ]) {
      app.radical(n);
      await app.settle();
      answers(app, c);
    }
    app.bySign('土');
    await app.settle();
    answers(app, '土 by its sign');
  });
  test('all 214 in one visit', async () => {
    const app = await makeApp();
    const dead = [];
    for (let n = 1; n <= 214; n++) {
      app.radical(n);
      await settle(3);
      if (!look(app).strokes) dead.push(DATA.radInfo[n].c);
      app.state.stack = [];
    }
    expect(dead).toEqual([]);
  });
  test('without the strokes it stays a letter and does not pretend to be a button', async () => {
    const app = await makeApp({ offline: true });
    app.radical(30);
    await app.settle();
    expect(look(app).strokes).toBe(0);
    expect(look(app).glyph.getAttribute('role')).toBe(null);
  });
});

describe('red is the radical itself', () => {
  const tiles = new Map();
  beforeAll(async () => {
    const app = await makeApp();
    for (let n = 1; n <= 214; n++) {
      app.radical(n);
      await settle(2);
      for (const t of look(app).tiles) tiles.set(`${n} ${t.c}`, t);
      app.state.stack = [];
    }
  });
  test.each(RED)('page %i, %s: %j', (n, c, strokes) => {
    expect(tiles.get(`${n} ${c}`)?.lit ?? []).toEqual(strokes);
  });
  test('the pages do carry red, and only on strokes that exist', () => {
    const red = [...tiles.values()].filter((t) => t.lit.length);
    expect(red.length).toBeGreaterThan(4000);
    expect(red.filter((t) => t.lit.some((i) => i >= DATA.strokes[t.c].length))).toEqual([]);
  });
});

test('the chosen level alone stands open, the nearest where a page has none of it', async () => {
  const wrong = [];
  for (const chosen of [5, 3, 1]) {
    const app = await makeApp({ level: `N${chosen}` });
    for (let n = 1; n <= 214; n++) {
      app.radical(n);
      const page = look(app);
      app.state.stack = [];
      const away = page.tiles
        .map((t) => level(t.c))
        .filter(Boolean)
        .map((l) => Math.abs(l - chosen));
      if (!away.length) continue;
      const open = [...new Set(page.tiles.filter((t) => !t.folded).map((t) => level(t.c)))];
      if (open.length !== 1 || open[0] === null || Math.abs(open[0] - chosen) !== Math.min(...away))
        wrong.push(`N${chosen} ${DATA.radInfo[n].c}: ${open}`);
    }
  }
  expect(wrong).toEqual([]);
});

describe('what a learner folded open', () => {
  const opened = [
    ['by its number', (app) => app.radical(86)],
    ['by its sign', (app) => app.bySign('火')],
  ];
  test.each(opened)('stays on Back, also when the page is built anew · %s', async (_, open) => {
    for (const changed of [false, true]) {
      const app = await makeApp({ level: 'N3' });
      open(app);
      await app.settle();
      await unfold(app);
      app.go({ t: 'kanji', id: '灯' });
      app.back({ changed });
      await app.settle();
      expect(look(app).folds.map((fold) => fold.open)).toEqual(
        look(app).folds.map((_fold, i) => i === 0),
      );
    }
  });
  test.each(opened)(
    'is not there for another learner: page standing, page covered, page opened again · %s',
    async (_, open) => {
      for (const way of ['standing', 'covered', 'again']) {
        const app = await makeApp({ level: 'N3' });
        open(app);
        await app.settle();
        await unfold(app);
        if (way === 'covered') app.go({ t: 'kanji', id: '灯' });
        app.switchLearner({ closes: way === 'again' });
        if (way === 'covered') app.back();
        if (way === 'again') open(app);
        await app.settle();
        expect(look(app).folds.length, way).toBeGreaterThan(0);
        expect(anyOpen(app), way).toBe(false);
      }
    },
  );
  test('belongs to this one visit and level', async () => {
    const app = await makeApp({ level: 'N3' });
    app.radical(86);
    await app.settle();
    await unfold(app);
    app.state.level = 'N5';
    app.renderAll();
    await app.settle();
    expect(anyOpen(app)).toBe(false);
    app.back();
    app.state.level = 'N3';
    app.radical(86);
    await app.settle();
    expect(anyOpen(app)).toBe(false);
  });
});

test('both files the page reads are kept for use without a network', () => {
  const worker = readFileSync(join(CORRIDOR, 'sw.js'), 'utf8');
  expect(worker).toContain("'data/share_alike/radical-strokes.json'");
  expect(worker).toContain("'data/original/radical-alikes.json'");
});
