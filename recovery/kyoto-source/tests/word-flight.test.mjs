// Verify actual occurrence and character ownership. These pure controls do not exercise rendering.
import test from 'node:test';
import assert from 'node:assert/strict';
import {wordFlight} from '../src/word-flight.js';

const wi = 4336;
function fixture() {
  const wordRows = [], starRecords = [], kanjiByChar = new Map();
  wordRows[wi] = ['薬局', 'やっきょく', 'pharmacy', 2, [175,424]];
  const sentences = new Map([
    [7646,[7646,-1,'薬局は何時まで開いていますか。','']],
    [7647,[7647,-1,'一番近い薬局はどこにありますか。','']],
    [7648,[7648,-1,'ここから一番近い薬局はどこですか。','']]
  ]);
  for (const [ki,ch] of [[175,'薬'],[424,'局'],[0,'一'],[1,'番'],[2,'近'],[3,'何'],[4,'時'],[5,'開']]) {
    starRecords[ki] = {ch};
    kanjiByChar.set(ch,ki);
  }
  const links = [0,4,8].map((pos,i)=>({sid:7646+i,pos,len:2,rank:i}));
  return {wordRows,starRecords,kanjiByChar,sentences,sentByWord:new Map([[wi,links]]),hideWordSet:new Set()};
}
test('retains the selected row, occurrence, glyph identity and wrapping',()=>{
  const f=fixture();
  for (const [idx,sid,start] of [[0,7646,0],[1,7647,4],[2,7648,8],[4,7647,4],[-1,7648,8]]) {
    const r=wordFlight(wi,idx,f);
    assert.deepEqual(r.stars,[175,424]);
    const {focus,seq}=r.sentence;
    assert.equal(r.sentence.sid,sid);
    assert.deepEqual(focus,{wi,start,end:start+2,text:'薬局'});
    assert.deepEqual(seq.filter(s=>s.charIndex>=start && s.charIndex<start+2).map(s=>s.ki),[175,424]);
  }
});
test('a bad second link never falls back to the first sentence or a shared character',()=>{
  for (const breakRow of [
    f=>f.sentences.delete(7647),
    f=>f.sentByWord.get(wi)[1].pos++,
    f=>f.sentByWord.get(wi)[1].len=3,
    f=>f.sentences.get(7647)[2]='薬と局は別の字です。',
    f=>f.sentences.get(7647)[0]=7646,
    f=>{ f.sentByWord.get(wi)[1].pos=-1; f.sentences.get(7647)[2]='薬局、薬局。'; }
  ]) {
    const f=fixture(); breakRow(f);
    assert.equal(wordFlight(wi,1,f).sentence,null);
    assert.equal(wordFlight(wi,0,f).sentence.sid,7646);
  }
});
test('a mismatched or hidden star cannot become the carried letter',()=>{
  const f=fixture(); f.starRecords[175].ch='茶';
  assert.equal(wordFlight(wi,1,f),null);
  const g=fixture(); g.hideWordSet.add(wi);
  assert.equal(wordFlight(wi,1,g),null);
  const h=fixture(); h.wordRows[wi][4]=[424];
  assert.equal(wordFlight(wi,1,h),null);
});
test('use recorded offsets for repeats, keep the chosen word in the bounded beam',()=>{
  const f=fixture(), prefix='一番近い'.repeat(5)+'薬局と';
  f.sentences.get(7647)[2]=prefix+'薬局。';
  f.sentByWord.get(wi)[1].pos=prefix.length;
  const {seq,focus}=wordFlight(wi,1,f).sentence;
  assert.equal(seq.length,10);
  assert.equal(focus.start,prefix.length);
  assert.deepEqual(seq.slice(-2).map(s=>s.ki),[175,424]);
});
