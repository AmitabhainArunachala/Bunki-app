import test from 'node:test';
import assert from 'node:assert/strict';
import {rows,list,room,pointer,life,food,core,kanji} from './lookup-fixture.mjs';

const {resultDoor,findResultDoor,resultRow,guardResultPress}=rows;
const expected=e=>e.seq?{t:e.t,id:e.id,seq:String(e.seq),reading:e.reading,matchedGloss:e.matchedGloss}:{t:e.t,id:e.id};
function opened(h,node,entry) {
  assert.equal(h.events.length,1,'One activation must open one page');
  const event=h.events.shift();
  assert.ok(event.invoker===node,'Invoker must be the actual activated button');
  assert.deepEqual(event.node,expected(entry));
}
function permutations(items){
  return items.length?items.flatMap((a,i)=>permutations(items.filter((_,j)=>i!==j)).map(rest=>[a,...rest])):[[]];
}
test('every 4-row permutation preserves input order, first door and exact keyboard owner without detach',()=>{
  const cases=permutations([life,food,core,kanji]);
  let count=0;
  for(const initial of cases)for(const final of cases)for(const slot of [-1,0,1,2,3]){
    const h=list();h.paint(initial);
    const prior=h.all(),owner=slot<0?h.input:prior[slot];
    const byEntry=new Map(initial.map((entry,i)=>[entry,prior[i]]));
    owner.focus();const moves=owner.detachCount;
    h.paint(final.map(e=>({...e})));
    const after=h.all();
    assert.equal(after.length,4);
    assert.ok(h.doc.activeElement===owner&&owner.focusCount===1&&owner.detachCount===moves,
      'Reconciliation must leave focus attached without an artificial refocus');
    for(const [i,e] of final.entries()){
      assert.ok(after[i]===byEntry.get(e),'Wrong identity at slot '+i);
      assert.equal(after[i].dataset.ix,String(i));
    }
    after[0].click();opened(h,after[0],final[0]);count++;
  }
  assert.equal(count,24*24*5);
});
test('actual searchResults ranks an exact numbered hit first after worker reply, without losing the prior core row',()=>{
  const entry={...core,g:'organism'};
  const long={...core,w:'生物学',id:'生物学',r:'せいぶつがく',g:'biology'};
  const h=room({ranked:[long,entry]});h.write('生物');
  const [quick,related]=h.all();
  assert.equal(quick.querySelector('.nsr-gloss').textContent,'organism');
  assert.ok(h.enter().defaultPrevented);opened(h,quick,entry);
  quick.focus();h.replies.set('生物',{scored:[{e:food,score:100,tie:6},{e:life,score:100,tie:0}]});
  h.redraw();
  const updated=h.all();
  assert.deepEqual(updated.map(n=>n.querySelector('.nsr-gloss').textContent),
    ['living thing','raw food','organism','biology']);
  assert.ok(updated[2]===quick&&updated[3]===related&&h.doc.activeElement===quick);
  quick.click();opened(h,quick,entry);
  h.input.focus();h.enter(true);assert.equal(h.events.length,0,'IME Enter only commits composition');
  assert.ok(h.enter().defaultPrevented);opened(h,updated[0],life);
  updated[1].click();opened(h,updated[1],food);
  assert.equal(h.S.navQ,'生物');
});
test('an exact lone character keeps its place when a rarer dictionary spelling arrives',()=>{
  const glyph={t:'kanji',id:'傾',w:'傾',r:'ケイ・かたむ.く',g:'Lean'};
  const prefix={...core,id:'傾向',w:'傾向',r:'けいこう',g:'tendency'};
  const alternate={...life,id:'傾',w:'傾',reading:'ななめ',r:'ななめ',g:'slanting',matchedGloss:'slanting'};
  const h=room({ranked:[prefix,glyph]});h.write('傾');
  const [first,related]=h.all();
  h.replies.set('傾',{scored:[{e:alternate,score:100,tie:0}]});
  h.redraw();
  const updated=h.all();
  assert.equal(updated.length,3);
  assert.ok(first===updated[0]&&related===updated[2]);
  assert.ok(h.enter().defaultPrevented);opened(h,first,glyph);
  updated[1].click();opened(h,updated[1],alternate);
  // A spelling that already has a word retains the ordinary word policy.
  const common={...core,id:'上',w:'上',r:'うえ',g:'above'};
  const single={...glyph,id:'上',w:'上',r:'ジョウ',g:'Up'};
  const other={...alternate,id:'上',w:'上',reading:'かみ',r:'かみ',g:'upper',matchedGloss:'upper'};
  const hh=room({ranked:[common,single]});hh.write('上');
  const [prior]=hh.all();
  hh.replies.set('上',{scored:[{e:other,score:100,tie:0}]});hh.redraw();
  const next=hh.all();assert.ok(next[1]===prior);next[0].click();opened(hh,next[0],other);
});
test('caption updates keep one door and open its latest payload, but a different reading or numbered entry cannot inherit it',()=>{
  const h=list();h.paint([life]);const row=h.all()[0],key=resultDoor(row);row.focus();
  const changed={...life,seq:String(life.seq),g:'biology',matchedGloss:'biology'};
  h.paint([food,changed,core]);
  assert.ok(h.all()[1]===row&&h.doc.activeElement===row&&findResultDoor(h.doc,key)===row);
  assert.equal(row.querySelector('.nsr-gloss').textContent,'biology');
  assert.equal(resultDoor(row),key);assert.ok(!key.includes('biology')&&!key.includes(life.g));
  assert.deepEqual(Object.keys(row.dataset),['ix']);
  row.click();opened(h,row,changed);
  for(const different of [{...changed,reading:'せいもの',r:'せいもの'},{...changed,seq:'999991'},
    {...changed,w:'別表記'},{...changed,id:'別項目'},{...changed,t:'kanji'}]){
    const rival=resultRow(h.el,different,'result',h.go);
    assert.notEqual(resultDoor(rival),key);
  }
  h.paint([food,core]);assert.ok(!row.isConnected&&h.doc.activeElement===h.input);
  assert.equal(h.input.focusOptions.preventScroll,true);
  row.click();assert.equal(h.events.length,0,'A retired row cannot open a sheet');
  h.paint([life]);assert.ok(h.all()[0]!==row&&findResultDoor(h.doc,key)===h.all()[0]);
  assert.ok(h.doc.activeElement===h.input,'The reappearing entry cannot reclaim focus');
});
test('duplicate doors are ambiguous, a transient unowned list is never an identity source',()=>{
  const h=list();h.paint([life,{...life}]);const [a,b]=h.all();
  assert.ok(a!==b&&resultDoor(a)===resultDoor(b));assert.equal(findResultDoor(h.doc,resultDoor(a)),null);
  const unowned=h.el('button','nav-search-row',a.textContent);unowned.dataset.ix='0';
  h.main.append(unowned);assert.equal(resultDoor(unowned),null);assert.equal(findResultDoor(h.doc,null),null);
  b.focus();h.paint([life]);assert.ok(h.doc.activeElement===h.input&&findResultDoor(h.doc,resultDoor(a))===a);
  h.paint([],'No match');assert.equal(h.all().length,0);assert.equal(h.results.children.length,1);
  h.paint([food,life],'Did you mean');const msg=h.results.firstChild,guess=h.all()[1];
  assert.equal(guess.dataset.near,'');assert.equal(guess.dataset.ix,'1');
  assert.notEqual(resultDoor(guess),resultDoor(a));guess.focus();
  h.paint([life,food],'Did you mean');assert.ok(h.results.firstChild===msg&&h.doc.activeElement===guess);
  assert.ok(h.results.children[1]===guess);
  h.paint([life]);assert.ok(h.doc.activeElement===h.input&&h.all()[0]!==guess);
  assert.equal(h.all()[0].dataset.near,undefined);
});
test('Back finds the remounted numbered result by identity, falls back honestly, and skips a departed view',()=>{
  const h=room();h.offers.set('生物',[life,food]);h.write('生物');
  const old=h.all()[1],key=h.keyFor(old);assert.equal(key.kind,'nav-row');
  h.results.replaceChildren();h.offers.set('生物',[food,life]);h.redraw();
  const exact=h.all()[0];assert.ok(exact!==old);
  h.restore(key);h.frame();assert.ok(h.doc.activeElement===exact&&exact.focusOptions.preventScroll);
  for(const hits of [[life],[food,{...food}]]){
    h.offers.set('生物',hits);h.redraw();h.restore(key);h.frame();assert.ok(h.doc.activeElement===h.input);
  }
  h.restore(key);h.S.view='reader';h.frame();assert.ok(h.doc.activeElement===h.doc.body);
});
test('recent history, live matches and near misses have separate invokers even for the same word',()=>{
  const h=room();h.offers.set('生物',[food,life]);
  const vote={...core,w:'投票',id:'投票',r:'とうひょう',g:'voting'};h.offers.set('投票',[vote]);
  h.S.obslog=[[1,'tap','word:投票',2],[2,'tap','word:生物',3],[3,'tap','word:生物',2],
    [4,'tap','word:未完',1],[5,'tap','kanji:生',3],[6,'other','word:未完',3]];
  h.recent();
  const recent=h.main.querySelector('.words-recent').querySelectorAll('.nav-search-row');
  assert.deepEqual(recent.map(n=>n.dataset.recent),['生物','投票']);
  assert.doesNotMatch(recent[0].textContent,/raw food|living thing|なまもの|せいぶつ/);
  recent[1].click();opened(h,recent[1],vote);
  recent[0].click();opened(h,recent[0],{t:'word',id:'生物'});const key=h.keyFor(recent[0]);
  h.write('生物');const match=h.all()[0],liveKey=h.keyFor(match);assert.notEqual(resultDoor(match),key.key);
  h.guesses.set('生勿',[food]);h.write('生勿');const guess=h.all()[0];
  assert.equal(new Set([resultDoor(match),resultDoor(guess),key.key]).size,3);
  h.write('');h.restore(key);h.frame();assert.ok(h.doc.activeElement===recent[0]);
  h.write('生物');h.restore(liveKey);h.frame();assert.ok(h.doc.activeElement===h.all()[0]);
});
test('host caps transient results at 24 and switches between near, empty, SKIP and normal Enter',()=>{
  const h=room(),hits=Array.from({length:25},(_,i)=>({...life,id:'語'+i,w:'語'+i,seq:100+i}));
  h.offers.set('語',hits);h.write('語');assert.equal(h.all().length,24);
  const tail=h.all().at(-1);tail.focus();h.offers.set('語',[hits.at(-1),...hits]);h.redraw();
  assert.ok(!tail.isConnected&&h.doc.activeElement===h.input);
  h.enter();opened(h,h.all()[0],hits.at(-1));
  h.guesses.set('生勿',[food]);h.write('生勿');h.enter();opened(h,h.all()[0],food);
  h.write('skip:1-2-3');assert.equal(h.all().length,0);h.enter();assert.equal(h.skipCount(),1);
  h.write('');assert.equal(h.results.children.length,0);h.enter();assert.equal(h.events.length,0);
  h.write('語');h.enter();opened(h,h.all()[0],hits.at(-1));
});
test('nested press coalesces late answers, ignores a foreign release and keeps the original click before rerank',()=>{
  const h=room();h.offers.set('生物',[life,food]);h.write('生物');const row=h.all()[0];
  const glyph=row.querySelector('.nsr-glyph');pointer(glyph,'pointerdown',7);
  h.offers.set('生物',[food,life]);h.redraw();h.redraw();
  pointer(h.win,'pointerup',8,{isPrimary:false});h.timers();assert.ok(h.all()[0]===row);
  pointer(h.win,'pointerup',7);assert.ok(h.all()[0]===row);
  pointer(glyph,'click',7);opened(h,row,life);
  h.timers();assert.ok(h.all()[1]===row);assert.equal(h.win.events.get('pointerup').length,0);
});
test('cancel, blur, release, overlapping timer and detach retire a held reply at most once',()=>{
  for(const end of ['pointercancel','blur','pointerup']){
    const h=list();h.paint([life,food]);const [a,b]=h.all();let calls=0;
    const refresh=guardResultPress(h.results,()=>{calls++});
    pointer(a,'pointerdown',1);refresh();refresh();
    if(end==='blur')h.win.emit('blur');else pointer(h.win,end,1);
    assert.equal(calls,0);h.timers();h.timers();assert.equal(calls,1);
    for(const type of ['pointercancel','pointerup','blur'])assert.equal(h.win.events.get(type).length,0);
    assert.equal(h.events.length,0);
    pointer(a,'pointerdown',2);refresh();pointer(h.win,'pointerup',2);
    pointer(b,'pointerdown',3);h.timers();assert.equal(calls,1,'An older timer must not drain the next hold');
    pointer(h.win,'pointerup',3);h.timers();assert.equal(calls,2);
    pointer(a,'pointerdown',4);refresh();h.results.remove();pointer(h.win,'pointercancel',4);h.timers();
    assert.equal(calls,2,'A disconnected room has no refresh');
  }
});
test('fresh typed input supersedes a pending reply, and a detached old click cannot reopen the old query',()=>{
  const h=room();h.offers.set('first',[life]);h.offers.set('next',[food]);h.write('first');
  const stale=h.all()[0];pointer(stale,'pointerdown',3);h.redraw();h.write('next');
  const current=h.all()[0];assert.ok(!stale.isConnected&&current!==stale);
  pointer(h.win,'pointerup',3);pointer(stale,'click',3);h.timers();
  assert.ok(h.all()[0]===current&&h.S.navQ==='next');assert.equal(h.events.length,0);
  h.enter();opened(h,current,food);
});
test('keyboard Enter stays independent while a pointer holds the displayed order',()=>{
  const h=room();h.offers.set('生物',[life,food]);h.write('生物');
  const [a,b]=h.all();pointer(b,'pointerdown',42);
  h.offers.set('生物',[food,life]);h.redraw();
  h.enter(true);assert.equal(h.events.length,0);
  h.enter();opened(h,a,life);
  pointer(h.win,'pointercancel',42);h.timers();
  h.enter();opened(h,b,food);
});
test('right click and a press outside the result buttons do not hold dictionary work',()=>{
  const h=list();h.paint([life]);let count=0;
  const refresh=guardResultPress(h.results,()=>count++);
  pointer(h.all()[0],'pointerdown',5,{pointerType:'mouse',button:2});refresh();
  pointer(h.results,'pointerdown',6);refresh();
  assert.equal(count,2);assert.equal(h.events.length,0);
});
