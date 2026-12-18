import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
const src=readFileSync(new URL('../build-app.mjs',import.meta.url),'utf8');
const raw=readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
const i=src.indexOf('function held('),end=src.indexOf('\n}',i);
const SCOPE='#bunki-sky .bunki-kyoto-wrap';const held=runInNewContext('('+src.slice(i,end+2)+')',{SCOPE});
test('the carrying class is on the wrap itself; hide the wrong world, prompts and controls',()=>{
 for(let target of ['#world-overlay','#living-sentence-bar','#prox-cta','#city-nav-dock']){
  let sel='.is-lifting-ink '+target;assert.equal(held(sel),SCOPE+sel);assert.ok(raw.includes(sel));
 }
 for(const name of ['.is-flow div','.is-lifting-inked .c','#world-overlay','.is-lifting-ink-foo p'])assert.equal(held(name),SCOPE+' '+name);
 assert.equal(held('body[data-tier="street"]'),SCOPE+'[data-tier="street"]');
 assert.match(raw,/\.is-lifting-ink #city-nav-dock\s*\{[^}]*visibility:\s*hidden/);
});
