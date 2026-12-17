// Independent controller-to-catalog test for a private built package. No browser required.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const site=process.env.KAIRO_SITE_DIR||'prototypes/corridor';
const file=name=>resolve(site,name);
const read=name=>readFileSync(file(name),'utf8');
const engine=await import(pathToFileURL(file('assessment-v2-controller.mjs')));
const source=read('assessment-view.mjs');
function lift(name){
  const start=source.indexOf('\n  function '+name+'(')+1;
  const stop=source.indexOf('\n  }',start);
  assert.ok(start>0&&stop>start,name);
  return source.slice(start,stop+4);
}
const {catalogProgress:progress,nextCatalogEntry:next}=Function(
  ['catalogProgress','nextCatalogEntry'].map(lift).join('\n')+
  '\nreturn {catalogProgress,nextCatalogEntry};'
)();
const list=JSON.parse(read('data/assessment/catalog.json')).entries.filter(e=>e.level==='N5'&&
  e.sourceClass==='original-ai'&&e.mode==='written'&&e.availability.ready);
assert.equal(list.length,5);
const [one,two]=list;
assert.match(one.id,/n5-written-01:written-review$/u);
assert.match(two.id,/n5-written-02:written-review$/u);
const scope={accountId:'account:fixture',learnerId:'learner:fixture'};
const clockSessionId='clock:revisit';
const restore=lib=>engine.parseAssessmentLibraryV2(JSON.parse(JSON.stringify(lib)),{scope});
const start=Date.parse('2026-09-23T00:00:00Z');
function trial(entry,attemptId,keep,correct=false,offset=0){
  assert.match(entry.formPath,/^forms\/[a-z0-9-]+\.json$/u);
  const form=engine.parseFormVersion(JSON.parse(read('data/assessment/'+entry.formPath)));
  assert.equal(form.sha256,entry.formSha256);
  let lib=engine.startAssessmentV2(engine.createAssessmentLibraryV2({scope}),form,{
    scope,attemptId,clockSessionId,mode:'practice',now:start+offset,monotonicMs:0,editorialAtStart:entry.editorialAtStart,
  });
  const get=()=>engine.selectAssessmentV2(lib,attemptId);
  const act=(action,t)=>{lib=engine.commandAssessmentV2(lib,{scope,attemptId,clockSessionId,
    expectedRevisionId:get().attempt.revisionId,now:start+offset+t,monotonicMs:t,action});};
  const item=form.items.find(i=>i.id===get().question.id);
  const pick=item.response.options.find(o=>(o.id===item.response.answerOptionId)===correct);
  act({kind:'answer',itemId:item.id,response:{kind:'selected',optionId:pick.id}},100);
  let elapsed=100;
  if(keep==='submit')for(let i=1;i<form.timingBlocks.length;i++){
    act({kind:'close-block',blockId:get().block.blockId},elapsed+=100);
    assert.equal(get().awaitingNextBlock,true);
    act({kind:'start-next-block'},elapsed+=100);
  }
  if(keep)act({kind:keep},elapsed+=100);
  lib=restore(lib);
  return get();
}
const first=trial(one,'attempt:one','submit');
const repeat=trial(one,'attempt:repeat','submit',true,5000);
const started=trial(two,'attempt:open',null);
const stopped=trial(two,'attempt:stop','abandon');
// These actual immutable attempts are used as visible rows. Synthetic permutations
// below never go through the parser and do not pretend to be persistable attempts.
test('No phantom progress, precise next set and latest retained score after restore',()=>{
  assert.equal(first.attempt.form.id,one.id);
  assert.equal(first.attempt.form.formId,undefined);
  assert.equal(first.score.correct,0);
  assert.equal(repeat.score.correct,1);
  for(const rows of [[],[stopped.attempt],[started.attempt],[stopped.attempt,started.attempt]]){
    const state=progress(list,rows);
    assert.equal(state.latest.size,0);
    assert.equal(next(list,state),null);
  }
  for(const order of [[first,repeat],[repeat,first]]){
    const rows=Object.freeze(order.map(r=>r.attempt));
    const state=progress(list,rows);
    assert.equal(state.latest.size,1);
    assert.equal(state.latest.get(one),repeat.attempt);
    assert.equal(next(list,state),two);
    assert.equal(next([one],state),null);
  }
  const open=progress(list,[first.attempt,started.attempt]);
  assert.equal(open.open.has(two),true);
  assert.equal(next(list,open),null);
  const stale=progress(list,[first.attempt,stopped.attempt]);
  assert.equal(next(list,stale),two);
});
test('Different revisions, id collisions, foreign kinds and records hidden by the host confer no credit',()=>{
  for(const override of [{id:two.id},{kind:'item'},{revisionId:'old'},{sha256:two.formSha256},
    {id:undefined,formId:one.id},{id:'legacy-form:something'}]){
    const altered={...first.attempt,form:{...first.attempt.form,...override}};
    assert.equal(progress(list,[altered]).latest.size,0);
  }
  const revised={...one,formSha256:'a'.repeat(64)};
  const unavailable={...one,availability:{ready:false}};
  assert.equal(progress([revised],[first.attempt]).latest.size,0);
  assert.equal(progress([unavailable],[first.attempt]).latest.size,0);
  assert.equal(progress(list,[]).latest.size,0);
  const projected=progress(list,[first.attempt]);
  assert.equal(next([one,unavailable,two],projected),two);
});
test('Real row projection keeps explicit zero, current number, open, and unavailable distinct',()=>{
  class El{
    constructor(tag,cls,text=''){this.tag=tag;this.className=cls;this.textContent=text;this.children=[];this.dataset={};}
    append(...nodes){this.children.push(...nodes);}
  }
  const host={pending:()=>false,selection:id=>[first,repeat,started,stopped].find(r=>r.attempt.attemptId===id)};
  const row=Function('host','node','button','tx','titleOf','entryPapers','SKILLS','hasListening',
    lift('renderCard')+'\nreturn renderCard;'
  )(host,(...args)=>new El(...args),(text,_id,_action,cls)=>new El('button',cls,text),
    (_ja,en)=>en,e=>e.titleEn,()=>[],{},()=>false);
  const inspect=(entry,rows)=>{
    const root=new El('main');
    row(root,entry,progress([entry],rows));
    return root.children[0].children[0].children.find(n=>n.className==='exam-row-aside')?.textContent;
  };
  assert.equal(inspect(one,[]),undefined);
  assert.equal(inspect(one,[first.attempt]),'0/'+first.score.totalItems);
  assert.equal(inspect(one,[repeat.attempt,first.attempt]),'1/'+repeat.score.totalItems);
  assert.equal(inspect(two,[started.attempt]),'In progress');
  assert.equal(inspect(two,[stopped.attempt]),undefined);
  assert.equal(inspect({...one,availability:{ready:false}},[first.attempt]),'Question review in progress');
});
