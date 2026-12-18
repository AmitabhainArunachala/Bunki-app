/* global process */
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { deriveWordSavedAnswerIdentity } from '../scripts/ci/vh-retained-report-contracts.mjs';
import { createHash } from 'node:crypto';
import { readAuthoredCorridor } from '../prototypes/corridor/tools/authored-corridor-source.mjs';

function fixture(files, run) {
  const root = mkdtempSync(join(tmpdir(), 'bunki-authored-source-'));
  try {
    for (const [path, source] of Object.entries(files)) {
      const target = join(root, path);
      mkdirSync(join(target, '..'), { recursive: true });
      writeFileSync(target, source);
    }
    return run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const base = {
  'corridor.js':
    "import { reading } from './modules/seat.mjs';\nconst offset = 2;\nfunction answer() { return reading() + offset; }\nexport { offset, answer };\n",
  'modules/seat.mjs':
    "import { offset } from '../corridor.js';\nimport { value } from './value.mjs';\nfunction reading() { return value() + offset; }\nexport { reading };\n",
  'modules/value.mjs': 'function value() { return 38; }\nexport { value };\n',
};
describe('actual authored declaration source across G3 seams', () => {
  it('executes imported transitive declarations and records exact file identities without duplicating the corridor cycle', () =>
    fixture(base, (root) => {
      const result = readAuthoredCorridor(root);
      expect(vm.runInNewContext(result.source + '\nanswer()')).toBe(42);
      expect(result.files.map((row) => row.path).sort()).toEqual(Object.keys(base).sort());
      for (const row of result.files)
        expect(row.sha256).toBe(createHash('sha256').update(base[row.path]).digest('hex'));
    }));
  it('a changed module body changes executed behavior and its source identity', () =>
    fixture(base, (root) => {
      const before = readAuthoredCorridor(root);
      writeFileSync(
        join(root, 'modules/value.mjs'),
        'function value() { return 1; }\nexport { value };\n',
      );
      const after = readAuthoredCorridor(root);
      expect(vm.runInNewContext(after.source + '\nanswer()')).toBe(5);
      expect(after.files.find((row) => row.path === 'modules/value.mjs').sha256).not.toBe(
        before.files.find((row) => row.path === 'modules/value.mjs').sha256,
      );
    }));
  it('missing imported authored source cannot silently fall back to a copied definition', () =>
    fixture({ 'corridor.js': base['corridor.js'] }, (root) => {
      expect(() => readAuthoredCorridor(root)).toThrow();
    }));
  it('conflicting declaration ownership is refused', () =>
    fixture(
      {
        ...base,
        'modules/value.mjs':
          'function value() { return 38; }\nfunction answer() { return 0; }\nexport { value };\n',
      },
      (root) => {
        expect(() => readAuthoredCorridor(root)).toThrow();
      },
    ));
  it('an authored-module import cannot escape its selected source root', () =>
    fixture(
      { 'corridor.js': "import './modules/../../outside.mjs';\nfunction answer() { return 0; }\n" },
      (root) => {
        expect(() => readAuthoredCorridor(root)).toThrow();
      },
    ));
});

it('symlink targets cannot escape the authored root or modules boundary', () =>
  fixture(base, (root) => {
    const external = mkdtempSync(join(tmpdir(), 'bunki-external-source-'));
    try {
      const outside = join(external, 'outside.mjs');
      writeFileSync(outside, 'function value() { return 38; }\nexport { value };\n');
      unlinkSync(join(root, 'modules/value.mjs'));
      symlinkSync(outside, join(root, 'modules/value.mjs'));
      expect(() => readAuthoredCorridor(root)).toThrow();
      unlinkSync(join(root, 'corridor.js'));
      symlinkSync(outside, join(root, 'corridor.js'));
      expect(() => readAuthoredCorridor(root)).toThrow();
    } finally {
      rmSync(external, { recursive: true, force: true });
    }
  }));
it('unsupported anonymous or expression defaults cannot silently lose authored source', () => {
  for (const source of [
    'export default function () { return 1; }',
    'export default class {}',
    'export default { value: 1 };',
  ]) {
    fixture({ ...base, 'modules/value.mjs': source }, (root) =>
      expect(() => readAuthoredCorridor(root)).toThrow(),
    );
  }
});

it('named export aliases cannot make a lift execute a different function than ESM', async () => {
  const source =
    'function reading() { return 42; } function other() { return 0; } export { other as reading };';
  const actual = await import('data:text/javascript,' + encodeURIComponent(source));
  expect(actual.reading()).toBe(0);
  fixture({ ...base, 'modules/seat.mjs': source }, (root) => {
    expect(() => readAuthoredCorridor(root)).toThrow(/Unsupported.*export/i);
  });
});
it('rejects local and forwarded export aliases while retaining same-name exports', () => {
  for (const source of [
    'function value() { return 38; } export { value as renamed };',
    "export { value as reading } from './value.mjs';",
    "export { value as 'reading' } from './value.mjs';",
  ])
    fixture({ ...base, 'modules/seat.mjs': source }, (root) => {
      expect(() => readAuthoredCorridor(root)).toThrow(/Unsupported.*export/i);
    });
  fixture(base, (root) => {
    expect(vm.runInNewContext(readAuthoredCorridor(root).source + '\nanswer()')).toBe(42);
  });
});

const executable = (files, run) => fixture({ ...files, 'package.json': '{"type":"module"}' }, run);
const esmAnswer = (root) =>
  spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { answer } from ${JSON.stringify('file://' + join(root, 'corridor.js'))}; console.log(answer());`,
    ],
    { encoding: 'utf8' },
  );
const answerCall = 'export function answer() { return reading(); }';

it('default, namespace and renamed imports cannot silently bind another authored declaration', () => {
  const cases = [
    {
      corridor: `import reading from './modules/a.mjs';\n${answerCall}\n`,
      module: 'function reading() { return 42; }\nexport default function actual() { return 0; }\n',
      answer: '0',
    },
    {
      corridor: `import { actual as reading } from './modules/a.mjs';\n${answerCall}\n`,
      module: 'function reading() { return 42; }\nexport function actual() { return 0; }\n',
      answer: '0',
    },
    {
      corridor:
        "import * as ns from './modules/a.mjs';\nexport function answer() { return ns.actual(); }\n",
      module: 'export function actual() { return 0; }\n',
      answer: '0',
    },
  ];
  for (const { corridor, module, answer } of cases)
    executable({ 'corridor.js': corridor, 'modules/a.mjs': module }, (root) => {
      const real = esmAnswer(root);
      expect(real.status).toBe(0);
      expect(real.stdout.trim()).toBe(answer);
      expect(() => readAuthoredCorridor(root)).toThrow();
    });
});

it('missing and private bindings cannot be admitted by their declaration alone', () => {
  for (const files of [
    { 'modules/b.mjs': 'function reading() { return 42; }\nexport const actual = 0;\n' },
    {
      'modules/b.mjs': "export { reading } from './c.mjs';\n",
      'modules/c.mjs': 'function reading() { return 42; }\n',
    },
    { 'modules/b.mjs': 'const reading = () => 42;\nexport const actual = 0;\n' },
  ])
    executable(
      { 'corridor.js': `import { reading } from './modules/b.mjs';\n${answerCall}\n`, ...files },
      (root) => {
        expect(esmAnswer(root).status).not.toBe(0);
        expect(() => readAuthoredCorridor(root)).toThrow();
      },
    );
});

it('same-name forwarded exports and corridor cycles are validated end to end', () =>
  executable(
    {
      'corridor.js': `import { reading } from './modules/a.mjs';\nconst offset = 2;\nexport { offset };\n${answerCall}\n`,
      'modules/a.mjs': "export { reading } from './b.mjs';\n",
      'modules/b.mjs':
        "import { offset } from '../corridor.js';\nexport function reading() { return 40 + offset; }\n",
    },
    (root) => {
      const real = esmAnswer(root);
      expect(real.status).toBe(0);
      expect(real.stdout.trim()).toBe('42');
      const result = readAuthoredCorridor(root);
      expect(vm.runInNewContext(result.source + '\nanswer()')).toBe(42);
      expect(result.files.map((row) => row.path).sort()).toEqual([
        'corridor.js',
        'modules/a.mjs',
        'modules/b.mjs',
      ]);
    },
  ));

it('intentionally external corridor imports stay external and are not validated as authored seams', () =>
  executable(
    {
      'corridor.js': `import mocked from './external.mjs';\nimport { reading } from './modules/a.mjs';\n${answerCall}\n`,
      'modules/a.mjs': 'export function reading() { return mocked(); }\n',
    },
    (root) => {
      const result = readAuthoredCorridor(root);
      expect(vm.runInNewContext(result.source + '\nanswer()', { mocked: () => 42 })).toBe(42);
    },
  ));

it('star exports are refused, including an ambiguous pair of names', () => {
  const single = {
    'corridor.js':
      "import { value } from './modules/a.mjs';\nexport function answer() { return value(); }\n",
    'modules/a.mjs': "export * from './b.mjs';\n",
    'modules/b.mjs': 'export function value() { return 7; }\n',
  };
  executable(single, (root) => {
    const real = esmAnswer(root);
    expect(real.status).toBe(0);
    expect(real.stdout.trim()).toBe('7');
    expect(() => readAuthoredCorridor(root)).toThrow(/Unsupported.*export/i);
  });
  const ambiguous = {
    ...single,
    'modules/a.mjs': "export * from './b.mjs';\nexport * from './c.mjs';\n",
    'modules/c.mjs': 'export function value() { return 8; }\n',
  };
  executable(ambiguous, (root) => {
    expect(esmAnswer(root).status).not.toBe(0);
    expect(() => readAuthoredCorridor(root)).toThrow(/Unsupported.*export/i);
  });
});

it('rejects hidden root aliases and lost imports without erasing external stubs', () => {
  const app = 'prototypes/corridor';
  const main = "import {score} from './modules/view.mjs';import './modules/answer.mjs';export function answer(){return Number('40')+score()}";
  const use = "import {savedAnswerFor} from './answer.mjs';";
  const call = 'export function score(){return savedAnswerFor()}';
  const voice = "import {createDeviceVoice,REASONS as DEVICE_VOICE_REASONS} from './device-voice.mjs';";
  function check(prefix, view, accept) {
    const files = {
      'corridor.js': prefix + main,
      'modules/view.mjs': view,
      'modules/answer.mjs': 'export function savedAnswerFor(){return 2}',
      'tools/authored-corridor-source.mjs': '// synthetic extractor',
    };
    fixture(Object.fromEntries(Object.entries(files).map(([p,s]) => [join(app,p),s])), root => {
      const read = () => readAuthoredCorridor(join(root, app));
      const verify = () => deriveWordSavedAnswerIdentity(root);
      if (!accept) {
        assert.throws(read);
        assert.throws(verify);
        return;
      }
      const lifted = read();
      assert.equal(vm.runInNewContext(lifted.source + '\nanswer()'), 42);
      assert.equal(createHash('sha256').update(lifted.source).digest('hex'), verify().sourceSha256);
      assert.equal(lifted.files.length, 3);
    });
  }
  check(voice + "import mocked from './external.mjs';", use + call, true);
  // Uncomputed keys and block-scoped locals never claim a sibling's export.
  check('', 'export function score(){const o={savedAnswerFor:0};for(let savedAnswerFor=0;savedAnswerFor<1;savedAnswerFor++)o.savedAnswerFor++;for(const savedAnswerFor of [1])o.savedAnswerFor+=savedAnswerFor;return o.savedAnswerFor}', true);
  for (const prefix of [
    voice.replace('DEVICE_VOICE_REASONS', 'Number'),
    voice.replace('DEVICE_VOICE_REASONS', 'DEVICE_VOICE_REASONS,REASONS as Number'),
    "import {savedAnswerFor as Number} from './%6dodules/answer.mjs';",
    "import './%6dodules/answer.mjs';",
    "import {savedAnswerFor as Number} from './external.mjs';",
    "import {Number} from './external.mjs';",
    "import Number from './external.mjs';",
    "import {savedAnswerFor as fn} from './external.mjs';",
    "import {savedAnswerFor as Number} from '';",
  ]) check(prefix, use + call, false);
  check('', call, false);
  check('', 'export function score(){return ({savedAnswerFor}).savedAnswerFor()}', false);
  check('', 'export function score(){return ({[savedAnswerFor]:2}).x}', false);
  check('', 'export function score(){for(let savedAnswerFor=0;savedAnswerFor<1;savedAnswerFor++){}return savedAnswerFor()}', false);
});

// Compare true ESM with both source readers independently, including failures.
// Every module below is a short synthetic fixture, never supplied by a user.
it('keeps reviewed import bindings local and refuses unproved projections', async () => {
  const sha = text => createHash('sha256').update(text).digest('hex');
  const app = 'prototypes/corridor';
  async function check(files, expected, accept = false) {
    const url = file => {
      const body = files[file].replace(/from '(\.[^']+)'/gu, (_, spec) =>
        "from '" + url(join(file, '..', spec)) + "'");
      return 'data:text/javascript;base64,' + Buffer.from(body).toString('base64');
    };
    if (expected !== undefined) {
      const actual = await import(url('corridor.js'));
      if (expected === TypeError) assert.throws(() => actual.answer(), TypeError);
      else assert.equal(actual.answer(), expected);
    }
    const graph = { ...files, 'tools/authored-corridor-source.mjs': '// synthetic extractor' };
    return fixture(Object.fromEntries(Object.entries(graph).map(([p,s]) => [join(app,p),s])), root => {
      const read = () => readAuthoredCorridor(join(root, app));
      const verify = () => deriveWordSavedAnswerIdentity(root);
      if (!accept) {
        assert.throws(read);
        assert.throws(verify);
        return;
      }
      const a = read(), b = verify();
      assert.equal(vm.runInNewContext(a.source + '\nanswer()'), expected);
      assert.equal(sha(a.source), b.sourceSha256);
      const pins = Object.fromEntries(Object.entries(files).map(([p,s]) => [app+'/'+p,sha(s)]));
      assert.deepEqual(b.moduleHashes, pins);
      assert.deepEqual(Object.fromEntries(a.files.map(f => [app+'/'+f.path,f.sha256])), pins);
      return b.sourceSha256;
    });
  }

  const active = {
    'corridor.js': "import {makeOccurrence as makeSheetOccurrence} from './modules/second-encounter.mjs'; import {copyOriginal as copySheetOriginal} from './modules/encounter-library.mjs'; import {f} from './modules/further-english.mjs'; import {v} from './modules/article-vocabulary-host.mjs'; export function answer(){return typeof exclusions==='undefined' && typeof credit==='undefined' ? makeSheetOccurrence()+copySheetOriginal()+f()+v() : 0;}",
    'modules/second-encounter.mjs': 'const LEVELS=30;export function makeOccurrence(){return LEVELS;}',
    'modules/encounter-library.mjs': 'const LEVELS=3;export function copyOriginal(){return LEVELS;}',
    'modules/article-source.mjs': 'function credit(){return 4} export {credit as articleCredit};',
    'modules/further-english.mjs': "import {articleCredit as credit} from './article-source.mjs'; export function f(){return credit()}",
    'modules/article-vocabulary-host.mjs': "import exclusions from './article-vocabulary-index.mjs'; const x=exclusions[0][1]; export function v(){return x;}",
    'modules/article-vocabulary-index.mjs': 'export default [["book",5,[2,4]]];',
  };
  const changed = row => ({ ...active, 'modules/article-vocabulary-index.mjs': 'export default ' + row + ';' });
  const first = await check(active, 42, true);
  assert.notEqual(await check(changed('[["book",6,[2,4]]]'), 43, true), first);
  for (const row of ['[["book",1,[0,0]]]','[["book",1,[2,1]]]','[["book",1e500,[]]]',
    '[["book",1,[]],["book",2,[]]]','[["book",make(),[]]]','[{"key":1}]','[1];export const x=3']) {
    await check(changed(row));
  }
  const variant = (key, text) => ({ ...active, ['modules/'+key+'.mjs']: text });
  await check(variant('second-encounter', active['modules/second-encounter.mjs'] +
    'export function reset(){makeOccurrence = () => 3;}'), 42);
  await check(variant('further-english', active['modules/further-english.mjs'] +
    'export {credit};'), 42);
  await check(variant('article-vocabulary-host', active['modules/article-vocabulary-host.mjs'] +
    'export {exclusions};'), 42);
  await check(variant('encounter-library',
    "export function copyOriginal(){return typeof makeSheetOccurrence==='undefined'?3:0}"), 42);
  await check({ ...active, 'corridor.js':active['corridor.js'].replace("typeof exclusions", "typeof makeOccurrence") }, 42);
  await check(variant('second-encounter', active['modules/second-encounter.mjs'] + ' const spare=100;'),42,true);
  await check({ 'corridor.js': "import {makeOccurrence as makeSheetOccurrence} from './modules/second-encounter.mjs';export function answer(){return typeof spare==='undefined'?42:0}",
    'modules/second-encounter.mjs':'const spare=1;export function makeOccurrence(){return spare}' },42,true);
  const overlap = {
    'corridor.js':"import {a} from './modules/one.mjs';import {b} from './modules/two.mjs';export function answer(){return typeof mine==='undefined'?42:0}",
    'modules/one.mjs':'export const mine=1;export function a(){return mine}',
    'modules/two.mjs':'const mine=2;export function b(){return mine}',
  };
  await check(overlap,42);
  // The old duplicate-declaration lock survives outside the reviewed graph.
  await check({ ...overlap, 'modules/one.mjs':'const mine=1;export function a(){return mine}' },42);
  const twoOwners = {
    'corridor.js': "import {a} from './modules/learning-level.mjs';import {b} from './modules/second-encounter.mjs';export function answer(){return a()+b()}",
    'modules/learning-level.mjs':'export const LEVELS=40;export function a(){return LEVELS}',
    'modules/second-encounter.mjs':'const LEVELS=2;export function b(){return LEVELS}',
  };
  await check(twoOwners,42,true);
  await check({ ...twoOwners, 'corridor.js':twoOwners['corridor.js'].replace('a()+b()', '((LEVELS)=>LEVELS.value)({value:42})') },42,true);
  await check({ ...twoOwners, 'corridor.js':twoOwners['corridor.js'].replace('a()+b()', "typeof LEVELS==='undefined'?42:0") },42);
  await check({ ...twoOwners, 'modules/second-encounter.mjs':'export const LEVELS=2;export function b(){return LEVELS}' },42);
  await check({ ...twoOwners, 'corridor.js':twoOwners['corridor.js'].replace('second-encounter','unreviewed'),
    'modules/unreviewed.mjs':twoOwners['modules/second-encounter.mjs'] },42);
  await check({ 'corridor.js':'var x=21;var x;export function answer(){return x+x}' },42);
  const seat = "import {v} from './modules/a.mjs';";
  const number = seat+"export function answer(){return Number('40')+v()}";
  const two = { 'modules/n.mjs': 'export function n(){return 2}' };
  await check({ ...two, 'corridor.js': number, 'modules/a.mjs':
    "import {n as Number} from './n.mjs';export function v(){return Number('2')}" }, 42);
  await check({ 'corridor.js': number, 'modules/a.mjs':
    'function n(){return 2} export {n as Number};export function v(){return n()}' }, 42);
  await check({ ...two, 'corridor.js': "import {weight} from './external.mjs';"+seat+
    'export function answer(){return weight()+v()}', 'external.mjs':'export function weight(){return 40}',
    'modules/a.mjs':"import {n as weight} from './n.mjs';export function v(){return weight()}" }, 42);
  await check({ 'corridor.js':seat+"export function answer(){return typeof rows==='undefined'?42:v()}",
    'modules/a.mjs':"import rows from './data.mjs';export function v(){return rows[0]}",
    'modules/data.mjs':'export default [2];' }, 42);
  await check({ 'corridor.js':seat.replace('./modules/', '././modules/')+'export function answer(){return v()}',
    'modules/a.mjs':'export function v(){return 42}' }, 42);
  await check({ 'corridor.js':seat+'export function answer(){v=()=>42;return v()}',
    'modules/a.mjs':'export function v(){return 2}' }, TypeError);

  // A newly scoped importer can still see a flat sibling's private name.
  // Both readers must reject that arrangement, even for a typeof probe.
  const privateName = {
    'corridor.js':"import {makeOccurrence as makeSheetOccurrence} from './modules/second-encounter.mjs';export function answer(){return makeSheetOccurrence()}",
    'modules/second-encounter.mjs':"import {v} from './other.mjs';export function makeOccurrence(){return typeof spare==='undefined'?42:0}",
    'modules/other.mjs':'const spare=1;export function v(){return spare}',
  };
  await check(privateName,42);
  await check({'corridor.js':number,'modules/a.mjs':'function Number(){return 1}export function v(){return 2}'},42);
  await check({ ...privateName, 'modules/second-encounter.mjs':
    "import {v} from './other.mjs';export function makeOccurrence(){const spare=41;return spare+v()}" },42,true);
  await check({ ...privateName, 'corridor.js':
    privateName['corridor.js'].replace('export function answer(){return makeSheetOccurrence()}',
      'const early=makeSheetOccurrence();export function answer(){return early}'),
    'modules/second-encounter.mjs':'export function makeOccurrence(){return 42}',
  },42);
  // The index path cannot silently switch to a callable named export.
  await check({
    'corridor.js':"import {read} from './modules/article-vocabulary-host.mjs';export function answer(){return read()}",
    'modules/article-vocabulary-host.mjs':"import {exclusions} from './article-vocabulary-index.mjs';export function read(){return exclusions()}",
    'modules/article-vocabulary-index.mjs':'export function exclusions(){return 42}',
  },42);
  await check({'corridor.js':seat+'export function answer(){return v()}',
    'modules/a.mjs':"export {v} from './%62.mjs'",
    'modules/%62.mjs':'export function v(){return 0}', 'modules/b.mjs':'export function v(){return 42}'});
  for (const call of ['b()', '(()=>b())()', 'get()', 'get.call(null)', '(()=>b()).call(null)']) await check({
    'corridor.js':"import {a} from './modules/second-encounter.mjs';import {b} from './modules/encounter-library.mjs';export function answer(){return a()+b()}",
    'modules/second-encounter.mjs':"import {b} from './encounter-library.mjs';function get(){return b()}const LEVELS="+call+";export function a(){return LEVELS}",
    'modules/encounter-library.mjs':'const LEVELS=21;export function b(){return LEVELS}',
  },42);
  // Three reviewed initializers in the current graph precede their provider
  // in a root-first traversal. They must still see the original functions.
  await check({
    'corridor.js':"import {articleVocabulary} from './modules/article-vocabulary-host.mjs';import {existing} from './modules/radical-index.mjs';import {other} from './modules/reader-english.mjs';import {labels} from './modules/shape-labels.mjs';import {createRadicalVisits} from './modules/radical-room.mjs';const r=createRadicalVisits();export function answer(){return r+articleVocabulary()}",
    'modules/article-vocabulary-host.mjs':"import {createArticleVocabulary} from './article-vocabulary.mjs';import {calendarPlan} from './calendar-context.mjs';import exclusions from './article-vocabulary-index.mjs';export const articleVocabulary=createArticleVocabulary(calendarPlan,exclusions)",
    'modules/article-vocabulary-index.mjs':'export default [["example",4,[2]]];',
    'modules/radical-index.mjs':'const EMPTY=9;export function existing(){return EMPTY}',
    'modules/reader-english.mjs':'const signature=9;export function other(){return signature}',
    'modules/shape-labels.mjs':'const cached=9;export function labels(){return cached}',
    'modules/article-vocabulary.mjs':'const EMPTY=18;export function createArticleVocabulary(plan,rows){return ()=>plan()+rows[0][1]+EMPTY}',
    'modules/calendar-context.mjs':'const signature=12;export function calendarPlan(){return signature}',
    'modules/radical-room.mjs':'const cached=8;export function createRadicalVisits(){return cached}',
  },42,true);
});
