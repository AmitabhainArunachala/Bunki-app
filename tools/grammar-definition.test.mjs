/** Every grammar point's Japanese definition: it belongs to the point it names, reads as Japanese with a reading on every
 * kanji, and stands on the back of both its cards while the rest of the back stays as the study engine draws it. */
import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { corridorAssetFiles } from '../scripts/corridor-assets.mjs';
import {
  loadGrammarDefinitions,
  withGrammarDefinitions,
} from '../prototypes/corridor/modules/grammar-definition.mjs';
import * as engine from '../prototypes/corridor/vendor/shared-study-engine/client/grammar/renderer.mjs';
import { fakeDocument } from './support/fake-dom.mjs';

const CORRIDOR = resolve(dirname(fileURLToPath(import.meta.url)), '../prototypes/corridor');
const FILE = 'data/grammar-definitions-ja.json';
const json = (path) => JSON.parse(readFileSync(join(CORRIDOR, path), 'utf8'));
const { rows, label } = json(FILE);
const points = new Map(json('data/shared-study/grammar.json').records.map((r) => [r.guid, r]));
const HAN = /\p{Script=Han}/u;
const definitionText = (row) => row.text.map(([surface]) => surface).join('');

describe('the definitions', () => {
  it.each(Object.entries(rows).map(([guid, row]) => [row.pattern, guid, row]))(
    '%s is defined in Japanese, with its readings',
    (pattern, guid, row) => {
      expect(points.get(guid)?.pattern).toBe(pattern);
      const text = definitionText(row);
      expect(text).toMatch(
        /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々、。・「」〜①②③]+。$/u,
      );
      expect([...text].length).toBeLessThanOrEqual(90);
      for (const [surface, reading] of row.text) {
        expect(Boolean(reading), surface).toBe(HAN.test(surface));
        if (reading) expect(reading).toMatch(/^[\p{Script=Hiragana}ー]+$/u);
      }
    },
  );

  it('defines no two points in the same words, and says who wrote them', () => {
    const texts = Object.values(rows).map(definitionText);
    expect(new Set(texts).size).toBe(texts.length);
    expect(label).toBe(json('data/shared-study/grammar.json').contentLabel);
  });

  it('is built into the site and kept for the Study Room offline', () => {
    const packed = new Set(
      corridorAssetFiles(CORRIDOR).map((file) => relative(CORRIDOR, file).split(sep).join('/')),
    );
    const worker = readFileSync(join(CORRIDOR, 'sw.js'), 'utf8');
    for (const path of [FILE, 'modules/grammar-definition.mjs']) {
      expect(packed.has(path), path).toBe(true);
      expect(worker, path).toContain(`'${path}'`);
    }
  });
});

describe('the back of a grammar card', () => {
  const { doc: page } = fakeDocument();
  let module;
  let shown;
  const backOf = (renderer, task, options) =>
    renderer.renderGrammarBack(page, points.ready.get(task.noteGuid), task, options);
  const outline = (back) => [...back.children].map((node) => [node.className, node.textContent]);

  beforeAll(async () => {
    module = await engine.prepareGrammarModule(json('data/shared-study/grammar.json'), {
      identityRegistry: json('data/shared-study/registry.json'),
      reviewIndex: json('data/shared-study/grammar-reviews.json'),
    });
    points.ready = new Map(module.records.map((record) => [record.guid, record]));
    const definitions = await loadGrammarDefinitions(async (url) => {
      expect(url.pathname.endsWith(`/${FILE}`)).toBe(true);
      return { ok: true, json: async () => ({ rows }) };
    });
    shown = withGrammarDefinitions(engine, definitions);
  });

  it('shows the definition before the English meaning on both cards of a point, and changes nothing else', () => {
    for (const task of module.tasks) {
      const before = outline(backOf(engine, task));
      const back = backOf(shown, task);
      const line = back.querySelector('.grammar-definition');
      const row = rows[task.noteGuid];
      if (!row) {
        expect(outline(back)).toEqual(before);
        continue;
      }
      for (const reading of [...line.querySelectorAll('rt')]) reading.remove();
      expect(line.textContent).toBe(definitionText(row));
      expect(line.nextElementSibling.className).toBe('meaning');
      expect(line.querySelectorAll('br')).toHaveLength(
        definitionText(row).match(/[②③]/gu)?.length ?? 0,
      );
      line.remove();
      expect(outline(back)).toEqual(before);
    }
  });

  it('leaves a point alone whose pattern is no longer the one that was defined', () => {
    const [guid, row] = Object.entries(rows)[0];
    const stale = withGrammarDefinitions(engine, new Map([[guid, { ...row, pattern: '〜別' }]]));
    const task = module.tasks.find((one) => one.noteGuid === guid);
    expect(outline(backOf(stale, task))).toEqual(outline(backOf(engine, task)));
  });

  it('says so when the file cannot be had, so that the frame keeps the engine’s own back', async () => {
    await expect(loadGrammarDefinitions(async () => ({ ok: false }))).rejects.toThrow(
      'grammar-definitions-unavailable',
    );
  });
});
