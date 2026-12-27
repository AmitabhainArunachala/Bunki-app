import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { URL } from 'node:url';
import { test } from 'vitest';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';

const INDEX = 'data/articles/library-candidates/index.json';
const set = readFileSync(new URL(INDEX, CORRIDOR), 'utf8');

/** The app's own function, run at an address: what stands on the shelf afterwards, and what was asked for. */
async function shelfAt(hostname) {
  const asked = [];
  const scene = vm.createContext({
    window: {},
    location: { hostname },
    navigator: { onLine: true },
    D: { passages: [{ id: 'on-the-shelf' }], libraryDiscoverable: () => true },
    registerFurtherEditions: () => {},
    firstAsked: async (path) => {
      asked.push(path);
      return { ok: true, json: async () => JSON.parse(set) };
    },
  });
  const source = corridorDeclarations('corridor.js', ['installLibraryCandidates']);
  await vm.runInContext(`${source};installLibraryCandidates()`, scene);
  return {
    asked,
    waiting: scene.D.libraryCandidates.length,
    passages: scene.D.passages.length,
  };
}

test('texts that wait for a choice stand on the shelf of a copy being tried out', async () => {
  const rows = JSON.parse(set).candidateRows.length;
  assert.ok(rows > 0);
  for (const host of ['127.0.0.1', 'localhost', 'a-phone.example'])
    assert.deepEqual(await shelfAt(host), { asked: [INDEX], waiting: rows, passages: rows + 1 });
});

test('the public app never shows them and never asks for them', async () => {
  assert.deepEqual(await shelfAt('amitabhainarunachala.github.io'), {
    asked: [],
    waiting: 0,
    passages: 1,
  });
});
