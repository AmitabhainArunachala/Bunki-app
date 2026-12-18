import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {occurrenceSentence} from '../../prototypes/corridor/modules/second-encounter.mjs';
import {vocabularyOccurrence, passageReadingEvidence} from '../../prototypes/corridor/vendor/shared-study-engine/client/player/passage-reading-evidence.mjs';
import {sha256} from '../../prototypes/corridor/vendor/shared-study-engine/client/schema/event.mjs';

const read = name=>readFileSync(new URL('../../prototypes/corridor/'+name,import.meta.url),'utf8');
const src=read('modules/learner.mjs'),adapter=read('study-engine-adapter.mjs');
function fn(name){
 const a=src.indexOf('function '+name+'('),b=src.indexOf('\n}',a);
 assert.ok(a>=0&&b>a,name);
 return src.slice(a,b+2);
}
const dayKey=d=>[d.getFullYear(),d.getMonth(),d.getDate()].join('-');
const stamp=n=>new Date(2026,11,18-n,14).getTime();
const now=stamp(0);
const el=(tag,cls,text='')=>({
 tag,cls,dataset:{},children:[],listeners:{},attrs:{},hidden:false,
 set textContent(t){text=t;},get textContent(){return text+this.children.map(v=>typeof v==='string'?v:v.textContent).join('');},
 get shown(){return this.hidden?'':text+this.children.map(v=>typeof v==='string'?v:v.shown).join('');},
 append(...v){this.children.push(...v);},setAttribute(k,v){this.attrs[k]=v;},addEventListener(k,f){this.listeners[k]=f;},
});
const project=vm.runInNewContext('('+fn('meReviewEvidence')+')',{dayKey});
function practice(fields){
 const card={module:'n2',noteGuid:'synthetic-item',contractId:'vocabulary.read.v1',passageId:'sample',
   term:'人気',reading:'ひとけ',ja:'人通りの多い道も、夜は人気がない。',contentReady:true,
   player:{deckId:'n2',cardId:'sample',wordId:'example'},...fields};
 const k=card.taskKey=JSON.stringify([card.noteGuid,card.contractId,card.passageId]);
 card.contentRevision=sha256(card.ja);
 const task={taskKey:k,module:card.module,noteGuid:card.noteGuid,contract:card.contractId,
   contentRevision:card.contentRevision,passageId:card.passageId,card:{state:2}};
 const p={appliedSeq:21,pending:[],reviews:[],tasks:{[k]:task},outcomes:{}};
 const add=(n,rating,extra={})=>{
   const seq=p.reviews.length+1,id='event-'+seq;
   p.outcomes[id]={seq,provisional:false,status:'applied'};
   const review={id,seq,taskKey:k,at:stamp(n),dayStart:stamp(n)-14*3600000,rawRating:rating,effectiveRating:rating,
     undoneAt:null,threshold:{signalIds:[]},foregroundValid:true,module:'n2',...extra};
   p.reviews.push(review);return review;
 };
 const miss=add(4,1),home=add(1,3);
 const liveEntry=key=>key===k?card:null;
 const start=adapter.indexOf('    reviewOccurrence(entry) {'),end=adapter.indexOf('    entries(deckId)',start);
 const proof=start<0?null:vm.runInNewContext('({'+adapter.slice(start,end)+'}).reviewOccurrence',
   {liveEntry,sha256,vocabularyOccurrence,passageReadingEvidence});
 return {card,task,p,miss,home,add,proof,get:()=>project(p,liveEntry,now,proof)};
}
function line(item,wide=false){
 assert.ok(item?.source,'missing earned occurrence');
 const label=wide?el('p','source'):null;
 const book={contains:()=>true},host={};
 const show=vm.runInNewContext('('+fn('meCardText')+')',{el,occurrenceSentence,meBook:book,
    meReturnRows:new WeakMap(),meHost:()=>host,meBindings:new WeakMap([[book,{host}]]),meStillCurrent:()=>true,
    tx:(ja,en)=>en});
 const text=show(item,!wide,label);
 const button=label?.children[0];
 if(button)button.isConnected=true;
 return {text,button,mark:text.children.find(n=>n.tag==='mark')};
}
for(const [prefix,suffix,expected] of [
 ['雨かな？　夜の公園は','がない！　帰ろう。','　夜の公園は人気がない！'],
 ['雨かな！？友人は「','がない！」と言った。また明日！','友人は「人気がない！」と言った。'],
 ['𠮷田さんの話。ここには','がない。帰ろう。','ここには人気がない。'],
]){
 test('The return shows one exact sentence and unfolds the full printed passage: '+expected,()=>{
   const ja=prefix+'人気'+suffix,x=practice({ja}),before=JSON.stringify(x);
   const [item]=x.get().examples;
   const short=line(item),full=line(item,true);
   assert.equal(short.mark.textContent,'人気');assert.equal(short.text.shown,expected);
   assert.equal(full.text.shown,expected);assert.equal(full.text.textContent,ja);
   assert.equal(full.button.attrs['aria-expanded'],'false');
   full.button.listeners.click();assert.equal(full.text.shown,ja);assert.equal(full.button.attrs['aria-expanded'],'true');
   full.button.listeners.click();assert.equal(full.text.shown,expected);
   assert.equal(JSON.stringify(x),before);
 });
}
for(const [ruby,ok] of [[['にんき'],false],[['ひとけ'],true],[['ヒトケ'],true],[['ひと','け'],true],[['にん','き'],false]]){
 test('A complete sole reading witness is checked against the headword: '+ruby.join('・'),()=>{
   const x=practice({ja:'ここは人気がない。',rubySegments:[['ここは',''],...(ruby.length===1?[['人気',ruby[0],1]]:[['人',ruby[0],1],['気',ruby[1],1]]),['がない。','']]});
   const before=JSON.stringify(x.p),v=x.get();
   assert.equal(v.examples.length,Number(ok));assert.equal(v.count,2);assert.equal(JSON.stringify(x.p),before);
   if(ok)assert.equal(v.examples[0].source.form,'人気');
 });
}
test('Reusing a revision after changing the surrounding text cannot shift the return',()=>{
 const x=practice({});
 x.card.ja='昨日のこと。'+x.card.ja;
 assert.equal(x.get().examples.length,0);assert.equal(x.get().count,2);
});
test('An affix marker is visible in the label but silent in the source',()=>{
 const x=practice({term:'足',reading:'～そく',form:'足',ja:'靴を二足買った。',rubySegments:[['靴を二',''],['足','そく',1],['買った。','']]});
 const [item]=x.get().examples;
 assert.equal(item.reading,'～そく');assert.equal(line(item).mark.textContent,'足');
 x.card.rubySegments[1][1]='あし';
 assert.equal(x.get().examples.length,0);
});
test('An affix can include an adjacent complete kana row without extending the card address',()=>{
 const x=practice({term:'我',reading:'わが～',form:'我',ja:'我が国。',rubySegments:[['我','わ',1],['が',''],['国','くに'],['。','']]});
 const [item]=x.get().examples;
 assert.equal(item.reading,'わが～');assert.equal(line(item).mark.textContent,'我');
 x.card.rubySegments[1][2]=3;assert.equal(x.get().examples.length,0);
});
test('An inflected form speaks differently from its dictionary heading',()=>{
 const x=practice({term:'読む',reading:'よむ',form:'読んだ',ja:'すぐに読んだ。',rubySegments:[['すぐに',''],['読んだ','よんだ',1],['。','']]});
 const [item]=x.get().examples;
 assert.equal(item.reading,'よむ');assert.equal(line(item).mark.textContent,'読んだ');
});
test('Published markers disambiguate repeated 人気 after 𠮷 and the earlier にんき',()=>{
 const ja='𠮷田の店は人気だ。夜は人気がない。';
 const x=practice({ja,rubySegments:[['𠮷田の店は',''],['人気','にんき',3],['だ。夜は',''],['人気','ひとけ',1],['がない。','']]});
 const [item]=x.get().examples;
 assert.equal(item.source.start,ja.lastIndexOf('人気'));assert.equal(line(item).text.shown,'夜は人気がない。');
 x.card.rubySegments[3][1]='にんき';assert.equal(x.get().examples.length,0);
 assert.equal(x.get().count,2);
});
test('A later lapse, Undo and suspended or helped answers never manufacture study credit',()=>{
 const x=practice({});
 assert.equal(x.get().examples.length,1);
 const lapse=x.add(0,1);
 assert.equal(x.get().examples.length,0);assert.equal(x.get().count,3);
 lapse.undoneAt=stamp(0);assert.equal(x.get().examples.length,1);assert.equal(x.get().count,2);
 x.task.suspended=true;assert.equal(x.get().examples.length,0);x.task.suspended=false;
 x.home.threshold.signalIds.push('helper');assert.equal(x.get().examples.length,0);assert.equal(x.get().count,2);
});
