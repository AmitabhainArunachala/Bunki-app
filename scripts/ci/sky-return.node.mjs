import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(
  new URL('../../prototypes/corridor/sky/star6/sky-web.js', import.meta.url),
  'utf8',
);
function trial() {
  const W = {
    ready: true,
    D: {
      words: [
        ['沸騰', 'ふっとう'],
        ['街', 'まち'],
        ['街', 'がい'],
        ['町', 'まち'],
        ['町', 'まち'],
        ['隠す', 'かくす'],
      ],
      kanji: [['文'], ['火']],
    },
    byKanji: new Map([
      ['文', 0],
      ['火', 1],
    ]),
    star: { ok: true, hid: new Set([5]) },
  };
  const web = { cur: null },
    S = { dead: false },
    api = {
      destroy() {
        S.dead = true;
      },
    },
    log = [];
  let denied = false;
  const open = (kind, id) => {
    if (!denied) {
      web.cur = { kind, id };
      log.push([kind, id]);
    }
  };
  W.starGo = (i) => {
    log.push(['star', i]);
    return true;
  };
  const i = src.indexOf('// Wall handoff begins'),
    j = src.indexOf('// Wall handoff ends', i);
  assert.ok(i > 0 && j > i);
  const compile = new Function(
    'api',
    'W',
    'S',
    'web',
    'open',
    src.slice(i, j) + '\nreturn finishWallVisit;',
  );
  const done = compile(api, W, S, web, open);
  assert.match(
    src.slice(src.indexOf('function close()'), src.indexOf('function drawTrail(')),
    /finishWallVisit\(\)/,
  );
  return {
    api,
    W,
    S,
    web,
    log,
    done,
    deny: () => {
      denied = true;
    },
  };
}
test('the chosen word never degrades to a first glyph, zero is a valid address, return is one-shot', () => {
  const s = trial();
  let calls = [];
  assert.equal(
    s.api.openWord('沸騰', 'フットウ', (...args) => calls.push(args)),
    true,
  );
  assert.deepEqual(s.log, [['w', 0]]);
  s.done();
  s.done();
  assert.deepEqual(calls, [[]]);
  assert.equal(
    s.api.openKanji('文', (...args) => calls.push(args)),
    true,
  );
  assert.deepEqual(s.log.at(-1), ['k', 0]);
  s.done();
  assert.deepEqual(calls, [[], []]);
  s.api.openKanji('火');
  assert.deepEqual(s.log.at(-1), ['star', 1]);
});
test('genuine matching reading is mandatory for an ambiguous spelling', () => {
  const s = trial();
  for (const [w, r] of [
    ['街', ''],
    ['沸騰', 'ふどう'],
    ['沸', 'ふっとう'],
    ['町', 'まち'],
    ['隠す', 'かくす'],
    [null, ''],
  ])
    assert.equal(s.api.openWord(w, r), false, w);
  assert.equal(
    s.api.openKanji('文字', () => {}),
    false,
  );
  assert.deepEqual(s.log, []);
  assert.equal(s.api.openWord('街', 'がい'), true);
  assert.deepEqual(s.log, [['w', 2]]);
  s.W.ready = false;
  assert.equal(s.api.openWord('沸騰'), false);
  s.W.ready = true;
  s.deny();
  assert.equal(
    s.api.openKanji('文', () => {}),
    false,
  );
});
test('refusal preserves the pending owner, a new visit supersedes it exactly once and teardown cannot reopen a poster', () => {
  const s = trial(),
    log = [];
  assert.ok(s.api.openWord('沸騰', 'ふっとう', (v) => log.push(['a', v])));
  assert.equal(
    s.api.openKanji('空', () => log.push('x')),
    false,
  );
  assert.deepEqual(log, []);
  assert.ok(s.api.openKanji('火', (v) => log.push(['b', v])));
  assert.deepEqual(log, [['a', false]]);
  s.api.destroy();
  s.done();
  assert.deepEqual(log, [
    ['a', false],
    ['b', false],
  ]);
  assert.equal(s.S.dead, true);
  assert.equal(s.api.openWord('沸騰', 'ふっとう'), false);
  assert.equal(
    s.api.openKanji('文', () => log.push('y')),
    false,
  );
});
