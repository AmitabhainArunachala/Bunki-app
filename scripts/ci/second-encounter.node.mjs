// Pure synthetic Japanese fixtures. No card, profile, database, browser or transport.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  articleOccurrences,
  makeOccurrence,
  nextEncounter,
  resolveOccurrence,
} from '../../prototypes/corridor/modules/second-encounter.mjs';

const tok = (s, r, b = s, c = true) => ({ s, b, r, c });
const ink = (s) => ({ s, c: false });
const stop = ink('。');
const page = (id, tokens, authorLevel = 'N3') => ({ id, tokens, authorLevel });
const river = tok('川', 'かわ');
const word = tok('橋', 'はし');
const source = page('river', [river, ink('の'), word, ink('を渡った'), stop]);
const origin = makeOccurrence(source, 2);
const other = (id, target, level = 'N3') =>
  makeOccurrence(page(id, [target, ink('と'), river, ink('を見る'), stop], level), 0);
const same = other('book', word);
const fork = other('meal', tok('箸', 'はし'));
const event = (kind, at, anchor = origin) => ({ kind, at, anchor });
const seek = (extra = {}) =>
  nextEncounter({ origin, candidates: [same, fork], contrasts: [fork], mode: 'explore', ...extra });

test('identity is sentence occurrence and UTF-16 position, independent of token positions', () => {
  const sea = tok('海', 'うみ');
  const line = [ink('🦀だ。'), sea, ink('と'), sea, stop];
  const a = page('repeat', [...line, ...line, ...line]);
  const at = makeOccurrence(a, 8);
  assert.deepEqual(at, {
    passage: 'repeat',
    quote: '海と海。',
    nth: 1,
    count: 3,
    offset: 2,
    surface: '海',
    word: '海',
    reading: 'うみ',
    index: 8,
    level: 'N3',
  });
  const prior = JSON.parse(JSON.stringify(at));
  const split = [ink('🦀'), ink('だ'), stop, sea, ink('と'), sea, stop];
  const b = page('repeat', [...split, ...split, ...split]);
  assert.equal(resolveOccurrence(b, prior), 12);
  assert.equal(resolveOccurrence(b, { ...prior, index: 5 }), 12);
  assert.equal(resolveOccurrence(page('other', b.tokens), prior), null);
  assert.equal(resolveOccurrence(page('repeat', [...split, ...split]), prior), null);
  assert.equal(
    resolveOccurrence(page('repeat', [...split, ...split, ...split, ...split]), prior),
    null,
  );
  for (const change of [
    { nth: -1 },
    { nth: 3 },
    { nth: '1' },
    { offset: 1 },
    { surface: 'うみ' },
    { word: '湖' },
    { reading: 'かい' },
    { quote: '海へ。' },
  ]) {
    assert.equal(resolveOccurrence(b, { ...prior, ...change }), null);
  }
  const emoji = page('tide', [ink('うわ！🌙'), sea, ink('を'), sea, ink('へ')]);
  assert.equal(makeOccurrence(emoji, 3).offset, '🌙海を'.length);
  assert.equal(makeOccurrence(emoji, 3).quote, '🌙海を海へ');
  assert.equal(resolveOccurrence(emoji, makeOccurrence(emoji, 1)), 1);
});

test('split or changed target and ambiguous pronunciation are withheld', () => {
  const run = tok('運営', 'うんえい');
  const a = page('body', [run, ink('と'), run, ink('をする'), stop]);
  const anchor = makeOccurrence(a, 2);
  assert.equal(resolveOccurrence(a, anchor), 2);
  for (const parts of [
    [tok('運', 'うん'), tok('営', 'えい')],
    [tok('運営', 'べつ')],
    [tok('運営', 'うんえい', '別')],
    [tok('運営', '')],
  ]) {
    assert.equal(
      resolveOccurrence(page('body', [run, ink('と'), ...parts, ink('をする'), stop]), anchor),
      null,
    );
  }
  assert.equal(
    resolveOccurrence(page('body', [run, ink('か'), run, ink('をする'), stop]), anchor),
    null,
  );
});

test('lexical suffixes kept, punctuation and unpronounced kanji excluded, kana normalized', () => {
  const p = page(
    'port',
    [
      tok('街', 'ガイ', '街', false),
      ink('に'),
      tok('街', 'まち'),
      stop,
      tok('チーズ', ''),
      ink('は'),
      tok('生', ''),
      tok('音', 'ON'),
    ],
    'expert',
  );
  const rows = articleOccurrences(p);
  assert.deepEqual(
    rows.map(({ index, reading }) => [index, reading]),
    [
      [0, 'がい'],
      [2, 'まち'],
      [4, 'ちーず'],
    ],
  );
  assert.equal(rows[0].level, null);
  for (const row of rows) {
    assert.deepEqual(makeOccurrence(p, row.index), row);
    assert.equal(resolveOccurrence(p, row), row.index);
  }
  assert.equal(makeOccurrence(p, 3), null);
  assert.equal(makeOccurrence(p, 6), null);
  assert.equal(makeOccurrence(p, 7), null);
});

test('unverified homophones, different readings, stems and same-source echoes stay apart', () => {
  const candidates = [
    fork,
    other('name', tok('橋', 'きょう')),
    other('stem', tok('橋', 'はし', '架ける')),
    other('river', word),
    makeOccurrence({ ...source, id: 'copy' }, 2),
    { ...same, offset: 99 },
  ];
  assert.equal(seek({ candidates, contrasts: [] }), null);
  assert.equal(seek({ candidates, contrasts: [{ ...fork, reading: 'べつ' }] }), null);
  const stem = other('speech', tok('聞い', 'きい', '聞く'));
  const alt = other('reply', tok('聞き', 'きき', '聞く'));
  assert.equal(seek({ origin: stem, candidates: [alt] }), null);
  const heard = makeOccurrence(
    page('news', [ink('昨日'), tok('聞い', 'キイ', '聞く'), ink('た'), stop]),
    1,
  );
  assert.equal(seek({ origin: stem, candidates: [heard] }).relation, 'repeat');
  assert.equal(seek({ candidates: [{ ...same, index: 3 }] }).relation, 'repeat');
});

test('access is deliberate, no candidate or history inspection on tests', () => {
  for (const mode of [undefined, null, false, 'test', 'attempt', 'preview', '', 'after-reveal']) {
    const q = {
      mode,
      get candidates() {
        throw Error('candidate reached');
      },
      get history() {
        throw Error('history reached');
      },
    };
    assert.equal(nextEncounter(q), null);
  }
  assert.deepEqual(seek(), {
    target: same,
    relation: 'repeat',
    evidence: { origin: null, target: null },
  });
  assert.deepEqual(seek({ mode: 'after-attempt' }), seek());
  assert.equal(seek({ candidates: [fork] }).relation, 'contrast');
});

test('confusion, intentional keeping, encounter and verified recall remain distinct', () => {
  for (const kind of ['seen', 'kept', 'confused', 'recalled']) {
    const { target, relation, evidence } = seek({ history: [event(kind, 1)] });
    assert.deepEqual(evidence, { origin: kind, target: null });
    assert.deepEqual(target, kind === 'confused' ? fork : same);
    assert.equal(relation, kind === 'confused' ? 'contrast' : 'repeat');
  }
  const conflict = [event('seen', 9), event('kept', 8), event('confused', 7), event('recalled', 3)];
  const held = seek({ history: conflict });
  assert.equal(held.evidence.origin, 'confused');
  assert.deepEqual(held, seek({ history: [...conflict].reverse(), candidates: [fork, same] }));
  assert.equal(seek({ history: [...conflict, event('recalled', 10)] }).evidence.origin, 'recalled');
  assert.equal(seek({ history: [event('recalled', 7), ...conflict] }).evidence.origin, 'confused');
  assert.equal(seek({ history: [event('seen', 4), event('kept', 3)] }).evidence.origin, 'kept');
  assert.deepEqual(
    seek({
      history: [
        event('recalled', 2, { ...origin, reading: 'きょう' }),
        event('grade', 3),
        event('recalled', NaN),
        event('recalled', -3),
        null,
      ],
    }),
    seek(),
  );
});

test('a new sentence is preferred; the same input and evidence always choose the same passage', () => {
  const early = other('a', word, 'N4');
  const late = other('z', word, 'N4');
  const hard = other('essay', word, 'N1');
  const repeated = [event('seen', 5, { ...early, index: 193 })];
  const first = seek({ candidates: [hard, late, early], level: 'N4' });
  assert.deepEqual(first.target, early);
  assert.deepEqual(
    seek({ candidates: [early, hard, late], level: 'N4', history: repeated }).target,
    late,
  );
  assert.equal(seek({ candidates: [early], history: repeated }).evidence.target, 'seen');
  assert.deepEqual(seek({ candidates: [early, hard], level: 'N1' }).target, hard);
  assert.deepEqual(
    seek({ candidates: [early, hard], level: 'N4', history: repeated }).target,
    early,
  );
  assert.deepEqual(
    seek({ candidates: [early, hard], level: 'N4', history: [event('recalled', 22, early)] })
      .evidence.target,
    'recalled',
  );
  assert.deepEqual(
    seek({ candidates: [same, fork], history: [event('kept', 4, same)] }).target,
    fork,
  );
});

test('malformed and absent data is inert, inputs remain identical, no record comes through', () => {
  for (const absent of [
    null,
    undefined,
    {},
    page('p', [null]),
    page('p', new Array(1)),
    page('', [river]),
    page('p', [{ s: 7 }]),
  ]) {
    assert.deepEqual(articleOccurrences(absent), []);
    assert.equal(makeOccurrence(absent, 0), null);
    assert.equal(resolveOccurrence(absent, origin), null);
  }
  assert.equal(nextEncounter(null), null);
  assert.equal(seek({ origin: null }), null);
  assert.equal(seek({ candidates: null }), null);
  assert.equal(seek({ candidates: [null, {}, false] }), null);
  for (const index of [0.5, null, NaN, -1, '2', 999])
    assert.equal(makeOccurrence(source, index), null);
  const tagged = { ...same, privateNote: 'synthetic-only', grade: 4 };
  const q = { mode: 'explore', origin, candidates: [tagged], history: [event('kept', 4)] };
  const before = structuredClone(q);
  const chosen = nextEncounter(q);
  assert.deepEqual(q, before);
  assert.deepEqual(chosen, {
    target: same,
    relation: 'repeat',
    evidence: { origin: 'kept', target: null },
  });
  assert.notEqual(chosen.target, tagged);
});

test('punctuation inside balanced Japanese dialogue remains with the speaker', () => {
  const line = [
    ink('朝だ。姉に「あの『'),
    word,
    ink('？』って知ってる？」と聞かれた。次は'),
    word,
    ink('。'),
  ];
  const first = makeOccurrence(page('talk', line), 1);
  const next = makeOccurrence(page('talk', line), 3);
  assert.equal(first.quote, '姉に「あの『橋？』って知ってる？」と聞かれた。');
  assert.equal(first.offset, '姉に「あの『'.length);
  assert.equal(next.quote, '次は橋。');
  const moved = [
    ink('朝だ。'),
    ink('姉に「あの『'),
    word,
    ink('？'),
    ink('』って知ってる？」と聞かれた。次は'),
    word,
    stop,
  ];
  assert.equal(resolveOccurrence(page('talk', moved), first), 2);
  assert.equal(resolveOccurrence(page('talk', moved), next), 5);
  const again = makeOccurrence(page('twice', [...line, ...line]), 6);
  assert.equal(again.count, 2);
  assert.equal(again.nth, 1);
  const unmatched = page('unfinished', [ink('「話は途切れた。近くの'), word, stop]);
  assert.equal(makeOccurrence(unmatched, 1).quote, '近くの橋。');
});

test('malformed target shapes cannot supply an invitation, contrast or evidence', () => {
  for (const change of [
    { quote: same.quote + '続く。' },
    { level: 'N0' },
    { index: -1 },
    { index: Number.MAX_SAFE_INTEGER + 1 },
    { index: '0' },
    { level: {} },
    { offset: 0.2 },
    { reading: 'ハシ' },
  ]) {
    const candidate = { ...same, ...change };
    assert.equal(seek({ candidates: [candidate] }), null);
    assert.equal(seek({ origin: { ...origin, ...change } }), null);
    assert.equal(seek({ contrasts: [{ ...fork, ...change }], candidates: [fork] }), null);
    assert.deepEqual(seek({ history: [event('recalled', 3, { ...origin, ...change })] }), seek());
  }
  const duplicate = { ...same, quote: '橋。もう一つ。' };
  assert.equal(seek({ candidates: [duplicate] }), null);
  for (const token of [
    tok('橋。', 'はし'),
    tok('カレー', 'ー'),
    tok('川', 'kawa'),
    tok('カレー', ' '),
    tok('川', 'かわ', '*'),
  ]) {
    assert.equal(other('bad', token), null);
  }
  assert.equal(other('milk', tok('ﾐﾙｸ', '')).reading, 'みるく');
  assert.equal(other('book', tok('本棚', 'ﾎﾝﾀﾞﾅ')).reading, 'ほんだな');
  assert.equal(other('book', tok('本棚', 'ほんだな')).reading, 'ほんだな');
});

test('unscored text outranks out-of-reach text, valid stale hints carry the same evidence', () => {
  const unknown = other('u', word, null);
  const hard = other('h', word, 'N1');
  assert.equal(unknown.level, null);
  assert.deepEqual(seek({ candidates: [hard, unknown] }).target, unknown);
  const evidence = event('confused', 0, { ...origin, index: 100, level: 'N2' });
  assert.equal(seek({ history: [evidence] }).relation, 'contrast');
  assert.equal(seek({ history: [event('recalled', '3')] }).evidence.origin, null);
  const book = other('b', word);
  const first = other('B', word);
  for (const candidates of [
    [book, first],
    [first, book],
  ])
    assert.deepEqual(seek({ candidates }).target, first);
});
