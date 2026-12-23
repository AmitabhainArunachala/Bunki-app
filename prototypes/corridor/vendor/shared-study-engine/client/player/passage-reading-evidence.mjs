import {sha256} from '../schema/event.mjs';
import {passageReadingRules} from './passage-reading-rules.mjs';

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
  rows.push({start:at,end,mark,voice:foldVoice(reading||surface)});
  at=end;
 }
 return at===text.length?rows:null;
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
// Four pre-marker factory cards. Native delivery forbids rewriting installed
// catalog rows. These reviewed UTF-16 positions apply only to the exact task,
// source, form, reading and full ruby evidence. No passage is embedded here.
const reviewedFactoryStarts=new Map([
 ['8aa27dbd61973cbd9c96873046aa69191414ec0dde65aa146bc640016c1cddc4',17],
 ['2d5d4b565aa1549eff8f9fec2c27457b4a9a3a95113c0714498473e1e0b6e616',7],
 ['dfe392e65287d1213e822c226ad4fbc009fa78ff0737d6b0b48b0bdacf54e430',69],
 ['683431f53619935624c8ec2746c5f3818b688c5de8104615ef19dd939ac7017f',20],
]);
function reviewedFactoryStart(entry,rows,reviewed) {
 if(entry.factoryGenerated!==true||entry.module!=='kotoba'||entry.player?.deckId!=='kotoba-generated'||
    entry.contractId!=='vocabulary.read.v1'||entry.passageId!==entry.player.cardId||
    entry.taskKey!==JSON.stringify([entry.noteGuid,entry.contractId,entry.passageId])||
    entry.contentRevision!==textDigest(entry)||entry.term!==entry.form)return null;
 const key=sha256(JSON.stringify([entry.taskKey,entry.player.wordId,entry.term,entry.form,
  entry.reading,entry.contentRevision,entry.rubySegments]));
 const start=reviewedFactoryStarts.get(key);
 if(start===undefined||!entry.ja.startsWith(entry.form,start))return null;
 const proof=witnessed({start,end:start+entry.form.length},rows,reviewed);
 return proof.voice===foldVoice(entry.reading)?start:null;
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
 if(!marker&&entry.factoryGenerated===true){
  const start=reviewedFactoryStart(entry,rows,reviewed);
  if(start!==null)return bound(start,'reviewed-factory-primary');
 }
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
 if(occurrence.span&&!occurrence.repeated)return info.isTarget===true?entry:fallback;
 if(info.isTarget===true&&occurrence.span&&tap?.unit===sourceUnit&&
    Number.isSafeInteger(tap.start)&&Number.isSafeInteger(tap.end)&&tap.start<tap.end&&
    inside(tap,occurrence.span)&&entry.ja.slice(tap.start,tap.end)===info.surface)return entry;
 if((occurrence.repeated||!occurrence.span)&&fallback?.taskKey===entry.taskKey)return null;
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
