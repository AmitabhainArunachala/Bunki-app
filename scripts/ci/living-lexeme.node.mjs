import vm from 'node:vm';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { corridorDeclarations } from '../../tools/corridor-declarations.mjs';
import * as lw from '../../prototypes/corridor/living-world/lw-data.mjs';
import { learnerGlosses } from '../../prototypes/corridor/modules/word-guide.mjs';
import { bindTarget } from '../../prototypes/corridor/vendor/shared-study-engine/client/vendor/srs-core.mjs';

const extra = ['livingKanjiDoors', 'livingWordDoors', 'livingWordChoices', 'selectedLivingWord'];
const hostSource = corridorDeclarations(
  'corridor.js',
  [
    'srsKey',
    'plainRecord',
    'nonEmptyString',
    'nonBlankMeanings',
    'wordSelection',
    'savedAnswerFor',
    'wordAnswerIdentity',
    'sameWordIdentity',
    'wordStudied',
    'wordCardIdentity',
    'wordNodeIdentity',
    'entryKanaIndex',
    'KANA_VOWEL_ROWS',
    'kanaReadingKey',
    'READER_KANA',
    'wordCapturePlan',
    'hookCardFacts',
    'FLAGSHIP_LIVING',
    'livingWorldHost',
    'lensDoor',
    'wordPracticeDoors',
    ...extra,
  ],
  extra,
);
const cueSource =
  corridorDeclarations('modules/word-entry.mjs', ['entryCueReading']) +
  corridorDeclarations('modules/worlds.mjs', ['livingWords']) +
  corridorDeclarations('modules/learner.mjs', [
    'listedLevelNumber',
    'levelDistance',
    'nearLevelFirst',
  ]);

function fixture() {
  const D = {
    dict: {
      空: { r: 'から', m: ['emptiness'] },
      開く: { r: 'ひらく', m: ['to open'] },
      上手: { r: 'じょうず', m: ['skillful'] },
      清水: { r: 'しみず', m: ['clear water'] },
    },
    words: { 空: { r: 'そら', g: 'sky' } },
    kanji: {
      清: { on: ['セイ'], kun: ['きよ.い'], rad: 85, m: 'Clear' },
      空: { on: ['クウ'], kun: ['そら', 'あ.く'], rad: 116, m: 'Sky' },
      開: { on: ['カイ'], kun: ['ひら.く', 'あ.く'], rad: 169, m: 'Open' },
      上: { on: ['ジョウ'], kun: ['うえ'], rad: 1, m: 'Above' },
    },
    radInfo: { 116: { c: '穴' }, 169: { c: '門' }, 1: { c: '一' } },
  };
  const S = { deepWords: {}, taken: [], srs: {} };
  const kept = [];
  const injected = {
    D,
    S,
    learnerGlosses,
    learnerLevel: () => null,
    kanjiReferenceRows: () => null,
    radicalInKanji: () => null,
    beginnerWords: () => [],
    livingWordFor: new Map(),
    recordEpoch: 7,
    window: {},
    owns: Object.hasOwn,
    tx: (_ja, en) => en,
    kataToHira: (s) =>
      String(s).replace(/[ァ-ヶ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 96)),
    dictionaryRowBySeq: () => null,
    lookup: (id) => D.dict[id],
    el: (tag, cls, text) => ({
      tag,
      cls,
      text,
      children: [],
      attributes: {},
      classList: { add() {} },
      dataset: {},
      setAttribute(name, value) {
        this.attributes[name] = value;
      },
      append(...children) {
        this.children.push(...children);
      },
    }),
    keepWord: async (node, label) => {
      kept.push({ node, label });
      return { status: 'created' };
    },
  };
  const api = vm.runInNewContext(
    [
      hostSource,
      cueSource,
      '({ lensDoor, wordPracticeDoors, host:livingWorldHost(), choice:el=>typeof livingWordDoors !== "undefined" && livingWordDoors.get(el), hookCardFacts, wordCapturePlan })',
    ].join('\n'),
    injected,
  );
  function open(id, record, explicit = {}, label = id) {
    const button = api.lensDoor(label, { t: 'word', id, ...explicit }, record);
    const word = api.choice(button);
    const lesson = word
      ? lw.resolveSheetWord(label, word, api.host)
      : lw.resolveLivingEntry(label, api.host);
    return { button, word, lesson };
  }
  return { ...api, open, S, D, kept, injected };
}
function record(id, seq, reading, meaning) {
  return {
    taken: [{ t: 'word', id, ...(seq ? { entrySeq: seq, cueReading: reading } : {}) }],
    deepWords: seq ? { [id]: { seq, r: reading, m: [meaning] } } : {},
    srs: {},
  };
}
describe('Living World via a resolved native word', () => {
  it('opens each printed verb with its own accepted reading, target and enrolment', async () => {
    const f = fixture();
    const id = '回る、回す',
      group = { r: 'まわる、まわす', m: ['to turn'] };
    Object.assign(f.D.dict, {
      [id]: group,
      回る: { r: 'まわる', m: ['turn'] },
      回す: { r: 'まわす', m: ['turn something'] },
    });
    f.D.kanji.回 = { on: ['カイ'], kun: ['まわ.る'], rad: 31, m: 'turn' };
    const node = Object.freeze({ t: 'word', id, from: { passage: 'other', index: 9 } });
    const caption = { word: '回る・回す', reading: 'まわる・まわす' };
    const buttons = f.wordPracticeDoors(id, node, group, caption, ['回']);
    assert.equal(buttons.length, 2);
    for (const [i, term] of ['回る', '回す'].entries()) {
      const button = buttons[i],
        word = f.choice(button),
        reading = f.D.dict[term].r;
      assert.equal(word.term, term);
      assert.equal(word.id, term);
      assert.equal(word.reading, reading);
      assert.equal(button.dataset.livingWorld, term);
      assert.equal(button.children[2].text, 'Explore ' + term);
      const item = lw.resolveSheetWord(term, word, f.host);
      assert.deepEqual(structuredClone(lw.acceptedReadings(item)), [reading]);
      assert.deepEqual(structuredClone(lw.cardIdentity(item)), { kind: 'word', id: term });
      assert.equal(await f.host.enrollItem('word', id, term, reading, word), false);
      assert.equal(await f.host.enrollItem('word', term, term, reading, word), true);
      assert.equal(f.kept[i].node.id, term);
      assert.equal(f.kept[i].node.reading, reading);
      assert.equal(f.kept[i].node.from, undefined);
    }
    f.D.dict.回る.r = 'めぐる';
    const only = f.wordPracticeDoors(id, node, group, caption, ['回']);
    assert.equal(only.length, 1);
    assert.equal(f.choice(only[0]).id, '回す');
  });
  it('keeps the same definition for both uncle spellings without rewriting a saved or numbered answer', () => {
    const f = fixture();
    Object.assign(f.D.kanji, {
      伯: { on: ['ハク'], kun: [], m: 'uncle' },
      叔: { on: ['シュク'], kun: [], m: 'uncle' },
    });
    for (const [id, order] of [
      ['伯父さん', 'older'],
      ['叔父さん', 'younger'],
    ]) {
      const core = (f.D.dict[id] = { r: 'おじさん', m: ['(hon.) middle-aged gentleman', 'uncle'] });
      const live = f.open(id, { head: id, ...core });
      f.D.kanjiWords = { [id[0]]: [id] };
      const standAlone = f.host.getWord(id);
      assert.ok(standAlone.meaning.startsWith(live.word.meaning), standAlone.meaning);
      assert.equal(f.host.findWords(id[0])[0].meaning, live.word.meaning);
      assert.equal(standAlone.reading, core.r);
      assert.equal(live.word.meaning, "a parent's " + order + ' brother (uncle)');
      assert.equal(live.lesson.meaning, live.word.meaning);
      assert.equal(f.open(id, { head: id, ...core, m: [...core.m] }).word.meaning, core.m[0]);
      assert.equal(
        f.open(id, { head: id, ...core, seq: '77' }, { seq: '77' }).word.meaning,
        core.m[0],
      );
      assert.equal(f.open(id, core, { reading: 'べつ' }).word.meaning, '');
      assert.equal(core.m[0], '(hon.) middle-aged gentleman');
    }
  });
  it('a bound suffix leads only to an explicitly named character and never a fabricated word', () => {
    const f = fixture();
    const node = { t: 'word', id: '～空' };
    const [door] = f.wordPracticeDoors(node.id, node, { r: '～くう' }, null, ['空']);
    assert.equal(door.dataset.livingWorld, '空');
    assert.equal(door.children[2].text, 'Kanji 空');
    assert.deepEqual({ ...f.choice(door) }, { kind: 'kanji', term: '空', epoch: 7 });
    assert(Object.isFrozen(f.choice(door)));
    assert.equal(
      f.wordPracticeDoors('～時間目', { t: 'word', id: '～時間目' }, { r: '～じかんめ' }, null, [
        '時',
        '間',
        '目',
      ]).length,
      0,
    );
    const raw = { id: '空', t: 'word', seq: '117', reading: 'そら' };
    const [ordinary] = f.wordPracticeDoors(
      raw.id,
      raw,
      { r: 'そら', m: ['sky'], seq: '117' },
      null,
      ['空'],
    );
    assert.equal(f.choice(ordinary).seq, '117');
  });
  it('distinguishes the word 空 from a character visit and preserves its chosen sense', () => {
    const f = fixture();
    const { word, lesson, button } = f.open(
      '空',
      { head: '空', r: 'そら', m: ['sky'], seq: 117 },
      { seq: '117', reading: 'そら' },
    );
    for (const [key, value] of Object.entries({
      term: '空',
      reading: 'そら',
      meaning: 'sky',
      kind: 'word',
    }))
      assert.deepEqual(lesson[key], value, key);
    assert.deepEqual(structuredClone(lw.acceptedReadings(lesson)), ['そら']);
    assert.deepEqual(structuredClone(lw.cardIdentity(lesson)), { kind: 'word', id: '空' });
    assert.deepEqual(structuredClone(lw.cardIdentity(lw.resolveLivingEntry('空', f.host))), {
      kind: 'kanji',
      id: '空',
    });
    assert.equal(word.seq, '117');
    assert.equal(button.children[0].attributes['aria-hidden'], 'true');
    assert.equal(button.children[2].text, 'Parts and practice');
    assert.doesNotMatch(JSON.stringify(button.dataset), /そら|117|sky/);
    assert.equal(lw.resolveSheetWord('開く', word, f.host), null);
  });
  it('never substitutes the spelling-only record or a single-character flagship word', () => {
    const f = fixture();
    const a = f.open(
      '開く',
      { r: 'あく', m: ['become open'], seq: '71' },
      { seq: '71', reading: 'あく' },
    );
    assert.deepEqual(structuredClone(lw.acceptedReadings(a.lesson)), ['あく']);
    assert.equal(a.lesson.wordSpec.meaning, 'become open');
    const k = f.open('清', { r: 'せい', m: ['clear'], seq: '90' }, { seq: '90' });
    assert.equal(k.lesson.term, '清');
    assert.equal(k.lesson.hasScene, false);
    assert.deepEqual(structuredClone(lw.cardIdentity(k.lesson)), { kind: 'word', id: '清' });
    assert.equal(lw.resolveLivingEntry('清', f.host).term, '清水');
    assert.ok(lw.acceptedReadings(lw.resolveLivingEntry('清', f.host)).includes('きよみず'));
    const exact = f.open('清水', f.D.dict.清水);
    assert.equal(exact.lesson.hasScene, true);
    assert.deepEqual(structuredClone(lw.acceptedReadings(exact.lesson)), ['しみず']);
  });
  it('uses Look when the native reading is missing, ambiguous, or conflicts with the selected row', () => {
    const f = fixture();
    for (const [rec, node] of [
      [{ m: ['sky'] }, {}],
      [{ r: 'そら; から' }, {}],
      [{ r: 'から' }, { reading: 'そら' }],
      [{ r: 'そら', seq: '1' }, { seq: '2' }],
    ]) {
      const x = f.open('空', rec, node);
      assert.deepEqual(structuredClone(lw.acceptedReadings(x.lesson)), []);
      assert.equal(x.lesson.wordSpec.reading, '');
    }
  });
  it('uses the saved answer and refuses another dictionary entry even for identical kana', () => {
    const f = fixture();
    const { word } = f.open('上手', { r: 'うわて', m: ['upper hand'], seq: '32' }, { seq: '32' });
    const item = { kind: 'word', term: '上手', reading: 'うわて', seq: '32' };
    const bind = (latest, choice = word, attempt = item) =>
      bindTarget(attempt, null, f.hookCardFacts(latest, attempt, 'word:上手', choice));
    assert.deepEqual(structuredClone(bind(record('上手', '32', 'うわて', 'upper hand'))), {
      key: 'word:上手',
      eligible: true,
    });
    assert.deepEqual(structuredClone(bind(record('上手', '33', 'うわて', 'another sense'))), {
      refuse: 'target-mismatch',
    });
    assert.deepEqual(structuredClone(bind(record('上手', '32', 'かみて', 'upper reaches'))), {
      refuse: 'target-mismatch',
    });
    assert.deepEqual(structuredClone(bind(record('上手', null))), { refuse: 'target-mismatch' });
    const suspended = {
      ...record('上手', '32', 'うわて', 'upper hand'),
      suspended: { 'word:上手': true },
    };
    assert.deepEqual(structuredClone(bind(suspended)), { key: 'word:上手', eligible: false });
    assert.deepEqual(
      structuredClone(bind(record('上手', '32', 'うわて', 'upper hand'), { ...word })),
      { refuse: 'target-mismatch' },
    );
    const core = f.open('上手', f.D.dict.上手).word;
    const plain = { kind: 'word', term: '上手', reading: 'じょうず' };
    assert.deepEqual(structuredClone(bind(record('上手', null), core, plain)), {
      key: 'word:上手',
      eligible: true,
    });
    assert.deepEqual(
      structuredClone(bind(record('上手', '32', 'じょうず', 'other entry'), core, plain)),
      { refuse: 'target-mismatch' },
    );
    // Existing callers outside this route retain their original contract.
    for (const [key, value] of Object.entries({ reading: 'じょうず', sameEntry: true }))
      assert.deepEqual(f.hookCardFacts(record('上手', null), plain, 'word:上手')[key], value, key);
  });
  it('keeps the original card ID and selected spelling through an alias and rejects stale Add', async () => {
    const f = fixture();
    const alias = f.open(
      'あく',
      { head: '開く', r: 'あく', m: ['open by itself'], seq: '7' },
      { seq: '7' },
      '開く',
    );
    assert.equal(alias.lesson.term, '開く');
    assert.deepEqual(structuredClone(lw.cardIdentity(alias.lesson)), { kind: 'word', id: 'あく' });
    assert.equal(await f.host.enrollItem('word', 'あく', '開く', 'あく', alias.word), true);
    for (const [key, value] of Object.entries({
      id: 'あく',
      seq: '7',
      matchedHead: '開く',
      matchedGloss: 'open by itself',
      reading: 'あく',
    }))
      assert.deepEqual(f.kept[0].node[key], value, key);
    f.injected.recordEpoch++;
    assert.equal(await f.host.enrollItem('word', 'あく', '開く', 'あく', alias.word), false);
    assert.equal(f.kept.length, 1);
  });
  it('rejects a changed identity before capture dedupe or signing a new snapshot', () => {
    const f = fixture();
    const selected = f.open('空', f.D.dict.空).word;
    const node = {
      t: 'word',
      id: '空',
      reading: 'から',
      livingIdentity: selected.identity,
      livingEpoch: 7,
    };
    assert.equal(f.wordCapturePlan(f.S, node).entrySeq, null);
    assert.throws(
      () => f.wordCapturePlan(f.S, { ...node, livingEpoch: 6 }),
      /word-identity-conflict/,
    );
    assert.throws(
      () =>
        f.wordCapturePlan(f.S, {
          ...node,
          livingIdentity: { kind: 'seq', seq: '9', reading: 'から' },
        }),
      /word-identity-conflict/,
    );
  });
});
