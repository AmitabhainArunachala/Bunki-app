/* global queueMicrotask, setImmediate */
// Behavioral nonshared quote control. No browser, private state, service, network, voice or personal material.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
const base = 'prototypes/corridor/';
const read = (p) => readFileSync(resolve(p), 'utf8');
const hash = (s) => createHash('sha256').update(s).digest('hex');
const voice = read(base + 'modules/voice-layer.mjs'),
  speak = read(base + 'speak.js');
const fixture = read('scripts/ci/voice-passage.node.mjs');
assert.equal(hash(fixture), '5a9af9b05d2d0c76cef3c2146d98bbbb8c952b36fc516d1c92e10239a8edaa60');
function part(s, a, b) {
  const i = s.indexOf(a),
    j = s.indexOf(b, i + a.length);
  assert(i >= 0 && j > i, a);
  return s.slice(i, j);
}
const imports = {};
for (const [, names, ref] of voice.matchAll(/^import \{([^}]+)\} from ['"]\.\/([^'"]+)['"];?$/gm)) {
  const lib = await import(pathToFileURL(resolve(base + 'modules/' + ref)));
  for (const x of names
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)) {
    assert(Object.hasOwn(lib, x));
    imports[x] = lib[x];
  }
}
const sourceId = 'bunki-read-n2-japan-us-chip-fab';
const q = read(base + 'data/articles/' + sourceId + '.json');
assert.equal(hash(q), '5e5287f8844218fd46adc6d0b771f03d8eb05ddd4ab8417d2d336a10e24fc3f1');
const tokens = JSON.parse(q).tokens.map((t) => t.s),
  start = 0,
  end = tokens.findIndex((s) => '。！？'.includes(s)) + 1;
assert(end > 1);
const text = tokens.slice(start, end).join(''),
  sourceDigest = hash(JSON.stringify(tokens));
const meta = Object.freeze({
  sourceKind: 'bundled-passage',
  sourceId,
  sourceDigest,
  unit: 'token-index',
  start,
  end,
});
const expected = {
  sourceId,
  sourceDigest,
  start,
  end,
  voiceKey: 'article:' + sourceId,
  textHash: hash(text),
};
const same = (o) =>
  Object.keys(expected).length === Object.keys(o).length &&
  Object.keys(expected).every((k) => expected[k] === o[k]);
const quote = '<local test question>';
const selector = {
  teacher: '.teacher-context > p.teacher-source-quote',
  speak: '.speak-inquiry > p.speak-inquiry-quote',
};
function kit(callback) {
  const src = [
    part(fixture, 'const n = (cls,', 'const env='),
    part(fixture, 'const noop=()=>{};', "test('manual preview requires"),
    '({rehearsal,element,n})',
  ]
    .join('\n')
    .replace(
      'const api=install(host);',
      'host.approvedBundledQuote=callback; const api=install(host);',
    )
    .replace(
      'if(extraRule&&s.includes(extraRule.find))return [extraRule.node];',
      'if(extraRule&&s.split(",").some(group=>group.trim()===extraRule.find))return [extraRule.node];',
    );
  return runInNewContext(src, {
    imports,
    voice,
    assert,
    URL,
    setImmediate,
    queueMicrotask,
    runInNewContext,
    callback,
  });
}
function speakNode(el, source, visible = text) {
  let box;
  const view = {
    els: {
      body: {
        prepend: (b) => {
          box = b;
        },
      },
    },
    st: { scene: { kind: 'inquiry', source: { ...source, quote: visible }, question: quote } },
    el,
    t: (a, b) => b,
  };
  runInNewContext(
    part(speak, 'function paintInquiry()', 'function paintScript()') + '\npaintInquiry();',
    view,
  );
  const node = box.querySelector('.speak-inquiry-quote'),
    question = box.querySelector('.speak-inquiry-question');
  assert(node && question);
  assert.equal(node.textContent, visible);
  assert.equal(question.textContent, quote);
  assert(!('bundledVoiceQuote' in question));
  return node;
}
function sourceNode(type, k, source = meta, visible = text) {
  if (type === 'speak') return speakNode(k.element, source, visible);
  const node = k.element('p', 'teacher-source-quote', visible);
  k.element('section', 'teacher-context', node);
  if (source) Object.defineProperty(node, 'bundledVoiceQuote', { value: source });
  return node;
}
async function setup(
  type,
  { source = meta, visible = text, permit = same, settings = {}, before = null } = {},
) {
  const seen = [];
  const k = kit(
    permit === null
      ? undefined
      : (args) => {
          seen.push(args);
          return permit(args);
        },
  );
  const node = sourceNode(type, k, source, visible);
  if (before) before(node, k);
  const marks = [];
  node.before = (btn) => {
    node.previousElementSibling = btn;
    btn.nextElementSibling = node;
    btn.parentElement = node.parentElement;
    marks.push(btn);
  };
  const ctx = k.rehearsal({ extraRule: { find: selector[type], node }, ...settings });
  await ctx.flush();
  assert.equal(ctx.reads.length, 0);
  assert.equal(ctx.warms.length, 0);
  return { ctx, node, marks, seen };
}
test('Speak renderer binds only authored source coordinates to its quote, never its question', () => {
  const k = kit(null),
    n = speakNode(k.element, {
      ...meta,
      draft: 'unrelated',
      question: quote,
      history: ['not a source'],
    });
  assert.deepEqual({ ...n.bundledVoiceQuote }, meta);
  assert(Object.isFrozen(n.bundledVoiceQuote));
  assert(!Object.keys(n).includes('bundledVoiceQuote'));
  for (const sourceKind of [
    'personal-reading',
    'publisher-reading',
    'assessment-item',
    'generated',
    '',
  ])
    assert(!Object.hasOwn(speakNode(k.element, { ...meta, sourceKind }), 'bundledVoiceQuote'));
});
for (const type of Object.keys(selector)) {
  test(
    type + ' authored source has one deliberate complete play with matching stable identity',
    async () => {
      const { ctx, marks, seen } = await setup(type);
      assert.equal(marks.length, 1);
      const [mark] = marks;
      assert.equal(mark.type, 'button');
      assert.equal(mark.dataset.voiceSay, 'authored-quote');
      assert.equal(mark.getAttribute('aria-label'), 'Listen to the whole passage');
      mark.click();
      assert.equal(ctx.reads.length, 1);
      const [req] = ctx.reads;
      assert.equal(req.voiceKey, expected.voiceKey);
      assert.equal(req.prefetch, 0);
      assert.equal(req.press, true);
      assert.deepEqual(
        Array.from(req.sentences, (t) => t.text),
        [text],
      );
      assert(!req.room);
      assert(!req.saved);
      assert(seen.length >= 2 && seen.every(same));
    },
  );
  test(
    type + ' forged source, stale span, article mismatch, free text and cloze cannot qualify',
    async () => {
      for (const override of [
        { sourceKind: 'personal-reading' },
        { sourceKind: 'fake' },
        { unit: 'code-unit' },
        { sourceDigest: 'b'.repeat(64) },
        { sourceId: 'other' },
        { start: 1 },
        { end: end + 1 },
        { start: null },
        { sourceDigest: null },
      ]) {
        const { marks } = await setup(type, { source: Object.freeze({ ...meta, ...override }) });
        assert.equal(marks.length, 0, JSON.stringify(override));
      }
      for (const visible of [
        text + '別',
        text.slice(1),
        text.replace(/^./u, '＿'),
        text + ' ' + quote,
        ' ' + text,
        text + '\n',
        text + text,
      ]) {
        const { marks } = await setup(type, { visible });
        assert.equal(marks.length, 0);
      }
      const gap = await setup(type, {
        before: (node, k) => {
          node.append(k.n('sentence-gap', ''));
        },
      });
      assert.equal(gap.marks.length, 0);
    },
  );
  test(
    type + ' disabled, nonstrict, absent or throwing approvals and ordinary pages fail closed',
    async () => {
      for (const permit of [
        null,
        () => false,
        () => 1,
        () => ({ ok: true }),
        () => Promise.resolve(true),
        () => {
          throw Error('no map');
        },
      ]) {
        assert.equal((await setup(type, { permit })).marks.length, 0);
      }
      for (const settings of [
        { clientGiven: false },
        { manualPassage: false },
        { secure: false },
        { framed: true },
        { url: 'https://example.invalid/next/' },
        { url: 'http://127.0.0.1:18444/other' },
        { url: 'http://127.0.0.1:18444/next/#old' },
      ]) {
        const { marks, seen } = await setup(type, { settings });
        assert.equal(marks.length, 0);
        assert.equal(seen.length, 0);
      }
    },
  );
  test(
    type +
      ' press rechecks source connection, visible content and fresh approval before any seam read',
    async () => {
      for (const kind of ['detached', 'changed', 'revoked']) {
        let approved = true;
        const { ctx, marks, node } = await setup(type, { permit: (x) => approved && same(x) });
        assert.equal(marks.length, 1);
        if (kind === 'detached') node.isConnected = false;
        if (kind === 'changed') node.append('後');
        if (kind === 'revoked') approved = false;
        marks[0].click();
        assert.equal(ctx.reads.length, 0);
        assert.equal(ctx.warms.length, 0);
      }
    },
  );
}
test('No descriptor, incomplete descriptor, inherited and mutable metadata are rejected before approval', async () => {
  for (const source of [
    null,
    {},
    Object.create(meta),
    { ...meta },
    Object.freeze({ ...meta, end: undefined }),
    Object.freeze({ ...meta, history: [] }),
  ]) {
    const { marks, seen } = await setup('teacher', { source, permit: () => true });
    assert.equal(marks.length, 0);
    assert.equal(seen.length, 0);
  }
});
