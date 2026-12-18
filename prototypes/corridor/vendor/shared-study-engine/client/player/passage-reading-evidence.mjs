import {sha256} from '../schema/event.mjs';
import {passageReadingRules} from './passage-reading-rules.mjs';
import {printedPatternReading,splitSourceRuby} from './ruby-segments.mjs';

const byGuid=new Map();
for(const rule of passageReadingRules){const rows=byGuid.get(rule.guid)??[];rows.push(rule);byGuid.set(rule.guid,rows);}

// The selected passage occurrence is an address, not a dictionary answer. Only
// the source text, its aligned publication marks and reviewed reading evidence
// can choose it. Optional dictionary shards must never move a question.
const withheld = reason => Object.freeze({reason,span:null});
const sourceUnit = 'utf16-code-unit';
const foldVoice = value => typeof value==='string' ? value.normalize('NFKC')
 .replace(/[ァ-ヶヽヾ]/gu,c=>String.fromCharCode(c.charCodeAt(0)-96)).normalize('NFC') : '';
const kana = s => !!s && /^[\p{Script=Hiragana}\p{M}ー]+$/u.test(s);
const overlap = (a,b) => a.start<b.end && b.start<a.end;
const inside = (a,b) => b.start<=a.start && a.end<=b.end;
const digestCache = new WeakMap();
function textDigest(entry) {
 const previous=digestCache.get(entry);
 if(previous?.text===entry.ja)return previous.digest;
 const digest=sha256(entry.ja);
 digestCache.set(entry,{text:entry.ja,digest});
 return digest;
}
function reviewedIntervals(entry) {
 const rules=byGuid.get(entry.noteGuid);
 if(!rules)return [];
 const digest=textDigest(entry),bounds=[0],spans=[];
 for(const point of entry.ja)bounds.push(bounds.at(-1)+point.length);
 for(const rule of rules){
  const {start,end,unit}=rule.span;
  if(rule.sourceTaskKey!==entry.taskKey || rule.sourceJaSha256!==digest || unit!=='codepoint' ||
     !(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&start<end&&end<bounds.length) ||
     entry.ja.slice(bounds[start],bounds[end])!==rule.surface)return null;
  spans.push({start:bounds[start],end:bounds[end],voice:foldVoice(rule.reading),rule});
 }
 spans.sort((a,b)=>a.start-b.start);
 return spans.some((row,i)=>i&&row.start<spans[i-1].end)?null:spans;
}
function alignedRows(text,segments) {
 if(segments==null)return [];
 if(!Array.isArray(segments))return null;
 const rows=[];let at=0;
 for(const row of segments){
  if(!Array.isArray(row)||row.length<2||row.length>3)return null;
  const [surface,reading,mark]=row;
  if(typeof surface!=='string'||!surface||!text.startsWith(surface,at)||
     (reading!==null&&typeof reading!=='string')||(row.length===3&&![0,1,2,3].includes(mark)))return null;
  const end=at+surface.length;
  rows.push({start:at,end,mark,voice:foldVoice(reading||surface),literal:!reading});
  at=end;
 }
 return at===text.length?rows:null;
}
// Negative presentation evidence only. Never replace the recorded spelling,
// source reading, lookup pronunciation, review evidence or speech input.
function alignedPublication(entry) {
 const text=entry?.ja;
 if(entry?.manual||entry?.contentReady!==true||entry.contractId!=='vocabulary.read.v1'||
    typeof text!=='string'||
    typeof entry.noteGuid!=='string'||!entry.noteGuid||typeof entry.passageId!=='string'||!entry.passageId||
    entry.taskKey!==JSON.stringify([entry.noteGuid,entry.contractId,entry.passageId])||
    entry.contentRevision!==textDigest(entry))return null;
 const rows=alignedRows(text,entry.rubySegments),rules=reviewedIntervals(entry);
 if(!rows?.length||!rules)return null;
 const target=vocabularyOccurrence(entry).span;
 return target?{text,rows,rules,target}:null;
}
export function publicationRubyHolds(entry) {
 if(typeof entry?.ja!=='string'||!/[1１一]日/u.test(entry.ja))return null;
 const record=alignedPublication(entry);
 return record?heldDayRows(record):null;
}
function heldDayRows({text,rows,rules,target}) {
 const surface=i=>rows[i]?text.slice(rows[i].start,rows[i].end):'';
 const blocked=new Set();
 for(let i=0;i<rows.length;i++){
  const part=surface(i);
  const split=/^[1１一]$/u.test(part)&&surface(i+1)==='日';
  if(!split&&!/^[1１一]日$/u.test(part))continue;
  const last=split?i+1:i,start=rows[i].start,end=rows[last].end;
  const span={start,end};
  if(rows[i].mark||rows[last].mark||overlap(span,target)||rules.some(rule=>overlap(rule,span)))continue;
  const first=rows[i].voice,second=rows[last].voice;
  // Start at a clear clause boundary. 「一日から二日ほど」 can describe
  // a count of days, and 「一日より」 can introduce a comparison.
  const monthStart=rows[i-1]?.start,suffix=surface(last+1);
  const afterFrom=suffix==='から'?text.slice(rows[last+1].end,rows[last+1].end+20):'';
  const from=suffix==='から'&&(
   /^(?![一二三四五六七八九十百千万〇零何数幾半])\p{Script=Han}/u.test(afterFrom)||
   /^[一二三四五六七八九十0-9０-９]{1,3}(?:か|ケ|カ|ヶ|箇)月間/u.test(afterFrom));
  const date=/^(?:今|来|先|再来|先々|翌|当|同)月$/u.test(surface(i-1))&&
   (monthStart===0||/[、。！？「『\n]/u.test(text[monthStart-1]))&&
   (from||suffix==='以降'||suffix==='以後');
  const counted=split?first==='いち'&&second==='にち':first==='いちにち';
  if(date&&counted){blocked.add(start);blocked.add(rows[last].start);continue;}
  if(split||first!=='ついたち')continue;
  // A daily work limit paired with a weekly limit. A calendar date
  // followed by a clock or by an interval is insufficient evidence.
  const before=text.slice(Math.max(0,start-24),start);
  const after=text.slice(end,end+32).replace(/[０-９，]/gu,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0));
  if(!/(?:勤務|労働|就業|稼働)時間(?:を|は)(?:原則として|通常|最大|原則)?$/u.test(before))continue;
  const pair=/^([1-9][0-9]?)時間[、,](?:週|1週間|一週間)(?:に)?([1-9][0-9]{0,2})時間/u.exec(after);
  if(!pair)continue;
  const day=Number(pair[1]),week=Number(pair[2]);
  if(day<=24&&week>=day&&week<=day*7)blocked.add(start);
 }
 return blocked.size?blocked:null;
}

// The printed marker may cover a larger expression than the vocabulary
// head. A literal quantity between two annotated pieces is a hard boundary
// only when one entire piece exactly proves the headword AND its voice.
function subunit(entry,tap,record){
 const {rows,target,rules}=record;
 if(!inside(tap,target)||inside(target,tap)||rules.some(r=>overlap(r,target)))return null;
 const i=rows.findIndex(r=>r.mark===1&&r.start===target.start&&r.end===target.end);
 if(i<0)return null;
 const [surface,reading]=entry.rubySegments[i];
 if(!reading||!/[0-9０-９]/u.test(surface))return null;
 const split=splitSourceRuby(surface,reading,{literalDigits:true}),parts=split.segments;
 if(split.status!=='split'||parts.length!==3||!/^[0-9０-９]+$/u.test(parts[1].surface))return null;
 const heads=parts.filter(p=>p.surface===entry.term&&p.reading&&foldVoice(p.reading)===foldVoice(entry.reading));
 if(heads.length!==1)return null;
 const part=parts.find(p=>target.start+p.start===tap.start&&target.start+p.end===tap.end);
 return {head:part===heads[0],part};
}
export function ownsMarkedToken(entry,tap){
 if(!/[0-9０-９]/u.test(entry?.form||entry?.term||''))return true;
 const record=alignedPublication(entry);
 return !record||subunit(entry,tap,record)?.head!==false;
}

// One source of negative evidence for both the page and its lookup. A
// dictionary phrase can include the disputed day even on a neighbouring tap.
export function publicationLookupBoundary(entry,info,resolved,dictionary){
 const text=entry?.ja,tap=info?.span;
 if(info?.location!=='passage'||info?.source?.context!==text||typeof text!=='string'||
    !/(?:[0-9０-９]|一日)/u.test(text)||tap?.unit!==sourceUnit||
    !Number.isSafeInteger(tap.start)||!Number.isSafeInteger(tap.end)||tap.start<0||tap.end<=tap.start||
    tap.end>text.length||text.slice(tap.start,tap.end)!==info.surface)return null;
 const record=alignedPublication(entry);
 if(!record)return null;
 const {rows,rules,target}=record;
 const chunk=resolved?.kind==='chunk'&&Number.isSafeInteger(resolved.start)&&Number.isSafeInteger(resolved.end)&&
   resolved.start>=0&&resolved.end<=text.length&&inside(tap,resolved)&&
   text.slice(resolved.start,resolved.end)===resolved.surface?resolved:null;
 if(rules.some(rule=>overlap(rule,chunk||tap)))return null;
 const same=(a,b)=>a.start===b.start&&a.end===b.end;
 const unresolved=()=>({target:null,resolved:{kind:'pending',lemma:info.surface},unconfirmed:true});
 const lexical=voice=>{
  if(!kana(voice))return null;
  const word=dictionary?.segments?.(entry,text,'passage')?.find(w=>same(w,tap));
  if(!word?.entryKey||word.surface!==info.surface||word.lemma!==info.surface||
     foldVoice(word.reading)!==voice||(info.source?.field!=null&&info.source.field!=='passage'))return null;
  const exact=dictionary?.resolveExact?.(info.surface,voice,word.entryKey);
  return exact?.kind==='dictionary'&&['JMdict','KANJIDIC2'].includes(exact.source)&&
   exact.lemma===info.surface&&foldVoice(exact.reading)===voice?{target:null,resolved:exact}:null;
 };
 const own=()=>({target:entry,resolved:null});
 const held=heldDayRows(record);
 if(held){
  const disputed=rows.filter(r=>held.has(r.start));
  if(disputed.some(r=>overlap(r,tap)))return unresolved();
  if(chunk&&disputed.some(r=>overlap(r,chunk))){
   if(info.isTarget===true&&same(tap,target))return own();
   return lexical(rows.find(r=>same(r,tap))?.voice)||unresolved();
  }
 }
 const piece=subunit(entry,tap,record);
 if(piece?.head)return info.isTarget===true?own():null;
 if(piece&&!piece.part)return unresolved();
 const outsideHead=piece?.head===false;
 if(outsideHead){
  const exact=lexical(foldVoice(piece.part.reading));
  if(exact)return exact;
 }
 // Morphological phrases sometimes concatenate only the audible pieces,
 // e.g. 8時間 -> じかん. Keep the gloss and parts without a false full voice.
 const parts=chunk?.parts;
 const gap=Array.isArray(parts)&&parts.map(p=>p.surface).join('')===chunk.surface&&
  parts.some(p=>/^[0-9０-９]+$/u.test(p.surface)&&!p.reading)&&
  foldVoice(parts.map(p=>p.reading||'').join(''))===foldVoice(chunk.reading);
 if(gap){
  if(info.isTarget===true&&!outsideHead)return same(tap,target)?own():null;
  if(!outsideHead&&chunk.deck)return null;
  return {target:null,resolved:{...chunk,reading:null,deck:null},unconfirmed:true};
 }
 if(!outsideHead)return null;
 return chunk&&kana(foldVoice(chunk.reading))?{target:null,resolved:{...chunk,deck:null}}:unresolved();
}

// Stitch complete aligned rows only. No slice of a pronunciation, no lemma
// supplied by the lookup, no search in legacy ruby that has lost its gaps.
function witnessed(candidate,rows,reviewed) {
 const covering=reviewed.filter(r=>overlap(r,candidate));
 if(covering.some(r=>!inside(r,candidate)))return {blocked:true};
 const parts=[...covering];
 for(const row of rows){
  if(!overlap(row,candidate)||covering.some(r=>overlap(r,row)))continue;
  if(!inside(row,candidate))return {};
  parts.push(row);
 }
 let voice='',at=candidate.start;
 for(const part of parts.sort((a,b)=>a.start-b.start)){
  if(at!==part.start||!kana(part.voice))return {};
  at=part.end;voice+=part.voice;
 }
 return at===candidate.end?{voice}:{};
}
// A reviewed pronunciation usually belongs to the complete compound.
// Only the reviewed ledger may license subunits. An aligned publication
// mark and an exact reviewed subunit must agree on their own boundaries.
function publishedCompound(entry,reviewed,rows,start,end) {
 if(entry.manual||!rows||entry.contentRevision!==textDigest(entry))return null;
 const primary=rows.filter(row=>row.mark===1);
 if(!primary.length||primary[0].start!==start||primary.at(-1).end!==end||
    primary.some((r,i)=>i&&r.start!==primary[i-1].end))return null;
 const matching=reviewed.filter(r=>inside({start,end},r));
 if(matching.length!==1)return null;
 const host=matching[0],segments=host.rule.segmentReadings;
 if(!Array.isArray(segments)||segments.length<2||
    segments.some(p=>!p?.surface||!kana(foldVoice(p.reading)))||
    segments.map(p=>p.surface).join('')!==host.rule.surface||
    segments.map(p=>p.reading).join('')!==host.rule.reading)return null;
 let cursor=host.start;
 for(const part of segments){
   const stop=cursor+part.surface.length;
   if(cursor===start&&stop===end&&entry.ja.slice(start,end)===part.surface){
    return Object.freeze({surface:host.rule.surface,reading:host.rule.reading,
      part:part.surface,partReading:part.reading});
   }
   cursor=stop;
 }
 return null;
}
export function vocabularyOccurrence(entry) {
 const text=entry?.ja,form=entry?.form||entry?.term;
 if(typeof text!=='string'||typeof form!=='string'||!form)return withheld('missing-form');
 const first=text.indexOf(form);
 if(first<0)return withheld('absent-form');
 const repeated=text.indexOf(form,first+1)!==-1;
 const bound=(start,reason)=>Object.freeze({reason,repeated,moved:start!==first,
  span:Object.freeze({start,end:start+form.length,unit:sourceUnit})});
 const embedded=(at,reviewed,rows,reason)=>{
  const compound=publishedCompound(entry,reviewed,rows,at,at+form.length);
  return compound?Object.freeze({...bound(at,'reviewed-compound-part'),compound}):withheld(reason);
 };
 // A single literal keeps its established address. Headword readings do not
 // adjudicate inflection, grammar, manual cards or the reading of a suffix.
 if(!repeated){
  if(byGuid.has(entry.noteGuid)){
   const reviewed=reviewedIntervals(entry),one={start:first,end:first+form.length};
   if(!reviewed)return withheld('review-mismatch');
   if(reviewed.some(row=>overlap(row,one)&&!inside(row,one)))
    return embedded(first,reviewed,alignedRows(text,entry.rubySegments),'part-of-reviewed-unit');
  }
  return bound(first,'sole-literal');
 }
 if(entry.manual)return withheld('manual-repetition');
 if(typeof entry.contentRevision==='string' && /^[a-f0-9]{64}$/u.test(entry.contentRevision) &&
    textDigest(entry)!==entry.contentRevision)return withheld('revision-mismatch');
 const reviewed=reviewedIntervals(entry);
 if(!reviewed)return withheld('review-mismatch');
 const rows=alignedRows(text,entry.rubySegments);
 if(!rows)return withheld('misaligned-source');
 // The publication format reserves 1 for the primary, 2 for adjoining
 // material on character cards and 3 for repeats. A 3 is never a primary.
 const primary=rows.filter(row=>row.mark===1);
 if(primary.some((row,i)=>i&&row.start!==primary[i-1].end)||
    (!primary.length&&rows.some(row=>row.mark)))return withheld('invalid-markers');
 // NT corrections may split a marked unit without changing character coverage.
 let marker=primary.length?{start:primary[0].start,end:primary.at(-1).end}:null;
 if(marker && text.slice(marker.start,marker.end)!==form){
  let left=rows.indexOf(primary[0]),right=rows.indexOf(primary.at(-1));
  while(rows[left-1]?.mark===2)left--;
  while(rows[right+1]?.mark===2)right++;
  marker={start:rows[left].start,end:rows[right].end};
  if(text.slice(marker.start,marker.end)!==form)return withheld('marker-outside-form');
 }
 const requested=entry.term===form?foldVoice(entry.reading):'';
 const compare=kana(requested);
 if(marker){
  const proof=witnessed(marker,rows,reviewed);
  if(!proof.blocked){
   if(compare&&proof.voice&&proof.voice!==requested)return withheld('primary-voice-conflict');
   return bound(marker.start,'published-primary');
  }
  // A strictly larger approved unit excludes the primary from use on its
  // own. Only independent evidence for one exact alternate may repair it.
 }
 if(!compare)return marker?embedded(marker.start,reviewed,rows,'no-surface-reading'):withheld('no-surface-reading');
 const matches=[];let examined=0;
 for(let at=first;at!==-1;at=text.indexOf(form,at+1)){
  if(++examined>256)return withheld('occurrence-limit');
  const candidate={start:at,end:at+form.length};
  if(witnessed(candidate,rows,reviewed).voice===requested)matches.push(candidate);
  if(matches.length>1)return withheld('ambiguous-reading');
 }
 if(matches.length!==1)return marker?embedded(marker.start,reviewed,rows,'no-confirmed-reading'):withheld('no-confirmed-reading');
 return bound(matches[0].start,marker?'review-excludes-primary':'sole-confirmed-reading');
}

// Only a real on-page token inside the selected passage may force the card.
// The display tap and its frozen source span remain unchanged.
export function vocabularyLookupTarget(entry,info,fallback) {
 if(entry?.manual||entry?.contractId!=='vocabulary.read.v1'||info?.location!=='passage')return fallback;
 const occurrence=vocabularyOccurrence(entry),tap=info.span;
 if(info.source?.context!==entry.ja)return fallback?.taskKey===entry.taskKey?null:fallback;
 if(info.isTarget===true&&occurrence.span&&tap?.unit===sourceUnit&&
    Number.isSafeInteger(tap.start)&&Number.isSafeInteger(tap.end)&&tap.start<tap.end&&
    inside(tap,occurrence.span)&&entry.ja.slice(tap.start,tap.end)===info.surface&&ownsMarkedToken(entry,tap))return entry;
 if(fallback?.taskKey===entry.taskKey)return null;
 return fallback;
}

// A lookup may separately own an attested dictionary entry or a source
// phrase. Keep those intact if a spelling-only deck match was rejected.
export function vocabularyLookupEvidence(entry,target,resolved){
 if(target||!entry?.taskKey||resolved?.deck?.taskKey!==entry.taskKey)return resolved;
 if(resolved.kind==='chunk')return {...resolved,deck:null};
 const lexical=resolved.entry;
 return lexical&&['JMdict','KANJIDIC2'].includes(lexical.source)?
   {...lexical,kind:'dictionary'}:null;
}

// A reviewed ruby need not be a word boundary (okurigana, for example).
// A contradictory kana tail invalidates the segmentation even before its
// dictionary entry arrives. Only the signed interval supplies replacement
// ink. Its ruby alone never authorizes a lexical entry or a new card.
function conflictsAtKanaTail(text,token,row){
 if(!(row.start<token.start&&token.start<row.end&&row.end<token.end))return false;
 const voice=foldVoice(token.reading),tail=foldVoice(text.slice(row.end,token.end));
 // Test two complete sounds against the same written kana tail. This
 // rejects 会っ (あっ) in 発表会って without inventing a reading for 会.
 return kana(voice)&&kana(tail)&&voice.endsWith(tail)&&!(row.voice+tail).endsWith(voice);
}
export function reviewedWordRepairs(entry,occurrence,segments){
 if(entry?.manual||entry?.contractId!=='vocabulary.read.v1'||!byGuid.has(entry.noteGuid))return [];
 const repairs=[];
 for(const row of reviewedIntervals(entry)??[]){
  if(occurrence?.span&&overlap(row,occurrence.span))continue;
  if(!segments.some(s=>s.isWord&&conflictsAtKanaTail(entry.ja,s,row)))continue;
  repairs.push({surface:row.rule.surface,start:row.start,end:row.end,isWord:true});
 }
 return repairs;
}

// A legacy reader without a task contract can bind a whole name in
// one ruby. A corrected affix changes the annotation, not the name's
// lookup. A Study question always retains its exact answer boundary.
export function reviewedAffixHost(entry,occurrence,segments){
 const part=occurrence?.span;
 if(!part||entry.contractId||entry.manual||occurrence.repeated||!byGuid.has(entry.noteGuid))return null;
 const host=segments.find(token=>token.isWord&&inside(part,token)&&
  (part.start===token.start)!==(part.end===token.end));
 if(!host||!Number.isSafeInteger(host.start)||!Number.isSafeInteger(host.end)||
   entry.ja.slice(host.start,host.end)!==host.surface)return null;
 const rules=reviewedIntervals(entry)?.filter(row=>overlap(host,row));
 if(rules?.length!==1||rules[0].start!==part.start||rules[0].end!==part.end)return null;
 const rows=alignedRows(entry.ja,entry.rubySegments);
 return rows?.some(row=>!row.literal&&kana(row.voice)&&row.start===host.start&&row.end===host.end)
   ?host:null;
}

function fullFormSound(entry,span){
 if(entry.contentRevision!==textDigest(entry))return '';
 const rows=alignedRows(entry.ja,entry.rubySegments),reviewed=reviewedIntervals(entry);
 if(!rows||!reviewed)return '';
 // Unannotated kana can share a source row with the next punctuation
 // mark. Limit only the written characters to the requested form. Never
 // slice a pronunciation, or read a kanji without its complete evidence.
 const aligned=rows.map(row=>{
  if(!row.literal||!overlap(row,span)||inside(row,span))return row;
  const start=Math.max(row.start,span.start),end=Math.min(row.end,span.end);
  return {start,end,voice:foldVoice(entry.ja.slice(start,end))};
 });
 const sound=witnessed(span,aligned,reviewed).voice;
 return sound||'';
}

// A phrase can contain a perfectly good standalone word. Preserve its
// own definition only at an entire printed token, after the source, the
// tokenizer, the relevant part and the independent dictionary all agree.
// Nothing is subtracted from the pronunciation of the surrounding phrase.
function indexedPart(entry,info,chunk,dictionary,text,field,supported){
 const tap=info?.span;
 if(info?.isTarget||info?.source?.context!==text||
    typeof text!=='string'||tap?.unit!==sourceUnit||chunk?.kind!=='chunk'||
    ![chunk.start,chunk.end,tap.start,tap.end].every(Number.isSafeInteger)||
    chunk.start<0||chunk.end>text.length||tap.end<=tap.start||!inside(tap,chunk)||inside(chunk,tap)||
    text.slice(tap.start,tap.end)!==info.surface||text.slice(chunk.start,chunk.end)!==chunk.surface||
    !Array.isArray(chunk.parts)||chunk.parts.length<2)return null;
 let pos=chunk.start,piece=null;
 for(const p of chunk.parts){
  if(typeof p?.surface!=='string'||!p.surface||!text.startsWith(p.surface,pos))return null;
  if(pos===tap.start&&p.surface===info.surface)piece=p;
  pos+=p.surface.length;
  if(pos>chunk.end)return null;
 }
 if(pos!==chunk.end||!piece||piece.lemma!==info.surface)return null;
 const word=dictionary?.segments?.(entry,text,field,info.source)?.find(w=>w.start===tap.start&&w.end===tap.end);
 if(!word||word.surface!==info.surface||word.lemma!==piece.lemma||
    typeof word.entryKey!=='string'||!word.entryKey||piece.entryKey!==word.entryKey||
    piece.source!=='JMdict'||!Array.isArray(piece.glosses))return null;
 const voice=foldVoice(piece.reading);
 if(!kana(voice)||voice!==foldVoice(word.reading)||!supported(voice,tap))return null;
 const exact=dictionary?.resolveExact?.(info.surface,voice,word.entryKey);
 if(exact?.kind!=='dictionary'||exact.source!=='JMdict'||exact.lemma!==info.surface||
    foldVoice(exact.reading)!==voice||!Array.isArray(exact.glosses)||!exact.glosses.length||exact.deck||
    exact.glosses.length!==piece.glosses.length||piece.glosses.some((s,i)=>s!==exact.glosses[i]))return null;
 return exact;
}
export function corroboratedPart(entry,info,chunk,dictionary){
 if(info?.location!=='passage'||(info.source?.field!=null&&info.source.field!=='passage'))return null;
 return indexedPart(entry,info,chunk,dictionary,entry?.ja,'passage',(voice,tap)=>{
  const record=alignedPublication(entry);
  if(!record||overlap(record.target,tap)||record.rules.some(r=>overlap(r,chunk)))return false;
  const held=heldDayRows(record);
  if(held&&record.rows.some(row=>held.has(row.start)&&overlap(row,tap)))return false;
  return fullFormSound(entry,tap)===voice;
 });
}

// Recheck after async lookup. A containing chunk can cross a reviewed word
// even on a tap just outside its ruby. An untrusted chunk must not supply
// a lemma, context gloss, related card, speech or familiarity destination.
export function boundedPassageResolution(entry,info,resolved,dictionary){
 const inPassage=entry?.contractId==='vocabulary.read.v1'&&info?.location==='passage';
 if(!inPassage)return resolved;
 const text=entry.ja,tap=info.span;
 const pending=()=>({kind:'pending',lemma:info.surface,reading:null});
 const aligned=s=>s&&Number.isSafeInteger(s.start)&&Number.isSafeInteger(s.end)&&
  s.start>=0&&s.end>s.start&&s.end<=text.length&&text.slice(s.start,s.end)===s.surface;
 if(typeof text!=='string'||info.source?.context!==text||tap?.unit!==sourceUnit||
    !aligned({...tap,surface:info.surface}))return pending();
 // A decoder can return the best *containing* word, even after a repaired
 // tap stopped carrying its old token. A shared suffix, matching sound or a
 // missing label is never proof of ownership. Check exact addresses before
 // looking at any lemma, deck, chunk parts, glossary, or voice.
 const selected=info.isTarget===true?vocabularyOccurrence(entry).span:null;
 if(info.isTarget===true&&(!selected||!inside(tap,selected)))return pending();
 const limit=selected||tap;
 const fits=owner=>aligned(owner)&&inside(tap,owner)&&inside(owner,limit);
 const isChunk=resolved?.kind==='chunk';
 const token=isChunk?null:dictionary?.segments?.(entry,text,'passage')?.find(s=>inside(tap,s))??info.dictionaryToken;
 const owner=isChunk?resolved:token;
 // A chunk needs its own offsets. An exact dictionary lookup without any
 // token remains legal. A wider or unaligned token cannot lend it a deck.
 if((isChunk||owner)&&!fits(owner)){
  // A non-question grammatical continuation may remain as a source
  // reference when all its sound is independently present. A containing
  // token by itself cannot authorize speech, lookup capture, or a card.
  if(isChunk&&!selected&&aligned(owner)&&owner.start===tap.start&&owner.end>tap.end&&
     kana(foldVoice(info.surface.at(-1)))&&kana(foldVoice(text.slice(tap.end,owner.end)))&&
     kana(foldVoice(owner.reading))&&fullFormSound(entry,owner)===foldVoice(owner.reading))return owner;
  return pending();
 }
 if(isChunk&&selected&&!inside(selected,owner))return pending();
 if(!resolved||!owner||entry?.manual||!byGuid.has(entry.noteGuid))return resolved;
 const conflict=(reviewedIntervals(entry)??[]).some(row=>{
  if(conflictsAtKanaTail(text,owner,row))return true;
  if(!inside(row,owner)||inside(owner,row))return false;
  // Test only a full attested pronunciation at a shared edge. No
  // pronunciation of the residual letters is ever derived or emitted.
  const voice=foldVoice(owner.reading);
  if(!kana(voice))return false;
  return row.start===owner.start&&!voice.startsWith(row.voice)||
         row.end===owner.end&&!voice.endsWith(row.voice);
 });
 if(!conflict)return resolved;
 return {kind:'pending',lemma:info.surface,reading:null};
}

/** Exact reviewed passage evidence, separate from dictionary headword readings.
 * A partial lookup receives the complete approved span; never a guessed slice. */
export function passageReadingEvidence(entry,info){
 const rules=byGuid.get(entry?.noteGuid),span=info?.span,text=entry?.ja;
 if(!rules||info?.location!=='passage'||info.source?.context!==text||typeof text!=='string'||
    span?.unit!=='utf16-code-unit'||!Number.isSafeInteger(span.start)||!Number.isSafeInteger(span.end)||
    span.start<0||span.end<=span.start||span.end>text.length||text.slice(span.start,span.end)!==info.surface)return Object.freeze([]);
 const digest=sha256(text),points=[...text],result=[];
 for(const rule of rules){
  if(entry.taskKey!==rule.sourceTaskKey||digest!==rule.sourceJaSha256||points.slice(rule.span.start,rule.span.end).join('')!==rule.surface)continue;
  const start=points.slice(0,rule.span.start).join('').length,end=start+rule.surface.length;
  if(span.start>=end||span.end<=start)continue;
  result.push(Object.freeze({ruleId:rule.id,surface:rule.surface,reading:rule.reading,
   span:Object.freeze({start,end,unit:'utf16-code-unit'}),
   relation:span.start===start&&span.end===end?'exact':span.start>=start&&span.end<=end?'within':'overlap'}));
 }
 return Object.freeze(result);
}

// A catalog reading belongs to the lemma. A different printed chunk on a
// target tap can use a complete, source-aligned reading at that exact address.
// Do not substitute a bare lemma or an unverified tokenizer pronunciation.
export function targetChunkReading(entry,info,target,resolved,otherwise){
 if(resolved?.kind!=='chunk'||!target||target.term===resolved.surface||
    entry?.contractId!=='vocabulary.read.v1'||entry.manual||info?.location!=='passage')return otherwise;
 if(target!==entry||vocabularyLookupTarget(entry,info,null)!==entry)return '';
 const span=vocabularyOccurrence(entry).span;
 if(!span||resolved.start!==span.start||resolved.end!==span.end||
    entry.ja.slice(span.start,span.end)!==resolved.surface||entry.contentRevision!==textDigest(entry))return '';
 const sound=fullFormSound(entry,span);
 return sound&&sound===foldVoice(resolved.reading)?sound:'';
}

/** The original lexical entry is unchanged; only the popup's display copy loses
 * its unlabelled reading when reviewed passage evidence is shown separately. */
export function lookupReadingPresentation(entry,info,lexicalEntry,{lexicalSource=null}={}){
 const passageReadings=passageReadingEvidence(entry,info);
 return Object.freeze({passageReadings,lexicalSource,headwordReading:passageReadings.length&&['card','dictionary'].includes(lexicalSource)?lexicalEntry?.reading||null:null,
  displayEntry:passageReadings.length?Object.freeze({...lexicalEntry,reading:''}):lexicalEntry});
}


/** Display-only preference; lookup capture/target semantics remain with the host.
 * A crossing token is not inside the reviewed word and must keep its old lookup. */
export function reviewedDictionaryEntry(entry,info,dictionary){
 const proofs=passageReadingEvidence(entry,info).filter(proof=>proof.relation==='exact'||proof.relation==='within');
 if(proofs.length!==1||typeof dictionary?.resolveExact!=='function')return null;
 const result=dictionary.resolveExact(proofs[0].surface,proofs[0].reading);
 return result?.kind==='dictionary'?result:null;
}


/** A new explicit familiarity action names the displayed reviewed compound.
 * The original automatic lookup remains unchanged, with its own immutable event.
 * Keep that original tap in source metadata, while the action span is the exact
 * whole occurrence the learner chose. No schedule command is constructed here. */
export function reviewedActionCapture(entry,info,dictionary,catalog,capture){
 const resolved=reviewedDictionaryEntry(entry,info,dictionary);
 if(!resolved)return null;
 const [proof]=passageReadingEvidence(entry,info).filter(proof=>proof.relation==='exact'||proof.relation==='within');
 const kana=text=>text.normalize('NFKC').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
 const targets=new Map((catalog??[]).filter(card=>card.contractId==='vocabulary.read.v1'&&
  [card.term,card.form].includes(proof.surface)&&typeof card.reading==='string'&&kana(card.reading)===kana(proof.reading))
  .map(card=>[card.taskKey,card]));
 const target=targets.size===1?[...targets.values()][0]:null;
 return Object.freeze({...capture,surface:proof.surface,span:proof.span,lemma:resolved.lemma,reading:resolved.reading,
  targetTaskKey:target?.taskKey??null,
  resolution:Object.freeze({status:'reviewed-dictionary-exact',source:resolved.source,ruleId:proof.ruleId}),
  source:Object.freeze({...structuredClone(info.source),context:entry.ja,field:'passage',
   tap:Object.freeze({surface:info.surface,span:Object.freeze({...info.span})})})});
}

// A dictionary split may show several buttons inside one printed question.
// The automatic lookup remains the exact tap. A later explicit action is for
// the marked form, never a single syllable with its parent's pronunciation.
export function selectedFormCapture(entry,info,target,capture){
 if(target!==entry||vocabularyLookupTarget(entry,info,null)!==entry||
    info?.location!=='passage'||entry.contractId!=='vocabulary.read.v1'||entry.manual)return null;
 const {span}=vocabularyOccurrence(entry);
 if(!span||!inside(info.span,span))return null;
 const surface=entry.ja.slice(span.start,span.end),whole=surface===entry.term;
 if(surface!==(entry.form||entry.term))return null;
 if(whole&&inside(span,info.span))return null;
 const reading=whole?entry.reading:fullFormSound(entry,span);
 // Only literal form evidence fills the pronunciation of a changed form.
 // Never derive a syllable from the unselected part of an inflected token.
 const {reading:unused,...original}=capture;
 return Object.freeze({...original,surface,span,lemma:entry.term,...(reading?{reading}:{}),
  source:Object.freeze({...structuredClone(info.source),context:entry.ja,field:'passage',
   tap:Object.freeze({surface:info.surface,span:Object.freeze({...info.span})})})});
}

// An independent dictionary comparison never supplies the question, identity
// of an automatic capture, familiarity, card actions, queue or playback.
export function reviewedTokenReference(entry,info,dictionary){
 if(typeof dictionary?.resolveExact!=='function'||typeof dictionary?.segments!=='function'||
    !byGuid.has(entry?.noteGuid)||vocabularyLookupTarget(entry,info,null)!==entry)return null;
 const {span,compound}=vocabularyOccurrence(entry);
 const text=entry.ja,reviewed=reviewedIntervals(entry);
 const host=reviewed?.find(row=>inside(span,row));
 if(!host)return null;
 const owner=dictionary.segments(entry,text,'passage')?.find(s=>s.isWord&&inside(span,s)&&!inside(s,span));
 if(!owner||!Number.isSafeInteger(owner.start)||!Number.isSafeInteger(owner.end)||
    owner.start<0||owner.end>text.length||text.slice(owner.start,owner.end)!==owner.surface||
    inside(owner,host))return null;
 let form=owner.surface,reading;
 if(inside(host,owner)){
  // A larger spelling can have two dictionary readings. Only the complete
  // source-bound sequence of witnesses selects one, never the shard alone.
  const rows=alignedRows(text,entry.rubySegments);
  if(!rows)return null;
  reading=witnessed(owner,rows,reviewed).voice;
 }else if(compound&&owner.entryKey&&owner.lemma&&
    (owner.start===span.start||owner.end===span.end)){
  // A crossing spelling is a separate lexical comparison, never source ruby.
  form=owner.lemma;reading=owner.reading;
 }
 if(!form||!kana(foldVoice(reading)))return null;
 const lexical=dictionary.resolveExact(form,reading);
 if(lexical?.kind!=='dictionary'||lexical.source!=='JMdict'||!lexical.glosses?.length||
    !(lexical.lemma===form||lexical.forms?.includes(form))||
    foldVoice(lexical.reading)!==foldVoice(reading))return null;
 return Object.freeze({surface:owner.surface,lemma:lexical.lemma,reading:lexical.reading,
  glosses:Object.freeze([...lexical.glosses])});
}

// A direct grammar button has the host metadata from renderGrammarBack.
// A genuinely nested vocabulary definition uses neither the grammar field
// names nor recordRevision. Only that independent route can opt out.
function grammarTapOwner(entry,info){
 if(!entry?.contractId?.startsWith('grammar.'))return null;
 const source=info?.source,field=source?.field;
 const example=field==='example',named=['pattern','meaning','formation','nuance'].includes(field);
 const claimed=example||named||source?.recordRevision!=null||source?.exampleId!=null||
  (info?.location==='passage'&&!entry.manual&&entry.grammarRecord);
 if(!claimed)return null;
 const blocked={held:true},task=entry.grammarTask,record=entry.grammarRecord,tap=info?.span;
 if((example?info.location!=='passage':!named||info.location!=='definition'||source.exampleId!=null)||
    entry.manual||entry.contentReady!==true||!record?.contentRevision||
    record.contentRevision!==source.recordRevision||record.guid!==entry.noteGuid||
    !task||task.taskKey!==entry.taskKey||task.contractId!==entry.contractId||
    entry.taskKey!==JSON.stringify([entry.noteGuid,entry.contractId,entry.passageId])||
    (task.noteGuid!=null&&task.noteGuid!==record.guid)||
    (task.passageId!=null&&task.passageId!==entry.passageId))return blocked;
 const rows=example&&Array.isArray(record.examples)?record.examples.filter(row=>row.exampleId===source.exampleId):null;
 if(example&&(!source.exampleId||rows?.length!==1))return blocked;
 const text=example?rows[0].ja:record[field];
 const tokens=example?rows[0].tokens:record.fieldTokens?.[field];
 if(typeof text!=='string'||source.context!==text||!Array.isArray(tokens)||tap?.unit!==sourceUnit||
    !Number.isSafeInteger(tap.start)||!Number.isSafeInteger(tap.end)||
    tap.start<0||tap.start>=tap.end||tap.end>text.length||text.slice(tap.start,tap.end)!==info.surface)return blocked;
 const hits=tokens.filter(x=>x.start===tap.start&&x.end===tap.end);
 if(hits.length!==1||hits[0].surface!==info.surface||hits[0].unit!=='utf16')return blocked;
 const token=hits[0],printed=field==='pattern'&&printedPatternReading(text,token);
 const sound=foldVoice(printed||token.reading||token.surface);
 return {held:false,text,token,field,voice:kana(sound)?sound:''};
}

function heldGrammarLookup(info){
 return {target:null,resolved:{kind:'pending',lemma:info.surface},unconfirmed:true};
}

// Only for an authenticated grammar button with no contextual index.
// A spelling address in the live forms table is not evidence for an
// unrelated deck example. A published variant must be the actual form.
function unindexedGrammarBoundary(owner,info,resolved){
 if(!owner)return null;
 if(owner.held||!resolved)return heldGrammarLookup(info);
 if(resolved.kind==='kanji'&&resolved.lemma===info.surface&&[...info.surface].length===1)return null; // character facts keep their own display
 const s=info.surface,v=owner.voice;
 if(!v||foldVoice(resolved.reading)!==v)return heldGrammarLookup(info);
 if(resolved.kind==='deck'){
  const card=resolved.deck,printed=card?.form||card?.term;
  if(card?.contractId!=='vocabulary.read.v1'||card.contentReady===false||
     printed!==s||foldVoice(card.reading)!==v||card.term!==resolved.lemma||
     typeof card.ja!=='string'||!card.ja.includes(printed))return heldGrammarLookup(info);
  return null;
 }
 if(resolved.kind==='dictionary'&&!resolved.deck&&resolved.source==='JMdict'&&
    (resolved.lemma===s||Array.isArray(resolved.forms)&&resolved.forms.includes(s))&&
    Array.isArray(resolved.glosses)&&resolved.glosses.length)return null;
 return heldGrammarLookup(info);
}

// The machine button, contextual token, entry and card are separate facts.
// In particular a conjugated verb can include an auxiliary that is a
// separate grammar button. A tap on the latter must never open the verb.
function grammarWordAt(owner,info,resolved,segments,dictionary){
 const hold=()=>heldGrammarLookup(info),{surface:s,span}=info,{voice}=owner;
 const covering=segments?.filter(t=>t.start<span.end&&t.end>span.start)??[];
 const token=covering[0];
 const bounded=token&&covering.length===1&&token.start===span.start&&token.end===span.end&&token.surface===s;
 const sameSound=voice&&foldVoice(resolved?.reading)===voice;
 if(bounded&&(!voice||foldVoice(token.reading||token.surface)!==voice))return hold();
 if(!segments?.length){
  if(resolved?.kind==='pending')return hold();
  return unindexedGrammarBoundary(owner,info,resolved);
 }
 if(bounded){
  // A genuine dictionary form may differ from the line (e.g. いただき → 頂く).
  // Keep its own reading with its heading, never with a different subword.
  if(bounded&&resolved?.kind==='dictionary'&&resolved.source==='JMdict'&&!resolved.deck&&
     token.lemma===resolved.lemma&&token.entryKey&&resolved.lemma!==s&&
     kana(foldVoice(resolved.reading))){
   const witness=dictionary?.resolveExact?.(resolved.lemma,resolved.reading,token.entryKey);
   if(witness?.source==='JMdict'&&witness.lemma===resolved.lemma&&
      JSON.stringify(witness.glosses)===JSON.stringify(resolved.glosses))return null;
  }
  if(resolved?.kind==='kanji'&&resolved.lemma===s&&[...s].length===1)return null;
  if(sameSound&&unindexedGrammarBoundary(owner,info,resolved)===null)return null;
 }
 // Fall back only to the actual, independently keyed word. An unvoiced
 // suffix, a single counter and a kana-only piece inside an inflection
 // must not inherit a homophone from the surrounding token or deck.
 if(!voice||!/\p{Script=Han}/u.test(s)||(!bounded&&[...s].length<2))return hold();
 if(!bounded&&(covering.length!==1||token.start>span.start||token.end<span.end||
    (token.lemma!==s&&token.lemma!==token.surface)))return hold();
 const own=dictionary?.resolveExact?.(s,voice);
 if(own?.kind==='dictionary'&&own.source==='JMdict'&&!own.deck&&own.lemma===s&&
    foldVoice(own.reading)===voice&&Array.isArray(own.glosses)&&own.glosses.length)
   return {target:null,resolved:own};
 return hold();
}

export function grammarPartBoundary(entry,info,resolved,dictionary){
 const owner=grammarTapOwner(entry,info);
 if(!owner)return null;
 if(owner.held)return heldGrammarLookup(info);
 if(resolved?.kind==='chunk'){
  if(resolved.start===info.span.start&&resolved.end===info.span.end&&resolved.surface===info.surface)
   return owner.voice&&foldVoice(resolved.reading)===owner.voice?null:heldGrammarLookup(info);
  const word=indexedPart(entry,info,resolved,dictionary,owner.text,info.location,voice=>voice===owner.voice);
  return word?{target:null,resolved:word}:heldGrammarLookup(info);
 }
 return grammarWordAt(owner,info,resolved,dictionary?.segments?.(entry,owner.text,info.location,info.source),dictionary);
}
