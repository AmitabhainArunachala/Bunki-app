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
const tipFit=extract(web,'function fitSkyTip(', '// Shape evidence only.');
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
test('The note follows its glyph without clipping under either rail, the chart or the tabs',()=>{
  const fit=vm.runInNewContext(tipFit+'\nfitSkyTip',{clamp});
  for(const [W,H,safe] of [[320,568,0],[390,844,47],[1280,860,0]]){
    const S={W,H,foot:60,mask:[
      [28,H*.48,28,H*.24],[W-33,H*.48,26,H*.31],[112,91+safe,100,22]
    ]};
    const box={w:Math.min(W-142,282),h:48,top:6+safe,blocks:[[W/2,H-96,92,22]]};
    for(const x of [8,61,W/2,W-64,W-8]) for(const y of [safe+14,H/2,H-78])
      for(const below of [false,true]){
        const pos=fit(S,{},box,x,y,30,below);
        assert.ok(pos,[W,H,x,y,below].join('/'));
        const {left,top}=pos;
        assert.ok(left>=6 && left+box.w<=W-6 && top>=box.top && top+box.h<=H-S.foot-6);
        assert.ok(top+box.h<=y-23 || top>=y+23);
        for(const [cx,cy,rx,ry] of S.mask.concat(box.blocks))
          assert.ok(left>=cx+rx+4 || left+box.w<=cx-rx-4 ||
            top>=cy+ry+4 || top+box.h<=cy-ry-4);
      }
    const mid=fit(S,{fHits:[{x:W/2,y:H/2-40,w:60,h:20}]},box,W/2,H/2,30,false);
    assert.equal(mid.left,(W-box.w)/2);
    assert.ok(mid.top>H/2);
    assert.equal(fit(S,{},box,-5,H/2,30,false),null);
  }
});
test('The same word can belong to two stars. Its live note stays at the hovered occurrence',()=>{
  const S={W:390,H:844,foot:60,maskBoxes:[],pointer:{x:69,y:217},mask:[[28,390,28,280]]};
  const word={wi:0,x:69,y:217,w:71,h:22};
  const W={lens:'star',D:{kanji:[['水']],words:[['水木','すいもく','water and wood']]},
    star:{sel:-1,fHits:[{...word,x:299},word],wHits:[],pHits:[]}};
  let reads=0;
  const ui={getBoundingClientRect:()=>({width:195,top:10,left:25}),
    querySelectorAll:()=>{reads++;return [{style:{},getBoundingClientRect:()=>({left:57,top:85,width:125,height:22})}]}};
  const tip={firstChild:{},lastChild:{},offsetWidth:142,offsetHeight:47,style:{},
    getAttribute(k){return this[k]},setAttribute(k,v){this[k]=v},classList:{toggle(){},add(){}}};
  const code=[tipFit,extract(web,'let tipRoom;','web.after ='),
    'let tipOn;',extract(web,'function setTip(h)', 'W.onHover ='),
    '({setTip,placeSkyTip})'].join('\n');
  const {setTip,placeSkyTip}=vm.runInNewContext(code,{S,W,ui,tip,clamp,hand:true,
    trailEl:{offsetTop:105},marginKey:'',frontBtn:null,wcardWi:-1,
    rdS:()=>W.D.words[0][1],glossOf:()=>W.D.words[0][2]});
  setTip({t:'w',i:0});
  placeSkyTip(296,614,27,false);
  assert.equal(tip.style.transform,'translate(60.0px,233.0px)');
  assert.equal(tip.style.opacity,'1');
  assert.equal(tip.firstChild.textContent,'すいもく');
  assert.equal(tip.lastChild.textContent,'water and wood');
  word.y-=4;
  placeSkyTip(296,614,27,false);
  assert.equal(tip.style.transform,'translate(60.0px,229.0px)');
  assert.equal(reads,1);
  S.maskBoxes=[];S.pointer.x=299;
  placeSkyTip(296,614,27,false);
  assert.equal(reads,2);
  assert.equal(tip.style.transform,'translate(228.0px,233.0px)');
  S.mask=[[195,422,195,422]];
  placeSkyTip(296,614,27,false);
  assert.equal(tip.style.opacity,'0');
  assert.equal(tip['aria-hidden'],'false');
  W.star.fHits=[];
  placeSkyTip(296,614,27,true);
  assert.equal(tip['aria-hidden'],'true');
  W.star.sel=0;
  for(const hit of [null,{t:'s',i:0},{t:'vw'},{t:'vv'},{t:'sc'},{t:'sa'},{t:'vk',more:3}]){
    setTip(hit);
    assert.equal(tip.style.opacity,'0');
    assert.equal(tip['aria-hidden'],'true');
  }
});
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
test('The seventh sky preserves counts and choices without announcing a legacy colour key',()=>{
  const code=extract(web,'function margin() {','/* (builder 4) a word touched a second time');
  const W={figRed:false,lens:'star',fonts:true,D:{kanji:[['糸']]},
    star:{ok:true,kk:1,fzS:0,sel:0,why:-1},starCount:()=>[2,12,true]};
  const S={W:688,H:320,foot:60,look:'night'};
  const opt={lang:'en'},copy={},hint={hasAttribute:()=>false};
  const draw=vm.runInNewContext("let marginKey='';"+code+'\nmargin',
    {W,S,opt,copy,hint,hand:true,web:{cur:null},L:{starLit:(k,n,t)=>k+' '+n+'/'+t},
      ui:{append:()=>assert.fail('no legend may be mounted')},
      el:()=>assert.fail('a hidden swatch still exposes its meaning to screen readers')});
  draw();
  assert.equal(copy.textContent,'糸 · 2/12\nTap 糸 for more\nTap a word to open it');
  opt.lang='ja';draw();
  assert.equal(copy.textContent,'糸 · 2/12\n続きは糸をタップ\n言葉をタップしてひらく');
  for (const [w,h] of [[390,844],[1280,860]]) {
    Object.assign(S,{W:w,H:h});draw();
    assert.equal(copy.textContent,'糸 2/12');
  }
});
test('The mounted family keeps focus, scrolling and activation but still releases Escape',()=>{
  const gate=extract(world,'const control = e.composedPath', "if (e.key === 'Escape')");
  const button={closest:q=>q==='.sky-hand'};
  for(const key of ['Enter','ArrowUp','ArrowDown','PageDown','Home','End','Escape']) {
    const event={key,composedPath:()=>[button]};
    const run=owned=>vm.runInNewContext('(()=>{'+gate+'return true})()',
      {e:event,wrap:{contains:b=>owned&&b===button}});
    assert.equal(run(true),key==='Escape'?true:undefined);
    assert.equal(run(false),true);
  }
});
test('scrollable text owns its arrows but never traps Escape',()=>{
  const code=extract(world,'const control = e.composedPath', "if (e.key === 'Escape')");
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
test('the host level slider owns its keys before the chart or camera in the shadow tree',()=>{
  const body={}, host={}, rail={id:'lvl'}, document={body,documentElement:{},activeElement:rail};
  const wrap={getClientRects:()=>[{}],getRootNode:()=>({host}),contains:()=>false};
  const chartKeys=[], place={}, star={place7:place};
  const W={nightChart:{key:e=>{ chartKeys.push(e.key); return false; }}};
  const code=extract(world,'const onKey = (e) => {',"if (e.key === 'Escape')");
  const dispatch=vm.runInNewContext(code+'return true; }; onKey',{document,wrap,W,star,api:{},S:{}});
  for(const key of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','Escape'])
    assert.equal(dispatch({key,target:rail,composedPath:()=>[rail]}),undefined);
  assert.deepEqual(chartKeys,[]);
  assert.strictEqual(star.place7,place);
  for(const target of [body,host]) {
    document.activeElement=target;
    assert.equal(dispatch({key:'ArrowUp',target,composedPath:()=>[target]}),true);
  }
  assert.deepEqual(chartKeys,['ArrowUp','ArrowUp']);
});
