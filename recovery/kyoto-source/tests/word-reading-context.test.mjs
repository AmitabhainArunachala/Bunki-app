import {wordFlight} from '../src/word-flight.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceReading, wordPieces, readingContext } from '../src/word-pieces.js';

// Handwritten fixtures for the join and occurrence checks. Nothing here is
// loaded by the application or used as a source of teaching material.
const on = (ch, base, written) => [ch, base, 'on', written];
const kun = (ch, base, written) => [ch, base, 'kun', written];
const W = (text, reading, line, ...parts) => [text, reading, line,
  parts.length ? [parts.every(p=>p[2]===parts[0][2]) ? parts[0][2] : 'mixed', parts] : ['word', [['','','whole',reading]]]];
const pharmacy = W('薬局','やっきょく','一番近い薬局はどこにありますか。',
  on('薬','ヤク','やっ'),on('局','キョク','きょく'));
const post = W('郵便局','ゆうびんきょく','郵便局で切手を買った。',
  on('郵','ユウ','ゆう'),on('便','ビン','びん'),on('局','キョク','きょく'));
const drugs = W('薬品','やくひん','薬品を棚に戻す。',
  on('薬','ヤク','やく'),on('品','ヒン','ひん'));
const medicine = W('薬','くすり','薬をのむ。',kun('薬','くすり','くすり'));
const sun = W('日曜日','にちようび','日曜日は休みだ。',
  on('日','ニチ','にち'),on('曜','ヨウ','よう'),kun('日','ひ','び'));
const day = W('平日','へいじつ','平日は仕事だ。',
  on('平','ヘイ','へい'),on('日','ジツ','じつ'));
function records(target, offset, ...others) {
  const data = {
    wordRows:[], starRecords:[], wordsOf:[], kanjiByChar:new Map(), readIn:{},
    hideWordSet:new Set(), staleReadings:new Set(), sentByWord:new Map(), sentences:new Map(),
    articles:new Map([[9,[9,'synthetic','例文']]])
  };
  for (const [text,reading,line,table] of [target,...others]) {
    const wi=data.wordRows.length, ids=[];
    for (const ch of new Set([...text].filter(c=>/\p{Script=Han}/u.test(c)))) {
      if (!data.kanjiByChar.has(ch)) {
        data.kanjiByChar.set(ch,data.starRecords.length);
        data.starRecords.push({ch, masteryStage:0});
        data.wordsOf.push([]);
      }
      const ki=data.kanjiByChar.get(ch);
      ids.push(ki);data.wordsOf[ki].push(wi);
    }
    data.wordRows.push([text,reading,'',0,ids]);data.readIn[wi]=table;
    const sid=100+wi, pos=line.lastIndexOf(text);
    assert.ok(pos>=0);
    data.sentences.set(sid,[sid,9,line]);
    data.sentByWord.set(wi,[{sid,pos,len:text.length}]);
  }
  const parent={kind:'w',id:0,sentIdx:0};
  const sentence=wordFlight(0,0,data).sentence;
  assert.ok(sentence);
  const ch=String.fromCodePoint(target[0].codePointAt(offset));
  const id=data.kanjiByChar.get(ch);
  const child={kind:'k',id,source:{ch,reading:target[1],sentence,at:sentence.focus.start+offset}};
  const page=data.wordsOf[id].slice();
  return {data,parent,child,page,read:()=>readingContext(parent,child,page,data)};
}

test('a source comparison uses the selected span in each complete word',()=>{
  const pairs = [
    [pharmacy,0,'やっ',drugs,'やく'],
    [pharmacy,1,'きょく',post,'きょく'],
    [pharmacy,0,'やっ',medicine,'くすり'],
    [sun,0,'にち',day,'じつ'],
    [sun,2,'び',day,'じつ'],
    [W('学校','がっこう','学校へ歩く。',on('学','ガク','がっ'),on('校','コウ','こう')),0,'がっ',
     W('学生','がくせい','学生が集まった。',on('学','ガク','がく'),on('生','セイ','せい')),'がく'],
    [W('入口','いりぐち','入口で待つ。',kun('入','いる','いり'),kun('口','くち','ぐち')),1,'ぐち',
     W('出口','でぐち','出口を探す。',kun('出','でる','で'),kun('口','くち','ぐち')),'ぐち'],
    [W('読み物','よみもの','読み物を選ぶ。',kun('読','よむ','よ'),kun('物','もの','もの')),2,'もの',
     W('食べ物','たべもの','食べ物を買う。',kun('食','たべる','た'),kun('物','もの','もの')),'もの'],
    [W('手紙','てがみ','手紙を書く。',kun('手','て','て'),kun('紙','かみ','がみ')),1,'がみ',
     W('折り紙','おりがみ','折り紙で鶴を折る。',kun('折','おる','お'),kun('紙','かみ','がみ')),'がみ'],
    [W('時間','じかん','時間がない。',on('時','ジ','じ'),on('間','カン','かん')),0,'じ',
     W('時刻','じこく','時刻を確認する。',on('時','ジ','じ'),on('刻','コク','こく')),'じ'],
    [W('電車','でんしゃ','電車が来た。',on('電','デン','でん'),on('車','シャ','しゃ')),1,'しゃ',
     W('自転車','じてんしゃ','自転車に乗る。',on('自','ジ','じ'),on('転','テン','てん'),on('車','シャ','しゃ')),'しゃ'],
    [W('銀行','ぎんこう','銀行に寄った。',on('銀','ギン','ぎん'),on('行','コウ','こう')),1,'こう',
     W('旅行','りょこう','旅行の予定を立てる。',on('旅','リョ','りょ'),on('行','コウ','こう')),'こう'],
    [W('空港','くうこう','空港に着いた。',on('空','クウ','くう'),on('港','コウ','こう')),0,'くう',
     W('空気','くうき','空気が冷たい。',on('空','クウ','くう'),on('気','キ','き')),'くう'],
    [W('駅前','えきまえ','駅前で会う。',on('駅','エキ','えき'),kun('前','まえ','まえ')),0,'えき',
     W('駅員','えきいん','駅員に聞いた。',on('駅','エキ','えき'),on('員','イン','いん')),'えき'],
  ];
  for(const [a,at,here,b,there] of pairs) {
    const f=records(a,at,b), {left,right}=f.read();
    assert.equal(left.offset,at);
    assert.equal(left.part.kana,here);
    assert.equal(right?.part.kana,there,b[0]);
    assert.equal(left.line.jaText,a[2]);
    assert.equal(right.line.jaText,b[2]);
    assert.equal(right.line.start,b[2].lastIndexOf(b[0]));
    assert.equal(right.line.artId,9);
  }
});

test('gloss belongs to the word and the later witnessed span survives repeated text',()=>{
  const line='🌙薬局の隣の薬局で聞いた。';
  const f=records([pharmacy[0],pharmacy[1],line,pharmacy[3]],1,post);
  f.data.starRecords[f.child.id].meaning='bureau';
  f.data.wordRows[0][2]='pharmacy, drugstore';
  assert.equal(f.read().left.gloss,'pharmacy, drugstore');
  assert.equal(f.read().left.line.start,line.lastIndexOf('薬局'));
  f.data.wordRows[0][2]='';
  assert.equal(f.read().left.gloss,'');
  f.data.sentences.get(100)[2]=line+'。';
  assert.equal(f.read(),null);
});

test('whole-word readings never acquire a comparison by a guess',()=>{
  const tomorrow = W('明日','あした','明日は休みだ。');
  const source=records(tomorrow,1,day).read();
  assert.equal(source.left.part,undefined);
  assert.equal(source.right,null);
  assert.equal(records(day,1,tomorrow).read().right,null);
  assert.equal(records(day,1,sun).read().right,null,'repeated peer character is ambiguous');
  assert.equal(records(pharmacy,0,pharmacy).read().right,null,'duplicate spelling');
});

test('rejects hidden, stale, malformed, mismatched or absent word joins',()=>{
  for(const damage of [
    f=>f.data.hideWordSet.add(1), f=>f.data.staleReadings.add(1),
    f=>f.data.readIn[1]=null, f=>f.data.readIn[1]=pharmacy[3],
    f=>f.data.wordRows[1][1]='ゆうびんきょ', f=>f.data.wordRows[1][4]=[],
    f=>f.data.wordsOf[f.child.id]=[0], f=>f.page.splice(1),
  ]) {
    const f=records(pharmacy,1,post);
    damage(f);
    assert.equal(f.read()?.right,null,String(damage));
  }
  for(const damage of [
    f=>f.data.hideWordSet.add(0), f=>f.data.staleReadings.add(0),
    f=>f.data.sentByWord.get(0)[0].pos++, f=>f.child.source.at++,
    f=>f.data.sentences.delete(100), f=>f.parent.id=1,
    f=>f.child.source.reading='やくきょく'
  ]) {
    const f=records(pharmacy,1,post);damage(f);assert.equal(f.read(),null,String(damage));
  }
});

test('a word comparison stays word-only without an exact, independently linked sentence',()=>{
  for (const damage of [
    f=>f.data.sentByWord.delete(1),f=>f.data.sentences.delete(101),
    f=>f.data.sentByWord.get(1)[0].len=1, f=>f.data.sentByWord.get(1)[0].pos=-1,
    f=>f.data.sentences.get(101)[0]=999, f=>f.data.sentences.get(101)[1]=10,
    f=>f.data.sentences.get(101)[2]='郵便局の裏に薬局がある。',
    f=>f.data.sentByWord.get(1)[0].sid=100,
  ]) {
    const f=records(pharmacy,1,post);damage(f);
    const pair=f.read();
    assert.equal(pair.right.text,'郵便局');
    assert.equal(pair.right.line,null,String(damage));
    assert.equal(pair.left.line.jaText,pharmacy[2]);
  }
  const f=records(pharmacy,1,post);
  f.data.sentByWord.get(1).unshift({sid:999,pos:0,len:3});
  assert.equal(f.read().right.line.sid,101);
});

test('a valid line takes precedence, then different kana, then familiar companions and stable order',()=>{
  const f=records(pharmacy,0,medicine,drugs);
  const state=JSON.stringify([f.data.wordRows,f.page]);
  assert.equal(f.read().right.text,'薬');
  f.data.starRecords[f.data.kanjiByChar.get('品')].masteryStage=1;
  assert.equal(f.read().right.text,'薬品');
  f.data.sentByWord.delete(2);
  assert.equal(f.read().right.text,'薬');
  const monday=W('月曜日','げつようび','月曜日に会う。',on('月','ゲツ','げつ'),on('曜','ヨウ','よう'),kun('日','ひ','び'));
  const g=records(sun,2,monday,day);
  assert.equal(g.read().right.text,'平日');
  assert.equal(JSON.stringify([f.data.wordRows,f.page]),state);
});
