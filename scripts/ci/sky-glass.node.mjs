import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../../prototypes/corridor/sky/star7/sky-world.js',import.meta.url),'utf8');
const from=source.indexOf('const onMove = (e) => {'), to=source.indexOf('if (pt.down && e.pointerId === pt.id)',from);
assert.ok(from>0&&to>from);
const helpers=source.indexOf('const pointerSlop = ');
assert.ok(helpers>0&&helpers<from);
function handOnGlass(){
  const canvas={},wrap={},button={},anchor={},moves=[],hover=[];
  // The captured positions carry their previous sample for coalesced motion.
  // Keep the coordinate tuple and its history independently checkable.
  let timeStamp=100;
  const down=(x,y)=>Object.defineProperty([x,y],'last7',{value:{time:timeStamp,x,y},writable:true});
  const initial=down(100,320);
  const pinch={ids:new Map([[7,initial],[9,down(220,320)]]),anc:anchor,dl:120,mx:160,my:320};
  const pt={multi:true,down:false};
  const dispatch=runInNewContext(source.slice(helpers,to)+'}; onMove;',{
    pt,pinch,canvas,roseHold:null,local:e=>[e.x,e.y],W:{lens:'star'},hand:{anc:anchor},
    star:{ok:true,kk:1,fzTo:0},setHover:x=>hover.push(x),starZoom:(dz,x,y,a)=>moves.push({dz,x,y,a})
  });
  function send(pointerId,x,y,target=pointerId===7?wrap:canvas){
    timeStamp+=16;
    dispatch({pointerId,target,x,y,pointerType:'touch',timeStamp});
  }
  return {pinch,moves,hover,pt,initial,send,button,anchor,wrap};
}
test('The original captured finger contributes its entire spread, translation and reversal',()=>{
  const {send,anchor,moves,hover,pinch}=handOnGlass();
  send(7,70,320);send(7,90,320);send(9,235,320);send(9,220,320);send(7,100,320);
  assert.equal(moves.length,5);
  let total=0;
  for(const [i,span] of [150,130,145,130,120].entries()){
    const m=moves[i];total+=m.dz;
    assert.equal(m.a,anchor);assert.equal(m.y,320);assert.equal(m.x,[145,155,162.5,155,160][i]);
    assert.ok(Math.abs(120*Math.exp(total)-span)<1e-7);
  }
  assert.equal(hover.length,0);assert.equal(pinch.dl,120);
});
test('Only the two held contacts get the exception to the ordinary controls',()=>{
  const {send,button,wrap,hover,moves,pt,pinch,initial}=handOnGlass();
  send(511,130,310,button);
  assert.equal(hover.length,1);assert.equal(moves.length,0);
  send(9,229,290,wrap);assert.equal(moves.length,1);
  assert.equal(moves[0].y,305);assert.equal(moves[0].x,164.5);
  pinch.ids.delete(9);send(7,221,250,wrap);
  assert.equal(hover.length,2);assert.equal(pt.inside,false);assert.equal(moves.length,1);
  assert.equal(pinch.ids.get(7),initial);
  assert.deepEqual(initial.last7,{time:100,x:100,y:320});
  assert.deepEqual(pinch.ids.get(7),[100,320]);
});

test('Releasing a glass pinch between two paints consumes its exact residual once. Cancellation consumes nothing.',()=>{
  const take=name=>{
    const at=source.indexOf('function '+name+'('),next=source.indexOf('\n    function ',at+3);
    assert.ok(at>0 && next>at);
    return source.slice(at,next);
  };
  for (const cancel of [true,false]) for (const pending of [true,false]) {
    let dropped=0, coast=0;
    const hand={anc:{},kind:'zoom',glass:true,zq:pending?[[.2,48,12],[-.07,32,5]]:[]};
    const env={hand,pinch:{ids:new Map()},zoomCoast:()=>{coast++;hand.zc=2},handDrop(){dropped++;hand.anc=null}};
    const {zoomDown,handFeed}=runInNewContext(take('setDownZoom7')+'\n'+take('zoomDown')+'\n'+take('handFeed')+'\n({zoomDown,handFeed})',env);
    zoomDown(cancel);
    if(cancel || !pending){assert.equal(coast,0);assert.equal(dropped,1);assert.equal(hand.anc,null);continue}
    assert.equal(coast,0);assert.equal(dropped,0);
    let n=0;
    handFeed(hand.zq,.001,z=>n+=z);
    assert.ok(Math.abs(n-.13)<1e-8);
    assert.equal(hand.zq.length,0);
    handFeed(hand.zq,.017,()=>assert.fail('applied twice'));
    zoomDown(false);assert.equal(dropped,1);
  }
});

test('the final solve consumes only a normal lifted spread, including after a slow frame',()=>{
  const cut=(a,b)=>{
    const start=source.indexOf(a),end=source.indexOf(b,start+1);
    assert.ok(start>0&&end>start,a);return source.slice(start,end);
  };
  const body=[cut('function handDrop()', '\n    /**'),
    cut('function setDownZoom7(', '/* (star7) THE PINCH KEEPS'),
    cut('function handFeed(', '\n    function '),
    cut('function handStep(', 'function pick(px, py, slop)')].join('\n');
  for(const mode of ['release','cancel','regrip','touching','pad','solver failed']) {
    const hand={anc:{},kind:'zoom',glass:true,t:0,zt:0,va:0,vp:0,dir:1,
      zq:[[.21,48,12],[-.08,16,0]]};
    let solves=0,coasts=0;
    const s={hand,pinch:{ids:new Map()},star:{sel:-1},S:{t:1,frame:20},
      ZOOM_REST:.14,cam:{a:1,pitch:{x:1}},handOpen:()=>true,starUnit(){},starLens(){},
      lerp:(a,b,k)=>a+(b-a)*k,wrapA:x=>x,zoomCoast(){coasts++;hand.zc=2},
      zoomSolve(){solves++;return mode!=='solver failed'},handSolve(){return true}};
    const {handStep,zoomDown,handDrop}=runInNewContext(body+'\n({handStep,zoomDown,handDrop})',s);
    if(mode==='touching'){s.pinch.ids.set(1,{});s.pinch.ids.set(2,{});hand.t=1}
    else if(mode==='pad'){
      hand.glass=false;hand.zq=[];hand.t=1;hand.zc=1;
      zoomDown(false);
    }else zoomDown(mode==='cancel');
    if(mode==='regrip'){
      handDrop();Object.assign(hand,{anc:{},kind:'zoom',glass:true,t:1,zq:[[.07,0,0]]});
      s.pinch.ids.set(1,{});s.pinch.ids.set(2,{});
    }
    handStep(.001);
    if(mode==='cancel'){
      assert.equal(solves,0);assert.equal(hand.zt,0);assert.equal(coasts,0);
    } else if(mode==='pad'){
      assert.ok(coasts>0&&hand.anc);assert.equal(solves,1);continue;
    } else if(mode==='regrip'||mode==='touching'){
      assert.ok(hand.anc);assert.equal(coasts,0);
      if(mode==='regrip')assert.ok(Math.abs(hand.zt-.07)<1e-9);
      else assert.ok(hand.zq.length>0);
      continue;
    } else {
      assert.equal(solves,1);assert.ok(Math.abs(hand.zt-.13)<1e-9);
      assert.equal(hand.zq.length,0);assert.equal(coasts,0);
    }
    assert.equal(hand.anc,null);assert.equal(hand.finishGlass,false);
    handStep(.017);assert.equal(solves,mode==='cancel'?0:1);
  }
  assert.match(cut('function starZoom(', 'if (dz > 0 && star.fzTo'),/hand\.glass = !!held; hand\.finishGlass = false;/);
  assert.match(cut('function handTake(', '\n    /**'),/hand\.finishGlass = false/);
});
