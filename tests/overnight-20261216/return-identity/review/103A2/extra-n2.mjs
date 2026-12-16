import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const r=await import(pathToFileURL(process.cwd()+'/prototypes/corridor/contracts/return/return.mjs'));
const due={attemptId:'d01',cardKey:'word:意識',object:'entry:1158360:意識|いしき',origin:{surface:'review',paragraph:0},task:{taskId:'reading-1',prompt:'意識',modality:'reading-recognition',revealed:false},focus:{target:'entry'},scroll:{x:0,y:74},queue:{ids:['word:意識'],index:0},drafts:[],runs:[]};
const event={kind:'failed-load',at:10,reason:'article-offline',target:'word:組織',detail:{source:'packaged',facts:[1,2]}};
const open=r.createAttemptReturn(due);
const round=s=>r.restoreAttemptReturn(r.serializeAttemptReturn(s));
test('nested fields, exact duplicate positions and complete explicit arrays',()=>{
 const double=structuredClone([event,event]);
 const interruptions=[double[0],{kind:'dismiss',reason:'normal'},double[1]];
 const s=r.createAttemptReturn({...due,failures:double,interruptions});
 assert.deepEqual(s.failures,[event,event]);assert.deepEqual(round(s),s);
 double[0].detail.facts.push(3);assert.equal(s.interruptions[0].detail.facts.length,2);
 const bad=JSON.parse(r.serializeAttemptReturn(s));bad.failures[0].detail.facts.reverse();
 assert.throws(()=>r.restoreAttemptReturn(JSON.stringify(bad)));
 for(const [a,b] of [[null,[]],[[],null],[[event],[]],[[],[event]],[[event],[{...event,detail:{}}]]])assert.throws(()=>r.createAttemptReturn({...due,failures:a,interruptions:b}));
});
test('absent view correctly derives failure subset and exact non-exposing benign interruption',()=>{
 const s=r.createAttemptReturn({...due,interruptions:[{kind:'permission-granted',reason:'normal'},event]});
 assert.deepEqual(round(s).failures,[event]);assert.equal(s.graded,false);
});
test('real reveal followed by unloaded detour then ordinary hint remains exposed',()=>{
 const h={kind:'answer-reveal',target:'word:意識',source:'gloss-help'};
 const s=r.recordAttemptHelp(open,h);
 const t=r.recordAttemptHelp(r.recordAttemptInterruption(s,event),{...h,kind:'hint',exposedAnswer:false});
 const back=round(t);assert.equal(back.answerExposed,true);assert.equal(back.graded,false);assert.equal(back.help[0].exposedAnswer,true);
 assert.throws(()=>r.restoreAttemptReturn(JSON.stringify({...back,answerExposed:false})));
 assert.throws(()=>r.createAttemptReturn({...due,help:[{...h,exposedAnswer:false}]}));
});
const ok={targetWord:'組織',promptText:'何を作ったのですか。',replyText:'新しい組織を作った。',tutorSuppliedTarget:false,conversationalSuccess:true};
test('valid use and prompted control with explicit attestation',()=>{
 assert.equal(r.classifyAttemptResponse({...ok,targetUsed:true}).independentEvidence,true);
 assert.equal(r.classifyAttemptResponse({...ok,targetUsed:true,promptText:'組織ですか。'}).evidenceKind,'prompted');
});
test('caller explicitly denies use, including quote and irrelevant proper name, no inference',()=>{
 for(const reply of ['「組織」ってどういう意味ですか。','組織株式会社です。']){
 for(const targetUsed of [false,'yes',0,null,undefined]){
 const s=r.classifyAttemptResponse({...ok,targetUsed,replyText:reply});
 assert.equal(s.targetInReply,true);assert.equal(s.targetMeasured,false);assert.equal(s.independentEvidence,false);
 assert.equal(s.createsGrade,false);assert.equal(s.countsAsFailure,false);
 }}
});
test('explicit true cannot turn a completely different reply into evidence of the target',()=>{
 const s=r.classifyAttemptResponse({...ok,replyText:'近所の人たちです。',targetUsed:true});
 assert.equal(s.targetInReply,false);assert.equal(s.independentEvidence,false);
 assert.equal(s.targetMeasured,false);assert.equal(s.evidenceKind,'unmeasured');
});

