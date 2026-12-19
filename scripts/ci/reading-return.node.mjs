import test from 'node:test';
import assert from 'node:assert/strict';
const from = (file) =>
  import(new URL('../../prototypes/corridor/modules/' + file, import.meta.url));
const { makeOccurrence } = await from('second-encounter.mjs');
const { hashLemma, copyOriginal, stampOriginal } = await from('encounter-library.mjs');
const { projectEncounterEvidence } = await from('encounter-evidence.mjs');
const { readingInvitation } = await from('reading-invitation.mjs');
const { prepareReadingLight, verifyLightAnchor } = await from('reading-light.mjs');
const { restoredState, mountPageLight } = await from('page-light.mjs');

const ink = (s) => ({ s });
const word = () => ({ s: '単語', b: '単語', r: 'たんご', c: true, p: '名詞' });
function book(name, lead, suffix = '。') {
  const id = 'bunki-graded-n4-' + name;
  return {
    id,
    file: id + '.json',
    title: '例 ' + name,
    authorLevel: 'N4',
    lane: 'graded',
    licence: 'Bunki original',
    pool: 'original',
    truncated: false,
    source: 'bunki-original-reading-catalog',
    tokens: [ink(lead), word(), ink(suffix)],
  };
}
async function indexOf(books) {
  const p = [];
  const sorted = [...books].sort((x, y) => (x.id < y.id ? -1 : 1));
  for (const row of sorted) p.push([row.id, await stampOriginal(copyOriginal(row))]);
  return { v: 1, p, r: { [hashLemma('単語')]: p.map((_, i) => i) } };
}
const event = (a, id, kind = 'lookup') => ({
  id,
  ts: 1,
  kind,
  contextTaskKey: a.passage,
  contextSentence: a.quote,
  surface: a.surface,
  lemma: a.word,
  reading: a.reading,
  source: { context: a.quote },
});
const pin = ({ origin, target, relation, key }) => ({
  origin: { ...origin },
  target: { ...target },
  relation,
  key,
});
const pageState = (leaf, intent = 'fresh') => ({
  index: 29,
  align: 87,
  revealed: true,
  identity: { intent, ...pin(leaf) },
});
async function setup() {
  const books = [book('a', '甲の'), book('b', '乙の'), book('c', '丙の'), book('d', '丁の')];
  const origin = makeOccurrence(books[0], 1);
  const captures = [event(origin, 'fiction')];
  const calls = { articles: [], index: 0, history: 0 };
  let sidecar = await indexOf(books);
  const common = {
    mode: 'explore',
    catalog: books,
    current: () => true,
    allowed: () => true,
    loadIndex: () => {
      calls.index++;
      return sidecar;
    },
  };
  const invitation = await readingInvitation({
    ...common,
    personalHost: false,
    getCaptures: () => captures,
    getTaken: () => [],
    getArticle: (id) => books.find((b) => b.id === id),
  });
  assert.equal(invitation?.leaves.length, 3);
  const choices = invitation.leaves.map(pin);
  const active = choices[1];
  const resume = { intent: 'fresh', active, choices, personalized: true, revealed: true };
  const opts = {
    ...common,
    source: invitation.source,
    intent: 'fresh',
    resume,
    getArticle: (row) => {
      calls.articles.push(row.id);
      return books.find((b) => b.id === row.id);
    },
    getEvidence: (args) => {
      calls.history++;
      return projectEncounterEvidence({ ...args, personalHost: false, captures, taken: [] });
    },
  };
  calls.index = 0;
  return {
    books,
    captures,
    calls,
    opts,
    choices,
    active,
    resume,
    restore: (over) => prepareReadingLight({ ...opts, ...over }),
    renew: async () => {
      sidecar = await indexOf(books);
    },
  };
}
test('an already revealed line survives a lookup and a later known event elsewhere, never reranks or wraps', async () => {
  const f = await setup();
  const [previous, choice, next] = f.choices;
  f.captures.push(event(choice.target, 'after'), event(next.target, 'future', 'known'));
  const before = JSON.stringify(f.captures);
  const leaves = await f.restore();
  assert.equal(leaves.length, 1);
  assert.deepEqual(pin(leaves[0]), choice);
  assert.deepEqual(leaves[0].evidence, { origin: 'seen', target: 'seen' });
  assert.equal(f.calls.articles.includes(previous.target.passage), false);
  assert.equal(f.calls.index, 1);
  assert.equal(f.calls.history, 1);
  assert.equal(new Set(f.calls.articles).size, f.calls.articles.length);
  assert.deepEqual(restoredState(pageState(choice), 'fresh', leaves), {
    index: 0,
    align: 87,
    revealed: true,
  });
  assert.equal(JSON.stringify(f.captures), before);
  assert.deepEqual(await f.restore({ resume: { ...f.resume, revealed: false } }), []);
});
test('the origin must still be evidenced, while a generic line has no personalization or newness claim', async () => {
  const f = await setup();
  f.captures.length = 0;
  assert.deepEqual(await f.restore(), []);
  const generic = await f.restore({ resume: { ...f.resume, personalized: false } });
  assert.ok(generic.length);
  assert.deepEqual(generic[0].evidence, { origin: null, target: null });
  assert.equal(Object.hasOwn(generic[0], 'new'), false);
  assert.equal(Object.hasOwn(generic[0], 'unseen'), false);
  assert.equal(await verifyLightAnchor(f.active.origin, f.opts), null);
});
test('a new earlier article cannot occupy a chosen place, even beyond the original result limit', async () => {
  const f = await setup();
  for (const n of ['b1', 'b2', 'b3', 'b4', 'b5']) f.books.push(book(n, n + 'の'));
  f.books.reverse();
  await f.renew();
  const leaves = await f.restore();
  assert.deepEqual(leaves.map(pin), f.choices.slice(1));
  assert.ok(f.calls.articles.every((id) => !/-b[1-5]$/u.test(id)));
  const state = pageState(f.active);
  assert.deepEqual(restoredState(state, 'fresh', [...leaves].reverse()), {
    index: 1,
    align: 87,
    revealed: true,
  });
  assert.equal(restoredState(state, 'fresh', [leaves[1]]), null);
  assert.equal(restoredState(state, 'fresh', [leaves[0], leaves[0]]), null);
  assert.equal(restoredState(state, 'compare', leaves), null);
  assert.equal(restoredState(state, 'fresh', [{ ...leaves[0], relation: 'contrast' }]), null);
});
test('a token shift needs a current edition and repairs both indices without a sentence substitution', async () => {
  const f = await setup();
  for (const a of [f.active.origin, f.active.target]) {
    const b = f.books.find((x) => x.id === a.passage);
    b.tokens.splice(0, 1, ink(b.tokens[0].s.charAt(0)), ink('の'));
  }
  assert.deepEqual(await f.restore(), [], 'old index is stale');
  await f.renew();
  const [leaf] = await f.restore();
  assert.equal(leaf.origin.index, 2);
  assert.equal(leaf.target.index, 2);
  assert.equal(leaf.target.quote, f.active.target.quote);
  assert.equal((await verifyLightAnchor(f.active.target, f.opts)).index, 2);
  assert.equal(restoredState(pageState(f.active), 'fresh', [leaf]).align, 87);
  const dst = f.books.find((b) => b.id === f.active.target.passage);
  dst.tokens.push(...dst.tokens.map((t) => ({ ...t })));
  await f.renew();
  assert.deepEqual(await f.restore(), [], 'the count of matching sentences changed');
  assert.equal(
    await verifyLightAnchor(f.active.origin, f.opts),
    null,
    'a stale counterpart also blocks audio',
  );
});
test('withdrawn, private, substituted, disallowed or missing selected text never falls back', async () => {
  for (const change of [
    (b) => {
      b.hidden = true;
    },
    (b) => {
      b.private = true;
    },
    (b) => {
      b.libraryCandidate = true;
    },
    (b) => {
      b.tokens[1].r = 'ちがう';
    },
    (b) => {
      b.tokens[0].s = '別の';
    },
  ]) {
    const f = await setup(),
      dst = f.books.find((b) => b.id === f.active.target.passage);
    change(dst);
    if (!dst.hidden) await f.renew();
    assert.deepEqual(await f.restore(), []);
    assert.equal(f.calls.history, 0);
  }
  const f = await setup();
  assert.deepEqual(await f.restore({ allowed: (id) => id !== f.active.target.passage }), []);
  assert.deepEqual(await f.restore({ mode: 'assessment' }), []);
  assert.deepEqual(await f.restore({ current: () => false }), []);
  assert.deepEqual(await f.restore({ resume: { ...f.resume, choices: f.choices.slice(2) } }), []);
  assert.deepEqual(f.calls, { index: 0, articles: [], history: 0 });
});
test('late withdrawal while projecting history cancels the display and both actions', async () => {
  const f = await setup();
  let active = true;
  const over = {
    current: () => active,
    getEvidence: (args) => {
      const rows = f.opts.getEvidence(args);
      active = false;
      return rows;
    },
  };
  assert.deepEqual(await f.restore(over), []);
  assert.equal(active, false);
  for (const anchor of [f.active.origin, f.active.target])
    assert.equal(await verifyLightAnchor(anchor, { ...f.opts, ...over }), null);
});
test('a deliberate comparison verifies the selected origin instead of rerunning dictionary search', async () => {
  const f = await setup();
  f.books.unshift(book('0', '前の'));
  f.captures.length = 0;
  await f.renew();
  const leaves = await f.restore({
    intent: 'compare',
    source: { word: '単語', reading: 'たんご' },
    resume: { ...f.resume, intent: 'compare', personalized: false },
  });
  assert.deepEqual(leaves.map(pin), f.choices);
  assert.equal(restoredState(pageState(f.active, 'compare'), 'compare', leaves).index, 1);
  assert.ok(!f.calls.articles.includes(f.books[0].id));
});
test('fronts remove repeated quotes and direct reading cues without editing the Japanese', async () => {
  const f = await setup();
  const [first, second, third] = f.choices;
  const article = (key) => f.books.find((b) => b.id === key.target.passage);
  article(first).tokens[2].s = '（たんご）。';
  article(third).tokens[0].s = article(second).tokens[0].s;
  await f.renew();
  const base = { ...f.opts };
  delete base.resume;
  const leaves = await prepareReadingLight({ ...base, unmarked: true });
  assert.deepEqual(
    leaves.map((l) => l.target.quote),
    [second.target.quote],
  );
  assert.equal(article(first).tokens[2].s, '（たんご）。');
  assert.equal(await verifyLightAnchor(first.target, f.opts), null);
});

// A tiny supplied document keeps controller tests in-process. No browser.
function room(leaves, extra = {}) {
  let focus = null;
  const doc = {
    createElement: (tag) => new Element(tag),
    createTextNode: (s) => Object.assign(new Element('#text'), { textContent: s }),
  };
  class Element {
    constructor(tag) {
      this.tag = tag;
      this.children = [];
      this.attr = {};
      this.events = {};
      this.style = { setProperty() {} };
      this.ownerDocument = doc;
      this.textContent = '';
    }
    append(...nodes) {
      this.children.push(...nodes);
    }
    appendChild(n) {
      this.append(n);
      return n;
    }
    replaceChildren(...nodes) {
      this.children = nodes;
    }
    setAttribute(k, v) {
      this.attr[k] = String(v);
    }
    addEventListener(k, f) {
      this.events[k] = f;
    }
    removeEventListener(k) {
      delete this.events[k];
    }
    fire(k = 'click') {
      this.events[k]?.({ target: this });
    }
    focus() {
      focus = this.attr.id;
    }
  }
  const host = new Element('div'),
    states = [],
    events = [];
  const control = mountPageLight(host, {
    language: 'en',
    intent: 'fresh',
    leaves,
    onChange: (s) => states.push(s),
    stop: () => events.push('stop'),
    listen: () => events.push('sound'),
    openOccurrence: () => events.push('open'),
    ...extra,
  });
  const flat = (e) => [e, ...e.children.flatMap(flat)];
  const nodes = () => flat(host);
  return {
    control,
    states,
    events,
    focus: () => focus,
    nodes,
    find: (key) => nodes().find((n) => n.attr.id === 'page-light-' + key),
  };
}
test('a real detached controller renders only the front, keeps focus and never wraps a fresh visit', async () => {
  const f = await setup(),
    leaves = await f.restore({ resume: { ...f.resume, revealed: false } });
  const page = room(leaves);
  assert.ok(page.find('show'));
  assert.equal(page.states[0].revealed, false);
  assert.equal(
    page
      .nodes()
      .some(
        (n) => n.tag === 'mark' || n.tag === 'input' || n.textContent === f.active.origin.quote,
      ),
    false,
  );
  page.find('show').fire();
  const range = page.find('align');
  range.value = 81;
  range.fire('input');
  const state = page.states.at(-1);
  const returned = room([...leaves].reverse(), { state, focusId: 'page-light-read-target' });
  assert.equal(returned.find('align').value, '81');
  assert.equal(returned.focus(), 'page-light-read-target');
  assert.equal(returned.states.at(-1).index, 1);
  const missing = room([leaves[1]], { state });
  assert.ok(missing.find('back'));
  assert.ok(!missing.find('show') && !missing.find('read-target'));
  page.find('next').fire();
  assert.equal(page.states.at(-1).revealed, false);
  page.find('show').fire();
  assert.equal(page.find('next'), undefined);
  assert.deepEqual(page.events, ['stop']);
});
test('pending confirmations cannot switch the answer or resurrect a destroyed visit', async () => {
  const f = await setup(),
    leaves = await f.restore();
  let confirm;
  const page = room(leaves, {
    confirmPage: (_, commit) => {
      confirm = commit;
    },
  });
  page.find('show').fire();
  confirm(leaves[1]);
  assert.ok(page.find('show'));
  assert.equal(page.states.at(-1).revealed, false);
  page.control.destroy();
  confirm(leaves[0]);
  assert.equal(page.find('read-target'), undefined);
  assert.deepEqual(page.events, ['stop']);
});
