/* global URL */
// The design target is the one place that says how Bunki should look. This holds three things: the files an agent reads
// first lead to it, each older direction says it was replaced, and every picture kept with it has its source and terms.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const at = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(at(path), 'utf8');
const target = read('design/target/README.md');

describe('the design target', () => {
  it.each(['AGENTS.md', 'DESIGN-LAW.md', 'README.md', 'docs/candidates/agent-handoff.md'])(
    '%s leads to it',
    (path) => expect(read(path)).toMatch(/\]\([./]*design\/target\/README\.md\)/u),
  );

  it('each older direction it lists as noted points back to it', () => {
    const rows = target.split('\n').filter((line) => /\|\s*note\s*\|$/u.test(line));
    expect(rows.length).toBeGreaterThanOrEqual(14);
    for (const row of rows) {
      let folder = '';
      for (const [, path] of row.split('|')[1].matchAll(/`([^`]+\.md)`/gu)) {
        // a second file in a row is named from the first one's folder, or from docs/redesign
        const full = [path, `${folder}${path}`, `docs/redesign/${path}`].find(
          (candidate) =>
            existsSync(at(candidate)) && (candidate.includes('/') || candidate === 'DESIGN-LAW.md'),
        );
        expect(full, `${path} is not in the repository`).toBeTruthy();
        expect(read(full), full).toMatch(/design\/target\/README\.md/u);
        folder = full.slice(0, full.lastIndexOf('/') + 1);
      }
    }
  });

  it('keeps the owner’s two rules: a floor open to experiments, and Japanese sources', () => {
    expect(target).toContain(
      'It stays open\n> for new designs, remixes, refinements and experiments',
    );
    expect(target).toMatch(/## The sourcing rule/u);
  });

  it('every picture kept here is credited, with the holder’s terms', () => {
    const sources = read('design/target/SOURCES.md');
    const files = readdirSync(at('design/target/stills'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const entry = sources.split('\n### ').find((part) => part.includes(`stills/${file}`));
      expect(entry, `${file} has no source`).toBeTruthy();
      for (const field of ['Maker', 'Holder', 'Terms', 'Page'])
        expect(entry, `${file}: ${field}`).toContain(`**${field}`);
    }
  });
});

// The master plan is the one place that says where Bunki is going and in which order it is built. The same first files
// lead to it, so that an agent who comes in new finds the newest plan before anything older.
describe('the master plan', () => {
  it.each(['AGENTS.md', 'README.md', 'docs/candidates/agent-handoff.md'])(
    '%s leads to it',
    (path) =>
      expect(read(path)).toMatch(/\]\([./]*(?:docs\/)?master-plan\/(?:README|MASTER-PLAN)\.md\)/u),
  );

  it('AGENTS.md sends work to next, and CLAUDE.md loads AGENTS.md', () => {
    expect(read('AGENTS.md')).toContain('Start from current `next` on a task branch');
    expect(read('CLAUDE.md')).toMatch(/^@AGENTS\.md$/mu);
  });
});
