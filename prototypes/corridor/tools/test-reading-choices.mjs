import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { corridorDeclarations } from '../../../tools/corridor-declarations.mjs';
const glossSource = corridorDeclarations('corridor.js', ['WRITTEN_GLOSS_INDEX', 'writtenGlosses']);
const s=readFileSync(new URL('../modules/dictionary.mjs',import.meta.url),'utf8');
function extract(name) {
  const i=s.indexOf('function '+name+'(');
  assert.ok(i>=0);
  return s.slice(i,s.indexOf('\n}',i)+2);
}
const el=(tag,cls,text)=>({tag,cls,text,dataset:{},children:[],attr:{},classList:{add(){}},
  append(...items){this.children.push(...items)},querySelector(){return null},
  setAttribute(k,v){this.attr[k]=v},addEventListener(k,fn){this[k]=fn}});
const all=n=>[n,...n.children.flatMap(all)];
function render(form,pairs,seq,reading,head=false){
  const calls=[], container=el('div'), node={id:form,t:'word',seq,reading,from:{passage:'prose',index:42}};
  const env={D:{dict:{[form]:{}}},dictionaryRowsForForm:()=>pairs,
    dictionaryReadingSummaries:r=>r.slice(1).map(([r,g])=>[r,form,g]),dictionaryReadingSupportsForm:()=>true,
    el, withEn:a=>a, tx:(_,s)=>s, lookup:()=>({r:reading}), kataToHira:s=>s,S:{stack:[node]},
    document:{createTextNode:t=>el('text','',t)},go:(n,c)=>calls.push({n,c})};
  const fn=Function(...Object.keys(env),glossSource+'\n'+['dictionaryHomographChoices','homographLines','renderDictionaryHomographs'].map(extract).join('\n')+'\nreturn renderDictionaryHomographs;')(...Object.values(env));
  fn(container,node,{head});
  const rows=container.children[0]?.children.filter(n=>n.tag==='button')||[];
  return {rows,calls,lines:rows.map(row=>all(row).filter(el=>el.cls==='row-gloss').map(el=>el.text))};
}
test('each alternate reading shows its own meaning and keeps its own accessible name',()=>{
  const pairs=[[1,['せいぶつ','living thing']],[2,['なまもの','raw food']]];
  for(const flag of [true,false]){
    const {rows,calls,lines}=render('生物',pairs,'1','せいぶつ',flag);
    assert.deepEqual(lines,[['living thing'],['raw food']]);
    for(const r of rows) assert.equal(r.attr['aria-label'],undefined);
    assert.deepEqual(rows.map(n=>n.attr['aria-pressed']),['true','false']);
    rows[0].click();assert.deepEqual(calls,[]);
    rows[1].click();assert.equal(calls[0].n.seq,'2');
    assert.equal(calls[0].n.reading,'なまもの');
    assert.equal(calls[0].n.from.index,42);
    assert.equal(calls[0].c.invoker,rows[1]);
  }
});
test('equivalent readings in one entry share a single line with visible evidence',()=>{
  const {rows,lines}=render('明日',[[3,['あした','tomorrow'],['あす','tomorrow']],[4,['みょうにち','tomorrow']]],'3','あす');
  assert.equal(rows.length,2);assert.deepEqual(lines,[['tomorrow'],['tomorrow']]);
  assert.ok(all(rows[0]).some(n=>n.text==='あした'));
  assert.ok(all(rows[0]).some(n=>n.text==='あす'));
  assert.ok(!all(rows[1]).some(n=>n.text==='あす'));
});
test('only a single full-entry shortcut omits its repeated summary',()=>{
  const args=['川',[[5,['かわ','river']]],null,'かわ'];
  assert.deepEqual(render(...args,false).lines,[['river']]);
  const {rows,lines}=render(...args,true);
  assert.deepEqual(lines,[[]]);assert.ok(rows[0].attr['aria-label'].includes('かわ'));
});
