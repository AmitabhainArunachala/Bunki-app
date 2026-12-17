/* global queueMicrotask, setImmediate */
// The actual Reader installer, isolated DOM rows, public authored Q07, and invented refusal controls.
// No profile, personal prose, transport, provider, IndexedDB or playback.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const read=rel=>readFileSync(resolve(rel),'utf8');
const prefix='prototypes/corridor/';
const load=rel=>import(pathToFileURL(resolve(prefix+rel)));
const hash=text=>createHash('sha256').update(text).digest('hex');
const voice=read(prefix+'modules/voice-layer.mjs');
const {isNormalSpeechText,isJapaneseEnough}=await load('modules/nihongo-speech/audio/speech-text.mjs');
const fixture=read('scripts/ci/voice-passage.node.mjs');
assert.equal(hash(fixture),'e20d6c1850b82221f6e6dda0f9607893278141af80924e4b5d11637655a4839a');
function part(s,start,end){
 const from=s.indexOf(start),to=s.indexOf(end,from+start.length);
 assert(from>=0&&to>from,start);return s.slice(from,to);
}
const imports={};
for(const [,names,ref] of voice.matchAll(/^import \{([^}]+)\} from ['"]\.\/([^'"]+)['"];?$/gm)){
 const lib=await load('modules/'+ref);
 for(const x of names.split(',').map(s=>s.trim()).filter(Boolean)){assert(Object.hasOwn(lib,x));imports[x]=lib[x]}
}
const rehearse=runInNewContext([
 part(fixture,'const n = (cls,','const env='),
 part(fixture,'const noop=()=>{};',"test('manual preview requires"),
 'rehearsal'
].join('\n'),{imports,voice,assert,URL,setImmediate,queueMicrotask,runInNewContext});

const Q='bunki-read-n2-japan-us-chip-fab';
const q07=read(prefix+'data/articles/'+Q+'.json');
assert.equal(hash(q07),'5e5287f8844218fd46adc6d0b771f03d8eb05ddd4ab8417d2d336a10e24fc3f1');
const codepoints=text=>[...text].length;
const japanese=text=>(text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]/gu)||[]).length;
function article(rows,extra={}) {
 const paras=[],tokens=[];
 for(const row of rows){
   if(tokens.length)paras.push(tokens.length);
   for(const s of Array.isArray(row)?row:[row])tokens.push(typeof s==='string'?{s}:s);
 }
 return {id:'bunki-original-fixture',source:'bunki-original-reading-catalog',licence:'Bunki original',title:'題名を読みません。',tokens,paras,...extra};
}
async function mount(p,{manualPassage=true,annotation=[]}={}){
 const session=rehearse({manualPassage});await session.flush();
 const blocks=[{}],breaks=new Set(p.paras),nodes=[];
 for(const [i]of p.tokens.entries()){
   if(breaks.has(i))blocks.push({});
   const block=blocks.at(-1);
   nodes.push({dataset:{index:String(i),...(annotation.includes(i)?{readerAnnotation:'true'}:{})},isConnected:true,
    closest:q=>q==='p.reader-prose'?block:null});
 }
 const root={querySelectorAll:q=>{assert.equal(q,'.tok[data-index]');return nodes}};
 const old=session.doc.getElementById;session.doc.getElementById=id=>id==='reader'?root:old(id);
 assert.equal(session.reads.length,0);
 session.api.reader.toggle(p);
 assert.equal(session.warms.length,0);
 return {session,nodes};
}
function checkPlan(f,p,{small=false}={}){
 assert.equal(f.session.reads.length,1,'one Play reads the whole page');
 const req=f.session.reads[0];assert.equal(req.press,true);assert.equal(req.from,0);
 assert.equal(req.prefetch,0);assert.equal(req.voiceKey,'article:'+p.id);
 const seen=[];
 for(const {text,els}of req.sentences){
   assert(isNormalSpeechText(text));assert(isJapaneseEnough(text),'no silent language skips');
   assert(codepoints(text)<=400);
   if(!small)assert(japanese(text)>=4,'a short natural clause needs a neighbor');
   assert(els.length>0);for(const el of els){
    assert(f.nodes.includes(el));assert.notEqual(el.dataset.readerAnnotation,'true');
    if(!seen.includes(el))seen.push(el);
   }
   assert(!text.includes(p.title));
 }
 assert.deepEqual(seen,f.nodes.filter(el=>el.dataset.readerAnnotation!=='true'));
 return Array.from(req.sentences,x=>x.text);
}
async function closed(p){
 const {session}=await mount(p);
 assert.equal(session.reads.length,0,'refuse before first phrase');
 const state=session.api.reader.state(p);
 assert(state.failed);assert.equal(state.silent,'recording-missing');
 assert(state.line);assert(!state.active);assert.equal(state.total,0);
}

test('Q07 original 663 tokens 6 paragraphs and all 26 exact input strings stay unchanged',async()=>{
 const p=JSON.parse(q07);assert.equal(p.id,Q);assert.equal(p.tokens.length,663);
 assert.equal(p.paras.length,5);assert(!p.truncated);
 const f=await mount(p),texts=checkPlan(f,p);
 assert.equal(texts.length,26);assert.equal(codepoints(texts.join('')),1082);
 assert.equal(hash(texts.join('')),'758fbb5a64c316a65cd6c53849ffd6271661c43c4dd042d617da1eb2982ecca5');
 assert.equal(hash(JSON.stringify(texts.map(hash))),'a6e0909051d616a2b32c1f78e5390a423ba74c653bb4412452600b0e9215c072');
});
test('approved ordinary mentions of a telephone, mail and address are prose, not contact values',async()=>{
 const rows=['電話で話しました。','住所を確認してからメールを送りました。','連絡先を聞きました。'];
 const p=article(rows);assert.deepEqual(checkPlan(await mount(p),p),rows);
});
test('short in-paragraph clause preserves punctuation and source whitespace without merging unrelated units',async()=>{
 const p=article([['雨。','  ','明日は晴れです。'],'今夜も涼しいです。']);
 assert.deepEqual(checkPlan(await mount(p),p),['雨。 明日は晴れです。','今夜も涼しいです。']);
 const q=article([['青い空です。','雨。'],'まだ朝です。']);
 assert.deepEqual(checkPlan(await mount(q),q),['青い空です。雨。','まだ朝です。']);
});
test('one meaningful unit can span the adjacent paragraph with a real boundary, no transliteration',async()=>{
 const a='「ABCDEFGHIJKLMNOPへ行く。」',b='人々は朝早くから駅の近くに集まって大きな荷物を手にして待っていました。';
 const p=article([a,b]);assert(!isJapaneseEnough(a));assert(isJapaneseEnough(a+' '+b));
 assert.deepEqual(checkPlan(await mount(p),p),[a+' '+b]);
});
test('three contiguous units retain every mixed glyph, parenthetical aside, and original order',async()=>{
 const rows=['業務内容です。','ABCDEFGHIJKLMNOの概要です。','午後の会場の場所（たぶん）です。'];
 const p=article(rows);
 assert(!isJapaneseEnough(rows[0]+rows[1]));assert(!isJapaneseEnough(rows[1]+rows[2]));
 assert(isJapaneseEnough(rows.join(' ')));assert.deepEqual(checkPlan(await mount(p),p),[rows.join(' ')]);
 const q=article([['森','（もり）','です。'],['午後から山を歩きます。']]);
 assert.deepEqual(checkPlan(await mount(q,{annotation:[1]}),q),['森です。 午後から山を歩きます。']);
});
test('one stopped clause cannot be repaired with invented padding or a join over the hard ceiling',async()=>{
 await closed(article(['行く。']));
 await closed(article(['ABCDEFGHIJKLMNOPQRSTUVWXYZの説明です。']));
 await closed(article(['あ'.repeat(399)+'。','雨。']));
 await closed(article(['空が青いです。','Only old non-Japanese text.','今日は晴れです。']));
});
test('actual contact values force an explicit refusal of the complete article, including split text nodes',async()=>{
 for(const row of [
  ['詳しくは','https:','//example.invalid/path','を見ます。'],
  'アドレスはwww.example.invalidです。','参照はnews.example.orgへ。',
  ['窓口は架空の','qa','@','example.invalid','です。'],
  '宛先は例＠example.invalidです。','架空の電話は000-0000-0000です。',
  '架空の電話は０００－００００－００００です。','連絡先は（０００）００００－００００です。',
  '架空の電話番号は000 000 0000です。','見本はｈｔｔｐｓ：／／example.invalidです。'
 ])await closed(article(['最初に声を出しません。',row,'最後も声を出しません。']));
});
test('personal, generated or imported metadata cannot be promoted by a static-looking id',async()=>{
 for(const fields of [{source:'personal'},{source:'imported'},{source:'generated'},{source:'unknown-origin'},{personal:true},{imported:true},{private:true}])
  await closed(article(['好みの言葉が書いてあります。'],fields));
});
test('unselected normal route does not mutate its queue or its previous prefetch policy',async()=>{
 const p=article(['雨。','今日は晴れです。']);
 const {session}=await mount(p,{manualPassage:false});assert.equal(session.reads.length,1);
 const req=session.reads[0];assert.deepEqual(Array.from(req.sentences,x=>x.text),['雨。','今日は晴れです。']);
 assert.equal(req.prefetch,undefined);
});
