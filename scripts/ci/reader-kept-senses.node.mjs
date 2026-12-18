// node --test scripts/ci/reader-kept-senses.node.mjs
// Use bundled articles and dictionary rows with real Reader navigation, capture and review.
// Only the transport, document plumbing and disposable record are synthetic.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import { CORRIDOR, corridorDeclarations } from '../../tools/corridor-declarations.mjs';
import { owns } from '../../prototypes/corridor/modules/host.mjs';
import { occurrenceSentence } from '../../prototypes/corridor/modules/second-encounter.mjs';
import { planSafeClozePrompt } from '../../prototypes/corridor/modules/cloze-annotation-guard.mjs';
import { discoveryArticle } from '../../prototypes/corridor/modules/word-examples.mjs';
import { articleVocabulary } from '../../prototypes/corridor/modules/article-vocabulary-host.mjs';
import { READER_SENSE_OFFSETS } from '../../prototypes/corridor/modules/reader-sense-boundaries.mjs';
import { wordVoiceRequest } from '../../prototypes/corridor/modules/voice-layer.mjs';

const json = name => JSON.parse(readFileSync(new URL('data/' + name + '.json', CORRIDOR), 'utf8'));
const lift = (file, names) => corridorDeclarations(file, names.split(/\s+/));
const compile = compileFunction([
  "'use strict';",
  lift('corridor.js', `nonEmptyString SOUND_PLAIN SOUND_VOICED GLOSS_MESSY GLOSS_LEAD LEMMA_NIDAN LEMMA_ONBIN GODAN_ROW
    GODAN_TE TE_FORM_NOTE senseLed senseCounting NODE_KIND srsKey nonBlankMeanings KATA_TO_HIRA_OFFSET
    KANA_VOWEL_ROWS READER_KANA TE_FORM_AUXILIARY TOKEN_CONTEXT SENSE_NUMBER SENSE_NUMBER_WORD
    SENSE_WEEKDAY SENSE_CLASS LOOKUP_HELPER_POS SENSE_LATE senseNumberBefore senseWeekdayBracket
    senseGlosses SENSE_MUST_NOT SENSE_MUST_END SENSE_BY_ANCHOR SENSE_GAVE_UP SENSE_LATER SENSE_WAIT_MS
    readerTokenDoors readerTokenPainters readingSlipSerial READING_WAIT_MS keepInFlight capturePending
    japaneseLookupMini senseSidecarPromise ensureSenseSidecar readerReviewSense readerSavedSuffix cloneClozeSnapshot
    assertWordAnswerPresented readerKeptSenses readerCaptureHeld keepWord commitCapture openJapaneseLookup wireLookupToken sentenceCaptureWord
    wireTokenGestures wordSelection explicitWordSnapshot entryKanaIndex readerSummaryFor
    dictionaryReadingSummaries dictionaryRowBySeq readerReadingFits plainRecord wordStudied
    PRODUCER_DECLINED declineWrite trayItemPending wordContextFit renderContextPicker
    wordCapturePlan captureStorePatch savedAnswerFor sameWordIdentity wordCardIdentity wordNodeIdentity
    kataToHira kanaReadingKey normalizeMatchReading markSenseContext markTeFormAuxiliaries`),
  lift('modules/dictionary.mjs', `READER_COMPOUND_POS readerRenderedTokens readerCompoundEnd readerJoinedToken glossaryCrossRefPlan
    ensureSense relationTarget relationReadingQualifier dictionaryRelationRoute senseWithin lemmaTakesForm
    conjugations lemmaReading narrowLemmaEntries alternateLemmaDoor teFormSenseGlosses dictionaryCoreMatch
    dictionaryRowsFor dictionaryDetailRowsFor exampleSenseKey normalizeGloss teFormRecord
    senseNameHeldText senseRecord readerLookupAnswer japaneseLookupEntryRecord japaneseLookupRecord
    soundChangeDoor soundChangeReadings kanjiReadingsOf dictionaryReadingSupportsForm dictionarySummaryFor
    dictionaryGlossSummary dictionaryRowsForForm dictionaryRowsReadAs dictionaryAnsweredForm senseMustRun
    senseExpression sidecarSense senseNegation senseIsQuick dictionaryShardNumber dictionaryShardId lookup
    readingToken readingTokenEntry tokenReading kanaIru teFormAnswer readingForm readingAsksIndex
    senseNeighbours senseSpelledReading senseChoice senseDoor reviewTokenMatcher exampleIdentity
    exampleOwnRows exampleKanji`),
  lift('modules/voice.mjs', 'recordPickerSurface'),
  lift('modules/capture.mjs', `readerQuickRecord`),
  lift('modules/library.mjs', `readerEntryNode`),
  lift('modules/word-entry.mjs', `wordPresentationKey entryCueReading keptState takenContext wordCaptureState wordSaveFacts`),
  lift('modules/study-host.mjs', `presentReviewAnswer learnerSourceLabel reviewCardBack`),
  `const personalHost = null, recordEpoch = 1, recordWritable = () => true;
  const commitStorePatch = async write => { Object.assign(S, write(S)); return true; };
  const recordFailure = code => { throw new Error(code); };
  const document = {activeElement:null}, window = {}, noop = () => {};
  const tx = (_ja, en) => en, withEn = line => line;
  const el = (tag, cls, textContent = '') => ({
    tag, cls, textContent, isConnected: true, dataset: {}, children: [],
    append(...parts) { this.children.push(...parts); },
    setAttribute(key, value) { this[key] = value; },
    addEventListener(key, listener) { this[key] = listener; },
    querySelectorAll(type) { return this.children.filter(kid => kid.tag === type); }
  });
  const biLabel = (tag, cls, _ja, en) => el(tag, cls, en);
  const syncChromeKeep = noop, setReaderTake = noop, removeMini = noop, readyTokenReading = noop;
  const wireReaderWordMenu = noop, readerWordNote = noop, readerSentenceRow = noop, senseLater = noop;
  const ensureDictionaryRowsForForm = async () => {}, ensureDictionaryShard = async () => {};
  const activateWordLadder = (_, opts) => opts.openStage(), displayPairs = t => [{ t: t.s }];
  const go = node => { D.route = node; }, slipHeadword = noop, boxLeadGloss = row => row.m[0];
  const showMini = (_, token, dive, opts) => ({
    ...opts, addEventListener: noop, facts: () => wordSaveFacts(token, opts)
  });
  for (const p of D.passages) {
    markTeFormAuxiliaries(p.tokens);
    markSenseContext(p.tokens, p.id);
  }
  return { renderContextPicker, ensureSenseSidecar, wireLookupToken, wireTokenGestures, readerEntryNode, readerRenderedTokens,
    glossaryCrossRefPlan, tokenReading, dictionaryShardId, explicitWordSnapshot, keepWord, savedAnswerFor,
    reviewCardBack, dictionaryRelationRoute, readerReviewSense, readerSavedSuffix, reviewTokenMatcher, takenContext,
    cloneClozeSnapshot, presentReviewAnswer, assertWordAnswerPresented, captureStorePatch, sentenceCaptureWord };`,
].join('\n'), ['S', 'D', 'fetchData', 'owns', 'occurrenceSentence', 'READER_SENSE_OFFSETS', 'planSafeClozePrompt', 'articleVocabulary', 'discoveryArticle']);

const news = 'wikinews-1403', report = 'mhlw-stf-newpage_76152', chips = 'bunki-read-n2-japan-us-chip-fab';
const radio = 'adapt-n3-govonline-article-202609-radio-3741', car = 'bunki-read-n3-honda-quarter';
const counter = 'bunki-graded-n3-hashira-counter', paper = 'wikinews-6460', story = 'aozora-000628';
const temple = 'bunki-read-n2-bodhisena', ministry = 'mext-b_menu-houdou-mext_01683';
const book = new Map([news, report, chips, radio, car, counter, paper, story, temple, ministry,
  'bunki-read-n2-grit-checked', 'adapt-n3-jawiki-3492442', 'jawiki-3492442', 'bunki-essay-n2-nakaima-time',
  'mhlw-stf-newpage_76100', 'aozora-058059-1', 'aozora-000772-1', 'bunki-essay-n2-handwriting',
  'aozora-049966-2', 'mext-b_menu-houdou-2025-mext_00009'].map(id => [id, json('articles/' + id)]));
const articles = json('articles/senses').articles;
const dict = json('share_alike/dict').words, kanji = json('share_alike/kanji').kanji;
const fresh = () => ({ taken: [], srs: {}, suspended: {}, revlog: [], deepWords: {} });
const indexPath = 'share_alike/dict-v2/';
let cache;
function fixture({ cold = false, fetch = () => { throw Error('unexpected transport'); } } = {}) {
  const S = fresh();
  const D = { words: {}, kanji, dict, passages: [...book.values()], senseSidecar: articles };
  const api = compile(S, D, fetch, owns, occurrenceSentence, READER_SENSE_OFFSETS, planSafeClozePrompt, articleVocabulary, discoveryArticle);
  if (!cold && !cache) {
    const { entries, shardCount, source } = json(indexPath + 'index');
    const forms = new Set('中 日 台 い いる もらう ください くださる にとって とる あげる 方 サンケイスポーツ 小 大会 さん ちゅう つく ごん 実施 ため 発'.split(' '));
    const dictionaryByForm = new Map([...forms].map(f => [f, []]));
    for (const row of entries) {
      for (const form of new Set([...row[4], ...row[5]])) dictionaryByForm.get(form)?.push(row);
    }
    const dictionaryBySeq = new Map([...dictionaryByForm.values()].flat().map(row => [String(row[0]), row]));
    const dictionaryDetails = new Map();
    D.dictionaryIndex = { shardCount, source };
    for (const shard of new Set([...dictionaryBySeq.keys()].map(api.dictionaryShardId))) {
      for (const row of json(indexPath + shard).entries) {
        if (dictionaryBySeq.has(String(row[0]))) dictionaryDetails.set(String(row[0]), row);
      }
    }
    cache = { dictionaryIndex: D.dictionaryIndex, dictionaryByForm, dictionaryBySeq, dictionaryDetails,
      dictionaryCompleteForms: forms };
  }
  if (!cold) Object.assign(D, cache);
  function visit(id, index, joined = false) {
    const p = book.get(id);
    const t = joined ? api.readerRenderedTokens(p, api.glossaryCrossRefPlan(p)).find(row => row.index === index).token
      : p.tokens[index];
    const span = { addEventListener() {}, dataset: {}, classList: { contains: () => false }, isConnected: true };
    const door = t.c ? api.wireTokenGestures(span, t, index, p)
      : api.wireLookupToken(span, t, index, p, { reading: api.tokenReading(t), pos: t.p }, true);
    return { door, span, t, p };
  }
  return { S, D, visit, ...api };
}

test('Cold Reader refuses to guess. All four doors agree on the warm reading and answer.', async () => {
  const cold = fixture({ cold: true });
  const unknown = cold.visit(news, 13).door;
  await unknown.prepare();
  assert.equal((await cold.keepWord(unknown.save().node, '中')).status, 'held');
  assert.deepEqual(cold.S, fresh());

  const f = fixture();
  for (const [title, offset, seq, reading, gloss] of [
    [news, 13, '1620400', 'ちゅう', 'currently (doing)'],
    [report, 196, '1620400', 'ちゅう', 'during'],
    [report, 39, '1620400', 'ちゅう', 'medium (size)'],
    [chips, 101, '2083100', 'にち', 'nth day (of the month)'],
    [paper, 0, '5741041', 'サンケイスポーツ', 'Sankei Sports (newspaper)'],
  ]) {
    Object.assign(f.S, fresh());
    const { door, p, t } = f.visit(title, offset, title === paper);
    if (title === paper) assert.deepEqual([t.r, t.readerSourceEnd], ['さんけいすぽーつ', 1]);
    await door.prepare();
    const menu = door.save();
    assert.equal(menu.g.m[0], gloss);
    const mini = await door.quickLook('keyboard');
    door.openEntry('keyboard');
    if (title === chips) {
      assert.deepEqual(f.D.route.sense, { seq, k: 1 });
      assert.equal(f.explicitWordSnapshot({ ...f.D.route, sense: { seq, k: 0 } }), null);
    }
    for (const node of [menu.node, mini.facts().node, mini.entryNode, f.D.route]) {
      Object.assign(f.S, fresh());
      assert.deepEqual(node.from, { passage: p.id, index: offset });
      assert.equal(f.explicitWordSnapshot(node).m[0], gloss);
      assert.equal((await f.keepWord(node, node.id)).status, 'created');
      const item = f.S.taken[0], answer = f.savedAnswerFor(item);
      assert.deepEqual([item.entrySeq, answer.reading, answer.meanings[0]], [seq, reading, gloss]);
      assert.equal(wordVoiceRequest(answer.reading, node.id).text, reading);
      assert.deepEqual(item.ctx, { p: p.id, i: offset, scope: 'sent' });
      assert.equal(f.reviewCardBack(item).senses[0], gloss);
      assert.deepEqual([item.started, f.S.srs, f.S.revlog], [undefined, {}, []]);
    }
  }
});

test('Current words, auxiliaries and expressions require the live source. Earlier selections survive.', async () => {
  for (const [title, index, id, meaning] of [
    [radio, 44, 'にとって', 'to'],
    [radio, 87, 'いる', 'to be ...-ing'],
    [radio, 120, 'もらう', 'to get someone to do something'],
    [car, 4, 'ください', 'please (do for me)'],
    [car, 452, 'あげる', 'to give'],
    [news, 13, '中', 'currently (doing)'],
  ]) {
    const f = fixture(), { door, p } = f.visit(title, index);
    await door.prepare();
    const { node, g } = door.save();
    assert.deepEqual([node.id, g.m[0]], [id, meaning]);
    f.D.passages = [];
    assert.equal((await f.keepWord(node, id)).status, 'held');
    assert.deepEqual(f.S, fresh());
    f.D.passages = [p];
    assert.equal((await f.keepWord({ ...node, te: [['invented']] }, id)).status, 'created');
    const held = JSON.stringify(f.S);
    if (id === '中') {
      f.D.passages = [...book.values()];
      const other = f.visit(report, 196).door;
      await other.prepare();
      assert.equal((await f.keepWord(other.save().node, id)).status, 'already-kept');
    }
    f.D.passages = [];
    assert.equal((await f.keepWord(node, id)).status, 'already-kept');
    assert.equal(f.savedAnswerFor(f.S.taken[0]).meanings[0], meaning);
    assert.equal(JSON.stringify(f.S), held);
  }
  const f = fixture(), { door } = f.visit(story, 92);
  await door.prepare();
  door.openEntry('keyboard');
  assert.equal(f.D.route.reading, 'こ');
  const other = f.dictionaryRelationRoute(['小', 'しょう'], f.D.route.from);
  assert.equal((await f.keepWord(other, '小')).status, 'created');
  assert.equal(f.savedAnswerFor(f.S.taken[0]).reading, 'しょう');
});

test('A core cloze can explain the precise sense without changing its canonical answer or owner', async () => {
  const f = fixture(), { door } = f.visit(counter, 27);
  await door.prepare();
  const { node } = door.save();
  assert.equal((await f.keepWord(node, '台')).status, 'created');
  const item = f.S.taken[0], answer = f.savedAnswerFor(item);
  const cloze = f.cloneClozeSnapshot(f.takenContext(item, f.reviewTokenMatcher(item.id, answer)));
  const review = { ix: 0, queue: [item], revealed: false };
  const prior = JSON.stringify(f.S);
  assert.equal(f.presentReviewAnswer(review), null);
  review.revealed = true;
  assert.equal(f.presentReviewAnswer(review).state, 'shown');
  assert.equal(f.reviewCardBack(item).senses[0], 'stand');
  assert.equal(f.readerReviewSense(item, answer, cloze), 'counter for machines and vehicles');
  assert.equal(f.readerReviewSense(item, answer, { ...cloze, start: cloze.start + 1 }), '');
  assert.equal(f.readerReviewSense({ ...item, ts: item.ts + 1 }, answer, cloze), '');
  f.assertWordAnswerPresented(review, item, f.S);
  assert.equal(JSON.stringify(f.S), prior);
});

test('Repeated blanks require the same verified gloss at every position in the saved prompt', async () => {
  for (const [title, index, positions, canonical, here, withheld] of [
    ['adapt-n3-jawiki-3492442', 67, [67, 79], 'mass meeting', 'tournament', false],
    ['adapt-n3-jawiki-3492442', 79, [67, 79], 'mass meeting', 'tournament', false],
    [story, 712, [712, 732], 'inside', '', false], // the dictionary already leads with this gloss
    ['bunki-essay-n2-nakaima-time', 61, [61, 64], 'inside', '', false], // same reading, different senses
    ['mhlw-stf-newpage_76100', 187, [187, 191, 219], 'enforcement', '', false], // same sense, different lead
    ['aozora-058059-1', 1065, [1061, 1065], 'good', '', false], // one unmarked
    ['jawiki-3492442', 4, [4, 51], 'mass meeting', '', true], // the prompt itself is withheld
  ]) {
    const f = fixture(), { door, p } = f.visit(title, index);
    await door.prepare();
    const { node } = door.save();
    assert.equal((await f.keepWord(node, node.id)).status, 'created');
    const item = f.S.taken[0], answer = f.savedAnswerFor(item);
    const prior = JSON.stringify(f.S);
    const matches = f.reviewTokenMatcher(item.id, answer);
    const cloze = f.cloneClozeSnapshot(f.takenContext(item, matches));
    assert.deepEqual(cloze.tokens.flatMap((t, j) => matches(t) ? [j + cloze.start] : []), positions);
    assert.equal(planSafeClozePrompt(cloze.tokens, matches, [answer.reading]).withhold, withheld);
    const review = { ix: 0, queue: [item], revealed: false };
    assert.equal(f.presentReviewAnswer(review), null);
    review.revealed = true;
    assert.equal(f.presentReviewAnswer(review).state, 'shown');
    assert.deepEqual([answer.source, answer.seq, f.reviewCardBack(item).senses[0]], ['core', null, canonical]);
    assert.equal(f.readerReviewSense(item, answer, cloze), here);
    if (here) {
      const peer = positions.find(j => j !== index);
      assert.equal(f.readerReviewSense(item, answer, { ...cloze, start: undefined }), '');
      assert.equal(f.readerReviewSense(item, answer, { ...cloze, targetOffset: peer - cloze.start }), '');
      const changed = f.cloneClozeSnapshot(cloze);
      changed.tokens[peer - cloze.start].s = '別';
      assert.equal(f.readerReviewSense(item, answer, changed), '');
      const article = { ...articles[p.id] };
      delete article[peer];
      f.D.senseSidecar = { ...articles, [p.id]: article };
      assert.equal(f.readerReviewSense(item, answer, cloze), '');
    }
    f.assertWordAnswerPresented(review, item, f.S);
    assert.equal(JSON.stringify(f.S), prior);
  }
});

test('The revealed word may show one verified verb suffix without changing its saved answer', async () => {
  for (const [title, index, suffix, phrase] of [
    ['aozora-000772-1', 1448, '方', 'やり方'],
    ['bunki-essay-n2-handwriting', 195, '方', '見え方'],
    ['aozora-049966-2', 1251, '方', null], // three occurrences
    ['mext-b_menu-houdou-2025-mext_00009', 15, '発', null], // a noun precedes it
  ]) {
    const f = fixture(), { door, p } = f.visit(title, index);
    await door.prepare();
    const { node } = door.save();
    assert.equal((await f.keepWord(node, suffix)).status, 'created');
    const item = f.S.taken[0], answer = f.savedAnswerFor(item);
    const rv = { ix: 0, queue: [item], revealed: false, promptItemKey: 'word:' + suffix, promptMode: 'word', _clozeWithheld: false };
    f.S.view = 'review';
    f.S.review = rv;
    const prior = JSON.stringify(f.S.taken);
    assert.equal(f.takenContext(item, f.reviewTokenMatcher(item.id, answer)), null);
    assert.equal(f.readerSavedSuffix(rv, item, f.presentReviewAnswer(rv), null, null), null);
    rv.revealed = true;
    const face = f.presentReviewAnswer(rv), line = () => f.readerSavedSuffix(rv, item, face, null, null);
    assert.equal(line(), phrase && 'Saved sentence · 方 in ' + phrase + ' · method of');
    if (!phrase) continue;
    assert.deepEqual([answer.source, answer.seq, f.reviewCardBack(item).senses[0]], ['core', null, 'direction']);
    for (const [field, value] of [['revealed', false], ['pending', true], ['promptMode', 'cloze'],
      ['_clozeWithheld', true], ['promptItemKey', 'word:別'], ['clozeSnapshot', {}]]) {
      const before = rv[field];
      rv[field] = value;
      assert.equal(line(), null);
      rv[field] = before;
    }
    assert.equal(f.readerSavedSuffix(rv, item, face, {}, null), null);
    assert.equal(f.readerSavedSuffix(rv, item, face, null, {}), null);
    assert.equal(f.readerSavedSuffix(rv, item, { ...face, state: 'changed' }, null, null), null);
    for (const delta of [{ ts: item.ts + 1 }, { ctx: null }, { ctx: { ...item.ctx, i: index + 1 } },
      { entrySeq: '1516925' }, { assessmentRef: {} }, { sourceContextRef: 'other' }]) {
      f.S.taken = [{ ...item, ...delta }];
      assert.equal(line(), null);
    }
    f.S.taken = [item];
    const details = f.D.dictionaryDetails;
    f.D.dictionaryDetails = new Map();
    assert.equal(line(), null);
    f.D.dictionaryDetails = details;
    for (const mark of [undefined, ['name', 'review'], ['1516925', 1, 'agree'], ['1516925', 3, 'agree']]) {
      f.D.senseSidecar = { ...articles, [p.id]: { ...articles[p.id], [index]: mark } };
      assert.equal(line(), null);
    }
    f.D.senseSidecar = articles;
    const verb = p.tokens[index - 1].b;
    const savedDict = f.D.dict;
    for (const entry of [undefined, { p: savedDict[verb].p }, { r: savedDict[verb].r }]) {
      f.D.dict = Object.assign(Object.create(savedDict), { [verb]: entry });
      assert.equal(line(), null);
    }
    f.D.dict = savedDict;
    const rejected = [{ private: true }, { published: false }, { sourceContextRef: 'draft' },
      { file: 'library-candidates/temp.json' }, { imported: true }, { text: p.text.replaceAll(phrase, '別') }];
    for (const changed of [[], [p, p], ...rejected.map(fields => [{ ...p, ...fields }])]) {
      f.D.passages = changed;
      assert.equal(line(), null);
    }
    f.D.passages = [p];
    if (phrase === '見え方') {
      const tokens = p.tokens.map(t => ({ ...t }));
      tokens[index + 1].s = '「かた」' + tokens[index + 1].s;
      const altered = { ...p, tokens, text: p.text.replace(phrase, phrase + '「かた」') };
      const sentence = occurrenceSentence(tokens, index);
      assert.equal(planSafeClozePrompt(sentence.tokens, t => t === tokens[index], [answer.reading]).withhold, true);
      const unsafe = compile(f.S, { ...f.D, passages: [altered] }, null, owns,
        occurrenceSentence, READER_SENSE_OFFSETS, planSafeClozePrompt, articleVocabulary, discoveryArticle);
      assert.equal(unsafe.readerSavedSuffix(rv, item, face, null, null), null);
    }
    assert.equal(line(), 'Saved sentence · 方 in ' + phrase + ' · method of');
    f.assertWordAnswerPresented(rv, item, f.S);
    assert.equal(JSON.stringify(f.S.taken), prior);
    assert.deepEqual([f.S.srs, f.S.revlog, f.S.deepWords], [{}, [], {}]);
  }
});

test('Reader affix and Keep agree without the detail shard, including the next 中 and true medium', async () => {
  const f = fixture();
  f.D.dictionaryDetails = new Map(f.D.dictionaryDetails);
  assert.ok(f.D.dictionaryDetails.delete('1620400'));
  for (const [title, index, k, gloss] of [
    [news, 13, 3, 'currently (doing)'],
    [report, 196, 2, 'during'],
    [report, 198, 0, 'medium (size)'],
    ['bunki-read-n2-grit-checked', 332, 0, 'medium (size)'],
  ]) {
    Object.assign(f.S, fresh());
    const { door, p } = f.visit(title, index);
    const mini = await door.quickLook('keyboard');
    const menu = door.save();
    assert.equal(mini.record.m[0], gloss);
    assert.equal(menu.g.m[0], gloss);
    door.openEntry('keyboard');
    for (const node of [menu.node, mini.entryNode, f.D.route]) {
      assert.deepEqual(node.sense, { seq: '1620400', k });
      assert.deepEqual(node.from, { passage: p.id, index });
      assert.equal(f.explicitWordSnapshot(node).m[0], gloss);
    }
    assert.equal((await f.keepWord(menu.node, '中')).status, 'created');
    assert.equal(f.savedAnswerFor(f.S.taken[0]).meanings[0], gloss);
    assert.deepEqual([f.S.srs, f.S.revlog], [{}, []]);
  }
});

test('Unavailable Reader annotations cannot turn a name, quoted reading or another entry into a new card', async () => {
  for (const [title, index, id, expected] of [
    [temple, 232, '台', 'a name in this text'],
    [ministry, 257, '大会', 'a name in this text'],
    [counter, 245, 'さん', 'a reading in this text'],
    [radio, 81, 'つく', 'to be attached'],
    [story, 76, 'ごん', 'a name in this text'],
    [story, 87, 'ごん', 'a name in this text'],
    [counter, 246, 'ちゅう', 'a reading in this text'],
  ]) {
    const f = fixture({ fetch: async () => ({ ok: false }) });
    const { door, t, p } = f.visit(title, index);
    await door.prepare();
    const warm = door.save();
    assert.equal(warm.g.m[0], expected);
    const sentence = () => f.sentenceCaptureWord({ target: id, targetOffset: 0, tokens: [t] }, { passage: p.id, index }, 0);
    if (warm.held) assert.equal((await f.keepWord(sentence(), id)).status, 'held');
    else assert.deepEqual(sentence(), warm.node);
    if (warm.held) {
      assert.equal((await f.keepWord(warm.node, id)).status, 'held');
      assert.deepEqual(f.S, fresh());
    }
    f.D.senseSidecar = undefined;
    await door.prepare();
    const menu = door.save();
    assert.deepEqual([menu.g.m[0], menu.state, menu.node.id], ['Meaning unverified', 'unavailable', id]);
    if (!t.c) door.openEntry('keyboard');
    for (const node of [warm.node, menu.node, sentence(), t.c ? f.readerEntryNode(t, index, p) : f.D.route]) {
      assert.deepEqual(node.from, { passage: p.id, index });
      assert.equal((await f.keepWord(node, id)).status, 'held');
      assert.throws(() => f.captureStorePatch(f.S, node, id), { code: 'word-answer-unavailable' });
      assert.deepEqual(f.S, fresh());
    }
  }
});

test('A confirmed core sense stays readable without detail. A lost source cannot silently become a generic save.', async () => {
  const f = fixture();
  const { door, p, t } = f.visit(counter, 27);
  for (const mark of [['1412560', 999, 'agree'], ['1412560', 3, 'agree', 999], ['1495740', 0, 'agree']]) {
    f.D.senseSidecar = { ...articles, [p.id]: { ...articles[p.id], 27: mark } };
    await door.prepare();
    const stale = door.save();
    assert.deepEqual([stale.g.m[0], stale.state], ['Meaning unverified', 'unavailable']);
  }
  f.D.senseSidecar = articles;
  f.D.dictionaryDetails = new Map();
  await door.prepare();
  const { node, g, state } = door.save();
  assert.deepEqual([state, g.m[0]], ['take', 'counter for machines and vehicles']);
  assert.deepEqual(node.sense, { seq: '1412560', k: 3 });
  assert.deepEqual(f.readerEntryNode(t, 27, p).sense, node.sense);
  const from = { passage: p.id, index: 27 };
  const sentence = tokens => f.sentenceCaptureWord({ target: '台', tokens }, from, 0);
  assert.deepEqual(sentence([t]), node);
  for (const tokens of [[{ ...t, r: 'invented' }], [t, t]]) {
    assert.equal((await f.keepWord(sentence(tokens), '台')).status, 'held');
  }
  f.D.passages = [];
  assert.equal((await f.keepWord(node, '台')).status, 'held');
  f.D.passages = [p];
  for (const sense of [undefined, { seq: '1412560', k: 0 }]) {
    assert.equal((await f.keepWord({ ...node, sense }, '台')).status, 'held');
  }
  assert.deepEqual(f.S, fresh());
  assert.equal((await f.keepWord(node, '台')).status, 'created');
  assert.equal(f.savedAnswerFor(f.S.taken[0]).meanings[0], 'stand');
  assert.deepEqual([f.S.srs, f.S.revlog], [{}, []]);
});

test('An outage preserves the saved selection and leaves independent dictionary choices available', async () => {
  const f = fixture(), { door } = f.visit(radio, 81);
  await door.prepare();
  const { node } = door.save();
  assert.deepEqual(node.sense, { seq: '1495740', k: 0 });
  assert.equal((await f.keepWord(node, 'つく')).status, 'created');
  const before = JSON.stringify(f.S);
  f.D.senseSidecar = {};
  assert.equal((await f.keepWord(node, 'つく')).status, 'already-kept');
  const fallback = door.save().node;
  assert.equal((await f.keepWord(fallback, 'つく')).status, 'held');
  assert.throws(() => f.captureStorePatch(f.S, fallback, 'つく', 1, null, { replace: true }),
    { code: 'word-answer-unavailable' });
  assert.equal(f.savedAnswerFor(f.S.taken[0]).meanings[0], 'to be attached');
  assert.equal(JSON.stringify(f.S), before);
  Object.assign(f.S, fresh());
  const chosen = { ...node, sense: undefined, matchedGloss: 'to adhere', readerChoice: { state: 'chosen' } };
  assert.equal((await f.keepWord({ ...chosen, readerChoice: { state: 'single' } }, 'つく')).status, 'held');
  assert.equal((await f.keepWord({ ...fallback, matchedGloss: 'invented' }, 'つく')).status, 'held');
  assert.equal((await f.keepWord({ ...chosen, matchedGloss: 'invented' }, 'つく')).status, 'held');
  assert.equal((await f.keepWord(chosen, 'つく')).status, 'created');
  assert.equal(f.savedAnswerFor(f.S.taken[0]).meanings[0], 'to adhere');
});

test('A damaged sense table waits for a new gesture. One retry, no reopening a detached word.', async () => {
  const pending = [], turn = () => new Promise(resolve => setImmediate(resolve));
  const f = fixture({ fetch(path) {
    assert.equal(path, 'data/articles/senses.json');
    const ticket = Promise.withResolvers();
    pending.push(ticket);
    return ticket.promise;
  } });
  const response = rows => ({ ok: true, json: async () => ({ schemaVersion: 1, articles: rows }) });
  f.D.senseSidecar = undefined;
  const start = f.ensureSenseSidecar();
  await turn();
  pending[0].resolve(response({ ...articles, [book.get(news).id]: {} }));
  await start;
  assert.deepEqual(f.D.senseSidecar, {});
  const first = f.visit(news, 13), next = f.visit(report, 196);
  await f.ensureSenseSidecar();
  const slip = await first.door.reopen();
  assert.equal(slip.record.m[0], 'Meaning unverified');
  assert.equal(slip.entryNode.sense, undefined);
  assert.equal(pending.length, 1);
  assert.equal(first.door.save().state, 'unavailable');
  const old = first.door.quickLook('pointer'), now = next.door.prepare();
  await turn();
  assert.equal(pending.length, 2);
  first.span.isConnected = false;
  pending[1].resolve(response(articles));
  assert.equal(await old, undefined);
  await now;
  assert.equal(next.door.save().state, 'take');
  assert.equal(next.door.save().g.m[0], 'during');
  assert.deepEqual(f.S, fresh());
});

test('A saved sentence follows its meaning across visits, removals, and the word-only choice', async () => {
  const f = fixture();
  const entry = (title, index) => {
    const { p, t } = f.visit(title, index);
    return f.readerEntryNode(t, index, p);
  };
  const picker = node => {
    f.S.stack = [node];
    const saved = [];
    const sheet = { append(box) { this.box = box; } };
    f.renderContextPicker(sheet, node, { onSaved: scope => saved.push(scope) });
    const parts = sheet.box.children;
    const chips = parts.find(piece => piece.cls === 'chips')?.children || [];
    const button = scope => chips.find(chip => chip.dataset.ctxScope === scope);
    return { saved, button, message: parts.find(piece => piece.role === 'status') };
  };
  const first = entry(story, 2912), second = entry(car, 452);
  assert.deepEqual([first.id, first.seq, first.reading], ['あげる', second.seq, second.reading]);
  assert.equal(f.explicitWordSnapshot(second).m[0], 'to give');
  assert.equal((await f.keepWord(first, first.id)).status, 'created');
  const answer = () => f.savedAnswerFor(f.S.taken[0]);
  const identity = () => JSON.stringify([f.S.deepWords, f.S.srs, f.S.suspended, f.S.revlog]);
  const initial = identity();
  assert.equal(answer().meanings[0], "to raise (one's gaze)");
  const old = picker(second);
  assert.match(old.message.textContent, /different meaning here/);
  assert.equal(old.button('para').textContent, 'Saved paragraph');
  await old.button('para').click();
  assert.deepEqual(f.S.taken[0].ctx, { p: book.get(story).id, i: 2912, scope: 'para' });
  assert.equal(identity(), initial);
  f.S.taken = [];
  assert.equal((await f.keepWord(second, second.id)).status, 'created');
  assert.deepEqual(f.S.taken[0].from, second.from);
  assert.equal(f.S.taken[0].ctx, undefined, 'navigation retained without a contradictory cloze');
  assert.equal(picker(second).button('sent'), undefined);
  assert.equal(identity(), initial);

  Object.assign(f.S, fresh());
  const one = entry(story, 370), another = entry(story, 662);
  assert.equal((await f.keepWord(one, one.id)).status, 'created');
  const base = identity();
  const missing = picker(another);
  const original = f.D.senseSidecar;
  f.D.senseSidecar = {};
  await missing.button('sent').click();
  assert.equal(f.S.taken[0].ctx.i, 370, 'no transfer after the proof disappeared');
  assert.deepEqual(missing.saved, []);
  f.D.senseSidecar = original;
  const current = picker(another);
  await current.button('sent').click();
  assert.deepEqual(current.saved, ['sent']);
  const cloze = f.takenContext(f.S.taken[0], f.reviewTokenMatcher(another.id, answer()));
  assert.equal(cloze.start + cloze.targetOffset, 662);
  await picker(another).button('word').click();
  assert.equal(f.S.taken[0].ctx, undefined);
  await picker(another).button('para').click();
  assert.equal(f.S.taken[0].ctx.i, 662);
  assert.equal(identity(), base);
});
