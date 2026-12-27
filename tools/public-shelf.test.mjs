import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { URL } from 'node:url';
import { expect, test } from 'vitest';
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
