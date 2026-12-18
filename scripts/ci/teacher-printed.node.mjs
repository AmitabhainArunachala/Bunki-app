import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const bt=fileURLToPath(new URL('../../prototypes/corridor/',import.meta.url));
const read=file=>readFileSync(file,'utf8');
const fn=(name,code)=>{
  const i=code.indexOf('function '+name+'('),end=code.indexOf('\n}',i);
  assert.ok(i>=0&&end>i,name);
  return code.slice(code.slice(i-6,i)==='async '?i-6:i,end+2);
};
const module=name=>import('../../prototypes/corridor/modules/'+name+'.mjs');
const app=read(bt+'corridor.js');
const btfile=name=>import('../../prototypes/corridor/'+name+'.mjs');
{
 const defs=(path,names)=>names.split(' ').map(name=>fn(name,path?read(bt+'modules/'+path+'.mjs'):app)).join('\n');
 const cut=(text,a,b,start=0)=>{
   const i=text.indexOf(a,start),j=text.indexOf(b,i);
   assert.ok(i>=0&&j>i,a);return text.slice(i,j);
 };
 const dictionary=read(bt+'modules/dictionary.mjs');
 const real=[defs('teacher','activeTeacherContext teacherSentence'),defs('word-entry','takenContext'),
  defs('library','readerEntryNode readerChoiceMatch readerChoiceTokenHolds'),
  defs('dictionary','readingAsksIndex tokenReading lemmaTakesForm lemmaReading kanaIru readingForm readingToken readingTokenEntry teFormAnswer senseDoor readerCompoundEnd readerJoinedToken readerRenderedTokens glossaryCrossRefPlan'),
  ...['KATA_TO_HIRA_OFFSET','GODAN_ROW','LEMMA_NIDAN','LEMMA_ONBIN','READER_KANJI','READER_KANA'].map(name=>cut(app,'const '+name+' =',';')+';'),
  cut(dictionary,'const READER_COMPOUND_POS =',';')+';',
  app.includes('const tutorChoiceOwners =') ? cut(app,'const tutorChoiceOwners =','function renderTeacherContexts(') : '',
  defs('', 'contextFromTeacherNode resolveTeacherSource resolveReaderChoice readerReadingFits readerSummaryFor kataToHira'),
 ].join('\n');
 const handlers=cut(app,"  back.addEventListener('click', async () => {","  if (speakAvailable()) {",app.indexOf("back.id = 'teacher-source-return'"));
 const {occurrenceSentence}=await module('second-encounter'), tc=await btfile('teacher-context');
 const {READER_SENSE_OFFSETS}=await module('reader-sense-boundaries');
 const button=()=>({isConnected:true,addEventListener(t,f){assert.equal(t,'click');this.click=f;}});
 const noun=(s,r,b=s,p='名詞')=>({s,b,r,c:true,p});
 const blank=s=>({s});
 const row=(id,s,r)=>[id,s,r,'synthetic gloss',[s],[r],[],[],[],[],[],[0]];
 const sentence=()=>[noun('人気','にんき'),blank('の店に'),noun('人気','ひとけ'),blank('がない。')];
 async function scene(tokens=sentence(),index=2,dict={'人気':{r:'にんき',m:['popularity']}},target=tokens[index].b) {
   const p={tokens,source:'qa',id:'fixture',title:'声',pool:'original'};
   const D={passages:[p],archive:true,dict,dictionaryIndex:null};
   const S={teacherContexts:null,view:'ai',stack:[]};
   let opened,receiver,duringDigest=null,refresh=0,visits=[];
   const back=button(),open=button(), note={};
   const clone=x=>structuredClone(x);
   const mod={
     createTeacherContext:x=>tc.createTeacherContext(clone(x)),
     verifyTeacherContext:x=>tc.verifyTeacherContext(clone(x)),
     async digestText(text){const hash=await tc.digestText(text);duringDigest?.();return hash;},
   };
   const env=vm.createContext({S,D,recordEpoch:8,recordReady:n=>n===env.recordEpoch,
     occurrenceSentence,learnerSourceLabel:()=>p.id,teacherContextModule:mod,ensureTeacherContextModule:async()=>mod,
     TEACHER_ORIGINAL_CATALOGS:new Set([p.source]),TE_FORM_AUXILIARY:new WeakSet(),READER_SENSE_OFFSETS,
     READER_CHOICE_MAX:6,senseExpression:()=>null,senseNeighbours:()=>null,senseChoice:()=>null,dictionaryRowsForForm:()=>[],
     dictionaryReadingSummaries:()=>[],ensureDictionaryRowsForForm:key=>({then(f){receiver={key,f};}}),
     refreshWordSheet(){refresh++;},teacherSourceError:e=>e.message,back,note,biLabel:()=>open,
     actions:{append(){}},tx:(ja,en)=>en,learningSourceCaller:id=>({id}),preserveVisibleDrafts:()=>true,
     go(node){opened=node;S.stack.push(node)},openPassage(id,loc){visits.push([id,loc.index]);},
   });
   vm.runInContext(real,env);
   const context=await env.contextFromTeacherNode({t:'word',id:target,from:{passage:p.id,index}});
   S.teacherContexts={entries:[context],activeRef:context.id};
   env.context=context;
   vm.runInContext(handlers,env);
   return {S,D,p,env,context,open,back,visits,note,get opened(){return opened;},get refresh(){return refresh;},
     afterDigest(fn){duringDigest=fn;},
     async result(rows){
       assert.equal(opened?.readerChoice?.state,'pending');
       env.resolveReaderChoice(opened);assert.ok(receiver);
       await receiver.f(rows);
       return opened;
     }};
 }
 test('Tutor returns to the printed 人気 read ひとけ without changing the earlier にんき',async()=>{
   for(const [i,r] of [[2,'ひとけ'],[0,'にんき']]){
     const x=await scene(sentence(),i);
     const original=JSON.stringify(x.p);
     await x.open.click();
     assert.equal(x.opened?.reading||x.D.dict[x.opened.id]?.r,r);
     assert.equal(x.opened.from.index,i);x.S.stack.pop();
     await x.back.click();assert.deepEqual(x.visits,[['fixture',i]]);
     assert.equal(JSON.stringify(x.p),original);
   }
 });
 test('A real 読ん→読む lemma uses the 読む row, never its inflected spelling or a homograph',async()=>{
   const x=await scene([blank('手紙を'),noun('読ん','よん','読む','動詞'),blank('だ。')],1,{});
   await x.open.click();
   const n=await x.result([row('2','読む','よん'),row('3','読む','よむ')]);
   assert.equal(n.seq,'3');assert.equal(n.reading,'よむ');assert.equal(n.from.index,1);
 });
 test('A compound remains a single printed address, never its second token',async()=>{
   const tokens=[noun('空','くう'),noun('港','こう'),blank('に着いた。')];
   const dict={'空港':{r:'くうこう'}};
   const x=await scene(tokens,0,dict,'空港');await x.open.click();
   assert.equal(x.opened?.id,'空港');assert.equal(x.opened?.from.index,0);
   const y=await scene(tokens,1,dict,'港');await y.open.click();assert.equal(y.opened,undefined);
 });
 test('A separator shared between two sentences is validated like its printed line',async()=>{
   const tokens=[noun('雨','あめ'),blank('かな？　次は'),noun('雪','ゆき'),blank('だね！　また'),noun('明日','あした'),blank('。')];
   for(const [i,text] of [[0,'雨かな？'],[2,'　次は雪だね！'],[4,'　また明日。']]){
     const x=await scene(tokens,i,{'雨':{r:'あめ'},'雪':{r:'ゆき'},'明日':{r:'あした'}});
     assert.equal(x.context.quote,text);
     await x.open.click();assert.equal(x.opened?.from.index,i,x.note.textContent);x.S.stack.pop();
     await x.back.click();assert.deepEqual(x.visits,[['fixture',i]]);
   }
 });
 test('A newly digested partial or shifted quote is never an authorized token-index sentence',async()=>{
   const tokens=[noun('雨','あめ'),blank('かな？　次は'),noun('雪','ゆき'),blank('だね！　また'),noun('明日','あした'),blank('。')];
   const x=await scene(tokens,2,{'雪':{r:'ゆき'}});
   const {id,...payload}=structuredClone(x.context);
   for(const wrong of [{quote:'雪だね！'},{quote:'　次は雪'},{start:0},{end:5},{index:1}]){
     const forged=await tc.createTeacherContext({...payload,...wrong});
     await assert.rejects(()=>x.env.resolveTeacherSource(forged),/source-changed/u);
   }
 });
 for(const change of ['view','owner','passage','text','sheet','quote','context']){
   test('A stale Tutor action cannot overtake a change of '+change,async()=>{
     for(const action of ['open','back']){
       const x=await scene();
       x.afterDigest(()=>{
         if(change==='view')x.S.view='reader';
         if(change==='owner')x.env.recordEpoch++;
         if(change==='passage')x.D.passages=[structuredClone(x.p)];
         if(change==='text')x.p.tokens[0].s='別';
         if(change==='sheet')x.S.stack.push({t:'kanji',id:'人'});
         if(change==='context')x.S.teacherContexts.activeRef=null;
         if(change==='quote')x.S.teacherContexts.entries=[{...x.context,quote:'別の文。'}];
       });
       await x[action].click();
       assert.equal(x.opened,undefined,action);assert.deepEqual(x.visits,[],action);assert.equal(x[action].disabled,false);
     }
   });
 }
 for(const order of [['open','back'],['back','open']]){
   test('Overlapping actions keep the last intent '+order.join(' → '),async()=>{
     const x=await scene();
     await Promise.all(order.map(key=>x[key].click()));
     assert.equal(!!x.opened,order[1]==='open');assert.equal(x.visits.length,Number(order[1]==='back'));
   });
 }
 for(const change of ['token','choice','target','owner','covered','quote']){
   test('A cold dictionary answer cannot escape a change of '+change,async()=>{
     const x=await scene(sentence(),2,{});await x.open.click();
     const n=x.opened;
     assert.ok(n?.readerChoice,'Expected a dictionary choice for the exact occurrence');
     if(change==='token')x.p.tokens[2].r='にんき';
     if(change==='choice'){n.readerChoice.form='人気';n.readerChoice.reading='にんき';}
     if(change==='target')n.id='別';
     if(change==='owner')x.env.recordEpoch++;
     if(change==='covered')x.S.stack.push({id:'別'});
     if(change==='quote')x.afterDigest(()=>{x.p.tokens[3].s='がある。';});
     await x.result([row('1','人気','にんき'),row('2','人気','ひとけ')]);
     assert.equal(n.seq,undefined);
     assert.equal(x.refresh,change==='covered'?0:1);
   });
 }
}
