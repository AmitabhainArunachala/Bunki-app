import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const s = readFileSync(new URL('../../prototypes/corridor/sky/mount.mjs', import.meta.url), 'utf8');
const a = s.indexOf('function mountChart(');
const b = s.indexOf('\n}', a);
const source = s.slice(a, b + 2);
test('The chart is lazy and called only after engine ownership is established', () => {
  assert.ok(a >= 0 && b > a);
  assert.match(source, /import\(here\(['"]star7\/night-chart\.mjs['"]\)\)/);
  assert.ok(s.indexOf('mountChart(api)', s.indexOf('api = engine.mount(host')) > 0);
  assert.equal((s.match(/night-chart\.mjs/g) || []).length, 1);
});
async function run(state, after = {}, bad = false) {
  let calls = [],
    loaded = 0;
  const init = new Function(
    'load',
    'state',
    'here',
    'let {api,standing}=state;\n' +
      source.replace('import(', 'load(') +
      '\nreturn async(after)=>{const promise=mountChart(api);Object.assign(state,after);api=state.api;standing=state.standing;await promise;}',
  );
  const fn = init(
    async (path) => {
      loaded++;
      assert.equal(path, 'star7/night-chart.mjs');
      if (bad) throw new Error('optional');
      return {
        installNightChart(api) {
          calls.push(api);
        },
      };
    },
    state,
    (x) => x,
  );
  await fn(after);
  return [loaded, calls];
}
const demo = () => ({ ok: true, W: {}, S: { dead: false } });
test('Resolve only against live identity, failed import leaves engine alone', async () => {
  const api = demo();
  const ok = () => ({ standing: 'star7', api });
  assert.deepEqual(await run(ok()), [1, [api]]);
  assert.deepEqual(await run(ok(), { api: demo() }), [1, []]);
  assert.deepEqual(await run(ok(), { standing: 'kyoto' }), [1, []]);
  assert.deepEqual(await run(ok(), {}, true), [1, []]);
  for (const standing of ['kyoto', 'one', 'v3', ''])
    assert.deepEqual(await run({ standing, api }), [0, []]);
  for (const item of [{ ok: false }, null, { ...api, S: { dead: true } }])
    assert.deepEqual(await run({ standing: 'star7', api: item }), [0, []]);
});
