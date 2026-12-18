import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {setPhrases} from '../src/ja-lines.js';
const read=f=>readFileSync('src/'+f,'utf8');
test('the arrival plate and its buttons disappear on the same frame',()=>{
 const css=read('style.css');
 const gate=css.match(/\.fw-kanji-plate\.is-ink-crossing\s+\*\s*\{([^}]+)\}/);
 assert.ok(gate);
 for(const rule of [/visibility:\s*hidden/,/pointer-events:\s*none/,/transition:\s*none/])assert.match(gate[1],rule);
 for(const name of ['fw-pill-btn','fw-part-chip']){
   const start=css.indexOf('.'+name+' {');assert.ok(start>=0);
   const body=css.slice(start,css.indexOf('}',start));
   assert.match(body,/transition:\s*color/);assert.doesNotMatch(body,/transition:.*(all|visibility)/);
 }
});
for(const focused of [false,true])test('the beam changes light, never a held button, focus='+focused,()=>{
 const src=read('kyoto-engine.js'),i=src.indexOf('    function renderLivingSentenceCaption(');
 const j=src.indexOf("    livingBarEl?.addEventListener('click'",i);
 assert(i>0&&j>i);
 let html='',writes=0;
 const flip=[],button={dataset:{skyAt:'3'},textContent:'森',classList:{toggle:(...pair)=>flip.push(pair)}};
 const livingBarEl={classList:{remove(){}},set innerHTML(value){writes++;html=value;},
   querySelector:()=>button,querySelectorAll:()=>[button]};
 const ctx={livingBarEl,captionEntry:null,setPhrases,kanjiByChar:new Map([['𠮷',0],['森',1],['川',2]]),
   wordByText:new Map([['𠮷と',0],['森川',1]]),wordRows:[['𠮷と'],['森川']],hideWordSet:new Set([0]),
   starRecords:[{ch:'𠮷'},{ch:'森'},{ch:'川'}],signLift:null,HAN:/\p{Script=Han}/u,
   say:en=>en,escHtml:x=>x,inJa:()=>false};
 const show=runInNewContext(src.slice(i,j)+'\nrenderLivingSentenceCaption',ctx);
 const entry={jaText:'𠮷と森川。',artId:-1,seq:[{charIndex:0},{charIndex:3},{charIndex:4}],
   focus:focused?{start:3,end:5,text:'森川'}:null};
 show(entry,0);
 assert.ok(html.includes('>𠮷<')&&html.includes('data-sky-at="2"'));
 assert.ok(!html.includes('data-ls-w="0"'));
 assert.equal(html.split('data-sky-letter').length-1,focused?2:0);
 assert.equal(html.includes('data-ls-w="1"'),!focused);
 show(entry,1);assert.equal(writes,1);
 assert.deepEqual(flip,[['is-cur',true],['is-lit',true]]);
 show(entry,2);assert.equal(writes,1);assert.deepEqual(flip.slice(2),[['is-cur',false],['is-lit',true]]);
 show({...entry},1);assert.equal(writes,2);
});
