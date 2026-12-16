import {test} from 'node:test';import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const r=await import(pathToFileURL(process.cwd()+'/prototypes/corridor/contracts/return/return.mjs'));
const direct=r.createAttemptReturn({attemptId:'due-1',cardKey:'word:意識',object:'entry:1158360:意識|いしき',origin:{surface:'review',paragraph:0},task:{taskId:'reading-1',prompt:'意識',modality:'reading-recognition',revealed:false},focus:{target:'entry'},scroll:{x:0,y:74},queue:{ids:['word:意識'],index:0},drafts:[],runs:[]});
const failed=r.recordAttemptInterruption(r.enterAttemptDetour(direct,{kind:'scene',surface:'world',target:'word:組織'}),{kind:'failed-load',reason:'offline-asset-miss',target:'word:組織',at:1100});
const wire=r.serializeAttemptReturn(failed);
test('positive control reproduces explicit failure, interruption, target, reasons and ungraded state',()=>{
 assert.deepEqual(r.restoreAttemptReturn(wire),failed);assert.equal(failed.graded,false);assert.equal(failed.answerExposed,false);
 assert.deepEqual(failed.failures,failed.interruptions);assert.equal(failed.failures[0].reason,'offline-asset-miss');
});
test('positive control rejects explicit grade and no interruption flag with a failed load',()=>{
 const data=JSON.parse(wire);assert.throws(()=>r.restoreAttemptReturn(JSON.stringify({...data,graded:true})));
 assert.throws(()=>r.restoreAttemptReturn(JSON.stringify({...data,interrupted:false})));
});
for(const [label,change] of [
 ['lost explicit failure although failed-load still exists',s=>s.failures=[]],
 ['different reason for the same failure',s=>s.failures[0].reason='unrelated'],
 ['different target for the same failure',s=>s.failures[0].target='word:別'],
 ['unmatched duplicate failure',s=>s.failures.push({...s.failures[0]})],
]){
 test('restoration refuses '+label,()=>{
   const data=JSON.parse(wire);change(data);
   assert.throws(()=>r.restoreAttemptReturn(JSON.stringify(data)));
 });
}
test('direct vs exposure survives a real interruption without unintentional grades',()=>{
 const exposure={kind:'answer-reveal',target:'word:意識',source:'gloss-help',exposedAnswer:true};
 const assisted=r.recordAttemptHelp(failed,exposure);exposure.exposedAnswer=false;
 assert.equal(assisted.help[0].exposedAnswer,true);
 assert.deepEqual(r.restoreAttemptReturn(r.serializeAttemptReturn(assisted)),assisted);
 assert.equal(assisted.graded,false);
});
test('answer-reveal with omitted exposure cannot silently record an unexposed answer',()=>{
 let x;try{x=r.recordAttemptHelp(direct,{kind:'answer-reveal',target:'word:意識',source:'gloss-help'})}catch{return}
 assert.equal(x.answerExposed,true);
});
test('omitted exposure while creating an ungraded reading attempt is preserved on normal inputs',()=>assert.equal(direct.answerExposed,false));
