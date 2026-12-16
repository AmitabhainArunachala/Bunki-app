import {test} from 'node:test';import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const r=await import(pathToFileURL(process.cwd()+'/prototypes/corridor/contracts/return/return.mjs'));
const due={attemptId:'due-1',cardKey:'word:意識',object:'entry:1158360:意識|いしき',origin:{surface:'review',paragraph:0},task:{taskId:'reading-1',prompt:'意識',modality:'reading-recognition',revealed:false},focus:{target:'entry'},scroll:{x:0,y:74},queue:{ids:['word:意識'],index:0},drafts:[],runs:[]};
const direct=r.createAttemptReturn(due), reveal={kind:'answer-reveal',target:'word:意識',source:'gloss-help',exposedAnswer:false};
function refuseOrExposed(fn){let result;try{result=fn()}catch{return}assert.equal(result.answerExposed,true);assert.equal(result.help.at(-1).exposedAnswer,true)}
test('ordinary hint may be non-exposing',()=>assert.equal(r.recordAttemptHelp(direct,{...reveal,kind:'hint'}).answerExposed,false));
test('answer reveal false on help cannot lower exposure',()=>refuseOrExposed(()=>r.recordAttemptHelp(direct,reveal)));
test('answer reveal false on creation cannot lower exposure',()=>refuseOrExposed(()=>r.createAttemptReturn({...due,help:[reveal],directReview:false,answerExposed:false})));
test('answer reveal false on restore cannot lower exposure',()=>{
 const s=JSON.parse(r.serializeAttemptReturn(r.recordAttemptHelp(direct,{...reveal,exposedAnswer:true})));
 s.help[0].exposedAnswer=false;s.answerExposed=false;
 refuseOrExposed(()=>r.restoreAttemptReturn(JSON.stringify(s)));
});
const fail={kind:'failed-load',reason:'offline-asset-miss',target:'word:組織',at:1100};
for(const kind of ['dismiss','permission-granted','interrupted']){
 test('interruption '+kind+' leaves exactly the two explicit failed-load entries',()=>{
 const s=[fail,{kind,reason:'ordinary',at:1100},fail].reduce(r.recordAttemptInterruption,direct);
 const x=r.restoreAttemptReturn(r.serializeAttemptReturn(s));assert.equal(x.interruptions.length,3);assert.deepEqual(x.failures,[fail,fail]);assert.equal(x.graded,false);
 }) 
}
const spontaneous={targetWord:'組織',promptText:'ボランティア活動は、誰がまとめているんですか。',replyText:'地域の組織がまとめています。',tutorSuppliedTarget:false,conversationalSuccess:true};
test('explicit unprompted success and tutor-supplied control',()=>{assert.equal(r.classifyAttemptResponse(spontaneous).independentEvidence,true);assert.equal(r.classifyAttemptResponse({...spontaneous,tutorSuppliedTarget:true}).independentEvidence,false)});
for(const [label,input] of [
 ['unsuccessful quoted help request',{replyText:'「組織」ってどういう意味ですか。',conversationalSuccess:false}],
 ['unknown success',{conversationalSuccess:undefined}],
 ['missing cue provenance',{tutorSuppliedTarget:undefined}],
 ['malformed cue provenance',{tutorSuppliedTarget:'false'}],
 ['absent prompt context',{promptText:undefined}],
 ['invalid prompt context',{promptText:42}]
]){
 test('no independent credit for '+label,()=>{
 let x;try{x=r.classifyAttemptResponse({...spontaneous,...input})}catch{return}
 assert.equal(x.createsGrade,false);assert.equal(x.countsAsFailure,false);assert.equal(x.independentEvidence,false)
 })
}
