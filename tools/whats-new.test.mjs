/* global URL, URLSearchParams */
// "New in this build" lists this build's changes and nothing else: scripts/prototype/whats-new.mjs, held here so that the
// required check fails when a change a person can see has no row, or a row has no change.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ROWS, SINCE } from '../prototypes/corridor/whats-new.mjs';
import { accountFor, checkWhatsNew } from '../scripts/prototype/whats-new.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const none = { rows: {}, none: {} };
const commit = (message, sha = 'a'.repeat(40)) => ({ sha, title: message.split('\n')[0], message });

describe('New in this build', () => {
  it('has a row for every change since the last build that was shown, and a change for every row', () => {
    expect(checkWhatsNew().problems).toEqual([]);
  });

  it('refuses a change without a row, a row without a change, and a "none" without a reason', () => {
    const rows = [{ id: 'one' }];
    const of = (message, named = none) =>
      accountFor({ commits: [commit(message)], rows, named }).problems;
    expect(of('Make it blue\n\nWhats-new: one')).toEqual([]);
    expect(of('Make it blue').join()).toMatch(/no row .* says so[\s\S]*"one" has no change/u);
    expect(of('Make it blue\n\nWhats-new: two').join()).toMatch(/names the row "two"/u);
    expect(of('Tidy\n\nWhats-new: none').join()).toMatch(/without saying why/u);
    expect(of('Tidy\n\nWhats-new: none, only a comment changed')).toEqual([
      expect.stringMatching(/"one" has no change/u),
    ]);
    expect(of('Old one', { rows: { one: ['aaaaaaaaa'] }, none: {} })).toEqual([]);
  });

  it('says each thing once, in both languages, and names what must be on the screen after Go', () => {
    expect(SINCE.sha).toMatch(/^[0-9a-f]{40}$/u);
    expect(SINCE.date).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    expect(new Set(ROWS.map((row) => row.id)).size).toBe(ROWS.length);
    for (const row of ROWS) {
      for (const key of ['ja', 'en', 'lineJa', 'lineEn', 'go'])
        expect(row[key], `${row.id} ${key}`).toBeTruthy();
      expect(row.land?.see, row.id).toBeTruthy();
      if (row.arrive) expect(new URLSearchParams(row.go).get('pl'), row.id).toBe(row.id);
      expect([undefined, 'voice'], row.id).toContain(row.needs);
    }
  });

  it('is the only list the panel draws, and no door in the app wears a mark', () => {
    const panel = read('prototypes/corridor/prototype-layer.mjs');
    expect(panel).toMatch(/import \{ ROWS, SINCE \} from '\.\/whats-new\.mjs'/u);
    expect(panel).not.toMatch(/const (?:NEW|NOT_YET) = \[/u);
    expect(read('prototypes/corridor/prototype-layer.css')).not.toMatch(
      /content: var\(--pl-new\)/u,
    );
  });

  it('leaves for the new thing with the list still open', () => {
    // closed first, it lets the resting sky step back over its own history entry, and that calls off the change of page
    const [, travel] = /function travel\(go\) \{([\s\S]*?)\n\}/u.exec(
      read('prototypes/corridor/prototype-layer.mjs'),
    );
    expect(travel).toContain('location.assign(');
    expect(travel).not.toMatch(/closeSheet|\.close\(/u);
  });

  it('says first what the address cannot do, and does not offer a voice where there is none', () => {
    const panel = read('prototypes/corridor/prototype-layer.mjs');
    expect(panel).toMatch(/body\.append\(buildLine\(\), \.\.\.notHere\(\),/u);
    expect(panel).toMatch(/item\.needs === 'voice' && voiceHere === false\) continue/u);
  });
});
