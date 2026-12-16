import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
const P="prototypes/corridor/";
const {classifyAttemptResponse:c}=await import(resolve(P+"contracts/return/return.mjs"));
test('N2 compare all observation, caller, success and tutor permutations',()=>{
 let n=0;
 for(const word of ["組織","街","緑茶"])for(const inReply of [true,false])for(const inPrompt of [true,false])
 for(const tutor of [true,false,undefined,"false"])for(const success of [true,false,undefined,1])
 for(const signal of ["absent",true,false,undefined,null,1,"true"]){
  let data={targetWord:word,promptText:inPrompt?word+"では？":"どこですか？",replyText:inReply?"これは"+word+"です。":"近所の人たちです。",tutorSuppliedTarget:tutor,conversationalSuccess:success};
  if(signal!=="absent") data.targetUsed=signal;
  const before=structuredClone(data), out=c(data);
  assert.deepEqual(before,data);assert.ok(Object.isFrozen(out));
  const measured=inReply&&success===true&&typeof tutor==="boolean"&&(signal==="absent"||signal===true);
  assert.equal(out.targetInReply,inReply);assert.equal(out.targetInPrompt,inPrompt);
  assert.equal(out.targetMeasured,measured);
  assert.equal(out.evidenceKind,!measured?"unmeasured":inPrompt||tutor?"prompted":"independent");
  assert.equal(out.independentEvidence,measured&&!tutor&&!inPrompt);
  assert.equal(out.createsGrade,false);assert.equal(out.countsAsFailure,false);
  n++;
 }
 console.log("N2",n,"permutations");
});
test('N2 literal resemblance without caller support cannot rescue invalid inputs',()=>{
 const nominal={targetWord:"橋",promptText:"どんな景色？",replyText:"橋が見えます。",targetUsed:true,conversationalSuccess:true,tutorSuppliedTarget:false};
 for(const field of ["targetWord","promptText","replyText"])for(const bad of [null,"",undefined," ","  \n ",1,{}]){
 const out=c({...nominal,[field]:bad});assert.equal(out.evidenceKind,"unmeasured");assert.equal(out.createsGrade,false)}
 const q=c({...nominal,replyText:"「橋」って何ですか。",targetUsed:false});assert.equal(q.targetInReply,true);assert.equal(q.evidenceKind,"unmeasured");
});
