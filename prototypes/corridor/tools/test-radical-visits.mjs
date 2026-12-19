// Exercise the visit owner independently of the browser and durable state.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRadicalVisits } from '../modules/radical-room.mjs';

function fixture() {
  const route = {room:'drift', owner:1, lang:'ja', departures:0, serial:0, stack:[]};
  const controls = {allow:true, ready:true, admit:true, blocked:false};
  const log = [];
  const visits = createRadicalVisits({
    read: () => ({...route}),
    index: () => ({complete:controls.ready, group:n => [32,170,163].includes(n) ? {complete:true} : null,
      forKanji:ch => ({number:({場:32,土:32,部:163,院:170})[ch]})}),
    accepts:b => b ? b.live && controls.allow : !controls.blocked,
    push(node) {
      if (!controls.admit) return;
      route.serial++;
      route.stack.push({...node, sourceContext:'copied by native go'});
      visits.sync();
    },
  });
  function origin(key) {
    const invoker = {live:true};
    return {
      invoker,
      park() { invoker.live=false; log.push(key+' parked'); },
      resume() { invoker.live=true; log.push(key+' resumed'); },
      discard() { log.push(key+' discarded'); },
    };
  }
  function pop() {
    route.serial++;
    const finish = visits.depart(route.stack.at(-1));
    route.stack.pop();
    visits.sync();
    finish?.();
    return finish;
  }
  return {route, controls, visits, origin, log, pop};
}

test('refuse stale, ambiguous, wrong-group or fabricated requests without hiding anything', () => {
  const {controls, visits:v, origin, log, route} = fixture();
  const caller = origin('wall');
  for (const [n,c] of [[0,null],[215,null],['32','場'],[32,''],[163,'阝'],[163,'院'],[32,'部']])
    assert.equal(v.openRadical(n,c,caller),false);
  for (const k of ['allow','ready','admit']) {
    controls[k]=false;
    assert.equal(v.openRadical(32,'場',caller),false);
    controls[k]=true;
  }
  assert.deepEqual(log,[]); assert.deepEqual(route.stack,[]);
});

test('one actual Back per origin, same group nested with different example', async () => {
  const {visits:v, route, origin, log, pop} = fixture();
  const w = origin('wall'), l = origin('living');
  assert.ok(v.openRadical(32,'場',w));
  assert.equal(v.openRadical(32,'場',w),false);
  assert.equal(route.stack[0].radicalExample,'場');
  assert.equal(route.stack[0].id,'classical-radical:32');
  const sheet = {t:'kanji',id:'土',from:{passage:'synthetic',index:1}};
  route.stack.push(sheet); route.serial++; v.sync();
  assert.ok(v.openRadical(32,'土',l));
  assert.equal(route.stack[2].from,sheet.from);
  assert.equal(route.stack[2].radicalExample,'土');
  const finish = pop(); finish(); await Promise.resolve();
  assert.deepEqual(log,['wall parked','living parked','living resumed']);
  assert.equal(route.stack.at(-1),sheet);
  pop(); await Promise.resolve();
  assert.equal(log.length,3);
  pop(); await Promise.resolve(); v.sync(); v.discard();
  assert.deepEqual(log,['wall parked','living parked','living resumed','wall resumed']);
});

test('replaced room, owner, stack, frame, prefix or language retires once', () => {
  for (const change of [
    r => { r.owner++; }, r => {r.lang='bi';}, r => {r.departures++;}, r => {r.room='search';},
    r => {r.stack=r.stack.slice();}, r => {r.stack[0]={...r.stack[0]};},
    r => {r.stack[1]={...r.stack[1]};}, r => {r.stack.length=0;},
  ]) {
    const {route,visits:v,origin,log} = fixture();
    route.stack.push({t:'kanji',id:'場'});
    assert.ok(v.openRadical(32,'場',origin('living')));
    change(route); v.sync(); v.sync(); v.discard();
    assert.deepEqual(log,['living parked','living discarded']);
  }
});

test('pending Back cannot outrun Home, another navigation or a newly active modal', async () => {
  for (const k of ['home','later','blocked']) {
    const {route,controls,visits:v,origin,log,pop}=fixture();
    assert.ok(v.openRadical(32,null,origin('wall')));
    pop();
    if(k==='home') v.discard();
    if(k==='later') route.serial++;
    if(k==='blocked') controls.blocked=true;
    await Promise.resolve();
    assert.deepEqual(log,['wall parked','wall discarded']);
  }
});

test('Home drains inside out even when a cleanup throws', () => {
  const {visits:v,origin,log}=fixture();
  const wall=origin('wall'), child=origin('living');
  child.discard = () => {log.push('living discarded'); throw Error('synthetic');};
  assert.ok(v.openRadical(32,null,wall));
  assert.ok(v.openRadical(170,'院',child));
  v.discard(); v.discard();
  assert.deepEqual(log,['wall parked','living parked','living discarded','wall discarded']);
});
