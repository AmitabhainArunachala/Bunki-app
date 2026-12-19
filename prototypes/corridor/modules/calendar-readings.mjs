/**
 * Contextual readings over a fixed, public token stream. No token writes,
 * dates inferred from today's clock, card decisions, I/O or dictionary calls.
 *
 * resolveCalendarReadings(tokens, {text?, breaks?, rubySource?}) accepts
 * article objects or packed [s,b,r,c,p,f] rows. Offsets are original token
 * indexes [start,end). Pass paragraph starts as breaks and original text when
 * available. Without text, adjacent tokens must mean adjacent printed text.
 * byIndex maps every covered index to the same immutable span. Only spans in
 * .spans have a derived whole reading. .withheld has structural candidates
 * whose readings must not be guessed. A reading is a display aid, never an
 * independent lexical sense, an audio authorization or a graded answer key.
 */
const digitWidth = s => s.replace(/[０-９]/gu, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
const one = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
const monthNames = ['', 'いち', 'に', 'さん', 'し', 'ご', 'ろく', 'しち', 'はち', 'く',
  'じゅう', 'じゅういち', 'じゅうに'];
const dateNames = { 1: 'ついたち', 2: 'ふつか', 3: 'みっか', 4: 'よっか', 5: 'いつか',
  6: 'むいか', 7: 'なのか', 8: 'ようか', 9: 'ここのか', 10: 'とおか',
  14: 'じゅうよっか', 20: 'はつか', 24: 'にじゅうよっか' };
const weekdayNames = { 日: 'にち', 月: 'げつ', 火: 'か', 水: 'すい', 木: 'もく', 金: 'きん', 土: 'ど' };
const minutes = ['れいふん', 'いっぷん', 'にふん', 'さんぷん', 'よんぷん',
  'ごふん', 'ろっぷん', 'ななふん', 'はっぷん', 'きゅうふん'];
const ten = n => n < 10 ? '' : (n < 20 ? '' : one[Math.floor(n / 10)]) + 'じゅう';
const minuteReading = n => !n || n % 10 ? ten(n) + minutes[n % 10] : ten(n).slice(0, -1) + 'っぷん';
const hourReading = n => !n ? 'れいじ' :
  ten(n) + ({ 4: 'よ', 7: 'しち', 9: 'く' }[n % 10] ?? one[n % 10]) + 'じ';
const dayReading = n => dateNames[n] || ten(n) + ({ 7: 'しち', 9: 'く' }[n % 10] ?? one[n % 10]) + 'にち';
function yearReading(n) {
  const k = Math.floor(n / 1000), h = Math.floor(n / 100) % 10;
  const thousands = !k ? '' : ({ 1: 'せん', 3: 'さんぜん', 8: 'はっせん' })[k] || one[k] + 'せん';
  const hundreds = !h ? '' : ({ 1: 'ひゃく', 3: 'さんびゃく', 6: 'ろっぴゃく', 8: 'はっぴゃく' })[h] || one[h] + 'ひゃく';
  return thousands + hundreds + ten(n % 100) + (n % 10 === 4 ? 'よ' : one[n % 10]);
}

function lastDay(year, month) {
  const leap = !year || (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0));
  return [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month] || 0;
}
function validWeekday(year, month, day, name) {
  // Gregorian civil years only. Monday/Sunday never depend on host time zone.
  const y = month < 3 ? year - 1 : year;
  const t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  const index = (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + t[month - 1] + day) % 7;
  return name === '日月火水木金土'[index];
}

// A lexical exclusion is a scan boundary only. Leave every token free
// for independent lexical evidence and do not reinterpret a suffix.
const lexical = surface => ({ surface, lexical: true });
const decline = (surface, reason) => ({ surface, reading: null, reason, kind: 'uncertain' });
const accept = (kind, pieces) => ({
  surface: pieces.map(part => part[0]).join(''),
  reading: pieces.map(part => part[1]).join(''), kind, pieces,
});
const weekdayAhead = tail => /^(?:（([日月火水木金土])(?:曜(?:日)?)?）|\(([日月火水木金土])(?:曜(?:日)?)?\)|([日月火水木金土])曜(?:日)?)/u.exec(tail);
const dateEnding = tail => !tail || /^(?:[。、，．！？!?「」）)\sのではをにとがも]|より|報道発表|通知|公示|告示|発表|発行|朝刊|夕刊|記事|紙面|『?[\p{Script=Han}々]{0,6}新聞)/u.test(tail);
const monthContext = left => /(?:今年|昨年|去年|来年|一昨年|再来年|本年|同年|毎年|翌年|前年|当年)$/u.test(left);
const dayContext = left => /(?:今月|先月|来月|同月|翌月|当月|[日月火水木金土]曜日)$/u.test(left);
const numericContinuation = left => /(?:[0-9.,．，:：/／＋+－−%％第割厘〇一二三四五六七八九十百千万億兆]|[A-Za-zＡ-Ｚａ-ｚ])$/u.test(left);
const rangePrefix = left => /[0-9][-－―‐‑–—~～〜・、]$/u.test(left);
const short = digits => digits.length <= 2 && Number(digits) > 0;
const namedDate = /^(?:([0-9]+)年)?([0-9]+)月(?:([0-9]+)日)?(付け?|間|曜日?)?/u;
const numberedDay = /^([0-9]+|一)日(間(?!隔)|中|目(?=$|[のにではもがをだ、。]|から|まで)|付け?)?/u;
const clock = /^(午前|午後)?([0-9]+)時(間)?(?:([0-9]+)分|(半))?/u;
const minute = /^([0-9]+)分(間(?!隔))?/u;

function dayParts(digits, day) {
  const whole = dayReading(day);
  // にち in 13日 and 15日 is an independently attested ending. Preserve
  // source proof of it. Never ascribe a separate か to a native count.
  return dateNames[day] ? [[digits + '日', whole]] : [[digits, whole.slice(0, -2)], ['日', 'にち']];
}

function yearCandidate(m, left, right) {
  const [surface, digits, qualifier] = m, tail = right.slice(surface.length), n = Number(digits);
  if (numericContinuation(left) || rangePrefix(left) || !/^[1-9][0-9]{0,3}$/u.test(digits) ||
      /(?:令和|平成|昭和|大正|明治|元号|紀元前|懲役|刑期|禁錮|禁固|拘禁刑)$/u.test(left))
    return decline(surface, 'unsupported-year-role');
  const elapsed = qualifier === '間' || (!qualifier && /^(?:ごと|おき|ぶり|が(?:経|た|過ぎ)|経っ|たった|を経て|前(?!半)|後(?!半))/u.test(tail));
  // 1964年 does not require an event-date guess. In contrast 4年 or 6年
  // could be a school level, an abbreviated date, or part of a name.
  if (digits.length < 4 && !elapsed) return decline(surface, 'unanchored-year');
  // 表 after 年 can be the second half of 年表. 表 after 年度 cannot.
  if (/^[0-9]+(?:月|日)/u.test(tail) || (!qualifier && /^(?:金|齢|収|表|賀)/u.test(tail)))
    return decline(surface, 'ambiguous-year-ending');
  const parts = [[digits, yearReading(n)], ['年', 'ねん']];
  if (qualifier) parts.push([qualifier, qualifier === '間' ? 'かん' : 'ど']);
  return accept(qualifier === '度' ? 'fiscal-year' : elapsed ? 'elapsed-years' : 'year-number', parts);
}

// The initial match ends at 年. Extend only to an exact token boundary,
// never into e.g. 中部 in 2024年中部地方. A fused 名詞 is not proof of
// an independent word when the numeral changes its sound (1年中).
function yearPeriod(base, unit, left, tail, joined) {
  const digits = base.surface.slice(0, -1), surface = base.surface + unit;
  if (base.reason && base.reason !== 'unanchored-year') return decline(surface, base.reason);
  const decade = unit === '代' && /^(?:[1-9][0-9]{2}|[1-9])0$/u.test(digits);
  const wholeYear = unit === '中' && digits === '1' &&
    !/(?:小学|中学|高校|大学|学年|学級|クラス)$/u.test(left);
  if ((!decade && !wholeYear && unit !== '内') ||
      (!joined && /^\p{Script=Han}/u.test(tail))) return decline(surface, 'ambiguous-year-compound');
  const suffix = decade ? 'だい' : wholeYear ? 'じゅう' : 'ない';
  return accept('year-period', [[digits, yearReading(Number(digits))], ['年', 'ねん'], [unit, suffix]]);
}

// These words can cross a token cut. Leave an intact independent noun
// after a complete year available to the shared lexical model. Do not
// attach an unsupported continuation, split 年上, or assign it a reading.
const yearUnits = { 上半期: 'かみはんき', 下半期: 'しもはんき', 初場所: 'はつばしょ',
  並み: 'なみ', 並: 'なみ' };
function periodAcrossCut(base, tail, overlaps, next) {
  if (/^[0-9]+年$/u.test(base.surface)) {
    const unit = /^(上半期|下半期|初場所|並み?(?=$|[のにをではとがもへ。、）)]|以上|以下|程度|から|まで))/u.exec(tail)?.[1];
    if (!unit || (!overlaps && (base.kind !== 'year-number' || next === unit && !unit.startsWith('並'))))
      return base;
    if (base.kind !== 'year-number') return decline(base.surface + unit, base.reason || 'unsupported-year-role');
    return accept('year-period', [...base.pieces, [unit, yearUnits[unit]]]);
  }
  // 避けるべき例: 日朝会談. The weekday itself must be complete, and
  // the following 朝 must be joined to its 日 by the source tokenizer.
  if (overlaps && base.kind === 'weekday' && base.surface.endsWith('曜日') &&
      /^朝(?:に|から|まで|早く|[、。])/u.test(tail))
    return accept('weekday-period', [...base.pieces, ['朝', 'あさ']]);
  return base;
}

function dateCandidate(m, left, right) {
  const [surface, y, month, d, suffix] = m;
  const year = Number(y || 0), day = Number(d || 0), tail = right.slice(surface.length);
  if (numericContinuation(left) || (y && (!/^[1-9][0-9]{3}$/u.test(y) || year < 1583)) ||
      /(?:懲役|禁錮|拘禁刑|刑期|期間|経過|年齢|勤続|所要|通算|生後|令和|平成|昭和|大正|明治)$/u.test(left))
    return decline(surface, 'possible-duration-or-unsupported-year');
  if (!short(month) || Number(month) > 12 || (d && (!short(d) || day > lastDay(year, Number(month)))))
    return decline(surface, 'invalid-calendar-field');
  const monthPeriod = !d && (/^(?:上旬|中旬|下旬|初旬|末日|末ごろ|末まで)/u.test(tail) ||
    (!!y && /^中間期/u.test(tail)));
  const aroundDate = !!d && !suffix && /^前後/u.test(tail);
  if (suffix === '間' || suffix?.startsWith('曜') || (suffix && !dateEnding(tail)) ||
      (!monthPeriod && !aroundDate && /^(?:間|中|目|後|前|以上|以内|か月|ヶ月|[0-9]+(?:か月|ヶ月|月))/u.test(tail)))
    return decline(surface, 'ambiguous-calendar-ending');
  if (!y && !d && !suffix && !monthPeriod && !monthContext(left)) return decline(surface, 'unanchored-month');
  const weekday = d && weekdayAhead(tail);
  if (weekday && year && !validWeekday(year, Number(month), day, weekday[1] || weekday[2] || weekday[3]))
    return decline(surface + weekday[0], 'weekday-conflicts-with-date');
  const parts = [];
  if (y) parts.push([y, yearReading(year)], ['年', 'ねん']);
  parts.push([month, monthNames[Number(month)]], ['月', 'がつ']);
  if (d) parts.push(...dayParts(d, day));
  if (suffix) parts.push([suffix, 'づけ']);
  return accept(d ? 'calendar-date' : 'calendar-month', parts);
}

function dayCandidate(m, left, right) {
  const [surface, digits, suffix] = m, day = digits === '一' ? 1 : Number(digits), tail = right.slice(surface.length);
  if (numericContinuation(left) || (digits !== '一' && !short(digits)) || day > 31)
    return decline(surface, 'unsupported-day-count');
  const distribution = day === 1 && /^(?:当たり|あたり|(?:に)?[0-9]+(?:往復|便|回(?:ずつ|まで|分|の|、|。|必ず|服用|使用)))/u.test(tail);
  const greeting = day === 1 && /(?:良い|よい|素敵な|すてきな)$/u.test(left) && /^を(?:[。！!]|お過ごし|ね|$)/u.test(tail);
  const today = digits === '一' && /今日$/u.test(left) && /^[はのがを]/u.test(tail);
  const elapsed = suffix === '間' || suffix === '中' || suffix === '目' || today || greeting || distribution ||
    /^(?:間隔|以内|以上|未満|ぶり)/u.test(tail) ||
    /^(?:ごと|おき|かか(?:っ|る|り)|掛か(?:っ|る|り)|遅れ|早く|に(?:渡って|わたって)|後(?!半)|前(?!半)|で(?![すしあはもな、。]|ござ)|につき)/u.test(tail);
  // 1日午後17時 is not evidence for the first of a month. A plain 14日3時
  // can support a day sound, while 1日3時間 must never imply a date.
  const timeText = tail.replace(/^(?:UTC|JST|GMT)(?=午前|午後)/u, '');
  const time = clock.exec(timeText);
  const validClock = time && clockCandidate(time, '', timeText).kind === 'time';
  const dated = suffix?.startsWith('付') || dayContext(left) || !!weekdayAhead(tail) ||
    (validClock && !!time[1]) || /^(?:未明|早朝|夕方|深夜)/u.test(tail);
  if ((suffix?.startsWith('付') && !dateEnding(tail)) || (suffix === '中' && day !== 1) ||
      (digits === '一' && !elapsed) || (elapsed && dated))
    return decline(surface, 'ambiguous-day-role');
  // A bounded day number may have the same standard reading as a date
  // and a duration. Do not distinguish the two on punctuation alone.
  if (!elapsed && !dated) {
    const dayBoundary = validClock || /^(?:[、。！？!?，（）()」』はものをがにとで]|から|まで|より|以降|現在|時点|明らか|夜|朝)/u.test(tail);
    if (day === 1 || !dayBoundary || /^(?:の(?:長|出)|にち|とも読)/u.test(tail))
      return decline(surface, 'ambiguous-day-role');
    return accept('day-number', dayParts(digits, day));
  }
  const parts = day === 1 && elapsed ? [[digits, 'いち'], ['日', 'にち']] : dayParts(digits, day);
  if (suffix) parts.push([suffix, suffix === '間' ? 'かん' : suffix === '中' ? 'じゅう' : suffix === '目' ? 'め' : 'づけ']);
  return accept(elapsed ? 'elapsed-days' : 'calendar-day', parts);
}

// Check the printed continuation even if the tokenizer split 時限.
// The same rule applies when a following clock would anchor a day.
const clockNounTail = /^(?:限|期|代|点|制|差|軸|割|的)/u;
function clockNoun(m, right) {
  const [surface, , , duration, minutesText, half] = m;
  if (minutesText || half) return null;
  const tail = right.slice(surface.length);
  const suffix = (duration ? /^割/u : clockNounTail).exec(tail);
  return suffix ? lexical(surface + suffix[0]) : null;
}

function clockCandidate(m, left, right) {
  const noun = clockNoun(m, right);
  if (noun) return noun;
  const [surface, period, h, duration, minutesText, half] = m;
  const hour = Number(h), tail = right.slice(surface.length);
  const zone = period && /(?:UTC|GMT|JST)$/u.test(left);
  if ((!zone && numericContinuation(left)) || h.length > 2 || (period && duration) ||
      (duration ? !hour : hour > (period ? 12 : 23)) ||
      (minutesText && (minutesText.length > 2 || Number(minutesText) > 59)) ||
      /^(?:分|間|半|[0-9]+分|の[0-9〇一二三四五六七八九十百千万])/u.test(tail))
    return decline(surface, 'invalid-or-ambiguous-time');
  const parts = [];
  if (period) parts.push([period, period === '午前' ? 'ごぜん' : 'ごご']);
  parts.push([h + '時', hourReading(hour)]);
  if (duration) parts.push(['間', 'かん']);
  if (minutesText) parts.push([minutesText + '分', minuteReading(Number(minutesText))]);
  if (half) parts.push(['半', 'はん']);
  return accept(duration ? 'elapsed-hours' : 'time', parts);
}

function minuteCandidate(m, left, right) {
  const [surface, digits, duration] = m, tail = right.slice(surface.length);
  const interval = /^の間(?:に|で|を|は|が|、|。|$)/u.test(tail);
  if (!short(digits) || numericContinuation(left) || /(?:度|角度|百分率|打率)$/u.test(left) ||
      (!interval && /^(?:の|割|厘|率|子|母|点|量)/u.test(tail))) return decline(surface, 'possible-fraction-or-ratio');
  if (!duration && !interval && !/^(?:間|前|後|以内|以上|程度|かか(?:っ|る|り)|待(?:っ|と|つ|ち)|遅れ|遅らせ|早(?:く|かっ)|過ぎた|休憩|[0-5]?[0-9]秒)/u.test(tail))
    return decline(surface, 'minute-without-time-context');
  return accept('elapsed-minutes', [[digits + '分', minuteReading(Number(digits))], ...(duration ? [['間', 'かん']] : [])]);
}

function candidateAt(right, left, afterDate) {
  if (right.startsWith('年月日')) return accept('date-label', [['年月日', 'ねんがっぴ']]);
  let m = /^(?:（([日月火水木金土])）|\(([日月火水木金土])\))/u.exec(right);
  if (afterDate && m) return accept('weekday-abbreviation', [[m[0], weekdayNames[m[1] || m[2]]]]);
  m = /^([日月火水木金土])曜(日?)/u.exec(right);
  if (m) return accept('weekday', [[m[1] + '曜', weekdayNames[m[1]] + 'よう'], ...(m[2] ? [['日', 'び']] : [])]);
  if (right.startsWith('曜日')) return accept('weekday-term', [['曜日', 'ようび']]);
  // 第3月曜日 and 第1日曜 contain a whole weekday. Let its own
  // token begin the span. Never consume the 月 or 日 as a numeric counter.
  if (/^[0-9]+[月日]曜/u.test(right)) return null;
  if ((m = /^[0-9]+[.．,，][0-9]+(?:年|月|日|時|分)/u.exec(right)))
    return decline(m[0], 'non-integer-field');
  // A range like 4-5日 or a grouped numeral ２、３時間 is a single
  // unresolved unit. Never choose a contextual reading for only its tail.
  if ((m = /^[0-9]+[-－―‐‑–—~～〜・、][0-9]+(?:[かケカヶヵ箇]月|年|月|日|時|分)(?:間|度)?/u.exec(right)))
    return decline(m[0], 'numeric-range');
  if (rangePrefix(left) && (m = /^[0-9]+(?:[かケカヶヵ箇]月|年|月|日|時|分)(?:間|度)?/u.exec(right)))
    return decline(m[0], 'range-tail');
  // Preserve the same independent nouns across fused and split tokens.
  // 程度 is a possible continuation of a day count, not 日程.
  if ((m = /^[0-9]+(?:分野|月齢|日程(?!度))/u.exec(right))) return lexical(m[0]);
  if ((m = namedDate.exec(right))) return dateCandidate(m, left, right);
  if ((m = /^([0-9]+)年(度|間)?/u.exec(right))) return yearCandidate(m, left, right);
  if (/^一日(?:千秋|の長)/u.test(right)) return null;
  if ((m = numberedDay.exec(right))) return dayCandidate(m, left, right);
  if ((m = clock.exec(right))) return clockCandidate(m, left, right);
  if ((m = minute.exec(right))) return minuteCandidate(m, left, right);
  // These are overt month counters, never calendar months. Keep the
  // spelling and the entire measured duration together.
  m = /^([0-9]+)(?:か|箇|ケ|カ|ヶ|ヵ)月(間)?/u.exec(right);
  if (m) {
    if (numericContinuation(left) || !short(m[1])) return decline(m[0], 'unsupported-month-count');
    const n = Number(m[1]);
    const count = n % 10 === 0 ? ten(n).slice(0, -1) + 'っ' :
      ten(n) + ({ 1: 'いっ', 6: 'ろっ', 8: 'はっ' }[n % 10] || one[n % 10]);
    return accept('elapsed-months', [[m[0], count + 'かげつ' + (m[2] ? 'かん' : '')]]);
  }
  // Do not reinterpret ordinary lexical forms such as 十分 or 一時.
  // Written numbers inside surnames and idioms need independent evidence.
  return null;
}

// A small orthographic front end to the existing counter rules. Never
// rewrite kanji in source text, or normalize an isolated character. Only
// listed syntactic frames can request a counter reading. Compound owners,
// readings for names and ordinary words remain separate evidence problems.
const hanDigits = '〇一二三四五六七八九';
const hanSmall = '(?:[二三四五六七八九]?十[一二三四五六七八九]?|[一二三四五六七八九])';
const writtenDate = new RegExp('^(?:([一二三四五六七八九][〇一二三四五六七八九]{3})年)?(' +
  hanSmall + '|〇)月(' + hanSmall + '|〇)日', 'u');
const writtenClock = new RegExp('^(午前|午後)?(' + hanSmall + ')時(間)?(?:(' + hanSmall + ')分|(半))?', 'u');
const writtenUnit = new RegExp('^(' + hanSmall + ')([ヶヵ箇かカケ]月間?|日間|日目|日|分間|分)', 'u');
function hanValue(s) {
  if (!s.includes('十')) return Number([...s].map(c => hanDigits.indexOf(c)).join(''));
  const [tens, units] = s.split('十');
  return 10 * (tens ? hanDigits.indexOf(tens) : 1) + (units ? hanDigits.indexOf(units) : 0);
}
function writtenCandidate(right, left) {
  if (!/^(?:[〇一二三四五六七八九十]|午[前後]|ひと月|ふた月)/u.test(right)) return null;
  const date = writtenDate.exec(right);
  if (date) {
    const [surface, year, month, day] = date, rest = right.slice(surface.length);
    // 四月一日 may be a surname. Consume the entire exclusion so the
    // scanner cannot later assign a different role to its inner 一日.
    const possibleName = !year && day === '一' && hanValue(month) >= 1 && hanValue(month) <= 12;
    if (possibleName || /^(?:氏|さん|君|様|家|町|市|村|の出)/u.test(rest)) return lexical(surface);
  }
  if (numericContinuation(left) || /(?:[何数]|[0-9〇一二三四五六七八九十][、・〜～－-])$/u.test(left)) return null;
  const asWritten = (surface, kind, reading) => ({
    ...accept(kind, [[surface, reading]]), written: true,
  });
  const fromDigits = (surface, digits) => {
    const result = candidateAt(digits + right.slice(surface.length), left, false);
    if (!result || !result.surface.startsWith(digits)) return null;
    // A weekday contradiction can extend the decline. Restore the
    // original numeral widths before measuring that suffix in tokens.
    const original = surface + result.surface.slice(digits.length);
    if (result.lexical) return lexical(original);
    if (result.reason) return { ...decline(original, result.reason), written: true };
    return result.surface === digits ? asWritten(surface, result.kind, result.reading) : null;
  };
  let m = /^(ひと|ふた)月/u.exec(right);
  if (m && /^(?:当たり|あたり|いくら|より|ずつ|ごと|後|前|以内)/u.test(right.slice(m[0].length)))
    return asWritten(m[0], 'elapsed-months', m[1] + 'つき');
  if (date) {
    const [surface, year, month, day] = date;
    if ((!year && /[0-9〇一二三四五六七八九]{3,4}年$/u.test(left)) ||
        /(?:懲役|禁錮|刑期|勤続|所要)[^。、]{0,9}$/u.test(left))
      return decline(surface, 'possible-duration-or-unsupported-year');
    const suffix = /^(?:付け?|曜日?)/u.exec(right.slice(surface.length));
    if (suffix) return decline(surface + suffix[0], 'ambiguous-calendar-ending');
    return fromDigits(surface, (year ? hanValue(year) + '年' : '') + hanValue(month) + '月' + hanValue(day) + '日');
  }
  // Positional years are pronounced as numbers. This does not convert or
  // infer an era, a Gregorian date, a school cohort or a legal duration.
  m = /^([一二三四五六七八九][〇一二三四五六七八九]{2,3})年(?=[、。とに]|成立|$)/u.exec(right);
  if (m && !/(?:令和|平成|昭和|大正|明治|紀元前|刑期|懲役|禁錮)$/u.test(left) &&
      (m[1].includes('〇') || /西暦$/u.test(left) || /^成立/u.test(right.slice(m[0].length))))
    return asWritten(m[0], 'written-year', yearReading(hanValue(m[1])) + 'ねん');
  m = writtenClock.exec(right);
  if (m) {
    const [surface, period, h, duration, minutes, half] = m, tail = right.slice(surface.length);
    const noun = clockNoun(m, right);
    if (noun) return noun;
    if (!period && /(?:午前|午後)$/u.test(left)) return null;
    if (!period && !duration && !minutes && !half &&
        (h === '一' || !/^(?:です|[。！？、に]|頃|ごろ|まで|から|$)/u.test(tail))) return null;
    if (clockNounTail.test(tail) || /^に(?:合|あう|あっ|あい)/u.test(tail)) return lexical(surface);
    return fromDigits(surface, (period || '') + hanValue(h) + '時' + (duration || '') +
      (minutes ? hanValue(minutes) + '分' : half || ''));
  }
  m = writtenUnit.exec(right);
  if (!m) return null;
  const [surface, n, unit] = m, tail = right.slice(surface.length);
  if (unit.startsWith('日')) {
    if (n === '一' || /[〇一二三四五六七八九十]月$/u.test(left) || (unit === '日' && !/^(?:で|後|以内|ぶり|かか)/u.test(tail)) ||
        (unit === '日目' && !/^(?:[のにではもがをだ、。・]|結果|から|まで|$)/u.test(tail))) return null;
    // Positive ordinal morphology extends the narrow Arabic day boundary.
    if (unit === '日目') {
      const day = hanValue(n);
      return day <= 31 ? asWritten(surface, 'elapsed-days', dayReading(day) + 'め') : null;
    }
  }
  if (unit.startsWith('分')) {
    // 十分間に合う = 十分 + 間に合う. Bare 十分, 十二分, fractions
    // and 五分五分 are for lexical resolution, not a clock.
    if (/[〇一二三四五六七八九十]時$/u.test(left) || /^に(?:合|あう|あっ|あい)/u.test(tail) ||
        (unit === '分' && !/^(?:以内|遅れ|早く|後|かか)/u.test(tail))) return null;
    if (unit === '分' && (n === '十' || n === '十二')) return null;
  }
  return fromDigits(surface, hanValue(n) + unit);
}

const surfaceOf = token => Array.isArray(token) ? token[0] : token?.s;
function sourceConflict(tokens, start, end, candidate, rubySource) {
  if (rubySource === 'markup') return 'preserve-source-ruby';
  let cursor = 0, spoken = '';
  const prefixes = new Map([[0, '']]);
  for (const [text, reading] of candidate.pieces) {
    cursor += text.length;
    spoken += reading;
    prefixes.set(cursor, spoken);
  }
  cursor = 0;
  for (let i = start; i < end; i++) {
    const token = tokens[i], packed = Array.isArray(token);
    const s = surfaceOf(token), next = cursor + s.length;
    const r = packed ? token[2] : token.r, f = packed ? token[5] : token.f;
    const pos = packed ? token[4] : token.p;
    if (token.sense != null || token.seq != null || token.rs === 'markup') return 'preserve-reviewed-source';
    if (token.rs && token.rs !== 'segment' && token.rs !== 'lexicon') return 'preserve-other-authority';
    if (pos === '動詞' || pos === '形容詞' || pos === '固有名詞' || token.p2 === '固有名詞' || token.pos2 === '固有名詞')
      return 'incompatible-morphology';
    if (f != null && (!Array.isArray(f) || (f.length && f.map(x => Array.isArray(x) ? x[0] : x?.t).join('') !== s)))
      return 'inconsistent-ruby';
    if (token.rs) {
      // Adopt only a reviewed piece we can align *exactly*. Never partition
      // はつか, ふつか or a geminated counter by simple character count.
      const exact = prefixes.has(cursor) && prefixes.has(next) && !!r &&
        prefixes.get(next).slice(prefixes.get(cursor).length) === r;
      // The existing reviewed 分 allomorph is a constraint on the
      // complete minute reading. Do not generate a reading for its numeral.
      const reviewedMinute = token.rs === 'lexicon' && s === '分' && ['ふん', 'ぷん'].includes(r) &&
        ['elapsed-minutes', 'time', 'elapsed-hours'].includes(candidate.kind) &&
        candidate.surface.endsWith('分') && candidate.reading.endsWith(r) && next === candidate.surface.length;
      if (!exact && !reviewedMinute) return 'conflicting-reviewed-reading';
      if (f?.length) {
        const witnessed = f.map(x => Array.isArray(x) ? x[1] ?? x[0] : x?.r ?? x?.t).join('');
        if (witnessed !== r) return 'conflicting-reviewed-ruby';
      }
    }
    cursor = next;
  }
  return null;
}

function partition(tokens, text, breaks) {
  if (!Array.isArray(tokens) || (text !== undefined && typeof text !== 'string') || !Array.isArray(breaks)) return null;
  if (!breaks.every(i => Number.isSafeInteger(i) && i >= 0 && i <= tokens.length)) return null;
  const cuts = new Set(breaks), starts = [0];
  let at = 0;
  for (let i = 0; i < tokens.length; i++) {
    const surface = surfaceOf(tokens[i]);
    if (typeof surface !== 'string' || !surface) return null;
    let gap = false;
    if (text !== undefined) {
      while (at < text.length && !text.startsWith(surface, at) && /\s/u.test(text[at])) { gap = true; at++; }
      if (!text.startsWith(surface, at)) return null;
      at += surface.length;
    }
    if (i && (gap || cuts.has(i))) starts.push(i);
  }
  if (text !== undefined && text.slice(at).trim()) return null;
  starts.push(tokens.length);
  return starts;
}

export function resolveCalendarReadings(tokens, { text, breaks = [], rubySource } = {}) {
  const starts = partition(tokens, text, breaks);
  const byIndex = new Array(Array.isArray(tokens) ? tokens.length : 0).fill(null);
  const spans = [], withheld = [];
  const result = valid => Object.freeze({ valid, reason: valid ? null : 'unaligned-input',
    spans: Object.freeze(spans), withheld: Object.freeze(withheld), byIndex: Object.freeze(byIndex) });
  if (!starts) return result(false);
  for (let block = 1; block < starts.length; block++) {
    const lo = starts[block - 1], hi = starts[block];
    const raw = tokens.slice(lo, hi).map(surfaceOf).join(''), printed = digitWidth(raw);
    let at = 0, afterDate = false;
    for (let start = lo; start < hi;) {
      const right = printed.slice(at, at + 96), left = printed.slice(Math.max(0, at - 30), at);
      let item = candidateAt(right, left, afterDate) || writtenCandidate(right, left);
      afterDate = false;
      if (!item) { at += surfaceOf(tokens[start]).length; start++; continue; }
      let end = start, to = at;
      while (end < hi && to < at + item.surface.length) to += surfaceOf(tokens[end++]).length;
      const target = at + item.surface.length;
      // Never split a lexical whole to create a written reading. A
      // structural decline still covers its full interval. Aligned
      // written evidence goes through the same source checks as digits.
      if (item.lexical || (item.written && !item.reason && to !== target && end === start + 1)) {
        start = end;
        at = to;
        continue;
      }
      item = periodAcrossCut(item, right.slice(item.surface.length), to > target,
        end < hi ? surfaceOf(tokens[end]) : null);
      while (end < hi && to < at + item.surface.length) to += surfaceOf(tokens[end++]).length;
      if (/^[0-9]+年$/u.test(item.surface)) {
        const unit = printed[target], joined = to === target + 1;
        const separate = to === target && end < hi && surfaceOf(tokens[end]) === unit;
        if (unit && /^[代内中級]$/u.test(unit) && (joined || separate)) {
          const expanded = yearPeriod(item, unit, left, right.slice(item.surface.length + 1), joined);
          // Do not swallow a separate lexical neighbor on a declined
          // extension of a complete and already readable year.
          if (joined || item.reason || !expanded.reason) {
            item = expanded;
            if (separate) { end++; to++; }
          }
        }
      }
      // A tokenizer may produce 1 + 日当たり (sun exposure) in a per-day
      // count. Use the distribution cue only when it completes this token.
      if (item.kind === 'elapsed-days' && /^(?:一|1)日$/u.test(item.surface) &&
          to > target && /^(?:当たり|あたり)$/u.test(printed.slice(target, to))) {
        item = accept('elapsed-days', [...item.pieces, [printed.slice(target, to), 'あたり']]);
      }
      if (to > at + item.surface.length && /^[0-9]+[年月日時分]$/u.test(item.surface)) {
        // 17 + 分野 and 1 + 時限 are not malformed minute/hour spans.
        // Leave the *intact* following noun to normal lexical resolution.
        const noun = tokens[end - 1], suffix = surfaceOf(noun);
        const nounPos = Array.isArray(noun) ? noun[4] : noun.p;
        if (nounPos === '名詞' && /^\p{Script=Han}{2,}$/u.test(suffix) &&
            to - suffix.length === at + item.surface.length - 1) {
          // Between a plausible day and an uninterrupted Han run a
          // tokenizer may join 日 with the next word's first glyph. A
          // bare 名詞 tag is not enough to free that overlapping fragment.
          const dayInsideRun = /^(?:0?[1-9]|[12][0-9]|3[01])日$/u.test(item.surface) &&
            /^\p{Script=Han}/u.test(printed.slice(to)) && !noun.rs && noun.sense == null && noun.seq == null;
          const yearInsideRun = item.kind === 'year-number' && /^\p{Script=Han}/u.test(printed.slice(to)) &&
            !noun.rs && noun.sense == null && noun.seq == null;
          if (yearInsideRun) item = decline(printed.slice(at, to), 'overlapping-year-noun');
          else if (dayInsideRun) item = decline(printed.slice(at, to), 'overlapping-day-noun');
          else {
            at += surfaceOf(tokens[start]).length;
            start++;
            continue;
          }
        }
      }
      const reason = item.reason || (to !== at + item.surface.length ? 'not-a-token-boundary' :
        sourceConflict(tokens, start, end, item, rubySource));
      const span = Object.freeze({ start, end, surface: raw.slice(at, to), kind: item.kind,
        status: reason ? 'withheld' : 'proved', reading: reason ? null : item.reading, reason: reason || null });
      (reason ? withheld : spans).push(span);
      byIndex.fill(span, start, end);
      afterDate = !reason && (item.kind === 'calendar-date' || item.kind === 'calendar-day');
      start = end;
      at = to;
    }
  }
  return result(true);
}

// A bound piece is not a free lexical occurrence. A false result says
// nothing about old cards, dictionary owners or the learner's chosen study.
export function calendarAllowsWord(plan, index) {
  return plan?.valid === true && Number.isSafeInteger(index) && index >= 0 &&
    index < plan.byIndex.length && plan.byIndex[index] === null;
}
