/* global URL */
// Everything about how Bunki looks lives in design/. This holds that it stays one folder, that its map names every part
// of it, and that the owner's own words stay out of it: they are kept privately, because this repository is public.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const at = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(at(path), 'utf8');
describe('one folder for design', () => {
  it('its map names every folder in it, and the first file an agent reads leads to the map', () => {
    const map = read('design/README.md');
    for (const entry of readdirSync(at('design'), { withFileTypes: true }))
      if (entry.isDirectory()) expect(map, entry.name).toMatch(new RegExp(`\\]\\(${entry.name}/`));
    expect(read('AGENTS.md')).toContain('design/README.md');
  });

  it('design work has no second home under docs, where only the log of test changes stays', () => {
    expect(existsSync(at('docs/design'))).toBe(false);
    expect(readdirSync(at('docs/redesign'))).toEqual(['VERIFIER_CHANGES.md']);
  });

  it('every file its pages link to exists', () => {
    for (const page of ['README.md', 'archive/README.md', 'studio/brush/README.md']) {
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
  it('his collected words and their pictures are not in this repository', () => {
    expect(existsSync(at('design/taste'))).toBe(false);
  });

  it('the pick lists and the lessons keep his choices without his words', () => {
    const rows = (path) =>
      read(path)
        .split('\n')
        .filter(Boolean)
        .map((row) => JSON.parse(row));
    for (const list of ['design/studio/openings/picks.jsonl', 'design/studio/library/picks.jsonl'])
      for (const pick of rows(list)) expect(pick.said ?? '', list).toBe('');
    for (const lesson of rows('design/studio/library/lessons.jsonl'))
      for (const seen of lesson.seen ?? [])
        if (String(seen.by).includes('owner')) expect(seen.said ?? '', lesson.id).toBe('');
  });
});
