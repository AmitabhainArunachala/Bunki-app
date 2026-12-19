// A small event harness for the real controller and the full shipped map.
// A browser, separately, judges layout, rendered pixels and input timing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
const raw=file=>readFileSync(new URL('../sky/star7/'+file,import.meta.url),'utf8');
const code=raw('wall.js'), catalogue=JSON.parse(raw('wall.json'));
const letters=Array.from(catalogue.wall.chars);
const tick=()=>new Promise(resolve=>setImmediate(resolve));

async function run({lang='en',delay=false,front=[],width=390,height=844,allow=()=>true}={}) {
  let pending,paint,clock=1000,css='';
  const open=[], fills=[];
  const context={
    setTransform(){},clearRect(){},drawImage(){},strokeRect(){},fillText(){},
    fillRect(...a){fills.push(a);},measureText(s){return {width:s.length*18};},
    createLinearGradient(){return {addColorStop(){}};},
  };
  class Elem {
    constructor(tag){
      this.tag=tag;this.dataset={};this.children=[];this.listeners={};this.attrs={};
      this.flags=new Set();this.classList={
        contains:k=>this.flags.has(k),add:k=>this.flags.add(k),remove:k=>this.flags.delete(k),
        toggle:(k,yes)=>yes?this.flags.add(k):this.flags.delete(k),
      };this.style={};
    }
    getContext(){return context;}
    append(...nodes){this.children.push(...nodes);}
    insertBefore(n){this.append(n);}
    replaceChildren(...vs){this.children=[...vs];}
    set textContent(s){this.text=s;this.children=[];}
    get textContent(){return [this.text,...this.children.map(n=>n.textContent)].join('');}
    setAttribute(k,v){this.attrs[k]=v;}
    getAttribute(k){return this.attrs[k];}
    querySelector(selector){return selector==='.tools'?tools:null;}
    querySelectorAll(tag){return this.children.filter(n=>n.tag===tag);}
    addEventListener(type,f){(this.listeners[type]??=[]).push(f);}
    dispatch(type,over={}){
      const e={target:this,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...over};
      for(const listener of this.listeners[type]||[])listener(e);
      return e;
    }
    getBoundingClientRect(){return this.className==='wall7-line'?{top:56,bottom:138,left:10}:{width,height,left:0,top:0};}
    getRootNode(){return {host:root};}
    contains(n){return n===this||this.children.some(c=>c.contains(n));}
    closest(q){return q.split(/, */).includes(this.tag)?this:null;}
    select(){this.selected=true;}
    focus(){document.activeElement=root;root.inner=this;}
  }
  const root=new Elem('div'),wrap=new Elem('div'),tools=new Elem('nav');
  wrap.append(tools);wrap.classList.add('hand-seals');
  const window=new Elem('window'),document={createElement:t=>new Elem(t),body:new Elem('body'),documentElement:new Elem('html')};
  window.BunkiSky={css:s=>css+=s};window.devicePixelRatio=2;
  const env={window,document,fetch:()=>new Promise(r=>{
    pending=()=>r({ok:true,json:()=>structuredClone(catalogue)});
    if(!delay)pending();
  }),performance:{now:()=>clock},setTimeout(){},cancelAnimationFrame(){paint=null;},
    requestAnimationFrame:f=>{paint=f;return 1;},getComputedStyle:()=>({getPropertyValue:()=>''})};
  runInNewContext(code,env);
  const api={S:{foot:56,reduced:true},wrap,W:{frontList:front.map((_,i)=>i),D:{words:front.map(v=>[v])}}};
  window.BunkiSkyWall(api,{wallUrl:'wall.json',lang,canOpen:allow,onOpen:t=>open.push(t.char)});
  const wall=api.wall;
  const by=k=>wrap.children.find(x=>x.className==='wall7-'+k);
  const cv=wrap.querySelectorAll('canvas')[0],form=by('find'),input=form?.children[0];
  function key(k,target=cv,over={}){return window.dispatch('keydown',{key:k,target,composedPath:()=>[target],...over});}
  function seek(g){input.value=g;input.dispatch('input');return form.dispatch('submit');}
  function frame(){const f=paint;paint=null;clock+=220;f?.(clock);}
  wall.show('wall');await tick();
  return {root,by,wrap,api,cv,wall,key,seek,frame,open,form,input,tools,css,fills,pending};
}

test('all 5,477 positions can be addressed on each map, including edge tiles',async()=>{
  const {wall,form,seek,cv,by,root,key}=await run();
  assert.equal(letters.length,5477);assert.equal(new Set(letters).size,letters.length);
  assert.equal(cv.tabIndex,0);assert.match(cv.getAttribute('aria-label'),/arrows/i);
  assert.equal(by('report').getAttribute('role'),'status');
  for(const layout of ['wall','colour']){
    wall.show(layout);
    for(const [i,c] of letters.entries()){
      if (wall.picked() >= 0) key("Escape");
      assert.ok(seek(c).defaultPrevented);
      assert.equal(wall.picked(),i);
      const p=wall.at(c);
      assert.ok(p.px>=44&&p.x-p.px/2>=56&&p.x+p.px/2<=390-66&&p.y-p.px/2>138&&p.y+p.px/2<844-56);
      assert.equal(by('line').children[0].textContent,c);
      assert.ok(by('report').textContent.startsWith(c));
      assert.equal(root.inner,cv);
      assert.ok(form.hidden);
    }
  }
});
test('composition, invalid queries, unrelated keys, paused screens and unavailable pages', async()=>{
  const {api,wall,key,form,seek,input,open,cv,tools,root}=await run({lang:'ja',allow:t=>t.char!=='文'});
  assert.match(cv.getAttribute('aria-label'),/矢印/u);
  const initial=wall.view();
  for(const text of ['','文文','あ','abc','文。']){
    seek(text);assert.ok(form.children.at(-1).textContent);
    assert.equal(wall.picked(),-1);assert.deepEqual(wall.view(),initial);
  }
  input.dispatch('compositionstart');seek('文');assert.equal(wall.picked(),-1);
  assert.ok(!key('Enter',input,{isComposing:true}).defaultPrevented);
  input.dispatch('compositionend');
  assert.ok(!key('0',input).defaultPrevented);assert.equal(input.value,'文');
  seek(' 文 ');key('Enter');assert.deepEqual(open,[]);
  assert.equal(root.inner,cv);const start=wall.picked();
  for(const detail of [{ctrlKey:true},{altKey:true},{metaKey:true},{keyCode:229},{isComposing:true}]){
    assert.ok(!key('ArrowUp',cv,detail).defaultPrevented);
  }
  assert.ok(!key('ArrowLeft',tools.children[0]).defaultPrevented);
  assert.ok(!key('Enter',tools.children[0]).defaultPrevented);
  assert.ok(!key('ArrowUp',root).defaultPrevented);
  assert.equal(wall.picked(),start);
  api.setPaused(true);key('Escape');key('0');key('ArrowUp');seek('目');
  assert.equal(wall.picked(),start);api.setPaused(false);
  key('Escape');assert.equal(wall.picked(),-1);assert.equal(wall.mode(),'wall');
  key('Escape');assert.equal(wall.mode(),'');assert.ok(cv.hidden&&form.hidden);
  assert.ok(!key('ArrowLeft').defaultPrevented);
});
test('physical arrows do not wrap or step within a multi-cell glyph',async()=>{
  const {wall,key,seek,open,cv,frame,fills,by}=await run({front:['学校','国語']});
  assert.equal(by('picks').children[1].children.map(x=>x.textContent).join(''),'学校国語');
  const {A,B}=catalogue.wall;
  seek(letters[A.cols-1]);key('ArrowRight');assert.equal(wall.picked(),A.cols-1);
  key('ArrowLeft');assert.equal(wall.picked(),A.cols-2);
  key('ArrowDown');assert.equal(wall.picked(),2*A.cols-2);
  key('ArrowUp');assert.equal(wall.picked(),A.cols-2);
  const position=wall.view();
  frame();assert.ok(cv.flags.has('wall7-reading'));
  assert.equal(fills.filter(([x,y,w,h])=>x!==0&&h===844&&w>70).length,0);
  wall.show('colour');
  const grid=Array.from({length:B.rows},()=>Array(B.cols).fill(-1));
  for(let i=0;i<B.x.length;i++)for(let y=B.y[i];y<B.y[i]+B.s[i];y++)
    for(let x=B.x[i];x<B.x[i]+B.s[i];x++)grid[y][x]=i;
  let checked=0;
  for(let i=0;i<letters.length;i+=3){
    if(B.s[i]<2)continue;
    seek(letters[i]);key('ArrowRight');
    const right=grid[B.y[i]+Math.floor(B.s[i]/2)].slice(B.x[i]+B.s[i]).find(n=>n>=0);
    assert.equal(wall.picked(),right??i);checked++;
  }
  assert.ok(checked>40);
  seek('旅');key('Enter',cv,{repeat:true});assert.deepEqual(open,[]);
  key('Enter');assert.deepEqual(open,['旅']);
  key('0');frame();assert.equal(wall.picked(),-1);assert.deepEqual(wall.view(),wall.fit());
  assert.ok(!cv.flags.has('wall7-reading'));
  wall.show('wall');assert.deepEqual(wall.view(),position);
});
test('a late asset cannot reopen or override a later selection, suspension or departure',async()=>{
  for (const action of ['close','colour','pause','depart']){
    const {wall,api,pending}=await run({delay:true});
    if(action==='pause'){api.setPaused(true);api.setPaused(false);}
    if(action==='depart')api.S.dead=true;
    if(action==='close')wall.show('');
    if(action==='colour')wall.show('colour');
    pending();await tick();
    assert.equal(wall.mode(),action==='colour'?'colour':'');
  }
});
test('both hot left rail and fixed right index leave room for all starters on a narrow phone',async()=>{
  const {wall,by,seek,frame}=await run({width:320,height:688,front:['会場','平和','雲空山川']});
  function starters(){
    frame();const picks=by('picks');assert.equal(picks.hidden,false);
    const n=picks.children[1].children.length;
    assert.ok(n>=3&&n*44+(n-1)*2.4<=320-56-66);
  }
  starters();
  const first=wall.at(letters[0]),right=wall.at(letters[catalogue.wall.A.cols-1]);
  assert.ok(first.x-first.px/2>56 && right.x+right.px/2<320-66);
  wall.show('colour');starters();
  const tile=by('picks').children[1].children[0];
  tile.dispatch('click');
  assert.equal(letters[wall.picked()],tile.textContent);
  assert.equal(by('picks').hidden,true);
  seek('語');assert.ok(wall.at('語').x>56);
});
test('selecting by touch never moves the map under the finger, even on small tiles',async()=>{
  const {wall,cv,key,frame,open}=await run();
  for (const mode of ['wall','colour']) {
    wall.show(mode); frame();
    const where=wall.at('文'),v=wall.view();
    const event={button:0,pointerId:1,pointerType:'touch',clientX:where.x,clientY:where.y};
    cv.dispatch('pointerdown',event);cv.dispatch('pointerup',event);frame();
    assert.equal(letters[wall.picked()],'文');
    assert.deepEqual(wall.view(),v);
    assert.deepEqual(open,[]);
    key('Escape');frame();
    assert.equal(wall.picked(),-1);assert.deepEqual(wall.view(),v);
  }
});
