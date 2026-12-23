/* global URL, process */
// The card studio is the shared library and tool for word cards. This holds what an agent relies on when it opens the
// repository: the way in works from both tools, the library is sound, and no picture is kept without its source.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { column, line } from '../design/studio/lib/type.mjs';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const read = (path) => readFileSync(at(path), 'utf8');
const rows = (path) =>
  read(path)
    .split('\n')
    .filter(Boolean)
    .map((row) => JSON.parse(row));
const studio = (...args) =>
  execFileSync(process.execPath, [at('design/studio/studio.mjs'), ...args], { encoding: 'utf8' });
const cards = readdirSync(at('design/studio/cards'));
const card = (word) => JSON.parse(read(`design/studio/cards/${word}/card.json`));

describe('the way in', () => {
  it('both tools open the same skill, and the first file an agent reads names it', () => {
    expect(lstatSync(at('.claude/skills/make-word-card')).isSymbolicLink()).toBe(true);
    expect(realpathSync(at('.claude/skills/make-word-card'))).toBe(
      at('.agents/skills/make-word-card'),
    );
    expect(read('.agents/skills/make-word-card/SKILL.md')).toMatch(
      /^---\nname: make-word-card\ndescription: .+\n---\n/u,
    );
    expect(read('AGENTS.md')).toContain('.agents/skills/make-word-card/SKILL.md');
  });

  it('every file the skill and the studio point to exists', () => {
    for (const folder of ['.agents/skills/make-word-card', 'design/studio'])
      for (const file of readdirSync(at(folder)).filter((name) => name.endsWith('.md')))
        for (const [, link] of read(`${folder}/${file}`).matchAll(
          /\]\((?!https?:)([^)#]+)[^)]*\)/gu,
        ))
          expect(
            existsSync(at(`${folder}/${decodeURIComponent(link)}`)),
            `${folder}/${file}: ${link}`,
          ).toBe(true);
  });
});

describe('the library', () => {
  it('is sound', () => expect(studio('lint')).toMatch(/Library is sound/u));

  it('gives a maker a short pack for a word nobody has made', () => {
    const pack = studio('context', '夕焼け');
    expect(pack).toContain('夕焼け');
    expect(pack.length).toBeLessThan(30_000);
  });

  it('shows a picture for every work on the wall, and offers nothing it left out', () => {
    const table = (path) =>
      read(path)
        .trim()
        .split('\n')
        .slice(1)
        .map((row) => row.split('\t'));
    const wall = table('design/studio/shelf/wall.tsv');
    const shelf = new Set(table('design/studio/shelf/works.tsv').map(([id]) => id));
    expect(wall.length).toBeGreaterThan(400);
    for (const [id, , , , tags, does] of wall) {
      expect(existsSync(at(`design/studio/shelf/wall/${id}.webp`)), id).toBe(true);
      expect(tags && does, id).toBeTruthy();
      expect(shelf.has(id), id).toBe(true);
    }
    for (const [id] of table('design/studio/shelf/left-out.tsv'))
      expect(shelf.has(id), id).toBe(false);
  });

  it('keeps every lesson’s evidence, and why a retired one went', () => {
    for (const lesson of rows('design/studio/library/lessons.jsonl')) {
      expect(lesson.seen?.length, lesson.id).toBeGreaterThan(0);
      if (lesson.state === 'retired') expect(lesson.why_retired, lesson.id).toBeTruthy();
    }
  });
});

describe('the cards', () => {
  const works = new Map(rows('design/studio/library/works.jsonl').map((work) => [work.id, work]));

  it.each(cards)('%s credits an open work for its pictures', (word) => {
    const art = existsSync(at(`design/studio/cards/${word}/art`))
      ? readdirSync(at(`design/studio/cards/${word}/art`))
      : [];
    const used = (card(word).works ?? []).map(
      (id) => works.get(id) ?? card(word).adds?.works?.find((work) => work.id === id),
    );
    if (art.length) expect(used.length).toBeGreaterThan(0);
    for (const work of used) {
      expect(work.terms, work.id).toBeTruthy();
      expect(work.page, work.id).toMatch(/^https:/u);
      expect(work.state, work.id).not.toBe('refused');
    }
  });

  it('only the owner approves a card, so the trial cards are not marked approved', () => {
    for (const word of cards.filter((name) => name !== '水面'))
      expect(card(word).state).toBe('judged');
  });
});

describe('type set by its ink', () => {
  const lefts = (html) => [...html.matchAll(/left:(-?[\d.]+)u/gu)].map(([, n]) => Number(n));

  it('closes ま and で up in a line, and leaves a card spaced by eye alone', () => {
    const [, , close] = lefts(line({ t: 'まで', size: 100 }));
    const [, , square] = lefts(line({ t: 'まで', size: 100, spacing: 'eye' }));
    expect(close).toBeLessThan(square - 10);
  });

  it('never packs two kana of a column closer than a tenth of their size', () => {
    const height = (html) => Number(/height:([\d.]+)u;font-weight/u.exec(html)[1]);
    expect(height(column({ t: 'っくり', size: 100 }))).toBeGreaterThan(
      height(column({ t: 'っくり', size: 100, spacing: 'eye' })),
    );
  });
});
