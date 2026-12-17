import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const root = process.env.KAIRO_SITE_DIR || resolve('prototypes/corridor');
assert.ok(root, 'Choose the private candidate package explicitly');
const file = name => resolve(root, name);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const proof = {"base":"cea7063cb02ab86d283f4804201a06d47e5428c5","publicForms":27,"publicItems":869,"readingQuestions":87,"readingOptions":261,"articleCount":78,"preScreen":29,"witnesses":[{"term":"点検","reading":"てんけん","article":"bunki-essay-n2-creator-god","token":716,"fromToken":700,"throughExclusive":719,"sourceSha256":"d07ee9f8216ac1ee12cce7226c3113330cb3a6c7b6efb1fdfd8c899cfd3cf669","sourceTitle":"「創造神」という言葉はどこまで正しいか","sourceLevel":"N2","sentence":"動画の疑問符から出発し、本文へ戻り、言葉の荷物を点検する。","questionLevel":"N2","formSha256":"56d6ea3b6024cd04447a72c36640ee99c672808d93bcd22f7ccdb4c1e2c198a2","itemRevision":"assessment-item:f5892b70d9ee1bbb899655e1ee870d475cc89232c853e6d7851fca0bed3ee07c"},{"term":"継続","reading":"けいぞく","article":"bunki-read-n2-grit-checked","token":327,"fromToken":323,"throughExclusive":350,"sourceSha256":"a83558e14f657bcab00eae20a05b26c931f5a5c24769a4b74204f8d845e6061f","sourceTitle":"「やり抜く力」は確かめられたか――グリット研究のその後","sourceLevel":"N2","sentence":"グリットと成績や継続との相関は中程度にとどまり、誠実性とは非常に強く相関していた。","questionLevel":"N2","formSha256":"893cdb36bdb10b3eef0d18af4bb93229025389ba94b8acddd25d67d9014f235a","itemRevision":"assessment-item:c764d2bd1c17507b3a96623e824e5ce04c54ea8d3c86e52192433016370639fb"},{"term":"収穫","reading":"しゅうかく","article":"bunki-essay-n2-nakaima-time","token":311,"fromToken":292,"throughExclusive":318,"sourceSha256":"d28cfaa76579c46436043e4fa4c9c3c6fc8a6151cae715b111980af49f27777f","sourceTitle":"過去・現在・未来と「中今」","sourceLevel":"N2","sentence":"約束を守るには過去の記憶が要るし、種をまくには未来の収穫を思う必要がある。","questionLevel":"N3","formSha256":"f8fe61cb355fd2532a15151e32766b6cb02494ff8a3de9898d82142b8f9e8178","itemRevision":"assessment-item:c11bee915535542b7d8fd6b246a645fa8e3b853e24b8144aced55fa340d698f6"},{"term":"上達","reading":"じょうたつ","article":"bunki-essay-n1-city","token":263,"fromToken":255,"throughExclusive":270,"sourceSha256":"16e7c6cd90775fa7d21400da3af2f8f9d4ce7aa159d3099f307b6ee6ed1bdaaa","sourceTitle":"都市の匿名性と言語","sourceLevel":"N1","sentence":"他方では、その気楽さが上達を止めることもある。","questionLevel":"N3","formSha256":"f8fe61cb355fd2532a15151e32766b6cb02494ff8a3de9898d82142b8f9e8178","itemRevision":"assessment-item:6757e40a4a9d74bb629475f8e01fff7387961508db1524c5e09d7259060dbca9"},{"term":"機能","reading":"きのう","article":"bunki-read-n2-shima-4004","token":169,"fromToken":162,"throughExclusive":184,"sourceSha256":"77b686460265ed0028d673e95b9043b8ec24189334c8b78b1a8ba5d8dea21e37","sourceTitle":"世界初の汎用マイクロプロセッサは、日本の電卓から生まれた","sourceLevel":"N2","sentence":"ビジコンの計画は、電卓の機能ごとに専用のチップを何種類も作るものだった。","questionLevel":"N3","formSha256":"ae50bf3d41d790fdf738e93b5922e8726e08cc3a50331744ddcccf565dfdb517","itemRevision":"assessment-item:0d414dcce1b55221ab5e3a832be3ef6da3d4f43bd5119551dbb1a76a5948ad36"},{"term":"準備","reading":"じゅんび","article":"bunki-graded-n4-market","token":28,"fromToken":15,"throughExclusive":36,"sourceSha256":"13b8212ac87c5fc263c079c194af628922ef9db2837fbbdfcce4e7853d696667","sourceTitle":"朝の市場","sourceLevel":"N4","sentence":"まだ早い時間でしたが、店の人たちはもう準備を終えていました。","questionLevel":"N4","formSha256":"bacb14f18b5055ab43a900f1fcb55d09f13586aef184ff3710e3451786502315","itemRevision":"assessment-item:345acdb1615e2757b8c639d323ceddf00ac993502ecaa99e11c760516233c83a"},{"term":"経験","reading":"けいけん","article":"bunki-essay-n2-testimony-literacy","token":457,"fromToken":449,"throughExclusive":467,"sourceSha256":"f10d2822881a8135ec979ca006a432f704e15387b4905488166269f946fbb771","sourceTitle":"体験談をどう受け取るか","sourceLevel":"N2","sentence":"語られているのは本人の経験か、他人から聞いた話か。","questionLevel":"N4","formSha256":"cc853ac05d2fab6fca1fd819a8c5c3c1b5af5bf4caa7ac44954c17da3664c7c7","itemRevision":"assessment-item:597ed8c7488219c2c369aa5be4d6dba07f3a702bdd1e57c9ece068c8d1cde3f7"},{"term":"会議","reading":"かいぎ","article":"bunki-graded-n3-world-beginning","token":30,"fromToken":14,"throughExclusive":38,"sourceSha256":"32efa64760d31ca7b9802494957d4b74295e860aaf2edab34c21e85b9aa3d58a","sourceTitle":"世界のはじまりに現れた三柱","sourceLevel":"N3","sentence":"ただし、そこには大きな音も、光の爆発も、神々の会議も描かれていない。","questionLevel":"N4","formSha256":"cc853ac05d2fab6fca1fd819a8c5c3c1b5af5bf4caa7ac44954c17da3664c7c7","itemRevision":"assessment-item:fbc69c0d72d8aeec3d85708d20dd5326fa26326e7dc9287857c9a9cb2e9882aa"},{"term":"季節","reading":"きせつ","article":"bunki-graded-n3-river","token":50,"fromToken":45,"throughExclusive":57,"sourceSha256":"0a87bd67ead3a55388d8f417865737df595e0012afd1d91ef69ac35435c21fb2","sourceTitle":"川沿いの道","sourceLevel":"N3","sentence":"川沿いには、季節の変化がはっきり出る。","questionLevel":"N4","formSha256":"0e6188b42bc54b9c0b893a6ace3d106fb311a1f0840559a4b96905a436074975","itemRevision":"assessment-item:860e6a5f2782a2c17dfc97395f07c6088526c492a0439c20af4b8e7c7227613b"},{"term":"住所","reading":"じゅうしょ","article":"bunki-graded-n4-letter","token":64,"fromToken":52,"throughExclusive":74,"sourceSha256":"1936192b12f9c979bc3bead50a6dcabb4b3dce6f15798a9d95da6565412ca013","sourceTitle":"引き出しの中の手紙","sourceLevel":"N4","sentence":"封筒には切手が貼ってありましたが、住所は書いてありませんでした。","questionLevel":"N4","formSha256":"0e6188b42bc54b9c0b893a6ace3d106fb311a1f0840559a4b96905a436074975","itemRevision":"assessment-item:a50456b0c7517ccc66193b5631f036372ac9f496a2af99b880c77036daf0c482"},{"term":"無理","reading":"むり","article":"bunki-graded-n3-thanks-before-help","token":748,"fromToken":740,"throughExclusive":753,"sourceSha256":"b560c2db9eea3bd8ffd2604f8e2681d88f85b239f3c4bf24356cdba04a34426a","sourceTitle":"「助けて」より先に「ありがとう」？","sourceLevel":"N3","sentence":"二つを混ぜず、どちらも無理に押し付けない。","questionLevel":"N4","formSha256":"c4d497c961e25ce6d6e2be01f5b8acaf390a0754ce68b91af44b36a5a96253d8","itemRevision":"assessment-item:6acb4db9b89972b95948c33e94a5a4e3f600215b41607dadb0fdbdf6c2d47f82"},{"term":"水","reading":"みず","article":"bunki-graded-n5-kitchen","token":42,"fromToken":42,"throughExclusive":49,"sourceSha256":"71426987877e48e5ee3e16082c28b6154ea52ce57f4e74ff4733e69f6ef50503","sourceTitle":"台所の音","sourceLevel":"N5","sentence":"水の音も聞こえます。","questionLevel":"N5","formSha256":"8ef3cf90bfaa72f76bc526d949927651814be01eaae84c1a208839c0766b5c58","itemRevision":"assessment-item:c14dd8ba6691d6332b0b5cfa90032f5c1d763be6cded7dff55587a5e9771c5b7"},{"term":"電車","reading":"でんしゃ","article":"bunki-graded-n5-station","token":24,"fromToken":24,"throughExclusive":31,"sourceSha256":"99fcac6bcc45bb8c4a48e5939432bbfad0664208b0553cb94c2813583dd18da2","sourceTitle":"駅で待つ時間","sourceLevel":"N5","sentence":"電車はまだ来ません。","questionLevel":"N5","formSha256":"84ddfc0a425245a42dc983f9268848efe3e6d8b818e8ea4055f7e2d9bce719b8","itemRevision":"assessment-item:df45d4faaf6694e019647431c1e3ae3e0a163260328152f4419f6f4040faa3a8"},{"term":"毎朝","reading":"まいあさ","article":"bunki-graded-n5-neighbour","token":16,"fromToken":16,"throughExclusive":26,"sourceSha256":"13718627529110886cb947bac01677d302a1c8f1d2eed24d2bdb7e1fee6d20bf","sourceTitle":"となりの部屋の人","sourceLevel":"N5","sentence":"毎朝、六時に部屋を出ます。","questionLevel":"N5","formSha256":"84ddfc0a425245a42dc983f9268848efe3e6d8b818e8ea4055f7e2d9bce719b8","itemRevision":"assessment-item:9b6da97a9d5ebaf31de6b21390baea09b1b0ea096d0d46d757cf31e446180536"},{"term":"手紙","reading":"てがみ","article":"bunki-graded-n4-letter","token":167,"fromToken":164,"throughExclusive":183,"sourceSha256":"1936192b12f9c979bc3bead50a6dcabb4b3dce6f15798a9d95da6565412ca013","sourceTitle":"引き出しの中の手紙","sourceLevel":"N4","sentence":"私はその手紙を捨てないで、本の間に入れておきました。","questionLevel":"N5","formSha256":"5c1ee0e9cf6c79d7ee3317f994da6efcf77226a7d8dc808787e8d9f3d8c7c381","itemRevision":"assessment-item:2d7a4771151598356f2fe65b004eff65e85ef958113833fd5f6bf759d842b3ff"},{"term":"公園","reading":"こうえん","article":"bunki-graded-n5-morning","token":86,"fromToken":86,"throughExclusive":96,"sourceSha256":"3bb2f123794f64afa6cda296d4abd08511feef129ea45c570c9e3215c188d124","sourceTitle":"静かな朝","sourceLevel":"N5","sentence":"公園のベンチでパンを食べました。","questionLevel":"N5","formSha256":"5c1ee0e9cf6c79d7ee3317f994da6efcf77226a7d8dc808787e8d9f3d8c7c381","itemRevision":"assessment-item:991813855232c2d1efdb4f304eb317d37b85bc8928e91d5dd3258a6f74106789"},{"term":"名前","reading":"なまえ","article":"bunki-graded-n5-station","token":68,"fromToken":64,"throughExclusive":75,"sourceSha256":"99fcac6bcc45bb8c4a48e5939432bbfad0664208b0553cb94c2813583dd18da2","sourceTitle":"駅で待つ時間","sourceLevel":"N5","sentence":"私は駅の名前をゆっくり読みました。","questionLevel":"N5","formSha256":"5c1ee0e9cf6c79d7ee3317f994da6efcf77226a7d8dc808787e8d9f3d8c7c381","itemRevision":"assessment-item:1642279624186612f2baaac47b77f86d80083d7976806ed9474d8446a2bdc621"},{"term":"料理","reading":"りょうり","article":"bunki-graded-n5-kitchen","token":6,"fromToken":0,"throughExclusive":13,"sourceSha256":"71426987877e48e5ee3e16082c28b6154ea52ce57f4e74ff4733e69f6ef50503","sourceTitle":"台所の音","sourceLevel":"N5","sentence":"夜、母が台所で料理を作っています。","questionLevel":"N5","formSha256":"a2490f66af135bb32b94ff352c9b757097f9ed4a6b82f9eb757262fefbf4ab31","itemRevision":"assessment-item:d82e979c46361d73201511d485aea3a6fc2aabfa9eea87f230002eaea8e34be9"}]};
function bytes(name) {return readFileSync(file(name));}
function moduleAt(name) {
  bytes(name);
  return import(pathToFileURL(file(name)));
}
bytes('modules/assessment-core.mjs');
bytes('modules/second-encounter.mjs');
const { assessmentReadingContrast: contrast } = await moduleAt('assessment-view.mjs');
const engine = await moduleAt('assessment-v2-controller.mjs');
const { isAdmitted, hasSameMetadata, copyOriginal } = await moduleAt('modules/encounter-library.mjs');
const articles = JSON.parse(bytes('data/articles/index.json')).articles;
const catalog = JSON.parse(bytes('data/assessment/catalog.json')).entries;
const forms = catalog.filter(row => row.formPath && row.availability.ready &&
  row.sourceClass === 'original-ai' && ['written', 'section'].includes(row.mode) &&
  row.skillCounts.listening === 0).map(entry => {
  assert.match(entry.formPath, /^forms\/[a-z0-9-]+\.json$/u);
  const form = engine.parseFormVersion(JSON.parse(bytes('data/assessment/' + entry.formPath)));
  assert.equal(form.sha256, entry.formSha256);
  assert.equal(form.id, entry.id);
  return { entry, form };
});
const vocabulary = forms.flatMap(({ entry, form }) =>
  form.items.filter(item => item.task === 'kanji-reading' && item.response.kind === 'selected')
    .map(item => ({ entry, form, item })));
const nameOf = item => Array.from(item.prompt.matchAll(/【([^】]+)】/gu), hit => hit[1].trim()).filter(Boolean);
const inspect = (sample, chosen) => {
  // Only the projection unit tests use a hand-assembled selector result.
  // The independent controller round-trip test below acquires the real selector.
  const { entry, form, item } = sample;
  const pick = chosen || item.response.options.find(o => o.id !== item.response.answerOptionId);
  const key = item.response.options.find(o => o.id === item.response.answerOptionId);
  const reference = ({ id, sha256, revisionId }) => ({ id, sha256, revisionId });
  const response = { kind:'selected', optionId:pick.id };
  const mark = { kind:'explanation', at:12, response:{ ...response } };
  const selected = { form, attempt:{
    attemptId:'synthetic', mode:'practice', status:'in-progress', clock:{ interrupted:false },
    conditions:['assisted'], cursor:{ itemId:item.id }, editorialAtStart:entry.editorialAtStart,
    form:{ kind:'form', ...reference(form) },
    answers:[{ item:{ kind:'item', ...reference(item) }, reached:true, response, assistance:mark }],
  } };
  const part = option => ({ optionId:option.id, text:option.text });
  const explanation = { itemId:item.id, itemRevisionId:item.revisionId,
    verdict:pick.id === key.id ? 'correct' : 'incorrect',
    chosen:part(pick), key:part(key), assistance:structuredClone(mark) };
  return { selected, item, explanation };
};
const project = ({ selected, item, explanation }) => contrast(selected, item, explanation);

test('Every invited passage is exact, attributable and still admitted', () => {
  assert.equal(proof.witnesses.length, 18);
  assert.equal(new Set(proof.witnesses.map(w => w.itemRevision)).size, 18);
  for (const w of proof.witnesses) {
    const rows = articles.filter(row => row.id === w.article);
    assert.equal(rows.length, 1);
    const [row] = rows;
    assert.ok(isAdmitted(row));
    const buf = bytes('data/articles/' + row.file);
    assert.equal(sha(buf), w.sourceSha256);
    const original = JSON.parse(buf);
    assert.ok(isAdmitted(original) && hasSameMetadata(row, original) && copyOriginal(original));
    assert.equal(original.title, w.sourceTitle);
    assert.equal(original.authorLevel, w.sourceLevel);
    assert.ok(w.fromToken <= w.token && w.token < w.throughExclusive);
    const tokens = original.tokens.slice(w.fromToken, w.throughExclusive);
    const target = original.tokens[w.token];
    assert.deepEqual([target.s, target.r, target.c], [w.term, w.reading, true]);
    assert.equal(tokens.map(token => token.s).join(''), w.sentence);
    assert.ok(original.text.includes(w.sentence));
    assert.equal(w.sentence.split(w.term).length, 2);
    assert.match(w.sentence, /^[^。！？\n]+。$/u);
    assert.equal(w.sentence.includes(w.reading), false);
    const [source] = vocabulary.filter(sample => sample.item.revisionId === w.itemRevision);
    assert.equal(source.form.sha256, w.formSha256);
    assert.equal(source.entry.level, w.questionLevel);
    assert.deepEqual(source.item.subjects, ['word:' + w.term]);
    assert.deepEqual(nameOf(source.item), [w.term]);
    assert.ok(!source.item.prompt.replace(/[【】\s]/gu,'').includes(w.sentence.replace(/\s/gu,'')));
  }
});

test('Coverage stays explicit per question, wrong option and invited origin', () => {
  assert.deepEqual([forms.length, forms.filter(row => row.entry.mode === 'section').length,
    forms.reduce((n, row) => n + row.form.items.length, 0), vocabulary.length], [27, 1, 869, 87]);
  let right = 0, contrasts = 0, passages = 0;
  for (const sample of vocabulary) {
    const { item } = sample;
    assert.equal(item.response.options.length, 4);
    for (const option of item.response.options) {
      const record = inspect(sample, option);
      const before = JSON.stringify(record);
      const result = project(record);
      assert.equal(JSON.stringify(record), before);
      if (record.explanation.verdict === 'correct') {
        assert.equal(result, null);
        right++;
        continue;
      }
      assert.ok(result, item.prompt + ' / ' + option.text);
      assert.deepEqual(nameOf(item), [result.term]);
      assert.match(result.from, /^[ぁ-ゖー]+$/u);
      assert.match(result.to, /^[ぁ-ゖー]+$/u);
      assert.notEqual(result.from, result.to);
      const key = record.explanation.key.text;
      assert.ok(Array.from(option.text, (_, start) => start).some(start =>
        option.text.slice(start, start + result.from.length) === result.from &&
        option.text.slice(0, start) + result.to + option.text.slice(start + result.from.length) === key));
      contrasts++;
      const w = proof.witnesses.find(row => row.itemRevision === item.revisionId);
      if (!w) assert.equal(result.example, null);
      else {
        assert.deepEqual(result.example, { text:w.sentence, title:w.sourceTitle, reading:w.reading });
        assert.equal(w.reading, key);
        passages++;
      }
    }
  }
  assert.deepEqual([right, contrasts, passages], [87, 261, 54]);
});

const pick = (term, text) => {
  const sample = vocabulary.find(row => nameOf(row.item)[0] === term);
  assert.ok(sample, term);
  const option = sample.item.response.options.find(o => o.text === text);
  assert.ok(option, term + text);
  return inspect(sample, option);
};
test('Voicing, contraction, deletion and alternate contexts remain local to the chosen item', () => {
  const change = (term, text) => {
    const { from, to, beat } = project(pick(term, text));
    return [from, to, beat];
  };
  assert.deepEqual(change('点検', 'てんげん'), ['げ', 'け', 3]);
  assert.deepEqual(change('点検', 'てっけん'), ['っ', 'ん', 2]);
  assert.deepEqual(change('経験', 'けいげん'), ['げ', 'け', 3]);
  assert.deepEqual(change('病院', 'びよういん'), ['びよ', 'びょ', null]);
  assert.deepEqual(change('病院', 'びょうい'), ['い', 'いん', null]);
  assert.deepEqual(change('水', 'すい'), ['すい', 'みず', null]);
  const inflected = vocabulary.find(row => nameOf(row.item)[0] === '賄って');
  assert.equal(project(inspect(inflected)).example, null);
});

test('No assistance, stale projection, changed rights, timing, imported form or malformed mark', () => {
  const original = pick('点検', 'てんげん');
  for (const [why, mutate] of Object.entries({
    timed: ({ attempt }) => { attempt.mode = 'timed'; },
    interrupted: ({ attempt }) => { attempt.clock.interrupted = true; },
    submitted: ({ attempt }) => { attempt.status = 'submitted'; },
    abandoned: ({ attempt }) => { attempt.status = 'abandoned'; },
    cursor: ({ attempt }) => { attempt.cursor.itemId += ':other'; },
    unreviewed: ({ attempt }) => { attempt.editorialAtStart.status = 'unreviewed'; },
    noCondition: ({ attempt }) => { attempt.conditions = []; },
    onlyDictionary: ({ answer }) => { delete answer.assistance; },
    clock: ({ attempt }) => { delete attempt.clock; },
    formRef: ({ attempt }) => { attempt.form.revisionId += ':stale'; },
    unknown: ({ attempt, form }) => { form.sha256 = attempt.form.sha256 = '0'.repeat(64); },
    private: ({ form }) => { form.provenance.kind = 'official-private'; },
    imported: ({ item }) => { item.provenance.kind = 'import'; },
    display: ({ form }) => { form.rights.display.status = 'unknown'; },
    adapt: ({ item }) => { item.rights.adapt.status = 'unknown'; },
    wrongTask: ({ item }) => { item.task = 'other'; },
    wrongSkill: ({ item }) => { item.skill = 'listening'; },
    missingPrompt: ({ item }) => { delete item.prompt; },
    twoTargets: ({ item }) => { item.prompt += '【別】'; },
    badTerm: ({ item }) => { item.prompt = '【<script>】'; },
    staleItem: ({ answer }) => { answer.item.sha256 = '0'.repeat(64); },
    unreached: ({ answer }) => { answer.reached = false; },
    unanswered: ({ answer }) => { answer.response.kind = 'unanswered'; },
    differentResponse: ({ answer }) => { answer.response.optionId += ':other'; },
    mismatchedLock: ({ answer }) => { answer.assistance.response.optionId += ':other'; },
    badMark: ({ answer }) => { answer.assistance.kind = 'dictionary'; },
    staleMark: ({ explanation }) => { explanation.assistance.at++; },
    staleResponse: ({ explanation }) => { explanation.assistance.response.kind = 'unanswered'; },
    staleVerdict: ({ explanation }) => { explanation.itemRevisionId += ':stale'; },
    differentChoice: ({ explanation }) => { explanation.chosen.text = 'てっけん'; },
    differentKey: ({ explanation }) => { explanation.key.text = 'でんけん'; },
    alreadyRight: ({ explanation }) => { explanation.verdict = 'correct'; },
    noKey: ({ explanation }) => { delete explanation.key; },
    noVerdict: ({ sample }) => { sample.explanation = null; },
    noSelection: ({ sample }) => { sample.selected = null; },
  })) {
    const sample = structuredClone(original);
    const { selected:{ form, attempt }, item, explanation } = sample;
    mutate({ sample, form, attempt, answer:attempt.answers[0], item, explanation });
    assert.equal(project(sample), null, why);
  }
  for (const mutate of [
    item => { item.subjects = ['word:別']; },
    item => { item.prompt = project(original).example.text.replace('点検', '【点検】'); },
  ]) {
    const sample = structuredClone(original);
    mutate(sample.item);
    assert.equal(project(sample).example, null);
  }
});

test('Real selector with synthetic attempt, dictionary-only before Why, retained assisted mark after reload', () => {
  const { entry, form } = forms.find(row => row.entry.mode === 'section');
  const item = form.items[0], itemId = item.id;
  assert.equal(nameOf(item)[0], '点検');
  const optionId = item.response.options.find(o => o.text === 'てんげん').id;
  const start = Date.parse('2026-09-23T00:00:00Z');
  const scope = { accountId:'account:fixture', learnerId:'learner:fixture' };
  const attemptId = 'attempt:synthetic-reading', clockSessionId = 'clock:synthetic';
  let library = engine.startAssessmentV2(engine.createAssessmentLibraryV2({ scope }), form, {
    scope, attemptId, clockSessionId, mode:'practice', now:start, monotonicMs:0,
    editorialAtStart:entry.editorialAtStart,
  });
  const select = () => engine.selectAssessmentV2(library);
  const explain = () => engine.selectAssessmentExplanationV2(library, attemptId, itemId);
  const current = () => {
    const selected = select();
    return contrast(selected, selected.form.items.find(i => i.id === itemId), explain());
  };
  const command = (action, elapsed) => {
    library = engine.commandAssessmentV2(library, { scope, attemptId, clockSessionId,
      expectedRevisionId:select().attempt.revisionId, now:start + elapsed, monotonicMs:elapsed, action });
  };
  assert.equal(select().question.response.answerOptionId, undefined);
  assert.equal(current(), null);
  command({ kind:'dictionary-lookup', itemId }, 100);
  command({ kind:'answer', itemId, response:{ kind:'selected', optionId } }, 200);
  assert.equal(explain(), null);
  assert.equal(current(), null);
  assert.equal(select().attempt.answers[0].assistance, undefined);
  command({ kind:'assistance', itemId, reason:'explanation' }, 300);
  const saved = JSON.stringify(library);
  const change = current();
  assert.deepEqual(change, project(pick('点検', 'てんげん')));
  assert.equal(JSON.stringify(library), saved);
  library = engine.parseAssessmentLibraryV2(JSON.parse(saved), { scope });
  const afterReload = JSON.stringify(library);
  assert.deepEqual(current(), change);
  assert.equal(JSON.stringify(library), afterReload);
  assert.ok(select().attempt.conditions.includes('assisted'));
  assert.equal(select().attempt.answers[0].response.optionId, optionId);
  assert.equal(select().attempt.answers[0].assistance.kind, 'explanation');
  assert.equal(select().score, null);
  const revision = select().attempt.revisionId;
  command({ kind:'assistance', itemId, reason:'explanation' }, 400);
  assert.equal(select().attempt.revisionId, revision);
  assert.equal(select().attempt.events.filter(e => e.kind === 'assistance').length, 2);
});

// Exercise the exact host renderers with a small synchronous tree. Real native
// dialogs, animation, focus visibility and key traversal have separate browser coverage.
const sourceText = bytes('assessment-view.mjs').toString();
function block(start, end){
  const i=sourceText.indexOf(start),j=sourceText.indexOf(end,i+1);
  assert(i>=0&&j>i);
  return sourceText.slice(i,j);
}
function driveWhy(mutate=()=>{},language='en') {
  const state=structuredClone(pick('点検','てんげん'));
  const original=JSON.stringify(state.selected.attempt);
  const box={pending:false,active:true};
  const document={
    activeElement:null,
    createTextNode: text=>({textContent:text}),
    createElement:tag=>new Element(tag)
  };
  class Element{
    constructor(tag){this.tag=tag;this.children=[];this.events={};this.attrs={};this.dataset={};this.open=false;this.own='';}
    get isConnected(){return this.tag==='main'||!!this.parent?.isConnected;}
    set textContent(text){this.own=text;}
    get textContent(){return this.own+this.children.map(c=>c.textContent).join('');}
    setAttribute(k,v){this.attrs[k]=v;}
    addEventListener(k,run){this.events[k]=run;}
    fire(k,e={}){this.events[k](e);}
    focus(){document.activeElement=this;}
    showModal(){assert.ok(this.isConnected);this.open=true;}
    close(){this.open=false;}
    append(...items){for(const n of items){this.children.push(n);n.parent=this;}}
    replaceWith(...items){const p=this.parent;p.children.splice(p.children.indexOf(this),1,...items);this.parent=null;for(const n of items)n.parent=p;}
    remove(){if(this.parent)this.replaceWith();}
    querySelector(q){
      if(q==='dialog[open]'?this.tag==='dialog'&&this.open:this.className===q)return this;
      for (const n of this.children){const child=n.querySelector?.(q);if(child)return child;}
      return null;
    }
  }
  const bindings={document,assessmentReadingContrast:contrast,lifecycle:3,alive:v=>v===3&&box.active,
    selection:()=>box.selection||state.selected,host:{pending:()=>box.pending,
      readingRelease:release=>!box.stale&&release.edition===engine.assessmentReadingEdition,
      readingSource:(p,term,reading)=>!box.retired&&proof.witnesses.some(w=>p&&w.article===p[0]&&w.token===p[1]&&w.term===term&&w.reading===reading&&w.sentence===p[7])},whyOpenItemId:state.item.id,
    closeWhy:()=>{box.closed=true;},tx:(ja,en)=>language==='ja'?ja:en,appendText:(n,text)=>n.append(document.createTextNode(text))};
  const compiled = Function(...Object.keys(bindings),
    block('// BEGIN reading-facts/view','// END reading-facts/view')+'\n'+
    block('const node = (tag,','const digest = async')+
    block('  function appendReadingContrast(', '  function renderWhy(main,')+'\n return renderWhySheet;')(...Object.values(bindings));
  const main=new Element('main');
  mutate(state);
  compiled(main,state.explanation,state.selected,state.item);
  return {doc:document,state,box,main,original,node:name=>main.querySelector('exam-'+name)};
}
test('After help, prompts are plain. Only Compare can reveal the second reading and its exact source.',()=>{
  for(const lang of ['en','ja']){
    const {doc,state,node,box,original}=driveWhy(s=>{s.explanation.rule='読む。';},lang);
    assert.equal(node('rationale').textContent,'読む。');
    assert.ok(node('why-absent').textContent.length>0);
    assert.equal(node('reading-difference').textContent,'げ → け');
    const door=node('reading-door');
    assert.equal(door.attrs['aria-haspopup'],'dialog');
    door.fire('click');
    const dialog=node('reading-stage');
    assert.equal(dialog.open,true);
    assert.equal(doc.activeElement,node('reading-question'));
    const e=project(state).example;
    assert.equal(node('reading-sentence').textContent,e.text);
    assert.ok(!dialog.textContent.includes(e.reading)&&!dialog.textContent.includes(e.title));
    door.fire('click');assert.equal(node('reading-stage'),dialog);
    node('reading-compare').fire('click');
    assert.equal(doc.activeElement,node('reading-key'));
    assert.equal(node('reading-key').textContent,'点検　'+e.reading);
    assert.ok(node('reading-source').textContent.endsWith(e.title));
    assert.equal(node('reading-compare'),null);
    node('reading-back').fire('click');assert.equal(doc.activeElement,door);
    assert.equal(node('reading-stage'),null);door.fire('click');
    assert.equal(node('reading-key'),null);
    let prevented=false,stopped=false;
    node('reading-stage').fire('keydown',{key:'Escape',preventDefault(){prevented=true;},stopPropagation(){stopped=true;}});
    assert(prevented&&stopped);assert.equal(doc.activeElement,door);
    assert.equal(node('reading-stage'),null);assert.equal(box.closed,undefined);
    assert.equal(JSON.stringify(state.selected.attempt),original);
  }
});
test('A paused, superseded, interrupted or departed attempt cannot open or reveal a sentence',()=>{
  for(const invalidate of [
    ({box})=>{box.active=false;},({box})=>{box.pending=true;},
    ({state,box})=>{box.selection=structuredClone(state.selected);box.selection.attempt.revisionId='other';},
    ({state,box})=>{box.selection=structuredClone(state.selected);box.selection.attempt.clock.interrupted=true;},
    ({box})=>{box.stale=true;},
    ({box})=>{box.retired=true;},
    ({state,box})=>{box.selection=structuredClone(state.selected);box.selection.attempt.cursor.itemId='elsewhere';}
  ]){
    for(const opened of [false,true]){
      const state=driveWhy();const {node}=state;
      if(opened)node('reading-door').fire('click');
      invalidate(state);
      node(opened?'reading-compare':'reading-door').fire('click');
      assert.equal(node('reading-stage'),null);assert.equal(node('reading-key'),null);
    }
  }
});
test('No silent gaps in an explanation, including non-reading items',()=>{
  for(const lang of ['en','ja']){
    const {node}=driveWhy(s=>{s.item.task='grammar';s.explanation.rule=null;},lang);
    assert.equal(node('reading-change'),null);
    assert.equal(node('reading-door'),null);
    assert.match(node('rationale').textContent,lang==='en'?/No explanation/i:/解説/);
    assert.match(node('why-absent').textContent,lang==='en'?/other choices/i:/ほかの選択肢/);
  }
});
