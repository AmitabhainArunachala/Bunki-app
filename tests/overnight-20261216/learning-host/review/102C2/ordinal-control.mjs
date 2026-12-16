import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const P='prototypes/corridor', load=rel=>import(pathToFileURL(resolve(rel)));
const {corridorDeclarations}=await load('tools/corridor-declarations.mjs');
const original=await load(P+'/contracts/identity/identity.mjs');
const projection=await load(P+'/contracts/learner-projection/projection.mjs');
const {selectPlants}=await load(P+'/speak-core.mjs');
const src=corridorDeclarations('corridor.js',['TODAY_JA_WORD','TODAY_SKY_WORD','TODAY_SKY_CAP','TODAY_SKY_MISS_DAYS','todaySkyPicks','speakHost','srsReviewLogRow','validReviewRow','finiteNumber','nonEmptyString']);
const article=id=>JSON.parse(readFileSync(resolve(P+'/data/articles/'+id+'.json')));
const tech=article('global-voices-2026-07-28-65374'), market=article('bunki-graded-n4-market');
const now=Date.now()-60000,key='word:着実';
const {srsReviewLogRow:gradeRow,validReviewRow:valid}=runInNewContext(src+'\n;({srsReviewLogRow,validReviewRow})',{Date});
const grade=(k=key,t=now)=>Array.from(gradeRow(k,{state:0},{due:new Date(t+30000),stability:.25,difficulty:4,scheduled_days:0},1,new Date(t)));
const taps=(id,w='市場',t=now,gap=900000)=>[[t-gap,'tap','word:'+w,2,id],[t,'tap','word:'+w,2,id]];
const dict={'市場':{w:'市場',r:'いちば'},'着実':{w:'着実',r:'ちゃくじつ'},'行く':{w:'行く',r:'いく'},'終える':{w:'終える',r:'おえる'}};
function run({passages=[tech,market],obslog=[],revlog=[],active=null,taken=[],marks=[],noModules=false,refuse=false}={}){
 const S={taken,revlog,obslog,readDone:{},suspended:{},assessmentLearning:null};
 const before=JSON.stringify(S);
 const calls={queries:[],logs:[]};
 const today=taken.length?{order:taken}:null;
 const ctx={Date,Math,Set,Map,Array,Object,String,Number,RegExp,JSON,S,D:{dict,passages,kanjiWords:{}},scheduler:{},assessmentLearningModule:null,
 identityContract:noModules?null:{...original,resolveOccurrenceReading(args){calls.queries.push({word:args.word,fallback:args.fallbackReadings,reading:args.occurrence?.reading});return original.resolveOccurrenceReading(args)}},
 learnerProjectionContract:noModules?null:{...projection,project(args){calls.logs.push(args.revlog===S.revlog);if(refuse)throw Error('diagnostic');return projection.project(args)}},
 srsKey:(t,id)=>t+':'+id,todaySkyDeckMisses:()=>[],todaySkyWhy:kind=>kind,notYetMarks:()=>marks,todaySkyWord:()=>true,todayKanji:()=>[],todayQueue:()=>today,todayWordOfDay:()=>null,todayReadPick:()=>null,lookup:w=>dict[w]||null,
 tokenReading:t=>t?.r||'',speakSentence:()=>null,appendJapaneseLookup:()=>null,openSlip:()=>null,readingToken:t=>t,wordSaveFacts:()=>null,wordCaptureState:()=>null,saveOne:()=>null,toggleWordSave:()=>false,tx:(_,en)=>en,bi:()=>false,render:()=>{},ensureArticle:async()=>{}};
 const {todaySkyPicks,speakHost}=runInNewContext(src+'\n;({todaySkyPicks,speakHost})',ctx);
 const sky=todaySkyPicks('',today,null),learning=speakHost().learning(active),plants=selectPlants(learning);
 assert.equal(JSON.stringify(S),before);
 return {sky,learning,plants,calls};
}
const cases=[
 ['no review history', [], 0, []],
 ['canonical old plus same-key grade and one Undo', [grade(key,now-35*86400000),grade(),[now+1,key,0,1]],0,[]],
 ['wrong key and unrelated valid miss',[grade(),grade('word:意識'),[now+1,'word:違う',0,0]],1,['着実','意識']],
 ['stale target, duplicate Undo and unrelated valid miss',[grade(),grade('word:意識'),[now+1,key,0,0],[now+2,key,0,0],[now+3,key,0,20]],2,['意識']],
];
test('N2 projection receives intact stored grade array, exposes count and never invents a revocation',()=>{
 for(const [label,rows,count,words] of cases){
  assert.ok(rows.every(valid),label);
  const projected=projection.project({revlog:rows}).evidence.revlog;
  assert.equal(projected.skippedIndices.length,count,label);
  const {sky,learning,calls}=run({revlog:rows}); assert.ok(calls.logs.length===2&&calls.logs.every(Boolean),label);
  for(const picks of [sky,learning.picks])assert.deepEqual(Array.from(picks).filter(p=>p.kind==='missed').map(p=>p.word).sort(),[...words].sort(),label);
 }
});
test('N2 a skipped row is diagnosable to the local Sky caller, independent reasons and ordinary serialization intact',()=>{
 for(const [label,rows,count] of cases.slice(2).concat(cases.slice(0,2))){
  const {sky,learning}=run({revlog:rows,marks:[{key:'word:市場',at:now}]});
  assert.equal(sky.reviewSkippedCount,count,label);
  assert.equal(Object.prototype.propertyIsEnumerable.call(sky,'reviewSkippedCount'),false);
  assert.ok(sky.some(x=>x.word==='市場'&&x.kind==='unknown'));
  assert.ok(!/reviewSkippedCount|skippedIndices/.test(JSON.stringify([sky,learning])));
 }
});
