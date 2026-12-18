import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createWorldDoor} from '../src/world-door.js';
function setup() {
  const events=[],stars=[{ch:'文'},{ch:'語'}],rows=[['沸騰','ふっとう'],['街','まち'],['街','がい'],['町','まち'],['町','まち'],['英語','えいご']];
  let ready=false,valid=true;
  const door=createWorldDoor({ready:()=>ready,starRecords:stars,kanjiByChar:new Map([['語',1],['文',0],['X',0]]),wordRows:rows,hideWordSet:new Set([5]),open:(k,i)=>{events.push([k,i]);return valid;}});
  return {door,events,setReady:()=>ready=true,reject:()=>valid=false};
}
test('open the precise word, keep the spelling whole, distinguish passages and return only to the latest owner',()=>{
 const {door,events,setReady}=setup(),calls=[];
 assert.equal(door.openWord('沸騰','ふっとう'),false);setReady();
 assert.equal(door.openWord('沸騰','フットウ',(...a)=>calls.push(['w',...a])),true);
 assert.deepEqual(events,[['w',0]]);
 for(const [word,r] of [['沸',null],['街',null],['町','まち'],['街','かい'],['英語','えいご'],['沸騰','ふどう']]) assert.equal(door.openWord(word,r),false);
 assert.equal(door.openKanji('X'),false);assert.equal(door.openKanji('文法'),false);
 assert.deepEqual(calls,[]);assert.deepEqual(events,[['w',0]]);
 assert.equal(door.openKanji('文',(...a)=>calls.push(['k',...a])),true);
 assert.deepEqual(events.at(-1),['k',0]);assert.deepEqual(calls,[['w',false]]);
 door.close();door.close();assert.deepEqual(calls,[['w',false],['k']]);
 assert.equal(door.openWord('街','がい'),true);assert.deepEqual(events.at(-1),['w',2]);
});
test('superseding a view tells the previous caller to stay closed, destruction is terminal',()=>{
 const {door,setReady,reject}=setup();setReady();const q=[];
 assert.equal(door.openKanji('語',x=>q.push(x)),true);
 reject();assert.equal(door.openWord('街','まち',x=>q.push('wrong')),false);
 assert.deepEqual(q,[]);door.supersede();door.close();assert.deepEqual(q,[false]);
 const a=setup();a.setReady();a.door.openKanji('語',x=>q.push(x));a.door.destroy();a.door.destroy();a.door.close();
 assert.deepEqual(q,[false,false]);assert.equal(a.door.openKanji('語'),false);
});
test('the actual engine exposes both routes and closes through the real world',()=>{
 const s=readFileSync(new URL('../src/kyoto-engine.js',import.meta.url),'utf8');
 assert.match(s,/worldDoor\s*=\s*createWorldDoor\(/);
 assert.match(s,/worldDoor\??\.openWord\(/);
 assert.match(s,/worldDoor\??\.openKanji\(/);
 const inside=(start,end)=>s.slice(s.indexOf(start),s.indexOf(end,s.indexOf(start)+start.length));
 assert.match(inside('onClose() {','function setLens'),/worldDoor\??\.close\(\)/);
 assert.match(inside('destroyed = true;','camCtrl.destroy()'),/worldDoor\??\.destroy\(\)/);
 assert.match(inside('function flyAltitude','function followWordIntoSky'),/worldDoor\??\.supersede\(\)/);
 assert.match(inside('function enterZone','function titleZone'),/worldDoor\??\.supersede\(\)/);
});
