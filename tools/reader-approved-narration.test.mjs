import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { expect, test } from 'vitest';

import { unspokenRanges } from '../prototypes/corridor/modules/voice-seam.mjs';

const root = new URL('../prototypes/corridor/', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');
const source = read('modules/voice-layer.mjs');
const article = JSON.parse(read('data/articles/jawiki-5294446.json'));
const clips = JSON.parse(read('audio/article-narration.json')).articles[article.id].clips;

// Exercise the same private plan builder used to light and play the reader. The
// generated-speech stand-in exposes exactly which visible text reaches it.
function plan(tokens, annotationIndices, narration, manualPassage = true, extra = []) {
  const block = {};
  const nodes = tokens.map((token, i) => ({
    dataset: {
      index: String(i),
      ...(annotationIndices.has(i) ? { readerAnnotation: 'true' } : {}),
    },
    closest: () => block,
  }));
  const doc = {
    getElementById: () => ({ querySelectorAll: () => [...nodes, ...extra] }),
  };
  const start = source.indexOf('  function readerTokens(');
  const end = source.indexOf('  const readerActive =', start);
  expect(start).toBeGreaterThan(0);
  expect(end).toBeGreaterThan(start);
  const chunk = source.slice(start, end);
  const quotes = source.match(/^const QUOTES = .*;$/mu)?.[0];
  const render = runInNewContext(quotes + '\n' + chunk + '\narticleSentences', {
    doc,
    manualPassage,
    host: { narration: () => narration },
    manualArticleSentences: (_p, blocks) => [...blocks.values()].flat(),
    splitSentences: (text) => [{ text, start: 0, end: text.length }],
    unspokenRanges,
  });
  return { nodes, lines: render({ tokens }) };
}

test('all six approved narration clips stay attached to the complete printed article, including its kana note', () => {
  const first = article.tokens.findIndex((t) => t.s === '（');
  const last = article.tokens.findIndex((t) => t.s === '）');
  const annotation = new Set(Array.from({ length: last - first + 1 }, (_, i) => i + first));
  expect(
    article.tokens
      .slice(first, last + 1)
      .map((t) => t.s)
      .join(''),
  ).toBe('（だいにじたかいちかいぞうないかく）');
  const { nodes, lines } = plan(article.tokens, annotation, clips);
  expect(lines.map((x) => x.recorded?.src)).toEqual(clips.map((x) => x.src));
  expect(lines.map((x) => x.text)).toEqual(clips.map((x) => x.text));
  expect(lines[0].els).toContain(nodes[first + 1]);
  expect(lines.at(-1).els).toContain(nodes.at(-1));
});

const tokens = ['山', '（', 'やま', '）', 'だ。', '川', 'だ。'].map((s) => ({
  s,
}));
const annotation = new Set([1, 2, 3]);
const recorded = (...texts) =>
  texts.map((text, i) => ({
    text,
    src: 'audio/narration/sakura/f-' + i + '.m4a',
  }));

test('bindings which omit the kana are preserved and ordinary speech never reads a note twice', () => {
  for (const mode of [true, false]) {
    const existing = plan(tokens, annotation, recorded('山だ。', '川だ。'), mode);
    expect(existing.lines.map((line) => line.recorded?.src)).toEqual([
      'audio/narration/sakura/f-0.m4a',
      'audio/narration/sakura/f-1.m4a',
    ]);
    expect(existing.lines[0].els).not.toContain(existing.nodes[2]);
    const full = plan(tokens, annotation, recorded('山（やま）だ。', '川だ。'), mode);
    expect(full.lines.map((x) => x.text)).toEqual(['山（やま）だ。', '川だ。']);
    expect(full.lines[0].els).toContain(full.nodes[2]);
    for (const bad of [
      null,
      [],
      recorded('山（やま）だ。'),
      recorded('山（さん）だ。', '川だ。'),
      recorded('山（やま）だ。', '別だ。'),
      recorded('川だ。', '山（やま）だ。'),
      recorded('山（やま）だ。', '川だ。', '！'),
    ]) {
      const p = plan(tokens, annotation, bad, mode);
      expect(p.lines.some((x) => x.recorded)).toBe(false);
      expect(p.lines.map((x) => x.text).join('')).toBe('山だ。川だ。');
    }
  }
});

test('only article prose can contribute to an approved guest recording', () => {
  const extra = [{ dataset: { index: '0' }, closest: () => null }];
  const { lines } = plan(tokens, annotation, recorded('山（やま）だ。川だ。'), true, extra);
  expect(lines[0].recorded?.src).toBe('audio/narration/sakura/f-0.m4a');
  expect(lines[0].els).not.toContain(extra[0]);
  const out = plan(tokens, annotation, recorded('山（やま）だ。川だ。山'), true, extra);
  expect(out.lines.some((x) => x.recorded)).toBe(false);
});
