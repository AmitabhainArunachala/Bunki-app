import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
const src = readFileSync('prototypes/corridor/living-world/lw-modal.mjs', 'utf8');
const wall = readFileSync('prototypes/corridor/poster/poster-app.mjs', 'utf8');

test('an unfocused touch still returns to the Living World door', () => {
  const body = wall.match(
    /else if \(act === 'open-living' && state\.selectedChar\) \{([\s\S]+?)\n {4}\} else/,
  )[1];
  let callback;
  const saved = [];
  const state = { open: true, selectedChar: '文' };
  const data = { byChar: new Map() };
  const host = {
    openLivingWorld: (t, f) => {
      assert.equal(t, '文');
      callback = f;
    },
  };
  // The callback-only host uses the same connected-button and visit guards
  // as the live Wall. Run those guards from the shipping source as well.
  const origin = wall.match(/^ {2}function wallOrigin\(button\) \{[^]*?^ {2}\}/m)[0];
  const actBtn = { getClientRects: () => [{}] };
  let mounted = true;
  state.wallEpoch = 6;
  runInNewContext('(function(){' + origin + body + '})()', {
    host,
    state,
    data,
    actBtn,
    radicalVisit: null,
    root: { contains: (node) => mounted && node === actBtn },
    captureWallSnapshot: () => ({
      focusedAct: null,
      detailScroll: 381,
      selectedChar: state.selectedChar,
    }),
    restoreWallSnapshot: (s) => saved.push(s),
  });
  callback();
  assert.deepEqual(saved, [{ focusedAct: 'open-living', detailScroll: 381, selectedChar: '文' }]);
  state.open = false;
  callback();
  assert.equal(saved.length, 1);
  state.open = true;
  mounted = false;
  callback();
  assert.equal(saved.length, 1);
  mounted = true;
  state.selectedChar = '別';
  callback();
  assert.equal(saved.length, 1);
  state.selectedChar = '文';
  state.wallEpoch++;
  callback();
  assert.equal(saved.length, 1);
});
test('focus goes to the active step or input immediately and never follows a stale timer', () => {
  const fn = src.match(/^ {2}function landInPractice\(\) \{[^]*?^ {2}}/m)?.[0];
  const go = (step, judged = true, alive = true, view = 'master') => {
    const log = [];
    const el = (name) => ({
      focus: (o) => log.push([name, o.preventScroll]),
      scrollIntoView: (o) => log.push(o.block),
    });
    runInNewContext('(' + fn + ')()', {
      step,
      view,
      el,
      alive,
      isJudged: () => judged,
      dialog: { querySelector: el },
    });
    return log;
  };
  for (const step of [1, 2, 3])
    assert.deepEqual(go(step, false), [['.lw-sbtn.is-active', true], 'nearest']);
  assert.deepEqual(go(3), [['s3-input', true], 'nearest']);
  assert.deepEqual(go(4), [['s4-word', true], 'nearest']);
  assert.deepEqual(go(2, true, false), []);
  assert.deepEqual(go(1, true, true, 'scene'), []);
  assert.doesNotMatch(src, /setTimeout\([^\n]+inp\.focus/);
});
