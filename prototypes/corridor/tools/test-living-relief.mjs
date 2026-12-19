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
const m=vm.runInNewContext(part('makeSurface')+'\n;({makeSurface})',{HERE:'./'});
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
 // Parts has no stroke-order mode (John, 2026-12-19): the relief carries no touchable stroke and no toggle.
 assert.doesNotMatch(src,/lightStrokes|data-el="ink-toggle"|paperChosen/);
});
test('a kanji with no built scene opens practice on the sentence: the radical question is gone',()=>{
 const body=src.slice(src.indexOf('  function enterStep('),src.indexOf('  function showS3Choices('));
 assert.match(body,/if \(s === 1 && !built\) s = 2;/);
 assert.match(body,/firstStep\.classList\.toggle\('lw-hidden', !built\)/);
 assert.doesNotMatch(src,/renderIndexCheck|indexShapeHint|lw-index-option/);
});
