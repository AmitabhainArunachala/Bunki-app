import {readFileSync as read} from 'node:fs';
import {webcrypto} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {articleEnglishControl as articleEnglish,sentenceEnglish,registerEnglishEditions} from '../modules/reader-english.mjs';
if (!globalThis.crypto) globalThis.crypto=webcrypto;
const file=n=>read(new URL('../'+n,import.meta.url),'utf8');
class E{
 constructor(tag,cls,text){this.tag=tag;this.className=cls;this.textContent=text;this.dataset={};this.attrs={};this.isConnected=true;this.nodes=[];}
 setAttribute(n,v){this.attrs[n]=String(v)}
 removeAttribute(n){delete this.attrs[n]}
 hasAttribute(n){return Object.hasOwn(this.attrs,n)}
 addEventListener(k,f){this[k]=()=>f({stopPropagation(){}})}
 append(...nodes){this.nodes.push(...nodes)}
 after(node){this.adjacent=node}
 remove(){this.isConnected=false}
}
const host={el:(...a)=>new E(...a),tx:(_,en)=>en};
const p={id:'paper',tokens:[{s:'雨'},{s:'。'},{s:'霧'},{s:'！'}],title:'Paper',paras:[0,2],text:'雨。霧！'};
const reader=()=>{const r=new E();r.id='reader';r.paragraphs=[new E(),new E()];r.querySelectorAll=()=>r.paragraphs;r.paragraphs[1].querySelector=()=>({dataset:{index:'2'}});return r};
test('the paper and four sentence views are wired without a new learner event',()=>{
 const c=file('corridor.js'),w=file('modules/worlds.mjs'),e=file('modules/reader-english.mjs');
 assert.match(c,/registerEnglishEditions\(D.passages\)/);assert.match(c,/articleEnglish\(head, reader, p,/);
 for(const name of ['pane','line','box'])assert.ok(c.includes('sentenceEnglish('+name+','));
 assert.match(w,/sentenceEnglish\(sheet,/);assert.match(w,/sentenceSource\(node.tokens, node.passage, node.start\)/);
 assert.match(c,/readingTitle\(p, true\)/);
 for(const key of ['modules/reader-english.mjs','data/catalog-english.json'])assert.ok(file('sw.js').includes("'"+key+"'"));
 assert.match(file('../../scripts/build-corridor-site.mjs'), /modules\/reader-english\.mjs/);
 assert.doesNotMatch(e,/innerHTML|localStorage|sessionStorage|postMessage|window\.|gradeCard/);
 assert.ok(file('rooms/read.css').includes('p.parallel-english'));
});
test('default folded, reverses safely, stale mounts do not inject, missing availability has a visible error',async()=>{
 const head=new E(), r=reader();
 assert.equal(articleEnglish(head,r,p,host),undefined);
 registerEnglishEditions([p]);
 const b=articleEnglish(head,r,p,host);
 assert.equal(b.attrs['aria-pressed'],'false');
 assert.equal(head.nodes.length,2);
 assert.equal(b.attrs['aria-controls'],'reader');
 const bank=new E(),btn=sentenceEnglish(bank,null,{en:'Just one sentence.'},host);
 btn.click();assert.equal(bank.nodes[0].nodes[2].textContent,'Just one sentence.');
 assert.equal(btn.attrs['aria-pressed'],'true');btn.click();assert.equal(bank.nodes[0].nodes[2].isConnected,false);
 assert.equal(btn.attrs['aria-pressed'],'false');
 let fail;globalThis.fetch=async()=>new Promise((_,reject)=>{fail=reject;});
 b.click();assert.ok(b.hasAttribute('aria-busy'));b.click();fail(Error());
 await new Promise(r=>setImmediate(r));
 assert.equal(head.nodes[1].hidden,true);
 assert.equal(r.paragraphs[0].adjacent,undefined);
 globalThis.fetch=async()=>new Response('changed edition');
 b.click();await new Promise(r=>setTimeout(r,40));
 assert.equal(head.nodes[1].hidden,false);assert.equal(b.attrs['aria-pressed'],'false');
 assert.equal(r.paragraphs[0].adjacent,undefined);
});
