import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

function core(file,start,end,env,fn) {
  const source=readFileSync(new URL('../sky/'+file,import.meta.url),'utf8');
  const from=source.indexOf(start), to=source.indexOf(end,from+1);
  assert.ok(from>=0&&to>from);
  return runInNewContext(source.slice(from,to)+'\n'+fn,env);
}
function field(rows,street) {
  const document={querySelectorAll:()=>rows.map(([text,encounter,hidden])=>({
    querySelector:()=>({textContent:text}),dataset:{encounter},style:{pointerEvents:hidden?'none':'auto'},
    classList:{contains:() => true}
  }))};
  const own=core('mount.mjs','function ownWords(', '/** the sky rests', {document},'ownWords');
  return Array.from(own(street),x=>Array.from(x));
}
function engine(){
  const words=[['森'],['緑'],['土曜日'],['強い']];
  const W={byWord:new Map(words.map((r,i)=>[r[0],i])),D:{words},front:new Uint8Array(words.length),
    layout:{star:()=>{}},lens:'star',P:[],Pb:{set(){}}};
  const place=core('star7/sky-world.js','function setFront(list)','api.setFront = setFront;',
    {W,opt:{},placeFront:()=>{}},'setFront');
  return {W,place};
}

test('the same ambient field does not become learner history in Kyoto, the sky or the Wall',()=>{
  const ambient=[['森'],['土曜日'],['緑','?'],['強い','known',true]];
  const {W,place}=engine();
  place(field(ambient,false));
  assert.deepEqual([...W.frontList],[0,2,1]);
  assert.deepEqual([...W.front],[0,0,0,0]);
  assert.deepEqual([...W.frontWords()],[]);
  assert.deepEqual(field(ambient,true),[]);
  const first=[...ambient,['森','again'],['強い','known'],['強い']];
  place(field(first,false));
  assert.deepEqual([...W.frontWords()],['森','強い']);
  assert.deepEqual([...W.encounters],[0,3]);
  assert.deepEqual([...W.front],[1,0,0,1]);
  assert.deepEqual(field(first,true),[['森',1],['強い',0]]);
  place(field(ambient,false));
  assert.deepEqual([...W.encounters],[]);
  assert.deepEqual([...W.frontWords()],[]);
  assert.deepEqual([...W.front],[0,0,0,0]);
});
test('standalone hosts can still supply a known word with the original simple interface',()=>{
  const {W,place}=engine();
  place(['緑',['強い',0],['森',1,false],['Unknown',1],['強い',1]]);
  assert.deepEqual([...W.frontList],[1,3,0]);
  assert.deepEqual([...W.frontWords()],['緑','強い']);
  assert.deepEqual([...W.front],[0,1,0,1]);
});
