import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {registerEnglishEditions,sentenceEnglish,loadEnglish} from '../modules/reader-english.mjs';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
const load = name => readFileSync(new URL('../data/'+name,import.meta.url));
const orig = () => JSON.parse(load('articles/bunki-graded-n3-town.json'));
function el(tag,cls,text) {
  const attrs=new Map(),events={},children=[];
  return {tag,cls,text,children,dataset:{},isConnected:true,
    append(...items){children.push(...items);},
    remove(){this.isConnected=false;},
    setAttribute(k,v){attrs.set(k,v);}, removeAttribute(k){attrs.delete(k);},
    getAttribute:k=>attrs.get(k),hasAttribute:k=>attrs.has(k),addEventListener(k,fn){events[k]=fn;},
    click(){events.click({stopPropagation(){}});}};
}
test('Back restores the open line before positioning, only on this page and exact unchanged occurrence',async t=>{
  const old=globalThis.fetch; t.after(()=>globalThis.fetch=old);
  globalThis.fetch=async path=>{assert.equal(path,'data/catalog-english.json');return new Response(load('catalog-english.json'));};
  const p=orig(), other=orig(); registerEnglishEditions([p,other]);const lines=await loadEnglish(p);assert.ok(lines?.length>2);
  const title=p.title, owner={t:'sent'}, tx=(ja,en)=>en;
  function render(view=owner,i=0,edition=p,after,modify){
    const {start,end}=lines[i],part={passage:edition.id,start,tokens:edition.tokens.slice(start,end)};
    modify?.(part);const root=el('section');const ctrl=sentenceEnglish(root,edition,part,{owner:view,el,tx,after});
    if (edition.title === title) {
      assert.ok(ctrl);
      assert.equal(root.children.length, 1);
    } else {
      assert.equal(ctrl, undefined);
      assert.deepEqual(root.children, []);
    }
    return {ctrl,opened:()=>ctrl.getAttribute('aria-pressed')==='true',rows:()=>root.children.flatMap(w=>w.children).filter(n=>n.isConnected&&n.tag==='p').map(n=>n.text)};
  }
  const show=i=>new Promise(resolve=>render(owner,i,p,resolve).ctrl.click());
  assert.equal(render().opened(),false);
  await show(0);assert.deepEqual(render().rows(),[lines[0].text]);
  assert.deepEqual(render({...owner}).rows(),[]);
  assert.deepEqual(render(owner,1).rows(),[]);
  assert.deepEqual(render(null).rows(),[]);
  assert.deepEqual(render(owner,0,p,undefined,x=>x.tokens[0]={s:'異'}).rows(),[]);
  await show(1);const previous=render();previous.ctrl.click();
  assert.deepEqual(previous.rows(),[]);assert.deepEqual(render().rows(),[]);
  assert.deepEqual(render(owner,1).rows(),[lines[1].text]);
  assert.deepEqual(render(owner,1,other).rows(),[]);
  await show(2);assert.deepEqual(render(owner,2).rows(),[lines[2].text]);p.title+='x';assert.deepEqual(render(owner,2).rows(),[]);
  assert.deepEqual(Object.keys(owner),['t']);
});
