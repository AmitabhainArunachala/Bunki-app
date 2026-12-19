import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { buildEncounterIndex } from '../build-encounter-index.mjs';
import { findCandidates } from '../../prototypes/corridor/modules/encounter-library.mjs';
import {
  makeOccurrence,
  resolveOccurrence,
} from '../../prototypes/corridor/modules/second-encounter.mjs';

const ink = (s) => ({ s, c: false });
const word = (s, r, b = s, p = '名詞') => ({ s, r, b, p, c: true });
const tree = word('木', 'き');
const form = (ending, read = 'よ', p = '動詞') => ({
  ...word('読' + ending, read + ending, '読む', p),
  f: [{ t: '読', r: read }, { t: ending }],
});
function page(slug, authorLevel = 'N3', token = tree, head = '秘文' + slug) {
  const id = 'bunki-graded-' + authorLevel.toLowerCase() + '-' + slug;
  return {
    id,
    authorLevel,
    source: 'bunki-wp9b-reading-catalog',
    pool: 'original',
    licence: 'Bunki original',
    lane: 'graded',
    truncated: false,
    file: id + '.json',
    title: 'Secret title',
    tokens: [ink(head), token, ink('。')],
  };
}
const row = (p) => Object.fromEntries(Object.entries(p).filter(([key]) => key !== 'tokens'));
const base = page('first');
const origin = makeOccurrence(base, 1);
const near = page('near');
const next = page('next', 'N4');
const more = page('more', 'N2');
const far = page('far', 'N1');
const all = [base, near, next, more, far];
const byId = (items) => (id) => items.find((a) => a.id === id);
async function build(items = all, extra = {}) {
  return buildEncounterIndex({ articles: items.map(row), ...extra }, byId(items));
}
function options(items, index, calls = [], extra = {}) {
  return {
    eligible: (id) => Boolean(byId(items)(id)),
    loadIndex: async () => index,
    loadArticle: async (id, opts) => {
      calls.push(id);
      assert.deepEqual(Object.keys(opts), ['signal']);
      return byId(items)(id);
    },
    ...extra,
  };
}
const ids = (anchors) => anchors.map((a) => a.passage);

test('packed hints contain no Japanese, titles or records, yield stable unique sorted passage positions', async () => {
  const single = page('unique', 'N3', word('林', 'はやし'));
  const pages = [...all, single, { ...page('echo'), tokens: [tree, tree, ink('を数える。')] }];
  const before = structuredClone(pages);
  const index = await build(pages);
  assert.deepEqual(pages, before);
  assert.equal(JSON.stringify(index), JSON.stringify(await build([...pages].reverse())));
  assert.deepEqual(Object.keys(index).sort(), ['p', 'r', 'v']);
  assert.equal(index.v, 1);
  assert.ok(!/[木き林秘文]|Secret title|reading|privateNote/u.test(JSON.stringify(index)));
  assert.deepEqual(
    index.p.map(([id]) => id),
    pages.map((p) => p.id).sort(),
  );
  assert.equal(Object.keys(index.r).length, 1);
  assert.deepEqual(
    Object.values(index.r)[0],
    index.p.map((_, i) => i).filter((i) => index.p[i][0] !== single.id),
  );
});

test('published originals only, filtered before reads, source and level must agree', async () => {
  const excluded = [
    { source: 'unadmitted' },
    { truncated: true },
    { published: false },
    { hidden: true },
    { review: 'draft' },
    { licence: 'CC BY' },
    { pool: 'private' },
    { authorLevel: 'N1' },
    { file: '../body.json' },
    { lane: 'archive' },
    { id: '../escape' },
  ].map((change, i) => ({ ...page('bad' + i), ...change }));
  const read = [];
  const hidden = page('hidden');
  const index = await buildEncounterIndex(
    {
      articles: [base, hidden, ...excluded, near].map(row),
      libraryVisibility: { active: true, hideIds: [hidden.id] },
    },
    (id) => {
      read.push(id);
      return byId([base, near])(id);
    },
  );
  assert.deepEqual(read.sort(), [base.id, near.id].sort());
  assert.deepEqual(index, await build([base, near]));
  await assert.rejects(build([base, base]));
  await assert.rejects(build([base], { libraryVisibility: { active: true } }));
  for (const bad of [null, near, { ...base, tokens: [null] }, { ...base, pool: 'personal' }]) {
    await assert.rejects(buildEncounterIndex({ articles: [row(base)] }, () => bad));
  }
});

test('closest readable passages first with one stretch step and exact original token anchors', async () => {
  const index = await build();
  const calls = [];
  const opts = options(all, index, calls);
  const out = await findCandidates({ ...origin, index: 80 }, opts);
  assert.deepEqual(ids(out), [near.id, next.id, more.id]);
  for (const a of out) assert.equal(resolveOccurrence(byId(all)(a.passage), a), 1);
  assert.equal(calls.length, 4);
  assert.deepEqual(ids(await findCandidates(origin, { ...opts, level: 'N5' })), [next.id]);
  assert.deepEqual(ids(await findCandidates(origin, { ...opts, level: 'N1', limit: 1 })), [far.id]);
  assert.deepEqual(
    ids(await findCandidates(origin, { ...opts, eligible: (id) => id !== near.id })),
    [next.id, more.id],
  );
  const disabled = options(all, index, [], { eligible: () => Promise.resolve(true) });
  assert.deepEqual(await findCandidates(origin, disabled), []);
});

test('exact kana and positive ruby evidence distinguish alternate inflections from guesses', async () => {
  const source = page('source', 'N3', form('み'));
  const yes = page('alternate', 'N3', form('む'));
  const exact = {
    ...page('exact', 'N3', form('む')),
    tokens: [form('む'), ink('か'), form('み'), ink('。')],
  };
  const bad = [
    form('む', 'ど'),
    form('む', 'よ', '名詞'),
    { ...form('む'), r: 'べつ' },
    { ...form('む'), f: undefined },
    { ...form('む'), f: [{ t: '読', r: 'よ' }, { t: 'め' }] },
    word('よむ', 'よむ', '読む'),
  ];
  const pages = [source, yes, exact, ...bad.map((token, i) => page('wrong' + i, 'N3', token))];
  const out = await findCandidates(
    makeOccurrence(source, 1),
    options(pages, await build(pages), [], { limit: 6 }),
  );
  assert.deepEqual(ids(out), [yes.id, exact.id]);
  assert.deepEqual(
    out.map((t) => t.index),
    [1, 2],
  );
  const kana = [
    page('one', 'N4', word('コップ', '')),
    page('two', 'N4', word('コップ', 'コップ')),
    page('three', 'N4', word('コップ', 'こむ')),
  ];
  const found = await findCandidates(makeOccurrence(kana[0], 1), options(kana, await build(kana)));
  assert.deepEqual(ids(found), [kana[1].id]);
});

test('missing, stale, duplicate and malformed hints never open an answer', async () => {
  const sameLine = page('copy', 'N3', tree, base.tokens[0].s);
  const pages = [base, near, sameLine];
  const index = await build(pages);
  const opts = options(pages, index);
  for (const bad of [
    null,
    undefined,
    {},
    { ...index, v: 7 },
    { ...index, p: [] },
    { ...index, r: null },
    { ...index, r: { [Object.keys(index.r)[0]]: [0, 9999] } },
  ]) {
    assert.deepEqual(await findCandidates(origin, { ...opts, loadIndex: async () => bad }), []);
  }
  for (const change of [
    { loadIndex: null },
    { loadArticle: null },
    { eligible: undefined },
    { limit: 0 },
    { limit: -1 },
    { limit: 2.3 },
    { level: 'N9' },
    {
      loadIndex: async () => {
        throw Error('offline');
      },
    },
  ]) {
    assert.deepEqual(await findCandidates(origin, { ...opts, ...change }), []);
  }
  assert.deepEqual(await findCandidates({ ...origin, offset: 250 }, opts), []);
  assert.deepEqual(await findCandidates(null, opts), []);
  assert.deepEqual(await findCandidates(origin), []);
  for (const which of [base, near]) {
    const changed = { ...which, tokens: [...which.tokens, ink('本文が変わった。')] };
    const altered = pages.map((a) => (a.id === which.id ? changed : a));
    assert.deepEqual(await findCandidates(origin, options(altered, index)), []);
  }
  assert.deepEqual(await findCandidates(origin, { ...opts, loadArticle: () => base }), []);
  assert.deepEqual(
    await findCandidates(origin, {
      ...opts,
      loadArticle: async (id) => {
        if (id === base.id) return base;
        throw Error('offline');
      },
    }),
    [],
  );
});

test('bounded loads, policy revocation, cancellation and zero-access denied origin', async () => {
  const pages = [base, ...Array.from({ length: 28 }, (_, i) => page('article-' + i))];
  const index = await build(pages);
  const calls = [];
  const opts = options(pages, index, calls);
  const capped = await findCandidates(origin, { ...opts, limit: 800 });
  assert.equal(capped.length, 6);
  assert.ok(calls.length <= 7);
  assert.deepEqual(
    ids(capped),
    pages
      .slice(1)
      .map((p) => p.id)
      .sort()
      .slice(0, 6),
  );
  let failed = 0;
  const errors = await findCandidates(origin, {
    ...opts,
    limit: 2,
    loadArticle: async (id) => {
      if (id === base.id) return base;
      failed++;
      throw Error('gone');
    },
  });
  assert.deepEqual(errors, []);
  assert.ok(failed > 0 && failed <= 4);
  let touched = 0;
  const denied = {
    ...opts,
    eligible: () => false,
    loadIndex: async () => {
      touched++;
      return index;
    },
  };
  assert.deepEqual(await findCandidates(origin, denied), []);
  assert.equal(touched, 0);
  const ctl = new globalThis.AbortController();
  let loads = 0;
  const abandoned = {
    ...opts,
    signal: ctl.signal,
    loadArticle: async (id, { signal }) => {
      assert.equal(signal, ctl.signal);
      if (id !== base.id) {
        loads++;
        ctl.abort();
      }
      return byId(pages)(id);
    },
  };
  assert.deepEqual(await findCandidates(origin, abandoned), []);
  assert.equal(loads, 1);
  assert.deepEqual(await findCandidates(origin, { ...abandoned, loadIndex: denied.loadIndex }), []);
  assert.equal(touched, 0);
  let allowed = true;
  const revoked = {
    ...opts,
    eligible: () => allowed,
    loadArticle: async (id) => {
      if (id !== base.id) allowed = false;
      return byId(pages)(id);
    },
  };
  assert.deepEqual(await findCandidates(origin, revoked), []);
});

test('CLI reads only a packaged manifest and regular original files, isolated in a synthetic temporary folder', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'encounter-fixture-'));
  const result = join(temp, 'hints.json');
  const run = () =>
    spawnSync(process.execPath, ['scripts/build-encounter-index.mjs', temp, result], {
      encoding: 'utf8',
      timeout: 5000,
    });
  try {
    await writeFile(join(temp, 'index.json'), JSON.stringify({ articles: [row(near), row(base)] }));
    await writeFile(join(temp, base.file), JSON.stringify(base));
    await writeFile(join(temp, near.file), JSON.stringify(near));
    const cli = run();
    assert.equal(cli.status, 0, cli.stderr);
    assert.deepEqual(JSON.parse(await readFile(result, 'utf8')), await build([base, near]));
    await rm(result);
    await rm(join(temp, near.file));
    await writeFile(join(temp, 'private.json'), JSON.stringify(near));
    await symlink(join(temp, 'private.json'), join(temp, near.file));
    assert.notEqual(run().status, 0);
    await assert.rejects(readFile(result, 'utf8'));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('all three published lanes of read originals survive, unadmitted variations do not', async () => {
  const read = (slug, lane) => {
    const p = page(slug);
    const id = p.id.replace('-graded-', '-read-');
    return {
      ...p,
      id,
      file: id + '.json',
      lane,
      source: 'bunki-original-reading-catalog',
      review: 'approved',
    };
  };
  const admitted = [base, read('study', 'graded'), read('letter', 'essay'), read('report', 'news')];
  const bad = [
    read('draft', 'notes'),
    { ...read('test', 'essay'), source: 'bunki-wp9b-reading-catalog' },
    { ...page('bad'), file: '../bad.json' },
  ];
  const loaded = [];
  const index = await buildEncounterIndex({ articles: [...admitted, ...bad].map(row) }, (id) => {
    loaded.push(id);
    return byId(admitted)(id);
  });
  assert.deepEqual(loaded, admitted.map((p) => p.id).sort());
  const out = await findCandidates(origin, options(admitted, index));
  assert.deepEqual(
    ids(out),
    admitted
      .slice(1)
      .map((p) => p.id)
      .sort(),
  );
  for (const visibility of [
    { active: 'true', hideIds: [] },
    { active: true, hideIds: [null] },
    { active: true, hideIds: [base.id, base.id] },
  ]) {
    let deniedReads = 0;
    await assert.rejects(
      buildEncounterIndex({ articles: admitted.map(row), libraryVisibility: visibility }, (id) => {
        deniedReads++;
        return byId(admitted)(id);
      }),
    );
    assert.equal(deniedReads, 0);
  }
});

test('query cannot use an unverified bucket or retain earlier results revoked midflight', async () => {
  const pages = [base, page('oak'), page('pine'), page('yew')];
  const index = await build(pages);
  const hash = Object.keys(index.r)[0];
  const source = index.p.findIndex(([id]) => id === base.id);
  const noSource = { ...index, r: { [hash]: index.r[hash].filter((i) => i !== source) } };
  const calls = [];
  assert.deepEqual(await findCandidates(origin, options(pages, noSource, calls)), []);
  assert.ok(calls.every((id) => id === base.id));
  const denied = new Set();
  const out = await findCandidates(
    origin,
    options(pages, index, [], {
      eligible: (id) => !denied.has(id),
      loadArticle: async (id) => {
        if (id === pages[2].id) denied.add(pages[1].id);
        return byId(pages)(id);
      },
    }),
  );
  assert.ok(out.every((t) => !denied.has(t.passage)));
  const sourceGone = await findCandidates(
    origin,
    options(pages, index, [], {
      eligible: (id) => !denied.has(id),
      loadArticle: async (id) => {
        if (id !== base.id) {
          denied.add(base.id);
          throw Error('unavailable');
        }
        return byId(pages)(id);
      },
    }),
  );
  assert.deepEqual(sourceGone, []);
});
