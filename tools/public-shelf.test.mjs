import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { URL } from 'node:url';
import { expect, test, vi } from 'vitest';
import * as shelf from '../prototypes/corridor/modules/day-articles.mjs';
import { latinGaps, latinSpaces } from '../prototypes/corridor/modules/article-source.mjs';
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
    libraryCandidateIndex: shelf.libraryCandidateIndex,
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

// Use both actual functions. The early lookup can outlive the visiting page, and
// a response that has delivered its headers can still have a stalled JSON body.
const bootCandidates = corridorDeclarations('corridor.js', [
  'firstAsked',
  'installLibraryCandidates',
]);
const candidateRows = JSON.parse(set).candidateRows;
function preview({ early, request, offline = false, bundled = false, publicSite = false }) {
  const previews = [];
  const scene = vm.createContext({
    window: { __bunkiEarly: early, __CORRIDOR_BUNDLE__: bundled },
    location: { hostname: publicSite ? 'amitabhainarunachala.github.io' : 'localhost' },
    navigator: { onLine: !offline, serviceWorker: { controller: {} } },
    D: { passages: [{ id: 'on-the-shelf' }], libraryDiscoverable: () => true },
    registerFurtherEditions: (rows, group) => previews.push([group, rows.length]),
    fetch: request,
    libraryCandidateIndex: shelf.libraryCandidateIndex,
  });
  const done = vi.fn();
  const job = vm.runInContext(bootCandidates + ';installLibraryCandidates()', scene).then(done);
  return { catalog: scene.D, previews, job, done };
}

function expectEdition({ catalog, previews }, present) {
  const rows = present ? candidateRows : [];
  expect(candidateRows.length).toBe(107);
  expect(catalog.libraryCandidates.map((p) => p.id)).toEqual(rows.map((p) => p.id));
  expect(catalog.passages.map((p) => p.id)).toEqual(['on-the-shelf', ...rows.map((p) => p.id)]);
  expect(previews).toEqual(present ? [['preview', 107]] : []);
  expect(catalog.libraryDiscoverable(catalog.passages[0])).toBe(true);
  for (const p of catalog.libraryCandidates) expect(catalog.libraryDiscoverable(p)).toBe(false);
}

test('a preloaded preview still wins, and an early failure gets one ordinary request', async () => {
  const response = { ok: true, json: async () => JSON.parse(set) };
  const request = vi.fn(async () => response);
  const early = vi.fn(async () => response);
  const hit = preview({ early, request });
  await hit.job;
  expectEdition(hit, true);
  expect(early).toHaveBeenCalledWith(INDEX);
  expect(request).not.toHaveBeenCalled();
  const fallback = preview({
    early: async () => {
      throw new Error('early');
    },
    request,
  });
  await fallback.job;
  expectEdition(fallback, true);
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][0]).toBe(INDEX);
  for (const policy of [{ offline: true }, { bundled: true }, { publicSite: true }]) {
    const omitted = preview({ early, request, ...policy });
    await omitted.job;
    expectEdition(omitted, false);
  }
  expect(early).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledTimes(1);
});

test.each(['early', 'early failure', 'headers', 'body', 'early body'])(
  'a stalled preview never strands the shipped shelf or adds late rows (%s)',
  async (stage) => {
    vi.useFakeTimers();
    try {
      let release, reject, signal;
      const held = new Promise((resolve, fail) => {
        release = resolve;
        reject = fail;
      });
      const json = vi.fn(() => (stage.endsWith('body') ? held : Promise.resolve(JSON.parse(set))));
      const response = { ok: true, json };
      const early =
        stage === 'early body'
          ? async () => response
          : stage.startsWith('early')
            ? () => held
            : undefined;
      const request = vi.fn((path, options) => {
        signal = options?.signal;
        return stage === 'headers' ? held : Promise.resolve(response);
      });
      const result = preview({ early, request });
      await vi.advanceTimersByTimeAsync(3999);
      expect(result.done).not.toHaveBeenCalled();
      if (stage.endsWith('body')) expect(json).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(result.done).toHaveBeenCalledTimes(1);
      expectEdition(result, false);
      if (!early) expect(signal.aborted).toBe(true);
      if (stage === 'early failure') reject(new Error('late'));
      else release(stage.endsWith('body') ? JSON.parse(set) : response);
      await vi.advanceTimersByTimeAsync(0);
      expect(request).toHaveBeenCalledTimes(early ? 0 : 1);
      expect(json).toHaveBeenCalledTimes(stage.endsWith('body') ? 1 : 0);
      expectEdition(result, false);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  },
);

test('one near-deadline body can still supply the whole local preview in order', async () => {
  vi.useFakeTimers();
  try {
    let release;
    const body = new Promise((resolve) => {
      release = resolve;
    });
    const result = preview({ request: async () => ({ ok: true, json: () => body }) });
    await vi.advanceTimersByTimeAsync(3999);
    release(JSON.parse(set));
    await vi.advanceTimersByTimeAsync(0);
    expect(result.done).toHaveBeenCalledTimes(1);
    expectEdition(result, true);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

// "Rapyuta Robotics" stood on the shelf as "RapyutaRobotics": the word cutter drops the space between two Latin words.
// The article's own text has it, so the page puts it back where it is drawn; the words and their numbers stay.
const read = (file) => readFileSync(new URL(file, CORRIDOR), 'utf8');
const words = (...all) => all.map((s) => ({ s }));

test('a space the text has between two Latin words is found, by the number of the word after it', () => {
  expect(
    latinGaps('、Rapyuta Robotics株式会社', words('、', 'Rapyuta', 'Robotics', '株式', '会社')),
  ).toEqual([2]);
  expect(latinGaps('Thank you. You', words('Thank', 'you', '.', 'You'))).toEqual([1, 3]);
  expect(latinGaps('Pokémon GO', words('Pokémon', 'GO'))).toEqual([1]);
});

test('none is found where the text has none, beside Japanese, or over a line', () => {
  expect(latinGaps('J:COM', words('J', ':', 'COM'))).toEqual([]);
  expect(latinGaps('会議 Supported', words('会議', 'Supported'))).toEqual([]);
  expect(latinGaps('5 敗戦', words('5', '敗戦'))).toEqual([]);
  expect(latinGaps('NEWS\nWEB', words('NEWS', 'WEB'))).toEqual([]);
});

test('words that keep their space, empty words and a text of its own way do no harm', () => {
  expect(latinGaps('Mac OS', words('Mac', ' ', 'OS'))).toEqual([]);
  expect(latinGaps('Mac OS', words('Mac', '', 'OS'))).toEqual([2]);
  expect(latinGaps('another text', words('Mac', 'OS'))).toEqual([]);
  expect(latinGaps(undefined, undefined)).toEqual([]);
});

/** Letters of every Latin run of a text, as they are written. */
const runs = (text) => text.match(/[!-~\p{Script=Latin}]+(?: +[!-~\p{Script=Latin}]+)*/gu) || [];

test('every article: its Latin lines read as its own text has them', () => {
  const wrong = [];
  let mended = 0;
  for (const folder of ['data/articles/', 'data/articles/archive/'])
    for (const name of readdirSync(new URL(folder, CORRIDOR)).filter((n) => n.endsWith('.json'))) {
      const { text, tokens, paras = [] } = JSON.parse(read(folder + name));
      if (typeof text !== 'string' || !Array.isArray(tokens)) continue;
      const gaps = new Set(latinGaps(text, tokens));
      mended += gaps.size;
      const drawn = tokens.map(
        ({ s }, i) => (paras.includes(i) ? '\n' : gaps.has(i) ? ' ' : '') + s,
      );
      const own = runs(text).map((run) => run.replace(/ +/gu, ' '));
      const seen = runs(drawn.join('')).map((run) => run.replace(/ +/gu, ' '));
      if (own.join('|') !== seen.join('|')) wrong.push(name);
    }
  expect(wrong).toEqual([]);
  expect(mended).toBeGreaterThan(250);
}, 30_000);

/** A page of boxes, as the reader builds it: a word, a word in its door, a word in a phrase. */
function page(...boxes) {
  const reader = { nodes: boxes, querySelector: (css) => tok(/"(\d+)"/u.exec(css)[1]) };
  const all = [];
  const tie = (node, parent) => {
    node.parentElement = parent;
    all.push(node);
    node.nodes?.forEach((kid) => tie(kid, node));
  };
  boxes.forEach((box) => tie(box, reader));
  const tok = (at) => all.find((node) => node.at === Number(at)) || null;
  for (const node of [...all])
    Object.defineProperties(node, {
      previousSibling: {
        get() {
          return this.parentElement.nodes[this.parentElement.nodes.indexOf(this) - 1] || null;
        },
      },
      before: {
        value(text) {
          const kin = this.parentElement.nodes;
          kin.splice(kin.indexOf(this), 0, text);
        },
      },
    });
  const say = (node) =>
    typeof node === 'string' ? node : node.s || `[${node.nodes.map(say).join('')}]`;
  return { reader, say: () => reader.nodes.map(say).join('') };
}

test('on the page the space stands between the boxes, never inside one', () => {
  const { reader, say } = page(
    { at: 0, s: '、' },
    { nodes: [{ nodes: [{ at: 1, s: 'Rapyuta' }] }] },
    { nodes: [{ nodes: [{ at: 2, s: 'Robotics' }] }, { at: 3, s: '株式' }] },
  );
  const p = { text: '、Rapyuta Robotics株式', tokens: words('、', 'Rapyuta', 'Robotics', '株式') };
  expect(latinSpaces(reader, p)).toBe(reader);
  expect(say()).toBe('、[[Rapyuta]] [[Robotics]株式]');
});

test('the reader puts them in when a page is drawn', () => {
  expect(read('corridor.js')).toMatch(/installReaderRoving\(latinSpaces\(reader, p\)\);/u);
});
