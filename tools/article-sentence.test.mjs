/* global process */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { articleWordAt } from '../prototypes/corridor/modules/article-words.mjs';
import { sentenceAround } from '../prototypes/corridor/modules/word-guide.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const read = (file) =>
  readFileSync(new URL('../prototypes/corridor/' + file, import.meta.url), 'utf8');
const article = JSON.parse(read('data/articles/wikinews-1403.json'));
article.english = JSON.parse(read('data/articles/en/wikinews-1403.json')).rows;
function declaration(file, name) {
  const text = read(file);
  const start = text.indexOf('function ' + name + '(');
  assert.notEqual(start, -1, name);
  return text.slice(start, text.indexOf('\n}', start) + 2);
}

// Exercise the actual entry, teacher and example code without creating a browser profile.
const source = [
  declaration('modules/word-entry.mjs', 'takenContext'),
  declaration('modules/teacher.mjs', 'teacherSentence'),
  declaration('corridor.js', 'articleEnglish'),
  declaration('corridor.js', 'ownSentenceExample'),
  declaration('modules/dictionary.mjs', 'findExamples'),
  declaration('modules/worlds.mjs', 'wwSentences'),
  'return { takenContext, teacherSentence, ownSentenceExample, findExamples, wwSentences }',
].join('\n');
function desk(p) {
  return Function(
    'D',
    'sentenceAround',
    'learnerSourceLabel',
    'wordStandsAt',
    source,
  )(
    { passages: [p] },
    sentenceAround,
    (page) => page.id,
    (node, page, i) => page.tokens[i].b === node.id,
  );
}
function check(p, i, first, after, scope = 'sent') {
  const { takenContext, teacherSentence } = desk(p);
  const ctx = { p: p.id, i, scope };
  const row = takenContext({ ctx }, (token) => token === p.tokens[i]);
  assert.equal(row.passage, p.id);
  assert.equal(row.start + row.targetOffset, i);
  assert.equal(row.start, first);
  assert.deepEqual(row.tokens, p.tokens.slice(first, after));
  if (scope === 'sent') {
    const quote = teacherSentence({ from: { passage: p.id, index: i } });
    assert.deepEqual([quote.start, quote.end, quote.index], [first, after, i]);
    assert.equal(quote.quote, row.tokens.map((token) => token.s).join(''));
  }
}

test('The second 登録 keeps its sentence without preceding list entries', () => {
  assert.equal(article.tokens[507].s, '登録');
  assert.equal(article.tokens[509].s, '登録');
  check(article, 509, 489, 519);
});
test('The same word later in the paragraph starts after punctuation', () => {
  check(article, 593, 593, 621);
  check(article, 509, 489, 621, 'para');
});
const sample = {
  id: 'short',
  tokens: ['前', '駅', 'と', '駅', '次', '。'].map((s) => ({ s })),
  paras: [1, 4],
};
test('An unpunctuated paragraph ends before the next one begins', () => {
  check(sample, 0, 0, 1);
  check(sample, 3, 1, 4);
  check(sample, 4, 4, 6);
  check(sample, 2, 1, 4, 'para');
});
test('Missing paragraph metadata keeps punctuation and a changed token cannot silently rebind', () => {
  check({ ...sample, paras: null }, 3, 0, 6);
  check({ ...sample, paras: [] }, 3, 0, 6, 'para');
  const ctx = { p: sample.id, i: 3, scope: 'sent' };
  assert.equal(
    desk(sample).takenContext({ ctx }, () => false),
    null,
  );
});
test('The word page and its English point at the same occurrence', () => {
  const from = { passage: article.id, index: 509 };
  const row = desk(article).ownSentenceExample({ id: '登録', from });
  assert.equal(row.start + row.targetOffset, 509);
  assert.equal(row.start, 489);
  assert.deepEqual(row.tokens, article.tokens.slice(489, 519));
  assert.equal(row.en, article.english.find(([a, b]) => a === 489 && b === 519)[2]);
});
test('A closing quote stays on its own line, and a card respects unpunctuated lines', () => {
  const tokens = ['前', '「', '今', '。', '」', '次', '後'].map((s) => ({ s }));
  assert.deepEqual(sentenceAround(tokens, 2, [1, 6]), { start: 1, end: 4 });
  assert.deepEqual(sentenceAround(tokens, 5, [1, 6]), { start: 5, end: 5 });
  assert.deepEqual(sentenceAround(tokens, 2), { start: 0, end: 4 });
});
test('Local dictionary and word web agree even before the example desk loads', () => {
  const target = (t) => t === article.tokens[509];
  const { findExamples, wwSentences } = desk(article);
  const [example] = findExamples('登録', 1, null, target);
  const web = [];
  wwSentences(article, target, 1, web);
  assert.equal(example.start + example.targetOffset, 509);
  for (const row of [example, web[0]]) {
    assert.equal(row.start, 489);
    assert.deepEqual(row.tokens, article.tokens.slice(489, 519));
  }
});

// Upgrade from the punctuation-only release. Keep the old locks independent of the new cutter.
import * as teacher from '../prototypes/corridor/teacher-context.mjs';
import * as quests from '../prototypes/corridor/m4-quest.mjs';
import { sha256 } from '../prototypes/corridor/vendor/shared-study-engine/client/schema/event.mjs';

const registered = { t: 'word', id: '登録', ctx: { p: article.id, i: 509, scope: 'sent' } };
const lock509 = { sig: '38d3b8ab03dd3f45', src: 'a', article: '5cb346e808374ec4', start: 475 };
const place509 = { t: 'word', id: '登録', from: { passage: article.id, index: 509 } };

function afterUpdate(p, entries = null, examples = []) {
  const worlds = 'modules/worlds.mjs';
  const functions = (file, names) => names.map((name) => declaration(file, name)).join('\n');
  const root = { teacherContexts: entries };
  const bindings = {
    D: { passages: [p] },
    S: root,
    learnerSourceLabel: (row) => row.id,
    savedAnswerFor: (item) => ({
      status: 'available',
      reading: item.id === '主催' ? 'しゅさい' : 'とうろく',
    }),
    reviewTokenMatcher: (id, answer) => (t) => t.c && t.b === id && t.r === answer.reading,
    findExamples: () => examples,
    teacherContextModule: teacher,
    teacherContextSelectionSerial: 0,
    keepNavigationReturn() {},
    stopReadAloud() {},
    AI_CHAT_PAGE: 1,
    render() {},
    window: { scrollTo() {} },
    ensureTeacherContextModule: () => teacher,
    teacherContextCanonicalText: teacher.teacherContextCanonicalText,
    sha256,
    TEACHER_ORIGINAL_CATALOGS: new Set(),
    recordEpoch: 1,
    recordWritable: () => true,
    recordReady: () => true,
    tx: (ja) => ja,
    commitStorePatch: (patch) => Object.assign(root, patch(root)),
    articleWordAt,
    KATA_TO_HIRA_OFFSET: 0x30a1 - 0x3041,
  };
  const code = [
    declaration('modules/word-entry.mjs', 'takenContext'),
    declaration('modules/teacher.mjs', 'teacherSentence'),
    declaration('modules/dictionary.mjs', 'tokenReading'),
    declaration('corridor.js', 'kataToHira'),
    'async ' + declaration('corridor.js', 'resolveTeacherSource'),
    functions('corridor.js', [
      'pendingReviewFingerprint',
      'cloneClozeSnapshot',
      'pendingReviewArticleSig',
      'pendingReviewClozeRecord',
      'pendingReviewClozeMatches',
      'pendingReviewClozeCandidates',
      'derivePendingCloze',
    ]),
    'async ' + declaration('corridor.js', 'contextFromTeacherNode'),
    'async ' + declaration('corridor.js', 'sendSentenceToTutor'),
    read(worlds).includes('function keptTutorWord(') ? declaration(worlds, 'keptTutorWord') : '',
    functions(worlds, ['sentenceKept', 'kanjiQuestSentences', 'kanjiQuestSeed', 'kanjiQuestStale']),
    'return { takenContext, pendingReviewClozeRecord, derivePendingCloze, contextFromTeacherNode, sentenceKept: node => sentenceKept(node, sha256, teacherContextCanonicalText), sendSentenceToTutor, kanjiQuestStale, kanjiQuestSeed }',
  ].join('\n');
  return { root, ...Function(...Object.keys(bindings), code)(...Object.values(bindings)) };
}

test('An interrupted article keeps the locked face at 509, never a similar span or reading', () => {
  const restore = (p, lock = lock509) =>
    afterUpdate(p).derivePendingCloze(registered, 'cloze', lock);
  const row = restore(article);
  assert.equal(row?.start, 475);
  assert.equal(row.targetOffset, 34);
  assert.deepEqual(
    row.tokens.map((t) => t.s),
    article.tokens.slice(475, 519).map((t) => t.s),
  );
  assert.equal(restore(article, { ...lock509, start: 489 }), null);
  assert.equal(restore(article, { ...lock509, sig: '0'.repeat(16) }), null);
  for (const [i, patch] of [
    [475, { s: '別' }],
    [509, { r: '別' }],
  ]) {
    const tokens = article.tokens.map((t, n) => (n === i ? { ...t, ...patch } : t));
    assert.equal(restore({ ...article, tokens }), null);
  }
});

test('The old Tutor keeps the exact token once even when two words have the same spelling', async () => {
  const kept = await teacher.createTeacherContext({
    sourceKind: 'bundled-passage',
    sourceId: article.id,
    unit: 'token-index',
    start: 475,
    end: 519,
    index: 509,
    quote: article.tokens
      .slice(475, 519)
      .map((t) => t.s)
      .join(''),
    sourceDigest: await teacher.digestText(JSON.stringify(article.tokens.map((t) => t.s))),
    title: article.title,
    attribution: article.attribution,
    url: article.url || null,
    target: { type: 'word', id: '登録' },
  });
  const root = teacher.selectTeacherContext(null, kept);
  const app = afterUpdate(article, root);
  assert.equal(app.sentenceKept(place509), true);
  const firstOccurrence = { ...place509, from: { passage: article.id, index: 507 } };
  assert.equal(app.sentenceKept(firstOccurrence), true);
  const firstContext = await app.contextFromTeacherNode(firstOccurrence);
  assert.equal(firstContext.index, 507);
  assert.deepEqual([firstContext.start, firstContext.end], [489, 519]);
  assert.ok(
    await app.sendSentenceToTutor(
      firstOccurrence,
      false,
      () => true,
      () => {},
    ),
  );
  assert.deepEqual(app.root.teacherContexts, root);
  assert.equal(app.root.teacherContexts.entries[0].index, 509);
  assert.ok(
    await app.sendSentenceToTutor(
      place509,
      false,
      () => true,
      () => {},
    ),
  );
  assert.deepEqual(app.root.teacherContexts, root);
  const sourceContext = await app.contextFromTeacherNode(place509);
  const explicit = { t: 'word', id: '登録', sourceContext };
  assert.equal(app.sentenceKept(explicit), true);
  assert.ok(
    await app.sendSentenceToTutor(
      explicit,
      false,
      () => true,
      () => {},
    ),
  );
  assert.deepEqual(app.root.teacherContexts, root);
  assert.equal(app.sentenceKept({ ...explicit, from: { passage: article.id, index: 507 } }), false);
  const changed = article.tokens.map((t, i) => (i === 0 ? { ...t, s: '別' } : t));
  assert.equal(afterUpdate({ ...article, tokens: changed }, root).sentenceKept(place509), false);
  const { id, ...legacy } = kept;
  const kanji = await teacher.createTeacherContext({
    ...legacy,
    target: { type: 'kanji', id: '登' },
  });
  assert.notEqual(id, kanji.id);
  const fromKanji = teacher.selectTeacherContext(null, kanji);
  const page = afterUpdate(article, fromKanji);
  const node = { t: 'kanji', id: '登', from: place509.from };
  assert.ok(page.sentenceKept(node));
  const firstKanji = { ...node, from: { passage: article.id, index: 507 } };
  assert.equal(page.sentenceKept(firstKanji), true);
  assert.ok(
    await page.sendSentenceToTutor(
      firstKanji,
      false,
      () => true,
      () => {},
    ),
  );
  assert.deepEqual(page.root.teacherContexts, fromKanji);
  assert.equal(page.root.teacherContexts.entries[0].index, 509);
  assert.ok(
    await page.sendSentenceToTutor(
      node,
      false,
      () => true,
      () => {},
    ),
  );
  assert.deepEqual(page.root.teacherContexts, fromKanji);
  const bad = { ...kept, id: 'teacher-context:' + '0'.repeat(64) };
  assert.equal(afterUpdate(article, { entries: [bad] }).sentenceKept(place509), false);
  assert.equal(app.sentenceKept({ ...explicit, sourceContext: bad }), false);
});

// Both quotations share the sentence mark. Only Discuss selects a word and occurrence.
async function checkTutorSelection(saved, wide, opened, reuseWide = false) {
  const root = afterUpdate(article);
  const current = await root.contextFromTeacherNode(saved);
  const requested = await root.contextFromTeacherNode(opened);
  for (const entry of [current, wide]) {
    const before = teacher.activateTeacherContext(teacher.selectTeacherContext(null, entry), null);
    const app = afterUpdate(article, before);
    const send = (discuss) =>
      app.sendSentenceToTutor(
        opened,
        discuss,
        () => true,
        () => {},
      );
    assert.equal(app.sentenceKept(opened), true);
    assert.ok(await send(false));
    assert.deepEqual(app.root.teacherContexts, before);

    assert.ok(await send(true));
    const { activeRef, entries } = app.root.teacherContexts;
    const selected = entry === wide && reuseWide ? wide : requested;
    if (entry === wide && !reuseWide) assert.notEqual(activeRef, wide.id);
    assert.equal(activeRef, selected.id);
    assert.equal(selected.index, opened.from.index);
    assert.equal(selected.target.id, opened.id);
    assert.deepEqual(entries, selected.id === entry.id ? [entry] : [entry, selected]);
  }
}

test('Keep spans a name and its slip after update while Discuss keeps the selected word', async () => {
  const from = { passage: article.id, index: 388 };
  const page = {
    t: 'word',
    id: 'フレーデフォート・ドーム',
    reading: 'フレーデフォート・ドーム',
    from,
  };
  const slip = { t: 'word', id: 'フレー', from };
  for (const [saved, opened] of [
    [page, slip],
    [slip, page],
  ]) {
    const root = afterUpdate(article);
    const { id, ...content } = await root.contextFromTeacherNode(saved);
    const wide = await teacher.createTeacherContext({
      ...content,
      start: 388,
      end: 475,
      quote: article.tokens
        .slice(388, 475)
        .map((t) => t.s)
        .join(''),
    });
    assert.notEqual(wide.id, id);
    const before = teacher.selectTeacherContext(null, wide);
    const app = afterUpdate(article, before);
    assert.equal(app.sentenceKept(page), true);
    assert.equal(app.sentenceKept(slip), true);
    await checkTutorSelection(saved, wide, { ...page, id: '別' });
    await checkTutorSelection(saved, wide, { ...page, reading: 'ふれー' });
    await checkTutorSelection(saved, wide, { ...slip, reading: page.reading });
    await checkTutorSelection(saved, wide, saved, true);
    const send = (discuss) =>
      app.sendSentenceToTutor(
        opened,
        discuss,
        () => true,
        () => {},
      );
    assert.ok(await send(false));
    assert.deepEqual(app.root.teacherContexts, before);
    assert.ok(await send(true));
    const active = await root.contextFromTeacherNode(opened);
    assert.equal(app.root.teacherContexts.activeRef, active.id);
    assert.equal(active.target.id, opened.id);
    assert.ok(app.root.teacherContexts.entries.some((entry) => entry.id === wide.id));
  }
});

test('Tutor recognizes a name in an older quotation without crossing its paragraph', async () => {
  const root = afterUpdate(article);
  const name = { t: 'word', id: '日本', from: { passage: article.id, index: 409 } };
  const { id, ...content } = await root.contextFromTeacherNode(name);
  const wide = await teacher.createTeacherContext({
    ...content,
    start: 388,
    end: 475,
    quote: article.tokens
      .slice(388, 475)
      .map((t) => t.s)
      .join(''),
  });
  assert.notEqual(wide.id, id);
  const before = teacher.selectTeacherContext(null, wide);
  const app = afterUpdate(article, before);
  assert.equal(app.sentenceKept(name), true);
  await checkTutorSelection(name, wide, { ...name, id: '別' });
  await checkTutorSelection(name, wide, { ...name, reading: 'べつ' });
  await checkTutorSelection(name, wide, { ...name, reading: 'にっぽん' }, true);
  assert.ok(
    await app.sendSentenceToTutor(
      name,
      false,
      () => true,
      () => {},
    ),
  );
  assert.deepEqual(app.root.teacherContexts, before);
});

test('An old Tutor quotation belongs to the sentence containing its saved token', async () => {
  const root = afterUpdate(article);
  const { id, ...content } = await root.contextFromTeacherNode(place509);
  const wide = await teacher.createTeacherContext({
    ...content,
    start: 475,
    end: 519,
    quote: article.tokens
      .slice(475, 519)
      .map((t) => t.s)
      .join(''),
  });
  assert.notEqual(wide.id, id);
  const before = teacher.selectTeacherContext(null, wide);
  const app = afterUpdate(article, before);
  const other = { t: 'word', id: '主催', from: { passage: article.id, index: 494 } };
  const earlier = {
    t: 'word',
    id: article.tokens[475].s,
    from: { passage: article.id, index: 475 },
  };
  const selected = await app.contextFromTeacherNode(other);
  assert.equal(app.sentenceKept(other), true);
  assert.equal(app.sentenceKept({ ...other, sourceContext: selected }), true);
  assert.equal(app.sentenceKept(earlier), false);
  const repeated = { ...place509, from: { passage: article.id, index: 507 } };
  assert.equal(app.sentenceKept(repeated), true);
  const discussion = afterUpdate(article, teacher.selectTeacherContext(null, wide));
  assert.ok(
    await discussion.sendSentenceToTutor(
      repeated,
      true,
      () => true,
      () => {},
    ),
  );
  const contexts = discussion.root.teacherContexts;
  assert.equal(contexts.activeRef, (await app.contextFromTeacherNode(repeated)).id);
  assert.equal(contexts.entries.find((entry) => entry.id === contexts.activeRef).index, 507);
  assert.equal(contexts.entries.find((entry) => entry.id === wide.id).index, 509);
  assert.equal(app.sentenceKept({ ...other, sourceContext: wide }), false);
  assert.ok(
    await app.sendSentenceToTutor(
      other,
      false,
      () => true,
      () => {},
    ),
  );
  assert.deepEqual(app.root.teacherContexts, before);
  assert.ok(
    await app.sendSentenceToTutor(
      other,
      true,
      () => true,
      () => {},
    ),
  );
  assert.equal(app.root.teacherContexts.activeRef, selected.id);
  assert.equal(selected.index, 494);
  assert.equal(selected.target.id, '主催');
  assert.equal(app.root.teacherContexts.entries.length, 2);
  assert.ok(app.root.teacherContexts.entries.some((e) => e.id === wide.id && e.index === 509));
});

test('Tutor keeps a sentence once across words but discusses the word actually pressed', async () => {
  const at = (index) => ({
    t: 'word',
    id: article.tokens[index].b,
    from: { passage: article.id, index },
  });
  const app = afterUpdate(article);
  const send = (index, discuss = false) =>
    app.sendSentenceToTutor(
      at(index),
      discuss,
      () => true,
      () => {},
    );
  assert.ok(await send(593));
  const first = app.root.teacherContexts;
  assert.equal(first.entries[0].target.id, '登録');
  assert.equal(app.sentenceKept(at(597)), true);
  assert.equal(app.sentenceKept(at(509)), false);
  assert.deepEqual(await Promise.all([send(597), send(593)]), [true, true]);
  assert.deepEqual(app.root.teacherContexts, first);
  const selected = await app.contextFromTeacherNode(at(597));
  assert.equal(app.sentenceKept({ ...at(597), sourceContext: selected }), true);
  const inherited = { t: 'kanji', id: '録', sourceContext: first.entries[0] };
  assert.equal(app.sentenceKept(inherited), true);
  assert.ok(
    await app.sendSentenceToTutor(
      inherited,
      false,
      () => true,
      () => {},
    ),
  );
  assert.deepEqual(app.root.teacherContexts, first);
  const { id, ...content } = first.entries[0];
  for (const change of [
    { sourceId: article.id + '-other' },
    { start: content.start - 1 },
    { end: content.end + 1 },
    { quote: content.quote + '。' },
    { sourceDigest: '0'.repeat(64) },
  ]) {
    const entry = await teacher.createTeacherContext({ ...content, ...change });
    assert.notEqual(entry.id, id);
    assert.equal(afterUpdate(article, { entries: [entry] }).sentenceKept(at(597)), false);
  }
  assert.ok(await send(597, true));
  assert.equal(app.root.teacherContexts.activeRef, selected.id);
  assert.equal(selected.index, 597);
  assert.equal(selected.target.id, '保全');
  const active = app.root.teacherContexts;
  assert.ok(await send(593));
  assert.deepEqual(app.root.teacherContexts, active);
});

test('Tutor remembers sentences kept from a name or a joined word', async () => {
  for (const id of ['知床', '知床半島']) {
    const app = afterUpdate(article);
    const node = { t: 'word', id, from: { passage: article.id, index: 269 } };
    assert.ok(
      await app.sendSentenceToTutor(
        node,
        false,
        () => true,
        () => {},
      ),
    );
    assert.equal(app.sentenceKept(node), true);
    assert.equal(app.root.teacherContexts.entries[0].target.id, id);
  }
});

test('A 職業 quest resumes only at its old full quote, occurrence and offset', () => {
  const p = JSON.parse(read('data/articles/mext-b_menu-houdou-mext_01683.json'));
  const quote = p.tokens
    .slice(543, 591)
    .map((t) => t.s)
    .join('');
  const source = {
    source: 'passage',
    passage: p.id,
    quote,
    nth: 0,
    offset: 23,
    surface: '職業',
    word: '職業',
  };
  const app = afterUpdate(p);
  assert.equal(app.kanjiQuestStale(quests.questSeed(source)), false);
  for (const patch of [
    { nth: 1 },
    { offset: 24 },
    { quote: quote + '別' },
    { word: '別' },
    { token: 1 },
  ])
    assert.notEqual(app.kanjiQuestStale(quests.questSeed({ ...source, ...patch })), false);
  const node = { t: 'word', id: '職業', from: { passage: p.id, index: 554 } };
  assert.notEqual(app.kanjiQuestSeed(node, quests).sourceOccurrence.quote, quote);
});

test('An old lock with two possible positions defers to a fresh question, while new picker choices stand', () => {
  const app = afterUpdate(article);
  for (const [from, to] of [
    [507, 509],
    [509, 507],
    [593, 509],
    [509, 593],
  ]) {
    const picked = {
      ...registered,
      ctx: { ...registered.ctx, i: to },
      from: { passage: article.id, index: from },
    };
    const old = app.derivePendingCloze(picked, 'cloze', lock509);
    if (from === 593) assert.equal(old?.start + old?.targetOffset, to);
    else assert.equal(old, null);
    const live = app.takenContext(picked);
    assert.equal(live.start + live.targetOffset, to);
    const next = app.derivePendingCloze(picked, 'cloze', app.pendingReviewClozeRecord(live));
    assert.equal(next.start + next.targetOffset, to);
  }
});

test('A live example can recover a unique answer in an interrupted passage without a capture', () => {
  const item = { t: 'word', id: '主催' };
  const ex = {
    passage: article.id,
    start: 489,
    index: 494,
    targetOffset: 5,
    tokens: article.tokens.slice(489, 519),
  };
  const read = (data, row, entry = item) =>
    afterUpdate(data, null, row ? [row] : []).derivePendingCloze(entry, 'cloze', lock509);
  // The release lock is action-specific via the card key and shared by all targets in the same span.
  const restored = read(article, ex);
  assert.equal(restored?.start, 475);
  assert.equal(restored.targetOffset, 19);
  for (const bad of [
    null,
    { ...ex, index: 495 },
    { ...ex, targetOffset: 6 },
    { ...ex, passage: 'other' },
    { ...ex, bank: true },
  ])
    assert.equal(read(article, bad), null);
  const changed = article.tokens.map((t, i) => (i === 476 ? { ...t, s: '別' } : t));
  assert.equal(read({ ...article, tokens: changed }, ex), null);
  const duplicate = { ...ex, index: 509, targetOffset: 20 };
  assert.equal(read(article, duplicate, { t: 'word', id: '登録' }), null);
});

test('A 職業 quest with two different places under the old and current cuts cannot resume', () => {
  const job = { s: '職業', b: '職業', c: true, r: 'しょくぎょう' };
  const line = [job, { s: 'の' }, { s: '話' }, { s: '。' }];
  const p = { id: 'made', tokens: [{ s: '見出し' }, ...line, ...line], paras: [1] };
  const app = afterUpdate(p);
  const from = (index) => ({ t: 'word', id: job.b, from: { passage: p.id, index } });
  const occurrence = {
    source: 'passage',
    passage: p.id,
    quote: '職業の話。',
    nth: 0,
    offset: 0,
    surface: job.s,
    word: job.b,
  };
  // The same stored occurrence means token 5 before the change, token 1 after it.
  assert.equal(app.kanjiQuestStale(quests.questSeed(occurrence)), 'unverifiable');
  assert.equal(app.kanjiQuestSeed(from(1), quests), null);
  assert.equal(app.kanjiQuestSeed(from(5), quests, true), null);
  const fresh = app.kanjiQuestSeed(from(5), quests);
  assert.deepEqual(fresh, quests.questSeed({ ...occurrence, nth: 1 }));
  assert.equal(app.kanjiQuestStale(fresh), false);
});

test('A changed earlier paragraph can leave only the saved ordinal safe for the same 職業', () => {
  const job = { s: '職業', b: '職業', c: true, r: 'しょくぎょう' };
  const line = [job, { s: 'の' }, { s: '話' }, { s: '。' }];
  const p = { id: 'made', tokens: [...line, ...line], paras: [0, 1] };
  const app = afterUpdate(p);
  const node = { t: 'word', id: job.b, from: { passage: p.id, index: 4 } };
  const seed = quests.questSeed({
    source: 'passage',
    passage: p.id,
    quote: '職業の話。',
    nth: 1,
    offset: 0,
    surface: job.s,
    word: job.b,
  });
  assert.equal(app.kanjiQuestStale(seed), false);
  assert.equal(app.kanjiQuestSeed(node, quests), null);
  assert.deepEqual(app.kanjiQuestSeed(node, quests, true), seed);
  const goals = [];
  let inspections = 0;
  const journey = {
    quest: { module: quests },
    lifecycle: {
      inspect() {
        inspections++;
        return { root: { goals } };
      },
    },
  };
  const door = Function(
    'kanjiQuestFor',
    'kanjiQuestSeed',
    'kanjiQuestStructural',
    'biLabel',
    'M4_COPY',
    'recordEpoch',
    declaration('corridor.js', 'kanjiQuestDoor') + '\nreturn kanjiQuestDoor;',
  )(
    () => journey,
    app.kanjiQuestSeed,
    () => false,
    (tag, cls, name) => ({ name, addEventListener() {} }),
    { 'Q-01': ['start'], 'Q-01r': ['resume'] },
    1,
  );
  const labels = [];
  const sheet = { append: (button) => labels.push(button.name) };
  door(sheet, { ...node, id: '別' }, false);
  assert.equal(inspections, 0, 'an unrelated word cannot inspect the journey');
  door(sheet, node, false);
  assert.deepEqual(labels, [], 'never mint an ambiguous new seed');
  goals.push({ seed, status: 'unfinished' });
  door(sheet, node, false);
  assert.deepEqual(labels, ['resume'], 'the exact older goal is still reachable');
});
