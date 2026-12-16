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
const matches=(a,w='市場')=>a.filter(p=>p.word===w);
const plant=(x,w)=>matches(x.plants,w)[0];
const none=(x,w='市場')=>{for(const a of [x.learning.picks,x.learning.articleTaps,x.plants])assert.equal(matches(a,w).length,0,'unresolved contextual suggestion leaked for '+w)};
test('bank only is sentence practice, not a missing article',()=>{
 const x=run({obslog:taps('bank')});
 assert.equal(plant(x)?.kind,'looked');assert.equal(plant(x).reading,'いちば');assert.equal(matches(x.sky).length,1);
});
for(const subtype of ['unknown','unloaded','empty-reading','unrelated','conflicting']){
 test(subtype+' source must never use dictionary-first',()=>{
 const p={id:subtype};
 if(subtype==='empty-reading')p.tokens=[{s:'市場',b:'市場',r:''}];
 if(subtype==='unrelated')p.tokens=[{s:'市場経済',b:'市場経済',r:'しじょうけいざい'}];
 if(subtype==='conflicting')p.tokens=[{s:'市場',b:'市場',r:'しじょう'},{s:'市場',b:'市場',r:'いちば'}];
 const x=run({passages:subtype==='unknown'?[]:[p],obslog:taps(p.id),active:p.id});
 none(x);
 });
}
test('active tech before later bank taps reaches selectPlants once',()=>{
 const x=run({active:tech.id,obslog:[...taps(tech.id,'市場',now-3600000),...taps('bank')]});
 assert.equal(matches(x.plants).length,1);assert.equal(plant(x)?.reading,'しじょう');assert.equal(matches(x.learning.picks)[0]?.reading,'しじょう');
});
test('active tech and more recent physical market do not mix',()=>{
 const obslog=[...taps(tech.id,'市場',now-3600000),...taps(market.id)];
 for(const [id,r] of [[market.id,'いちば'],[tech.id,'しじょう']]){
 const x=run({obslog,active:id}); assert.equal(plant(x)?.reading,r); assert.equal(matches(x.plants).length,1);
 }
});
test('exact held cue and legitimate due work survive unavailable article',()=>{
 const held={id:'市場',t:'word',label:'市場',cueReading:'しじょう'};
 const x=run({taken:[held],obslog:taps('unknown'),active:'unknown'});
 assert.equal(plant(x)?.kind,'due');assert.equal(plant(x)?.reading,held.cueReading);assert.equal(matches(x.plants).length,1);
});
for(const [w,s,r,lemma] of [['行く','行き','いき','いく'],['終える','終え','おえ','おえる']]){
 test('public inflection '+s+' cannot assign surface reading to '+w,()=>{
 assert.ok(market.tokens.some(t=>t.s===s&&t.b===w&&t.r===r));
 const x=run({obslog:taps(market.id,w),active:market.id});
 for(const a of [x.sky,x.learning.picks,x.learning.articleTaps,x.plants])for(const m of matches(a,w)){
 assert.notEqual(m.reading,r,'inflected reading surfaced on lemma');
 if(m.reading)assert.equal(m.reading,lemma);
 }
 });
}
test('no fallback array or explicit reading is supplied from a bare tap',()=>{
 const x=run({active:tech.id,obslog:taps(tech.id)});
 assert.ok(x.calls.queries.some(q=>q.word==='市場'));
 for(const q of x.calls.queries){assert.ok(!q.fallback?.length);assert.ok(!q.reading)}
});
test('close taps must not trigger looked sky suggestion',()=>{
 const x=run({obslog:taps(tech.id,'市場',now,599999)});
 assert.equal(matches(x.sky).length,0);assert.equal(matches(x.learning.picks).length,0);
});
test('full original unfiltered revlog including older row at index 0',()=>{
 const rows=[grade('word:意識',now-86400000*25),grade(),[now+1,key,0,1]];
 assert.ok(rows.every(valid));
 const x=run({revlog:rows});
 assert.ok(x.calls.logs.length&&x.calls.logs.every(Boolean));assert.equal(plant(x,'着実'),undefined);
 assert.equal(projection.project({revlog:rows.slice(1)}).evidence.revlog.misses.length,1);
});
for(const mode of ['noModules','refuse'])test('independent reason survives '+mode,()=>{
 const x=run({[mode]:true,revlog:[grade(),[now+1,key,0,0]],marks:[{key,at:now}]});
 assert.equal(plant(x,'着実')?.kind,'unknown');
});
test('unavailable identity cannot reconstruct article evidence',()=>{
 none(run({noModules:true,active:tech.id,obslog:taps(tech.id)}));
});
test('row shape validates a forward or wrong-key Undo, no skipped diagnostic in B2',()=>{
 const a=[grade(),[now+1,key,0,12]],b=[grade(),[now+1,'word:意識',0,0]];
 for(const rows of [a,b]){
 assert.ok(rows.every(valid));const view=projection.project({revlog:rows}).evidence.revlog;
 assert.equal(view.misses.length,1);assert.equal(view.revokedIndices.length,0);
 assert.ok(!valid([now,key,0,-1]));assert.ok(!valid([now,key,0,0,1]));
 }
});

