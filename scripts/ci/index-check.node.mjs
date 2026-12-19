import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexComparison } from '../../prototypes/corridor/living-world/lw-data.mjs';
const file = path => readFileSync(new URL('../../prototypes/corridor/living-world/' + path,import.meta.url),'utf8');
const src = file('lw-modal.mjs');
const declaration = src.match(/^function renderIndexCheck\([^]*?^}/m);
assert.ok(declaration);
const draw = vm.runInNewContext('(' + declaration[0] + ')',{});
const data = { 文:[67,'文'],斐:[67,'文'],対:[41,'寸'],済:[85,'水'] };
const host = {
  getKanji: glyph => ({ rad:data[glyph][0],radChar:data[glyph][1] }),
  findIndexContrasts: ()=>['済','対'],
};
const entry = { primaryKanji:'文',radical:{char:'文'},tier:1,familyChars:['文','斐'] };
function mount(ja=false) {
  const createElement = () => {
    const flags=new Set();
    return {
      children:[],ownerDocument:{createElement},attributes:{},textContent:'',
      addEventListener(k,fn){assert.equal(k,'click');this.tap=fn;},
      append(b){this.children.push(b);b.parentNode=this;},
      replaceChildren(){for(const b of this.children)b.parentNode=null;this.children=[];},
      setAttribute(k,v){this.attributes[k]=v;},
      classList:{add:k=>flags.add(k),remove:k=>flags.delete(k),toggle:(k,add)=>add?flags.add(k):flags.delete(k)},
      flags,
    };
  };
  const els=new Map();
  const el=k=>{if(!els.has(k))els.set(k,createElement());return els.get(k);};
  const context = { current:true },tx=(j,e)=>ja?j:e;
  const render=(exercise)=>draw(el,entry,exercise,tx,()=>context.current);
  render(indexComparison(entry,host));
  return {el,render,context};
}
for(const ja of [false,true]) test('bare shapes give a precise contrast and allow a second try '+(ja?'ja':'en'),()=>{
  const {el}=mount(ja);
  const options=el('s1-choices').children;
  assert.equal(options.length,3);
  assert.deepEqual(options.map(o=>o.textContent).sort(),['斐','対','済'].sort());
  assert.equal(el('s1-frame').textContent,'文');
  const next=el('btn-s1-next'),hint=el('btn-s1-hint'),fb=el('s1-fb');
  assert.ok(next.flags.has('lw-hidden')&&!hint.flags.has('lw-hidden'));
  assert.equal(fb.textContent,'');
  for (const option of options) {
    assert.equal(option.lang,'ja');
    assert.equal(option.type,'button');
    assert.equal(option.flags.size,0);
    assert.equal(option.children.length,0);
    assert.deepEqual(option.attributes,{});
  }
  const tap=ch=>options.find(b=>b.textContent===ch).tap();
  tap('対');
  assert.match(fb.textContent,/対.*寸/);
  assert.ok(!fb.textContent.includes('斐'));
  assert.ok(next.flags.has('lw-hidden'));
  tap('斐');
  assert.match(fb.textContent,/文.*斐/);
  if (ja) assert.doesNotMatch(fb.textContent,/[A-Za-z]/);
  assert.ok(!next.flags.has('lw-hidden')&&hint.flags.has('lw-hidden'));
  const before=fb.textContent;
  tap('済');
  assert.equal(fb.textContent,before);
});
test('retired and replaced exercises have no effect and absent peers leave a way on',()=>{
  const {el,render,context}=mount();
  const old=el('s1-choices').children[0];
  context.current=false;old.tap();
  assert.equal(el('s1-fb').textContent,'');
  context.current=true;render(null);old.tap();
  assert.equal(el('s1-choices').children.length,0);
  assert.equal(el('s1-fb').textContent,'');
  assert.ok(!el('btn-s1-next').flags.has('lw-hidden'));
  assert.ok(el('btn-s1-hint').flags.has('lw-hidden'));
});
test('ordinary practice never asks the 3D renderer for a guessed mask',()=>{
  const body=src.slice(src.indexOf('  function enterStep('),src.indexOf('  function showS3Choices('));
  assert.match(body,/renderIndexCheck\(el, here, indexComparison\(here, host\)/);
  assert.doesNotMatch(body,/setDynamicKanji/);
  assert.ok(body.indexOf('renderIndexCheck')<body.indexOf('ensureBuildGL()'));
  assert.match(src,/data-el="s1-fb" role="status"/);
  assert.match(file('lw.css'),/\.lw-cbtn\.lw-index-option/);
});
