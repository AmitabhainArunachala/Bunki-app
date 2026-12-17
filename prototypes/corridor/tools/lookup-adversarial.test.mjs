import test from 'node:test';
import assert from 'node:assert/strict';
import {rows,room,pointer,life,food} from './lookup-fixture.mjs';

function pair(){
  const h=room();h.offers.set('生物',[life,food]);h.write('生物');
  const [a,b]=h.all();
  const late=()=>{h.offers.set('生物',[food,life]);h.redraw()};
  return {...h,a,b,late};
}
test('Back cannot reclaim focus from a deliberate selection made before its animation frame',()=>{
  const h=pair();
  h.back(h.a);h.b.focus();h.frame();
  assert.equal(rows.resultDoor(h.doc.activeElement),rows.resultDoor(h.b),
    'A queued Back callback displaced a newly chosen result');
});
test('Back after a fresh query cannot steal the input even if the same public row survives',()=>{
  const h=pair();h.back(h.a);
  h.input.focus();h.offers.set('せいぶつ',[life]);h.write('せいぶつ');
  assert.ok(h.all()[0]===h.a,'Counterexample requires reuse of the same connected button');
  h.frame();assert.ok(h.doc.activeElement===h.input,'Old return overruled typing in the field');
});
test('a full room redraw must use the numbered identity even when the displayed prefixes match',()=>{
  const h=room(),render=h.remount();
  const first={...life,g:'a shared definition for the first entry',matchedGloss:'first'};
  const other={...life,seq:'9912345',g:'a shared definition for the next entry',matchedGloss:'second'};
  h.offers.set('生物',[first,other]);h.write('生物');
  const [a,b]=h.all(),key=rows.resultDoor(a);
  assert.equal(a.textContent.slice(0,16),b.textContent.slice(0,16));
  assert.notEqual(key,rows.resultDoor(b));
  h.offers.set('生物',[other,first]);render(a);
  assert.ok(!a.isConnected&&!!rows.findResultDoor(h.doc,key),'Original removed and exact door remounted');
  assert.equal(rows.resultDoor(h.doc.activeElement),key,'A full redraw used rank instead of identity');
});
test('a full redraw with the selected entry missing must not choose another hit at the old rank',()=>{
  const h=pair(),render=h.remount();
  h.offers.set('生物',[food]);render(h.a);
  assert.equal(h.doc.activeElement.id,'nav-search-input','The vanished selection was transferred to a stranger');
});
test('a remaining second touch on a row must not be reranked by cancellation of the primary',()=>{
  const h=pair();
  pointer(h.a,'pointerdown',10);pointer(h.b,'pointerdown',11,{isPrimary:false});
  h.late();pointer(h.win,'pointercancel',10);h.timers();
  const underSecond=h.all()[1];
  pointer(h.win,'pointerup',11,{isPrimary:false});h.timers();
  assert.equal(rows.resultDoor(underSecond),rows.resultDoor(h.b),'Repaint occurred under a live second contact');
  assert.ok(h.all()[0]===h.b);assert.equal(h.events.length,0);
});
test('mouse and touch can each be primary, releasing the mouse cannot release the held touch',()=>{
  const h=pair();
  pointer(h.a,'pointerdown',20);h.late();
  pointer(h.b,'pointerdown',21,{pointerType:'mouse'});
  pointer(h.win,'pointerup',21,{pointerType:'mouse'});h.timers();
  const underFirst=h.all()[0];
  pointer(h.win,'pointercancel',20);h.timers();
  assert.equal(rows.resultDoor(underFirst),rows.resultDoor(h.a),'One primary overwrote another outstanding pointer');
  assert.ok(h.all()[0]===h.b);
});
test('a delayed compatibility click retargeted across a rank change cannot activate a different reading',()=>{
  const h=pair(),glyph=h.a.querySelector('.nsr-glyph');
  pointer(glyph,'pointerdown',31);h.late();pointer(h.win,'pointerup',31);h.timers();
  // Explicit fault injection. This does not claim that every browser retargets.
  pointer(h.all()[0],'click',31);
  const stale=h.events.splice(0);
  h.enter();assert.equal(h.events[0]?.node.seq,String(food.seq),'Keyboard activation remains independent');
  assert.ok(stale.every(e=>e.node.seq===String(life.seq)),'Tap on せいぶつ opened なまもの');
});
test('multi-touch cancellation cannot authorize an orphaned click on another row or swallow a fresh press',()=>{
  const h=pair();
  pointer(h.a,'pointerdown',41);pointer(h.b,'pointerdown',42,{isPrimary:false});
  h.late();pointer(h.win,'pointercancel',41);
  pointer(h.win,'pointercancel',42,{isPrimary:false});h.timers();
  // Compatibility fault only. The cancelled contact belonged to the other button.
  pointer(h.b,'click',41);const orphan=h.events.splice(0);
  pointer(h.b,'pointerdown',43);pointer(h.win,'pointerup',43);pointer(h.b,'click',43);h.timers();
  assert.equal(h.events.length,1,'Never swallow the next independent primary touch');
  assert.equal(h.events[0].node.seq,String(food.seq));
  assert.equal(orphan.length,0,'The cancelled primary was never pressed on this entry');
});
