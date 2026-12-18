// No renderer or learner record. Replay the live pick, pointer, key, level,
// reach and return functions with three labelled spots on a synthetic river.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { createLearningLevel } from '../modules/learning-level.mjs';
import { kanaBands, projectSky } from '../sky/level-sky.mjs';

const source = path => readFileSync(new URL('../sky/' + path, import.meta.url), 'utf8');
const world = source('star7/sky-world.js'), layer = source('star6/sky-web.js');
const mount = source('mount.mjs');
function block(text, start, end) {
  const a = text.indexOf(start), b = text.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, start);
  return text.slice(a, b);
}
const program = [
  block(world, '    function tuneKana()', '    // Changing a resting sky'),
  block(world, '    function starBack()', '    /* (round 2) A SECOND CLICK'),
  block(world, '    function pickStar(', '    W.starGo = starGo;'),
  block(world, '    W.starKana =', '    W.starWord ='),
  block(world, '    const tapView7 =', '    const onDown ='),
  block(world, '    const onUp =', '    const onMouseDown ='),
  block(world, '    const onKey =', '    // Capture can stay'),
  block(layer, '    function setReach(', '    let hinted ='),
  block(layer, '    let kanaVisit =', '    /* (round 2) the foot line'),
  block(layer, '    web.tap =', '    web.pick ='),
  '({ pickStar, onUp, onKey, tuneLevel, refreshReach, starBack })',
].join('\n');

const noop = () => {};
function sky({ open, lang='en', allowed=true, reading=word=>word, coarse=false }={}) {
  const rows = [['いま','now'],['そっと','gently'],['コーヒー','coffee']];
  const river = { ok:true, w:rows, n:rows.length, hits:[], sel:-1 };
  const star = { ok:true, sel:-1, word:-1, con1:-1, places:[], hits:[], wHits:[], pHits:[], nHits:[],
    fHits:[], aHits:[], oHits:[], cons:[], words:[], homed:[], fixedSky:[], trail:[] };
  const pt={}, pinch={ids:new Set()}, say={}, calls=[], web={isOpen:()=>!!web.cur};
  const tgt={ov:0}, W={ready:true,star,web,river,tgt,lens:'star',D:{words:[['無関係']]},lvl:[],fam:[]};
  const S={F:100,Fz:100,dead:false,paused:false,W:320,H:620,foot:60,view:{}};
  const control=createLearningLevel();
  control.setWordLookup(word=>({いま:'N5',そっと:'N2'}[word]));
  const opt={lang, study:{control,kanaBands,projectSky},primaryReading:reading,
    canOpen:entry=>allowed && entry.kind==='word' && entry.word===entry.reading,
    onOpen:entry=>{calls.push(entry);return open ? open(entry) : true;}};
  const reach={buttons:[], setAttribute:noop, set textContent(_){this.buttons=[];},append(b){this.buttons.push(b);}};
  const el=(_tag,_class,text)=>({text,addEventListener(name,callback){this[name]=callback;}});
  let now=0;
  const ctx={
    W,S,opt,api:{},river,star,web,tgt,pt,pinch,say,coarse,starSeen:false,
    reach,el,reachSig:'',focused:null,ring:{style:{}},L:{reach:'Visible words'},
    document:{activeElement:null},wrap:{getClientRects:()=>[{}],classList:{remove:noop}},
    slices:new Map(), familyMoments:()=>[], settleHome:noop, reliefType:{pick:()=>null},
    pick:(...args)=>actions.pickStar(...args),performance:{now:()=>now},local:e=>[e.x,e.y],
    roseHold:null,hand:{},grabbed:false,vel:{},pointerSlop:()=>8,
  };
  const actions=runInNewContext(program,ctx);
  control.subscribe(actions.tuneLevel);
  function draw() {
    river.hits=rows.flatMap((_,i)=>!W.studyBand || river.sel===i || river.bands[i]===W.studyBand
      ? [{i,x:50+i*100,y:92,w:66,h:24}] : []);
  }
  draw();
  function press(i, elapsed=650) {
    now+=elapsed;
    const x=50+i*100,y=92;
    Object.assign(pt,{sx:x,sy:y,id:1,down:true,skyPress7:true,pressHit7:actions.pickStar(x,y,14),moved:0});
    pinch.ids.add(1);
    return () => actions.onUp({type:'pointerup',pointerType:'touch',pointerId:1,x,y,clientX:x,clientY:y});
  }
  function key(key,repeat=false){
    const event={key,repeat,preventDefault(){this.used=true;},stopPropagation(){this.stopped=true;}};
    actions.onKey(event);
    return event;
  }
  return {W,S,control,calls,river,star,web,say,draw,press,key,actions,reach,rows};
}

test('one touch offers the exact word, a deliberate second opens it, Back unwinds one level',()=>{
  const f=sky({coarse:true});
  f.press(0)();
  assert.equal(f.river.sel,0);
  assert.match(f.say.textContent,/いま.*now.*Tap again/);
  assert.equal(f.calls.length,0);
  f.press(0,120)(); // the engine swallows an accidental double tap
  assert.equal(f.calls.length,0);
  f.press(0)();
  assert.equal(f.calls.length,1);
  const {kind,word,reading,current}=f.calls[0];
  assert.deepEqual({kind,word,reading},{kind:'word',word:'いま',reading:'いま'});
  assert.ok(current());
  f.S.paused=true;
  f.key('Enter');
  assert.equal(f.calls.length,1);
  f.S.paused=false;
  assert.equal(f.river.sel,0);
  assert.ok(f.key('Escape').stopped);
  assert.equal(f.river.sel,-1);
  assert.equal(current(),false);
});

test('keyboard row and Enter agree with pointer, including Japanese and exact katakana',()=>{
  const f=sky({lang:'ja'});
  f.actions.refreshReach(true);
  const button=f.reach.buttons.find(b=>b.text.includes('コーヒー'));
  assert.ok(button);
  button.click({stopPropagation:noop});
  assert.match(f.say.textContent,/コーヒー.*辞書/);
  assert.ok(f.key('Enter',true).used);
  assert.equal(f.calls.length,0);
  assert.ok(f.key('Enter').used);
  assert.equal(f.calls[0].reading,'コーヒー');
  assert.deepEqual(f.star.places,[]);
  assert.ok(f.actions.starBack());
  assert.equal(f.river.sel,-1);
});

test('off-band, ungraded and stale releases cannot inherit a choice across level changes',()=>{
  const f=sky();
  f.control.choose('N5');f.draw();
  f.actions.refreshReach(true);
  assert.equal(f.reach.buttons.length,1);
  const stale=f.reach.buttons[0];
  f.press(0)();
  f.control.preview('N2');f.draw();
  f.actions.refreshReach(true);
  assert.deepEqual(f.reach.buttons.map(b=>b.text),['そっと, gently']);
  f.key('Enter');
  assert.equal(f.calls.length,0);
  f.control.cancel();f.draw();
  assert.equal(f.river.sel,0);
  const release=f.press(0);
  f.control.choose('all');f.draw();
  release();
  assert.equal(f.calls.length,0);
  f.control.preview('N2');f.draw();
  f.control.choose('N2');f.draw();
  assert.equal(f.river.sel,-1);
  stale.click({stopPropagation:noop});
  assert.equal(f.river.sel,-1);
  assert.equal(f.web.tap({t:'kw',i:2}),false);
  f.press(1)();f.press(1)();
  assert.equal(f.calls.length,1);
  assert.equal(f.calls[0].word,'そっと');
});

test('missing, conflicting and unavailable words stay readable without a false action',()=>{
  for(const options of [{reading:()=>''},{reading:()=>'べつ'},{allowed:false}]){
    const f=sky(options);
    f.press(1)();f.press(1)();f.key('Enter');
    assert.match(f.say.textContent,/そっと.*gently/);
    assert.doesNotMatch(f.say.textContent,/Tap|Enter|Click/);
    assert.equal(f.calls.length,0);
  }
  const f=sky();
  f.web.tap({t:'kw',i:0},{type:'pointercancel'});
  assert.equal(f.river.sel,-1);
  assert.equal(f.web.tap({t:'kw',i:0,rd:'そっと'}),false);
  assert.equal(f.web.tap({t:'kw',i:99}),false);
  f.rows[0][0]='上手';
  assert.equal(f.web.tap({t:'kw',i:0}),false);
  assert.equal(f.calls.length,0);
});

test('a deferred lookup belongs to the same live selection and cannot reopen on a round trip',async()=>{
  let release;
  const f=sky({open:entry=>new Promise(resolve=>{release=()=>resolve(entry.current());})});
  const first=f.actions.pickStar(50,92,0);
  f.web.tap(first);
  const pending=f.web.tap(first);
  assert.equal(f.web.tap(first),false);
  assert.equal(f.calls.length,1);
  f.web.tap(f.actions.pickStar(150,92,0));
  f.web.tap(first);
  release();
  assert.equal(await pending,false);
  assert.equal(f.river.sel,0);
  assert.match(f.say.textContent,/いま/);
  const again=f.web.tap(first);
  f.control.choose('N5');f.draw();
  release();
  assert.equal(await again,false);
  f.S.dead=true;
  assert.equal(f.web.tap(f.actions.pickStar(50,92,0)),false);
});

test('a refused lookup, a covered sky or a stale reading never redirects to another word',async()=>{
  for(const open of [()=>false,()=>{throw Error('closed');},()=>Promise.reject(Error('closed'))]){
    const f=sky({open}), hit=f.actions.pickStar(50,92,0);
    f.web.tap(hit);
    assert.equal(await f.web.tap(hit),false);
    assert.equal(f.calls.length,1);
    assert.match(f.say.textContent,/unavailable/);
    assert.equal(f.river.sel,0);
    assert.ok(f.actions.starBack());
  }
  let check, readable=true;
  const f=sky({
    reading:word=>{if(!readable) throw Error('closed');return word;},
    open:entry=>new Promise(resolve=>{check=()=>resolve(entry.current());})
  });
  const h=f.actions.pickStar(50,92,0);
  f.web.tap(h);
  const pending=f.web.tap(h);
  f.S.paused=true;
  assert.equal(f.calls[0].current(),false);
  f.S.paused=false;
  f.star.con1=2;
  assert.equal(f.calls[0].current(),false);
  f.star.con1=-1;
  readable=false;
  check();
  assert.equal(await pending,false);
  assert.equal(f.river.sel,0);
});

test('the Ear receives the lifted kana, never a general word at the same index or a second pick',()=>{
  const f=sky({reading:()=>''});
  const host={W:f.W,S:f.S,wrap:{getBoundingClientRect:()=>({left:0,top:0})}};
  let armed=true, picks=0;
  const heard=[];
  const window={__BUNKI_EAR:{takes:e=>{
    const word=ear.wordAt(host,e.clientX,e.clientY,e.pointerType);
    if(armed && word) heard.push({...word});
    return armed && !!word;
  }}};
  const ear=runInNewContext(block(mount,'function said(sky, h)', 'let api = null, streetWord')+
    '\n({said,wordAt,askEarFirst})',{window});
  f.W.pick=(...args)=>{picks++;return f.actions.pickStar(...args);};
  ear.askEarFirst(host);
  f.press(0)(); f.press(2)();
  assert.deepEqual(heard,[
    {text:'いま',reading:'いま',id:'kw0'},
    {text:'コーヒー',reading:'コーヒー',id:'kw2'},
  ]);
  assert.equal(picks,0);
  assert.equal(f.river.sel,-1);
  assert.equal(f.calls.length,0);
  assert.equal(ear.wordAt(host,150,92,'touch').reading,'そっと');
  assert.equal(picks,1);
  armed=false;
  f.press(0)();
  assert.equal(f.river.sel,0);
  const old=f.actions.pickStar(50,92,0);
  f.control.choose('N5');f.draw();
  assert.equal(ear.said(host,old),null);
  assert.equal(ear.wordAt(host,150,92,'touch'),null);
  const current=f.actions.pickStar(50,92,0);
  f.control.preview('N2');f.draw();
  assert.equal(ear.wordAt(host,50,92,'touch'),null);
  f.control.cancel();f.draw();
  assert.equal(ear.said(host,current),null);
  f.river.hits[0].x=-1;
  f.actions.refreshReach(true);
  assert.equal(f.reach.buttons.length,0);
  assert.equal(ear.wordAt(host,0,92,'touch'),null);
  f.draw();
  f.rows[0][0]='上手';
  assert.equal(ear.wordAt(host,50,92,'touch'),null);
});
