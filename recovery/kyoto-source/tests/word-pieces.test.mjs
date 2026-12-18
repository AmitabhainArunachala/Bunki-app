import test from 'node:test';
import assert from 'node:assert/strict';
import { wordFlight } from '../src/word-flight.js';
import { sourceReading, wordPieces } from '../src/word-pieces.js';

function fixture(text = '薬局', reading = 'やっきょく',
                 table = ['on', [['薬', 'ヤク', 'on', 'やっ'], ['局', 'キョク', 'on', 'きょく']]]) {
  const chars = [...new Set([...text].filter(c => /\p{Script=Han}/u.test(c)))];
  const kanjiByChar = new Map(chars.map((c, id) => [c, id]));
  const prefix = '🌙' + text + '、', ja = prefix + text + '。';
  const data = {
    starRecords: chars.map(ch => ({ch})), kanjiByChar,
    wordRows: [[text, reading, '', 0, chars.map((c, id) => id)]], wordsOf: chars.map(() => [0]),
    readIn: {0: table}, hideWordSet: new Set(), staleReadings: new Set(),
    sentByWord: new Map([[0, [{sid:5, pos:2, len:text.length}, {sid:6, pos:prefix.length, len:text.length}]]]),
    sentences: new Map([[5, [5,-1,ja]], [6,[6,-2,ja]]])
  };
  const parent = {kind:'w', id:0, sentIdx:1};
  const sentence = wordFlight(0,1,data)?.sentence;
  const child = (id, at = prefix.length + text.indexOf(chars[id])) => ({
    kind:'k', id, source: {sentence, ch:chars[id], at, reading}
  });
  return {data, parent, child, read:(id, at) => sourceReading(parent, child(id, at), data)};
}

test('the exact later occurrence gives the sound in this compound, never its dictionary reading', () => {
  const f = fixture();
  assert.deepEqual(f.read(0).part, {ch:'薬', offset:0, at:0, kana:'やっ'});
  assert.deepEqual(f.read(1).part, {ch:'局', offset:1, at:2, kana:'きょく'});
  assert.equal(f.read(1).reading, 'やっきょく');
  assert.equal(f.read(0,2),null);
  assert.equal(f.read(1,3),null);
  assert.equal(f.read(1,f.child(0).source.at),null);
  assert.equal(sourceReading(f.parent,{kind:'k',id:0},f.data),null);
});

test('sound change and literal kana remain source-bound', () => {
  const a = fixture('学校','がっこう',['on',[['学','ガク','on','がっ'],['校','コウ','on','こう']]]);
  assert.equal(a.read(0).part.kana,'がっ');
  const b = fixture('入口','いりぐち',['kun',[['入','いる','kun','いり'],['口','くち','kun','ぐち']]]);
  assert.equal(b.read(1).part.kana,'ぐち');
  const c = fixture('読み物','よみもの',['kun',[['読','よむ','kun','よ'],['物','もの','kun','もの']]]);
  assert.deepEqual(c.read(1).part,{ch:'物',offset:2,at:2,kana:'もの'});
  const d = fixture('日曜日','にちようび',['mixed',[['日','ニチ','on','にち'],['曜','ヨウ','on','よう'],['日','ひ','kun','び']]]);
  const start = d.child(0).source.at;
  assert.equal(d.read(0,start).part.kana,'にち');
  assert.equal(d.read(0,start+2).part.kana,'び');
});

test('whole readings and Star 7 exceptions make no character sound claim', () => {
  for (const [word,reading,table] of [
    ['明日','あした',['word',[['','','whole','あした']]]],
    ['大人','おとな',['word',[['','','whole','おとな']]]],
    ['日本','にっぽん',['on',[['日','ニチ','on','にっ'],['本','ホン','on','ぽん']]]],
    ['天皇','てんのう',['on',[['天','テン','on','てん'],['皇','オウ','on','のう']]]]
  ]) {
    const f = fixture(word,reading,table);
    assert.equal(f.read(1).reading,reading);
    assert.deepEqual(f.read(0).parts,[]);
    assert.equal(f.read(1).part,undefined);
  }
});

test('broken contracts and recycled positions never inherit an explanation', () => {
  for (const damage of [
    f=>f.parent.sentIdx=0,
    f=>f.data.sentences.get(6)[1]=-3,
    f=>f.data.sentences.get(6)[2]+='。',
    f=>f.data.sentByWord.get(0)[1].pos=2,
    f=>f.data.sentByWord.get(0)[1].len=1,
    f=>f.data.hideWordSet.add(0), f=>f.data.staleReadings.add(0),
    f=>f.data.staleReadings=null, f=>f.data.readIn=null,
    f=>f.data.wordRows[0][1]='やくきょく', f=>f.data.wordsOf[1]=[],
    f=>f.data.wordRows[0][4]=[0], f=>f.data.starRecords[1].ch='店',
    f=>f.data.readIn[0][0]='sound', f=>f.data.readIn[0][1].reverse(),
    f=>f.data.readIn[0][1][1][3]='つぼね', f=>f.data.readIn[0][1][0][2]='whole',
    f=>f.data.readIn[0][1][0][3]='やく', f=>f.data.readIn[0][1].pop(),
    f=>f.data.readIn[0][1].push(['局','キョク','on','きょく'])
  ]) {
    const f=fixture(); damage(f); assert.equal(f.read(0),null,String(damage));
  }
  assert.equal(wordPieces(0,fixture('明日','あした',['word',[['','','whole','あす']]]).data),null);
});
