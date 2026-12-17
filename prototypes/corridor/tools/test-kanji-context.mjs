// Synthetic adversaries and local pinned reference material.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveKanjiContext as context } from '../modules/kanji-context.mjs';

const root = fileURLToPath(new URL('../',import.meta.url));

const sense = (...glosses) => [['n'],['*'],['*'],[],[],[],[],[],[],[],
  glosses.map(g => [g,null,null])];
const entry = (word,reading,glosses,seq='1') => [
  seq, [[word,1,[]]], [[reading,1,[],['*']]], [sense(...glosses)],
];
const k = (on=[],kun=[]) => ({on,kun});
const kanji = {
  参:k(['サン','シン'],['まい.る','まい','まじわる']),
  拝:k(['ハイ'],['おが.む','おろが.む']),
  加:k(['カ']), 降:k(['コウ','ゴ']), 会:k(['カイ','エ']), 場:k(['ジョウ','チョウ'],['ば']),
  学:k(['ガク']), 校:k(['コウ']), 沸:k(['フツ']), 騰:k(['トウ']),
  運:k(['ウン']), 河:k(['カ']), 手:k(['シュ'],['て']), 紙:k(['シ'],['かみ']),
  切:k(['セツ'],['き.る','き.り']), 食:k(['ショク'],['た.べる']), 物:k(['ブツ'],['もの']),
  日:k(['ニチ','ジツ'],['ひ','び','か']), 今:k(['コン'],['いま']),
  大:k(['ダイ','タイ'],['おお']), 人:k(['ジン','ニン'],['ひと','と','り']),
  一:k(['イチ','イツ'],['ひと']), 七:k(['シチ'],['なな']), 夕:k(['セキ'],['ゆう']),
  明:k(['メイ'],['あ.かり','あか.るい']), 市:k(['シ'],['いち']), 字:k(['ジ']),
  事:k(['ジ']), 朝:k(['チョウ'],['あさ']), 生:k(['セイ'],['い.きる']),
};
const facts = {
  参:['nonplussed','going','coming','visiting','visit','participate','take part in'],
  拝:['worship','adore','pray to'], 加:['add','join'], 降:['descend','surrender'],
  会:['meeting','meet','party'], 場:['location','place'], 学:['study','learning'], 校:['exam','school'],
  沸:['seethe','boil'], 騰:['rising','going'], 手:['hand'], 紙:['paper'],
  明:['bright','light'], 日:['day','sun'], 字:['letter','character'], 市:['city','market'],
};
const source = ['1302570',[['参拝',1,[]]],[['さんぱい',1,[],['*']]],
  [[['n','vs','vi'],['*'],['*'],[],[],[],[],[],[],[],[
    ['going and worshipping (at a shrine or temple)',null,null],
    ['visit (to a shrine or temple to worship)',null,null],
  ]]]];
const request = { word:'参拝',reading:'さんぱい',seq:'1302570',sense:{seq:'1302570',k:0} };
const inputs = {details:[source],kanji,meanings:c => facts[c]};
const base = (q={},d={}) => context({...request,...q},{...inputs,...d});
const model = (word,reading,glosses=['example'],d={}) =>
  context({word,reading,seq:'1'},{...inputs,details:[entry(word,reading,glosses)],...d});
const keys = result => result.rows.map(r => r.keyword?.text ?? null);
const sounds = result => result.rows.map(r => r.sound?.label ?? null);
function silent(result) {
  assert.ok(result);
  assert.ok(result.rows.every(r => r.keyword === null && r.sound === null && r.also === null));
}
function literal(result) {
  silent(result);
  assert.equal(result.selected,null);
  assert.equal(result.status,'literal');
}
function altered(fn) {
  const cloned = structuredClone(source);
  fn(cloned);
  return base({}, {details:[cloned]});
}
function freeze(o) {
  if (o && typeof o === 'object') {
    for (const v of Object.values(o)) freeze(v);
    Object.freeze(o);
  }
  return o;
}
freeze(source);
freeze(request);
freeze(kanji);
freeze(facts);

test('a dictionary connection is anchored in an actual sense and both source gloss positions', () => {
  const r = base();
  assert.deepEqual(r.selected,{seq:'1302570',k:0});
  assert.equal(r.status,'aligned');
  assert.deepEqual(keys(r),['visit','worship']);
  assert.deepEqual(sounds(r),['サン','パイ']);
  assert.deepEqual(r.rows.map(x => x.keyword),[
    {text:'visit',gloss:1,match:'literal'}, {text:'worship',gloss:0,match:'inflected'},
  ]);
  assert.deepEqual(r.rows.map(x => x.sound),[
    {start:0,end:2,text:'さん',label:'サン'}, {start:2,end:4,text:'ぱい',label:'パイ'},
  ]);
  assert.deepEqual(keys(base({reading:'サンパイ'})),keys(r));
  assert.deepEqual(keys(base({seq:1302570,sense:null})),keys(r));
  assert.deepEqual(keys(base({seq:null})),keys(r));
  assert.equal(context({word:'参',reading:'さん'},inputs),null);
  assert.deepEqual(keys(model('参加','さんか',['participation','joining'])),['participate','join']);
  assert.deepEqual(keys(model('降参','こうさん',['surrender','submission'])),['surrender',null]);
  assert.deepEqual(keys(model('学校','がっこう',['school'])),[null,'school']);
  assert.deepEqual(keys(model('会場','かいじょう',['assembly hall','meeting place'])),['meeting','place']);
  assert.deepEqual(keys(model('手紙','てがみ',['letter'])),[null,null]);
});

test('a different spelling, seq, reading, one-based index or old anchor never lends a claim', () => {
  for (const q of [
    {word:'參拝'}, {word:'拝参'}, {reading:'さんはい'}, {reading:'さんぱ'}, {reading:' さんぱい'},
    {reading:'ｻﾝﾊﾟｲ'}, {reading:'さんは\u309aい'}, {reading:''}, {seq:'7'}, {seq:''}, {seq:0},
    {seq:true}, {seq:'01302570'}, {sense:{}}, {sense:{seq:'7',k:0}},
    {sense:{seq:request.seq,k:1}}, {sense:{seq:request.seq,k:'0'}},
    {sense:{seq:request.seq,k:0,senseBase:1}}, {sense:{seq:request.seq,k:-1}},
    {sense:{seq:request.seq,k:0.5}}, {unresolved:true}, {kept:true},
  ]) literal(base(q));
  for (const details of [null,[],[null],[source,source],[['1']]]) literal(base({}, {details}));
  const extras = {dict:{参加:{r:'さんか'}},related:{参:['参加']}};
  literal(base({kept:true},extras));
  literal(base({unresolved:true},extras));
  assert.deepEqual(keys(base({glosses:['nonplussed'],chars:['拝','参'],readings:['X','Y']})),
    ['visit','worship']);
});

test('a convenient single row in a partial load does not disambiguate a homograph', () => {
  const q = {seq:null,sense:null};
  literal(base(q));
  assert.deepEqual(keys(base(q,{exhaustive:true})),['visit','worship']);
  const second = entry(request.word,request.reading,['adore'],'2');
  const two = {details:[source,second],exhaustive:true};
  literal(base(q,two));
  assert.deepEqual(keys(base({},two)),['visit','worship']);
  assert.deepEqual(keys(base({seq:'2',sense:null},two)),[null,'adore']);
  const different = structuredClone(source);
  different[3].push(sense('adore'));
  literal(base({sense:null},{details:[different]}));
  assert.deepEqual(keys(base({sense:{seq:request.seq,k:1}},{details:[different]})),[null,'adore']);
  different[3][1][1] = ['別語'];
  assert.deepEqual(keys(base({sense:null},{details:[different]})),['visit','worship']);
  literal(base({sense:{seq:request.seq,k:1}},{details:[different]}));
});

test('restrictions, irregular readings and tagged senses cannot be bypassed', () => {
  for (const edit of [
    d => d[1][0][2].push('ateji'), d => d[2][0][2].push('gikun'),
    d => d[1].push(d[1][0]), d => d[2].push(['サンパイ',1,[],['*']]),
    d => {d[2][0][3] = [];}, d => {d[2][0][3] = ['*','別語'];},
    d => {d[2][0][3] = ['別語'];}, d => {d[3][0][1] = ['別語'];},
    d => {d[3][0][2] = ['べつご'];}, d => {d[3][0][2] = [];},
    d => d[3][0][7].push('id'), d => d[3][0][7].push('derog'),
    d => d[3][0][6].push('dialect'), d => d[3][0][8].push('usually as a name'),
    d => {d[3][0][0]=['exp'];}, d => {d[3][0][10]=[];},
  ]) literal(altered(edit));
  const permitted = altered(d => {
    d[2][0][3]=[request.word];
    d[3][0][1]=[request.word];
    d[3][0][2]=[request.reading];
  });
  assert.deepEqual(keys(permitted),['visit','worship']);
});

test('only a full, unique alignment licenses surface sounds', () => {
  for (const [head,yomi,expected] of [
    ['学校','がっこう',['ガッ','コウ']], ['沸騰','ふっとう',['フッ','トウ']],
    ['運河','うんが',['ウン','ガ']], ['手紙','てがみ',['て','がみ']],
    ['切手','きって',['きっ','て']], ['食べ物','たべもの',['た','もの']],
    ['市場','いちば',['いち','ば']], ['市場','しじょう',['シ','ジョウ']],
    ['明かり','あかり',['あ']], ['一日','いちにち',['イチ','ニチ']],
    ['お食事','おしょくじ',['ショク','ジ']],
  ]) {
    const result = model(head,yomi);
    assert.deepEqual(sounds(result),expected,head);
    for (const {sound} of result.rows) assert.equal(yomi.slice(sound.start,sound.end),sound.text);
  }
  for (const [head,yomi] of [
    ['明日','あした'], ['今日','きょう'], ['大人','おとな'], ['七夕','たなばた'],
    ['一日','ついたち'], ['参拝','さん'], ['参拝','さんぱいよ'], ['学校','がっさ'],
    ['食べ物','たもの'], ['食べ物','くべもの'], ['市場','いちじょ'],
  ]) {
    const result = model(head,yomi,['visit','worship']);
    assert.equal(result.status,'opaque',head);
    silent(result);
  }
  const ambiguous = model('甲乙','あいう',['visit','worship'],{
    kanji:{甲:k([],['あ','あい']),乙:k([],['いう','う'])},
    meanings:c=>c === '甲' ? ['visit'] : ['worship'],
  });
  assert.equal(ambiguous.status,'opaque');
  silent(ambiguous);
  for (const records of [{参:kanji.参}, {...kanji,参:k(['サン'],['さん'])}]) {
    const partial = base({}, {kanji:records});
    assert.equal(partial.status,'opaque');
    assert.deepEqual(partial.selected,{seq:'1302570',k:0});
    silent(partial);
  }
});

test('offsets index the original UTF-16 source, never a deduplicated lesson array', () => {
  const result = model('食べ物','たべもの');
  assert.deepEqual(result.rows.map(r => [r.char,r.start,r.end,r.sound.start,r.sound.end]),
    [['食',0,1,0,1],['物',2,3,2,4]]);
  const repeat = model('字字','じじ',['letter']);
  assert.deepEqual(repeat.rows.map(r => [r.char,r.start,r.end]),[['字',0,1],['字',1,2]]);
  assert.deepEqual(keys(repeat),[null,null]);
  const rare = context({word:'𠮟\u{E0101}責𠮟',reading:'しっせき'},inputs);
  literal(rare);
  assert.deepEqual(rare.rows.map(r => [r.char,r.start,r.end]),[['𠮟\u{E0101}',0,4],['責',4,5],['𠮟',5,7]]);
  for (const r of rare.rows) assert.equal(rare.word.slice(r.start,r.end),r.char);
  literal(base({word:'参\u{E0100}拝'}));
  literal(base({word:'時々'}));
  literal(base({word:'参',kept:true}));
  literal(base({word:'参',span:{text:'参\u{E0100}',start:0,end:1}}));
  literal(base({word:'さんぱい'}));
  literal(context(null));
  const span = {text:'𠮟参拝へ',start:2,end:4};
  assert.deepEqual(keys(base({span})),['visit','worship']);
  for (const invalid of [
    {...span,start:1}, {...span,end:5}, {...span,start:'2'}, {...span,start:-2},
    {...span,end:8}, {...span,text:'𠮟参拝\u{E0100}'}, {...span,text:'𠮟參拝へ'},
  ]) literal(base({span:invalid}));
});

test('withhold misleading glossary fragments, stopwords, a missing list, ties and shared hits', () => {
  for (const gloss of ['revisit','non-visit','no worship','not to visit','visit (not a ritual)',
    'visit [worship]','after a visit','the visit','people who worship','go (visit)',
    'a (nested (visit))','worshipper','worshipped','go and come','going','visit?','worship visit']) {
    assert.deepEqual(keys(model('参拝','さんぱい',[gloss])),[null,null],gloss);
  }
  for (const meanings of [null,()=>null,()=>[],()=>{throw Error('pending');},
    c => c === '参' ? ['visit'] : undefined, () => ['visit','worship']]) {
    assert.deepEqual(keys(base({}, {meanings})),[null,null]);
  }
  assert.deepEqual(keys(altered(d => {d[3][0][10]=[['visit',null,'lit'],['worship','n',null]];})),[null,null]);
  assert.deepEqual(keys(model('参拝','さんぱい',['visit','not a visit'])),[null,null]);
  assert.deepEqual(keys(model('参拝','さんぱい',['pray to','adore','worship'])),[null,null]);
  assert.deepEqual(keys(model('参拝','さんぱい',['worshipping','adore'])),[null,'adore']);
  assert.deepEqual(keys(model('会場','かいじょう',['place meeting'])),[null,null]);
  assert.deepEqual(keys(model('会場','かいじょう',['meeting house'])),[null,null]);
});

test('companion words retain only their own spelling and reading', () => {
  const related = {参:['別語','参拝','参謀','参加'],拝:['拝見']};
  const dict = {別語:{r:'べつご'},参拝:{r:'さんぱい'},参謀:{r:'さんぼう',alt:'参拝'},
    参加:{r:'さんか',m:['participation']},拝見:{r:'はいけん'}};
  const data = {related,dict,meanings:null};
  const r = base({},data);
  assert.deepEqual(r.rows.map(row => row.also),[
    {word:'参加',reading:'さんか'}, {word:'拝見',reading:'はいけん'},
  ]);
  assert.equal(base({aliases:['参加']},data).rows[0].also,null);
  assert.equal(base({}, {...data,dict:{参加:{r:'さんか',head:'別語'}}}).rows[0].also,null);
  assert.equal(base({}, {...data,dict:Object.create(dict)}).rows[0].also,null);
  assert.equal(base({}, {...data,meanings:inputs.meanings}).rows[0].also,null);
  const unknown = model('明日','あした',['tomorrow'],{
    related:{明:['明かり']},dict:{明かり:{r:'あかり'}},
  });
  assert.equal(unknown.rows[0].sound,null);
  assert.deepEqual(unknown.rows[0].also,{word:'明かり',reading:'あかり'});
});

test('changing an entry, glyph or reading cannot reuse a previous result', () => {
  const first = base();
  const snapshot = structuredClone(first);
  first.rows[0].sound.label='changed';
  first.selected.k=7;
  first.rows[0].keyword.text='forged';
  assert.deepEqual(base(),snapshot);
  literal(base({word:'参加'}));
  literal(base({reading:'さんか'}));
  literal(base({seq:'2'}));
  assert.deepEqual(base(),snapshot);
});

test('actual pinned JMdict and KANJIDIC2 entry, lessons unchanged', () => {
  const load = file => JSON.parse(readFileSync(resolve(root,'data/share_alike',file+'.json'),'utf8'));
  const detail = load('dict-v2/01').entries.find(row => row[0] === request.seq);
  const db = load('kanji').kanji;
  const references = new Map(load('reference-extra').kanjiFacts.map(([c,list]) => [c,list]));
  const old = JSON.stringify([detail,db.参,db.拝]);
  assert.deepEqual(detail,source);
  assert.equal(db.参.m,'Nonplussed');
  const r = base({}, {details:[detail],kanji:db,meanings:ch=>references.get(ch)});
  assert.deepEqual(keys(r),['visit','worship']);
  assert.deepEqual(sounds(r),['サン','パイ']);
  assert.equal(JSON.stringify([detail,db.参,db.拝]),old);
});

test('a prefix of okurigana cannot borrow from the next position or vanish', () => {
  for (const [tail,after] of [['そぶ','ぶ'],['そぶ','い'],['そる','い'],['そべる','べる']]) {
    const r = model('甲そ乙','あそ'+after,['example'],{
      kanji:{甲:k([],['あ.'+tail]),乙:k([],[after])},
    });
    assert.equal(r.status,'opaque');
    assert.ok(r.selected);
    silent(r);
  }
  assert.equal(model('甲そぶ乙','あそぶい',['example'],{
    kanji:{甲:k([],['あ.そぶ']),乙:k([],['い'])},
  }).status, 'aligned');
});

test('withhold accidental English matches and notes that can change meaning', () => {
  for (const [lemma,gloss] of [
    ['state','station'], ['private','privation'], ['rate','ration'], ['breath','breathing'],
    ['singe','singing'], ['flee','fleing'], ['worship','worshippp ing'], ['join','joinning'],
    ['visit','visit (in name only)'], ['visit','visit (at a discount)'], ['visit','visit (to a shrine to object)'],
    ['turn','turn (to a different subject)'], ['join','join (at any rate)'],
  ]) {
    const r = model('参加','さんか',[gloss],{meanings:c=>c==='参'?[lemma]:['add']});
    assert.equal(r.status,'aligned');
    assert.deepEqual(keys(r),[null,null],gloss);
  }
  for (const [lemma,gloss] of [['begin','beginning'],['migrate','migration'],['develop','develop'],
    ['love','love (at a school)'], ['wait','wait (at the station)']]) {
    const r = model('甲乙','こうおつ',[gloss],{meanings:c=>c==='甲'?[lemma]:['other'],kanji:{甲:k(['コウ']),乙:k(['オツ'])}});
    assert.deepEqual(keys(r),[lemma,null],gloss);
  }
});
