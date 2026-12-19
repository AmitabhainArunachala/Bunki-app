// Narrow source seam tests. Lift the exact host functions, never boot corridor.js.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';

const base = resolve(process.cwd(), 'prototypes/corridor');
const code = readFileSync(resolve(base, 'corridor.js'), 'utf8');
function extract(head, tail) {
  const start = code.indexOf(head);
  assert.ok(start >= 0 && code.indexOf(head, start + 1) === -1, 'missing or ambiguous ' + head);
  const end = code.indexOf(tail, start + head.length);
  assert.ok(end > start, 'missing ' + tail);
  return code.slice(start, end);
}
const { makeOccurrence } = await import(
  pathToFileURL(resolve(base, 'modules/second-encounter.mjs'))
);
const { projectEncounterEvidence } = await import(
  pathToFileURL(resolve(base, 'modules/encounter-evidence.mjs'))
);
const id = 'bunki-graded-n4-porch';
const article = {
  id,
  file: id + '.json',
  title: 'テスト',
  pool: 'original',
  lane: 'graded',
  source: 'bunki-original-reading-catalog',
  licence: 'Bunki original',
  truncated: false,
  authorLevel: 'N4',
  tokens: [
    { s: '庭に', c: false },
    { s: '犬', r: 'いぬ', b: '犬', c: true },
    { s: 'がいる。', c: false },
  ],
};
const origin = makeOccurrence(article, 1);
const tap = {
  surface: '犬',
  lemma: '犬',
  reading: 'いぬ',
  kind: 'known',
  targetTaskKey: 'word:dog',
  contextTaskKey: id,
  contextSentence: origin.quote,
};
const row = {
  id: 'capture',
  ts: 5,
  kind: 'known',
  surface: '犬',
  lemma: '犬',
  reading: 'いぬ',
  contextTaskKey: id,
  contextSentence: origin.quote,
  source: { context: origin.quote },
};
function events(captures) {
  return projectEncounterEvidence({
    origin,
    articles: [article],
    eligible: (k) => k === id,
    personalHost: false,
    candidates: [],
    captures,
    freshInvitation: true,
  });
}
test('the invitation adapter may fill an absent mirror, but cannot repair a contradiction into proof', () => {
  const build = Function(
    'adapter',
    'storageHandle',
    'capturesStorageKey',
    'memCaptures',
    '"use strict";\n' +
      extract('const normalizeCaptureContext = (c) => {', '\n  return {\n') +
      '\nreturn readCaptures;',
  );
  for (const transport of ['memory', 'storage', 'replica']) {
    const seed =
      transport === 'replica'
        ? {
            ...row,
            location: 'typed',
            source: { ...row.source, venue: 'bunki-corridor', corridorContextKey: id },
          }
        : row;
    const read = (rows) => {
      const adapter =
        transport === 'replica'
          ? { backend: { capture() {}, readProjection: () => ({ captures: rows }) } }
          : null;
      const storage = transport === 'storage' ? { getItem: () => JSON.stringify(rows) } : null;
      return build(adapter, storage, 'fixture', rows);
    };
    const contradictory = { ...seed, contextSentence: '犬が戻った。' };
    assert.equal(events(read([contradictory])({ preserveClaims: true })).length, 0, transport);
    assert.equal(events(read([contradictory])()).length, 1, 'ordinary legacy read unchanged');
    if (transport !== 'replica') {
      const merge = Function(
        'readCaptures',
        'next',
        extract('const merged = [...readCaptures(', '\n      memCaptures = merged;') +
          '\nreturn merged;',
      );
      assert.equal(
        events(merge(read([contradictory]), { id: 'unrelated' })).length,
        0,
        'appending a lookup is not a repair',
      );
    }
    const missing = { ...seed };
    delete missing.contextSentence;
    assert.equal(events(read([missing])({ preserveClaims: true })).length, 1, transport);
    assert.equal(
      events(read([seed, contradictory])({ preserveClaims: true })).length,
      0,
      'preserve duplicate block',
    );
  }
});
test('a remembered footer may carry a word-level self-rating but cannot supply a missing passage coordinate', () => {
  const emit = Function(
    'tap',
    'node',
    'ownEx',
    'exampleText',
    'contextSentence',
    'bridge',
    '"use strict";\n' + extract('const here = tap.contextTaskKey', '\n            if (capRes'),
  );
  const own = { passage: id, tokens: article.tokens },
    from = { from: { passage: id, index: 1 } };
  const capture = (node, example, line = origin.quote) => {
    const out = [];
    emit(tap, node, example, (ex) => ex.tokens.map((t) => t.s).join(''), line, {
      addCapture: (x) => out.push(x),
    });
    assert.equal(out.length, 1);
    assert.equal(out[0].kind, 'known');
    return out[0];
  };
  assert.equal(capture(from, own).contextTaskKey, id);
  assert.equal(
    capture({ contextTaskKey: id, contextSentence: origin.quote }, null).contextTaskKey,
    id,
  );
  assert.equal(
    capture({}, null).contextTaskKey,
    null,
    'dictionary example repeating the exact same line',
  );
  assert.equal(
    capture({ contextTaskKey: id }, null).contextTaskKey,
    null,
    'a passage alone is insufficient',
  );
  assert.equal(
    capture(from, null).contextTaskKey,
    null,
    'a related word must not inherit from the parent',
  );
  assert.equal(capture({}, null, '').contextSentence, '', 'no borrowed sentence');
});
