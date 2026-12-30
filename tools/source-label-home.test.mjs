/* global URL */
// Where the learner's name for an article's source lives. It stood in the study host (modules/study-host.mjs), which
// only defined it and handed it on; the dictionary and the worlds named the host for that one function. It now stands
// with the article's source (modules/article-source.mjs), a file that imports nothing. The app's old main file imports
// the host anyway and each of these rooms imports the old main file, so nothing is loaded less: what is won is two
// files that no longer name the host, and one name less on the host's list.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { learnerSourceLabel } from '../prototypes/corridor/modules/article-source.mjs';

const CORRIDOR = resolve(fileURLToPath(new URL('../prototypes/corridor', import.meta.url)));
const HOME = 'modules/article-source.mjs';
const HOST = 'modules/study-host.mjs';
const NAME = 'learnerSourceLabel';
const read = (name) => readFileSync(join(CORRIDOR, name), 'utf8');

/** Every `import { … } from '…'` of a text: the names as the other file exports them, and where from. */
function namedImports(text) {
  const found = [];
  for (const [, list, from] of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/gu)) {
    const names = list
      .split(',')
      .map((part) => part.trim().split(/\s+as\s+/u)[0])
      .filter(Boolean);
    found.push({ names, from });
  }
  return found;
}

/** Every file a text names in an import or a re-export, with or without a list of names. */
function namedFiles(text) {
  return [...text.matchAll(/(?:import|export)\b[^'"`;]*?['"]([^'"]+)['"]/gu)].map((hit) => hit[1]);
}

/** The app's own code: the files beside the old main file, and its modules. */
function appFiles() {
  const code = (folder) =>
    readdirSync(join(CORRIDOR, folder), { withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.m?js$/u.test(entry.name))
      .map((entry) => join(folder, entry.name));
  return [...code(''), ...code('modules')];
}

/** Each import of the label in the app's code: the file that asks, and the file it asks. */
function whoTakesTheLabel(files = appFiles(), text = read) {
  const takers = [];
  for (const file of files) {
    for (const { names, from } of namedImports(text(file))) {
      if (!names.includes(NAME)) continue;
      takers.push({ file, from: relative(CORRIDOR, resolve(CORRIDOR, dirname(file), from)) });
    }
  }
  return takers;
}

/** Every file reached from one file by its imports, itself included. */
function reachedFrom(start) {
  const seen = new Set();
  const queue = [start];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const from of namedFiles(read(file))) {
      if (from.startsWith('.'))
        queue.push(relative(CORRIDOR, resolve(CORRIDOR, dirname(file), from)));
    }
  }
  return seen;
}

describe('the reading of import lines this file relies on', () => {
  it('finds a name in a list, under another name, over several lines and in a second import on one line', () => {
    const text = [
      "import { a, learnerSourceLabel } from './x.mjs'; import { b as c } from './y.mjs';",
      'import {',
      '  d,',
      '  learnerSourceLabel as label,',
      "} from './modules/z.mjs';",
    ].join('\n');
    expect(namedImports(text)).toEqual([
      { names: ['a', 'learnerSourceLabel'], from: './x.mjs' },
      { names: ['b'], from: './y.mjs' },
      { names: ['d', 'learnerSourceLabel'], from: './modules/z.mjs' },
    ]);
    expect(namedFiles(`${text}\nexport { e } from './w.mjs';\nimport './v.mjs';`)).toEqual([
      './x.mjs',
      './y.mjs',
      './modules/z.mjs',
      './w.mjs',
      './v.mjs',
    ]);
  });

  it('names the file that takes the label from the host, when one is planted', () => {
    const planted = {
      'modules/room.mjs': "import { gradeTag, learnerSourceLabel } from './study-host.mjs';",
      'other.js': "import { learnerSourceLabel } from './modules/article-source.mjs';",
    };
    expect(whoTakesTheLabel(Object.keys(planted), (file) => planted[file])).toEqual([
      { file: 'modules/room.mjs', from: HOST },
      { file: 'other.js', from: HOME },
    ]);
  });
});

describe('the learner’s name for an article’s source', () => {
  it.each([
    ['ウィキニュース', 'ウィキニュース'],
    ['ウィキニュース · 検収前', 'ウィキニュース'],
    ['ウィキニュース·検収前', 'ウィキニュース'],
    ['N3書き換え · ウィキニュース', 'ウィキニュース'],
    ['N3書き換え·ウィキニュース · 検収前', 'ウィキニュース'],
    ['青空文庫 · N3書き換え · 新美南吉', '青空文庫 · N3書き換え · 新美南吉'],
    ['  NHK やさしいことば  ', 'NHK やさしいことば'],
    ['', ''],
  ])('reads %j as %j', (sourceLabel, said) => {
    expect(learnerSourceLabel({ sourceLabel })).toBe(said);
  });

  it('is empty for an article without a label', () => {
    expect(learnerSourceLabel({})).toBe('');
    expect(learnerSourceLabel({ sourceLabel: null })).toBe('');
  });

  it('is the text that stood in the host, moved and not rewritten', () => {
    expect(String(learnerSourceLabel)).toBe(
      [
        'function learnerSourceLabel(p) {',
        "  return String(p.sourceLabel || '').replace(/\\s*·\\s*検収前/gu, '').replace(/^N3書き換え\\s*·\\s*/u, '').trim();",
        '}',
      ].join('\n'),
    );
  });
});

describe('where the label lives', () => {
  it('the study host neither holds it nor hands it on', () => {
    const lines = read(HOST)
      .split('\n')
      .filter((line) => line.includes(NAME))
      .map((line) => line.slice(0, 120));
    expect(lines).toEqual([]);
  });

  it('every file of the app that uses it takes it from the article’s source', () => {
    const takers = whoTakesTheLabel();
    expect(takers.filter((taker) => taker.from !== HOME)).toEqual([]);
    expect(takers.map((taker) => taker.file).sort()).toEqual(
      expect.arrayContaining([
        'corridor.js',
        'modules/dictionary.mjs',
        'modules/word-entry.mjs',
        'modules/worlds.mjs',
      ]),
    );
  });

  it('its home does not lead back to the host', () => {
    const reached = reachedFrom(HOME);
    expect(reached.has(HOME)).toBe(true);
    expect([...reached].filter((file) => file === HOST || file === 'corridor.js')).toEqual([]);
  });
});
