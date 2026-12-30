// The wall around the old main file (scripts/ci/old-file-wall.mjs), the lists of everything the app
// keeps (scripts/ci/learner-places.mjs) and the four walls (scripts/ci/four-walls.mjs), on planted changes.
import { describe, expect, it } from 'vitest';
import { APP, filesHere } from '../scripts/ci/app-source.mjs';
import * as four from '../scripts/ci/four-walls.mjs';
import { disagreements, LEARNER_PLACES, OTHER_PLACES } from '../scripts/ci/learner-places.mjs';
import { compare, measure, say } from '../scripts/ci/old-file-wall.mjs';

const OLD = 'const a = 1;\nconst 言葉 = 2;\nconst c = 3;\n';

describe('the old main file may only get shorter', () => {
  it('counts lines with and without a last line break, and bytes, not characters', () => {
    expect(measure('')).toEqual({ lines: 0, bytes: 0 });
    expect(measure('a\nb\n')).toEqual({ lines: 2, bytes: 4 });
    expect(measure('a\nb')).toEqual({ lines: 2, bytes: 3 });
    expect(measure('言\n').bytes).toBe(4);
  });

  it('holds when nothing changes', () => {
    expect(compare(OLD, OLD)).toMatchObject({ lines: 0, bytes: 0, holds: true });
  });

  it('holds when a line goes', () => {
    expect(compare(OLD, OLD.replace('const a = 1;\n', ''))).toMatchObject({
      lines: -1,
      holds: true,
    });
  });

  it('falls when one line is added', () => {
    const result = compare(OLD, `${OLD}go();\n`);
    expect(result).toMatchObject({ lines: 1, holds: false });
    expect(say(result)).toContain('+1');
  });

  it('falls when a line is only made longer', () => {
    expect(compare(OLD, OLD.replace('= 3;', '= 3; go();'))).toMatchObject({
      lines: 0,
      holds: false,
    });
  });

  it('falls when lines are joined into fewer but the file is bigger', () => {
    expect(compare(OLD, OLD.replace(';\nconst c', '; go(); again(); const c'))).toMatchObject({
      lines: -1,
      holds: false,
    });
  });

  it('holds when a piece moves out and one call comes in', () => {
    const moved = OLD.replace('const a = 1;\nconst 言葉 = 2;\n', 'import "./a.mjs";\n');
    expect(compare(OLD, moved)).toMatchObject({ lines: -1, holds: true });
  });
});

const APP_NOW = filesHere();
const planted = (changes) => {
  const files = new Map(APP_NOW);
  for (const [path, change] of Object.entries(changes))
    files.set(APP + path, typeof change === 'function' ? change(files.get(APP + path)) : change);
  return files;
};
const alone = (code, path = 'modules/new.mjs') => new Map([[APP + path, code]]);

describe('everything the app keeps is on one of the two lists', { timeout: 60_000 }, () => {
  it('agrees with the code as it stands', () => {
    expect(disagreements(APP_NOW)).toEqual([]);
  });

  it('names every store once', () => {
    const keys = [...LEARNER_PLACES, ...OTHER_PLACES].flatMap((place) => place.keys);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each([
    ['a plain key', "localStorage.setItem('my-notes', text);", 'my-notes'],
    [
      'a key behind a constant',
      "const A = 'my-notes'; sessionStorage.setItem(A, text);",
      'my-notes',
    ],
    [
      'a key with a changing end',
      'const f = (id) => `notes-of:${id}`; localStorage.setItem(f(1), x);',
      'notes-of:*',
    ],
    ['a key set as a property', "localStorage['my-notes'] = text;", 'my-notes'],
    [
      'a key given to a helper',
      "const keep = (key, v) => localStorage.setItem(key, v); keep('my-notes', 1);",
      'my-notes',
    ],
    [
      'a key given in options',
      "function a({ key }) { store.setItem(key, 1); } a({ key: 'my-notes' });",
      'my-notes',
    ],
    ['a database', "const idb = env.indexedDB; idb.open('my-notes', 1);", 'my-notes'],
    ['a database named in options', "openStore({ databaseName: 'my-notes' });", 'my-notes'],
    ['a cache', "await caches.open('my-notes');", 'my-notes'],
    [
      'a name of our own that is only spelled',
      "makeStore({ at: 'bunki-notes-v1' });",
      'bunki-notes-v1',
    ],
  ])('finds %s in a new file', (_, code, name) => {
    expect(disagreements(alone(code), { places: [], handRead: {} })).toEqual([
      `modules/new.mjs:1 keeps something under "${name}", which is on neither list`,
    ]);
  });

  it('finds a new store in a page and in a file that keeps things already', () => {
    const page = '<p>x</p>\n<script>localStorage.setItem("my-notes", 1)</script>';
    const found = disagreements(alone(page, 'new.html'), { places: [], handRead: {} });
    expect(found[0]).toMatch(/^new\.html:2 .*"my-notes"/u);
    const speak = (text) =>
      text.replace('const spend = () =>', "writeJson('my-notes', 1); const spend = () =>");
    expect(disagreements(planted({ 'speak.js': speak }))[0]).toMatch(
      /^speak\.js:\d+ .*"my-notes"/u,
    );
  });

  it('falls when the code hides the key, and when a listed store is gone', () => {
    const hidden = 'export function put(v) { localStorage.setItem(location.hash, v); }';
    expect(disagreements(planted({ 'modules/new.mjs': hidden }))).toEqual([
      "modules/new.mjs:1 writes under a name the code doesn't show (modules/new.mjs put)",
    ]);
    const renamed = (text) => text.replaceAll('kairo-speak-audio', 'speak-lines');
    const lines = disagreements(planted({ 'speak.js': renamed }));
    expect(lines).toHaveLength(2);
    expect(lines.join()).toContain('"kairo-speak-audio" is listed and speak.js no longer names it');
  });
});

describe('the four walls', { timeout: 60_000 }, () => {
  const before = four.measure(APP_NOW);
  const change = (changes) => four.compare(before, four.measure(planted(changes)));
  const empty = four.measure(alone('', 'rooms/new.css'));
  const plant = (code, path) => four.compare(empty, four.measure(alone(code, path)));
  const fallen = (walls) => walls.filter((wall) => !wall.holds).map((wall) => wall.name);

  it('hold when nothing changes', () => {
    const walls = change({});
    expect(fallen(walls)).toEqual([]);
    expect(walls.map((wall) => wall.to)).toEqual(walls.map((wall) => wall.from));
    for (const wall of walls) expect(four.say(wall)).toContain('The wall holds.');
  });

  it('count every place that was read by hand', () => {
    const found = [...before.judges, ...before.word].map(({ what }) => what);
    for (const listed of [...four.LISTED_JUDGES, ...four.LISTED_WORD_SURFACES])
      expect(four.namesOf(listed).some((name) => found.includes(name))).toBe(true);
  });

  it('count a listed place once when it moves and keeps its old name on the list', () => {
    const old = 'corridor.js buildYomiPool';
    const at = four.LISTED_JUDGES.indexOf(old);
    const renamed = planted({
      'corridor.js': (text) => text.replaceAll('buildYomiPool', 'poolOfReadings'),
    });
    expect(four.measure(renamed).judges).toHaveLength(before.judges.length - 1);
    four.LISTED_JUDGES[at] = `corridor.js poolOfReadings, before ${old}`;
    try {
      const walls = four.compare(four.measure(APP_NOW), four.measure(renamed));
      expect(fallen(walls)).toEqual([]);
      expect([walls[0].from, walls[0].to]).toEqual([before.judges.length, before.judges.length]);
    } finally {
      four.LISTED_JUDGES[at] = old;
    }
  });

  it("2 counts the answers the copy leaves out, until it doesn't", () => {
    const left = ({ copy }) => copy.filter(({ what }) => what.includes('imported test papers'));
    expect(left(before)).toHaveLength(1);
    const kept = (text) =>
      text.replace('withoutPrivateAssessments(record)).filter(', 'record).filter(');
    expect(left(four.measure(planted({ 'record-host.mjs': kept })))).toEqual([]);
  });

  it.each([
    ['a card weighed', 'const isHard = (card) => (card.lapses || 0) >= 4;'],
    ['a field taken out first', 'function known({ stability }) { return stability > 21; }'],
    ['a state read', "function label(rec) { return rec.state === 2 ? 'known' : 'new'; }"],
    ['an answer weighed', 'const missed = (S) => S.revlog.filter((row) => row[2] === 1);'],
    ['an order made', 'const next = (S, a) => a.sort((x, y) => S.srs[x].at - S.srs[y].at);'],
  ])('1 falls at a new judge: %s', (_, code) => {
    const walls = plant(code);
    expect(fallen(walls)).toEqual(['judges']);
    const text = four.say(walls[0]);
    expect(text).toContain(`There were ${walls[0].from} `);
    expect(text).toContain(`makes it ${walls[0].from + 1}. New:\n  modules/new.mjs:1 `);
  });

  it('1 holds for code that only shows a card or sorts something else', () => {
    const code = `const show = (card) => el('p', null, String(card.lapses));
      const byName = (rows) => rows.sort((a, b) => a.name.localeCompare(b.name));
      const any = (sum) => sum.due > 0;`;
    expect(fallen(plant(code))).toEqual([]);
  });

  it('2 falls at a new store, and when the copy leaves the record out', () => {
    const walls = change({ 'modules/new.mjs': "localStorage.setItem('my-notes', 1);" });
    expect(fallen(walls)).toEqual(['copy']);
    expect(four.say(walls[1])).toContain('modules/new.mjs:1  my-notes (on neither list yet)');
    const without = (text) =>
      text.replaceAll('this.#backup(state.record, state.archive', 'this.#backup(null, null');
    expect(four.say(change({ 'record-host.mjs': without })[1])).toContain('kairo-local-record:*');
  });

  it('3 falls at a new panel for a word', () => {
    const code = `export function wordCard(word) {
      const card = el('div', 'word-card');
      card.append(el('p', 'reading', word.reading), el('p', 'gloss', word.meanings[0]));
      return card;
    }`;
    const walls = plant(code);
    expect(fallen(walls)).toEqual(['word']);
    expect(four.say(walls[2])).toContain('modules/new.mjs:1  wordCard');
  });

  it('4 falls at a new colour and names the line, not at a colour of the look', () => {
    const add = (css) => plant(css, 'rooms/new.css');
    for (const colour of [
      '#abc',
      '#aabbccdd',
      'rgb(1 2 3 / 4%)',
      'hsl(1 2% 3%)',
      'oklch(1 0 0)',
      'color(srgb 1 0 0)',
      'var(--ink, #111)',
    ])
      expect(fallen(add(`.x {\n  color: ${colour};\n}`))).toEqual(['colours']);
    expect(four.say(add('.x {\n  --mine: #abc;\n}')[3])).toContain('rooms/new.css:2  .x --mine');
    for (const fine of [
      'color: var(--ink)',
      'background: url(a.svg#abc)',
      'color: rgb(from var(--ink) r g b)',
    ])
      expect(fallen(add(`#fade a:hover { ${fine}; } /* #abc */`))).toEqual([]);
    expect(fallen(plant(":root[data-theme='x'] { --new: #abc; }", 'corridor.css'))).toEqual([]);
    expect(fallen(plant(':root .x { --new: #abc; }', 'corridor.css'))).toEqual(['colours']);
  });

  it('hold when places go', () => {
    const walls = change({ 'poster/poster-games.mjs': '', 'rooms/me.css': '' });
    expect(fallen(walls)).toEqual([]);
    expect(walls[3].to).toBeLessThan(walls[3].from);
  });
});
