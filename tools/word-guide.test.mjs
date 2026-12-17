import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
import * as wordGuideModule from '../prototypes/corridor/modules/word-guide.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CORRIDOR = resolve(REPO, 'prototypes/corridor');
const WORD_GUIDE_PATH = resolve(CORRIDOR, 'modules/word-guide.mjs');

const realExampleFnv = new Function(
  `${corridorDeclarations('modules/dictionary.mjs', ['exampleFnv'])}; return exampleFnv;`,
)();

class FakeElement {
  constructor(tag, cls = '', text = '') {
    this.tagName = String(tag).toUpperCase();
    this.className = cls || '';
    this.textContent = text == null ? '' : String(text);
    this.dataset = {};
    this.children = [];
    this.listeners = new Map();
    this.type = '';
    this.lang = '';
  }

  get childElementCount() {
    return this.children.length;
  }

  append(...nodes) {
    for (const node of nodes) {
      if (node == null) continue;
      this.children.push(node);
    }
  }

  addEventListener(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(fn);
  }

  click() {
    for (const fn of this.listeners.get('click') || []) fn({ target: this, currentTarget: this });
  }

  findAll(predicate, out = []) {
    if (predicate(this)) out.push(this);
    for (const child of this.children) {
      if (child instanceof FakeElement) child.findAll(predicate, out);
    }
    return out;
  }
}

function makeFakeHost({ lang = 'en', D = {}, fetchData, go, exampleFnv } = {}) {
  const el = (tag, cls, text) => new FakeElement(tag, cls, text);
  const tx = (ja, en) => (lang === 'ja' ? ja : en);
  const withEn = (node, en) => {
    if (lang !== 'ja') node.textContent = tx(node.textContent, en);
    return node;
  };
  return {
    getD: () => D,
    el,
    fetchData: fetchData || (() => Promise.reject(new Error('unexpected fetchData'))),
    go: go || (() => {}),
    tx,
    withEn,
    exampleFnv: exampleFnv || realExampleFnv,
  };
}

describe('modules/word-guide.mjs — zero-import leaf with injected exampleFnv and working guide links', () => {
  it('has zero static imports, zero re-exports, and zero dynamic import() calls', () => {
    const source = readFileSync(WORD_GUIDE_PATH, 'utf8');
    const sf = ts.createSourceFile(WORD_GUIDE_PATH, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const forbidden = [];
    const walk = (node) => {
      if (ts.isImportDeclaration(node)) {
        forbidden.push(`static import: ${node.getText(sf)}`);
      } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
        forbidden.push(`re-export: ${node.getText(sf)}`);
      } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        forbidden.push(`dynamic import: ${node.getText(sf)}`);
      }
      ts.forEachChild(node, walk);
    };
    walk(sf);
    expect(forbidden).toEqual([]);
  });

  it('wires configureWordGuideHost from corridor.js boot() with existing exampleFnv', () => {
    const bootSrc = corridorDeclarations('corridor.js', ['boot']);
    assert.match(bootSrc, /configureWordGuideHost\(/u);
    assert.match(bootSrc, /\bexampleFnv\b/u);
    assert.equal(typeof wordGuideModule.configureWordGuideHost, 'function');
  });

  it('validates host contract fail-closed when required helpers are missing', () => {
    assert.equal(typeof wordGuideModule.configureWordGuideHost, 'function');
    expect(() => wordGuideModule.configureWordGuideHost(null)).toThrow(TypeError);
    expect(() => wordGuideModule.configureWordGuideHost({})).toThrow(TypeError);
    expect(() =>
      wordGuideModule.configureWordGuideHost({
        ...makeFakeHost(),
        exampleFnv: null,
      }),
    ).toThrow(TypeError);
  });

  it('uses injected exampleFnv against real committed shards, isolates homograph readings, and guards Object.prototype keys', async () => {
    const fnvCalls = [];
    const fetchedPaths = [];
    const host = makeFakeHost({
      exampleFnv: (word) => {
        fnvCalls.push(word);
        return realExampleFnv(word);
      },
      fetchData: async (relPath) => {
        fetchedPaths.push(relPath);
        const abs = resolve(CORRIDOR, relPath);
        const raw = readFileSync(abs, 'utf8');
        return { ok: true, status: 200, json: async () => JSON.parse(raw) };
      },
    });
    wordGuideModule.configureWordGuideHost(host);

    expect(wordGuideModule.wordGuideRows('市場')).toBeUndefined();
    await wordGuideModule.loadWordGuide('市場');

    const expectedShard = `data/proprietary_safe/word-guide/w-${String(realExampleFnv('市場')).padStart(2, '0')}.json`;
    expect(fetchedPaths).toEqual([expectedShard]);
    expect(fnvCalls.filter((w) => w === '市場').length).toBeGreaterThanOrEqual(2);

    const ichiba = wordGuideModule.wordGuide('市場', 'いちば');
    const shijou = wordGuideModule.wordGuide('市場', 'しじょう');
    expect(ichiba).toBeTruthy();
    expect(shijou).toBeTruthy();
    expect(ichiba[0]).toBe('いちば');
    expect(shijou[0]).toBe('しじょう');
    expect(ichiba[1]).not.toBe(shijou[1]);

    // No reading -> nothing guessed
    expect(wordGuideModule.wordGuide('市場', '')).toBeNull();
    // Prototype keys must not leak Function values from Object.prototype
    await wordGuideModule.loadWordGuide('toString');
    await wordGuideModule.loadWordGuide('constructor');
    expect(wordGuideModule.wordGuideRows('toString')).toEqual([]);
    expect(wordGuideModule.wordGuideRows('constructor')).toEqual([]);
  });

  it('renders use, mixups, built-on words, and kanji-kin links that navigate via go() and preserves honest AI credit verbatim', async () => {
    const navigations = [];
    const dict = {
      市場: { r: 'しじょう', m: ['market'], jlpt: 'N3' },
      市場調査: { r: 'しじょうちょうさ', m: ['market research'], jlpt: 'N2' },
      株式市場: { r: 'かぶしきしじょう', m: ['stock market'], jlpt: 'N2' },
      会社: { r: 'かいしゃ', m: ['company'], jlpt: 'N5' },
      会議: { r: 'かいぎ', m: ['meeting'], jlpt: 'N4' },
    };
    const host = makeFakeHost({
      lang: 'en',
      D: {
        dict,
        kanjiWords: { 会: ['会社', '会議', '会場'] },
      },
      fetchData: async (relPath) => {
        const raw = readFileSync(resolve(CORRIDOR, relPath), 'utf8');
        return { ok: true, status: 200, json: async () => JSON.parse(raw) };
      },
      go: (target, options) => navigations.push({ target, options }),
    });
    wordGuideModule.configureWordGuideHost(host);
    await wordGuideModule.loadWordGuide('市場');

    const guide = wordGuideModule.wordGuide('市場', 'しじょう');
    expect(guide).toBeTruthy();

    const sheet = new FakeElement('div', 'sheet');
    const node = { t: 'word', id: '市場', from: { t: 'read', id: 'sample-article' } };

    expect(wordGuideModule.renderWordUse(sheet, guide)).toBe(true);
    expect(sheet.findAll((n) => n.className === 'word-use-note').length).toBe(1);
    expect(sheet.findAll((n) => n.className === 'use-kana').length).toBeGreaterThan(0);

    expect(wordGuideModule.renderWordMixups(sheet, guide, node)).toBe(true);
    const mixButtons = sheet.findAll((n) => n.className === 'mix-row');
    expect(mixButtons.length).toBeGreaterThan(0);
    mixButtons[0].click();
    expect(navigations[0].target).toEqual({
      t: 'word',
      id: guide[3][0][0],
      ...(guide[3][0][1] ? { reading: guide[3][0][1] } : {}),
      from: node.from,
    });
    expect(navigations[0].options.invoker).toBe(mixButtons[0]);

    expect(wordGuideModule.renderWordsBuiltOn(sheet, '市場', 'しじょう', node)).toBe(true);
    const builtButtons = sheet.findAll((n) => n.className === 'built-row');
    expect(builtButtons.map((b) => b.dataset.guideWord)).toEqual(['市場調査', '株式市場']);
    builtButtons[0].click();
    expect(navigations[1].target).toEqual({
      t: 'word',
      id: '市場調査',
      reading: 'しじょうちょうさ',
      from: node.from,
    });

    const kin = wordGuideModule.wordsWithKanjiAs('会', 'カイ', '会話');
    expect(kin.map((row) => row.word)).toEqual(['会社', '会議']);

    const enCredit = wordGuideModule.wordGuideCredit();
    expect(enCredit.dataset.guideCredit).toBe('');
    expect(enCredit.textContent).toBe(
      'How it is used, the phrases and the notes on similar words were written for Bunki by AI. No teacher has checked them.',
    );

    wordGuideModule.configureWordGuideHost(makeFakeHost({ lang: 'ja' }));
    const jaCredit = wordGuideModule.wordGuideCredit();
    expect(jaCredit.textContent).toBe(
      '使い方・言いまわし・言葉のちがいの説明は、AIがBunkiのために書いたものです。専門家の確認は受けていません。',
    );
  });
});
