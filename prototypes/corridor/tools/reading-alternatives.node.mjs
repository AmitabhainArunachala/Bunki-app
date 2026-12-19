// Requires the BUILT isolated package, never a profile or exam library.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const site=process.env.KAIRO_SITE_DIR||resolve('prototypes/corridor');
assert.ok(site,'Set LEARN_CANDIDATE_SITE to the local built candidate');
const file=name=>resolve(site,name);
const read=name=>JSON.parse(readFileSync(file(name),'utf8'));
const engine=await import(pathToFileURL(file('assessment-v2-controller.mjs')));
const learning=await import(pathToFileURL(file('assessment-learning.mjs')));
const listed=engine.assessmentListedReading;
const pairs=read('data/assessment/catalog.json').entries
  .filter(e=>e.formPath&&e.availability.ready&&e.sourceClass==='original-ai'&&
    ['section','written'].includes(e.mode)&&e.skillCounts.listening===0)
  .map(entry=>{
    assert.match(entry.formPath,/^forms\/[a-z0-9-]+\.json$/u);
    const form=engine.parseFormVersion(read('data/assessment/'+entry.formPath));
    assert.equal(entry.formSha256,form.sha256);
    assert.equal(form.id,entry.id);
    return {entry,form};
  });
const readings=pairs.flatMap(({entry,form})=>form.items
  .filter(item=>item.task==='kanji-reading'&&item.response.kind==='selected')
  .map(item=>{
    const words=Array.from(item.prompt.matchAll(/【([^】]+)】/gu),m=>m[1].trim()).filter(Boolean);
    assert.equal(words.length,1,item.id);
    const key=item.response.options.find(o=>o.id===item.response.answerOptionId);
    return {entry,form,item,term:words[0],key};
  }));
const wanted=new Map([
  ['毎朝',{file:'0e',seq:'1524700',key:'まいあさ',reading:'まいちょう',meaning:'every morning'}],
  ['乗客',{file:'04',seq:'1580490',key:'じょうきゃく',reading:'じょうかく',meaning:'passenger'}],
]);
const selected=optionId=>({kind:'selected',optionId});
test('Every visible answer remains tied to the exact form and question, never to the term alone',()=>{
  assert.equal(pairs.length,27);
  assert.equal(readings.length,87);
  let total=0;
  const seen=[];
  for(const {form,item,term,key} of readings){
    for (const choice of item.response.options){
      if (key.id!==choice.id)total++;
      const response=selected(choice.id);
      const witness={term,reading:choice.text,key:key.text};
      const allowed=wanted.get(term);
      const expected=Boolean(allowed&&allowed.reading===choice.text&&allowed.key===key.text);
      assert.equal(listed(form,item,response,witness),expected);
      if(!expected)continue;
      seen.push(term);
      for(const side of ['id','revisionId','sha256']){
        assert.equal(listed({...form,[side]:'other'},item,response),false);
        assert.equal(listed(form,{...item,[side]:'other'},response),false);
      }
      for(const field of Object.keys(witness)) assert.equal(listed(form,item,response,{...witness,[field]:'別'}),false);
    }
  }
  assert.equal(total,261);
  assert.deepEqual(seen.sort(),[...wanted.keys()].sort());
});
for(const term of wanted.keys())for(const kind of ['alternate','wrong','key']){
  test('Real retained controller and canonical learning projection, '+term+' '+kind,()=>{
    const {entry,form,item,key}=readings.find(row=>row.term===term&&row.key.text===wanted.get(term).key);
    const option=kind==='key'?key:item.response.options.find(o=>o.id!==key.id&&
      (o.text===wanted.get(term).reading)===(kind==='alternate'));
    const response=selected(option.id),itemId=item.id;
    const start=Date.parse('2026-09-23T00:00:00Z');
    const scope={accountId:'account:fixture',learnerId:'learner:fixture'};
    const attemptId='attempt:synthetic-reading',clockSessionId='clock:synthetic';
    let elapsed=0;
    let library=engine.startAssessmentV2(engine.createAssessmentLibraryV2({scope}),form,{
      scope,attemptId,clockSessionId,mode:'practice',now:start,monotonicMs:0,editorialAtStart:entry.editorialAtStart,
    });
    const select=()=>engine.selectAssessmentV2(library,attemptId);
    const explain=()=>engine.selectAssessmentExplanationV2(library,attemptId,itemId);
    const answer=()=>select().attempt.answers.find(a=>a.item.id===itemId);
    const command=action=>{
      elapsed+=100;
      library=engine.commandAssessmentV2(library,{scope,attemptId,clockSessionId,
        expectedRevisionId:select().attempt.revisionId,now:start+elapsed,monotonicMs:elapsed,action});
    };
    const restore=()=>{library=engine.parseAssessmentLibraryV2(JSON.parse(JSON.stringify(library)),{scope});};
    if(select().question.id!==itemId) command({kind:'visit',itemId});
    assert.equal(select().question.id,itemId);
    assert.equal(select().question.response.answerOptionId,undefined);
    assert.equal(explain(),null);
    command({kind:'dictionary-lookup',itemId});
    command({kind:'answer',itemId,response});
    restore();
    assert.equal(answer().assistance,undefined);
    assert.equal(explain(),null);
    assert.equal(select().score,null);
    assert.equal(select().question.response.answerOptionId,undefined);
    command({kind:'assistance',itemId,reason:'explanation'});
    const locked=select().attempt.revisionId;
    restore();
    const explanation=explain();
    const verdict=kind==='key'?'correct':'incorrect';
    assert.equal(explanation.verdict,verdict);
    assert.equal(explanation.key.text,key.text);
    assert.equal(explanation.chosen.text,option.text);
    assert.deepEqual(answer().assistance.response,response);
    assert.equal(answer().assistance.kind,'explanation');
    command({kind:'assistance',itemId,reason:'explanation'});
    assert.equal(select().attempt.revisionId,locked);
    assert.equal(select().score,null);
    assert.throws(()=>command({kind:'answer',itemId,response:selected(
      item.response.options.find(o=>o.id!==option.id).id)}));
    assert.deepEqual(answer().response,response);
    assert.equal(select().attempt.revisionId,locked);
    for(let index=1;index<form.timingBlocks.length;index++){
      command({kind:'close-block',blockId:select().block.blockId});
      assert.equal(select().awaitingNextBlock,true);
      command({kind:'start-next-block'});
    }
    command({kind:'submit'});
    restore();
    const terminal=select(),before=JSON.stringify(library);
    const outcomes=engine.assessmentOutcomesV2(terminal);
    const plan=learning.planAssessmentLearning({scope,attempt:terminal.attempt,form:terminal.form,outcomes});
    const evidence=plan.evidence.find(row=>row.item.id===itemId);
    assert.equal(evidence.outcome,verdict);
    assert.deepEqual(evidence.response,response);
    assert.equal(evidence.assistance.kind,'explanation');
    assert.equal(engine.assessmentEvidenceEligible(evidence),true);
    assert.equal(terminal.score.correct,kind==='key'?1:0);
    const raw={...learning.createAssessmentLearning(scope),followups:[plan]};
    const snapshot=JSON.stringify(raw);
    const summary=learning.assessmentLearningSummary(raw,scope);
    const priority=learning.assessmentPracticePriorities(raw,scope);
    assert.equal(summary.skills.vocabulary.incorrect,Number(verdict==='incorrect'));
    assert.equal(summary.skills.vocabulary.correct,Number(verdict==='correct'));
    assert.deepEqual(summary.focus.map(r=>r.subject),kind==='wrong'?['word:'+term]:[]);
    assert.deepEqual(priority.targets.map(r=>r.subject),kind==='wrong'?['word:'+term]:[]);
    assert.equal(priority.scheduling,'unchanged');
    assert.equal(priority.mastery,'unchanged');
    assert.equal(JSON.stringify(raw),snapshot);
    assert.equal(JSON.stringify(library),before);
  });
}
