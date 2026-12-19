/** node --test tools/test-calendar-readings.mjs. Pure synthetic, no corpus, network or model. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarAllowsWord, resolveCalendarReadings } from '../modules/calendar-readings.mjs';

const word = (s, extra = {}) => ({ s, b: s, r: '', c: true, p: '名詞', f: [{ t: s }], ...extra });
const split = s => [...s].map(ch => word(ch));
const packed = t => [t.s, t.b, t.r, t.c ? 1 : 0, t.p, t.f.map(x => x.r ? [x.t, x.r] : [x.t])];
const plan = text => resolveCalendarReadings(split(text), { text });
const signatures = result => result.spans.map(({ surface, reading }) => [surface, reading]);
function whole(surface, reading, kind) {
  for (const tokens of [[word(surface)], split(surface), split(surface).map(packed)]) {
    const result = resolveCalendarReadings(tokens, { text: surface });
    assert.equal(result.valid, true, surface);
    assert.deepEqual(signatures(result), [[surface, reading]], surface);
    assert.deepEqual(result.withheld, []);
    const [span] = result.spans;
    assert.equal(span.kind, kind, surface);
    assert.equal(span.start, 0);
    assert.equal(span.end, tokens.length);
    assert.ok(Object.isFrozen(span) && Object.isFrozen(result.byIndex));
    for (let i = 0; i < tokens.length; i++) {
      assert.strictEqual(result.byIndex[i], span, surface);
      assert.equal(calendarAllowsWord(result, i), false, surface);
    }
  }
}
function noGuess(text) {
  const out = plan(text);
  assert.deepEqual(out.spans, [], text);
  for (const span of out.withheld) {
    assert.ok(span.reason, text);
    assert.equal(span.reading, null, text);
    assert.equal(calendarAllowsWord(out, span.start), false, text);
  }
  return out;
}

test('one dated expression, untouched lexical neighbors and identical compact/article behavior', () => {
  const tokens = [word('提訴', { r: 'ていそ', f: [{ t: '提訴', r: 'ていそ' }] }), word('は'),
    word('2009'), word('年'), word('12'), word('月', { r: 'つき', f: [{ t: '月', r: 'つき' }] }),
    word('付', { p: '接尾辞', r: 'つけ', f: [{ t: '付', r: 'つけ' }] }), word('。')];
  for (const pool of [tokens, tokens.map(packed)]) {
    const original = JSON.stringify(pool), text = '提訴は2009年12月付。';
    const out = resolveCalendarReadings(pool, { text });
    assert.deepEqual(signatures(out), [['2009年12月付', 'にせんきゅうねんじゅうにがつづけ']]);
    assert.deepEqual([out.spans[0].start, out.spans[0].end], [2, 7]);
    assert.equal(calendarAllowsWord(out, 0), true);
    for (let i = 2; i < 7; i++) assert.equal(calendarAllowsWord(out, i), false);
    assert.equal(calendarAllowsWord(out, 7), true);
    assert.equal(calendarAllowsWord(out, -1), false);
    assert.equal(calendarAllowsWord(out, 8), false);
    assert.equal(JSON.stringify(pool), original);
    assert.deepEqual(resolveCalendarReadings(pool, { text }), out);
  }
  whole('２００９年１２月付', 'にせんきゅうねんじゅうにがつづけ', 'calendar-month');
  whole('年月日', 'ねんがっぴ', 'date-label');
  assert.deepEqual(signatures(plan('製造年月日は記載済み。')), [['年月日', 'ねんがっぴ']]);
});

test('month/day names come from independently fixed tables in calendar contexts', () => {
  const months = ['いちがつ', 'にがつ', 'さんがつ', 'しがつ', 'ごがつ', 'ろくがつ',
    'しちがつ', 'はちがつ', 'くがつ', 'じゅうがつ', 'じゅういちがつ', 'じゅうにがつ'];
  for (const [i, m] of months.entries()) whole(String(i + 1) + '月1日', m + 'ついたち', 'calendar-date');
  for (const [day, expected] of [[2, 'ふつか'], [3, 'みっか'], [4, 'よっか'], [5, 'いつか'], [6, 'むいか'],
    [7, 'なのか'], [8, 'ようか'], [9, 'ここのか'], [10, 'とおか'], [11, 'じゅういちにち'],
    [14, 'じゅうよっか'], [17, 'じゅうしちにち'], [19, 'じゅうくにち'], [20, 'はつか'],
    [24, 'にじゅうよっか'], [31, 'さんじゅういちにち']]) {
    whole('7月' + day + '日', 'しちがつ' + expected, 'calendar-date');
  }
  whole('９月２０日', 'くがつはつか', 'calendar-date');
  whole('2000年2月29日', 'にせんねんにがつにじゅうくにち', 'calendar-date');
  whole('4月1日付け', 'しがつついたちづけ', 'calendar-date');
  assert.deepEqual(signatures(plan('昨年4月、今年7月、来年9月。')),
    [['4月', 'しがつ'], ['7月', 'しちがつ'], ['9月', 'くがつ']]);
});

test('weekday compounds including their final 日, ordinary 日 and a matching abbreviated weekday', () => {
  for (const [s, r] of [['月曜日', 'げつようび'], ['火曜日', 'かようび'], ['水曜日', 'すいようび'],
    ['木曜日', 'もくようび'], ['金曜日', 'きんようび'], ['土曜日', 'どようび'], ['日曜日', 'にちようび'],
    ['日曜', 'にちよう'], ['金曜', 'きんよう']]) whole(s, r, 'weekday');
  assert.deepEqual(signatures(plan('第3月曜日と第1日曜')), [['月曜日', 'げつようび'], ['日曜', 'にちよう']]);
  assert.deepEqual(signatures(plan('2024年1月1日（月）')), [
    ['2024年1月1日', 'にせんにじゅうよねんいちがつついたち'], ['（月）', 'げつ'],
  ]);
  assert.equal(noGuess('2024年1月1日（火）').withheld[0].reason, 'weekday-conflicts-with-date');
  for (const text of ['月がきれいだ。', '日が沈む。', '（月）', '月面', '休日', '十分静かだ。', '一時停止']) {
    assert.equal(noGuess(text).withheld.length, 0, text);
  }
});

test('elapsed days, dates and legal durations do not contaminate each other', () => {
  for (const [s, r] of [['1日間', 'いちにちかん'], ['一日中', 'いちにちじゅう'], ['１日中', 'いちにちじゅう'],
    ['１０日間', 'とおかかん'], ['２０日間', 'はつかかん']]) whole(s, r, 'elapsed-days');
  for (const text of ['1日で終わる', '1日後', '1日前', '1日早く', '1日遅れた', '1日に渡って', '1日ごと']) {
    assert.deepEqual(signatures(plan(text)), [['1日', 'いちにち']], text);
  }
  assert.deepEqual(signatures(plan('２０日かかった。')), [['２０日', 'はつか']]);
  assert.deepEqual(signatures(plan('今月1日、来月20日。')), [['1日', 'ついたち'], ['20日', 'はつか']]);
  whole('3ヶ月', 'さんかげつ', 'elapsed-months');
  whole('１か月間', 'いっかげつかん', 'elapsed-months');
  const mixed = plan('2005年4月に再犯、懲役1年6月の実刑判決。');
  assert.deepEqual(signatures(mixed), [['2005年4月', 'にせんごねんしがつ']]);
  assert.deepEqual(mixed.withheld.map(item => item.surface), ['1年6月']);
  for (const text of ['1日', '1日です。', '1月間', '6月', '懲役2年6月', '四月一日', '一日千秋', '一日の長']) noGuess(text);
});

test('hour and minute allomorphs, clocks and explicit durations', () => {
  for (const [s, r] of [['0時', 'れいじ'], ['4時', 'よじ'], ['７時', 'しちじ'], ['9時', 'くじ'],
    ['14時', 'じゅうよじ'], ['17時', 'じゅうしちじ'], ['19時', 'じゅうくじ'],
    ['午後７時半', 'ごごしちじはん'], ['午前９時０４分', 'ごぜんくじよんぷん'],
    ['23時59分', 'にじゅうさんじごじゅうきゅうふん']]) whole(s, r, 'time');
  const mins = ['いっぷん', 'にふん', 'さんぷん', 'よんぷん', 'ごふん', 'ろっぷん', 'ななふん', 'はっぷん', 'きゅうふん', 'じゅっぷん'];
  for (const [i, r] of mins.entries()) whole('8時' + (i + 1) + '分', 'はちじ' + r, 'time');
  whole('1時間30分', 'いちじかんさんじゅっぷん', 'elapsed-hours');
  whole('２０分間', 'にじゅっぷんかん', 'elapsed-minutes');
  for (const text of ['4分遅らせていた。', '4分13秒', '4分以内']) {
    assert.deepEqual(signatures(plan(text)), [['4分', 'よんぷん']], text);
  }
  for (const text of ['60分の1', '20分の一', '打率2割4分', '4分', '五分五分', '37度23.9分']) noGuess(text);
});

test('invalid or unsupported fields are withheld without silently wrapping values', () => {
  for (const text of ['2023年2月29日', '1900年2月29日', '4月31日', '0月1日', '13月1日',
    '2月30日', '4月0日', '4月32日', '2024年12月付ける', '1.1日', '１．５月', '午前13時',
    '午後7時間', '24時', '25時10分', '1時60分', '午前9時80分', '2時間99分', '1時間半分']) {
    assert.ok(noGuess(text).withheld.length > 0, text);
  }
});

test('preserve source ruby, reviewed readings, sense evidence and lexical boundaries', () => {
  const m = word('9'), g = word('月', { r: 'がつ', f: [{ t: '月', r: 'がつ' }], rs: 'lexicon' });
  const sequence = [m, g, word('20日')];
  assert.deepEqual(signatures(resolveCalendarReadings(sequence)), [['9月20日', 'くがつはつか']]);
  for (const guard of [
    { rs: 'markup' }, { rs: 'other' }, { seq: '44' }, { sense: 0 }, { p: '動詞' }, { pos2: '固有名詞' },
    { r: 'つき' }, { f: [{ t: '別', r: 'がつ' }] }, { f: [{ t: '月', r: 'つき' }] },
  ]) {
    const result = resolveCalendarReadings([m, { ...g, ...guard }, word('20日')]);
    assert.equal(result.spans.length, 0);
    assert.equal(result.withheld[0].reading, null);
    assert.equal(calendarAllowsWord(result, 1), false);
  }
  assert.equal(resolveCalendarReadings(sequence, { rubySource: 'markup' }).spans.length, 0);
  const partial = resolveCalendarReadings([word('9月1日以降')]);
  assert.equal(partial.withheld[0].reason, 'not-a-token-boundary');
});

test('original text and paragraph boundaries prevent false adjacency', () => {
  const rows = [word('9'), word('月'), word('20'), word('日')];
  for (const opts of [{ breaks: [0, 1] }, { text: '9 月20日' }, { text: '9\n月20日' }]) {
    const result = resolveCalendarReadings(rows, opts);
    assert.equal(result.valid, true);
    assert.equal(result.spans.length, 0);
  }
  for (const opts of [{ text: '9月21日' }, { text: '9月20日x' }, { breaks: [0, 8] }, { breaks: [1.5] }]) {
    const result = resolveCalendarReadings(rows, opts);
    assert.equal(result.valid, false);
    assert.equal(calendarAllowsWord(result, 0), false);
  }
  assert.equal(resolveCalendarReadings([word('')]).valid, false);
  assert.equal(resolveCalendarReadings([]).valid, true);
});

test('V2 numeric ranges and a copula cannot manufacture a duration from the last number', () => {
  for (const text of ['4-5日であるが', '4〜5日で間に合う', '２、３日で足りる', '２、３時間', '１、２年',
    '7月20・21日', '1日ではない', '1日でも', '1日である', '1日で、次は7日']) {
    assert.equal(noGuess(text).withheld.length > 0, true, text);
  }
  const pair = resolveCalendarReadings([word('２、３', { r: 'にさん' }), word('時間')]);
  assert.equal(pair.withheld[0].reason, 'numeric-range');
  assert.deepEqual(pair.byIndex.map((_, i) => calendarAllowsWord(pair, i)), [false, false]);
  assert.deepEqual(signatures(plan('募集期間は5月14日～6月10日。')),
    [['5月14日', 'ごがつじゅうよっか'], ['6月10日', 'ろくがつとおか']]);
});

test('V2 read the year or fiscal unit without inferring an event date', () => {
  whole('1964年', 'せんきゅうひゃくろくじゅうよねん', 'year-number');
  whole('２００６年度', 'にせんろくねんど', 'fiscal-year');
  whole('4年間', 'よねんかん', 'elapsed-years');
  assert.deepEqual(signatures(plan('6年ごと、１０年が過ぎた。２０年経った。')),
    [['6年', 'ろくねん'], ['１０年', 'じゅうねん'], ['２０年', 'にじゅうねん']]);
  for (const text of ['1年', '６年度', '令和８年度', '令和８年８月17日', '昭和38年1月', '0年間',
    '第1年', '懲役1年6月', '禁錮2年6月']) noGuess(text);
});

test('V2 day number and the 1日 role stay distinct, even within one article', () => {
  assert.deepEqual(signatures(plan('水曜日13日には、20日から、23日明らかになった。')),
    [['水曜日', 'すいようび'], ['13日', 'じゅうさんにち'], ['20日', 'はつか'], ['23日', 'にじゅうさんにち']]);
  const twenty = plan('20日から始まる。');
  assert.equal(twenty.spans[0].kind, 'day-number');
  for (const text of ['1日', '1日、', '1日に', '1日を', '1日です', '1日である', '一日の長']) noGuess(text);
  for (const text of ['よい１日を。', '良い１日を！', '1日当たり4往復', '1日67往復', '1日３回必ず服用']) {
    assert.deepEqual(plan(text).spans.map(span => span.reading), ['いちにち'], text);
  }
  assert.deepEqual(signatures(plan('1日UTC午後5時51分')),
    [['1日', 'ついたち'], ['午後5時51分', 'ごごごじごじゅういっぷん']]);
});

test('V2 explicit month periods and date-stamped announcements give local evidence', () => {
  assert.deepEqual(signatures(plan('今年1月中旬、5月下旬と6月上旬。')),
    [['1月', 'いちがつ'], ['5月', 'ごがつ'], ['6月', 'ろくがつ']]);
  assert.deepEqual(signatures(plan('2026年４月23日付け報道発表')),
    [['2026年４月23日付け', 'にせんにじゅうろくねんしがつにじゅうさんにちづけ']]);
  for (const text of ['12月', '1月間', '2024年4月付け加える', '懲役2年6月', '１２月齢']) noGuess(text);
});

test('V2 regular reviewed day endings and minute constraints survive, contradictory readings do not', () => {
  const known = (s, r) => word(s, { p: '接尾辞', r, rs: 'lexicon', f: [{ t: s, r }] });
  const rows = [word('11'), word('月'), word('15'), known('日', 'にち')];
  assert.deepEqual(signatures(resolveCalendarReadings(rows)), [['11月15日', 'じゅういちがつじゅうごにち']]);
  const invalid = [word('11'), word('月'), word('20'), known('日', 'にち')];
  assert.equal(resolveCalendarReadings(invalid).withheld[0].reason, 'conflicting-reviewed-reading');
  const native = [word('11'), word('月'), word('20'), known('日', 'か')];
  assert.equal(resolveCalendarReadings(native).spans.length, 0);
  const minute = [word('制作時間'), word('60'), known('分', 'ぷん'), word('の'), word('間'), word('に')];
  assert.deepEqual(signatures(resolveCalendarReadings(minute)), [['60分', 'ろくじゅっぷん']]);
  const wrong = [...minute]; wrong[2] = known('分', 'ぶん');
  assert.equal(resolveCalendarReadings(wrong).spans.length, 0);
  assert.deepEqual(signatures(plan('１５分過ぎた。もう５分待とう。4分程度。2分早かった。')),
    [['１５分', 'じゅうごふん'], ['５分', 'ごふん'], ['4分', 'よんぷん'], ['2分', 'にふん']]);
  for (const text of ['60分の１', '８分の利益', '2割4分', '37度23.9分']) noGuess(text);
});

test('V2 no spurious lexical suppression for longer independent nouns', () => {
  for (const [number, noun] of [['17', '分野'], ['1', '時限'], ['50', '月齢'], ['2', '日程']]) {
    for (const tokens of [[word(number), word(noun)], [word(number), word(noun)].map(packed)]) {
      const out = resolveCalendarReadings(tokens);
      assert.deepEqual(out.spans, []);
      assert.deepEqual(out.withheld, []);
      assert.equal(calendarAllowsWord(out, 1), true, noun);
    }
  }
});

test('V3 restores neutral days before で without classifying a first-of-month copula as elapsed', () => {
  for (const [s, value] of [['14日であり', 'じゅうよっか'], ['7日で、', 'なのか'],
    ['１７日である', 'じゅうしちにち'], ['４日で、', 'よっか'], ['20日でも', 'はつか']]) {
    const out = plan(s);
    assert.deepEqual(out.spans.map(x => [x.kind, x.reading]), [['day-number', value]], s);
  }
  for (const s of ['1日であり', '1日で、', '1日でも', '１日です', '２、３日であり', '1日午後17時']) noGuess(s);
  assert.deepEqual(signatures(plan('14日3時、7日深夜。')), [
    ['14日', 'じゅうよっか'], ['3時', 'さんじ'], ['7日', 'なのか'],
  ]);
  assert.deepEqual(signatures(plan('1日3時間')), [['3時間', 'さんじかん']]);
  assert.deepEqual(signatures(plan('1日3時')), [['3時', 'さんじ']]);
});

test('V3 reads transparent year periods, holds a grade, and preserves neighboring nouns and authority', () => {
  whole('１９５０年代', 'せんきゅうひゃくごじゅうねんだい', 'year-period');
  whole('70年代', 'ななじゅうねんだい', 'year-period');
  whole('2026年内', 'にせんにじゅうろくねんない', 'year-period');
  whole('2年内', 'にねんない', 'year-period');
  whole('１年中', 'いちねんじゅう', 'year-period');
  for (const [n, unit, tail, expected] of [
    ['１', '年中', 'テニス', 'いちねんじゅう'], ['1', '年中', '海水浴', 'いちねんじゅう'],
    ['1970', '年代', 'の', 'せんきゅうひゃくななじゅうねんだい'], ['2008', '年内', 'に', 'にせんはちねんない'],
  ]) {
    const rows = [word(n), word(unit), word(tail)];
    for (const tokens of [rows, rows.map(packed)]) {
      const out = resolveCalendarReadings(tokens);
      assert.deepEqual(signatures(out), [[n + unit, expected]]);
      assert.deepEqual(out.byIndex.map((_, i) => calendarAllowsWord(out, i)), [false, false, true]);
    }
  }
  const grade = resolveCalendarReadings([word('１０', { r: 'てん' }), word('年級'), word('に')]);
  assert.deepEqual(grade.spans, []);
  assert.equal(grade.withheld[0].reason, 'ambiguous-year-compound');
  assert.deepEqual(grade.byIndex.map((_, i) => calendarAllowsWord(grade, i)), [false, false, true]);
  const reviewed = resolveCalendarReadings([word('１'), word('年中', {
    rs: 'lexicon', r: 'ねんちゅう', f: [{ t: '年中', r: 'ねんちゅう' }],
  })]);
  assert.equal(reviewed.withheld[0].reason, 'conflicting-reviewed-reading');
  const next = resolveCalendarReadings([word('2024'), word('年'), word('中部'), word('地方')]);
  assert.deepEqual(signatures(next), [['2024年', 'にせんにじゅうよねん']]);
  assert.equal(calendarAllowsWord(next, 2), true);
  for (const s of ['令和1年中', '第1年内', '20年級', '1年代', '2010～2020年代']) noGuess(s);
});

test('V3 evidence applies at the exact token cut, including per-day counts and intervals', () => {
  for (const s of ['15分', '２０分']) {
    const out = resolveCalendarReadings([word(s.slice(0, -1)), word('分'), word('間隔'), word('で')]);
    assert.deepEqual(signatures(out), [[s, s === '15分' ? 'じゅうごふん' : 'にじゅっぷん']]);
    assert.equal(calendarAllowsWord(out, 2), true);
  }
  const fused = [word('１'), word('日当たり', { r: 'ひあたり' }), word('の'), word('乗車人員')];
  for (const tokens of [fused, fused.map(packed)]) {
    const out = resolveCalendarReadings(tokens);
    assert.deepEqual(signatures(out), [['１日当たり', 'いちにちあたり']]);
    assert.deepEqual(out.byIndex.map((_, i) => calendarAllowsWord(out, i)), [false, false, true, true]);
  }
  const sun = resolveCalendarReadings([word('日当たり'), word('の'), word('良い')]);
  assert.deepEqual(sun.spans, []);
  assert.equal(calendarAllowsWord(sun, 0), true);
  assert.deepEqual(signatures(plan('今日一日は休む。３日以内。一日目だった。')),
    [['一日', 'いちにち'], ['３日', 'みっか'], ['一日目', 'いちにちめ']]);
  assert.deepEqual(signatures(plan('一日目だった。')), [['一日目', 'いちにちめ']]);
  assert.deepEqual(signatures(plan('10月2日付紙面、4月1日付け読売新聞。')),
    [['10月2日付', 'じゅうがつふつかづけ'], ['4月1日付け', 'しがつついたちづけ']]);
  for (const s of ['1月1日付ける', '1月1日付け加える新聞', '1日目的地', '一日の長']) noGuess(s);
});

test('V3 unresolved bounded-day overlap is not permission to credit a tokenizer fragment', () => {
  const rows = [word('1'), word('日肝', { r: 'にちかん' }), word('機能'), word('不全')];
  for (const tokens of [rows, rows.map(packed)]) {
    const out = resolveCalendarReadings(tokens);
    assert.deepEqual(out.spans, []);
    assert.equal(out.withheld[0].reason, 'overlapping-day-noun');
    assert.deepEqual(out.byIndex.map((_, i) => calendarAllowsWord(out, i)), [false, false, true, true]);
  }
  for (const tokens of [[word('2025'), word('日本'), word('国際')], [word('2'), word('日程'), word('の')],
    [word('2'), word('日程', { seq: '123' }), word('変更')]]) {
    assert.equal(calendarAllowsWord(resolveCalendarReadings(tokens), 1), true);
  }
});

test('V4 reads a year plus an overlapping period without assigning 年上, 年初 or 年並 an unrelated gloss', () => {
  for (const [segments, expected] of [
    [['2008', '年上', '半期'], 'にせんはちねんかみはんき'],
    [['２００８', '年下', '半期'], 'にせんはちねんしもはんき'],
    [['1959', '年初', '場所'], 'せんきゅうひゃくごじゅうきゅうねんはつばしょ'],
    [['2006', '年並'], 'にせんろくねんなみ'],
    [['2006', '年並', 'み'], 'にせんろくねんなみ'],
    [['2008', '年', '上', '半期'], 'にせんはちねんかみはんき'],
  ]) {
    const raw = segments.join(''), rows = segments.map(s => word(s));
    whole(raw, expected, 'year-period');
    for (const tokens of [rows, rows.map(packed)]) {
      const text = raw + 'の', withParticle = [...tokens, word('の')];
      const before = JSON.stringify(withParticle);
      const out = resolveCalendarReadings(withParticle, { text });
      assert.deepEqual(signatures(out), [[raw, expected]], text);
      assert.ok(tokens.every((_, i) => !calendarAllowsWord(out, i)));
      assert.equal(calendarAllowsWord(out, tokens.length), true);
      assert.equal(JSON.stringify(withParticle), before);
    }
  }
});

test('V4 keep complete independent words and preserve source authority over a partial overlap', () => {
  for (const unit of ['上半期', '下半期', '初場所', '並木道']) {
    const rows = [word('2008'), word('年'), word(unit)];
    const out = resolveCalendarReadings(rows);
    assert.deepEqual(signatures(out), [['2008年', 'にせんはちねん']], unit);
    assert.equal(calendarAllowsWord(out, 2), true);
  }
  for (const unit of ['年上', '年初', '年並', '年下']) {
    const out = resolveCalendarReadings([word(unit), word('の'), word('人')]);
    assert.deepEqual(out.spans, []);
    assert.equal(calendarAllowsWord(out, 0), true);
  }
  const reviewed = [word('2008'), word('年上', { rs: 'lexicon', r: 'としうえ',
    f: [{ t: '年上', r: 'としうえ' }] }), word('半期')];
  assert.equal(resolveCalendarReadings(reviewed).withheld[0].reason, 'conflicting-reviewed-reading');
  const hidden = [word('2008'), word('年上'), word('半期決算')];
  assert.equal(resolveCalendarReadings(hidden).withheld[0].reason, 'not-a-token-boundary');
  const unknown = [word('2008'), word('年上'), word('昇率')];
  assert.equal(resolveCalendarReadings(unknown).withheld[0].reason, 'overlapping-year-noun');
  const era = [word('平成'), word('20'), word('年上'), word('半期')];
  assert.equal(resolveCalendarReadings(era).withheld[0].reason, 'unsupported-year-role');
  assert.deepEqual(resolveCalendarReadings(hidden, { breaks: [2] }).spans, []);
});

test('V4 distinguish fiscal 表彰, calendar 前後 and an explicitly dated 中間期 from lexical or duration cues', () => {
  assert.deepEqual(signatures(plan('2006年度表彰式、2006年9月中間期、9月15日前後。')), [
    ['2006年度', 'にせんろくねんど'], ['2006年9月', 'にせんろくねんくがつ'],
    ['9月15日', 'くがつじゅうごにち'],
  ]);
  for (const s of ['2006年表', '2006年収', '2006年金', '9月中間期', '9月前後', '1年6月前後']) noGuess(s);
});

test('V4 honor the weekday before a joined morning, leave bilateral 日朝 compounds independent', () => {
  const rows = [word('日曜'), word('日朝', { r: 'にっちょう' }), word('に')];
  for (const tokens of [rows, rows.map(packed)]) {
    const out = resolveCalendarReadings(tokens);
    assert.deepEqual(signatures(out), [['日曜日朝', 'にちようびあさ']]);
    assert.equal(out.spans[0].kind, 'weekday-period');
    assert.deepEqual(out.byIndex.map((_, i) => calendarAllowsWord(out, i)), [false, false, true]);
  }
  const talks = resolveCalendarReadings([word('日朝'), word('会談')]);
  assert.deepEqual(talks.spans, []);
  assert.equal(calendarAllowsWord(talks, 0), true);
  const overlap = resolveCalendarReadings([word('金曜'), word('日朝'), word('会談')]);
  assert.equal(overlap.withheld[0].reason, 'not-a-token-boundary');
  const cut = resolveCalendarReadings([word('金曜'), word('日'), word('朝'), word('に')]);
  assert.deepEqual(signatures(cut), [['金曜日', 'きんようび']]);
  assert.equal(calendarAllowsWord(cut, 2), true);
});

test('V5 selected written time frames use the existing clock and duration sounds', () => {
  whole('七時五十分', 'しちじごじゅっぷん', 'time');
  whole('九時', 'くじ', 'time');
  whole('七時半', 'しちじはん', 'time');
  whole('午後一時', 'ごごいちじ', 'time');
  whole('午前九時四分', 'ごぜんくじよんぷん', 'time');
  whole('三分間', 'さんぷんかん', 'elapsed-minutes');
  whole('一時間', 'いちじかん', 'elapsed-hours');
  whole('一ヶ月', 'いっかげつ', 'elapsed-months');
  whole('二日間', 'ふつかかん', 'elapsed-days');
  assert.deepEqual(signatures(plan('三十分以内に、四日目結果、七日目・四試合。')), [
    ['三十分', 'さんじゅっぷん'], ['四日目', 'よっかめ'], ['七日目', 'なのかめ'],
  ]);
  assert.deepEqual(signatures(plan('家賃はひと月いくらですか。')), [['ひと月', 'ひとつき']]);
  for (const text of ['午後十三時', '七時六十分', '午前九時間', '一時的', '一時停止', '一時期',
    '一時代', '一時間割', '三時限', '二、三分間', '二三十分', '一分野']) noGuess(text);
});

test('V5 positional years and complete dates keep the written surface', () => {
  whole('二〇二六年八月十二日', 'にせんにじゅうろくねんはちがつじゅうににち', 'calendar-date');
  whole('三月十四日', 'さんがつじゅうよっか', 'calendar-date');
  whole('七二〇年', 'ななひゃくにじゅうねん', 'written-year');
  assert.deepEqual(signatures(plan('西暦七一二年とされる。')), [['七一二年', 'ななひゃくじゅうにねん']]);
  for (const text of ['二〇二三年二月二十九日', '二月三十日', '四月一日', '四月一日さん', '三月三日町',
    '二年六月', '懲役二年六月', '一二三年生', '四年生', '万年筆']) noGuess(text);
});

test('V5 leave lexical wholes, names and fractions outside the productive counter rule', () => {
  for (const s of ['二日酔い', '三日月', '三日坊主', '五月蠅い', '五分五分', '五分と五分', '一時',
    '十分', '十分に待つ', '十二分に', '十分間に合います', '十分間に合った', '不十分',
    '一分だけ', '三分の一', '四分の三', '百分率', '何十分', '数十分後', '七日町']) {
    for (const rows of [[word(s)], split(s)]) {
      const out = resolveCalendarReadings(rows, { text: s });
      assert.deepEqual(out.spans, [], s);
      assert.deepEqual(out.withheld, [], s);
      assert.ok(rows.every((_, i) => calendarAllowsWord(out, i)), s);
    }
  }
});

test('V5 proposed reading cannot override an explicit source, split a token or bridge a break', () => {
  const rows = [word('七', { r: 'なな' }), word('時', { r: 'じ' }), word('五十'), word('分')];
  const before = JSON.stringify(rows);
  assert.deepEqual(signatures(resolveCalendarReadings(rows)), [['七時五十分', 'しちじごじゅっぷん']]);
  assert.equal(JSON.stringify(rows), before);
  for (const guard of [{ rs: 'markup' }, { rs: 'lexicon' }, { sense: 0 }, { seq: '123' }]) {
    const guarded = [{ ...rows[0], ...guard }, ...rows.slice(1)];
    assert.deepEqual(resolveCalendarReadings(guarded).spans, []);
  }
  assert.deepEqual(resolveCalendarReadings(rows, { rubySource: 'markup' }).spans, []);
  const joined = resolveCalendarReadings([word('七時五十分です')]);
  assert.deepEqual(joined.spans, []);
  assert.equal(calendarAllowsWord(joined, 0), true);
  assert.deepEqual(resolveCalendarReadings(rows, { breaks: [1] }).spans, []);
  assert.deepEqual(resolveCalendarReadings(rows, { text: '七 時五十分' }).spans, []);
});

// V6. There are three distinct outcomes for an aligned input. Check
// every token, including uncovered neighbors, independently of byIndex.
function checkDecision(rows, expected, options = {}) {
  const text = rows.map(t => Array.isArray(t) ? t[0] : t.s).join('');
  const before = JSON.stringify(rows);
  const out = resolveCalendarReadings(rows, { text, ...options });
  assert.equal(out.valid, true, text);
  assert.equal(out.reason, null, text);
  const proved = [], withheld = [], expectedMap = new Array(rows.length).fill(null);
  for (const spec of expected) {
    const { start = 0, end = rows.length, surface, kind, reading = null, reason = null } = spec;
    assert.ok(start >= 0 && start < end && end <= rows.length, text);
    assert.equal(reason === null, typeof reading === 'string', text);
    const span = { start, end, surface, kind, reading, reason, status: reason ? 'withheld' : 'proved' };
    (reason ? withheld : proved).push(span);
    expectedMap.fill(span, start, end);
  }
  assert.deepEqual(out.spans, proved, text);
  assert.deepEqual(out.withheld, withheld, text);
  assert.deepEqual(out.byIndex, expectedMap, text);
  rows.forEach((_, i) => {
    assert.equal(calendarAllowsWord(out, i), expectedMap[i] === null, text + ' @' + i);
  });
  for (const span of [...out.spans, ...out.withheld]) {
    for (let i = span.start; i < span.end; i++) assert.strictEqual(out.byIndex[i], span, text);
  }
  assert.equal(JSON.stringify(rows), before, text);
}

// Exhaustive partitions of short forms. For longer dates include fused,
// every single cut, every field boundary together and every character.
function checkCuts(surface, expected, options = {}) {
  const chars = [...surface];
  const boundaries = chars.length - 1;
  const all = (1 << boundaries) - 1;
  const masks = new Set([0, all]);
  if (chars.length <= 7) {
    for (let m = 1; m < all; m++) masks.add(m);
  } else {
    let fields = 0;
    for (let i = 0; i < boundaries; i++) {
      masks.add(1 << i);
      if (/[年月日]/u.test(chars[i]) || /[年月日]/u.test(chars[i + 1])) fields |= 1 << i;
    }
    masks.add(fields);
  }
  for (const mask of masks) {
    const rows = [];
    let start = 0;
    for (let i = 0; i < chars.length; i++) {
      if (i === boundaries || (mask & (1 << i))) {
        rows.push(word(chars.slice(start, i + 1).join('')));
        start = i + 1;
      }
    }
    const specs = expected ? [{ surface, ...expected }] : [];
    checkDecision(rows, specs, options);
    checkDecision(rows.map(packed), specs, options);
  }
}

test('V6 a numbered class is never a clock or a date anchor, across cuts', () => {
  for (const s of ['1時限', '１時限目', '12時限', '第１時限', '三時限', '午前1時限', '１時間割',
    '一時間割', '1時期', '三時代', '17分野', '５０月齢', '2日程']) checkCuts(s, null);
  checkDecision(split('1日午後1時限'), [
    { surface: '1日', end: 2, kind: 'uncertain', reason: 'ambiguous-day-role' },
  ]);
  for (const [s, reading, kind] of [
    ['1時', 'いちじ', 'time'], ['１時半', 'いちじはん', 'time'],
    ['1時20分', 'いちじにじゅっぷん', 'time'], ['三時', 'さんじ', 'time'],
    ['午後一時', 'ごごいちじ', 'time'], ['１時間', 'いちじかん', 'elapsed-hours'],
  ]) checkCuts(s, { kind, reading });
  checkDecision(split('1日午後1時'), [
    { surface: '1日', end: 2, kind: 'calendar-day', reading: 'ついたち' },
    { surface: '午後1時', start: 2, kind: 'time', reading: 'ごごいちじ' },
  ]);
  checkDecision(split('2日程度'), [
    { surface: '2日', end: 2, kind: 'uncertain', reason: 'ambiguous-day-role' },
  ]);
});

test('V6 impossible written dates withhold every original token, including the end 一日', () => {
  const bad = { kind: 'uncertain', reason: 'invalid-calendar-field' };
  for (const s of ['二〇二三年二月二十九日', '2023年2月29日', '二月三十日', '2月30日',
    '四月三十一日', '４月３１日', '十三月一日', '〇月一日', '二月〇日', '一九〇〇年二月二十九日'])
    checkCuts(s, bad);
  for (const s of ['二〇二四年一月一日（火）', '2024年1月1日（火）',
    '二〇二四年十二月三十一日（水曜日）'])
    checkCuts(s, { kind: 'uncertain', reason: 'weekday-conflicts-with-date' });
  for (const s of ['七時六十分', '午後十三時', '午前九時間'])
    checkCuts(s, { kind: 'uncertain', reason: 'invalid-or-ambiguous-time' });
  checkCuts('二〇〇〇年二月二十九日', { kind: 'calendar-date', reading: 'にせんねんにがつにじゅうくにち' });
  checkCuts('二〇二四年四月一日', { kind: 'calendar-date', reading: 'にせんにじゅうよねんしがつついたち' });
  checkDecision([word('二〇二四年'), word('一月'), word('一日'), word('（月）')], [
    { surface: '二〇二四年一月一日', end: 3, kind: 'calendar-date', reading: 'にせんにじゅうよねんいちがつついたち' },
    { surface: '（月）', start: 3, kind: 'weekday-abbreviation', reading: 'げつ' },
  ]);
});

test('V6 name exclusions survive all splits without hiding another expression', () => {
  for (const s of ['四月一日', '四月一日さん', '四月一日氏', '四月一日様', '三月三日町', '七日町',
    '一日千秋', '一日の長', '三日月', '二日酔い', '五月蠅い', '五分五分', '一時停止', '十分間に合う'])
    checkCuts(s, null);
  const name = word('四月一日', { rs: 'lexicon', p2: '固有名詞', r: 'わたぬき',
    f: [{ t: '四月一日', r: 'わたぬき' }] });
  checkDecision([name, word('さん')], [], { rubySource: 'markup' });
  const rows = ['四月', '一日', 'さん', 'は', '１時', '限', 'に', '四月', '三十', '一日', '、', '午後', '７時', '。'].map(s => word(s));
  for (const tokens of [rows, rows.map(packed)]) checkDecision(tokens, [
    { surface: '四月三十一日', start: 7, end: 10, kind: 'uncertain', reason: 'invalid-calendar-field' },
    { surface: '午後７時', start: 11, end: 13, kind: 'time', reading: 'ごごしちじ' },
  ]);
});

test('V6 reviewed counter conflicts cover exactly the disputed expression', () => {
  const reviewed = (s, r) => word(s, { p: '接尾辞', r, rs: 'lexicon', f: [{ t: s, r }] });
  for (const r of ['か', 'にち']) {
    for (const prefix of [['11', '月', '20'], ['11月', '20'], ['11月20'], ['1', '1', '月', '2', '0']]) {
      checkDecision([...prefix.map(s => word(s)), reviewed('日', r)], [
        { surface: '11月20日', kind: 'calendar-date', reason: 'conflicting-reviewed-reading' },
      ]);
    }
  }
  checkDecision([word('11月'), word('15'), reviewed('日', 'にち')], [
    { surface: '11月15日', kind: 'calendar-date', reading: 'じゅういちがつじゅうごにち' },
  ]);
  for (const r of ['ぶん', 'ぷん']) {
    for (const digits of [['60'], ['6', '0']]) {
      const rows = [word('制作時間'), ...digits.map(s => word(s)), reviewed('分', r), word('の'), word('間'), word('に')];
      checkDecision(rows, [{ surface: '60分', start: 1, end: 2 + digits.length, kind: 'elapsed-minutes',
        ...(r === 'ぶん' ? { reason: 'conflicting-reviewed-reading' } : { reading: 'ろくじゅっぷん' }) }]);
    }
  }
});

test('V6 explicit authorities withhold the aligned written expression, even at an inner cut', () => {
  const surface = '七時五十分', kind = 'time', reading = 'しちじごじゅっぷん';
  const rows = [word('七', { r: 'なな' }), word('時', { r: 'じ' }), word('五十'), word('分')];
  checkDecision(rows, [{ surface, kind, reading }]);
  for (const [guard, reason] of [
    [{ rs: 'markup' }, 'preserve-reviewed-source'], [{ seq: '123' }, 'preserve-reviewed-source'],
    [{ sense: 0 }, 'preserve-reviewed-source'], [{ rs: 'lexicon' }, 'conflicting-reviewed-reading'],
    [{ rs: 'segment' }, 'conflicting-reviewed-reading'], [{ rs: 'other' }, 'preserve-other-authority'],
  ]) {
    for (let i = 0; i < rows.length; i++) {
      const guarded = rows.map((t, j) => i === j ? { ...t, ...guard } : t);
      checkDecision(guarded, [{ surface, kind, reason }]);
    }
  }
  checkCuts(surface, { kind, reason: 'preserve-source-ruby' }, { rubySource: 'markup' });
  checkCuts('三月十四日', { kind: 'calendar-date', reason: 'preserve-source-ruby' }, { rubySource: 'markup' });
  const intact = word(surface, { r: reading, rs: 'lexicon', f: [{ t: surface, r: reading }] });
  checkDecision([intact], [{ surface, kind, reading }]);
  checkDecision([{ ...intact, f: [{ t: surface, r: 'ななじごじゅっぷん' }] }],
    [{ surface, kind, reason: 'conflicting-reviewed-ruby' }]);
  checkDecision([word('七時五十分です')], []);
  checkDecision([word('七時'), word('五十分です')],
    [{ surface: '七時五十分です', kind, reason: 'not-a-token-boundary' }]);
});
