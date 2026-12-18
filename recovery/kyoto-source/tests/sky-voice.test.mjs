import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSkyVoice } from '../src/sky-voice.js';

// This fake models the ownership contract only. The independent browser walk
// must still prove a native trusted click and pointer/keyboard propagation.
function fixture({ ja = false, unavailable = false } = {}) {
  const notes = [], calls = [], sessions = [];
  const block = { appendChild(n) { notes.push(n); n.isConnected = true; } };
  const doc = { hidden:false, createElement() { return {
    dataset:{}, setAttribute(k,v) { this[k] = v; }, remove() { this.isConnected = false; }
  }; } };
  const wrap = { ownerDocument:doc, contains:b=>b.owned };
  const makeButton=()=>({
    isConnected:true, owned:true, visible:true, disabled:false, blocked:false,
    contains(el){ return el === this; },
    getClientRects(){ return this.visible ? [1] : []; },
    closest(s){ return s === '.fw-centre-actions' ? block : this.blocked ? block : null; }
  });
  const button=makeButton();
  const f = {doc, button, paused:false, makeButton, calls, sessions, notes};
  f.voice=createSkyVoice({wrap, say:(en,j)=>ja?j:en, paused:()=>f.paused,
    request:unavailable ? undefined : r=>{
      calls.push(r);
      const turn = { ended:false, stops:0, stop(){this.ended=true;this.stops++;} };
      sessions.push(turn);
      return turn;
    }});
  f.click=(b=button, overrides={}, target={kind:'word',word:'薬局',text:'やっきょく'}) =>
    f.voice.listen({target:b,type:'click',isTrusted:true,...overrides},b,target);
  return f;
}

test('mount is silent, only this trusted visible click owns its word, a repeat stops it',()=>{
  const f=fixture();
  assert.equal(f.calls.length,0);
  for(const ev of [{type:'pointerdown'},{isTrusted:false},{type:'focus'},{defaultPrevented:true},{target:{}}])
    f.click(undefined,ev);
  for(const [key,value] of [['owned',false],['disabled',true],['blocked',true],['visible',false],['isConnected',false]]) {
    const old=f.button[key]; f.button[key]=value; f.click(); f.button[key]=old;
  }
  f.doc.hidden=true; f.click(); f.doc.hidden=false;
  f.paused=true; f.click(); f.paused=false;
  assert.equal(f.calls.length,0);
  f.click(); assert.equal(f.calls[0].text,'やっきょく'); assert.equal(f.calls[0].word,'薬局');
  f.click(); assert.equal(f.sessions[0].stops,1); assert.equal(f.calls.length,1);
  f.voice.retire(); assert.equal(f.sessions[0].stops,1);
});

test('an ended or stale visit never takes another voice or leaves the old note',()=>{
  const f=fixture();
  f.click();
  const other=f.makeButton();
  f.click(other,{}, {kind:'sentence',word:'sentence',text:'一番近い薬局はどこにありますか。'});
  assert.equal(f.sessions[0].stops,1);
  f.calls[0].feedback('missing'); assert.equal(f.notes.length,0);
  const bar={contains:b=>b===other};
  assert.equal(f.voice.holding(bar),true);
  assert.equal(f.calls[1].text,'一番近い薬局はどこにありますか。');
  f.sessions[1].ended=true;
  f.calls[1].feedback('missing');
  assert.equal(f.notes[0].role,'status');
  assert.equal(f.notes[0].isConnected,true);
  assert.equal(f.voice.holding(bar),true);
  f.voice.retire();
  assert.equal(f.sessions[1].stops,0);
  assert.equal(f.notes[0].isConnected,false);
  assert.equal(f.voice.holding(bar),false);
  f.calls[1].feedback('play'); assert.equal(f.notes.length,1);
});

test('no approved player leaves a visible localized reason and no fallback',()=>{
  for(const ja of [true,false]){
    const f=fixture({ja,unavailable:true});
    f.click();
    assert.equal(f.calls.length,0);
    assert.ok(f.notes[0].isConnected);
    assert.match(f.notes[0].textContent,ja ? /録音/ : /recording/i);
    if (ja) assert.doesNotMatch(f.notes[0].textContent,/[A-Za-z]/);
    f.voice.retire();
  }
});

test('native synthesis is absent from the Kyoto entry and playback owners',()=>{
  for(const file of ['audio','app-entry','kyoto-engine','fractal-world','sky-voice']) {
    const src=readFileSync(new URL('../src/'+file+'.js',import.meta.url),'utf8');
    assert.doesNotMatch(src,/speechSynthesis|SpeechSynthesisUtterance|speakJa/);
  }
  const world=readFileSync(new URL('../src/fractal-world.js',import.meta.url),'utf8');
  assert.match(world,/word: source\.text, text: source\.reading/);
  assert.match(world,/word: wText, text: wRead/);
  assert.match(world,/data-fw-isolated/);
});
