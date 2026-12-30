/**
 * A word's printed kanji, surface sounds and dictionary connections.
 * Pure. No imports, UI, global dictionary, learner records, or I/O.
 * Offsets are UTF-16 half-open intervals in the supplied word and reading.
 * Only an explicit entry or a complete candidate set can establish identity.
 */
const CONTEXT_HAN = /\p{Unified_Ideograph}/u;
const FORM = /^[\p{Unified_Ideograph}ぁ-ゖァ-ヶー]+$/u;
const SELECTOR = /\p{Variation_Selector}/u;
const KANA = /^[ぁ-ゖァ-ヶー]+$/u;
const contextText = s => typeof s === 'string' && s.length > 0;
const contextOwn = (map, key) => map && Object.hasOwn(map, key) ? map[key] : null;
const contextSequence = n => Number.isSafeInteger(n) && n > 0 ? String(n)
  : typeof n === 'string' && /^[1-9][0-9]*$/u.test(n) ? n : '';
const contextHira = s => contextText(s) && KANA.test(s) ? s.replace(/[ァ-ヶ]/gu, c =>
  String.fromCharCode(c.charCodeAt(0) - 96)) : '';
const kata = s => s.replace(/[ぁ-ゖ]/gu, c => String.fromCharCode(c.charCodeAt(0) + 96));
const empty = value => Array.isArray(value) && value.length === 0;

function literalRows(word) {
  const rows = [];
  let start = 0;
  for (const c of word) {
    const end = start + c.length;
    if (CONTEXT_HAN.test(c)) {
      rows.push({ char:c, start, end, sound:null, keyword:null, also:null });
    } else if (SELECTOR.test(c) && rows.at(-1)?.end === start) {
      const row = rows.at(-1);
      row.char += c;
      row.end = end;
    }
    start = end;
  }
  return rows;
}

// An empty list of appliesToKanji values does NOT license a written form.
// A wildcard is valid only as the sole item. Preserve the source kana in
// sense restrictions, even though the UI may print that reading in katakana.
function allows(list, spelling) {
  return Array.isArray(list) && list.length > 0 && list.every(contextText) &&
    (list.includes('*') ? list.length === 1 : list.includes(spelling));
}

function selection(q, data, yomi) {
  const { details } = data;
  if (!Array.isArray(details) || !details.length || details.length > 64) return null;
  const { sense, word } = q;
  const id = contextSequence(q.seq);
  if (q.seq != null && !id) return null;
  const selected = sense != null;
  const sid = selected ? contextSequence(sense.seq) : '';
  if (selected && (Array.isArray(sense) || !sid || (id && id !== sid) ||
      !Number.isSafeInteger(sense.k) || sense.k < 0 ||
      (sense.senseBase !== undefined && sense.senseBase !== 0))) return null;
  const expected = id || sid;
  if (!expected && data.exhaustive !== true) return null;
  const options = [];
  const ids = new Set();
  for (const detail of details) {
    if (!Array.isArray(detail)) return null;
    const [raw, spellings, readings, senses] = detail;
    const seq = contextSequence(raw);
    if (!seq || ids.has(seq)) return null;
    ids.add(seq);
    if (expected && seq !== expected) continue;
    if (![spellings,readings,senses].every(Array.isArray) ||
        !spellings.every(Array.isArray) || !readings.every(Array.isArray)) return null;
    if (spellings.some(f => !contextText(f[0]) || !Array.isArray(f[2])) ||
        readings.some(r => !contextText(r[0]) || !Array.isArray(r[2]) || !Array.isArray(r[3]))) return null;
    const forms = spellings.filter(f => f[0] === word);
    const sounds = readings.filter(r => contextHira(r[0]) === yomi && allows(r[3], word));
    if (!forms.length || !sounds.length) continue;
    if (forms.length !== 1 || sounds.length !== 1 ||
        !empty(forms[0][2]) || !empty(sounds[0][2])) return null;
    const kana = sounds[0][0];
    for (let k = 0; k < senses.length; k++) {
      if (selected && k !== sense.k) continue;
      const s = senses[k];
      if (!Array.isArray(s) || !Array.isArray(s[1]) || !Array.isArray(s[2])) return null;
      if (allows(s[1],word) && allows(s[2],kana)) options.push({ seq,k,s,spellings });
    }
  }
  if (options.length !== 1) return null;
  const hit = options[0];
  // Defer specialized, marked, figurative, idiomatic and borrowed usages.
  const s = hit.s;
  if (![5,6,7,8,9].every(i => empty(s[i])) || !Array.isArray(s[0]) || !s[0].length ||
      !s[0].every(tag => /^(?:n|adj-(?:i|na|no)|adv|v(?:s(?:-i|-s)?|t|i|1|5[a-z]))$/u.test(tag)) ||
      !Array.isArray(s[10]) || !s[10].length) return null;
  return hit;
}

const VOICE = new Map(Array.from('かきくけこさしすせそたちつてとはひふへほ', (c,i) =>
  [c,'がぎぐげござじずぜぞだぢづでどばびぶべぼ'[i]]));
const SEMI = new Map(Array.from('はひふへほ', (c,i) => [c,'ぱぴぷぺぽ'[i]]));
const geminate = (last, next) => /[ちつ]/u.test(last)
  ? /^[かきくけこさしすせそたちつてとぱぴぷぺぽ]/u.test(next)
  : /[きく]/u.test(last) && /^[かきくけこぱぴぷぺぽ]/u.test(next);

// Each option covers the glyph's portion only. Literal kana after it are
// consumed separately. No greedy stem or partial prefix is returned.
function soundsFor(record, tail, followed, pairSide) {
  if (!Array.isArray(record?.on) || !Array.isArray(record?.kun) ||
      record.on.length + record.kun.length > 96) return [];
  const options = [];
  function base(sound, on, ru = false) {
    if (!sound) return;
    if (!ru) options.push({ sound, on });
    if (pairSide === 1 && (ru || (sound.length >= 2 && /[ちつきく]$/u.test(sound)))) {
      options.push({ sound:(ru ? sound : sound.slice(0,-1)) + 'っ', on,
        before:ru ? 'る' : sound.at(-1) });
    }
    if (pairSide === 2) {
      const voiced = VOICE.get(sound[0]), semi = SEMI.get(sound[0]);
      if (voiced) options.push({ sound:voiced + sound.slice(1), on });
      if (semi) options.push({ sound:semi + sound.slice(1), on, semi:true });
    }
  }
  for (const item of record.on) base(contextHira(item), true);
  for (const item of record.kun) {
    if (!contextText(item)) continue;
    const parts = item.split('.');
    const stem = contextHira(parts[0]);
    if (!stem) continue;
    if (parts.length === 1) base(stem, false);
    else if (parts.length === 2) {
      const suffix = contextHira(parts[1]);
      // Only a complete stem followed by another kanji can lose the
      // ichidan ending. A partial match can silently give its remainder
      // to the next character, even when the whole reading matches.
      const linked = followed && suffix === tail + 'る' && /[いきぎしじちぢにひびぴみりえけげせぜてでねへべぺめれ]$/u.test(tail);
      if (tail && (suffix === tail || linked)) base(stem, false);
      else if (pairSide === 1 && !tail && suffix === 'る') base(stem, false, true);
    }
  }
  const unique = new Map(options.map(o => [JSON.stringify(o),o]));
  return [...unique.values()];
}

function align(word, reading, yomi, rows, kanji) {
  const prefix = contextHira(word.slice(0,rows[0].start));
  if (!yomi.startsWith(prefix)) return null;
  const pair = rows.length === 2 && word === rows[0].char + rows[1].char;
  const choices = rows.map((row,i) => {
    const tail = contextHira(word.slice(row.end, rows[i+1]?.start ?? word.length));
    const options = soundsFor(contextOwn(kanji,row.char),tail,i+1 < rows.length,pair ? i+1 : 0);
    return { tail, options };
  });
  const memo = new Map();
  function paths(i, start) {
    if (i === rows.length) return start === yomi.length ? [[]] : [];
    const key = i + '/' + start;
    if (memo.has(key)) return memo.get(key);
    const { tail, options } = choices[i];
    const result = [];
    const seen = new Set();
    for (const { sound,on,before,semi } of options) {
      if (!yomi.startsWith(sound,start) || (semi && !/[っん]/u.test(yomi[start-1]))) continue;
      const end = start + sound.length;
      if (!yomi.startsWith(tail,end)) continue;
      if (before && (before === 'る' ? !/^[たちつてと]/u.test(yomi.slice(end))
          : !geminate(before,yomi.slice(end)))) continue;
      const label = on ? kata(sound) : sound;
      const keyHere = label + '/' + end;
      if (seen.has(keyHere)) continue;
      seen.add(keyHere);
      for (const suffix of paths(i+1,end+tail.length)) {
        result.push([{ start,end,text:reading.slice(start,end),label }, ...suffix]);
        if (result.length > 1) break;
      }
      if (result.length > 1) break;
    }
    memo.set(key,result);
    return result;
  }
  const matches = paths(0,prefix.length);
  return matches.length === 1 ? matches[0] : null;
}

// read as a whole, although the pieces would happen to add up: 人 is not り, and 手 is not ず
const WHOLE = new Set(['上手 じょうず', '一人 ひとり', '二人 ふたり', '二人とも ふたりとも', '友達 ともだち', '乙女 おとめ', '数寄屋 すきや', '凸凹 でこぼこ']);

/** Which reading each kanji of a word takes, from the dictionary's own readings: null unless there is exactly one way to
 * divide the sound. `said` is the sound in this word, `as` the reading it comes from (ごく in 中国語 is こく). */
export function kanjiSoundsIn(word, reading, kanji) {
  const yomi = contextHira(reading), rows = FORM.test(word || '') ? literalRows(word) : [];
  if (!yomi || !rows.length || rows.length > 6 || WHOLE.has(`${word} ${yomi}`)) return null;
  const parts = align(word, reading, yomi, rows, kanji);
  return parts && parts.map((part, i) => ({ char: rows[i].char, said: contextHira(part.text), as: part.label }));
}

// A connection is only an overlap between independent dictionary fields.
// Neither vocabulary in examples nor free-form substrings license one.
const GENERIC = /^(?:going|gone|come|coming|came|get|getting|make|making|made|take|taking|taken|give|giving|given|thing|things|something|someone|someone's|being|used|using|have|having|that|this|with|from|when|which|where|other|more|some|very|about|into|only|also|over|under|than|will|would|could|should|must)$/u;
const NEGATIVE = /\b(?:no|not|never|neither|nor|without|rather|unlike|lack|lacks|lacking|except|excluding|opposite|absence|instead|against|non|isn't|doesn't)\b/iu;
function term(s) {
  return /^[a-z]{4,20}$/u.test(s) && !GENERIC.test(s) && !NEGATIVE.test(s);
}
// Restricted to places, rather than any occurrence of a preposition. A
// purpose must be an infinitive we can also corroborate in this gloss set.
const PLACES = new Set('school elementary-school kindergarten shrine temple church mosque synagogue station port airport park market university museum hospital office library theatre restaurant bank hotel'.split(' '));
function headTerms(s, glosses) {
  if (!contextText(s) || s.length > 180 || NEGATIVE.test(s)) return [];
  let head = s.trim().toLowerCase();
  const note = / \((?:to|at) (?:a|an|the) ([a-z ]+?)\)$/u.exec(head);
  if (note) {
    const [places,verb,...extra] = note[1].split(' to ');
    const sites = places.split(' or ');
    if (extra.length || sites.length > 2 || sites.some(site => !PLACES.has(site.replace(' ','-')))) return [];
    if (verb && !(term(verb) && glosses.some(([other,kind,tag]) =>
      !kind && !tag && other !== s && !NEGATIVE.test(other) &&
      other.toLowerCase().split(' (')[0].split(/ (?:and|or) /u).some(v => affinity(v,verb) >= 0)))) return [];
    head = head.slice(0,note.index);
  }
  if (/^(?:to )?[a-z]+(?: (?:and|or) (?:to )?[a-z]+)?$/u.test(head)) {
    return head.split(/ (?:and|or) /u).map(w => w.replace(/^to /u,'')).filter(term);
  }
  return [];
}

// Bounded English morphology. These are verb stems, independent of the
// Japanese word or position. Validated against occurrences across all
// sixteen local dictionary shards and the reference glosses. Unseen
// derivations fall back to literal comparison, never to substring matching.
const gerund = new Set(`abandon accompany anchor annoy append armor assist attach attain award back bear beat
beckon belong bend bind blend block board boil boom borrow brew build burn catch
charm chatter cheat clean collect color contain cook cool copy cough counterfeit
cover cross crush defeat defend demand descend disappear discard discuss display
draft draw drift drink dwell enter esteem exist exit explain fasten feel fester fish
flavor flee float flood flourish flow flower foam fold follow foot form fruit garden
gather govern grant greet grind hang harden hatch heal hear heat hold hunt hurry
impart import inherit insert join keep kidnap kill know lacquer lament land lead leap
learn lend level light listen load look lower mail maneuver mark meet melt mend mint
model mould obey occupy offer open overflow overturn overwhelm pack paint part peek
peep pick play poison polish ponder pour press prick print protect push question rank
reach read rear reason record relax rent report rest return ring rock safeguard sail
scatter scold seal search seat segment select sell send shelter shirk shoot show
shrink sing sink sleep smash soak soften sort spawn spell spend spout sprout start
steal steam steer stick stink strain stretch study supply surround sway sweat sweep
swell swing teach think thirst throw tighten touch train understand undress unfold
view vomit wait walk warn wash weaken wear weep wither word wound`.split(/\s+/u));
const dropE = new Set(`advance arrange bathe bottle bundle calculate capsize carve cause chafe chase choose
cleanse collapse continue criticize cruise crumble dance decline desire despise
discipline dislike dissolve double ease engrave fire forge freeze gargle glaze grieve
grope handle hate hide hire house imitate judge leave like live lodge measure mince
mingle move name overcome paste penetrate persevere pierce pipe praise prepare
promote protrude raise receive rejoice replace reside revolve ride rise rouse
sacrifice seethe seize shake shape share slide snake sneeze solve sprinkle squeeze
stage store strangle strike submerge substitute tremble tune urge wane weave welcome
whale wrangle write`.split(/\s+/u));
const double = new Set(`begin chop control equip grip kidnap knit level omit plan ship shrivel shut split
stab step stop swim unravel worship wrap`.split(/\s+/u));
const nominal = new Set(`accumulate agitate alienate annotate calculate celebrate communicate compensate
congratulate congregate create cultivate decorate dedicate desiccate deviate
duplicate eliminate evaluate excavate graduate hesitate humiliate illuminate imitate
incubate indicate instigate intimidate investigate irrigate irritate isolate liberate
manipulate mediate migrate narrate navigate negate operate participate penetrate
refrigerate renovate satiate separate stagnate subjugate translate violate`.split(/\s+/u));
function affinity(token, key) {
  if (key === token) return 0;
  if ((gerund.has(key) && token === key + 'ing') ||
      (dropE.has(key) && token === key.slice(0,-1) + 'ing') ||
      (double.has(key) && token === key + key.at(-1) + 'ing') ||
      (nominal.has(key) && token === key.slice(0,-3) + 'ation')) return 1;
  return -1;
}
function keywords(rows, glosses, meanings) {
  if (typeof meanings !== 'function' || rows.length < 2 ||
      new Set(rows.map(r => r.char)).size !== rows.length || glosses.length > 32) return;
  // Incomplete reference coverage cannot establish exclusive ownership.
  if (glosses.some(g => !Array.isArray(g) || !contextText(g[0]) || NEGATIVE.test(g[0]))) return;
  const lists = [];
  for (const row of rows) {
    let list;
    try { list = meanings(row.char); } catch { return; }
    if (!Array.isArray(list) || list.length === 0 || list.length > 128 || !list.every(v => contextText(v) && v.trim())) return;
    lists.push(list.filter(w => term(w.toLowerCase())));
  }
  const candidates = rows.map(() => new Map());
  function matches(token) {
    const found = [];
    for (let i=0; i<lists.length; i++) {
      for (const value of lists[i]) {
        const key = value.toLowerCase();
        const rank = affinity(token,key);
        if (rank >= 0) found.push({ i,key,value,rank });
      }
    }
    // Another eligible owner of this term vetoes it, including an inflection.
    if (!found.length || found.some(h => h.i !== found[0].i)) return [];
    return found;
  }
  function offer(item, index) {
    const { i,key,value,rank } = item;
    const best = candidates[i].get(key);
    if (!best || rank < best.rank) candidates[i].set(key, { text:value,gloss:index,rank });
  }
  for (let index=0; index<glosses.length; index++) {
    const triple = glosses[index];
    if (!Array.isArray(triple) || triple.length !== 3 || !contextText(triple[0]) ||
        triple[1] !== null || triple[2] !== null || NEGATIVE.test(triple[0])) continue;
    const gloss = triple[0];
    const terms = headTerms(gloss,glosses);
    if (terms.length) {
      for (const token of terms) for (const item of matches(token)) offer(item,index);
      continue;
    }
    // For a literal two-word gloss require an exact hit for BOTH positions
    // in that order. Do not mine a noun phrase for an isolated coincidence.
    if (rows.length !== 2 || !/^[a-z]+ [a-z]+$/iu.test(gloss)) continue;
    const pair = gloss.toLowerCase().split(' ');
    if (!pair.every(term)) continue;
    const hits = pair.map((token,i) => matches(token).filter(h => h.i === i && h.rank === 0));
    if (hits.every(group => group.length)) for (const group of hits) offer(group[0],index);
  }
  for (let i=0; i<rows.length; i++) {
    const choices = [...candidates[i].values()];
    const lowest = Math.min(...choices.map(item => item.rank));
    const top = choices.filter(item => item.rank === lowest);
    if (top.length !== 1) continue;
    const { text,gloss,rank } = top[0];
    rows[i].keyword = { text,gloss,match:rank ? 'inflected' : 'literal' };
  }
}

// A separate, explicitly approved dictionary word, never a claim of shared
// sound, meaning, suitability for practice or an occurrence in the text.
function otherWords(rows, q, hit, data) {
  if (!data.related || !data.dict || (q.aliases != null && !Array.isArray(q.aliases))) return;
  const excluded = new Set([q.word,...(q.aliases || []), ...hit.spellings.map(item => item[0])]);
  for (const row of rows) {
    if (row.keyword) continue;
    const list = contextOwn(data.related,row.char);
    if (!Array.isArray(list)) continue;
    for (const word of list.slice(0,24)) {
      if (!contextText(word) || !FORM.test(word) || !word.includes(row.char) || excluded.has(word) ||
          Array.from(word).length < 2 || Array.from(word).length > 5) continue;
      const rec = contextOwn(data.dict,word);
      if (!rec || (rec.head != null && rec.head !== word) || excluded.has(rec.alt) ||
          !contextHira(rec.r) || rec.r.length > 12) continue;
      row.also = { word,reading:rec.r };
      excluded.add(word);
      if (contextText(rec.alt)) excluded.add(rec.alt);
      break;
    }
  }
}

/**
 * q = {word,reading,seq?,sense?:{seq,k},aliases?,unresolved?,kept?,
 *      span?:{text,start,end}}. An optional span binds to the exact printed
 * word in its display string. Do not pass article token indexes here.
 * data = {details,exhaustive?,kanji,meanings?,related?,dict?}
 * Return null ONLY for the preexisting isolated-kanji path. Otherwise use
 * the returned rows as-is, including nulls. Never fall back to k.m here.
 */
export function resolveKanjiContext(q, data = {}) {
  const word = contextText(q?.word) ? q.word : '';
  const reading = contextText(q?.reading) ? q.reading : '';
  const rows = literalRows(word);
  const view = { word,reading,rows,selected:null,status:'literal' };
  if (!rows.length || q.kept || q.unresolved || word.length > 40 ||
      rows.length > 12 || reading.length > 64 || !FORM.test(word)) return view;
  if (q.span != null) {
    const { text:surface,start,end } = q.span;
    if (!contextText(surface) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
        start < 0 || end <= start || end > surface.length || surface.slice(start,end) !== word ||
        SELECTOR.test(String.fromCodePoint(surface.codePointAt(end) ?? 0))) return view;
  }
  if (rows.length === 1 && rows[0].char === word) return null;
  if (!data) return view;
  const yomi = contextHira(reading);
  if (!yomi) return view;
  const hit = selection(q,data,yomi);
  if (!hit) return view;
  view.selected = { seq:hit.seq,k:hit.k };
  const alignment = align(word,reading,yomi,rows,data.kanji);
  if (!alignment) view.status = 'opaque';
  else {
    view.status = 'aligned';
    rows.forEach((row,i) => { row.sound = alignment[i]; });
    keywords(rows,hit.s[10],data.meanings);
  }
  otherWords(rows,q,hit,data);
  return view;
}
