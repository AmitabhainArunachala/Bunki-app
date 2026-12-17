import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { URL } from 'node:url';
import { test } from 'vitest';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';
const read = (name) => JSON.parse(readFileSync(new URL('data/articles/' + name, CORRIDOR), 'utf8'));
const source = () =>
  vm.runInNewContext(
    corridorDeclarations('modules/library.mjs', ['catalogFilmDisplay']) + ';catalogFilmDisplay',
  );
test('The source references in the twelve film essays are Japanese in the reader and on its shelf, without moving saved positions', () => {
  const clean = source();
  let count = 0,
    refs = 0,
    clips = 0;
  for (const card of read('index.json').articles.filter((p) => /^bunki-essay-n[12]-/u.test(p.id))) {
    const raw = read(card.file);
    const text = raw.tokens.map((t) => t.s).join('');
    const n = text.match(/V[1-5]/gu)?.length || 0;
    const frozen = JSON.stringify(raw);
    const result = clean(raw);
    assert.equal(JSON.stringify(raw), frozen, 'do not edit the original');
    assert.equal(result.id, raw.id);
    assert.deepEqual(result.paras, raw.paras);
    assert.equal(result.tokens.length, raw.tokens.length);
    if (!n) {
      assert.equal(result, raw);
      continue;
    }
    count++;
    refs += n;
    const line = result.tokens.map((t) => t.s).join('');
    const expected = text
      .replace(/（V[1-5]）/gu, '')
      .replace(/動画V5/gu, '動画')
      .replace(/のV5/gu, 'の動画')
      .replace(/V[1-5]/gu, 'この映像');
    assert.equal(line, expected);
    assert.doesNotMatch(result.text, /V[1-5]/u);
    for (const [i, t] of raw.tokens.entries()) {
      const after = result.tokens[i];
      if (after.s === t.s) {
        assert.deepEqual(after, t);
        continue;
      }
      assert(['V', '1', '2', '3', '4', '5', '（', '）'].includes(t.s));
      assert.equal(after.c, false);
      assert.equal(after.f.map((p) => p.t).join(''), after.s);
      if (after.s === '映像') assert.equal(after.r, 'えいぞう');
      if (after.s === '動画') assert.equal(after.r, 'どうが');
    }
    if (/V[1-5]/u.test(card.snippet)) {
      clips++;
      assert.equal(clean(card).snippet, card.snippet.replace(/（V[1-5]）/gu, ''));
    }
  }
  assert.deepEqual([count, refs, clips], [12, 17, 2]);
});
test('Keep genuine text and source IDs elsewhere. Wire the shelf and bodies to one scoped adapter.', () => {
  const clean = source();
  const p = {
    id: 'bunki-essay-n1-other',
    source: 'other',
    snippet: 'V4',
    text: '動画（V4）',
    tokens: [{ s: 'V' }, { s: '4' }],
  };
  assert.equal(clean(p), p);
  const game = { ...p, id: 'score', source: 'bunki-original-reading-catalog' };
  assert.equal(clean(game), game);
  const longer = {
    ...game,
    id: 'bunki-essay-n1-sports',
    text: 'V14',
    snippet: 'V14',
    tokens: [{ s: 'V' }, { s: '14' }],
  };
  assert.equal(clean(longer), longer);
  const src = readFileSync(new URL('corridor.js', CORRIDOR), 'utf8');
  assert.match(
    src.slice(
      src.indexOf('installLibraryVisibility(articleIndex);'),
      src.indexOf('await installLibraryCandidates();'),
    ),
    /catalogFilmDisplay/u,
  );
  assert.match(corridorDeclarations('corridor.js', ['ensureArticle']), /catalogFilmDisplay/u);
  assert.match(corridorDeclarations('corridor.js', ['ensureArticle']), /file: p\.file/u);
  const film = vm.runInNewContext(
    corridorDeclarations('modules/library.mjs', ['jinguFilm']) + ';jinguFilm',
  );
  assert.match(film('bunki-essay-n2-feel-jingu-musubi').en, /Musuhi Digest/u);
});
