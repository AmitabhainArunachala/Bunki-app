import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createLearningLevel} from '../modules/learning-level.mjs';
import {streetDiscovery} from '../sky/level-kyoto.mjs';

test('a preselected grade reaches the right Kyoto instance and later changes bypass retired surfaces',()=>{
  const src=readFileSync(new URL('../sky/mount.mjs',import.meta.url),'utf8');
  const block=(a,b)=>{
    const i=src.indexOf(a),j=src.indexOf(b,i+a.length);
    assert.ok(i>=0 && j>i);
    return src.slice(i,j);
  };
  const learningLevel=createLearningLevel();
  learningLevel.choose('N4');
  const calls=[];
  const make=id=>({setLearningLevel:s=>calls.push([id,s.level,s.preview])});
  const ctx={learningLevel,api:null,streetWord:null};
  runInNewContext(block('function retune(surface, state)','let host = null;'),ctx);
  const mount=()=>runInNewContext('(()=>{'+block('const mine = api;\n    // The level may','const up = await Promise.race')+'})()',ctx);
  ctx.api=make('one');
  mount();
  learningLevel.preview('N2');
  learningLevel.cancel();
  ctx.api=null;
  learningLevel.choose('N3');
  ctx.api=make('two');
  mount();
  learningLevel.choose('N1');
  assert.deepEqual(calls,[['one','N4',false],['one','N2',true],['one','N4',false],['two','N3',false],['two','N1',false]]);
});

test('an old street tap cannot activate a replacement after a canceled preview, turn, or pointer cancel',()=>{
  const old=globalThis.MutationObserver;
  try {
    const rows=[['買い物','かいもの','shopping',5],['小売','こうり','retail',2],
      ['夜','よる','night',5],['夜間','やかん','night',2]];
    const level=createLearningLevel(), log=[], spot={dataset:{spot:'street'}};
    const attrs={},listeners={};
    const button={setAttribute:(key,val)=>{attrs[key]=val;},addEventListener:(key,fn)=>{listeners[key]=fn;}};
    let observe;
    globalThis.MutationObserver=class {constructor(cb){observe=cb;} observe(){} disconnect(){}};
    const nav={querySelector:()=>spot,querySelectorAll:()=>[spot],prepend(){},ownerDocument:{createElement:()=>button},
      classList:{contains:()=>false}};
    const room=streetDiscovery({wrap:{querySelector:()=>nav},openWord:(w,r)=>log.push([w,r])},
      rows,level,()=> 'ja',()=>true);
    const off=level.subscribe(room.update);
    const click=(detail=1)=>listeners.click({detail,stopPropagation(){}});
    level.choose('N5');
    assert.equal(attrs['aria-label'],'N5　買い物（かいもの）を開く');
    listeners.pointerdown();
    level.preview('N2'); level.cancel(); click();
    listeners.pointerdown(); listeners.pointercancel(); click();
    listeners.pointerdown(); spot.dataset.spot='lane'; click(); // before observer
    observe();
    assert.deepEqual(log,[]);
    listeners.pointerdown(); click();
    level.choose('N2'); click(0);
    assert.deepEqual(log,[['夜','よる'],['夜間','やかん']]);
    off(); room.destroy(); click(0);
    assert.equal(log.length,2);
  } finally {
    if (old===undefined) Reflect.deleteProperty(globalThis,'MutationObserver');
    else globalThis.MutationObserver=old;
  }
});
