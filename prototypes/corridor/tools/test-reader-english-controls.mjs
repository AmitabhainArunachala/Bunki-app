import {readFileSync as read} from 'node:fs';
import {webcrypto} from 'node:crypto';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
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
 assert.match(c,/registerEnglishEditions\(D.passages\)/);
 assert.ok(c.includes("englishToggle.id = 'reader-english'"));
 assert.ok(c.includes('setReaderEnglish(!readerEnglishOn())')&&c.includes('paintReaderEnglish(p)'));
 assert.ok(c.includes("el('span', 'para-en-s', row[2])"));
 assert.ok(c.includes('articleEnglish(p, start, end - start)'));
 assert.ok(c.includes('articleEnglish(p, start, end + 1 - start)'));
 assert.ok(file('modules/dictionary.mjs').includes('en: articleEnglish(p, start, sentence.length)'));
 assert.ok(c.includes('sentenceEnglish(box,'));
 assert.ok(c.includes('completeExampleEnglish(text, node, ex)'));
 assert.ok(w.includes('node.en || articleEnglish(home0, node.start, node.tokens.length)'));
 assert.ok(w.includes('completeExampleEnglish(english, node)'));
 assert.ok(c.includes('sentenceSource(node.tokens, node.passage, node.start)'));
 assert.ok(file('rooms/read.css').includes('#reader > .para-en > .para-en-s'));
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

test('the same article range paints its issued English on paper, in lookup and on the sentence',async()=>{
 const c=file('corridor.js'),w=file('modules/worlds.mjs');
 const lift=(s,name)=>{
  const at=s.search(new RegExp('^(?:async )?function '+name+'\\(','m')),end=s.indexOf('\n}',at);
  assert.ok(at>=0&&end>at,name);
  return s.slice(at,end+2);
 };
 const path='archive/wikinews-3555.json';
 const p=JSON.parse(file('data/articles/'+path));
 p.file=path;
 const start=394,end=422,index=400,tokens=p.tokens.slice(start,end);
 const wanted='The Associated Press, Kyodo News, and others reported that at least 25 people were killed and more than 100 were injured.';
 const node={passage:p.id,start,tokens},document={getElementById:id=>id==='reader'?r:null};
 const r=new E(),line=new E(),opened=new E(),calls=[];
 const breaks=p.paras.map(()=>({before(n){this.line=n;}}));
 r.classList={toggle(){}};
 r.querySelectorAll=sel=>sel===':scope > .para-break'?breaks:[];
 const S={view:'reader',passageId:p.id,stack:[node]};
 const env={...host,window:{},document,S,D:{passages:[p]},readerEnglishOn:()=>true,queueMicrotask,
  fetch:async url=>{calls.push(url);return new Response(file(url));}};
 runInNewContext(['ensureArticleEnglish','articleEnglish','paintReaderEnglish','readerContextEnglish','completeExampleEnglish']
  .map(name=>lift(c,name)).concat(lift(w,'sentenceSource')).join('\n'),env);
 env.paintReaderEnglish(p);
 env.readerContextEnglish(line,{p,start,end,index,quote:tokens.map(t=>t.s).join('')},()=>true);
 env.completeExampleEnglish(opened,node);
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls,['data/articles/en/'+path]);
 const paper=breaks[p.paras.indexOf(start)+1].line;
 assert.equal(paper.lang,'en');
 const spans=paper.nodes.filter(n=>n.className==='para-en-s'&&n.dataset.from===String(start));
 assert.equal(spans.length,1);
 assert.equal(spans[0].dataset.to,String(end));
 assert.equal(spans[0].textContent,wanted);
 assert.equal(line.hidden,false);assert.equal(line.textContent,wanted);
 assert.equal(opened.hidden,false);assert.equal(opened.textContent,wanted);
 assert.equal(env.articleEnglish(p,390,32),'Situation of the victims '+wanted);
 const stale=new E();node.start++;
 env.completeExampleEnglish(stale,node);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(stale.textContent,undefined);
});
