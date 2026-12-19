import test from 'node:test';
import assert from 'node:assert/strict';
import { createVoiceSeam, voiceKeyOf } from '../modules/voice-seam.mjs';
import { readFileSync } from 'node:fs';

const surface='薬局', text='やっきょく', key=voiceKeyOf('word',surface);
const clip=()=>({bytes:Uint8Array.of(12,1,5),contentType:'audio/mpeg'});
const settle=()=>new Promise(resolve=>setImmediate(resolve));

function rig({get, paired=true, online=true}={}) {
  const requests=[], played=[], looked=[], states=[];
  const client={
    configured:()=>true, paired:()=>paired, scope:()=>null, ready:async()=>{},
    speak:async request=>{requests.push(request); return clip();},
  };
  const seam=createVoiceSeam({client,online:()=>online,
    store:{get:k=>{looked.push(k); return get?.(k) || null;}},
    player:{async play(c){played.push(c);return 'ended';},stop(){}}
  });
  const start=(word=surface,reading=text,extra={})=>seam.readKept({
    sentences:[{text:reading}], voiceKey:voiceKeyOf('word',word),
    onState:(state,reason)=>states.push({state,reason}), ...extra
  });
  return {seam,start,requests,played,looked,states};
}

test('a local miss stops before the configured server even on a deliberate tap',async()=>{
  const f=rig();
  const turn=f.start(surface,text,{keptOnly:false,press:true,prefetch:2});
  await settle();
  assert.deepEqual(f.looked,[key+'|'+text]);
  assert.equal(turn.ended,true);
  assert.deepEqual(f.states.at(-1),{state:'error',reason:'recording-missing'});
  assert.equal(f.played.length,0);
  assert.deepEqual(f.requests,[]);
});

test('exact approved word, glyph and line clips still play offline with no provider', async()=>{
  for(const [word,reading] of [[surface,text],['局','つぼね'],['sentence','一番近い薬局はどこにありますか。']]){
    const exact=voiceKeyOf('word',word)+'|'+reading;
    const f=rig({online:false,paired:false,get:k=>k===exact ? clip() : null});
    f.start(word,reading); await settle();
    assert.equal(f.played.length,1); assert.equal(f.played[0].key,exact);
    assert.equal(f.states.at(-1).state,'done');
    assert.deepEqual(f.requests,[]);
  }
});

test('a similar spelling, different reading and other source cannot borrow the clip',async()=>{
  const f=rig({get:k=>k===key+'|'+text ? clip() : null});
  for(const [w,t] of [['薬',text],[surface,'くすり'],['sentence',text]]) {
    f.start(w,t); await settle();
    assert.equal(f.states.at(-1).reason,'recording-missing');
  }
  assert.deepEqual(f.played,[]); assert.deepEqual(f.requests,[]);
});

test('a visit retired before the store resolves cannot play or fall through',async()=>{
  let finish;
  const f=rig({get:()=>new Promise(resolve=>{finish=resolve;})});
  const turn=f.start(); await settle(); assert.equal(typeof finish,'function');
  turn.stop(); finish(clip()); await settle();
  assert.deepEqual(f.played,[]);assert.deepEqual(f.requests,[]);
  assert.equal(turn.ended,true);
});

test('mixed-version host cannot turn a local read into an ordinary provider call',()=>{
  const source=readFileSync(new URL('../modules/voice-layer.mjs',import.meta.url),'utf8');
  assert.match(source,/typeof seam\.readKept !== 'function'/);
  assert.match(source,/request\.keptOnly === true \? seam\.readKept : seam\.read/);
  const built=readFileSync(new URL('../sky/kyoto/kyoto.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(built,/speechSynthesis|SpeechSynthesisUtterance|speakJa/);
});

test('the mounted public corpus supplies both comparisons and the two source readings',()=>{
  const {words,kanji}=JSON.parse(readFileSync(new URL('../data/share_alike/sky.json',import.meta.url),'utf8'));
  const {wordsOf,readIn,furiganaStale,hide}=JSON.parse(readFileSync(new URL('../sky/star6/sky-stars.json',import.meta.url),'utf8'));
  for(const [surface,reading,ch,kana] of [
    ['薬局','やっきょく','薬','やっ'], ['薬局','やっきょく','局','きょく'],
    ['薬品','やくひん','薬','やく'], ['郵便局','ゆうびんきょく','局','きょく']
  ]) {
    const wi=words.findIndex(w=>w[0]===surface && w[1]===reading);
    const ki=kanji.findIndex(k=>k[0]===ch);
    assert.ok(wi>=0&&ki>=0&&words[wi][4].includes(ki));
    assert.ok(!hide.includes(wi)&&!furiganaStale.includes(wi)&&wordsOf[ki].includes(wi));
    assert.equal(readIn[wi][1].find(p=>p[0]===ch)[3],kana);
    assert.equal(readIn[wi][1].map(p=>p[3]).join(''),reading);
  }
});
