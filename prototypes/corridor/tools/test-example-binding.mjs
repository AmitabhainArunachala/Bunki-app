import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createWordExamples} from '../modules/word-examples.mjs';
const read = name=>readFileSync(new URL(name,import.meta.url),'utf8');
const app=read('../corridor.js'), dict=read('../modules/dictionary.mjs'), worlds=read('../modules/worlds.mjs');
const get=(s,n)=>{
  const start=s.indexOf('function '+n+'(');
  assert.ok(start>=0,n);
  return s.slice(start,s.indexOf('\n}',start)+2);
};
function exec(s,n,deps={}) {
  return Function(...Object.keys(deps),get(s,n)+'\nreturn '+n+';')(...Object.values(deps));
}
const word='明日';
const token=(s,r=s)=>({s,b:s,c:true,r,p:'名詞',f:[{t:s,r}]});
const kana=s=>s.replace(/[ァ-ヶ]/gu,ch=>String.fromCharCode(ch.charCodeAt(0)-96));
const tokens=()=>[token(word,'あす'),token('も'),token(word,'あした'),token('。')];
const source=()=>({id:'short',title:'A short text',file:'short.json',tokens:tokens()});
function setup(){
  const article=source(), calls=[];
  const D={passages:[article],dict:{[word]:{r:'あした'}}};
  const desk=D.exampleDesk=createWordExamples({defaultEntry:()=>({reading:'あした'}),generation:()=>1,
    allowed:()=>true,article:id=>id===article.id?article:null,
    resolve:async q=>{
      calls.push(q);
      const targetOffset=q.reading==='あす'?0:2;
      return {exact:[{fit:'exact',reading:q.reading,seq:'1',targetOffset,tokens:tokens(),
        start:0,index:targetOffset,passage:'short'}],alternate:[],complete:true};
    },
  });
  const h={D,kataToHira:kana,tokenReading:t=>t.r,READER_KANA:/^[ぁ-ん]+$/u,
    articleEnglish:exec(app,'articleEnglish'),exampleReadingStem:exec(dict,'exampleReadingStem',{kataToHira:kana}),
    exampleKanji:exec(dict,'exampleKanji'),exampleOwnRows:()=>[],dictionaryRowBySeq:()=>null,
    learnerSourceLabel:p=>p.title,readerRenderedTokens:p=>p.tokens.map((token,index)=>({token,index})),glossaryCrossRefPlan:()=>null};
  h.exampleIdentity=exec(dict,'exampleIdentity',h);
  h.exampleTokenIsWord=exec(dict,'exampleTokenIsWord',h);
  // no reader beside this text: the place is what its token says
  h.readingToken=t=>t;h.wordStandsAt=exec(dict,'wordStandsAt',h);
  const ensure=Function('D','window','async '+get(app,'ensureBankExamples')+'\nreturn ensureBankExamples;')(D,{});
  return {article,D,calls,desk,ensure,
    match:exec(dict,'reviewTokenMatcher',h), find:exec(dict,'findExamples',h),
    web:exec(worlds,'wwPassages',h),settled:exec(app,'exampleSearchSettled',{D,window:{}}),
    own:exec(app,'ownSentenceExample',h)};
}
test('a warm title is never a cold answer, and the word web and dictionary consult the same service',async()=>{
  const {find,ensure,web,calls}=setup();
  assert.deepEqual(find(word),[]);assert.deepEqual(web(word),[]);
  await ensure(word);
  assert.equal(calls.length,1);
  assert.equal(find(word)[0].targetOffset,2);
  assert.deepEqual(web(word),find(word));
  const deep={id:word,reading:'あす'};
  assert.deepEqual(find(word,4,deep),[]);
  await ensure(word,deep);
  assert.equal(find(word,4,deep)[0].targetOffset,0);
  assert.equal(find(word)[0].targetOffset,2);
});
test('a review, unavailable answer and probe cannot borrow the search hit or its readiness',async()=>{
  const {find,ensure,match,calls,settled}=setup();
  await ensure(word);
  const answer={status:'available',source:'core',reading:'あす',head:word};
  const matches=match(word,answer);
  assert.equal(settled(word,matches),false);
  assert.deepEqual(find(word,4,null,matches),[]);
  await ensure(word,null,matches);
  assert.equal(calls[1].purpose,'reading');
  assert.equal(calls[1].reading,'あす');
  assert.equal(settled(word,match(word,answer)),true);
  assert.equal(find(word,4,null,matches)[0].targetOffset,0);
  const missing=match(word,null);
  assert.deepEqual(await ensure(word,null,missing),[]);
  assert.equal(calls.length,2);
  assert.equal(settled(word,missing),true);
  assert.match(app,/D\.exampleDesk\?\.forAnswer\(probeMatches, probeAnswer\)/);
  assert.match(app,/ensureBankExamples\(it\.w, null, probeMatches\)/);
  assert.match(get(app,'preparePendingReviewOnBoot'),/ensureBankExamples\(item\.id, null, matches\)/);
});
test('the source of the second occurrence cannot be inherited by a neighbour or another reading',()=>{
  const {own,article}=setup();
  const node={id:word,reading:'あした',from:{passage:article.id,index:2}};
  assert.equal(own(node).targetOffset,2);
  assert.equal(own({...node,from:{...node.from,index:1}}),null);
  assert.equal(own({...node,reading:'あす'}),null);
  article.tokens[2].sense={seq:'2',k:0};
  assert.equal(own({...node,seq:'3'}),null);
  assert.equal(own({...node,sense:{seq:'2',k:1}}),null);
});
test('the single sentence retains its exact occurrence and authenticated bank address',()=>{
  const state={};const h={el:()=>({setAttribute(){},addEventListener:(_,fn)=>state.open=fn}),
    tx:x=>x,go:node=>state.node=node};
  const door=exec(worlds,'sentenceDoor',h);
  const bank={bank:true,sid:8,tokens:tokens(),targetOffset:2,credit:{licence:'test'}};
  door(bank,word);state.open({stopPropagation(){}});
  assert.equal(state.node.targetOffset,2);
  assert.equal(state.node.bank,true);assert.equal(state.node.sid,8);
  assert.equal(state.node.credit.licence,'test');
  const {bank:flag,...plain}=bank;
  door(plain,word,0);state.open({stopPropagation(){}});
  assert.equal(state.node.sid,undefined);assert.equal(state.node.targetOffset,0);
});
test('the local binding ships in both shells, alternatives remain opt-in and partial loads offer recovery',()=>{
  for(const s of [read('../sw.js'),read('../../../scripts/build-corridor-site.mjs')])
    for(const n of ['word-examples','public-examples','example-library'])
      assert.ok(s.includes("'modules/"+n+".mjs'"),n);
  assert.match(app,/D\.exampleDesk = createPublicExamples\(/);
  assert.match(app,/!personalHost && !recordDeparted && !staleTab/);
  assert.match(app,/D\.exampleDesk\.retry\(node\.id, node\)/);
  assert.match(app,/other-readings/);
  assert.match(app,/ex\.passage !== origin && ex\.fit === 'exact'/);
});
