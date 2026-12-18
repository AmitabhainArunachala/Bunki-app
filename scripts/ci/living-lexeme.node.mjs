import vm from 'node:vm';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { corridorDeclarations } from '../../tools/corridor-declarations.mjs';
import * as lw from '../../prototypes/corridor/living-world/lw-data.mjs';
import { createLearningLevel, gradesFor, levelCode } from '../../prototypes/corridor/modules/learning-level.mjs';
import { owns } from '../../prototypes/corridor/modules/host.mjs';
import { radicalIndexFor } from '../../prototypes/corridor/modules/radical-room.mjs';
import { bindTarget } from '../../prototypes/corridor/vendor/shared-study-engine/client/vendor/srs-core.mjs';

const hostSource = corridorDeclarations('corridor.js',[
  'srsKey','plainRecord','nonEmptyString','nonBlankMeanings','wordSelection','savedAnswerFor',
  'wordAnswerIdentity','sameWordIdentity','wordStudied','wordCardIdentity','wordNodeIdentity',
  'entryKanaIndex','KANA_VOWEL_ROWS','kanaReadingKey','READER_KANA','wordCapturePlan',
  'KATA_TO_HIRA_OFFSET','kataToHira','dictionaryRowBySeq','validatedRadicalSource','currentRadicals',
  'discoveryWordGrade','livingVisitHost','hookCardFacts','FLAGSHIP_LIVING','livingWorldHost','lensDoor',
  'livingWordDoors','livingWordChoices','selectedLivingWord'
]);
const cueSource = corridorDeclarations('modules/word-entry.mjs',['entryCueReading']);
const dictionarySource = corridorDeclarations('modules/dictionary.mjs',['lookup','dictionaryRowsForForm']);

function fixture(stop='all'){
  const learningLevel=createLearningLevel();
  assert.ok(learningLevel.choose(stop));
  const D = {dict:{
    空:{r:'から',m:['emptiness']}, 開く:{r:'ひらく',m:['to open']},
    上手:{r:'じょうず',m:['skillful']}, 清水:{r:'しみず',m:['clear water']}
  },words:{空:{r:'そら',g:'sky'}},kanji:{
    清:{on:['セイ'],kun:['きよ.い'],rad:85,m:'Clear'},
    空:{on:['クウ'],kun:['そら','あ.く'],rad:116,m:'Sky'},
    開:{on:['カイ'],kun:['ひら.く','あ.く'],rad:169,m:'Open'},
    上:{on:['ジョウ'],kun:['うえ'],rad:1,m:'Above'}
  },radInfo:{116:{c:'穴'},169:{c:'門'},1:{c:'一'}}};
  const S = {deepWords:{},taken:[],srs:{}};
  const kept=[];
  const injected = {
    D,S, recordEpoch:7, window:{}, owns, tx:(_ja,en)=>en,
    learningLevel,gradesFor,levelCode,radicalIndexFor,
    el:()=>({classList:{add(){}},dataset:{},append(){}}),
    keepWord:async (node,label)=>{kept.push({node,label});return {status:'created'}}
  };
  const api=vm.runInNewContext([hostSource,cueSource,dictionarySource,
    '({ lensDoor, host:livingVisitHost(), choice:el=>livingWordDoors.get(el), hookCardFacts, wordCapturePlan })'
  ].join('\n'),injected);
  // A native word may open before the optional radical sidecars are ready.
  assert.equal(api.host.radicalIndex(), null);
  function open(id,record,explicit={},label=id){
    const button=api.lensDoor(label,{t:'word',id,...explicit},record);
    const word=api.choice(button);
    const lesson=word?lw.resolveSheetWord(label,word,api.host):lw.resolveLivingEntry(label,api.host);
    return {button,word,lesson};
  }
  return {...api,open,S,D,kept,injected};
}
function record(id,seq,reading,meaning){
  return {taken:[{t:'word',id,...(seq?{entrySeq:seq,cueReading:reading}:{})}],
    deepWords:seq?{[id]:{seq,r:reading,m:[meaning]}}:{},srs:{}};
}
describe('Living World via a resolved native word',()=>{
  it('keeps grade evidence on its own reading while an explicit other sense stays open',()=>{
    const f=fixture('N2');
    f.D.dict.空.jlpt='N5';
    f.D.words.空.jlpt=2;
    assert.equal(f.host.study.word('空','ソラ'),true);
    assert.equal(f.host.study.word('空','から'),false);
    assert.equal(f.host.study.word('空','くう'),false);
    const {lesson}=f.open('空',f.D.dict.空);
    assert.equal(lesson.meaning,'emptiness');
    assert.deepEqual(structuredClone(lw.acceptedReadings(lesson)),['から']);
    assert.deepEqual(structuredClone(lw.cardIdentity(lesson)),{kind:'word',id:'空'});
  });
  it('distinguishes the word 空 from a character visit and preserves its chosen sense',()=>{
    const f=fixture();
    const {word,lesson,button}=f.open('空',{head:'空',r:'そら',m:['sky'],seq:117},{seq:'117',reading:'そら'});
    for (const [key,value] of Object.entries({term:'空',reading:'そら',meaning:'sky',kind:'word'})) assert.deepEqual(lesson[key],value,key);
    assert.deepEqual(structuredClone(lw.acceptedReadings(lesson)), ['そら']);
    assert.deepEqual(structuredClone(lw.cardIdentity(lesson)), {kind:'word',id:'空'});
    assert.deepEqual(structuredClone(lw.cardIdentity(lw.resolveLivingEntry('空',f.host))), {kind:'kanji',id:'空'});
    assert.equal(word.seq, '117');
    assert.doesNotMatch(JSON.stringify(button.dataset), /そら|117|sky/);
    assert.equal(lw.resolveSheetWord('開く',word,f.host), null);
  });
  it('never substitutes the spelling-only record or a single-character flagship word',()=>{
    const f=fixture();
    const a=f.open('開く',{r:'あく',m:['become open'],seq:'71'},{seq:'71',reading:'あく'});
    assert.deepEqual(structuredClone(lw.acceptedReadings(a.lesson)), ['あく']);
    assert.equal(a.lesson.wordSpec.meaning, 'become open');
    const k=f.open('清',{r:'せい',m:['clear'],seq:'90'},{seq:'90'});
    assert.equal(k.lesson.term, '清');
    assert.equal(k.lesson.hasScene, false);
    assert.deepEqual(structuredClone(lw.cardIdentity(k.lesson)), {kind:'word',id:'清'});
    assert.equal(lw.resolveLivingEntry('清',f.host).term, '清水');
    assert.ok(lw.acceptedReadings(lw.resolveLivingEntry('清',f.host)).includes('きよみず'));
    const exact=f.open('清水',f.D.dict.清水);
    assert.equal(exact.lesson.hasScene, true);
    assert.deepEqual(structuredClone(lw.acceptedReadings(exact.lesson)), ['しみず']);
  });
  it('uses Look when the native reading is missing, ambiguous, or conflicts with the selected row',()=>{
    const f=fixture();
    for(const [rec,node] of [[{m:['sky']},{}],[{r:'そら; から'},{}],[{r:'から'},{reading:'そら'}],
      [{r:'そら',seq:'1'},{seq:'2'}]]){
      const x=f.open('空',rec,node);
      assert.deepEqual(structuredClone(lw.acceptedReadings(x.lesson)), []);
      assert.equal(x.lesson.wordSpec.reading, '');
    }
  });
  it('uses the saved answer and refuses another dictionary entry even for identical kana',()=>{
    const f=fixture();
    const {word}=f.open('上手',{r:'うわて',m:['upper hand'],seq:'32'},{seq:'32'});
    const item={kind:'word',term:'上手',reading:'うわて',seq:'32'};
    const bind=(latest,choice=word,attempt=item)=>bindTarget(attempt,null,f.hookCardFacts(latest,attempt,'word:上手',choice));
    assert.deepEqual(structuredClone(bind(record('上手','32','うわて','upper hand'))), {key:'word:上手',eligible:true});
    assert.deepEqual(structuredClone(bind(record('上手','33','うわて','another sense'))), {refuse:'target-mismatch'});
    assert.deepEqual(structuredClone(bind(record('上手','32','かみて','upper reaches'))), {refuse:'target-mismatch'});
    assert.deepEqual(structuredClone(bind(record('上手',null))), {refuse:'target-mismatch'});
    const suspended={...record('上手','32','うわて','upper hand'),suspended:{'word:上手':true}};
    assert.deepEqual(structuredClone(bind(suspended)), {key:'word:上手',eligible:false});
    assert.deepEqual(structuredClone(bind(record('上手','32','うわて','upper hand'),{...word})), {refuse:'target-mismatch'});
    const core=f.open('上手',f.D.dict.上手).word;
    const plain={kind:'word',term:'上手',reading:'じょうず'};
    assert.deepEqual(structuredClone(bind(record('上手',null),core,plain)), {key:'word:上手',eligible:true});
    assert.deepEqual(structuredClone(bind(record('上手','32','じょうず','other entry'),core,plain)), {refuse:'target-mismatch'});
    // Existing callers outside this route retain their original contract.
    for (const [key,value] of Object.entries({reading:'じょうず',sameEntry:true})) assert.deepEqual(f.hookCardFacts(record('上手',null),plain,'word:上手')[key],value,key);
  });
  it('keeps the original card ID and selected spelling through an alias and rejects stale Add',async()=>{
    const f=fixture();
    const alias=f.open('あく',{head:'開く',r:'あく',m:['open by itself'],seq:'7'},{seq:'7'},'開く');
    assert.equal(alias.lesson.term, '開く');
    assert.deepEqual(structuredClone(lw.cardIdentity(alias.lesson)), {kind:'word',id:'あく'});
    assert.equal(await f.host.enrollItem('word','あく','開く','あく',alias.word), true);
    for (const [key,value] of Object.entries({id:'あく',seq:'7',matchedHead:'開く',matchedGloss:'open by itself',reading:'あく'})) assert.deepEqual(f.kept[0].node[key],value,key);
    f.injected.recordEpoch++;
    assert.equal(await f.host.enrollItem('word','あく','開く','あく',alias.word), false);
    assert.equal(f.kept.length, 1);
  });
  it('rejects a changed identity before capture dedupe or signing a new snapshot',()=>{
    const f=fixture();
    const selected=f.open('空',f.D.dict.空).word;
    const node={t:'word',id:'空',reading:'から',livingIdentity:selected.identity,livingEpoch:7};
    assert.equal(f.wordCapturePlan(f.S,node).entrySeq, null);
    assert.throws(()=>f.wordCapturePlan(f.S,{...node,livingEpoch:6}), /word-identity-conflict/);
    assert.throws(()=>f.wordCapturePlan(f.S,{...node,livingIdentity:{kind:'seq',seq:'9',reading:'から'}}), /word-identity-conflict/);
  });
});
