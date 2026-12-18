import test from 'node:test';
import assert from 'node:assert/strict';
import {createSkyVoice} from '../src/sky-voice.js';

function trial({speaker=440, result=606, panel=true, scrollable=true}={}) {
  const notes=[];
  const doc={hidden:false,createElement:()=>({
    dataset:{},setAttribute(k,v){this[k]=v;}, remove(){this.isConnected=false;},
    getBoundingClientRect:()=>({top:result-40,bottom:result}),
  })};
  const box={appendChild(n){notes.push(n);n.isConnected=true;}};
  const pane={scrollTop:12,scrollHeight:scrollable?1000:350,clientHeight:390,
    getBoundingClientRect:()=>({top:110,bottom:500})};
  const button={isConnected:true,contains:el=>el===button,getClientRects:()=>[{}],
    closest:s=>s==='.fw-centre-actions'?box:s==='.is-flow #fractal-nodes'&&panel?pane:null,
    getBoundingClientRect:()=>({top:speaker,bottom:speaker+44})};
  const owner=createSkyVoice({wrap:{contains:()=>true,ownerDocument:doc},
    paused:()=>false,say:t=>t,request:()=>null});
  owner.listen({target:button,isTrusted:true,type:'click'},button,{text:'うみ'});
  assert.equal(notes.length,1);assert.equal(notes[0].role,'status');
  assert.match(notes[0].textContent,/recording/);
  owner.retire();assert.equal(notes[0].isConnected,false);
  return pane.scrollTop;
}
test('only the clipped part of a voice result clears the flow fade',()=>{
  assert.equal(trial(),12+128);
  assert.equal(trial({result:478}),12);
  assert.equal(trial({result:478.5}),13);
  assert.equal(trial({speaker:160}),12+34);
});
test('the non-scrolling scene, caption bar and a learner who has moved away are left alone',()=>{
  for (const item of [{panel:false},{scrollable:false},{speaker:30},{speaker:520}])
    assert.equal(trial(item),12);
});
