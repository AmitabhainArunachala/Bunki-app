import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src = readFileSync(new URL('../living-world/lw-modal.mjs',import.meta.url),'utf8');
const css = readFileSync(new URL('../living-world/lw.css',import.meta.url),'utf8');
function part(name) {
 const start=src.indexOf('function '+name+'(');
 assert.ok(start>=0,name);
 return src.slice(start,src.indexOf('\n}',start)+2);
}
const m=vm.runInNewContext(src.slice(src.indexOf('const PRINT_BOX = '),src.indexOf(';',src.indexOf('const PRINT_BOX = '))+1) +
 '\n'+part('lightStrokes')+'\n'+part('makeSurface')+'\n;({lightStrokes,makeSurface})',{HERE:'./'});
class Elem {
 constructor(tag){this.tag=tag;this.attrs={};this.children=[];this.classList=new Set();this.ownerDocument={createElementNS:(_,t)=>new Elem(t)};}
 setAttribute(k,v){this.attrs[k]=String(v)}
 getAttribute(k){return this.attrs[k]}
 append(...nodes){for(const n of nodes)n.parentNode=this;this.children.push(...nodes)}
 replaceChildren(...nodes){for(const n of this.children)n.parentNode=null;this.children=[];this.append(...nodes)}
 addEventListener(key,fn){this[key]=fn}
 getTotalLength(){return 60}
 getPointAtLength(n){return {x:n,y:29}}
}
test('keep stroke order and sub-stroke position across paper changes, even after a lost reader',()=>{
 const root=new Elem('div'), paths=['M0 0h12','M0 4h12','M0 8h12'], calls=[];
 m.lightStrokes(root,paths,1.75,n=>calls.push(n));
 const f=root.children[0], [near,actual,point]=f.children;
 assert.equal(f.attrs.viewBox,'-13.625 -13.625 136.25 136.25');
 assert.deepEqual(actual.children.map(n=>n.attrs.d),paths);
 assert.deepEqual(near.children.map(n=>n.attrs.d),paths);
 assert.equal(actual.children.filter(n=>n.classList.has('is-lit')).length,1);
 assert.ok(actual.children[1].classList.has('is-lit'));
 assert.equal(point.attrs.cx,'45');
 f.click({target:actual.children[1]});f.click({target:near.children[2]});
 f.click({target:point});root.replaceChildren();f.click({target:actual.children[0]});assert.deepEqual(calls,[2,3]);
 assert.match(css,/\.lw-glaze path\s*\{[^}]*pointer-events:\s*stroke/);
});
test('failed shader compilation still leaves the ink reading path operable',()=>{
 const canvas=new Elem('canvas');let released=0;
 canvas.getContext=()=>({getExtension:()=>({loseContext(){released++;}})});
 const s=m.makeSurface(class{constructor(){throw Error('no shaders');}},canvas);
 assert.equal(s.ok,false);assert.equal(released,1);assert.ok(canvas.classList.has('lw-hidden'));
 s.render();s.resize();s.destroy();
 assert.equal(m.makeSurface(class{constructor(){this.ok=true;}},new Elem('canvas')).ok,true);
});
test('an individual on/kun reading never supplies the ruby of an arbitrary compound',()=>{
 const block=src.slice(src.indexOf("// A character's dictionary reading"),src.indexOf('} else if (step === 3)',src.indexOf("// A character's dictionary reading")));
 assert.match(block,/show && !single/);
 assert.match(block,/sample\.word.*sample\.reading/);
 assert.match(block,/shownCues\.add/);
 assert.match(src,/inkOnly = inInk = true/);
 assert.match(src,/lightStrokes\(glaze, paths, last/);
 assert.match(src,/!alive \|\| view !== 'craft'/);
});
test('practice hides the answer and each response speaks the same radical it displays',()=>{
 const make=()=>{const e=new Elem('item');e.classList.remove=(...names)=>names.forEach(name=>e.classList.delete(name));e.classList.toggle=(name,enabled)=>{const on=enabled??!e.classList.has(name);if(on)e.classList.add(name);else e.classList.delete(name);return on;};return e;};
 const nodes={},el=k=>nodes[k]??=make();
 el('s1-choices').ownerDocument.createElement=make;
 const fn=vm.runInNewContext(part('renderIndexCheck')+'\n;renderIndexCheck');
 for(const lang of [0,1]){
  const tx=(...words)=>words[lang];
  fn(el,{primaryKanji:'場'},{choices:[{char:'海',radical:'水'},{char:'地',radical:'土'}],answer:'地',radical:'土'},tx,()=>true);
  const [wrong,right]=el('s1-choices').children;
  assert.equal(wrong.attrs['aria-label'],undefined);assert.equal(right.attrs['aria-label'],undefined);
  wrong.click();assert.ok(wrong.attrs['aria-label'].includes('水'));assert.ok(!wrong.attrs['aria-label'].includes('土'));
  assert.equal(right.attrs['aria-label'],undefined);
  right.click();assert.ok(right.attrs['aria-label'].includes('土'));assert.equal(right.attrs['aria-disabled'],'true');
 }
});
