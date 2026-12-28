import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { URL, pathToFileURL } from 'node:url';

const root = process.env.KAIRO_SITE_DIR || resolve('prototypes/corridor');
assert.ok(root, 'Choose the private candidate package explicitly');
const file = name => resolve(root, name);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const reviewed = readFileSync(new URL('../../../scripts/reading-evidence/reviewed.json', import.meta.url));
assert.equal(sha(reviewed), 'edc31b392e9b5189cee7e692631d0e0606209c8710debe87d1bab580370d4a82');
const proof = JSON.parse(reviewed);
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
