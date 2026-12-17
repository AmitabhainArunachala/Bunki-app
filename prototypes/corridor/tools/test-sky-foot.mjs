import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src = f => readFileSync(new URL('../sky/'+f,import.meta.url),'utf8');
const web=src('star6/sky-web.js'), world=src('star7/sky-world.js');
function extract(s,first,last){
  const start=s.indexOf(first),end=s.indexOf(last,start+first.length);
  assert.ok(start>=0 && end>start,first);
  return s.slice(start,end);
}
test('the first invitation fits a phone in either language and distinguishes keyboard from touch',()=>{
  const W={}, S={W:320};
  vm.runInNewContext(extract(world,'W.hintStar =','if (window.BunkiSkyWeb)'),{W,S});
  assert.match(W.hintStar('en',true),/Tap a star$/);
  assert.match(W.hintStar('en',false),/Pick a star$/);
  assert.match(W.hintStar('ja',true),/星をタップ$/u);
  assert.match(W.hintStar('ja',false),/星を選ぶ$/u);
  S.W=1200;
  assert.match(W.hintStar('ja',false),/言葉/u);
  assert.match(W.hintStar('en',true),/words/);
});
test('a short landscape keeps the legend, the selected character, the remaining choices and native scroll',()=>{
  const code=extract(web,'if (hand && text && cls', '\n    }\n');
  const env={hand:true,S:{W:688,H:320,foot:60},W:{lens:'star',D:{kanji:[['糸']]},star:{sel:0,why:-1},starCount:()=>[2,12,true]},
    skey:{classList:{contains:()=>true}},skeyT:[{nodeValue:'one　line'},{nodeValue:'two　lines'}],
    copy:{},hint:{hasAttribute:()=>true,scrollTop:12},opt:{lang:'en'}};
  vm.runInNewContext("let marginKey=''; function draw(text,cls='line'){"+code+'}',env);
  env.draw('label');
  assert.match(env.copy.textContent,/糸 · 2\/12\nTap 糸 for more\nTap a word to open it\none line\ntwo lines/);
  assert.match(env.hint.className,/fold-key/);
  assert.equal(env.hint.scrollTop,0);
  env.hint.scrollTop=36;env.draw('label');assert.equal(env.hint.scrollTop,36);
  env.opt.lang='ja';env.draw('label');
  assert.match(env.copy.textContent,/糸 · 2\/12\n続きは糸をタップ/u);
  env.W.star.why=3;env.draw('left　・　right');
  assert.equal(env.copy.textContent,'left\nright\none line\ntwo lines');
  env.S.H=844;env.draw('left　・　right');assert.equal(env.copy.textContent,'left　・　right');
  env.S.H=320; env.W.star.wv={};env.draw('word');assert.equal(env.copy.textContent,'word');
  env.hand=false; env.W.star.wv=null;env.draw('classic');assert.equal(env.copy.textContent,'classic');
});
test('scrollable text owns its arrows but never traps Escape',()=>{
  const code=extract(world,"if (e.key !== 'Escape' && e.composedPath","if (e.key === 'Escape')");
  const dispatch=vm.runInNewContext('(e)=>{'+code+'return true}');
  const key=(key,focused)=>dispatch({key,composedPath:()=>[{matches:q=>focused&&q==='.hint[tabindex]'}]});
  for (const k of ['ArrowUp','ArrowDown','PageDown','End']) {
    assert.equal(key(k,true),undefined);
    assert.equal(key(k,false),true);
  }
  assert.equal(key('Escape',true),true);
  assert.match(web,/observer\.disconnect\(\); unbind\?\.\(\)/);
  assert.match(web,/\.hint\.on:not\(\.top\)\[tabindex\]/);
  assert.match(web,/--rail-free:[^;]+--sky-foot/);
  assert.match(src('mount.mjs'),/var\(--nav-clearance,64px\) \+ 66px/);
  assert.match(src('star7/chart-ink.mjs'),/max-height: 600px[\s\S]+left: calc\(60px \+ env\(safe-area-inset-left/);
});
