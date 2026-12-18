import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../../prototypes/corridor/'+path,import.meta.url),'utf8');
const poster=read('poster/poster-app.mjs'),sky=read('sky/star7/sky-world.js'),wall=read('sky/star7/wall.js');
function posterKey(host,context){
  const offset=poster.indexOf(host+'.addEventListener(\'keydown\', (e) => {',poster.indexOf("searchInput.addEventListener('input', runAc)"));
  assert.ok(offset>=0);
  const close=host==='window'?'\n  }, { signal });':'\n  });';
  const end=poster.indexOf(close,offset);
  assert.ok(end>offset);
  const listener=poster.slice(offset,end+close.length);
  const {signal}=new AbortController();
  let key;
  const find = poster.split('\n').find(s=>s.startsWith('  const el = (n) => root.querySelector('));
  assert.ok(find?.trim().endsWith(';'));
  vm.runInNewContext(find+'\n'+listener,{...context,signal,[host]:{...context[host],addEventListener:(name,fn,options)=>{
    assert.equal(name,'keydown');
    if(host==='window')assert.equal(options.signal,signal);
    key=fn;
  }}});
  return key;
}
function keyEvent(key){
  return {key,preventDefault(){this.defaultPrevented=true;}, stopPropagation(){this.stopped=true;}};
}
test('Search Escape dismisses just the local preview, not the Atlas behind it',()=>{
  const calls=[];
  const listener=posterKey('searchInput',{
    acBox:{classList:{add:name=>calls.push(name)}},canvasEngine:{setSearchPreview:value=>calls.push(value)},
    searchInput:{blur:()=>calls.push('blur')},
  });
  const key=keyEvent('Escape');
  listener(key);assert.deepEqual(calls,['is-hidden',null,'blur']);
  assert.ok(key.stopped&&key.defaultPrevented);
});
test('The covered poster ignores every key until the Living World dialog leaves',()=>{
  let covered=true;
  const context={state:{open:true,fullscreen:true},document:{getElementById:()=>null,
    querySelector:s=>s==='dialog.lw-dialog[open]'&&covered?{}:null},
    root:{querySelector:()=>null},practice:{isOpen:()=>false},games:{isOpen:()=>false},
    toggleFullscreen:v=>{context.state.fullscreen=v;}};
  const listener=posterKey('window',context);
  for(const name of ['Escape','f','g','/','ArrowRight','Enter','+'])listener(keyEvent(name));
  assert.equal(context.state.fullscreen,true);
  covered=false;listener(keyEvent('Escape'));assert.equal(context.state.fullscreen,false);
});
test('Escape closes only the topmost of Living, the Remix legend and fullscreen',()=>{
  let covered=true,focused=0;
  const inside={};
  const guide={open:true,contains:n=>n===inside,querySelector:s=>{
    assert.equal(s,'summary');
    return {focus:options=>{assert.equal(options.preventScroll,true);focused++;}};
  }};
  const context={state:{open:true,fullscreen:true},document:{activeElement:inside,getElementById:()=>null,
    querySelector:s=>s==='dialog.lw-dialog[open]'&&covered?{}:null},
    root:{querySelector:s=>s==='[data-el="remix-key"]'?guide:null},
    practice:{isOpen:()=>false},games:{isOpen:()=>false},
    toggleFullscreen:v=>{context.state.fullscreen=v;}};
  const listener=posterKey('window',context);
  listener(keyEvent('Escape'));assert.equal(guide.open,true);
  covered=false;
  for(const name of ['f','ArrowRight','PageDown','Enter']) {
    const e=keyEvent(name); listener(e);
    assert.equal(e.defaultPrevented,undefined);
  }
  const escape=keyEvent('Escape'); listener(escape);
  assert.ok(escape.defaultPrevented);
  assert.equal(guide.open,false);assert.equal(focused,1);
  assert.equal(context.state.fullscreen,true);
  listener(keyEvent('Escape'));assert.equal(context.state.fullscreen,false);
});
function capture(source,context){
  const begin=source.indexOf('const onKey = (e) =>');
  const end=source.indexOf("window.addEventListener('keydown', onKey",begin);
  assert.ok(begin>0&&end>begin);
  return vm.runInNewContext(source.slice(begin,end)+'\nonKey;',context);
}
test('Both Wall views get first refusal over Enter and Escape, even at the shared shadow host',()=>{
  let mode='wall',charts=0;const calls=[];
  const host={},cv={focus(options){assert.ok(options.preventScroll);}},input={};
  const button={closest:query=>query.split(', ').includes('button') ? button : null};
  const wrap={
    getRootNode:()=>({host}),getClientRects:()=>[{}],contains:t=>t===cv||t===input||t===button,
    addEventListener(name,listener){
      assert.equal(name,'lostpointercapture');
      assert.equal(typeof listener,'function');
    },
  };
  // Wall activation now opens the selected glyph. Observe its original
  // index so the keyboard and shadow-host expectations stay unchanged.
  const letters=Array.from('森山川海日青');
  const wallKey=name=>({...keyEvent(name),target:cv});
  const context={wrap,document:{activeElement:host},S:{},api:{wall:{mode:()=>mode}},
    W:{nightChart:{key(){charts++;return true;}}},mode,picked:5,cv,input,selected:letters[5],
    U:{wall:{n:letters.length,list:letters}},arrows:new Map([
      ['ArrowLeft',[-1,0]],['ArrowRight',[1,0]],['ArrowUp',[0,-1]],['ArrowDown',[0,1]]]),
    pick:i=>calls.push(['pick',i]),openPage:ch=>calls.push(['open',letters.indexOf(ch)])};
  const behind=capture(sky,context);
  for (mode of ['wall','colour']){
    for(const name of ['Escape','Enter','ArrowLeft','0']) behind(keyEvent(name));
    assert.equal(charts,0);
    const top=capture(wall,{...context,mode});
    const open=wallKey('Enter');top(open);assert.ok(open.defaultPrevented&&open.stopped);
    top({...wallKey('Enter'),isComposing:true});
    top({...wallKey('Enter'),composedPath:()=>[button]});
    const close=wallKey('Escape');top(close);assert.ok(close.defaultPrevented&&close.stopped);
  }
  assert.deepEqual(calls,[['open',5],['pick',-1],['open',5],['pick',-1]]);
  mode='';behind(keyEvent('Enter'));assert.equal(charts,1);
});
test('The caption has a readable head character and an accessible opener outside the tool column',()=>{
  assert.match(wall,/\.wall7-line b \{ font: 800 (?:2[89]|[3-9]\d)px/u);
  assert.match(wall,/\.wall7-line button \{ min-height: 44px/u);
  assert.match(wall,/\.wall7-line \{[^}]*right: 70px/u);
});
