import test from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addArticleWordDetails, articleWordRows } from '../modules/article-words.mjs';
import { classEvidence, readingSenseProofs, wordLayerProofs, regularVerbForm, regularVerbForms, canVerb, exactExpressionSpan } from './vh-visual-contracts.mjs';

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const index = read('data/share_alike/dict-v2/index.json').entries;
const core = read('data/share_alike/dict.json').words;
const legacy = read('data/share_alike/words.json').words;
const k2h = value => String(value || '').replace(/[ァ-ヶ]/gu, char => String.fromCharCode(char.charCodeAt(0) - 0x60));
const bySeq = new Map(index.map(row => [String(row[0]), row]));
const shards = new Map();
function detailOf(seq) {
  let hash = 0x811c9dc5;
  for (const char of String(seq)) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 0x01000193) >>> 0; }
  const shard = (hash & 15).toString(16).padStart(2, '0');
  if (!shards.has(shard)) shards.set(shard, new Map(read(`data/share_alike/dict-v2/${shard}.json`).entries.map(row => [String(row[0]), row])));
  return shards.get(shard).get(String(seq));
}
// Execute the actual browser verifier's pure resolver, without importing its
// top-level browser runner. This catches a helper that is tested but not wired.
const verifier = readFileSync(new URL('./verify-reading-truth.mjs', import.meta.url), 'utf8');
const start = verifier.indexOf('function meaningEntry('), end = verifier.indexOf('// N2 ·', start);
assert(start >= 0 && end > start, 'actual meaningEntry source boundary must exist');
const source = verifier.slice(start, end);
const readAs = (form, reading) => index.filter(row => [row[1], ...row[4], ...row[5]].includes(form)
  && row[5].some((kana, k) => k2h(kana) === k2h(reading) && (kana === form || (row[4].includes(form)
    && (row[11][k] === 0 || (Array.isArray(row[11][k]) && row[11][k].includes(row[4].indexOf(form))))))));
const resolver = (lookup = detailOf, indexLookup = readAs) => new Function('readAs', 'detailOf', 'core', 'legacyWords', 'readingSenseProofs', 'wordLayerProofs', 'k2h',
  `${source}\nreturn meaningEntry;`)(indexLookup, lookup, core, legacy, readingSenseProofs, wordLayerProofs, k2h);
const meaningEntry = resolver();

// Each native representative has its own positive, negative, and restored
// control. Expected proof identities come from the retained attempt-1 evidence.
const cases = [
  { article: 'bunki-read-n2-shosoin-names', file: 'bunki-read-n2-shosoin-names.json', at: 150,
    s: 'のぼり', form: 'のぼる', reading: 'のぼる', gloss: 'to ascend', seq: '1352570', pos: ['v5r', 'vi'], negative: 'wrong-reading' },
  { article: 'bunki-read-n2-grit-checked', file: 'bunki-read-n2-grit-checked.json', at: 489,
    s: 'やめ', form: 'やめる', reading: 'やめる', gloss: 'to stop (an activity)', seq: '1310680', pos: ['v1', 'vt'], negative: 'wrong-gloss' },
  { article: 'aozora:000628', file: 'aozora-000628.json', at: 1345,
    s: 'はじめ', form: 'はじめる', reading: 'はじめる', gloss: 'to start', seq: '1307550', pos: ['v1', 'vt'], negative: 'reading-restriction' },
  { article: 'aozora:046605', file: 'aozora-046605.json', at: 183,
    s: 'のぼっ', form: 'のぼる', reading: 'のぼる', gloss: 'to ascend', seq: '1352570', pos: ['v5r', 'vi'], negative: 'restricted-written-form' },
  { article: 'aozora:046605', file: 'aozora-046605.json', at: 435,
    s: 'のぼり', form: 'のぼる', reading: 'のぼる', gloss: 'to ascend', seq: '1352570', pos: ['v5r', 'vi'], negative: 'homograph-pos' },
  { article: 'bunki-graded-n3-thanks-before-help', file: 'bunki-graded-n3-thanks-before-help.json', at: 272,
    s: 'やめよう', form: 'やめる', reading: 'やめる', gloss: 'to stop (an activity)', seq: '1310680', pos: ['v1', 'vt'], negative: 'missing-pos' },
];
for (const row of cases) test(`kana ${row.article}#${row.at}: exact proof / ${row.negative} / restored`, () => {
  const token = read(`data/articles/${row.file}`).tokens[row.at];
  assert.equal(token.s, row.s); assert.equal(token.b, row.form); assert.equal(token.p, '動詞');
  const positive = () => {
    const entry = meaningEntry(row.form, row.reading, row.gloss);
    assert.deepEqual(entry.proofs, [{ seq: row.seq, form: row.form, reading: row.reading,
      senseIndex: 0, gloss: row.gloss, pos: row.pos }]);
    assert(classEvidence(token.p, entry).proved);
    return entry;
  };
  const original = positive();
  let mutant;
  if (row.negative === 'wrong-reading') mutant = meaningEntry(row.form, 'あがる', row.gloss);
  if (row.negative === 'wrong-gloss') mutant = meaningEntry(row.form, row.reading, 'to ascend');
  if (row.negative === 'restricted-written-form') mutant = meaningEntry('昇る', row.reading, row.gloss);
  if (row.negative === 'reading-restriction') {
    mutant = resolver(seq => {
      const detail = structuredClone(detailOf(seq));
      if (seq === row.seq) detail[3][0][2] = ['はずす'];
      return detail;
    })(row.form, row.reading, row.gloss);
  }
  if (row.negative === 'homograph-pos') mutant = { ...original, proofs: [...original.proofs,
    { ...original.proofs[0], seq: '9999999', pos: ['n'] }] };
  if (row.negative === 'missing-pos') mutant = { ...original, proofs: original.proofs.map(proof => ({ ...proof, pos: [] })) };
  assert.equal(classEvidence(token.p, mutant).proved, false, row.negative);
  positive();
});

const phraseTokens = read('data/articles/aozora-046605.json').tokens;
const phraseEntry = () => meaningEntry('間もなく', 'まもなく', 'soon');
const spanOf = (tokens = phraseTokens, at = 1524, form = '間もなく', reading = 'まもなく') => exactExpressionSpan(tokens, at, form, reading);
const phrasePasses = (span, entry = phraseEntry()) => classEvidence('形容詞', entry, true, span).proved;
test('expression aozora:046605#1524: exact span / changed も / restored', () => {
  assert.deepEqual(phraseTokens.slice(1522, 1525).map(token => token.s), ['間', 'も', 'なく']);
  assert.deepEqual(phraseEntry().proofs, [{ seq: '1215290', form: '間もなく', reading: 'まもなく',
    senseIndex: 0, gloss: 'soon', pos: ['adv'] }]);
  assert.deepEqual(spanOf(), { from: 1522, to: 1524, index: 1524, form: '間もなく', reading: 'まもなく' });
  assert(phrasePasses(spanOf()));
  const mutant = structuredClone(phraseTokens); mutant[1523].s = 'が';
  // Reading remains identical: a spelling OR reading check would wrongly pass.
  assert.equal(spanOf(mutant), null); assert.equal(phrasePasses(spanOf(mutant)), false);
  assert(phrasePasses(spanOf()));
});
test('expression requires both readings and spelling, an internal tap, and real multi-token boundaries', () => {
  const wrongReading = structuredClone(phraseTokens); wrongReading[1522].r = 'あいだ';
  assert.equal(spanOf(wrongReading), null);
  const noReading = structuredClone(phraseTokens); delete noReading[1522].r;
  assert.equal(spanOf(noReading), null);
  assert.equal(spanOf(phraseTokens, 1528), null);
  assert.equal(exactExpressionSpan([{ s: '間もなく', r: 'まもなく' }], 0, '間もなく', 'まもなく'), null);
  assert.equal(exactExpressionSpan([{ s: '間', r: 'ま' }, { s: '。', r: '。' }, { s: 'なく', r: 'なく' }], 2, '間。なく', 'ま。なく'), null);
  for (const at of [-1, 1524.5, phraseTokens.length]) assert.equal(spanOf(phraseTokens, at), null);
  for (const bad of [null, true, { ...spanOf(), index: 1528 }, { ...spanOf(), from: 1524 }, { ...spanOf(), from: -1 }]) {
    assert.equal(phrasePasses(bad), false);
  }
});
test('expression never substitutes for exact sense/POS/identity evidence', () => {
  assert.equal(classEvidence('形容詞', phraseEntry(), true).proved, false, 'legacy expression boolean alone cannot bless adv');
  for (const change of [{ pos: [] }, { pos: ['n'] }, { form: '別の語' }, { reading: 'べつのご' }]) {
    const entry = { ...phraseEntry(), proofs: phraseEntry().proofs.map(proof => ({ ...proof, ...change })) };
    assert.equal(phrasePasses(spanOf(), entry), false);
  }
  assert.equal(phrasePasses(spanOf(), { ...phraseEntry(), proofs: [] }), false);
  assert.equal(phrasePasses(spanOf(), { ...phraseEntry(), proofs: [...phraseEntry().proofs,
    { ...phraseEntry().proofs[0], seq: '9999999', pos: ['n'] }] }), false);
  assert(phrasePasses(spanOf()));
});
test('sense applicability keeps entry, reading, written-form and exact-gloss restrictions', () => {
  const row = bySeq.get('1352570'), detail = detailOf('1352570');
  const args = ['のぼる', 'のぼる', 'to ascend'];
  assert(readingSenseProofs(row, detail, ...args).length);
  assert.deepEqual(readingSenseProofs({ ...row, 0: '9999999' }, detail, ...args), []);
  assert.deepEqual(readingSenseProofs(row, detail, 'のぼります', 'のぼる', 'to ascend'), []);
  assert.deepEqual(readingSenseProofs(row, detail, '昇る', 'のぼる', 'to ascend'), []);
  const restricted = structuredClone(row); restricted[11] = [1];
  assert.deepEqual(readingSenseProofs(restricted, detail, '上る', 'のぼる', 'to ascend'), []);
  assert(readingSenseProofs(restricted, detail, ...args).length, 'kana-only reading scope still permits that kana display');
  const changed = structuredClone(detail); changed[3][0][2] = ['あがる'];
  assert.deepEqual(readingSenseProofs(row, changed, ...args), []);
  assert.deepEqual(readingSenseProofs(row, detail, 'のぼる', 'のぼる', 'invented meaning'), []);
  assert(readingSenseProofs(row, detail, ...args).length);
});
test('the two attested additions prove their exact sense; removing source evidence stays unproved', () => {
  for (const [form, reading, gloss, seq, pos] of [
    ['仕上がる', 'しあがる', 'to be finished', '1305130', ['v5r', 'vi']],
    ['違える', 'ちがえる', 'to change', '1158890', ['v1', 'vt']],
  ]) {
    assert.deepEqual(readAs(form, reading).map(row => String(row[0])), [seq]);
    const entry = meaningEntry(form, reading, gloss);
    assert.deepEqual(entry.proofs, [{ seq, form, reading, senseIndex: 0, gloss, pos }]);
    assert(classEvidence('動詞', entry).proved);
    const noIndex = resolver(detailOf, () => [])(form, reading, gloss);
    const noDetail = resolver(() => null)(form, reading, gloss);
    // Only 仕上がる has this exact gloss in the quick dictionary.
    if (form === '違える') assert.equal(noIndex, null);
    else assert.equal(noIndex.from, 'quick');
    assert.equal(noDetail.from, entry.from);
    for (const unproved of [noIndex, noDetail]) {
      if (unproved) assert.deepEqual(unproved.proofs, []);
      const verdict = classEvidence('動詞', { ...unproved, p: 'verb', pos: ['v1'] });
      assert(verdict.unknown && !verdict.proved, 'quick prose POS cannot replace missing index or detail');
    }
    assert(classEvidence('動詞', meaningEntry(form, reading, gloss)).proved);
  }
});

// The rows the sweep of 30 December named (run on both engines): the card was right and this proof was missing.
const tokenOf = (file, at) => read(`data/articles/${file}.json`).tokens[at];
const FORMS = [
  ['aozora-000772-1', 501, '漂よっ', '漂う', 'ただよう'],
  ['bunki-read-n1-optogenetics-nobel', 762, '行っ', '行う', 'おこなう'],
  ['bunki-read-n2-forgetting-curve', 122, '省け', '省く', 'はぶく'],
  ['bunki-read-n2-forgetting-curve', 252, '頼れ', '頼る', 'たよる'],
  ['bunki-read-n2-forgetting-curve', 434, '思い出せ', '思い出す', 'おもいだす'],
  ['bunki-read-n2-kokugo-survey', 504, '来れ', '来る', 'くる'],
  ['bunki-read-n1-strange-loop', 99, '見いだせ', '見いだす', 'みいだす'],
  ['bunki-read-n2-sleep-memory', 551, '覚えさせ', '覚える', 'おぼえる'],
  ['aozora-058059-1', 495, '閃めき', '閃く', 'ひらめく'],
  ['aozora-004668-1', 309, '備うる', '備える', 'そなえる'],
];
const posOf = seq => [...new Set((detailOf(seq)?.[3] || []).flatMap(sense => sense[0] || []))];
// the verifier's own rule, cut out of it as meaningEntry is above
const ruleStart = verifier.indexOf('const regularForm ='), ruleEnd = verifier.indexOf('/** The entry a shown meaning', ruleStart);
assert(ruleStart >= 0 && ruleEnd > ruleStart, 'actual regularForm source boundary must exist');
const byForm = new Map();
for (const row of index) for (const form of new Set([row[1], ...row[4], ...row[5]])) byForm.set(form, [...(byForm.get(form) || []), row]);
const permits = (row, k, form) => row[5][k] === form || (row[4].includes(form)
  && (row[11][k] === 0 || (Array.isArray(row[11][k]) && row[11][k].includes(row[4].indexOf(form)))));
const regular = new Function('readAs', 'byForm', 'permits', 'posOf', 'regularVerbForm', 'regularVerbForms', 'canVerb',
  `${verifier.slice(ruleStart, ruleEnd)}\nreturn regularForm;`)(readAs, byForm, permits, posOf, regularVerbForm, regularVerbForms, canVerb);
for (const [file, at, s, form, reading] of FORMS) test(`regular form ${file}#${at}: ${s} is ${form}, and only read so`, () => {
  const token = tokenOf(file, at);
  assert.equal(token.s, s); assert.equal(token.p, '動詞');
  assert(regular(token, form, reading));
  assert(!regular({ ...token, r: `い${token.r}` }, form, reading), 'another reading of the text');
  assert(!regular({ ...token, s: `別${token.s}` }, form, reading), 'another kanji in the text');
  assert(!regular(token, form, `い${reading}`), 'another reading on the card');
  for (const row of readAs(form, reading)) assert(!regularVerbForm(token, { form, reading, pos: ['n'] }), `${row[0]}: a noun has no such form`);
});
test('a text\'s own verb is never taken for its partner: 続け of 続ける is no 続く', () => {
  for (const [s, b, r, form, reading] of [
    ['開け', '開ける', 'あけ', '開く', 'あく'], ['入れ', '入れる', 'いれ', '入る', 'いる'], ['付け', '付ける', 'つけ', '付く', 'つく'],
    ['続け', '続ける', 'つづけ', '続く', 'つづく'], ['立て', '立てる', 'たて', '立つ', 'たつ'], ['進め', '進める', 'すすめ', '進む', 'すすむ'],
    ['届け', '届ける', 'とどけ', '届く', 'とどく'], ['育て', '育てる', 'そだて', '育つ', 'そだつ'], ['並べ', '並べる', 'ならべ', '並ぶ', 'ならぶ'],
  ]) {
    assert(readAs(form, reading).some(row => regularVerbForm({ s, r }, { form, reading, pos: posOf(String(row[0])) })), 'by its shape alone it fits');
    assert(!regular({ s, b, r }, form, reading), `${s} of ${b} on a card for ${form}`);
  }
});
test('a "can" verb is its plain verb only where the dictionary has no such verb of its own', () => {
  assert(regular({ s: '省け', b: '省ける', r: 'はぶけ' }, '省く', 'はぶく'));
  assert(regular({ s: 'こなせ', b: 'こなせる', r: 'こなせ' }, 'こなす', 'こなす'), 'in kana too');
  // 退ける "to turn down" is listed, though not under this reading
  assert(!regular({ s: '退け', b: '退ける', r: 'しりぞけ' }, '退く', 'しりぞく'));
  assert(!regular({ s: 'とれ', b: 'とれる', r: 'とれ' }, 'とる', 'とる'), 'とれる has its own entry');
  assert(!regular({ s: 'こなせ', b: 'こなせる', r: 'こなせ' }, 'こなる', 'こなる'), 'another verb');
  assert(!regular({ s: 'こなし', b: 'こなし', r: 'こなし' }, 'こなす', 'こなす'), 'in kana only a "can" verb');
  // the tokens call だけ "only" (創世にだけない) and かめ of 多かめれ verbs; the text's own writing is another word
  assert(!regular({ s: 'だけ', b: 'だける', r: 'だけ' }, 'だく', 'だく'), 'だけ has entries of its own');
  assert(!regular({ s: 'かめ', b: 'かめる', r: 'かめ' }, 'かむ', 'かむ'), 'and so has かめ');
});
test('a regular form never joins two verbs that share a spelling or a sound', () => {
  assert(!regular({ s: '行っ', b: '', r: 'いっ' }, '行う', 'おこなう'));
  assert(!regular({ s: '行っ', b: '', r: 'おこなっ' }, '行く', 'いく'));
  assert(!regular({ s: '開い', b: '', r: 'あい' }, '開く', 'ひらく'));
  assert(!regular({ s: '帰り', b: '', r: 'かえり' }, '返る', 'かえる'));
  assert(!regular({ s: '止め', b: '', r: 'とめ' }, '止める', 'やめる'));
  assert(!regular({ s: 'かえり', b: '', r: 'かえり' }, '帰る', 'かえる'), 'a word in kana does not say which kanji it is');
});
test('a word-layer meaning borrows the class of the exact sense that shares one of its meanings, or stays unproved', () => {
  for (const [form, seq, kind] of [['たずねる', '1369940', 'v1'], ['はなれる', '1550840', 'v1'], ['ほる', '1246690', 'v5r'],
    ['たく', '1596840', 'v5k'], ['つむ', '1382970', 'v5m'], ['しのぶ', '1467450', 'v5b']]) {
    const entry = meaningEntry(form, form, legacy[form].g);
    assert.equal(entry.from, 'words'); assert(entry.proofs.some(proof => proof.seq === seq && proof.pos.includes(kind)));
    assert(classEvidence('動詞', entry).proved);
    assert(!classEvidence('形容詞', entry).proved);
    assert.deepEqual(wordLayerProofs(bySeq.get(seq), detailOf(seq), form, form, 'to invent a meaning; to add another'), []);
    assert.deepEqual(wordLayerProofs(bySeq.get(seq), null, form, form, legacy[form].g), []);
  }
  // no entry gives one of its meanings: nothing is proved, and the sweep says so
  for (const form of ['のぞく', 'あわす']) assert(classEvidence('動詞', meaningEntry(form, k2h(legacy[form].r), legacy[form].g)).unknown);
});
test('the words the articles print and JMdict lacks are proved by the entry the app serves for them', () => {
  const own = articleWordRows(), details = addArticleWordDetails(new Map());
  const ownAs = (form, reading) => own.filter(row => (row[1] === form || row[4].includes(form)) && row[5].some(kana => k2h(kana) === k2h(reading)));
  const served = resolver(seq => details.get(String(seq)) || detailOf(seq), (form, reading) => [...readAs(form, reading), ...ownAs(form, reading)]);
  for (const [form, reading, gloss] of [['気が置けない', 'きがおけない', 'easy to be with'], ['描き直す', 'えがきなおす', 'to draw again']]) {
    const entry = served(form, reading, gloss);
    assert.match(entry.seq, /^9\d{7}$/u); assert.equal(entry.proofs.length, 1);
    assert.equal(served(form, reading, 'to invent a meaning'), null);
    assert.equal(served(form, `い${reading}`, gloss), null);
  }
  // eight words of the old word layer have their class from here, and none from JMdict
  for (const form of ['選べる', '歩きよる', 'つかめる', 'こわれかける', 'もち出す', 'かけだす', 'とり落す', '言い切れる']) {
    const { r, g } = legacy[form];
    assert(classEvidence('動詞', meaningEntry(form, k2h(r), g)).unknown);
    assert(classEvidence('動詞', served(form, k2h(r), g)).proved);
  }
});
test('思いがけない is an adjective the text cuts in two; a lone piece proves nothing', () => {
  const tokens = read('data/articles/bunki-essay-n1-miracle-testimony.json').tokens;
  assert.deepEqual(tokens.slice(7, 9).map(token => token.s), ['思いがけ', 'ない']);
  const entry = meaningEntry('思いがけない', 'おもいがけない', 'unexpected');
  const span = exactExpressionSpan(tokens, 7, '思いがけない', 'おもいがけない');
  assert.deepEqual(span && [span.from, span.to], [7, 8]);
  assert(classEvidence('動詞', entry, true, span).proved);
  assert(!classEvidence('動詞', entry, true, null).proved);
  assert(!classEvidence('動詞', { ...entry, proofs: entry.proofs.map(proof => ({ ...proof, pos: ['n'] })) }, true, span).proved);
});

test('the reviewed sweep requires the actual article, every occurrence, exact card, checked English and served class', () => {
  const begin = verifier.indexOf('const reviewedCorrections ='), stop = verifier.indexOf('function sweepEligibility(',begin);
  assert(begin >= 0 && stop > begin);
  const own = articleWordRows(), details = addArticleWordDetails(new Map());
  const lookup = seq => details.get(String(seq)) || detailOf(seq);
  const served = resolver(lookup, (form, reading) => [...readAs(form,reading), ...own.filter(row => row[1] === form && row[5].includes(reading))]);
  const check = (lookupDetail = lookup) => new Function('assert','readFileSync','base','classEvidence','regularVerbForms','readingSenseProofs','bySeq','detailOf','meaningEntry',
    verifier.slice(begin,stop).replaceAll('import.meta.url','base') + '\nreturn { reviewedForms, reviewedClass, reviewedEntries, reviewedCorrections };')(
      assert,readFileSync,import.meta.url,classEvidence,regularVerbForms,readingSenseProofs,bySeq,lookupDetail,served);
  const { reviewedForms, reviewedClass } = check();
  assert.deepEqual(reviewedForms.map(f => f.indices), [[373],[400],[423,1943],[2052]]);
  for (const f of reviewedForms) {
    const bytes = readFileSync(new URL(`../data/articles/${f.article.replace(':','-')}.json`,import.meta.url));
    const sha = createHash('sha256').update(bytes).digest('hex');
    const {tokens} = JSON.parse(bytes);
    const card = {kind:'word',word:f.form,reading:f.reading,gloss:f.gloss};
    const run = (judge = reviewedClass) => judge(f,sha,tokens,f.indices,card);
    assert.equal(run().proved,true);
    for (const change of [{kind:'particle'},{word:'別'},{reading:'よみ'},{gloss:'to remove'},{gloss:'to match (rhythm, speed, etc.)'}])
      assert.throws(() => reviewedClass(f,sha,tokens,f.indices,{...card,...change}));
    assert.throws(() => reviewedClass(f,'changed',tokens,f.indices,card));
    assert.throws(() => reviewedClass(f,sha,tokens,[f.indices[0]+1],card));
    for (const index of f.indices) {
      const altered = tokens.slice();
      altered[index] = {...tokens[index],r:'よみ'};
      assert.throws(() => reviewedClass(f,sha,altered,f.indices,card));
    }
    const mutant = check();
    if (f.senses) mutant.reviewedCorrections.words.find(([form]) => form===f.form)[2] = 'a different gloss';
    else mutant.reviewedEntries.entries.find(r => r.seq === (f.lemma?.[0] || f.seq)).receipts = [];
    assert.throws(() => run(mutant.reviewedClass));
    for (const [seq,i] of f.senses || [[f.lemma?.[0] || f.seq,0]]) {
      for (const pos of [[],['exp'],['adj-i'],['v5r']]) {
        const wrong = structuredClone(lookup(seq));
        wrong[3][i][0] = pos;
        assert.throws(() => run(check(key => key===seq ? wrong : lookup(key)).reviewedClass));
      }
      const wrongSense = structuredClone(lookup(seq));
      wrongSense[3][i][10] = [['a different meaning']];
      assert.throws(() => run(check(key => key===seq ? wrongSense : lookup(key)).reviewedClass));
      assert.throws(() => run(check(key => key===seq ? null : lookup(key)).reviewedClass));
    }
    assert.equal(run().proved,true);
  }
});
