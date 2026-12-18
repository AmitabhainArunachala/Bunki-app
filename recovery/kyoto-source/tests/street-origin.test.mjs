// A moving sign must leave from the actual ink that the learner can see.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=f=>readFileSync('src/'+f,'utf8');
const route=read('sign-route.js');
function body(a,b) {
 const i=route.indexOf('  function '+a+'('), j=route.indexOf('  function '+b+'(',i+1);
 assert.ok(i>0&&j>i,a);return route.slice(i,j);
}
function measure(which,{x=118,letters=1,cover=false,show=true,word=false}={}){
 const current={inside:true,lifted:{ki:32,char:'森'}};
 const rect=()=>({left:21,top:31,width:320,height:690});
 const clip={left:53,right:228,top:110,bottom:439};
 const box={left:x-9,top:331,width:18,height:28,bottom:359,right:x+9};
 const ink={textContent:'森',isConnected:true,getBoundingClientRect:()=>box,contains:n=>n===ink,
   closest:()=>({getBoundingClientRect:()=>clip}),checkVisibility:()=>show};
 const doc={elementFromPoint:(a,b)=>!cover&&a===x&&b===345?ink:null};
 const row={querySelectorAll:()=>Array(letters).fill(ink)};
 const stage={querySelector:()=>null,querySelectorAll:row.querySelectorAll};
 const prepare=runInNewContext(body('haloBox','cachedBox')+body('liveInk','home')+'\nprepareHome',
   {current,rect,doc,stage,reduced:()=>false});
 prepare({kind:word?'w':'k',id:which},row);
 return current.pendingHome;
}
test('a visible unique character is measured in the exact row relative to the stage',()=>{
 for (const word of [false,true]) {
  const point=measure(32,{word});
  assert.deepEqual([point.x,point.y,point.size],[97,314,18]);
  for(const reasons of [{cover:true},{show:false},{letters:2},{letters:0},{x:51}])
   assert.equal(measure(32,{word,...reasons}),null);
 }
 assert.equal(measure(31),null);
});
test('the lift removes the street header during the carry',()=>{
 const css=read('style.css');
 const selector=css.match(/\.is-lifting-ink\s+\.hud-top[^{}]*\{([^{}]+)\}/);
 assert.ok(selector);assert.match(selector[1],/(?:opacity:\s*0|visibility:\s*hidden|display:\s*none)/);
});
