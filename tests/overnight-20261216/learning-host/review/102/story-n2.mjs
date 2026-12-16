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
const src=corridorDeclarations("modules/drift.mjs",["todaySkyWord"])+"\n"+corridorDeclarations('corridor.js',['TODAY_JA_WORD','TODAY_SKY_WORD','TODAY_SKY_CAP','TODAY_SKY_MISS_DAYS','todaySkyPicks','speakHost','srsReviewLogRow','validReviewRow','finiteNumber','nonEmptyString']);
const article=id=>JSON.parse(readFileSync(resolve(P+'/data/articles/'+id+'.json')));
const tech=article('global-voices-2026-07-28-65374'), market=article('bunki-graded-n4-market');
const now=Date.now()-60000,key='word:着実';
const {srsReviewLogRow:gradeRow,validReviewRow:valid}=runInNewContext(src+'\n;({srsReviewLogRow,validReviewRow})',{Date});
const grade=(k=key,t=now)=>Array.from(gradeRow(k,{state:0},{due:new Date(t+30000),stability:.25,difficulty:4,scheduled_days:0},1,new Date(t)));
const taps=(id,w='市場',t=now,gap=900000)=>[[t-gap,'tap','word:'+w,2,id],[t,'tap','word:'+w,2,id]];
const dict={'市場':{w:'市場',r:'いちば'},'着実':{w:'着実',r:'ちゃくじつ'},'行く':{w:'行く',r:'いく'},'終える':{w:'終える',r:'おえる'}};
function run({story=null,passages=[tech,market],obslog=[],revlog=[],active=null,taken=[],marks=[],noModules=false,refuse=false}={}){
 const S={taken,revlog,obslog,readDone:{},suspended:{},assessmentLearning:null};
 const before=JSON.stringify(S);
 const calls={queries:[],logs:[]};
 const today=taken.length?{order:taken}:null;
 const ctx={Date,Math,Set,Map,Array,Object,String,Number,RegExp,JSON,S,D:{dict,passages,kanjiWords:{}},scheduler:{},assessmentLearningModule:null,
 identityContract:noModules?null:{...original,resolveOccurrenceReading(args){calls.queries.push({word:args.word,fallback:args.fallbackReadings,reading:args.occurrence?.reading});return original.resolveOccurrenceReading(args)}},
 learnerProjectionContract:noModules?null:{...projection,project(args){calls.logs.push(args.revlog===S.revlog);if(refuse)throw Error('diagnostic');return projection.project(args)}},
 srsKey:(t,id)=>t+':'+id,todaySkyDeckMisses:()=>[],todaySkyWhy:kind=>kind,notYetMarks:()=>marks,todayKanji:()=>[],todayQueue:()=>today,todayWordOfDay:()=>null,todayReadPick:()=>story,lookup:w=>dict[w]||null,
 tokenReading:t=>t?.r||'',speakSentence:()=>null,appendJapaneseLookup:()=>null,openSlip:()=>null,readingToken:t=>t,wordSaveFacts:()=>null,wordCaptureState:()=>null,saveOne:()=>null,toggleWordSave:()=>false,tx:(_,en)=>en,bi:()=>false,render:()=>{},ensureArticle:async()=>{}};
 const {todaySkyPicks,speakHost}=runInNewContext(src+'\n;({todaySkyPicks,speakHost})',ctx);
 const sky=todaySkyPicks('',today,story),learning=speakHost().learning(active),plants=selectPlants(learning);
 assert.equal(JSON.stringify(S),before);
 return {sky,learning,plants,calls};
}
const matches=(a,w='市場')=>a.filter(p=>p.word===w);
const plant=(x,w)=>matches(x.plants,w)[0];
const none=(x,w='市場')=>{for(const a of [x.learning.picks,x.learning.articleTaps,x.plants])assert.equal(matches(a,w).length,0,'unresolved contextual suggestion leaked for '+w)};

const word='市場',unique={id:'tech',readingFacets:{forms:[word]},tokens:[{s:word,b:word,r:'しじょう'}]};
for(const [n,story,tapCount,want] of [
 ['single non-story',null,1,'looked'],
 ['single same story',unique,1,'read'],
 ['mixed story',{...unique,tokens:[...unique.tokens,{s:word,b:word,r:'いちば'}]},2,null],
 ['empty story',{...unique,tokens:[]},2,null],
 ['repeated same story',unique,2,'looked']
]){
 test(n,()=>{
  const p=story||unique;
  const x=run({passages:[p],obslog:taps(p.id).slice(0,tapCount),story:story?{passage:p}:null,active:p.id});
  const m=plant(x),sky=matches(x.sky)[0],tap=matches(x.learning.articleTaps)[0];
  console.log(JSON.stringify({n,sky:sky&&[sky.kind,sky.reading],tap:tap?.reading,plant:m&&[m.kind,m.reading]}));
  if(want===null){none(x);return}
  assert.equal(m?.kind,want);assert.equal(m?.reading,'しじょう');
  if(story)assert.equal(sky?.reading,'しじょう');
 });
}
