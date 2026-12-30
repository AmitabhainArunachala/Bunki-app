// The wall around the old main file (scripts/ci/old-file-wall.mjs) and the lists of
// everything the app keeps (scripts/ci/learner-places.mjs), on planted changes.
import { describe, expect, it } from 'vitest';
import { APP, filesHere } from '../scripts/ci/app-source.mjs';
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
