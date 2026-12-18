import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CORRIDOR, corridorDeclarations } from '../../tools/corridor-declarations.mjs';
import { createLearningLevel, gradesFor, levelCode } from '../../prototypes/corridor/modules/learning-level.mjs';
import { radicalIndexFor } from '../../prototypes/corridor/modules/radical-room.mjs';
import BunkiReferenceCore from '../../prototypes/corridor/reference-core.js';
import {
  acceptedReadings, cardIdentity, resolveLivingEntry, indexComparison
} from '../../prototypes/corridor/living-world/lw-data.mjs';

const load = name => JSON.parse(readFileSync(new URL('data/share_alike/' + name + '.json', CORRIDOR), 'utf8'));
const { kanji: installed, radicals } = load('kanji');
const radInfo = load('radicals214'), kanjiIndexes = load('kanji-indexes'), referenceExtra = load('reference-extra');
// Separate oracle from the host under test. The old flat rows disagree on 57 characters.
const facts = new Map(referenceExtra.kanjiFacts.map(([ch,,number]) => [ch,number]));
function numberOf(ch) {
  const number = kanjiIndexes.entries[ch]?.radicals?.classical;
  assert.equal(number, facts.get(ch), ch);
  return number;
}
// Reduced real component rows. Ranking is intentionally synthetic.
const row=(rad,parts,m,kr=3,extra={})=>({rad,parts:[...parts],m,kr,kk:'8級',st:10,on:[],kun:[],...extra});
const kanji = {
  文:row(67,'亠乂','Sentence',1,{on:['ブン','モン'],kun:['ふみ','あや']}),
  斑:row(67,'王玉文亠乂','Spot',7),斐:row(67,'非文亠乂','Beautiful',8),
  対:row(41,'文亠乂寸','Vis-a-vis',1),済:row(85,'氵水斉齊文亠乂二','Settle (debt, etc.)',1),
  海:row(85,'氵水毎丿毋母','Sea'),氷:row(85,'水丶','Ice'),池:row(85,'氵水也乙','Pond'),
  中:row(2,'口丨','In'),問:row(30,'門口','Question'),聞:row(128,'門耳','Hear'),
  門:row(169,'','Gate'),開:row(169,'門开幵干十','Open'),院:row(170,'阜完宀冖元二儿八','Institute'),
  陸:row(170,'阜坴土儿八丿','Land'),部:row(163,'咅立亠口邑','Section'),都:row(163,'者耂老土日邑','Metropolis'),
  肝:row(130,'月肉干十','Liver'),腕:row(130,'月肉宛宀冖夗夕卩','Arm'),
  服:row(74,'月肉卩又','Clothing'),月:row(74,'','Moon'),風:row(182,'几丿虫中口丨','Wind'),
  字:row(39,'宀冖子','Character'),学:row(39,'冖子','Study',1,{on:['ガク'],kun:['まな.ぶ']}),
  林:row(75,'木','Grove'),青:row(174,'龶月','Blue'),人:row(9,'','Person'),日:row(72,'','Day'),
  沸:row(85,'氵水弗弓丿丨','Seethe',9,{on:['フツ'],kun:['わ.く','わ.かす']}),
  騰:row(187,'月肉駦龹二人馬灬','Leaping up',9,{on:['トウ'],kun:['あが.る']}),
  大:row(37,'','Large',1,{on:['ダイ'],kun:['おお']}),今:row(9,'人一','Now',2,{on:['コン'],kun:['いま']}),
  // Unlike 未, 夋 has no entry in either installed index. Never guess from a familiar part.
  夋:row(null,'木','Unknown'),作:row(9,'亻人乍丿','Make')
};
const dict={
  作文:{r:'さくぶん',m:['writing (an essay, prose, etc.)','composition'],jlpt:'N5'},
  今日:{r:'きょう',m:['today']},大人:{r:'おとな',m:['adult']},
  学校:{r:'がっこう',m:['school']},沸騰:{r:'ふっとう',m:['boiling']},
  開く:{r:'ひらく',m:['to open'],alt:'拓く'}
};
const actualHost = corridorDeclarations('corridor.js',[
  'validatedRadicalSource','currentRadicals','loadRadicalIndex','loadReferenceExtra',
  'KATA_TO_HIRA_OFFSET','kataToHira','KANA_VOWEL_ROWS','kanaReadingKey','discoveryWordGrade',
  'livingVisitHost','livingWorldHost'
]);
async function make({ja=false,rows=kanji,stop='all'}={}){
  const D={kanji:rows,radInfo,radicals,kanjiIndexes,referenceExtra,canonicalSheetLoaded:true,
    dict,words:{},kanjiWords:{文:['作文']},strokes:{}};
  const learningLevel=createLearningLevel();
  assert.ok(learningLevel.choose(stop));
  const h=vm.runInNewContext(actualHost+'\n livingVisitHost()', {
    D,tx:(jp,en)=>ja?jp:en,learningLevel,gradesFor,levelCode,radicalIndexFor,window:{BunkiReferenceCore}
  });
  assert.equal(h.radicalIndex(),null);
  assert.equal(h.getKanji('文').rad,null);
  const index=await h.loadRadicalIndex();
  assert.ok(index?.complete);
  assert.deepEqual(index.coverage,{numbered:10384,matchedFacts:true,invalid:0});
  assert.equal(h.radicalIndex(),index);
  return h;
}
const host=await make(),jaHost=await make({ja:true}),read=c=>resolveLivingEntry(c,host);
const siblings=(c,form=host.getKanji(c).radChar)=>Array.from(host.findRadicalSiblings(form,c,4),x=>x.char);
const points=e=>[...e.familyChars];

describe('Ordinary Living World relationships',()=>{
  it('keeps dictionary radical and flat shape matches separate',()=>{
    assert.deepEqual(siblings('文'),['斑','斐']);
    assert.deepEqual(points(read('文')),['文','斑','斐']);
    assert.ok(siblings('門').includes('開'));
    assert.ok(!siblings('門').includes('問'));
    assert.ok(!siblings('門').includes('聞'));
    assert.deepEqual(siblings('風'),[]);
    assert.deepEqual(points(read('風')),['風']);
  });
  it('matches the numbered index even when two glyphs look alike',()=>{
    for(const [base,same,other,variant] of [
      ['部','都','院','阝'],['院','陸','部','阝'],['肝','腕','服','月'],['海','氷','文','氵']
    ]){
      assert.equal(host.getKanji(base).radChar,radInfo[numberOf(base)].c);
      assert.deepEqual(siblings(base,variant),[], 'a lookalike alone cannot name an index');
      assert.ok(siblings(base).includes(same));
      assert.ok(!siblings(base).includes(other));
      const rail=points(read(base));
      assert.ok(rail.includes(same));
      assert.ok(!rail.includes(other));
    }
  });
  it('never promotes a familiar part into the official index or a flat list into a diagram',()=>{
    for(const key of [...'文中海字林問聞部院肝服青風']){
      const entry=read(key),actual=radInfo[kanji[key].rad];
      // A separately sourced display variant may be shown beside the base.
      const base=entry.indexRadical?.char||entry.radical?.char;
      assert.equal(base,actual.c,key);
      assert.equal(entry.kanjiSpec.spine||'','',key);
      assert.doesNotMatch(entry.kanjiSpec.story,/gives .*core meaning|anchors the meaning|keeps this same color/i,key);
    }
    assert.equal(numberOf('未'),75);
    assert.equal(numberOf('夋'),undefined);
    // Missing from the local rows (未) or missing from the validated index (夋).
    for(const ch of '未夋'){
      const unknown=read(ch);
      assert.equal(unknown.kanjiSpec.radical||'','');
      assert.deepEqual(points(unknown),[ch]);
    }
  });
  it('guards even a host with duplicates, mixed candidates, or a stale candidate index',()=>{
    const mixed={...host,findRadicalSiblings:()=>[...'対斑斑済斐文'].map(char=>({char}))};
    const entry=resolveLivingEntry('文',mixed);
    assert.deepEqual(points(entry),['文','斑','斐']);
  });
  it('preserves curated components apart from the ordinary index',()=>{
    for(const c of '織職識'){
      assert.equal(read(c).kanjiSpec.spine,'戠');
      assert.ok(!points(read(c)).includes('組'));
    }
    assert.equal(read('組').kanjiSpec.spine,'且');
    assert.equal(read('組織').primaryKanji,'織');
    assert.equal(read('組織').reading,'そしき');
  });
});

describe('Whole word and labels',()=>{
  it('does not cut a lexical sense at an internal comma',()=>{
    assert.equal(host.findBeginnerWord('文')?.meaning,'writing (an essay, prose, etc.)');
    assert.ok(read('文').kanjiSpec.story.includes('作文'));
    assert.ok(read('文').kanjiSpec.story.includes('さくぶん'));
    assert.ok(resolveLivingEntry('文',jaHost).kanjiSpec.story.includes('作文'));
    assert.doesNotMatch(resolveLivingEntry('文',jaHost).kanjiSpec.story,/gives|anchors|everyday|known|writing/i);
  });
  it('rejects an unrelated example even if the candidate list is stale',()=>{
    const bad={...host,findBeginnerWord:()=>({word:'学校',reading:'がっこう',meaning:'school'})};
    const e=resolveLivingEntry('文',bad);
    assert.ok(!e.beginnerWord);
    assert.ok(!e.kanjiSpec.story.includes('学校'));
  });
  it('keeps a kanji and its example on their own bands without hiding exact visits',async()=>{
    const n4=await make({stop:'N4'}),n5=await make({stop:'N5'});
    const fourth=resolveLivingEntry('文',n4),fifth=resolveLivingEntry('文',n5);
    assert.deepEqual(points(fourth),['文','斑','斐']);
    assert.equal(indexComparison(fourth,n4).answer,'斑');
    assert.ok(!fourth.beginnerWord);
    assert.ok(!fourth.kanjiSpec.story.includes('作文'));
    assert.deepEqual(points(fifth),['文']);
    assert.equal(indexComparison(fifth,n5),null);
    assert.ok(fifth.kanjiSpec.story.includes('作文'));
    assert.deepEqual(acceptedReadings(resolveLivingEntry('作文',n4)),['さくぶん']);
  });
  it('keeps whole-word readings and glosses separate from the first known glyph',()=>{
    for(const [term,reading] of [['今日','きょう'],['大人','おとな'],['学校','がっこう'],['開く','ひらく'],['沸騰','ふっとう']]){
      const e=read(term);
      assert.equal(e.term,term);
      assert.equal(e.reading,reading);
      assert.deepEqual(cardIdentity(e),{kind:'word',id:term});
      assert.deepEqual(acceptedReadings(e),[reading]);
    }
    const absent=read('学校外');
    assert.deepEqual(acceptedReadings(absent),[]);
    assert.notEqual(absent.meaning,'Study');
    assert.notEqual(absent.wordSpec.meaning,'Study');
    const noGloss=resolveLivingEntry('学校',{...host,getWord:()=>({reading:'がっこう'})});
    assert.notEqual(noGloss.meaning,'Study');
  });
});

it('checks the full installed ordinary inventory and rejects all cross-index neighbours', async () => {
  const h = await make({rows:installed});
  const checked = new Set();
  const unindexed = [];
  let edges = 0, conflicts = 0;
  for (const [ch, rec] of Object.entries(installed)) {
    const number = numberOf(ch);
    assert.ok(radInfo[rec.rad]?.c, ch);
    if (number === undefined) unindexed.push(ch);
    else if (number !== rec.rad) conflicts++;
    assert.equal(h.getKanji(ch).rad, number ?? null, ch);
    const e = resolveLivingEntry(ch, h);
    if (e.tier === 2) continue;
    assert.equal(e.radical.char, number === undefined ? '' : radInfo[number].c, ch);
    if (number === undefined) assert.deepEqual(points(e),[ch]);
    assert.equal(e.kanjiSpec.spine, '', ch);
    assert.equal(e.kanjiSpec.radPos, null, ch);
    assert.equal(e.familyChars[0], ch);
    assert.equal(new Set(e.familyChars).size, e.familyChars.length);
    for (const neighbour of e.familyChars.slice(1)) {
      assert.ok(installed[neighbour], neighbour);
      assert.equal(numberOf(neighbour), number, ch + ' / ' + neighbour);
      edges++;
    }
    checked.add(ch);
  }
  assert.equal(checked.size, 2573);
  assert.deepEqual(unindexed.sort(), [...'劦厽壴夋甶菐'].sort());
  assert.equal(conflicts,57);
  assert.ok(edges > 7000, 'must preserve a useful, navigable index');
});

it('a similar written form becomes a counterexample only if its index differs', () => {
  const exercise = indexComparison(read('文'),host);
  assert.equal(exercise.answer,'斑');
  assert.deepEqual(exercise.choices.map(x=>x.char).sort(), ['斑','対','済'].sort());
  assert.equal(exercise.choices.find(x=>x.char==='対').radical,'寸');
  assert.equal(exercise.choices.find(x=>x.char==='済').radical,'水');
  assert.equal(indexComparison(read('風'),host), null);
  assert.equal(indexComparison(read('未'),host), null);
  assert.equal(indexComparison(read('夋'),host), null);
  assert.equal(indexComparison(read('職'),host), null);
  const stale = { ...host,findIndexContrasts:()=>['斑','文','対','対','未','夋','斐'] };
  assert.equal(indexComparison(read('文'),stale), null);
});

it('the actual index gives exactly one defensible choice across distant families', async () => {
  const live = await make({rows:installed});
  const sample = [...new Set([...'文院部都服肝門問聞海雨村行橋語力風',...Object.keys(installed).filter((k,i)=>i%41===3)])];
  const positions = new Set();
  let count=0;
  for (const char of sample) {
    const entry=resolveLivingEntry(char,live);
    const exercise=indexComparison(entry,live);
    if (!exercise) {
      assert.ok(entry.tier===2 || entry.familyChars.length===1, char);
      continue;
    }
    const choices=exercise.choices;
    assert.equal(choices.length,3);
    assert.equal(new Set(choices.map(c=>numberOf(c.char))).size,3);
    assert.ok(!choices.some(c=>c.char===char));
    for (const choice of choices) assert.equal(choice.radical,radInfo[numberOf(choice.char)].c);
    const valid=choices.filter(c=>numberOf(c.char)===numberOf(char));
    assert.equal(valid.length,1);
    assert.equal(valid[0].char,exercise.answer);
    positions.add(choices.indexOf(valid[0]));
    count++;
  }
  assert.ok(count>=50);
  assert.equal(positions.size,3);
});
