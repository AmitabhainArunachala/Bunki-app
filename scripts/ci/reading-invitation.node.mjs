// Synthetic originals and invented events. No profile or browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildEncounterIndex } from '../build-encounter-index.mjs';
import { makeOccurrence as at } from '../../prototypes/corridor/modules/second-encounter.mjs';
import { readingInvitation as invite } from '../../prototypes/corridor/modules/reading-invitation.mjs';
import { prepareReadingLight, verifyLightAnchor } from '../../prototypes/corridor/modules/reading-light.mjs';
import { projectEncounterEvidence } from '../../prototypes/corridor/modules/encounter-evidence.mjs';
const ink = (s) => ({ s, c: false }),
  term = (s, r) => ({ s, b: s, r, c: true }),
  moon = term('月', 'つき'),
  wind = term('風', 'かぜ');
const page = (name, tokens, authorLevel = 'N4') => {
  const id = 'bunki-graded-' + authorLevel.toLowerCase() + '-' + name;
  return {
    id,
    file: id + '.json',
    title: '話 ' + name,
    pool: 'original',
    lane: 'graded',
    source: 'bunki-original-reading-catalog',
    licence: 'Bunki original',
    truncated: false,
    authorLevel,
    tokens,
  };
};
const line = (name, prefix, t = moon, level) => page(name, [ink(prefix), t, ink('。')], level);
const one = line('one', '山の'),
  two = line('two', '湖の'),
  three = line('three', '丘の'),
  four = line('four', '雲の', wind),
  five = line('five', '谷の', wind);
const a = at(one, 1),
  b = at(two, 1),
  c = at(three, 1),
  d = at(four, 1),
  e = at(five, 1);
const cap = (t, ts = 4, kind = 'lookup', id = 'invented-' + ts) => ({
  ts,
  id,
  kind,
  surface: t.surface,
  lemma: t.word,
  reading: t.reading,
  contextTaskKey: t.passage,
  contextSentence: t.quote,
  source: { context: t.quote },
});
const paired = (t, ts = 6, kind = 'unsure') => ({
  ...cap(t, ts, kind),
  install: 'synthetic',
  seq: 24,
  location: 'typed',
  source: { context: t.quote, venue: 'bunki-corridor', corridorContextKey: t.passage },
});
const save = (t, ts = 5) => ({
  t: 'word',
  id: t.word,
  ts,
  cueReading: t.reading,
  ctx: { p: t.passage, i: t.index, scope: 'sent' },
  from: { passage: t.passage, index: t.index },
});
const meta = (body) => {
  const row = { ...body };
  delete row.tokens;
  return row;
};
const source = ({ passage, index, word, reading }) => ({ passage, index, word, reading });
async function setup(pages = [one, two, three, four, five], captures = [cap(a)], taken = []) {
  const book = new Map(pages.map((p) => [p.id, p]));
  const index = await buildEncounterIndex({ articles: pages }, (id) => book.get(id));
  const calls = { taken: 0, captures: 0, index: 0, loads: [] };
  const options = {
    mode: 'explore',
    personalHost: false,
    current: () => true,
    allowed: (id) => book.has(id),
    catalog: pages.map(meta),
    getArticle: (id) => {
      calls.loads.push(id);
      return book.get(id);
    },
    loadIndex: () => {
      calls.index++;
      return index;
    },
    getCaptures: () => {
      calls.captures++;
      return captures;
    },
    getTaken: () => {
      calls.taken++;
      return taken;
    },
  };
  return { options, calls, ask: (more) => invite({ ...options, ...more }), index, book };
}
test('a prior lookup changes the fresh sentence, without leaking any history into the result', async () => {
  const rows = [cap(a, 12), paired(b, 1, 'known')];
  const { ask, calls } = await setup([one, two, three], rows);
  const result = await ask();
  assert.deepEqual(Object.keys(result).sort(), ['at', 'kind', 'leaves', 'source']);
  assert.deepEqual(result.source, source(a));
  assert.equal(result.kind, 'seen');
  assert.equal(result.at, 12);
  assert.equal(result.leaves.length, 1);
  const leaf = result.leaves[0];
  assert.deepEqual(leaf, {
    origin: a,
    target: c,
    sourceTitle: one.title,
    targetTitle: three.title,
    key: null,
    relation: 'repeat',
    title: null,
    note: null,
    evidence: { origin: 'seen', target: null },
  });
  assert.equal(calls.taken, 1);
  assert.equal(calls.captures, 1);
  assert.equal(calls.index, 1);
  assert.equal(calls.loads.length, new Set(calls.loads).size);
  assert.doesNotMatch(JSON.stringify(result), /synthetic|invented|contextTaskKey|install/);
  assert.equal(await ask({ getCaptures: () => [...rows, cap(c, 3)] }), null);
  assert.equal((await ask({ getCaptures: () => [cap(a, 1)] })).leaves.length, 2);
});
test('proven uncertainty first, then verified Keep, then the newest exposure', async () => {
  const { ask } = await setup();
  const noCue = save(d, 8);
  delete noCue.cueReading;
  const answer = () => ({ status: 'available', reading: 'かぜ', source: 'core', seq: null });
  const options = { getTaken: () => [noCue], savedAnswerFor: answer };
  const recent = cap(a, 99, 'known');
  const cold = await ask({ ...options, getCaptures: () => [recent, paired(b, 0, 'unknown')] });
  assert.deepEqual(cold.source, source(b));
  assert.equal(cold.kind, 'confused');
  assert.equal(cold.at, 0);
  const k = await ask({
    ...options,
    getCaptures: () => [recent, { ...paired(b, 0), reading: 'がつ' }],
  });
  assert.deepEqual(k.source, source(d));
  assert.equal(k.kind, 'kept');
  assert.equal(k.at, 8);
  assert.deepEqual(k.leaves[0].target, e);
  const latest = await ask({
    ...options,
    savedAnswerFor: () => null,
    getCaptures: () => [recent, cap(b, 3), cap(c, 150, 'recalled')],
  });
  assert.deepEqual(latest.source, source(a));
  assert.equal(latest.kind, 'seen');
  assert.equal(latest.at, 99);
  const equal = [cap(a, 1, 'lookup', 'alpha'), cap(b, 1, 'known', 'beta')];
  const tie = await ask({ getCaptures: () => equal });
  assert.deepEqual(tie.source, source(a));
  assert.deepEqual(await ask({ getCaptures: () => [...equal].reverse() }), tie);
});
test('withhold unsafe routes before touching any protected data', async () => {
  for (const mode of ['test', 'after-attempt', 'review', 'before-attempt', undefined]) {
    let calls = 0;
    const guarded = {
      mode,
      personalHost: false,
      get current() {
        calls++;
        return () => true;
      },
      get catalog() {
        calls++;
        return [];
      },
      get getCaptures() {
        calls++;
        return () => [];
      },
    };
    assert.equal(await invite(guarded), null);
    assert.equal(calls, 0);
  }
  for (const personalHost of [true, undefined, 0, 'false']) {
    let calls = 0;
    assert.equal(
      await invite({
        mode: 'explore',
        personalHost,
        get catalog() {
          calls++;
          return [];
        },
        current() {
          calls++;
          return true;
        },
      }),
      null,
    );
    assert.equal(calls, 0);
  }
  const { ask, calls } = await setup();
  const stop = () => {
    throw Error('off');
  };
  for (const delta of [
    { current: undefined },
    { current: () => false },
    { current: async () => true },
    { current: stop },
    { allowed: () => false },
    { allowed: async () => true },
    { allowed: stop },
    { signal: { aborted: true } },
    { catalog: [] },
    { catalog: {} },
    { catalog: [{ ...one, hidden: true }] },
    { catalog: [one, one] },
  ])
    assert.equal(await ask(delta), null);
  assert.deepEqual(calls, { taken: 0, captures: 0, index: 0, loads: [] });
  assert.equal(await invite(), null);
});
test('no candidate from a clipped, duplicate, mismatched, grouped or grade-like event', async () => {
  const { ask } = await setup();
  const tap = cap(a);
  for (const rows of [
    [],
    [tap, tap],
    [{ ...tap, contextSentence: '山の月' }],
    [{ ...tap, source: { context: '昔。' } }],
    [{ ...tap, reading: 'がつ' }],
    [{ ...tap, lemma: '月見' }],
    [{ ...tap, contextTaskKey: two.id }],
    [{ ...tap, kind: 'recalled' }],
    [{ ...tap, kind: 'correction' }],
    [{ ...tap, status: 'scheduled', count: 2, signal: 'unsure' }],
    [{ ...tap, private: true }],
  ])
    assert.equal(await ask({ getCaptures: () => rows }), null);
  for (const delta of [
    { getCaptures: async () => [tap] },
    { getTaken: () => null },
    {
      getTaken: () => {
        throw Error('busy');
      },
    },
    { loadIndex: () => null },
    {
      loadIndex: () => {
        throw Error('offline');
      },
    },
  ])
    assert.equal(await ask(delta), null);
  const repeated = page('echo', [
    moon,
    ink('と'),
    moon,
    ink('。'),
    moon,
    ink('。'),
    moon,
    ink('。'),
  ]);
  const local = await setup([repeated, one], []);
  for (const i of [0, 2, 4, 6]) {
    const m = at(repeated, i);
    assert.equal(await local.ask({ getCaptures: () => [cap(m)] }), null);
    const kept = await local.ask({ getTaken: () => [save(m)] });
    assert.deepEqual(kept.source, source(m));
    assert.equal(kept.leaves[0].origin.index, i);
    assert.equal(await local.ask({ getTaken: () => [{ ...save(m), from: null }] }), null);
  }
});
test('skip private content before inspecting it, recheck every eligible article', async () => {
  const { ask, options } = await setup([one, two], [cap(a)]);
  let reads = 0;
  const hidden = {
    id: 'blocked',
    ts: 500,
    kind: 'unknown',
    private: true,
    get surface() {
      reads++;
      throw Error('private');
    },
    get contextSentence() {
      reads++;
      throw Error('private');
    },
  };
  const teacher = {
    id: 'blocked',
    t: 'word',
    ts: 800,
    by: 'sensei',
    get ctx() {
      reads++;
      throw Error('private');
    },
  };
  assert.deepEqual(
    (await ask({ getCaptures: () => [hidden, cap(a)], getTaken: () => [teacher] })).source,
    source(a),
  );
  assert.equal(reads, 0);
  for (const flags of [
    { private: true },
    { by: 'sensei' },
    { personalHost: true },
    { sourceContext: {} },
    { sourceContextRef: 'synthetic' },
    { libraryCandidate: {} },
    { hidden: true },
    { pool: 'private' },
    { truncated: true },
  ]) {
    assert.equal(await ask({ catalog: [{ ...meta(one), ...flags }, meta(two)] }), null);
    assert.equal(await ask({ catalog: [meta(one), { ...meta(two), ...flags }] }), null);
    assert.equal(
      await ask({ getArticle: (id) => (id === one.id ? one : { ...two, ...flags }) }),
      null,
    );
  }
  assert.equal(await ask({ catalog: [...options.catalog, meta(one)] }), null);
  assert.equal(await ask({ catalog: [...options.catalog, meta(two)] }), null);
  assert.equal(await ask({ getArticle: (id) => (id === one.id ? two : one) }), null);
});
test('if the best word has no route, another real word from the same article can help', async () => {
  const mixed = page('mixed', [term('砂', 'すな'), ink('。夜の'), moon, ink('。')]);
  const dust = at(mixed, 0),
    night = at(mixed, 2);
  const { ask, calls } = await setup(
    [mixed, two],
    [cap(dust, 12, 'unsure'), cap(night, 8, 'known')],
  );
  const choice = await ask();
  assert.deepEqual(choice.source, source(night));
  assert.equal(choice.kind, 'seen');
  assert.deepEqual(choice.leaves[0].target, b);
  assert.equal(calls.index, 1);
  assert.deepEqual(calls.loads.sort(), [mixed.id, two.id].sort());
  const hard = line('hard', '夜の', moon, 'N1');
  const band = await setup([one, hard], [cap(a)]);
  assert.equal(await band.ask({ level: 'N5' }), null);
  assert.deepEqual((await band.ask({ level: 'N1' })).leaves[0].target, at(hard, 1));
});
test('losing the current view, signal or permission cancels work in flight', async () => {
  const { ask, options } = await setup([one, two], [cap(a)]);
  for (const lose of ['current', 'abort', 'source', 'target']) {
    const ctr = new globalThis.AbortController();
    let live = true,
      revoked = null,
      further = 0;
    const choice = await ask({
      signal: ctr.signal,
      current: () => live,
      allowed: (id) => id !== revoked,
      getArticle: async (id, { signal }) => {
        assert.equal(signal, ctr.signal);
        if (!live || signal.aborted) further++;
        if (id === two.id) {
          if (lose === 'current') live = false;
          if (lose === 'abort') ctr.abort();
          if (lose === 'source') revoked = one.id;
          if (lose === 'target') revoked = two.id;
        }
        return options.getArticle(id);
      },
    });
    assert.equal(choice, null);
    assert.equal(further, 0);
  }
  let live = true,
    reads = 0;
  const stale = await ask({
    current: () => live,
    getCaptures: () => {
      live = false;
      return [cap(a)];
    },
    getTaken: () => {
      reads++;
      return [];
    },
    getArticle: () => {
      reads++;
      return one;
    },
  });
  assert.equal(stale, null);
  assert.equal(reads, 0);
});
test('reuse already loaded current originals and share bounded work inside one activation only', async () => {
  const pages = structuredClone([one, two]);
  const history = [cap(a)];
  const freeze = (v) => {
    if (v && typeof v === 'object') {
      for (const item of Object.values(v)) freeze(item);
      Object.freeze(v);
    }
    return v;
  };
  const { ask, calls } = await setup(pages, history);
  const result = await ask({ catalog: freeze(pages), getCaptures: () => freeze(history) });
  assert.deepEqual(result.source, source(a));
  assert.equal(calls.loads.length, 0);
  const many = Array.from({ length: 24 }, (_, i) => line('other-' + i, '外' + i + 'の'));
  const broad = await setup([one, ...many]);
  const blocked = await broad.ask({
    getArticle: (id) => {
      broad.calls.loads.push(id);
      return id === one.id ? one : null;
    },
  });
  assert.equal(blocked, null);
  assert.ok(broad.calls.loads.length <= 8);
  assert.equal(broad.calls.loads.length, new Set(broad.calls.loads).size);
  const odd = ['水', '山', '空', '木', '道', '村'].map((w, i) =>
    line('odd-' + i, '外の', term(w, 'あ')),
  );
  const spare = await setup(
    odd,
    odd.map((r, i) => cap(at(r, 1), i)),
  );
  assert.equal(await spare.ask(), null);
  assert.ok(spare.calls.loads.length <= 3);
  assert.ok(spare.calls.index <= 1);
});

test('never recover a source from a duplicate identity or an effect that has gone stale', async () => {
  const { ask } = await setup([one, two], []);
  const lookup = cap(a, 7),
    item = save(a);
  assert.equal(await ask({ getCaptures: () => [lookup, { ...lookup, private: true }] }), null);
  assert.equal(await ask({ getTaken: () => [{ ...item, by: 'sensei' }, item] }), null);
  assert.equal(await ask({ getTaken: () => [item, { ...item, removed: true }] }), null);
  const q = await ask({
    getCaptures: () => [paired(a, 5, 'unknown'), cap(a, 7), paired(a, 3, 'unsure')],
    getTaken: () => [save(a, 10)],
  });
  assert.equal(q.kind, 'confused');
  assert.equal(q.at, 5);
  for (const key of ['source', 'index', 'target']) {
    let live = true,
      after = 0;
    const harness = await setup([one, two]);
    const gate =
      (name, fn) =>
      (...args) => {
        if (!live) after++;
        if (name === key) live = false;
        return fn(...args);
      };
    const response = await harness.ask({
      current: () => live,
      getArticle: (id) => gate(id === one.id ? 'source' : 'target', harness.options.getArticle)(id),
      loadIndex: gate('index', harness.options.loadIndex),
    });
    assert.equal(response, null);
    assert.equal(after, 0);
  }
});

test('withdrawn text or consent during loading withholds the invitation and the loaders see only the signal', async () => {
  const { ask } = await setup([one, two]);
  const signal = new globalThis.AbortController().signal;
  const calls = [];
  const okay = await ask({
    signal,
    getArticle: (...args) => {
      calls.push(args);
      return args[0] === one.id ? one : two;
    },
  });
  assert.ok(okay);
  assert.deepEqual(calls, [
    [one.id, { signal }],
    [two.id, { signal }],
  ]);
  for (const update of [
    (body) => {
      body.tokens[1].r = 'がつ';
    },
    (body) => {
      body.hidden = true;
    },
    (body) => {
      body.private = true;
    },
    (body) => {
      body.sourceContext = { id: 'synthetic' };
    },
  ]) {
    const first = structuredClone(one);
    const response = await ask({
      getArticle: (id) => {
        if (id === one.id) return first;
        update(first);
        return two;
      },
    });
    assert.equal(response, null);
  }
  const changed = structuredClone(two);
  changed.tokens[1].r = 'がつ';
  assert.equal(await ask({ getArticle: (id) => (id === one.id ? one : changed) }), null);
});

test('no stale source event or callback may survive a view change during projection', async () => {
  const both = page('two-words', [moon, ink('。'), wind, ink('。')]);
  const rows = [save(at(both, 0), 1), save(at(both, 2), 2)];
  const active = await setup([both, two, five], [], rows);
  let live = true,
    after = 0;
  const answer = await active.ask({
    current: () => live,
    savedAnswerFor: ({ id }) => {
      if (!live) after++;
      live = false;
      return {
        status: 'available',
        source: 'core',
        reading: id === moon.b ? moon.r : wind.r,
        seq: null,
      };
    },
  });
  assert.equal(answer, null);
  assert.equal(after, 0);
  const old = cap(a, 4);
  const moving = await setup([one, two], [old]);
  const result = await moving.ask({
    loadIndex: () => {
      old.ts = 5;
      return moving.index;
    },
  });
  assert.equal(result, null);
});

test('a revealed front yields to another sentence about the same uncertainty, without new evidence',async()=>{
  const rows=Object.freeze([paired(a,12),cap(d,60)].map(Object.freeze));
  const prior=JSON.stringify(rows);
  const {ask}=await setup([one,two,three,four,five],rows);
  const first=await ask();
  assert.deepEqual(first.source,source(a));assert.equal(first.kind,'confused');
  assert.equal(first.leaves.length,2);
  const [x,y]=first.leaves;
  const next=await ask({disclosedAt:q=>q===x.target.quote?0:-1});
  assert.deepEqual(next.source,first.source);
  assert.deepEqual(next.leaves,[y]);assert.equal(next.reread,undefined);
  const exhausted=await ask({disclosedAt:q=>[y.target.quote,x.target.quote].indexOf(q)});
  assert.deepEqual(exhausted.leaves,[y]);assert.equal(exhausted.reread,true);
  assert.equal(exhausted.kind,'confused');assert.equal(exhausted.at,12);
  assert.equal(exhausted.leaves[0].evidence.target,null);
  assert.equal(JSON.stringify(rows),prior);
  assert.deepEqual((await ask()).leaves,first.leaves,'no module-global progression');
});
test('a disclosed line cannot survive withdrawal, Finish, a prior lookup or a lost owner on the next visit',async()=>{
  const {ask,calls}=await setup([one,two]);
  const expired={includeOpening:true,disclosedAt:()=>0};
  assert.equal((await ask(expired)).reread,true);
  assert.equal(await ask({...expired,allowed:id=>id!==two.id}),null);
  assert.equal(await ask({...expired,freshTarget:id=>id!==two.id}),null);
  assert.equal(await ask({...expired,getCaptures:()=>[cap(a,1),cap(b,2)]}),null);
  let live=true;
  assert.equal(await ask({current:()=>live,disclosedAt:()=>{live=false;return -1}}),null);
  for(const overrides of [{mode:'attempt'},{personalHost:true},{current:()=>false}]){
    const before=JSON.stringify(calls);
    assert.equal(await ask({...expired,...overrides}),null);
    assert.equal(JSON.stringify(calls),before);
  }
});
// More ordinary matches than the first four indexed destinations.
const moonPages = () => ['里', '川', '海', '夜', '谷', '森', '冬', '春'].map(
  (place, i) => line('place-' + i, place + 'の'));
test('exhausted ordinary matches yield to another exact-level sentence before a reread', async () => {
  const pages = moonPages(), first = at(pages[0], 1);
  const rows = [paired(first, 51)], shown = [];
  const { ask, calls, book } = await setup([...pages, line('far', '星の', moon, 'N3')], rows);
  const options = {
    level: 'N4', manualLevel: 'N4', includeOpening: true, disclosedAt: q => shown.indexOf(q),
    freshTarget: id => book.get(id).authorLevel === 'N4',
    currentEvidence: () => ({ recent: rows, saved: [] }),
  };
  for (const [i, page] of pages.slice(1).entries()) {
    calls.loads.length = calls.index = 0;
    const answer = await ask(options);
    assert.equal(answer?.kind, 'confused');
    assert.deepEqual(answer.source, source(first));
    assert.equal(answer.reread, undefined);
    assert.deepEqual(answer.leaves[0].target, at(page, 1));
    assert.ok(answer.leaves.every(l => !shown.includes(l.target.quote) && l.target.level === 'N4'));
    shown.push(answer.leaves[0].target.quote);
    assert.equal(calls.index, 1);
    assert.equal(calls.loads.length, i < 4 ? 5 : 8);
    assert.equal(new Set(calls.loads).size, calls.loads.length);
  }
  const exhausted = await ask(options);
  assert.equal(exhausted.reread, true);
  assert.equal(exhausted.leaves[0].target.quote, shown[0]);
  assert.equal((await ask({ ...options, disclosedAt: () => -1 })).leaves[0].target.quote, shown[0]);
  calls.loads.length = 0;
  const changed = q => calls.loads.includes(pages[5].id) ? -1 : shown.indexOf(q);
  assert.equal(await ask({ ...options, disclosedAt: changed }), null, 'visit changed while loading');
});

test('a prior lookup also excludes that sentence in a later book, and Back keeps the verified pair', async () => {
  const pages = moonPages(), first = at(pages[0], 1);
  pages[5] = line('place-5', '川　の');
  pages[7] = line('place-7', '春の', term('月', 'がつ'));
  const rows = [paired(first, 51), ...pages.slice(1, 5).map((p, i) => cap(at(p, 1), i + 1))];
  const { ask, book, index, options } = await setup(pages, rows);
  const currentEvidence = () => ({ recent: rows, saved: [] });
  const answer = await ask({ level: 'N4', currentEvidence });
  assert.equal(answer?.kind, 'confused');
  assert.deepEqual(answer.source, source(first));
  assert.deepEqual(answer.leaves.map(l => l.target), [at(pages[6], 1)]);
  const active = answer.leaves[0];
  const back = {
    ...options, level: 'N4', source: answer.source, intent: 'fresh',
    getArticle: row => book.get(row.id), loadIndex: () => index,
    getEvidence: input => projectEncounterEvidence({
      ...input, personalHost: false, freshInvitation: true, captures: rows, taken: [],
    }),
    resume: { intent: 'fresh', choices: answer.leaves, active, revealed: true,
      personalized: true, reason: { kind: 'confused', at: 51 } },
    freshTarget: id => id !== active.target.passage,
  };
  assert.deepEqual((await prepareReadingLight(back))[0]?.target, active.target);
  assert.deepEqual(await prepareReadingLight({ ...back, resume: { ...back.resume, revealed: false } }), []);
  assert.equal(await verifyLightAnchor({ ...active.target, reading: 'がつ' }, back), null);
});

test('a later ordinary match cannot survive lost ownership, a withdrawn record or a new lookup', async () => {
  const pages = moonPages().slice(0, 6), first = at(pages[0], 1);
  const rows = [paired(first, 51), ...pages.slice(1, 5).map((p, i) => cap(at(p, 1), i + 1))];
  const { ask, options } = await setup(pages, rows);
  for (const change of ['owner', 'withdrawn', 'lookup', 'finish']) {
    let later = false;
    const answer = await ask({
      getArticle(id) { if (id === pages[5].id) later = true; return options.getArticle(id); },
      current: () => !(later && change === 'owner'),
      freshTarget: id => !(later && change === 'finish' && id === pages[5].id),
      currentEvidence: () => ({
        recent: later && change === 'withdrawn' ? [] :
          later && change === 'lookup' ? [...rows, cap(at(pages[5], 1), 32)] : rows,
        saved: [],
      }),
    });
    assert.equal(later, true, change);
    assert.equal(answer, null, change);
  }
});

test('an exact occurrence pin breaks an ordinary tie without another load or another disclosure', async () => {
  const control = await setup([one, two, three]);
  const initial = await control.ask();
  const [first, second] = initial.leaves;
  const after = await setup([one, two, three]);
  const other = first.target.passage;
  const pins = (id, index) => index !== 1 ? null :
    id === other ? ['1234567', 1, 'agree'] : ['1234567', 0, 'review', 1];
  const promoted = await after.ask({ senseAt: pins });
  assert.deepEqual(promoted, { ...initial, leaves: [second, first] });
  assert.deepEqual(after.calls, control.calls);
  assert.deepEqual((await after.ask({ senseAt: id =>
    id === other ? ['9123456', 0, 'agree'] : ['1234567', 0, 'agree'] })), promoted);
  assert.deepEqual(await after.ask(), initial);
  const disclosed = await after.ask({ senseAt:pins, disclosedAt:q => q === second.target.quote ? 3 : -1 });
  assert.deepEqual(disclosed.leaves, [first]);
  const unavailable = await after.ask({ senseAt:pins, freshTarget:id => id !== second.target.passage });
  assert.deepEqual(unavailable.leaves, [first]);
  const captured = await after.ask({ senseAt:pins, getCaptures:() => [cap(a, 3), cap(second.target, 2)] });
  assert.deepEqual(captured.leaves, [first]);
});
test('missing or malformed pins and identical spelling alone cannot manufacture a sense', async () => {
  const { ask } = await setup([one, two, three]);
  const initial = await ask();
  const [first, second] = initial.leaves;
  const matching = ['1234567', 0, 'agree'];
  for (const missing of [
    null, undefined, ['name', 'review'], ['reading', 'review'], ['0123456', 0, 'agree'],
    ['1234567', -1, 'agree'], ['1234567', '0', 'agree'], ['1234567', 0, ''],
    ['1234567', 0, 'unverified'], ['1234567', 0, 'agree', -1], Promise.resolve(matching),
  ]) {
    const pins = id => id === first.target.passage ? ['1234567', 1, 'agree'] : missing;
    assert.deepEqual(await ask({ senseAt:pins }), initial);
    assert.deepEqual(await ask({ senseAt:id => id === a.passage ? missing : id === second.target.passage ? matching : pins(id) }), initial);
    assert.deepEqual(await ask({ senseAt:id => id === a.passage ? matching : pins(id) }), initial);
  }
  assert.deepEqual(await ask({ senseAt:() => { throw Error('cold'); } }), initial);
  const extra = { senseAt: id => id === first.target.passage ? null : matching };
  assert.deepEqual((await ask(extra)).leaves, [second, first]);
  let live = true, lookups = 0;
  const senseAt = () => { lookups++; live = false; return matching; };
  assert.equal(await ask({ mode:'attempt', senseAt }), null);
  assert.equal(await ask({ personalHost:true, senseAt }), null);
  assert.equal(lookups, 0);
  assert.equal(await ask({ current:() => live, senseAt }), null);
  assert.equal(lookups, 1);
});
test('a pin cannot promote a harder text or displace the active learner reason', async () => {
  const hard = line('beyond', '雪の', moon, 'N3');
  const { ask } = await setup([one, two, hard, four, five], [cap(a, 1, 'unsure'), cap(d, 8)]);
  const initial = await ask();
  assert.equal(initial.kind, 'confused');
  assert.deepEqual(initial.leaves.map(l => l.target), [b, at(hard, 1)]);
  assert.deepEqual(await ask({ senseAt: id => ['1234567', Number(id === b.passage), 'agree'] }), initial);
});
test('a chosen level protects the front from a much harder destination',async()=>{
  const hard=line('cloud','雪の',moon,'N2');
  const {ask}=await setup([one,hard]);
  assert.equal(await ask({level:'N5',disclosedAt:()=>-1}),null);
  assert.equal((await ask({level:'N3',disclosedAt:()=>-1})).leaves[0].target.passage,hard.id);
});

// The fourth book contains a still-active difficulty. Three later corrections
// in three other books must not make the learner look like a stranger.
function correctedHistory() {
  const previous = [one, two, three].map((r, i) =>
    line('prior-' + i, '丘の', term(['森', '空', '鳥'][i], ['もり', 'そら', 'とり'][i])));
  const marks = previous.map(r => at(r, 1));
  const newRows = marks.flatMap((t, i) => [paired(t, 30 + i, 'unsure'), paired(t, 90 + i, 'known')]);
  return { pages: [...previous, four, five], marks, newRows };
}
for (const reason of ['confused', 'kept']) {
  test('verified corrections leave a real ' + reason + ' source available for the next unmarked line', async () => {
    const { pages, newRows } = correctedHistory();
    const rows = reason === 'kept' ? newRows : [paired(d, 1, 'unknown'), ...newRows];
    const taken = reason === 'kept' ? [save(d, 1)] : [];
    const before = structuredClone({ rows, taken });
    const { ask, calls } = await setup(pages, rows, taken);
    const choice = await ask({ currentEvidence: () => ({ recent: rows, saved: taken }) });
    assert.deepEqual(choice?.source, source(d));
    assert.equal(choice.kind, reason);
    assert.equal(choice.at, 1);
    assert.equal(choice.leaves[0].target.passage, e.passage);
    assert.equal(choice.leaves[0].evidence.target, null);
    assert.equal(choice.leaves[0].evidence.origin, reason);
    assert.equal(calls.loads.length, 5);
    assert.equal(new Set(calls.loads).size, calls.loads.length);
    assert.equal(calls.index, 1);
    assert.deepEqual({ rows, taken }, before);
  });
}
test('an uncertain report needs an exact later recognition before recycling its source slot', async () => {
  for (const variant of ['same time', 'different reading', 'other sentence', 'lookup', 'duplicate', 'foreign', 'contradiction']) {
    const { pages, newRows } = correctedHistory();
    for (let i = 1; i < newRows.length; i += 2) {
      const r = newRows[i];
      if (variant === 'same time') r.ts = newRows[i-1].ts;
      if (variant === 'different reading') r.reading = 'べつ';
      if (variant === 'other sentence') {
        pages[(i-1)/2].tokens.push(ink('別の'), pages[(i-1)/2].tokens[1], ink('。'));
        r.contextSentence = r.source.context = '別の' + r.surface + '。';
      }
      if (variant === 'lookup') r.kind = 'lookup';
      if (variant === 'duplicate') r.id = 'reused';
      if (variant === 'foreign') r.source.venue = 'foreign';
      if (variant === 'contradiction') r.source.context = '別。';
    }
    const { ask, calls } = await setup(pages, [paired(d, 1), ...newRows]);
    const result = await ask();
    assert.equal(result, null, variant);
    assert.equal(calls.loads.includes(four.id), false, variant);
    assert.ok(calls.loads.length <= 3, variant);
  }
});
test('withdrawal while the replacement source loads never leaks the resulting front', async () => {
  const { pages, newRows } = correctedHistory();
  const rows = [paired(d, 1), ...newRows];
  const { ask, options } = await setup(pages, rows);
  let current = true;
  const result = await ask({
    current: () => current,
    async getArticle(id) {
      assert.equal(current, true);
      if (id === four.id) current = false;
      return options.getArticle(id);
    },
  });
  assert.equal(current, false);
  assert.equal(result, null);
});

test('a longer run of corrected books still costs only one replacement and never spends the target slots', async () => {
  const books = Array.from({ length: 10 }, (_, i) => line('corrected-' + i, '本の' + i + 'の'));
  const records = books.flatMap((r, i) => [paired(at(r, 1), 100 + i), paired(at(r, 1), 300 + i, 'known')]);
  const { ask, calls } = await setup([...books, four, five], [...records, paired(d, 1)]);
  const choice = await ask();
  assert.equal(choice?.kind, 'confused');
  assert.deepEqual(choice.source, source(d));
  assert.equal(choice.leaves[0].target.passage, e.passage);
  assert.equal(calls.loads.filter(id => id.includes('corrected-')).length, 3);
  assert.equal(calls.loads.length, 5);
});
