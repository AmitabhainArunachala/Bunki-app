// The wall around the old main file (scripts/ci/old-file-wall.mjs), the lists of everything the app
// keeps (scripts/ci/learner-places.mjs) and the four walls (scripts/ci/four-walls.mjs), on planted changes.
import { describe, expect, it } from 'vitest';
import { APP, filesHere } from '../scripts/ci/app-source.mjs';
import { PARTS, belongs, calledRight } from '../scripts/ci/app-parts.mjs';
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

  it.each([
    ['localStorage under a cache', "localStorage.setItem('kairo:practice-notes', text);", 'local'],
    [
      'localStorage under a database',
      "localStorage.setItem('kairo-local-record:favorite-words', text);",
      'local',
    ],
    ['a storage by another name', "const s = localStorage; s.setItem('kairo:x', 1);", 'local'],
    ['one of the two storages', "ctx.store.setItem('kairo:practice-notes', 1);", 'web'],
    ['a database under a cache', "indexedDB.open('kairo:practice-notes');", 'database'],
    ['sessionStorage under localStorage', "sessionStorage['bunki-cloze:x'] = 1;", 'session'],
  ])('asks for the kind of store as well: %s', (_, code, kind) => {
    const lines = disagreements(planted({ 'modules/new.mjs': code }));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(`on neither list for a store of this kind (${kind})`);
    const now = four.measure(planted({ 'modules/new.mjs': code })).copy;
    expect(now).toHaveLength(four.measure(APP_NOW).copy.length + 1);
  });

  it.each([
    'const dbs = indexedDB; dbs.open("notes");',
    'const { indexedDB: dbs } = window; dbs.open("notes");',
    'let dbs; dbs = globalThis.indexedDB; dbs.open("notes");',
    'const put = (dbs) => dbs.open("notes"); put(indexedDB);',
    'class A { constructor() { this.dbs = indexedDB; } go() { this.dbs.open("notes"); } }',
    'const boxes = caches; boxes.open("notes");',
  ])('follows a store under another name: %s', (code) => {
    expect(disagreements(planted({ 'modules/new.mjs': code }))).toEqual([
      'modules/new.mjs:1 keeps something under "notes", which is on neither list',
    ]);
  });

  it('leaves other things that open alone', () => {
    const code = 'window.open("notes"); door.open("notes", 1); door.open(name);';
    expect(disagreements(planted({ 'modules/new.mjs': code }))).toEqual([]);
  });

  it('falls when the code that leaves something out of the copy is gone from its place', () => {
    const renamed = (text) => text.replaceAll('withoutPrivateAssessments', 'withoutOwnPapers');
    expect(disagreements(planted({ 'record-host.mjs': renamed }))).toEqual([
      expect.stringMatching(
        /^the code that leaves out "answers to .* is not where the list says$/u,
      ),
    ]);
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
      expect(found).toContain(listed);
  });

  /** This change's list has `now` in place of `old`; the list it started from is given as text. */
  const relisted = (old, now, files, start) => {
    const at = old ? four.LISTED_JUDGES.indexOf(old) : four.LISTED_JUDGES.length;
    four.LISTED_JUDGES[at] = now;
    try {
      return four.compare(four.measure(APP_NOW, start), four.measure(files, start))[0];
    } finally {
      if (old) four.LISTED_JUDGES[at] = old;
      else four.LISTED_JUDGES.length = at;
    }
  };
  const start = `const LISTED_JUDGES = ${JSON.stringify(four.LISTED_JUDGES)};`;

  it('count a listed place once when it is renamed and the list has the new name', () => {
    const renamed = planted({
      'corridor.js': (text) => text.replaceAll('buildYomiPool', 'poolOfReadings'),
    });
    expect(four.measure(renamed).judges).toHaveLength(before.judges.length - 1);
    const old = 'corridor.js buildYomiPool';
    const { from, to } = relisted(old, 'corridor.js poolOfReadings', renamed, start);
    expect([from, to]).toEqual([before.judges.length, before.judges.length]);
  });

  it('make no room for a new judge by naming an old function that never counted', () => {
    const files = planted({ 'modules/new.mjs': 'export const choose = (rows) => rows[0];' });
    const now = 'modules/new.mjs choose';
    for (const base of [start, '']) {
      const plain = relisted(null, now, files, base);
      expect([plain.from, plain.to]).toEqual([before.judges.length, before.judges.length + 1]);
      const { from } = relisted(null, `${now}, before corridor.js nonEmptyString`, files, base);
      expect(from).toBe(before.judges.length);
    }
  });

  it('count a wrapper left under the old name', () => {
    const files = planted({
      'corridor.js': (text) =>
        text.replace('function buildYomiPool(', 'function poolOfReadings(') +
        '\nfunction buildYomiPool(...all) { return poolOfReadings(...all); }\n',
    });
    const old = 'corridor.js buildYomiPool';
    expect(relisted(old, 'corridor.js poolOfReadings', files, start).holds).toBe(false);
    expect(relisted(old, old, files, start).holds).toBe(true);
  });

  it("2 counts the answers the copy leaves out, until it doesn't", () => {
    const left = ({ copy }) => copy.filter(({ what }) => what.includes('imported test papers'));
    expect(left(before)).toHaveLength(1);
    const kept = (text) =>
      text.replace('withoutPrivateAssessments(record)).filter(', 'record).filter(');
    expect(left(four.measure(planted({ 'record-host.mjs': kept })))).toEqual([]);
  });

  it('2 counts what stands beside the record as missing until Export writes it', () => {
    const files = planted({
      'modules/device-copy.mjs': (text) =>
        text.replace('writesPart() { return false; }', 'writesPart() { return true; }'),
    });
    expect(before.copy.length - four.measure(files).copy.length).toBe(10);
  });

  it('2 counts what the copy leaves out the same when that code is renamed and both are listed', () => {
    const { leaves } = LEARNER_PLACES.find((place) => place.leaves);
    const [old] = leaves.by;
    const files = planted({
      'record-host.mjs': (text) => text.replaceAll('withoutPrivateAssessments', 'withoutOwnPapers'),
    });
    expect(four.measure(files).copy).toHaveLength(before.copy.length - 1);
    leaves.by.unshift({ ...old, code: 'withoutOwnPapers(record)' });
    try {
      expect(four.measure(APP_NOW).copy).toHaveLength(before.copy.length);
      expect(four.measure(files).copy).toHaveLength(before.copy.length);
    } finally {
      leaves.by.shift();
    }
  });

  const CALL = 'const backup = this.#backup(state.record, state.archive, journal);';
  const GUARD =
    "if (!paused && !(await flushRecordDrafts())) return { text: null, warning: 'drafts-unsettled' };";
  it.each([
    ['the draft guard is gone', 'corridor.js', GUARD, '', 'teacher-draft'],
    ['the draft guard is a comment', 'corridor.js', GUARD, `/* ${GUARD} */`, 'teacher-draft'],
    ['the call is a comment', 'record-host.mjs', CALL, `// ${CALL}`, 'kairo-local-record:*'],
    [
      'the call is a doc comment of something',
      'record-host.mjs',
      CALL,
      `/** ${CALL} */ const backup = this.#backup(null, null, journal);`,
      'kairo-local-record:*',
    ],
    [
      'the call is a text',
      'record-host.mjs',
      CALL,
      `const backup = "${CALL}";`,
      'kairo-local-record:*',
    ],
    [
      'the call stands in another method',
      'record-host.mjs',
      `exportBackup() {`,
      `other(state, journal) { ${CALL} return backup; }\n  exportBackup() { return null; }\n  was() {`,
      'kairo-local-record:*',
    ],
  ])('2 falls when %s', (_, file, old, now, key) => {
    expect(APP_NOW.get(APP + file)).toContain(old);
    const walls = change({ [file]: (text) => text.replace(old, () => now) });
    expect(fallen(walls)).toEqual(['copy']);
    expect(walls[1].added.map(({ what }) => what).join()).toContain(key);
  });

  it.each([
    ['a card weighed', 'const isHard = (card) => (card.lapses || 0) >= 4;'],
    ['a field taken out first', 'function known({ stability }) { return stability > 21; }'],
    ['a state read', "function label(rec) { return rec.state === 2 ? 'known' : 'new'; }"],
    ['a state by size', 'const known = (card) => card.state >= 2;'],
    ['a state, number first', 'const known = (card) => 2 === card.state;'],
    ['a state by size, number first', 'const known = (card) => 1 < card.state;'],
    ['a state, loosely', 'const known = (card) => card.state == 2;'],
    ['a state in a switch', 'function f(card) { switch (card.state) { case 2: return 1; } }'],
    ['lapses, exactly', 'const isHard = (card) => card.lapses === 4;'],
    ['lapses, number first', 'const isHard = (card) => 4 !== card.lapses;'],
    ['lapses by size, number first', 'const isHard = (card) => 4 <= card.lapses;'],
    ['a word for hard', "const hard = (card) => (card.lapses === 4 ? 'hard' : '');"],
    ['an answer, number first', 'const missed = (S) => S.revlog.filter((row) => 1 === row[2]);'],
    ['a card weighed outside any function', 'cards.filter((card) => card.stability > 21);'],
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
      const any = (sum) => sum.due > 0;
      const some = (sum) => 0 < sum.due;
      const none = (sum) => sum.due === 0;
      const same = (a, b) => a.reps === b.reps;
      const many = (sum) => sum.due + ' card' + (sum.due === 1 ? '' : 's');
      const isCard = (card) => card.state >= 0 && card.state <= 3;`;
    expect(fallen(plant(code))).toEqual([]);
  });

  it("1 reads a page's own scripts", () => {
    const page = '<p>x</p>\n<script>const known = (card) => card.state >= 2;</script>';
    const walls = plant(page, 'new.html');
    expect(fallen(walls)).toEqual(['judges']);
    expect(four.say(walls[0])).toContain('new.html:2  known');
  });

  it('2 falls at a new store, and when the copy leaves the record out', () => {
    const walls = change({ 'modules/new.mjs': "localStorage.setItem('my-notes', 1);" });
    expect(fallen(walls)).toEqual(['copy', 'parts']);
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
    for (const root of [':root, html', "html[data-tint='x']:not(.y .z)", ':root:has(> .x, .y)'])
      expect(fallen(plant(`${root} { --new: #abc; }`, 'corridor.css'))).toEqual([]);
    for (const under of [
      ':root .x',
      ':root[data-theme="light"] .new',
      ':root[data-theme="light"] > .new',
      ':root, .new',
      ':root:not(.y) .new',
      ':root::before',
    ])
      expect(fallen(plant(`${under} { --new: #abc; }`, 'corridor.css'))).toEqual(['colours']);
  });

  it('5 falls at a new page that draws its kanji itself, and holds when it calls the brush', () => {
    const own = `export function mountModel(root, paths) { // the kanji, stroke by stroke
      for (const d of paths) root.append(svg('path', { d, pathLength: 1 }));
    }`;
    const walls = plant(own);
    expect(fallen(walls)).toContain('strokes');
    expect(walls.map(four.say).join('\n')).toContain('mountStrokePlayer');
    const byLength = own
      .replace('{ d, pathLength: 1 }', '{ d }')
      .replace('));', ').getTotalLength());');
    expect(fallen(plant(byLength))).toContain('strokes');
    const called = `import { mountStrokePlayer } from './stroke-player.mjs';
    export const model = (root, char) => mountStrokePlayer(root, { char, tier: 'auto' }); // the kanji`;
    expect(fallen(plant(called))).not.toContain('strokes');
    const markup =
      'export const draw = (box, d) => { box.innerHTML = `<path pathLength="1" d="${d}">`; }; // 書き順';
    expect(fallen(plant(markup))).toContain('strokes');
  });

  it('5 and 6 leave the owners of the brush and the voices free to grow', () => {
    const more = (text) =>
      `${text}\nfunction finer(path) { return path.getTotalLength(); } // kanji\nconst clip = () => new Audio();`;
    const walls = change({ 'modules/stroke-player.mjs': more, 'modules/voice-client.mjs': more });
    expect(fallen(walls)).toEqual(['strokes', 'sound']);
    expect(four.say(walls[4])).not.toContain('stroke-player.mjs:');
    expect(four.say(walls[5])).not.toContain('voice-client.mjs:');
  });

  it('6 falls at a new place that makes sound', () => {
    for (const code of [
      'export const say = (src) => new Audio(src).play();',
      'export function open() { return new (window.AudioContext || window.webkitAudioContext)(); }',
      'export function speak(text) { speechSynthesis.speak(new SpeechSynthesisUtterance(text)); }',
      "export const say = () => document.createElement('audio').play();",
      'export const say = (box) => { box.innerHTML = `<audio autoplay src="a.mp3">`; };',
    ])
      expect(fallen(plant(code)), code).toContain('sound');
    for (const code of [
      'export const say = (seam, id) => seam.play(id);',
      "export const heard = (rows) => rows.filter((row) => row.kind === 'audio').length;",
    ])
      expect(fallen(plant(code)), code).not.toContain('sound');
  });

  it('6 falls at a player in the markup of a page, not at one in a remark, and counts one in a script once', () => {
    const page = APP_NOW.get(`${APP}index.html`);
    const more = (text) => change({ 'index.html': page.replace('</body>', `${text}</body>`) });
    expect(fallen(more('<audio controls src="a.mp3"></audio>'))).toEqual(['sound']);
    expect(fallen(more('<!-- <audio src="a.mp3"></audio> -->'))).toEqual([]);
    const said = more('<script>document.body.innerHTML = `<audio src="a.mp3">`;</script>');
    expect(said.find(({ name }) => name === 'sound').added).toHaveLength(1);
  });

  it("5 and 6 fall in a new file even when it stands on the owner's line", () => {
    const at = 'modules/second-brush.mjs';
    const drawn = `// helps stroke-player.mjs with a kanji
      export const draw = (path) => { path.style.strokeDasharray = path.getTotalLength(); };`;
    expect(fallen(change({ [at]: drawn }))).toContain('strokes');
    expect(
      fallen(change({ [at]: 'export const say = (src) => new Audio(src).play();' })),
    ).toContain('sound');
  });

  it('7 falls at a new file that is on no line of the parts list', () => {
    const walls = change({ 'modules/second-word-page.mjs': 'export const page = 1;' });
    expect(fallen(walls)).toEqual(['parts']);
    expect(walls.map(four.say).join('\n')).toContain('modules/second-word-page.mjs');
    expect(fallen(change({ 'rooms/another.css': '.x { gap: 1px; }' }))).toEqual(['parts']);
  });

  it('7 lets a helper in that is joined to its owner, and a new job that says why', () => {
    const why =
      'Looked at the word page and the quick look: neither can show two words side by side.';
    const parts = [{ job: 'a', main: 'a.mjs', use: 'a', files: ['b.mjs'] }];
    const joined = new Map([
      ['a.mjs', "import './b.mjs';"],
      ['b.mjs', ''],
    ]);
    expect(belongs('b.mjs', joined, parts)).toBe(true);
    expect(
      belongs(
        'b.mjs',
        new Map([
          ['a.mjs', ''],
          ['b.mjs', ''],
        ]),
        parts,
      ),
    ).toBe(false);
    expect(belongs('c.mjs', joined, parts)).toBe(false);
    // two helpers that only name each other, a name in a remark, and a helper of a helper
    const three = [{ ...parts[0], files: ['b.mjs', 'c.mjs'] }];
    const pair = ['b.mjs', 'c.mjs'];
    const held = (owner) => {
      const files = new Map([
        ['a.mjs', owner],
        ['b.mjs', "import './c.mjs';"],
        ['c.mjs', ''],
      ]);
      return pair.map((file) => belongs(file, files, three));
    };
    expect(held('')).toEqual([false, false]);
    expect(held('// like b.mjs\n/* and c.mjs */')).toEqual([false, false]);
    expect(held("import './b.mjs';")).toEqual([true, true]);
    const opened = (more) => [{ job: 'n', main: 'n/app.mjs', use: 'n', files: ['n/'], ...more }];
    expect(belongs('n/app.mjs', new Map(), opened({}))).toBe(false);
    expect(belongs('n/app.mjs', new Map(), opened({ why: 'new' }))).toBe(false);
    expect(belongs('n/app.mjs', new Map(), opened({ why }))).toBe(true);
    expect(belongs('n/pad.mjs', new Map(), opened({ why }))).toBe(true);
  });

  it('the parts list tells the truth: each owner is there, and the app makes each call as the list says', () => {
    const app = new Map([...APP_NOW].map(([path, text]) => [path.slice(APP.length), text]));
    expect(new Set(PARTS.map(({ job }) => job)).size).toBe(PARTS.length);
    expect(new Set(PARTS.map(({ id }) => id)).size).toBe(PARTS.length);
    for (const { id } of PARTS) expect(id).toMatch(/^[a-z][a-z-]+$/u);
    for (const part of PARTS) {
      expect(app.has(part.main), part.job).toBe(true);
      expect(calledRight(part, app), part.job).toEqual([]);
    }
  });

  it('a call that has gone, or lost an option that matters, is noticed', () => {
    const brush = { call: "mountStrokePlayer(el, { char, tier: 'auto' })", like: 'a.mjs' };
    const said = (text) => calledRight(brush, new Map([['a.mjs', text]]));
    expect(said("mountStrokePlayer(box, { char, tier: 'auto' });")).toEqual([]);
    expect(said('mountStrokePlayer(box, { char });')).toEqual(["tier: 'auto'"]);
    expect(
      said("export function mountStrokePlayer(el, opts) {}\nconst x = { tier: 'auto' };"),
    ).toEqual(['mountStrokePlayer(']);
  });

  it('hold when places go', () => {
    const walls = change({ 'poster/poster-games.mjs': '', 'rooms/me.css': '' });
    expect(fallen(walls)).toEqual([]);
    expect(walls[3].to).toBeLessThan(walls[3].from);
  });
});
