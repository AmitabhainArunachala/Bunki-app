import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
const P="prototypes/corridor/";
const mod=await import(resolve(P,'modules/daily-plan.mjs'));
function first(goal,item){
 const p=mod.buildDailyPlan({standingLimitMinutes:10,offeredMinutes:10,goals:[goal],dueItems:[{id:'first',due:true,minutes:10},{id:'second',due:true,minutes:10,...item}]});
 assert.equal(p.selected.length,1);assert.equal(p.unfinishedDue.length,1);return p.selected[0].id;
}
for(const v of ['weak',null,'',false,'   ']){
 test('tag '+JSON.stringify(v),()=>assert.equal(first({id:'real',weaknessTags:[v]},{tags:[v]}),v==='weak'?'second':'first'));
 test('id '+JSON.stringify(v),()=>assert.equal(first({id:v},{goalId:v}),v==='weak'?'second':'first'));
}
for(const d of [undefined,'decline','increase-today'])test('decision '+d,()=>{
 const p=mod.buildDailyPlan({standingLimitMinutes:20,offeredMinutes:20,optInMinutes:35,limitDecision:d,dueItems:[{id:'a',due:true,minutes:30},{id:'b',due:true,minutes:10}]});
 assert.equal(p.effectiveLimitMinutes,d==='increase-today'?35:20);assert.equal(p.standingLimitMinutes,20);assert.ok(p.selectedMinutes<=p.effectiveLimitMinutes);assert.equal(p.scheduleWrites,0);
});
test('no time means zero selections',()=>assert.equal(mod.buildDailyPlan({standingLimitMinutes:20,offeredMinutes:0,dueItems:[{id:'tiny',due:true,minutes:1}]}).selected.length,0));
test('small fractions over zero cannot become free extra work',()=>{
 const p=mod.buildDailyPlan({standingLimitMinutes:1,offeredMinutes:1,dueItems:[{id:'a',due:true,minutes:1},...Array.from({length:25},(_,i)=>({id:'i'+i,due:true,minutes:1e-15}))]});
 assert.equal(p.selected.length,1)
});
