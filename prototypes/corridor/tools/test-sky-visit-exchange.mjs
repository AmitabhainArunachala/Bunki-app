import assert from 'node:assert/strict';
import test from 'node:test';
import { createLearningLevel } from '../modules/learning-level.mjs';
import { visitExchange } from '../sky/visit-exchange.mjs';

function make() {
  const level=createLearningLevel();
  const shown=[];
  let epoch=1;
  function owner() {
    const from=epoch;
    return () => from === epoch;
  }
  const engine = (name,place=name) => ({
    ok:true, readVisit(){return Object.freeze({name,place})},
    restoreVisit(value){
      assert.equal(value.name,name);
      shown.push(value.place);
      return true;
    },
  });
  const street=engine('kyoto','pharmacy'), sky=engine('star7','speech');
  const hop=visitExchange(level, owner);
  const leaveStars=()=>hop.leave('star7',sky,'kyoto');
  const leaveStreet=()=>hop.leave('kyoto',street,'star7');
  leaveStars();
  assert.equal(hop.arrive('kyoto',street),false);
  return {level,sky,street,engine,hop,leaveStreet,leaveStars,shown,swap:()=>epoch++};
}

test('the switch exchanges one place for another across fresh engines, each place once',()=>{
  const {engine,hop,leaveStreet,shown}=make();
  leaveStreet();
  assert.equal(hop.arrive('star7',engine('star7')),true);
  assert.equal(hop.arrive('star7',engine('star7')),false);
  hop.leave('star7',engine('star7','reading'),'kyoto');
  assert.equal(hop.arrive('kyoto',engine('kyoto')),true);
  leaveStreet();
  assert.equal(hop.arrive('star7',engine('star7')),true);
  assert.deepEqual(shown,['speech','pharmacy','reading']);
});
test('a canceled preview keeps the prior place but a committed level retires it even if later changed back',()=>{
  const {level,sky,street,hop,leaveStreet,leaveStars,shown}=make();
  level.preview('N4');level.cancel();
  leaveStreet();assert(hop.arrive('star7',sky));
  level.choose('N4');level.choose('auto');
  leaveStars();assert.equal(hop.arrive('kyoto',street),false);
  assert.deepEqual(shown,['speech']);
});
for(const reason of ['owner','pagehide','level','preview','wrong engine','failure']) {
  test('a pending return is retired on '+reason,()=>{
    const {swap,hop,sky,street,shown,level,leaveStreet}=make();
    leaveStreet();
    if(reason==='owner')swap();
    if(reason==='pagehide')hop.clear();
    if(reason==='level')level.choose('N2');
    if(reason==='preview')level.preview('N1');
    if(reason==='wrong engine')assert.equal(hop.arrive('kyoto',street),false);
    if(reason==='failure')assert.equal(hop.arrive('star7',{ok:false}),false);
    assert.equal(hop.arrive('star7',sky),false);
    level.cancel();
    assert.equal(hop.arrive('star7',sky),false);
    assert.deepEqual(shown,[]);
  });
}
test('a lost canvas and a refused consumer never block the next switch',()=>{
  const {hop,engine,shown,sky,leaveStreet}=make();
  const bad = engine('kyoto');
  bad.readVisit=()=>{throw new Error('lost')};
  hop.leave('kyoto',bad,'star7');
  assert(hop.arrive('star7',sky));
  hop.leave('star7',sky,'kyoto');
  assert.equal(hop.arrive('kyoto',bad),false);
  leaveStreet();
  assert.equal(hop.arrive('star7',{ok:true,restoreVisit(){throw new Error('lost')}}),false);
  assert.equal(hop.arrive('star7',sky),false);
  assert.deepEqual(shown,['speech']);
});
