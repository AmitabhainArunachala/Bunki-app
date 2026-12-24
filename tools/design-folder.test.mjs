/* global URL */
// Everything about how Bunki looks lives in design/. This holds that it stays one folder, that its map names every part
// of it, and that each thing the owner said still leads to the picture and the page it came from.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const at = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(at(path), 'utf8');
const said = read('design/taste/said.jsonl')
  .split('\n')
  .filter(Boolean)
  .map((row) => JSON.parse(row));

describe('one folder for design', () => {
  it('its map names every folder in it, and the first file an agent reads leads to the map', () => {
    const map = read('design/README.md');
    for (const entry of readdirSync(at('design'), { withFileTypes: true }))
      if (entry.isDirectory()) expect(map, entry.name).toMatch(new RegExp(`\\]\\(${entry.name}/`));
    expect(read('AGENTS.md')).toContain('design/README.md');
  });

  it('design work has no second home under docs', () => {
    for (const old of ['docs/design', 'docs/redesign'])
      expect(existsSync(at(old)), old).toBe(false);
  });

  it('every file its pages link to exists', () => {
    for (const page of [
      'README.md',
      'taste/README.md',
      'archive/README.md',
      'studio/brush/README.md',
    ]) {
      const folder = `design/${page}`.replace(/[^/]+$/u, '');
      for (const [, link] of read(`design/${page}`).matchAll(
        /\]\((?!https?:|#)([^)#\s]+)[^)]*\)/gu,
      ))
        expect(existsSync(at(`${folder}${decodeURIComponent(link)}`)), `${page}: ${link}`).toBe(
          true,
        );
    }
  });
});

describe('what the owner said', () => {
  it('each thing has its date, its verdict and where it was said', () => {
    expect(said.length).toBeGreaterThanOrEqual(185);
    expect(new Set(said.map((s) => s.id)).size).toBe(said.length);
    for (const s of said) {
      for (const field of ['date', 'words', 'verdict', 'source'])
        expect(s[field], `${s.id} ${field}`).toBeTruthy();
      const file = s.source.replace(/:\d+(?:-\d+)?$/u, '');
      if (!file.startsWith('PR ')) expect(existsSync(at(file)), `${s.id}: ${file}`).toBe(true);
    }
  });

  it('every picture named is kept, and every picture kept is named', () => {
    const named = said
      .flatMap((s) => [s.picture, ...(s.more_pictures ?? []).map((m) => m.picture)])
      .filter(Boolean);
    for (const picture of named) expect(existsSync(at(picture)), picture).toBe(true);
    const kept = readdirSync(at('design/taste/pictures')).map((f) => `design/taste/pictures/${f}`);
    expect(kept.filter((f) => !named.includes(f))).toEqual([]);
  });
});
