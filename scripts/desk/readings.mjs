#!/usr/bin/env node
/**
 * The reading check (ticket 0.3 · 08): is the reading over every kanji one that Japanese allows there?
 *
 *   node scripts/desk/readings.mjs                      every live piece, every waiting piece, every study card
 *   node scripts/desk/readings.mjs --only cards         one shelf (live, waiting or cards)
 *   node scripts/desk/readings.mjs --out found.json     and write every place down
 *   node scripts/desk/readings.mjs --jmdict JMdict_e.gz ask the full dictionary too, not only the app's selection of it
 *
 * It ends with 1 while a live piece still shows a reading that is plainly wrong, and with 0 when none does.
 *
 * Three steps, in this order:
 *   1. What is shown. A page keeps a reading beside each token, and the reader then draws whole dates by its calendar
 *      (modules/calendar-readings.mjs). A card keeps its readings in `ruby`, and the Study Room lays its own list of
 *      corrections over them (passage-reading-rules.mjs). Both are applied first, so a fault that is mended on the way
 *      to the screen is counted apart and never as a fault.
 *   2. Twelve rules, for what no dictionary can say: a number changes its counter, a weekday in brackets is か and not ひ.
 *   3. One question to the dictionary for every word with kanji: does it know this spelling with this reading?
 *
 * Every place it names gets one of two verdicts. `wrong` carries the right reading. `ask` has none (`right` is null):
 * the words around it don't decide, so a person does, and until then the line is held back. It never guesses.
 * Mending goes through the two lists (docs/content/reading-overrides.json for pages, the Study Room's for cards).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const DECKS = ['n2', 'n1', 'senmon', 'kotoba-master'];

const KANJI = /[㐀-䶿一-鿿豈-﫿々〆ヶ]/u;
const HAN = '㐀-䶿一-鿿豈-﫿々';
const DIGITS = '一二三四五六七八九';
export const hira = (s) =>
  String(s || '').replace(/[ァ-ヶ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
const ascii = (s) =>
  s
    .replace(/[０-９]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[,，]/gu, '');

/* ── a line: the text, and the reading shown over each piece of it ─────────────────────────────────────────────── */

/** `segments` are [written, shown] pairs in order; `words` (optional) are the word boundaries [{ s, b, from, to }]. */
export function makeLine(segments, { words = null } = {}) {
  let text = '';
  const units = [];
  const unitAt = [];
  for (const [t, r] of segments) {
    if (!t) continue;
    for (let k = 0; k < t.length; k += 1) unitAt.push(units.length);
    units.push({
      t,
      r: r ? hira(r) : '',
      from: text.length,
      to: text.length + t.length,
    });
    text += t;
  }
  const line = { text, units, unitAt, words };
  line.words ??= units.filter((u) => u.r).map((u) => ({ s: u.t, b: u.t, from: u.from, to: u.to }));
  return line;
}

/** The reading shown over [from, to): kana stand for themselves, a number without a reading stays as it is written.
 * Null when a reading there covers more than was asked for, or a kanji there has none. */
export function shownOver(line, from, to) {
  let out = '';
  for (let at = from; at < to;) {
    const u = line.units[line.unitAt[at]];
    const end = Math.min(u.to, to);
    if (u.r) {
      if (u.from < from || u.to > to) return null;
      out += u.r;
    } else {
      const bare = line.text.slice(at, end);
      if (KANJI.test(bare.replace(/ヶ/gu, ''))) return null;
      out += hira(bare).replace(/ヶ/gu, 'か');
    }
    at = end;
  }
  return out;
}

const before = (line, at, n = 14) => line.text.slice(Math.max(0, at - n), at);
const after = (line, at, n = 14) => line.text.slice(at, at + n);

/** One place: `right` null means the words around it don't decide. */
const place = (rule, from, to, shown, right, why, more = {}) => ({
  rule,
  from,
  to,
  shown,
  right,
  verdict: right ? 'wrong' : 'ask',
  why,
  ...more,
});

/* ── numbers and what they count ───────────────────────────────────────────────────────────────────────────────── */

const ONES = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];

export function numberValue(written) {
  const s = ascii(written);
  if (/^[0-9]+$/u.test(s)) return Number(s);
  if (/^[0-9]+\.[0-9]+$/u.test(s)) return Number(s.slice(-1)); // 3.5本 is counted by its last figure
  const figures = `〇${DIGITS}`;
  if ([...s].every((c) => figures.includes(c)))
    return Number([...s].map((c) => figures.indexOf(c)).join(''));
  let total = 0;
  let section = 0;
  let figure = 0;
  for (const c of s) {
    if (DIGITS.includes(c)) figure = DIGITS.indexOf(c) + 1;
    else if (c === '十' || c === '百' || c === '千') {
      section += (figure || 1) * { 十: 10, 百: 100, 千: 1000 }[c];
      figure = 0;
    } else if (c === '万') {
      total += (section + figure || 1) * 10000;
      section = 0;
      figure = 0;
    } else return null;
  }
  return total + section + figure;
}

/** The number in kana, up to 99,999,999. */
export function numberReading(n) {
  if (n >= 10000) {
    const rest = n % 10000;
    return `${numberReading(Math.floor(n / 10000))}まん${rest ? numberReading(rest) : ''}`;
  }
  const [k, h, t, o] = [
    Math.floor(n / 1000),
    Math.floor(n / 100) % 10,
    Math.floor(n / 10) % 10,
    n % 10,
  ];
  const thousands = k ? ({ 1: 'せん', 3: 'さんぜん', 8: 'はっせん' }[k] ?? `${ONES[k]}せん`) : '';
  const hundreds = h
    ? ({ 1: 'ひゃく', 3: 'さんびゃく', 6: 'ろっぴゃく', 8: 'はっぴゃく' }[h] ?? `${ONES[h]}ひゃく`)
    : '';
  return thousands + hundreds + (t ? (t === 1 ? '' : ONES[t]) + 'じゅう' : '') + ONES[o];
}

/** Which counters change, and how. Kinds by first sound: k (回), s (冊), t (頭), h (本: ほん ぽん ぼん). */
const COUNTERS = {};
const count = (kind, table) => {
  for (const [written, reading] of Object.entries(table)) COUNTERS[written] = { kind, reading };
};
count('k', {
  回: 'かい',
  個: 'こ',
  件: 'けん',
  曲: 'きょく',
  級: 'きゅう',
  校: 'こう',
  機: 'き',
  軒: 'けん',
  階: 'かい',
  基: 'き',
});
for (const small of ['か', 'カ', 'ヶ', 'ケ', 'ヵ', 'ゕ', '箇', '個'])
  count('k', {
    [`${small}所`]: 'かしょ',
    [`${small}国`]: 'かこく',
    [`${small}月`]: 'かげつ',
  });
count('s', {
  冊: 'さつ',
  歳: 'さい',
  才: 'さい',
  世紀: 'せいき',
  週: 'しゅう',
  週間: 'しゅうかん',
  種類: 'しゅるい',
  首: 'しゅ',
  隻: 'せき',
  艘: 'そう',
  足: 'そく',
  章: 'しょう',
  節: 'せつ',
  社: 'しゃ',
  席: 'せき',
  勝: 'しょう',
  周年: 'しゅうねん',
  銭: 'せん',
  尺: 'しゃく',
  寸: 'すん',
  食: 'しょく',
});
count('t', {
  点: 'てん',
  頭: 'とう',
  等: 'とう',
  丁目: 'ちょうめ',
  着: 'ちゃく',
  通: 'つう',
  滴: 'てき',
  体: 'たい',
  対: 'つい',
  兆: 'ちょう',
});
count('w', { 羽: 'わ' });
count('h', {
  本: 'ほん',
  匹: 'ひき',
  疋: 'ひき',
  杯: 'はい',
  泊: 'はく',
  歩: 'ほ',
  分: 'ふん',
  拍: 'はく',
  発: 'はつ',
  編: 'へん',
  篇: 'へん',
  票: 'ひょう',
  敗: 'はい',
});
count('fixed', {
  年: 'ねん',
  時: 'じ',
  時間: 'じかん',
  人: 'にん',
  代: 'だい',
});
// 本格, 分野, 通り, 着く: the counter's kanji begins another word there
const NOT_COUNTED = {
  基: /^(?:本|礎|準|地|盤|づ|金|板)/u,
  銭: /^湯/u,
  尺: /^[八度]/u,
  寸: /^(?:法|志|劇|暇|分|評|断)/u,
  食: /^(?:品|べ|う|事|卓|堂|器|材|欲|料|糧|用|物|通|文|住|い)/u,
  本: /^(?:格|当|来|人|日|土|州|名|館|店|社|部|質|物|音|心|能|文|題|塁)/u,
  分: /^(?:野|析|解|離|配|担|裂|子|母|別|譲|校|厘|類|割|岐|散|布|権|率|かれ|け|[0-9０-９一二三四五六七八九])/u,
  回: /^(?:り|る|っ|復|答|顧|想|避|収|線|路)/u,
  通: /^(?:り|う|じ|ら|い|っ|す|し|行|常|報|話|信|路|過|知|勤|学|貨|訳)/u,
  着: /^(?:く|い|き|け|こ|信|席|陸|実|手|物|替)/u,
  体: /^(?:験|育|力|系|制|温|重|内|調|操|質|格|感|型|裁|得|当)/u,
  発: /^(?:表|売|見|生|電|明|想|展|達|行|言|信|着|射|音|症|注|酵|揮|覚|端|車)/u,
  勝: /^(?:つ|っ|ち|て|利|負|者)/u,
  編: /^(?:集|成|入|曲|み|む|ん)/u,
  等: /^し/u,
  点: /^(?:検|字|滅|火|灯|在)/u,
  件: /^名/u,
  個: /^(?:体|人|性|別|室|々)/u,
  羽: /^(?:織|根|毛|田|生|化|音|子|目|鶴)/u,
  足: /^(?:り|ら|る|す|し|元|音|首|跡|場|並|取)/u,
  首: /^(?:都|相|位|脳|長|輪|飾|筋|席)/u,
  頭: /^(?:上|脳|部|痛|文字)/u,
  席: /^(?:巻|上)/u,
  社: /^(?:会|長|員|内|外|説|交|宅|務|殿)/u,
  節: /^(?:約|電|水|句|目|々|気)/u,
  級: /^(?:友|数)/u,
  機: /^(?:能|会|械|関|嫌|材|種|体|内|器|構)/u,
  代: /^(?:表|理|金|わ|え|替|々|名|官|謝|数|田)/u,
  時: /^(?:代|期|刻|計|点|差|速|給|々|価|事)/u,
  人: /^(?:間|気|口|生|物|類|材|工|体|格|権|員|形|々|目|参)/u,
};
const COUNTED = new RegExp(
  `([0-9０-９][0-9０-９,，.．]*|[〇${DIGITS}十百千万]+)(${Object.keys(COUNTERS)
    .sort((a, b) => b.length - a.length)
    .join('|')})`,
  'gu',
);
const P = { は: 'ぱ', ひ: 'ぴ', ふ: 'ぷ', へ: 'ぺ', ほ: 'ぽ' };
const B = { は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ' };
const turn = (reading, map) => map[reading[0]] + reading.slice(1);

/** Every pair [end of the number, counter] that Japanese allows for this number; the first is the usual one. */
export function allowedCounts(n, counter) {
  const { kind, reading: r } = COUNTERS[counter];
  const o = n % 10;
  const plain = [[ONES[o], r]];
  const others =
    {
      4: [
        ['よ', r],
        ['し', r],
      ],
      7: [['しち', r]],
      9: [['く', r]],
    }[o] ?? [];
  if (kind === 'fixed') {
    if (o === 4) return [['よ', r]];
    if (o === 9 && r.startsWith('じ')) return [['く', r]];
    if (o === 7 && r === 'じ')
      return [
        ['しち', r],
        ['なな', r],
      ];
    return o ? [...plain, ...others] : [['', r]];
  }
  const unit = o ? o : n % 100 ? 10 : n % 1000 ? 100 : n % 10000 ? 1000 : 10000;
  if (kind === 'h') {
    const [p, b] = [turn(r, P), turn(r, B)];
    const soft =
      counter === '分' || counter === '泊' || counter === '拍' || counter === '発' ? p : b;
    const steady = /[本匹疋杯]/u.test(counter); // さんぼん and よんほん, never さんぽん
    const three =
      counter === '分' || counter === '泊' || counter === '拍' || counter === '敗'
        ? [p]
        : steady
          ? [b]
          : [b, p];
    switch (unit) {
      case 1:
        return [['いっ', p]];
      case 3:
        return (
          counter === '歩' || counter === '発' || counter === '編' || counter === '篇'
            ? [p, b]
            : three
        ).map((x) => ['さん', x]);
      case 4:
        return counter === '分' || counter === '泊' || counter === '拍'
          ? [
              ['よん', p],
              ['よん', r],
            ]
          : [['よん', r], ['し', r], ...(steady ? [] : [['よん', p]])];
      case 6:
        return [['ろっ', p]];
      case 8:
        return [
          ['はっ', p],
          ['はち', r],
        ];
      case 10:
        return [
          ['じゅっ', p],
          ['じっ', p],
        ];
      case 100:
        return [
          ['ひゃっ', p],
          ['びゃっ', p],
          ['ぴゃっ', p],
        ];
      case 1000:
      case 10000: {
        const end = unit === 1000 ? ['せん', 'ぜん'] : ['まん'];
        const sounds = counter === '歩' ? [p] : [soft, p, b];
        return end.flatMap((e) => sounds.map((x) => [e, x]));
      }
      default:
        return [...plain, ...others];
    }
  }
  if (kind === 'w') {
    const birds = {
      1: ['いち', 'わ'],
      3: ['さん', 'わ', 'さん', 'ば'],
      6: ['ろく', 'わ', 'ろっ', 'ぱ'],
      8: ['はち', 'わ', 'はっ', 'ぱ'],
    }[unit];
    if (birds) return birds.flatMap((x, i) => (i % 2 ? [] : [[x, birds[i + 1]]]));
    if (unit >= 10)
      return [
        ['', 'わ'],
        ['', 'ば'],
        ['っ', 'ぱ'],
      ];
    return [...plain, ...others];
  }
  if (unit === 1) return [['いっ', r]];
  if (unit === 8)
    return [
      ['はっ', r],
      ['はち', r],
    ];
  if (unit === 10)
    return [
      ['じゅっ', r],
      ['じっ', r],
    ];
  if (kind === 'k') {
    if (unit === 6) return [['ろっ', r]];
    if (unit === 100)
      return [
        ['ひゃっ', r],
        ['びゃっ', r],
        ['ぴゃっ', r],
      ];
    if (counter === '軒' || counter === '階') {
      const g = `${{ け: 'げ', か: 'が' }[r[0]]}${r.slice(1)}`;
      if (unit === 3)
        return [
          ['さん', g],
          ['さん', r],
        ];
      if (unit >= 1000)
        return [
          ['せん', g],
          ['せん', r],
          ['ぜん', g],
          ['ぜん', r],
          ['まん', g],
          ['まん', r],
        ];
    }
  }
  if (counter === '尺' && unit === 3)
    return [
      ['さん', 'じゃく'],
      ['さん', r],
    ];
  if (counter === '足' && unit === 3)
    return [
      ['さん', 'ぞく'],
      ['さん', r],
    ];
  if (unit >= 100) return [['', r]];
  return [...plain, ...others];
}

/** What Japanese allows besides, whatever the table says. */
const COUNT_BESIDES = [
  [/^(?:[0-9０-９]+|[〇一二三四五六七八九十百千万]+)分$/u, /ぶ$/u], // 五分五分, 八分咲き, 一分の隙
  [/^十分$/u, /^じゅうぶん/u],
  [/^二分$/u, /^にぶん/u],
  [/^一寸$/u, /^ちょっ?と$/u],
  [/^一足$/u, /^ひとあし$/u],
  [/^一通$/u, /^ひととお$/u],
  [/^一回$/u, /^ひとまわ$/u],
  [/^二十歳$/u, /^はたち$/u],
  [/^一級$/u, /^いっきゅう$/u],
  [/^千代$/u, /^ちよ$/u],
  [/^千歳$/u, /^ちとせ$/u], // the city
  [/^万歳$/u, /^ばんざい$/u],
  [/^百足$/u, /^むかで$/u],
  [/^三社$/u, /^さんじゃ$/u],
  [/^一体$/u, /^いったい$/u],
  [/^[一二三]年$/u, /(?:ととせ|たとせ|みとせ)$/u],
];

/** さんじゅう before 分 is さんじゅっ, さんびゃく before 本 is さんびゃっ. */
const withEnding = (stem, end) => {
  if (end.endsWith('ゃっ')) return stem.replace(/く$/u, 'っ');
  const plain = {
    いっ: 'いち',
    ろっ: 'ろく',
    はっ: 'はち',
    じゅっ: 'じゅう',
    よ: 'よん',
    く: 'きゅう',
    しち: 'なな',
  }[end];
  return plain && stem.endsWith(plain) ? stem.slice(0, -plain.length) + end : stem;
};

function numberAndCounter(line) {
  const out = [];
  for (const m of line.text.matchAll(COUNTED)) {
    const [whole, number, counter] = m;
    const from = m.index;
    const mid = from + number.length;
    const to = from + whole.length;
    const left = before(line, from);
    const right = after(line, to);
    if (/[〇一二三四五六七八九十百千万億0-9０-９.．,，]$/u.test(left)) continue;
    if (NOT_COUNTED[counter]?.test(right)) continue;
    const n = numberValue(number);
    if (n === null || Number.isNaN(n)) continue;
    if (counter === '人' && (n === 1 || n === 2)) continue; // rule 7
    // 一分間 kept as 一 いち and 分間 ふんかん, or whole as いちふんかん: find the counter's own sound in it, and carry
    // the rest along
    const over = line.units[line.unitAt[mid]];
    const { reading: own } = COUNTERS[counter];
    const sounds = [own, ...(P[own[0]] ? [turn(own, P), turn(own, B)] : [])];
    const inOne = over.to > to && over.from === from;
    const at = (x) => (inOne ? over.r.indexOf(x, 1) : over.r.startsWith(x) - 1);
    const longer =
      over.r && over.to > to && (inOne || over.from === mid) && sounds.find((x) => at(x) >= 0);
    const rest = longer ? over.r.slice(at(longer) + longer.length) : '';
    const end = longer ? over.to : to;
    const numberShown = longer && inOne ? over.r.slice(0, at(longer)) : shownOver(line, from, mid);
    const kana = numberShown !== null && /^[ぁ-ん]+$/u.test(numberShown);
    const counterShown = longer || shownOver(line, mid, to);
    const together = longer ? kana && numberShown + longer : shownOver(line, from, to);
    const shown = together || over.r;
    // 3|本, and 二、三|本 with one reading over 二、三: only the counter can be judged
    const digits = counterShown !== null && !kana;
    if (!shown || (!together && !digits && over.from !== from)) continue;
    // three out of five, two against one: another word, written the same
    if (counter === '分' && /^の[0-9０-９一二三四五六七八九十百千何]/u.test(right)) continue;
    if (counter === '分' && /^(?:さ|し|す|化|咲)/u.test(right) && /ぶん?$/u.test(shown)) continue;
    if (counter === '対' && /^[0-9０-９一二三四五六七八九十〇]/u.test(right)) continue;
    if (counter === '社' && /[（(]$/u.test(left) && /^[）)]/u.test(right)) continue; // （一社）: 一般社団法人
    if (COUNT_BESIDES.some(([w, r]) => w.test(whole) && r.test(shown))) continue;
    const allowed = allowedCounts(n, counter);
    const fits = digits
      ? allowed.some(([, c]) => c === counterShown) || (counter === '回' && counterShown === 'かい')
      : allowed.some(([e, c]) =>
          counterShown === null ? shown.includes(e + c) : shown.endsWith(e + c),
        );
    if (fits) continue;
    const [ending, sound] = allowed[0];
    // 二三本 is two or three of them; 数万匹 keeps the number it shows
    const several = /^[一二三四五六七八九]{2}$/u.test(number);
    const spoken = several
      ? [...number].map((c) => ONES[numberValue(c)]).join('')
      : numberReading(n);
    const stem = kana && !several && /^[百千万]/u.test(number) ? numberShown : spoken;
    const answer = (digits ? sound : withEnding(stem, ending) + sound) + rest;
    // 八代 is a city and a family name too, 一等 can be anything a story wants: only a sure counter gets an answer
    const unsure =
      counter === '代' && !/^(?:目|続|将軍|当主|にわた|に渡|の(?:将軍|当主|王|店主))/u.test(right);
    out.push(
      place(
        'number and counter',
        digits ? mid : from,
        end,
        (digits ? counterShown : shown) + rest,
        unsure ? null : answer,
        whole,
      ),
    );
  }
  return out;
}

/* ── the other eleven ──────────────────────────────────────────────────────────────────────────────────────────── */

const GODS = [
  '',
  'ひとはしら',
  'ふたはしら',
  'みはしら',
  'よはしら',
  'いつはしら',
  'むはしら',
  'ななはしら',
  'やはしら',
  'ここのはしら',
  'とはしら',
];
function countedGods(line) {
  const out = [];
  for (const m of line.text.matchAll(/([一二三四五六七八九十])柱(?!推命)/gu)) {
    const [from, to] = [m.index, m.index + 2];
    if (new RegExp(`[${DIGITS}十百千第]$`, 'u').test(before(line, from))) continue;
    const shown = shownOver(line, from, to);
    const right = GODS[`${DIGITS}十`.indexOf(m[1]) + 1];
    const also =
      {
        五: ['ごはしら', 'いつはしら'],
        四: ['よはしら', 'よんはしら'],
        七: ['ななはしら', 'しちはしら'],
      }[m[1]] ?? [];
    if (shown && shown !== right && !also.includes(shown))
      out.push(place('counted gods', from, to, shown, right, m[0]));
  }
  return out;
}

const WEEKDAY = {
  月: 'げつ',
  火: 'か',
  水: 'すい',
  木: 'もく',
  金: 'きん',
  土: 'ど',
  日: 'にち',
};
function weekdayInBrackets(line) {
  const out = [];
  for (const m of line.text.matchAll(/(?<=[（(・、])[月火水木金土日](?=[）)・、])/gu)) {
    const from = m.index;
    const shown = shownOver(line, from, from + 1);
    if (!shown || shown === WEEKDAY[m[0]]) continue;
    const left = before(line, from, 12);
    // （火） after a date, or a list of weekdays inside brackets; 木、水、光 in a sentence are a tree, water and light
    const dated = /(?:[日0-9０-９]|日\/|曜日?|毎週|祝)[（(](?:[月火水木金土日祝][・、])*$/u.test(
      left,
    );
    if (dated) out.push(place('weekday in brackets', from, from + 1, shown, WEEKDAY[m[0]], m[0]));
    else if (/[（(]$/u.test(left) && /^[）)]/u.test(after(line, from + 1)))
      out.push(place('weekday in brackets', from, from + 1, shown, null, m[0]));
  }
  return out;
}

const FAMILY = {
  父: { bad: ['ちち', 'ふ'], right: 'とう' },
  母: { bad: ['はは', 'ぼ'], right: 'かあ' },
  兄: { bad: ['あに', 'けい', 'きょう'], right: 'にい' },
  姉: { bad: ['あね', 'し'], right: 'ねえ' },
};
function familyBeforeSan(line) {
  const out = [];
  for (const m of line.text.matchAll(/([父母兄姉])(さん|ちゃん|さま|様)/gu)) {
    const from = m.index;
    const shown = shownOver(line, from, from + 1);
    const { bad, right } = FAMILY[m[1]];
    if (!shown || !bad.includes(shown)) continue;
    const left = before(line, from, 1);
    if (/[祖伯叔義養実御岳継]/u.test(left) && left !== '御') continue;
    // 父さま without お is ちちさま in old books, とうさま in others
    const old = /さま|様/u.test(m[2]) && !/[お御]/u.test(left);
    out.push(
      place(
        'father, mother, brother, sister',
        from,
        from + 1,
        shown,
        old ? null : right,
        m[0],
        shown === 'あに' ? { casual: true } : {},
      ),
    );
  }
  return out;
}

const COUNTRY =
  '日本|日系|外国|異国|異邦|中国|韓国|朝鮮|台湾|香港|米国|英国|仏国|独国|印度|西洋|東洋|欧米|西欧|東欧|北欧|南欧|各国|他国|同国|両国|自国|本国|母国|隣国|[ァ-ヶー]{2,}';
const NOT_A_COUNTRY =
  /(?:スタッフ|メンバー|ボランティア|アルバイト|パート|ゲスト|リーダー|ファン|スター|カップル|コンビ|グループ|チーム|クラス|トップ|サポーター|センター|マスコミ|ラジオ|テレビ|テーブル|タイプ|イベント|ペア|ベスト|プラス|マイナス|キロ|メートル|パーセント)$/u;
function personOfACountry(line) {
  const out = [];
  for (const m of line.text.matchAll(
    new RegExp(`(${COUNTRY})人(?![間気口生物類材工体格権員形々])`, 'gu'),
  )) {
    const at = m.index + m[1].length;
    const shown = shownOver(line, at, at + 1);
    if (!shown || shown === 'じん' || NOT_A_COUNTRY.test(m[1])) continue;
    if (shown === 'にん' || shown === 'ひと' || shown === 'びと')
      out.push(
        place('person of a country', at, at + 1, shown, shown === 'にん' ? 'じん' : null, m[0]),
      );
  }
  return out;
}

const DAY_KA = new Set([2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 20, 24]);
const DAYS = [
  '',
  'ついたち',
  'ふつか',
  'みっか',
  'よっか',
  'いつか',
  'むいか',
  'なのか',
  'ようか',
  'ここのか',
  'とおか',
];
const MONTH = { 四: 'しがつ', 七: 'しちがつ', 九: 'くがつ' };
const FIGURE_ALONE = {
  〇: '(?:〇|れい|ぜろ|まる)?',
  一: '(?:いち|いっ)',
  二: 'に',
  三: 'さん',
  四: '(?:よん|よ|し)',
  五: 'ご',
  六: 'ろく',
  七: '(?:なな|しち)',
  八: 'はち',
  九: '(?:きゅう|く)',
};
function dates(line) {
  const out = [];
  const add = (from, to, shown, right, why, more) =>
    out.push(place('dates', from, to, shown, right, why, more));
  for (const m of line.text.matchAll(
    /([0-9０-９]+|[一二三四五六七八九十]+)日(?![本米英中韓朝独仏露伊ごと々])/gu,
  )) {
    const n = numberValue(m[1]);
    const from = m.index;
    const mid = from + m[1].length;
    const left = before(line, from);
    const right = after(line, mid + 1);
    if (!n || n > 31 || /[0-9０-９〇一二三四五六七八九十百千万.．,，第]$/u.test(left)) continue;
    const day = shownOver(line, mid, mid + 1);
    const whole = shownOver(line, from, mid + 1);
    if (/[0-9０-９]/u.test(m[1])) {
      const span = right.startsWith('間') && shownOver(line, mid, mid + 2);
      if (!day && span === 'かかん' && !DAY_KA.has(n)) add(mid, mid + 2, span, 'にちかん', m[0]);
      else if (!day && span === 'にちかん' && n > 1 && n <= 10)
        add(mid, mid + 2, span, 'かかん', m[0]);
      if (!day) continue;
      if (day === 'か' && !DAY_KA.has(n)) add(mid, mid + 1, day, 'にち', m[0]);
      else if (day === 'にち' && DAY_KA.has(n) && n !== 20 && n !== 14 && n !== 24)
        add(mid, mid + 1, day, 'か', m[0]);
      else if (day !== 'か' && day !== 'にち' && !(n === 1 && day === 'ついたち'))
        add(
          mid,
          mid + 1,
          day,
          /^(?:の(?:出|入り|光)|差し|当たり)/u.test(right) ? null : DAY_KA.has(n) ? 'か' : 'にち',
          m[0],
        );
      continue;
    }
    if (!whole) {
      // 日 and 間 share one reading, かかん, under 十七日間
      const long = right.startsWith('間') && shownOver(line, from, mid + 2);
      if (long && n > 10 && !DAY_KA.has(n) && !long.endsWith('にちかん'))
        add(from, mid + 2, long, `${numberReading(n).replace(/なな$/u, 'しち')}にちかん`, m[0]);
      if (
        long &&
        n > 1 &&
        n <= 10 &&
        long.endsWith('にちかん') &&
        !(n === 7 && long === 'しちにちかん')
      )
        add(from, mid + 2, long, `${DAYS[n]}かん`, m[0]);
      continue;
    }
    if (n === 1) {
      const dated = /月$/u.test(left) || /^(?:付|から[一二三四五六七八九十]+日)/u.test(right);
      if (whole === 'ついたち' && !dated)
        add(
          from,
          mid + 1,
          whole,
          /^(?:と(?:十五|１５|15)日|生まれ|づけ|付)|朔/u.test(right) ? null : 'いちにち',
          m[0],
        );
      else if (dated && /^いち(?:にち|じつ)$/u.test(whole))
        add(from, mid + 1, whole, 'ついたち', m[0]);
      else if (!/^(?:いちにち|いちじつ|ひとひ|いっぴ|ついたち)$/u.test(whole))
        add(from, mid + 1, whole, null, m[0]);
    } else if (
      n <= 10 &&
      whole !== DAYS[n] &&
      !(n === 7 && whole === 'なぬか') &&
      !(n === 3 && whole === 'さんじつ')
    )
      add(from, mid + 1, whole, DAYS[n], m[0]);
    else if (n > 10 && !DAY_KA.has(n) && !whole.endsWith('にち'))
      add(from, mid + 1, whole, `${numberReading(n)}にち`, m[0]);
  }
  // 一九四五年 with a reading for every figure, いち きゅう よん ご: a year is read as a number
  for (const m of line.text.matchAll(
    /(?<![〇一二三四五六七八九十百千万億第・.．])[一二三四五六七八九][〇一二三四五六七八九]{2,3}(?=年(?!生|組))/gu,
  )) {
    const from = m.index;
    const mid = from + m[0].length;
    const figures = new RegExp(`^${[...m[0]].map((c) => FIGURE_ALONE[c]).join('')}(?:ねん)?$`, 'u');
    const to = shownOver(line, from, mid) === null ? mid + 1 : mid; // 四年 may share one reading, よねん
    const shown = shownOver(line, from, to);
    if (!shown || !figures.test(shown)) continue;
    const right =
      numberReading(numberValue(m[0])).replace(/よん$/u, 'よ') + (to > mid ? 'ねん' : '');
    out.push(place('years', from, to, shown, right, m[0]));
  }
  for (const m of line.text.matchAll(
    /([0-9０-９]+|[一二三四五六七八九十]+)月(?!見|曜|光|夜|面|齢|影|日)/gu,
  )) {
    const n = numberValue(m[1]);
    const from = m.index;
    const mid = from + m[1].length;
    if (!n || n > 12 || /[0-9０-９〇一二三四五六七八九十百千万.．,，]$/u.test(before(line, from)))
      continue;
    const month = shownOver(line, mid, mid + 1);
    const whole = shownOver(line, from, mid + 1);
    if (/[0-9０-９]/u.test(m[1])) {
      if (month === 'つき' || month === 'げつ') add(mid, mid + 1, month, 'がつ', m[0]);
    } else if (whole?.endsWith('がつ') && MONTH[m[1]] && whole !== MONTH[m[1]])
      add(from, mid + 1, whole, MONTH[m[1]], m[0]);
  }
  return out;
}

const NOT_ALONE = /^(?:前|称|組|乗|制|区|力|三脚|部屋|当た|羽織|芝居|者|分|掛|用|以|様|静|一)/u;
function oneOrTwoPeople(line) {
  const out = [];
  for (const m of line.text.matchAll(/([1１一2２二])人(?![間気口生物類材工格権員形々])/gu)) {
    const from = m.index;
    if (/[0-9０-９〇一二三四五六七八九十百千万億.．,，第]$/u.test(before(line, from))) continue;
    const one = /[1１一]/u.test(m[1]);
    const right = one ? 'ひとり' : 'ふたり';
    const whole = shownOver(line, from, from + 2);
    const person = shownOver(line, from + 1, from + 2);
    const tail = after(line, from + 2);
    if (/[一二]/u.test(m[1])) {
      if (!whole || whole === right) continue;
      if (/^(?:いちにん|ににん)$/u.test(whole) && NOT_ALONE.test(tail)) continue;
      out.push(place('one person, two people', from, from + 2, whole, right, m[0]));
    } else if (person === 'にん' && !NOT_ALONE.test(tail))
      out.push(
        place('one person, two people', from + 1, from + 2, person, 'り', `${m[0]}: ${right}`),
      );
    else if (person && !['にん', 'り', 'ひとり', 'ふたり', 'たり', 'とり'].includes(person))
      out.push(
        place('one person, two people', from + 1, from + 2, person, 'り', `${m[0]}: ${right}`),
      );
  }
  return out;
}

/** 何も なにも. In 何か and 何に the short なん is heard in speech, so those carry `casual`. */
function whatever(line) {
  const out = [];
  for (const m of line.text.matchAll(
    /何(も(?!の)|か(?!月|国|所|条|年|村|町)|に(?!も|でも|せ)|が|を|より|やら|しろ)/gu,
  )) {
    const from = m.index;
    if (shownOver(line, from, from + 1) !== 'なん') continue;
    const casual = /^[かに]/u.test(m[1]);
    out.push(
      place(
        '何 before も, か, に',
        from,
        from + 1,
        'なん',
        'なに',
        m[0],
        casual ? { casual: true } : {},
      ),
    );
  }
  return out;
}

/** 仏 on its own is a buddha: ふつ is France, and only beside other countries. */
function buddha(line) {
  const out = [];
  for (const m of line.text.matchAll(/仏/gu)) {
    const from = m.index;
    if (shownOver(line, from, from + 1) !== 'ふつ') continue;
    const beside = `${before(line, from, 1)}|${after(line, from + 1, 2)}`;
    if (
      /[日英独米伊露中韓西葡欧駐訪在対]\||\|[語軍領英独伊露米訳文人国]|\|(?:大統|政府|外相|首相|紙|[・、][英独伊露米])/u.test(
        beside,
      )
    )
      continue;
    out.push(
      place('仏 on its own', from, from + 1, 'ふつ', null, '仏', {
        options: ['ほとけ', 'ぶつ'],
      }),
    );
  }
  return out;
}

const LINE_OF_TEXT =
  /読|書|文|行目|メモ|ノート|詩|歌|日記|台詞|せりふ|セリフ|字|記|言葉|手紙|原稿|ページ|頁|余白|添え|コード|引用|句|見出し|キャプション|画面|メール|返信|投稿|欄|綴|刻ま|リスト|帳|推敲|削|下書き|印刷|本を|本の|署名|題|説明|感想|つぶや|年表|要約|略歴|唱え|結論|」(?:という|の)?一行|たった一行|一行一行|一行だけ|一行ずつ|最後の一行|最初の一行|冒頭/u;
const PARTY =
  /旅|ガイド|迎え|到着|出発|巡礼|使節|宿|案内|率い|訪れ|訪問|隊|従者|護衛|船|峠|歩い|山道|王|殿様|将軍|僧|弟子|観光|参拝|下山|登山/u;
function oneLineOrParty(line) {
  const out = [];
  for (const m of line.text.matchAll(
    /(?<![一二三四五六七八九十百千第])一行(?!為|動|事|政|列|程|先|き|く|っ(?!て[、。])|け|こ)/gu,
  )) {
    const from = m.index;
    const shown = shownOver(line, from, from + 2);
    if (!shown || shown === 'ひとくだり') continue;
    // the nearest words decide; when both kinds stand near, or neither, a person does
    const near = `${before(line, from, 24)}一行${after(line, from + 2, 24)}`;
    const text = LINE_OF_TEXT.test(near);
    const party = PARTY.test(near) && !/(?:最初|最後|冒頭|」|」という)の?一行/u.test(near);
    const right = text && !party ? 'いちぎょう' : party && !text ? 'いっこう' : null;
    if (shown === right) continue;
    if (shown === 'いちぎょう' && !right) continue;
    out.push(
      place(
        '一行',
        from,
        from + 2,
        shown,
        right,
        '一行',
        right ? {} : { options: ['いちぎょう', 'いっこう'] },
      ),
    );
  }
  return out;
}

const THINGS = {
  一: ['ひと'],
  二: ['ふた'],
  三: ['みっ', 'み'],
  四: ['よっ', 'よ'],
  五: ['いつ'],
  六: ['むっ', 'む'],
  七: ['なな'],
  八: ['やっ', 'や'],
  九: ['ここの'],
};
function countedThings(line) {
  const out = [];
  for (const m of line.text.matchAll(
    /([一二三四五六七八九])つ(?!いて|なが|け|き|く|ぶ|ま(?!で|た)|も(?:り|る))/gu,
  )) {
    const from = m.index;
    if (new RegExp(`[〇${DIGITS}十百千万第]$`, 'u').test(before(line, from))) continue;
    const shown = shownOver(line, from, from + 1);
    if (shown && !THINGS[m[1]].includes(shown))
      out.push(
        place(
          '八つ and its family',
          from,
          from + 1,
          shown,
          THINGS[m[1]].at(
            /^つ(?:切|割|折|裂|角|葉|足|当|辻)/u.test(after(line, from + 1)) ? -1 : 0,
          ),
          m[0],
        ),
      );
  }
  return out;
}

const ALONE = new RegExp(`(?:^|[^${HAN}ァ-ヶー])$`, 'u'); // no kanji and no katakana before it
const RICE =
  /[稲炊飯粒餅藩倉蔵芋魚豆塩酒綿煮]|田畑|備蓄|サトウキビ|飲み物|買い物|高い水準|収穫|年貢|飢饉|凶作|野菜|農|砂糖|ナッツ|大根|キャベツ|味|値段|買い占め|生産|取れ高|古文書|給料|主食/u;

/** The twelfth: words with two right readings, where the words beside them decide. [written, shown, before, after, right] */
// prettier-ignore
const NEIGHBOURS = [
  ['間', 'あいだ', /いつの$/u, /^に/u, 'ま'],
  ['間', 'かん', /いつの$/u, /^に/u, 'ま'],
  ['間', 'あいだ', /あっという$/u, null, 'ま'],
  ['大勢', 'たいせい', null, /^(?:の(?:人|客|観|子|者|仲|友|参|見|女|男|兵|村|学|家|社|職|フ|フ|ボ)|で(?!決|判)|が(?:集|並|詰|押|見|訪|い)|い|集|並|来)/u, 'おおぜい'],
  ['札', 'さつ', null, /^(?:が?(?:貼|下が|掛|かか|立|付|つ|でて)|を(?:貼|下げ|掛|かけ|立|付|つけ|置|さげ|つき|出)|に(?:は|書|「|『)|には|ではなく|の(?:文字|字|「))/u, 'ふだ'],
  ['谷', 'こく', new RegExp(`(?:^|[^${HAN}])$`, 'u'), new RegExp(`^(?:$|[^${HAN}])`, 'u'), 'たに'],
  ['大谷', 'おおや', null, null, 'おおたに', { text: /大谷(?:翔平|選手|投手)/u }],
  ['秋雨', 'しゅうう', null, /^前線/u, 'あきさめ'],
  ['梅雨', 'つゆ', null, /^前線/u, 'ばいう'],
  ['家', 'か', /天皇$/u, null, 'け'],
  ['所', 'しょ', /保健$/u, null, 'じょ'],
  ['市', 'し', /高$/u, /^(?:早苗|内閣|改造|首相|総理|総裁|政権)/u, 'いち'],
  ['市', 'だかし', /高$/u, /^(?:早苗|内閣|改造|首相|総理|総裁|政権)/u, 'いち'],
  ['杯', 'ばい', /[WＷ]$/u, null, 'はい'],
  ['杯', 'ぱい', /[WＷ]$/u, null, 'はい'],
  ['上手', 'かみて', null, /^(?:な|に(?!立|回|向|座|寄|現)|く|だ|です|い|じゃ|で(?!は(?:登|出))|と(?:は|言|褒|ほ))/u, 'じょうず'],
  ['型', 'けい', new RegExp(`(?:^|[^${HAN}ァ-ヶー])$`, 'u'), /^(?:に|を|が|から|の|は|と|で)/u, 'かた'],
  ['型', 'けい', /(?:固定|変動|従来|参加|体験|大|小|中|新|[A-ZＡ-Ｚ])$/u, null, 'がた'],
  ['生', 'なま', null, /^に(?:関|かか)わ/u, 'せい'],
  ['間', 'あいだ', /[松竹梅菊]の$/u, /^[はでにのへ]/u, 'ま'],
  ['種', 'しゅ', /(?:悩み|笑い|問い|戸惑い|話|争い|心配|頭痛|けんか|不安|飯)の$/u, null, 'たね'],
  ['種', 'しゅ', new RegExp(`(?:^|[^${HAN}])$`, 'u'), /^(?:を(?:ま[いきくこかけ]|蒔|植|吹)|も仕掛|ばかりま|が(?:発芽|芽|因)|は芽|として残)/u, 'たね'],
  ['網', 'もう', new RegExp(`(?:^|[^${HAN}ァ-ヶー])$`, 'u'), null, 'あみ'],
  ['階', 'きざはし', /[上下]の$/u, null, 'かい'],
  ['階', 'きざはし', null, /^も/u, 'かい'],
  ['局', 'つぼね', /(?:多くの|各|[るた])$/u, null, 'きょく'],
  ['上品', 'じょうぼん', null, /^[でなに]/u, 'じょうひん'],
  ['風車', 'かざぐるま', /発電の$/u, null, 'ふうしゃ'],
  ['色紙', 'いろがみ', /(?:寄せ書きをした|自画讃の大|サイン入りの)$/u, null, 'しきし'],
  ['表', 'ひょう', null, /^(?:に(?:出|往来)|へ出|の(?:かまど|看板|雪|通り|戸|門))/u, 'おもて'],
  ['表', 'ひょう', /[0-9０-９一二三四五六七八九十]回$/u, null, 'おもて'],
  ['表', 'ひょう', /(?:社会の|紙を)$/u, /^(?:から|に戻)/u, 'おもて'],
  ['今', 'こん', null, /^(?:戸口|自分|将に|まさに)/u, 'いま'],
  ['書物', 'かきもの', null, null, 'しょもつ'],
  ['柔', 'にこや', null, /^か/u, 'やわら'],
  ['上手', 'かみて', /(?:[しえきり]|技術の|腕の)$/u, null, 'じょうず'],
  ['大勢', 'たいせい', /を$/u, null, 'おおぜい'],
  ['一文', 'かずふみ', null, null, 'いちぶん'],
  ['高野', 'たかの', null, /^山/u, 'こうや'],
  ['梅雨前線', 'つゆぜんせん', null, null, 'ばいうぜんせん'],
  ['取り逃', 'とりにが', null, /^[さしすせそ]/u, 'とりのが'],
  ['間', 'あいだ', /(?:長めの|短めの|音楽の|会話の|絶妙な|絶妙の|独特の)$/u, null, 'ま'],
  ['雨', 'う', new RegExp(`(?:^|[^${HAN}]|日)$`, 'u'), /^[がはもにをのでと]/u, 'あめ'],
  ['午', 'うま', null, /^(?:が(?:すぎ|過ぎ)|に近|を(?:すぎ|過ぎ)|すぎ|過ぎ|前|後|ごろ|頃)/u, 'ひる'],
  ['表', 'ひょう', null, /^に赤い井戸/u, 'おもて'],
  ['有', 'う', null, /^(?:$|[（(、。\n])/u, 'あり'],
  ['組', 'くみ', /株式会社[^、。（）()\n]{1,6}$/u, null, 'ぐみ'],
  ['乾', 'いぬい', /乾電池』の『$/u, null, 'かん'],
  ['科', 'とが', /(?:専門の|どの|何|[るた])$/u, null, 'か'],
  ['戦', 'そよ', null, /^[がはもにをのでと]/u, 'いくさ'],
  ['戦', 'そよ', null, /^ごっこ/u, null, { options: ['いくさ', 'せん'] }],
  ['幸', 'さ', null, /^い/u, 'さいわ'],
  ['連', 'つな', /目$/u, null, 'れん'],
  ['未', 'ひつじ', /[「『]$/u, /^[」』]/u, 'み'],
  ['因', 'もと', null, /^なら/u, 'いん'],
  ['海馬', 'うみうま', null, null, 'かいば'],
  ['沢', 'たく', /[「『]$/u, /^[」』]/u, 'さわ'],
  ['床', 'ゆか', null, /^(?:の中|から離れて出)/u, 'とこ'],
  ['床', 'ゆか', /(?:時に|早く|遅く)$/u, /^につ[いくきけ]/u, 'とこ'],
  ['表', 'おもて', /となる$/u, /^を参照/u, 'ひょう'],
  ['開', 'あ', /空の$/u, /^けた(?:場所|土地|所)/u, 'ひら'],
  ['一足', 'ひとあし', /(?:靴|靴下|草履|下駄|ブーツ|スニーカー)を?$/u, null, 'いっそく'],
  ['一対', 'いったい', null, /^[一二三四五六七八九]/u, null, { options: ['いちたい', 'いったい'] }],
  // from the reading by eye of 25 December, each looked up in every place where the same reading is shown
  ['言', 'ゆ', null, /^う/u, 'い'], // the verb is said ゆう and always written いう
  ['入', 'はい', /気に$/u, null, 'い'],
  ['前', 'ぜん', /この$/u, null, 'まえ'],
  ['富士山', 'ふじやま', null, null, 'ふじさん'],
  ['初対面', 'はつたいめん', null, null, 'しょたいめん'],
  ['前世', 'ぜんせい', null, null, 'ぜんせ'],
  ['日', 'ひ', new RegExp(`[${HAN}](?![月朝夕西初天入毎])[${HAN}]$`, 'u'), null, 'び'],
  ['川', 'かわ', /[ァ-ヶー]$/u, null, 'がわ'],
  ['河', 'かわ', /[ァ-ヶー]$/u, null, 'がわ'],
  ['岳', 'たけ', new RegExp(`[${HAN}](?<!焼)$`, 'u'), null, 'だけ'], // 焼岳 is wrong in both halves: a person's
  ['袋', 'ふくろ', /(?:レジ|ビニール|ポリ|ゴミ|ごみ|買い物|収集|金魚|紙|手)$/u, null, 'ぶくろ'],
  ['市場', 'しじょう', /(?:港の|港町の|毎朝|週末|街の|町の小さな|昔ながらの|年末の|デリーの)$/u, null, 'いちば'],
  ['市場', 'しじょう', null, /^(?:に響き渡|で値段を尋ね|を描写)/u, 'いちば'],
  ['一組', 'いちくみ', /(?:^|[^年0-9０-９])$/u, null, 'ひとくみ'],
  ['一株', 'いちかぶ', null, null, 'ひとかぶ'],
  ['米', 'べい', ALONE, /^(?:[やとをがはにもで、]|の(?!国|大統|政府)|一粒)/u, 'こめ', { text: RICE }],
  ['米', 'べい', ALONE, /^(?:[やとをがはにもで]|の(?!国|大統|政府))/u, null, { options: ['こめ', 'べい'] }],
  ['訳', 'わけ', null, /^(?:をいかに|を用意|を聞き|では識別|を手にする|を開けば|でも伝え|が変なん|まで減点|の[質字]|と比べ|を出しやす)/u, 'やく', { text: /翻訳|通訳|外国語|英語|原[典文]|辞書|訳者|経典|仏教|減点/u }],
  ['訳', 'わけ', /[「『]$/u, /^[」』]の字/u, 'やく'],
  ['実', 'じつ', new RegExp(`(?:^|[^${HAN}])$`, 'u'), /^(?:が(?!あ|な[いくか])|ばかり|はみんな|を(?!挙|上げ|あげ|言|い[うえっ]|申|取る)|の(?:入り|多い|一つ|絞り|表面))/u, 'み'],
  ['縁', 'えん', ALONE, /^(?:へ赤く|などに手足|の(?:鋭|厚|かけ)|がまさに|で金魚|を(?:見比べ|ほんの少し|綱渡り)|が(?:少し欠|乾)|や不ぞろい|から黄色)/u, 'ふち'],
  ['額', 'がく', ALONE, /^(?:をつけ|を冷|をおさえ|に(?:タトゥー|汗|手を|しわ)|の(?:冷汗|汗|タオル|第三|すぐ裏|しわ))/u, 'ひたい'],
  ['数', 'すう', ALONE, /^(?:[をがはもの]|で[勝負]|よりも|そのもの|についての)/u, 'かず', { text: /^(?![\s\S]*人称)/u }],
  ['金', 'かね', ALONE, /^(?:の(?:時計|輪|耳環|杯|鎧|冠|延べ棒|指輪|含有|サリー|ドレス|交換)|や(?:銀|宝石)|で(?:模様|飾|継)|と(?:同じ価値|ドル|銀|交換|の交換|結びつ)|を(?:作れ|三十五)|三十五分)/u, 'きん'],
  ['風', 'ふう', ALONE, /^(?:でも[映揺]|に(?:耐え|はためく|吹|揺|舞)|らしい風|というほど)/u, 'かぜ'],
  ['角', 'かど', null, /^(?:に飾りをつけ|を下から上)/u, 'つの'],
  ['都', 'と', ALONE, /^(?:[でのをもまか・]|テノ)/u, 'みやこ', { text: /洛陽|平安京|奈良|長安|帝国|栄え|古代|華やか|天皇|荷札|王/u }],
  ['民', 'みん', ALONE, /^[をはの]/u, 'たみ'],
  ['紅', 'くれない', null, /^(?:は「金|を(?:何度|塗|さ))/u, 'べに'],
  ['辛', 'つら', null, /^(?:い(?:味|もの|物|料理)|くも|さ(?:を強|によって|だけ))/u, 'から'],
  ['業', 'ごう', /至難の$/u, null, 'わざ'],
  ['値', 'あたい', null, /^が(?:つ[いくき]|がた)/u, 'ね'],
  ['房', 'ぼう', ALONE, null, 'ふさ'],
  ['命', 'いのち', /(?:天皇|王|秀吉|将軍|主君|藩主|幕府)の$/u, /^(?:を受け|で|によ)/u, 'めい'],
  ['便', 'びん', /(?:感染した人の|黒っぽい)$/u, null, 'べん'],
  ['巻', 'まき', null, /^を重ね/u, 'かん'],
  ['札', 'さつ', ALONE, /^(?:の外|を(?:頼|払い取)|と(?:とも|もに)|、あれ|か青い|みたい)/u, 'ふだ'],
  ['札', 'さつ', /(?:青い|白い)$/u, null, 'ふだ'],
  ['要', 'よう', /の$/u, /^となる/u, 'かなめ'],
  ['異', 'こと', null, /^を唱/u, 'い'],
  ['緒', 'いとぐち', null, /^に就/u, 'しょ'],
  ['版', 'ばん', ALONE, null, 'はん'],
  ['色', 'いろ', null, /^・受・想/u, 'しき'],
  ['今日', 'きょう', null, /^(?:では|に(?:至|つなが|伝わ)|の(?:水準|社会|世界))/u, 'こんにち'],
  ['通', 'かよ', /(?:筋[がの]|血管が|背骨が|意見が|名の|キツネが|人々が|人や車が|すでに)$/u, /^っ/u, 'とお'],
  ['開', 'ひら', /(?:穴[がの]|戸が|がらりと|扉が|窓、|窓が|しか|夜遅くまで|いつも|口が)$/u, /^い/u, 'あ'],
  ['行', 'い', /(?:生産も|貸し出しも|に対して|月間中に|教会が)$/u, /^っ/u, 'おこな'],
  ['行', 'い', /[0-9０-９]日に$/u, /^ったと発表/u, 'おこな'],
  ['行', 'おこな', null, /^ったり来たり/u, 'い'],
  ['被', 'かぶ', /(?:損失|被害|損害|迷惑|不利益)を$/u, null, 'こうむ'],
  ['下', 'もと', /木の$/u, null, 'した'],
  ['間', 'あいだ', null, /^(?:の取り方|を(?:取|置|意識))/u, 'ま'],
  ['間', 'ま', /(?:ない|その)$/u, /^も(?!な)/u, 'あいだ'],
  ['間', 'ま', ALONE, /^にある/u, 'あいだ'],
  ['方', 'ほう', /(?:多くの|外国の|十代の|シャツの|お年寄りの|高齢の|ご年配の)$/u, /^[がはに、もを]/u, 'かた'],
  ['降', 'お', null, /^り(?:続|始|出|しき|やま|積)/u, 'ふ'],
  ['何', 'なん', null, /^(?:と何|気[なに])/u, 'なに'],
  ['真', 'しん', null, /^に受け/u, 'ま'],
  ['中', 'なか', ALONE, /^[くぐ]らいの/u, 'ちゅう'],
  ['寒気', 'さむけ', /強い$/u, null, 'かんき'],
  ['生', 'なま', ALONE, /^(?:と死|が続くという|の(?:問題に|選択|根底)|そのもの|を(?:支え|縛|つな|自分で引き|より好|指し))/u, 'せい'],
  ['生', 'なま', /(?:次の|昔の|快い|現在の)$/u, null, 'せい'],
  ['生', 'なま', null, /^・老・病/u, 'しょう'],
  ['金', 'きん', ALONE, /^を(?:振り込|だまし|引き出)/u, 'かね'],
  ['下', 'もと', /(?:[一二三四五六七八九]つ|窓の|灰の|皮膚の)$/u, null, 'した'],
  ['市', 'し', ALONE, /^(?:も開かれ|が(?:立|開かれ))/u, 'いち'],
  ['表', 'ひょう', null, /^の意味だけ/u, 'おもて'],
  ['年', 'ねん', new RegExp(`(?:^|[^${HAN}ァ-ヶー0-9０-９])$`, 'u'), /^ごと/u, 'とし'],
  ['軽々', 'けいけい', null, /^と/u, 'かるがる'],
  ['鶏', 'にわとり', null, /^(?:の(?:もも|むね|唐|から)|肉)/u, 'とり'],
  ['瞬く間', 'しばたたくあいだ', null, null, 'またたくま'],
  ['一課', 'いちか', null, null, 'いっか'],
  ['清', 'きよし', ALONE, /^[がはにか]/u, 'しん', { text: /戦争|条約|王朝|皇帝/u }],
  ['蓮', 'れん', null, /^(?:の[花葉]|ノ空|は、少しも)/u, 'はす'],
  ['御釈迦', 'ごしゃか', null, null, 'おしゃか'],
  ['意気込', 'いきこ', null, null, 'いきご'],
  // after another word the first sound turns: 後継者不足 ぶそく, 予定通り どおり, 野菜作り づくり, 朝食代わり がわり
  ['不足', 'ふそく', new RegExp(`[${HAN}ァ-ヶー](?<!過)$`, 'u'), null, 'ぶそく'],
  ['通', 'とお', new RegExp(`[${HAN}](?<![何数十百千${DIGITS}])$`, 'u'), /^り(?!過|抜|か|ま)/u, 'どお'],
  ['好', 'す', new RegExp(`[${HAN}ァ-ヶー](?<![大位])$`, 'u'), /^き/u, 'ず'],
  ['作', 'つく', new RegExp(`(?:[${HAN}ァ-ヶー]|梅干し)$`, 'u'), /^り(?!方|出|上|直|替|話|分)/u, 'づく'],
  ['代', 'か', new RegExp(`[${HAN}ァ-ヶー]$`, 'u'), /^わり/u, 'が'],
  ['沿', 'そ', new RegExp(`[${HAN}ァ-ヶー]$`, 'u'), /^い/u, 'ぞ'],
  ['係', 'かかり', /(?:レジ|フロント|受付|案内|会計|世話)$/u, null, 'がかり'],
  ['玉', 'たま', /(?:ガラス|ビー|シャボン|円)$/u, null, 'だま'],
  ['付', 'つ', /[日月年]$/u, /^け/u, 'づ'],
  ['日', 'にち', /(?:通知|開始|終了|締切|発表|発売|誕生|支払)$/u, null, 'び'],
  // words that begin with a number
  ['一球', 'いちきゅう', null, null, 'いっきゅう'],
  ['一間', 'いちけん', null, null, 'いっけん'],
  ['一皿', 'いちさら', null, null, 'ひとさら'],
  ['一コマ', 'いちこま', null, null, 'ひとこま'],
  ['一冬', 'いちふゆ', null, null, 'ひとふゆ'],
  ['一種', 'いちしゅ', null, /^(?!類)/u, 'いっしゅ'],
  ['一月', 'いちがつ', null, /^(?:ばかり|ほど|あまり|余り|足らず|も[たしす])/u, 'ひとつき'],
  ['一言添', 'いちいいそ', null, null, 'ひとことそ'],
  ['一思いに', 'いちおもいに', null, null, 'ひとおもいに'],
  ['一と思いに', 'いちとおもいに', null, null, 'ひとおもいに'],
  ['一苦労', 'いちくろう', null, null, 'ひとくろう'],
  ['一区切り', 'いちくぎり', null, null, 'ひとくぎり'],
  ['一突き', 'いちつき', null, null, 'ひとつき'],
  ['一飛び', 'いちとび', null, null, 'ひととび'],
  ['一文字', 'いちもじ', null, /^に(?:消え|結|伸び|並|引|切|閉|裂|飛|進|突)/u, 'いちもんじ'],
  ['一文字', 'いちもじ', null, null, 'ひともじ'],
  ['一日中', 'いちにちちゅう', null, null, 'いちにちじゅう'],
  ['一年中', 'いちねんちゅう', null, null, 'いちねんじゅう'],
  ['一般人', 'いっぱんにん', null, null, 'いっぱんじん'],
  ['一酸化炭素', 'いちさんかたんそ', null, null, 'いっさんかたんそ'],
  ['一片', 'いちへん', null, null, null, { options: ['いっぺん', 'ひとかけ', 'ひとひら'] }],
  ['二組', 'にくみ', null, /^に[分別]/u, 'ふたくみ'],
  ['三日月', 'みっかつき', null, null, 'みかづき'],
  ['四方八方', 'しかたはっぽう', null, null, 'しほうはっぽう'],
  ['四拍子', 'よんひょうし', null, null, 'よんびょうし'],
  ['七面鳥', 'ななめんとり', null, null, 'しちめんちょう'],
  ['十五夜', 'じゅうごよる', null, null, 'じゅうごや'],
];
/** Every place where a row of the table holds and this reading of the row is shown: the faulty one, or its answer. */
function tableAt(line, which) {
  const out = [];
  for (const [written, bad, left, right, answer, { text = null, options } = {}] of NEIGHBOURS) {
    const reading = which === 'answer' ? answer : bad;
    if (!reading || (text && !text.test(line.text))) continue;
    for (
      let from = line.text.indexOf(written);
      from >= 0;
      from = line.text.indexOf(written, from + 1)
    ) {
      const to = from + written.length;
      if (shownOver(line, from, to) !== reading) continue;
      // 三十一文字 is another number
      if (NUMBER_FIRST.test(written) && NUMERAL.test(before(line, from, 1))) continue;
      if (left && !left.test(before(line, from))) continue;
      if (right && !right.test(after(line, to))) continue;
      out.push({ written, from, to, reading, answer, more: options ? { options } : {} });
    }
  }
  return out;
}
const neighbours = (line) =>
  tableAt(line, 'bad').map(({ written, from, to, reading, answer, more }) =>
    place('the words beside it', from, to, reading, answer, written, more),
  );

export const RULES = [
  numberAndCounter,
  countedGods,
  weekdayInBrackets,
  familyBeforeSan,
  personOfACountry,
  dates,
  oneOrTwoPeople,
  whatever,
  buddha,
  oneLineOrParty,
  countedThings,
  neighbours,
];

/* ── one question to the dictionary ────────────────────────────────────────────────────────────────────────────── */

/** The app's own dictionary (prototypes/corridor/data/share_alike/dict-v2) is a selection of JMdict, 70,000 entries of
 * 218,000: it knows 種 as たね and not as しゅ. So the question also goes to `also`, the readings the full JMdict adds
 * for words on our own pages (scripts/desk/readings-examples.json), or to the full JMdict itself where it lies at hand. */
export function openDictionary(corridor, { also = {}, jmdict = null } = {}) {
  const { entries } = readJson(join(corridor, 'data/share_alike/dict-v2/index.json'));
  const { kanji } = readJson(join(corridor, 'data/share_alike/kanji.json'));
  const dictionary = makeDictionary(entries, Object.values(kanji));
  for (const [written, readings] of Object.entries(also))
    for (const r of readings) dictionary.add(written, r);
  if (jmdict) {
    const xml = gunzipSync(readFileSync(jmdict)).toString('utf8');
    for (const [, entry] of xml.matchAll(/<entry>(.*?)<\/entry>/gsu)) {
      const written = [...entry.matchAll(/<keb>(.*?)<\/keb>/gu)].map((m) => m[1]);
      for (const [, r] of entry.matchAll(/<r_ele>(.*?)<\/r_ele>/gsu)) {
        if (r.includes('<re_nokanji/>')) continue;
        const only = [...r.matchAll(/<re_restr>(.*?)<\/re_restr>/gu)].map((m) => m[1]);
        for (const w of only.length ? only : written)
          dictionary.add(w, /<reb>(.*?)<\/reb>/u.exec(r)[1]);
      }
    }
  }
  return dictionary;
}

export function makeDictionary(entries, kanji = []) {
  const words = new Map();
  const common = new Set();
  const add = (written, reading) => {
    if (!words.has(written)) words.set(written, new Set());
    words.get(written).add(hira(reading));
  };
  for (const e of entries) {
    e[4].forEach((written, w) => {
      if (e[8]) common.add(written);
      e[5].forEach((reading, k) => {
        const scope = e[11]?.[k] ?? 0;
        if (scope === 0 || (Array.isArray(scope) && scope.includes(w))) add(written, reading);
      });
    });
  }
  const signs = new Map();
  for (const k of kanji) {
    const all = new Set();
    for (const r of [...(k.on ?? []), ...(k.kun ?? [])]) {
      const kana = hira(r).replace(/-/gu, '');
      all.add(kana.split('.')[0]);
      all.add(kana.replace('.', ''));
    }
    signs.set(k.c, all);
  }
  return { words, signs, common, add };
}

const VOICED = Object.fromEntries(
  [...'かきくけこさしすせそたちつてと'].map((c) => [c, String.fromCharCode(c.charCodeAt(0) + 1)]),
);
/** How a word may sound inside a longer one: 会社 がいしゃ after another word, 学 がっ before one. */
function* insideAWord(reading, joinedLeft, joinedRight) {
  const heads = [reading];
  if (joinedLeft) {
    if (VOICED[reading[0]]) heads.push(VOICED[reading[0]] + reading.slice(1));
    if (P[reading[0]])
      heads.push(P[reading[0]] + reading.slice(1), B[reading[0]] + reading.slice(1));
  }
  for (const h of heads) {
    yield h;
    if (joinedRight && h.length > 1 && /[つちくき]$/u.test(h)) yield `${h.slice(0, -1)}っ`;
  }
}

const PLAIN = {
  え: 'う',
  け: 'く',
  げ: 'ぐ',
  せ: 'す',
  て: 'つ',
  ね: 'ぬ',
  べ: 'ぶ',
  め: 'む',
  れ: 'る',
};
/** 書ける is not in the dictionary, 書く is. */
function potential(written, dictionary) {
  const end = /([えけげせてねべめれ])る$/u.exec(written)?.[1];
  const plain = end && dictionary.words.get(written.slice(0, -2) + PLAIN[end]);
  return (
    plain &&
    new Set(
      [...plain].filter((r) => r.endsWith(PLAIN[end])).map((r) => `${r.slice(0, -1)}${end}る`),
    )
  );
}

/** Every reading the dictionary allows for a word as it is written here: 持っ of 持つ (もつ) is もっ, 弱 of 弱い よわ. */
function readingsOf(word, dictionary) {
  const out = new Set(dictionary.words.get(word.s));
  const base =
    word.b === word.s ? null : (dictionary.words.get(word.b) ?? potential(word.b, dictionary));
  if (base) {
    let same = 0;
    while (same < word.s.length && same < word.b.length && word.s[same] === word.b[same]) same += 1;
    const [tail, baseTail] = [hira(word.s.slice(same)), hira(word.b.slice(same))];
    // 戦 standing alone is never the そよ of 戦ぐ: only る and い may be left out (着 of 着る, 弱 of 弱い)
    if (same && !KANJI.test(tail) && (tail || !/^[うくぐすつぬぶむ]$/u.test(baseTail)))
      for (const r of base)
        if (r.endsWith(baseTail)) out.add(r.slice(0, r.length - baseTail.length) + tail);
    if (word.b.endsWith('来る'))
      for (const r of base)
        for (const c of ['き', 'こ', 'く'])
          out.add(r.replace(/くる$/u, '') + c + word.s.slice(word.b.length - 1));
  }
  // にっぽん and にほん are both right, in every compound
  for (const r of [...out]) if (r.startsWith('にほん')) out.add(`にっぽん${r.slice(3)}`);
  return out;
}

/** 脱炭素 is said だったんそ, whichever way the dictionary writes its つ. */
const soft = (kana) => kana.replace(/っ/gu, 'つ');
/** 中原 なかはら beside the plain ちゅうげん: two kanji read by the kanji's own readings, ending as surnames end. */
const SURNAME =
  /^.[田川山野原谷村井本口島崎藤木森林沢澤橋岡尾上下中内倉塚浦岸坂部辺江津池石水屋宮]$/u;
const readByItsKanji = (written, shown, { signs }) =>
  [...(signs.get(written[0]) ?? [])].some(
    (a) =>
      shown.startsWith(a) &&
      [...(signs.get(written[1]) ?? [])].some((b) =>
        [...insideAWord(b, true, false)].includes(shown.slice(a.length)),
      ),
  );

/** 折りたたみ傘 かさ and がさ are the same but for the voiced sound. */
const unvoiced = (kana) => kana.normalize('NFD').replace(/[\u3099\u309a]/gu, '');

const NUMERAL = new RegExp(`[0-9０-９〇${DIGITS}十百千万億兆何数幾]$`, 'u');
const NUMBER_FIRST = new RegExp(`^[0-9０-９〇${DIGITS}十百千万億兆]`, 'u');
const FIGURE = {
  〇: 'れい|ぜろ|まる',
  一: 'いち|いっ|ひと',
  二: 'に|ふた',
  三: 'さん|み',
  四: 'よん|よ|し',
  五: 'ご|いつ',
  六: 'ろく|ろっ|む',
  七: 'なな|しち',
  八: 'はち|はっ|や',
  九: 'きゅう|く|ここの',
  十: 'じゅう|じゅっ|じっ|とお',
  百: '[ひびぴ]ゃ[くっ]',
  千: '[せぜ]ん',
  万: 'まん',
  億: 'おく',
  兆: 'ちょう',
};
/** 二十一人 begins にじゅう, 八百 はっぴゃく: how the first numeral of a word may begin. */
const numberParts = (written) => {
  const first = numberValue(written[0]);
  if (!first) return null;
  const heads = [
    numberReading(first),
    ONES[first],
    {
      1: 'いっ',
      4: 'よ',
      6: 'ろっ',
      7: 'しち',
      8: 'はっ',
      9: 'く',
      10: 'じゅっ',
      100: 'ひゃっ',
    }[first],
  ];
  heads.push(
    {
      1: 'ひと',
      2: 'ふた',
      3: 'み',
      4: 'よっ',
      5: 'いつ',
      6: 'む',
      7: 'なな',
      8: 'や',
      9: 'ここの',
      10: 'とお',
    }[first],
  );
  return heads.filter(Boolean);
};
/** Beside a station, a title or a list of names the reading may be a name's: 放出 the station is はなてん. */
const NAME_BEFORE = /(?:駅|線|市|区|町|県|郡|州|・|&|第|作：|著：|氏|[～〜])$/u;
const NAME_AFTER =
  /^(?:駅|線|市|区|町|村|県|郡|川|山|寺|神社|城|港|橋|[～〜]|間・|氏|さん|君|くん|さま|様|殿|選手|監督|投手|教授|博士|議員|大臣|首相|知事|社長|容疑者|被告|（[^）]{0,12}[）ー・])/u;

const AFFIX =
  /[〇一二三四五六七八九十百千万億兆第各同約全毎本今当昨来翌前後元両数計他新旧副総現故諸某非不無未再最超大小中上下内外東西南北左右的者性化用型式系力費料率量店員長会社部課室局省庁県府都市区町村郡州国人名氏様殿君家族語字文書法品物機器車線駅港橋川山海湖島寺院館園場所地点間時分秒日月年度期回目番号版巻章節項条級段階層面側端先元別毎等類種属科門綱界帯圏域]/u;
const SMALL_WORD = /[何幾又皆御或此其是我私唯亦頃位終各両毎]/u;
/** Two single kanji side by side, in no word the dictionary knows: names mostly. */
function cutInTwo(text, word, next, { words: known }) {
  if (
    !next ||
    word.s.length !== 1 ||
    next.s.length !== 1 ||
    word.to !== next.from ||
    word.reviewed ||
    next.reviewed
  )
    return false;
  if (
    AFFIX.test(word.s) ||
    AFFIX.test(next.s) ||
    SMALL_WORD.test(word.s) ||
    SMALL_WORD.test(next.s)
  )
    return false;
  for (let from = Math.max(0, next.from - 3); from <= next.from; from += 1)
    for (let to = Math.max(from + 2, word.to); to <= from + 5; to += 1)
      if (known.has(text.slice(from, to))) return false;
  return true;
}

/** `wrong` when the dictionary has one reading for this everyday word, and it is another one; else `ask`. */
export function askDictionary(line, dictionary) {
  const out = [];
  const tally = { asked: 0, known: 0, unknown: [] };
  const words = line.words.filter((w) => KANJI.test(w.s));
  const cut = new Set();
  const judge = (from, to, shown, readings, written) => {
    const [left, right] = [before(line, from), after(line, to)];
    const surname = SURNAME.test(written) && readByItsKanji(written, shown, dictionary);
    const maybeAName = surname || NAME_BEFORE.test(left) || NAME_AFTER.test(right);
    const quoted = written.length === 1 && /[「『〈《（(・]$/u.test(left);
    const [only] = readings;
    // a longer word that only lacks its voiced sound is no other word and no name
    const plain =
      dictionary.common.has(written) ||
      (written.length > 2 && unvoiced(shown) === unvoiced(only ?? ''));
    const sure = readings.size === 1 && plain && !maybeAName && !quoted;
    return place('the dictionary', from, to, shown, sure ? only : null, written, {
      options: [...readings],
    });
  };
  words.forEach((word, i) => {
    const shown = shownOver(line, word.from, word.to);
    if (word.reviewed || !shown || !/^[ぁ-んー]+$/u.test(shown)) return;
    tally.asked += 1;
    const [left, right] = [before(line, word.from, 1), after(line, word.to, 1)];
    // a number and what it counts are the rules' work, and so are a weekday in brackets and お父さん
    if (NUMBER_FIRST.test(word.s) && !NUMERAL.test(left)) {
      // the rules know 一本 and 十分; 十三 じゅうぞう and 一対 いったい are the dictionary's
      const readings = dictionary.words.get(word.s);
      const onlyFigures = [...word.s].every((c) => FIGURE[c]);
      const figures =
        onlyFigures && new RegExp(`^${[...word.s].map((c) => `(?:${FIGURE[c]})`).join('')}$`, 'u');
      const fits =
        !readings ||
        [...readings].some((r) => soft(r) === soft(shown)) ||
        /^[つ日月]/u.test(right) || // 八つ, 二十日, 四月: the rules' work
        (figures ? figures.test(shown) : numberParts(word.s)?.some((r) => shown.startsWith(r)));
      if (!fits) out.push(judge(word.from, word.to, shown, readings, word.s));
      tally.known += 1;
      return;
    }
    const parent = FAMILY[word.s]?.right === shown && /^[さちま様]/u.test(right);
    if (parent || NUMERAL.test(left) || (WEEKDAY[word.s] === shown && /[（(・、]/u.test(left))) {
      tally.known += 1;
      return;
    }
    const joinedLeft = KANJI.test(left) || /[ァ-ヶーおご]/u.test(left);
    const joinedRight = KANJI.test(right);
    // the longer word it stands in: 社会|人 is 社会人, 瞬く|間 is 瞬く間
    for (const [a, z] of [
      [i - 1, i + 1],
      [i - 1, i],
      [i, i + 1],
      [i - 2, i],
      [i, i + 2],
    ]) {
      const [first, last] = [words[a], words[z]];
      if (!first || !last || first === last || NUMERAL.test(before(line, first.from, 1))) continue;
      if (words.slice(a, z + 1).some((w, k, span) => k && w.from !== span[k - 1].to)) continue;
      const long = { s: line.text.slice(first.from, last.to) };
      long.b = long.s;
      if (NUMBER_FIRST.test(long.s) || !dictionary.words.has(long.s)) continue;
      const readings = readingsOf(long, dictionary);
      const together = shownOver(line, first.from, last.to);
      if (together && [...readings].some((r) => soft(r) === soft(together))) {
        tally.known += 1;
        return;
      }
      if (together && z === i && !words.slice(a, z).some((w) => w.reviewed)) {
        out.push(judge(first.from, last.to, together, readings, long.s));
        return;
      }
    }
    // 建|英, 歩|夢, 降|幡: a name cut into single kanji, each with a reading of its own. Asked once for each piece
    const next = words[i + 1];
    if (cutInTwo(line.text, word, next, dictionary)) {
      const pair = word.s + next.s;
      const reading = shown + (shownOver(line, next.from, next.to) ?? '');
      if (!cut.has(pair))
        out.push(
          place('the dictionary', word.from, next.to, reading, null, pair, {
            options: [],
          }),
        );
      cut.add(pair);
    }
    const known = readingsOf(word, dictionary);
    // a kanji that is no word by itself still has its readings
    const only = !known.size && word.s.length === 1 && dictionary.signs.get(word.s);
    if (only) for (const r of only) known.add(r);
    if (!known.size) {
      tally.unknown.push({
        from: word.from,
        to: word.to,
        written: word.s,
        shown,
      });
      return;
    }
    // one kanji inside a longer word may take any reading the kanji has: 省 しょう in 環境省
    const inside = joinedLeft || joinedRight;
    if (word.s.length === 1 && inside)
      for (const r of dictionary.signs.get(word.s) ?? []) known.add(r);
    // old spelling, 行うて (おこのうて) for 行って
    const oldTe =
      /う$/u.test(word.s) && /^[てた]/u.test(right) && /[おこそとのほもよろ]う$/u.test(shown);
    if (
      oldTe ||
      [...known].some((r) =>
        [...insideAWord(r, joinedLeft, joinedRight)].some((x) => soft(x) === soft(shown)),
      )
    ) {
      tally.known += 1;
      return;
    }
    const f = judge(word.from, word.to, shown, known, word.s === word.b ? word.s : word.b);
    if ((inside || only) && f.right) Object.assign(f, { right: null, verdict: 'ask' });
    out.push(f);
  });
  return { found: out, tally };
}

/* ── one line, both steps ──────────────────────────────────────────────────────────────────────────────────────── */

/** Signs that a text is in old Japanese, where today's readings mislead (住まひ is すまい, not じゅうまひ). */
const OLD = new RegExp(
  `[ゐゑヰヱ]|[${HAN}](?:ヲ|ヘ|ハ|ニ(?!ュ))|けり[。、」]|べし|[${HAN}ま]ひ[、。はしたて]|なり。|[れけへめ]り。|ぬ。|にけ[りる]|らむ|けむ`,
  'gu',
);
export const isOldJapanese = (text) => {
  const signs = text.match(OLD)?.length ?? 0;
  return signs > 2 && signs / text.length > 0.01;
};

/**
 * `mended` are spans [from, to) the reader draws in its own way. `decided` are the answers a person has given for this
 * piece or card: { written, reading }, or { old: true } once an old text has been read through.
 */
export function checkLine(line, dictionary = null, { mended = [], decided = [] } = {}) {
  const all = RULES.flatMap((rule) => rule(line));
  const asked = dictionary ? askDictionary(line, dictionary) : { found: [], tally: null };
  const touches = (a, b) => a.from < b.to && b.from < a.to;
  // one place, one line in the list: a rule knows the answer better than the dictionary does. And where the table's
  // answer already stands the dictionary is not asked: 筋の通った is とおった, though the cutter files it under 通う
  const settled = asked.found.length ? tableAt(line, 'answer') : [];
  const isSettled = (f) =>
    settled.some(
      (g) =>
        touches(f, g) && !KANJI.test(line.text.slice(f.from, g.from) + line.text.slice(g.to, f.to)),
    );
  for (const f of asked.found) if (!all.some((g) => touches(f, g)) && !isSettled(f)) all.push(f);
  const found = [];
  const onTheWay = [];
  for (const f of all.sort((a, b) => a.from - b.from || a.to - b.to)) {
    f.written = line.text.slice(f.from, f.to);
    f.context =
      `${before(line, f.from, 8)}[${f.written}|${f.shown}]${after(line, f.to, 8)}`.replace(
        /\n/gu,
        ' ',
      );
    const answer = decided.find((d) => d.written === f.written);
    if (answer?.reading === f.shown) continue;
    if (answer) Object.assign(f, { right: answer.reading, verdict: 'wrong' });
    if (mended.some((m) => touches(f, m))) onTheWay.push(f);
    else if (!found.some((g) => touches(f, g))) found.push(f);
  }
  if (isOldJapanese(line.text) && !decided.some((d) => d.old))
    found.unshift({
      ...place('old Japanese', 0, 0, '', null, ''),
      written: '',
      context: line.text.slice(0, 24).replace(/\n/gu, ' '),
    });
  return { found, mended: onTheWay, tally: asked.tally };
}

/* ── where the readings are stored ─────────────────────────────────────────────────────────────────────────────── */

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** A piece as the reader draws it. Spaces are left out; a new paragraph stays a break, so no rule reads across it. */
export function pageLine(body, calendar = null) {
  const segments = [];
  const words = [];
  const starts = [];
  const breaks = new Set(body.paras ?? []);
  let at = 0;
  const push = (t, r) => {
    segments.push([t, r]);
    at += t.length;
  };
  body.tokens.forEach((token, i) => {
    if (i && breaks.has(i)) push('\n', '');
    const from = at;
    for (const { t, r } of token.f ?? [{ t: token.s, r: token.r }]) {
      const bare = t.replace(/\n+/gu, '\n').replace(/[^\S\n]+/gu, '');
      if (bare) push(bare, r || '');
    }
    starts.push([from, at]);
    const s = token.s.replace(/\s+/gu, '');
    if (s)
      words.push({
        s,
        b: token.b || s,
        from,
        to: at,
        reviewed: token.rs === 'lexicon',
      });
  });
  const line = makeLine(segments, { words });
  // the dates the reader's calendar draws in its own way, or leaves bare: the stored reading is not shown there
  const plan = calendar?.resolveCalendarReadings(body.tokens, {
    text: body.text,
    breaks: body.paras ?? [],
    rubySource: body.rubySource,
  });
  const slots = plan
    ? calendar.calendarSlots(plan, body.tokens, {
        author: body.rubySource === 'markup',
        breaks,
      })
    : new Map();
  const mended = [...slots.keys()]
    .map((i) => ({ from: starts[i][0], to: starts[i][1] }))
    .filter((m) => m.to > m.from);
  return { line, mended };
}

/** A card as the Study Room draws it: its own readings, with the Study Room's list laid over them. */
export function cardLine(card, tokens, corrections = []) {
  let at = 0;
  const units = (card.ruby ?? []).map(([t, r]) => {
    const u = { t, r, from: at, to: at + [...t].length };
    at = u.to;
    return u;
  });
  const chars = [...units.map((u) => u.t).join('')];
  const spans = corrections
    .map((c) => ({
      from: c.span.start,
      to: c.span.end,
      t: c.surface,
      r: c.reading,
    }))
    .filter((s) => chars.slice(s.from, s.to).join('') === s.t)
    .sort((a, b) => a.from - b.from);
  const segments = [];
  const done = new Set();
  for (const u of units) {
    const over = spans.filter((s) => s.from < u.to && u.from < s.to);
    if (!over.length) {
      segments.push([u.t, u.r]);
      continue;
    }
    let p = u.from;
    for (const s of over) {
      if (p < s.from) segments.push([chars.slice(p, s.from).join(''), '']);
      if (!done.has(s)) segments.push([s.t, s.r]);
      done.add(s);
      p = Math.max(p, Math.min(u.to, s.to));
    }
    if (p < u.to) segments.push([chars.slice(p, u.to).join(''), '']);
  }
  const text = segments.map(([t]) => t).join('');
  const words = [];
  let from = 0;
  for (const [s, b] of tokens ?? []) {
    from = text.indexOf(s, from);
    if (from < 0) break;
    words.push({ s, b: b || s, from, to: from + s.length });
    from += s.length;
  }
  return makeLine(segments, { words: words.length ? words : null });
}

/** Every line of the three shelves: { shelf, id, title, line, mended }. */
export async function* shelves(repo = REPO, only = null) {
  const corridor = join(repo, 'prototypes/corridor');
  const articles = join(corridor, 'data/articles');
  const load = (path) => import(pathToFileURL(join(corridor, path)).href);
  if (!only || only === 'live' || only === 'waiting') {
    const { resolveCalendarReadings } = await load('modules/calendar-readings.mjs');
    const { calendarSlots } = await load('modules/calendar-display.mjs');
    const shelf = (name, folder, rows) => ({ name, folder, rows });
    for (const { name, folder, rows } of [
      shelf('live', articles, readJson(join(articles, 'index.json')).articles),
      shelf(
        'waiting',
        join(articles, 'library-candidates'),
        readJson(join(articles, 'library-candidates/index.json')).candidateRows,
      ),
    ]) {
      if (only && only !== name) continue;
      for (const row of rows) {
        const body = readJson(join(folder, row.file.split('/').at(-1)));
        yield {
          shelf: name,
          id: row.id,
          title: row.title,
          ...pageLine(body, { resolveCalendarReadings, calendarSlots }),
        };
      }
    }
  }
  if (!only || only === 'cards') {
    const { passageReadingRules } = await load(
      'vendor/shared-study-engine/client/player/passage-reading-rules.mjs',
    );
    const corrections = new Map();
    for (const rule of passageReadingRules) {
      const card = JSON.parse(rule.sourceTaskKey)[2];
      corrections.set(card, [...(corrections.get(card) ?? []), rule]);
    }
    for (const deck of DECKS) {
      const { words } = readJson(join(corridor, 'decks', deck, 'deck.json'));
      const tokens = readJson(join(corridor, 'decks', deck, 'tokens.json'));
      for (const word of words)
        for (const card of word.cards)
          yield {
            shelf: 'cards',
            id: card.id,
            title: word.term,
            deck,
            line: cardLine(card, tokens.passages[tokens.cards[card.id]], corrections.get(card.id)),
            mended: [],
          };
    }
  }
}

const HERE = dirname(fileURLToPath(import.meta.url));

/** The planted and the good lines, what a person has decided, and the readings only a larger dictionary knows. */
export function readExamples(path = join(HERE, 'readings-examples.json')) {
  const also = {};
  for (const row of readJson(join(HERE, 'readings-also.json')).readings)
    for (const entry of row.split('、')) {
      const [written, ...readings] = entry.split(' ');
      also[written] = readings;
    }
  return { ...readJson(path), also };
}

/**
 * An example as it is written down: `お[父|ちち→とう]さん` is shown おちちさん and should be おとうさん, and
 * `[仏|ふつ→ほとけ/ぶつ]` may be either. `words` cuts the line as the page or the card does, `言い:言う` with its plain form.
 */
export function readLine({ line, words = '' }) {
  const [shown, mended, faults] = [[], [], []];
  let at = 0;
  for (const [, written, reading, right, plain] of line.matchAll(
    /\[([^|\]]+)\|([^→\]]+)(?:→([^\]]+))?\]|([^[]+)/gu,
  )) {
    const t = written ?? plain;
    shown.push([t, reading ?? '']);
    mended.push([t, right?.split('/')[0] ?? reading ?? '']);
    if (right)
      faults.push({
        from: at,
        to: at + t.length,
        shown: reading,
        right: right.split('/'),
      });
    at += t.length;
  }
  const text = shown.map(([t]) => t).join('');
  const cut = [];
  let from = 0;
  for (const w of words.split(' ').filter(Boolean)) {
    const [word, b = word] = w.length > 1 ? w.split(':') : [w];
    from = text.indexOf(word, from);
    if (from < 0) break;
    cut.push({ s: word, b, from, to: from + word.length });
    from += word.length;
  }
  const options = { words: cut.length ? cut : null };
  return {
    shown: makeLine(shown, options),
    mended: makeLine(mended, options),
    faults,
  };
}

export async function run({
  repo = REPO,
  only = null,
  examples = readExamples(),
  dictionary = null,
} = {}) {
  const dict =
    dictionary ?? openDictionary(join(repo, 'prototypes/corridor'), { also: examples.also });
  const out = {};
  for await (const { shelf, id, title, deck, line, mended } of shelves(repo, only)) {
    const s = (out[shelf] ??= {
      lines: 0,
      readings: 0,
      asked: 0,
      places: [],
      mendedOnTheWay: [],
      unknown: [],
    });
    s.lines += 1;
    s.readings += line.units.filter((u) => u.r && KANJI.test(u.t)).length;
    const decided = (examples.decided ?? []).filter((d) => d.id === id);
    const result = checkLine(line, dict, { mended, decided });
    const name = deck ? { deck, card: id, term: title } : { piece: id };
    const at = (from) => line.text.slice(0, from).replace(/\n/gu, '').length;
    const clean = ({ from, rule, verdict, written, shown, right, context, options, casual }) => ({
      ...name,
      at: at(from),
      rule,
      verdict,
      written,
      shown,
      right,
      ...(right || !options ? {} : { options }),
      ...(casual ? { casual } : {}),
      context,
    });
    s.places.push(...result.found.map(clean));
    s.mendedOnTheWay.push(...result.mended.map(clean));
    s.asked += result.tally.asked;
    // once for each piece: 兵十 へいじゅう is asked about once, not thirty-eight times
    const seen = new Map();
    for (const u of result.tally.unknown) {
      if (decided.some((d) => d.written === u.written && d.reading === u.shown)) continue;
      const key = `${u.written}\t${u.shown}`;
      if (seen.has(key)) seen.get(key).times += 1;
      else
        seen.set(key, {
          ...name,
          at: at(u.from),
          written: u.written,
          shown: u.shown,
          times: 1,
        });
    }
    s.unknown.push(...seen.values());
  }
  return out;
}

export function summary(result) {
  return Object.fromEntries(
    Object.entries(result).map(([shelf, s]) => {
      const names = (rows) => new Set(rows.map((p) => p.piece ?? p.card)).size;
      const wrong = s.places.filter((p) => p.verdict === 'wrong');
      const ask = s.places.filter((p) => p.verdict === 'ask');
      const byRule = {};
      for (const p of s.places) {
        const row = (byRule[p.rule] ??= { wrong: 0, ask: 0 });
        row[p.verdict] += 1;
      }
      return [
        shelf,
        {
          lines: s.lines,
          readings: s.readings,
          wrong: { places: wrong.length, on: names(wrong) },
          heldForAPerson: { places: ask.length, on: names(ask) },
          mendedOnTheWay: s.mendedOnTheWay.length,
          noDictionaryKnows: { words: s.unknown.length, on: names(s.unknown) },
          byRule,
        },
      ];
    }),
  );
}

async function main(argv) {
  const option = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : null);
  const repo = resolve(option('--repo') ?? REPO);
  const examples = readExamples(option('--examples') ?? undefined);
  const dictionary = openDictionary(join(repo, 'prototypes/corridor'), {
    also: examples.also,
    jmdict: option('--jmdict'),
  });
  const result = await run({
    repo,
    only: option('--only'),
    examples,
    dictionary,
  });
  const totals = summary(result);
  for (const [shelf, t] of Object.entries(totals)) {
    console.log(`${shelf}: ${t.lines} read, ${t.readings} readings over kanji`);
    console.log(
      `  plainly wrong ${t.wrong.places} on ${t.wrong.on}, held for a person ${t.heldForAPerson.places} on ${t.heldForAPerson.on}`,
    );
    for (const [rule, n] of Object.entries(t.byRule))
      console.log(`    ${rule}: ${n.wrong} wrong, ${n.ask} to ask`);
  }
  const out = option('--out');
  if (out) {
    const each = (what) => Object.fromEntries(Object.entries(result).map(([k, s]) => [k, s[what]]));
    const found = {
      totals,
      places: each('places'),
      mendedOnTheWay: each('mendedOnTheWay'),
      noDictionaryKnows: each('unknown'),
    };
    writeFileSync(resolve(out), `${JSON.stringify(found, null, 1)}\n`);
  }
  return totals.live?.wrong.places ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exitCode = await main(process.argv.slice(2));
