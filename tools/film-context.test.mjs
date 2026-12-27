import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import vm from 'node:vm';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { readingTitle } from '../prototypes/corridor/modules/reader-english.mjs';

const app = new URL('../prototypes/corridor/', import.meta.url);
const file = (name) => readFileSync(new URL(name, app), 'utf8');
const shelf = JSON.parse(file('data/articles/index.json')).articles;
const expected = Array.from(
  file('tools/verify-native-readings.py').matchAll(
    /\("(bunki-[^"]+)", "N[123]", "[^"]+", "V4"\)/gu,
  ),
  (m) => m[1],
).sort();
const make = () =>
  vm.runInNewContext(corridorDeclarations('modules/library.mjs', ['jinguFilm']) + ';jinguFilm');
test('Only the six identified film readings explain their source and purpose', () => {
  const film = make();
  assert.equal(expected.length, 6);
  assert.deepEqual(
    shelf
      .filter((p) => film(p.id))
      .map((p) => p.id)
      .sort(),
    expected,
  );
  assert.equal(film('constructor'), null);
  assert.equal(film('bunki-graded-n1-unknown'), null);
  for (const id of expected) {
    const item = film(id);
    assert(
      !Object.hasOwn(item, 'titleEn'),
      `Film notes must not supply a second article title: ${id}`,
    );
    assert.match(item.ja, /伊勢神宮/u);
    assert.match(item.en, /Ise Jingu/u);
    assert.match(item.ja, /むすひ/u);
    assert.match(item.en, /Musuhi/u);
    assert.doesNotMatch(JSON.stringify(item), /V4|the Video Conveys It/u);
    assert.equal(item.url, 'https://www.youtube.com/watch?v=IprA5aUY9oI');
    assert(item.ja.length <= 85 && item.en.length <= 175);
  }
  const named = film('bunki-essay-n2-feel-jingu-musubi');
  assert.match(named.en, /life|being|creation|creates|grow/iu);
});
test('A shelf title is also the reader title, with a deliberate, safe film link and no embedded player', () => {
  const src = file('corridor.js');
  const reader = corridorDeclarations('corridor.js', ['renderReader']);
  // Boot used to replace titleEn before registration, invalidating the bilingual heading.
  const start = src.indexOf('D.passages = articleIndex.articles.map(');
  const end = src.indexOf('registerEnglishEditions(D.passages)', start);
  assert(start > 0 && end > start);
  const passages = vm.runInNewContext(
    [
      corridorDeclarations('modules/library.mjs', ['catalogFilmDisplay', 'jinguFilm']),
      src.slice(start, end),
      'D.passages',
    ].join('\n'),
    { D: {}, articleIndex: JSON.parse(file('data/articles/index.json')) },
  );
  const titles = new Set();
  for (const id of expected) {
    const row = shelf.find((p) => p.id === id);
    const loaded = passages.find((p) => p.id === id);
    assert.equal(loaded.title, row.title, id);
    assert.equal(loaded.titleEn, row.titleEn, id);
    assert.equal(readingTitle(loaded), row.editorialHeading?.ja || row.title, id);
    assert.equal(readingTitle(loaded, true), row.editorialHeading?.en || row.titleEn, id);
    titles.add(readingTitle(loaded, true));
    if (id === 'bunki-essay-n2-feel-jingu-musubi')
      assert.match(readingTitle(loaded, true), /Musuhi/u);
  }
  assert.equal(titles.size, 6);
  assert.match(reader, /jinguFilm\(\w+\.id\)/u);
  assert.match(reader, /filmRow\.append\(tx\(film\.ja, film\.en\)/u);
  assert.match(reader, /reader-film/u);
  assert.match(reader, /Watch the film/u);
  assert.match(reader, /映像を見る/u);
  assert.match(reader, /\.href\s*=\s*\w+\.url/u);
  assert.match(reader, /noopener noreferrer/u);
  assert.match(reader, /_blank/u);
  assert.doesNotMatch(reader, /iframe|\/embed\//u);
  assert.match(file('rooms/read.css'), /\.reader-film-link[^}]+44px/u);
});
