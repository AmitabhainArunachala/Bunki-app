import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const main=code('corridor.js'), path=code('modules/return.mjs');
function fixture(view='reader') {
  const S={view,stack:[{t:'sent'},{t:'word'},{t:'kanji'}],scaleVisit:{index:91,passageId:'source',skyPlace:{x:14}},
    navigationReturns:[{view:'dojo',destination:'other'},{view:'search',destination:view}],navigationDepartures:5,
    passageId:'source',dialogInvoker:{},tabRoot:'search',srs:{foo:{reps:4}}};
  const calls=[], note=name=>(...args)=>calls.push([name,...args]);
  const c={S,recordEpoch:8,discardRadicalVisits:note('discard'),learningSourceVisit:null,scaleNavigationAllowed:()=>true,
    window:{scrollY:791.8,scrollTo:note('scroll'),__DRIFT__:{restorePlace:note('sky')}},
    keepScroll:note('keep'),readerTicketDeparture:note('leave'),retireScaleTransients:note('clean'),
    replaceScalePages:(p,options)=>{assert.equal(options.paint,false);S.stack=p;calls.push(['pop']);},
    clearTimeout:note('clear'),readerPosTimer:1,saveReaderPosition:note('save'),
    syncWalkSentinel:note('sync'),focusScaleControl:note('focus'),render:note('paint'),withoutRoomTransition:fn=>fn(),
    scaleSource:v=>v,refreshScaleOrigin:note('origin')};
  const start=main.indexOf('function skyHomeForVisit(');
  assert.ok(start>0);
  vm.runInNewContext(main.slice(start,main.indexOf('\nfunction scaleOut()',start)),c);
  return {S,c,calls,open:c.skyHomeForVisit(),note};
}
test('one action takes a deep visit home, retaining its exact reader index, sky position and unrelated return frame',()=>{
  for(const view of ['reader','search','grammar','kanjidex','archive','thesaurus','drift']) {
    const {S,calls,open,note}=fixture(view);const prev=S.scaleVisit;
    assert.equal(open({keyboard:true,dismiss:note('close')}),true);
    assert.equal(S.navigationReturns.length,1);assert.equal(S.navigationReturns[0].view,'dojo');
    assert.equal(S.stack.length,0);assert.equal(S.view,'drift');assert.equal(S.scaleVisit,prev);
    assert.equal(S.scaleVisit.index,91);assert.equal(S.tabRoot,null);
    assert.deepEqual(calls.filter(([k])=>k==='save'),view==='reader'?[['save','source',792]]:[]);
    assert.deepEqual(calls.filter(([k])=>k==='sky'),[['sky',prev.skyPlace]]);
    assert.deepEqual(calls.map(a=>a[0]).filter(k=>['close','discard','pop','paint','sync','focus'].includes(k)),
      ['close','discard','pop','paint','sync','focus']);
    assert.equal(open(),false);assert.equal(S.srs.foo.reps,4);
  }
});
test('no Home in a sitting, no stale clicks or pending write can close a dialog',()=>{
  for(const view of ['review','mock','lessons','speaking','aiquiz','probe']) assert.equal(fixture(view).open,null);
  for(const disturb of [
    c=>c.recordEpoch++, c=>c.S.navigationDepartures++, c=>c.S.view='tray',
    c=>c.S.stack.push({t:'word'}), c=>c.S.navigationReturns.at(-1).view='review',
    c=>c.S.navigationReturns=[], c=>c.learningSourceVisit={}, c=>c.S.review={},
    c=>c.S.focus={}, c=>c.scaleNavigationAllowed=()=>false
  ]){
    const {open,c,calls,note}=fixture();disturb(c);
    assert.equal(open({dismiss:note('dismiss')}),false);assert.deepEqual(calls,[]);
  }
});
test('direct and adjacent routes are independent and share the gesture and modal guards',()=>{
  assert.match(path,/if \(button\.isConnected[^\n]+ scaleOut\(\)/);
  assert.match(path,/door\.dataset\.scaleHome/);
  assert.match(path,/node !== outside && node !== home/);
  assert.match(path,/\(home \|\| outside\)\.getBoundingClientRect\(\)\.right/);
  assert.match(code('editorial.css'),/\.scale-thread > \[data-scale-home\] \{[^}]*position: sticky;[^}]*width: 44px/);
  const modal=code('living-world/lw-modal.mjs');
  assert.match(modal,/data-act="home"/);
  assert.match(modal,/host\.openHome\?\.\(\{ keyboard: e\.detail === 0, dismiss: \(\) => close\(true, 'discard'\)/);
  assert.match(main,/function livingWorldHost\(openHome = null\)/);
});
test('real 44px facts targets in flow, without a second invisible hit area across adjacent lines',()=>{
  const css=code('editorial.css');
  const label='body .sheet .entry-facts :is(button.pool-tag.cat-chip, button.kanji-fact)';
  const rule=css.split(label+' {')[1].split('}')[0];
  assert.match(rule,/min-height: 44px/);assert.match(rule,/min-width: 44px/);
  assert.equal(css.includes(label+'::before'),false);
});
