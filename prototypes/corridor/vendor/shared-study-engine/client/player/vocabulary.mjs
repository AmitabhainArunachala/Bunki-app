import {buildKanjiModel} from '../kanji/model.mjs';
import {renderKanjiPanel} from '../kanji/panel.mjs';
import {createNode,wordSegments} from './presentation.mjs';
import {applyKinsoku} from './kinsoku.mjs';
import {splitSourceRuby} from './ruby-segments.mjs';
import {sha256} from '../schema/event.mjs';
import {passageReadingRules} from './passage-reading-rules.mjs';
import {vocabularyOccurrence,reviewedAffixHost,reviewedWordRepairs,publicationRubyHolds,ownsMarkedToken} from './passage-reading-evidence.mjs';
const reviewedByGuid=new Map();
for(const rule of passageReadingRules){const rules=reviewedByGuid.get(rule.guid)??[];rules.push(rule);reviewedByGuid.set(rule.guid,rules);}
const hasKanji=text=>/\p{Script=Han}/u.test(text);
const sourceReadings=(surface,reading,start,literalDigits=false)=>{
 const split=splitSourceRuby(surface,reading,{literalDigits});
 return split.segments.filter(part=>part.reading).map(part=>({start:start+part.start,end:start+part.end,reading:part.reading,alignment:split.status,reason:split.reason}));
};
/** Keep readings bound to their exact source offsets, never dictionary lemmas. */
function sourcePassageReadings(entry,text,field){
 if(field!=='passage'||text!==entry.ja)return [];
 if(Array.isArray(entry.rubySegments)){
  if(!entry.rubySegments.every(r=>Array.isArray(r)&&typeof r[0]==='string'&&r[0]&&
     (r[1]==null||typeof r[1]==='string')))return [];
  if(entry.rubySegments.map(([surface])=>surface).join('')!==text)return [];
  const holds=publicationRubyHolds(entry);
  const literalDigits=entry.contractId==='vocabulary.read.v1'&&!entry.manual;
  let offset=0;
  return entry.rubySegments.flatMap(([surface,reading])=>{const start=offset;offset+=surface.length;
   if(holds?.has(start))return [];
   return reading&&hasKanji(surface)?sourceReadings(surface,reading,start,literalDigits):[];});
 }
 // Older cards retain an ordered passage-only ruby list. Do not reuse a
 // homograph's first reading for every later occurrence in the sentence.
 let cursor=0;const spans=[];
 for(const {surface,reading} of entry.ruby??[]){
  const start=text.indexOf(surface,cursor);if(!surface||start<0)continue;cursor=start+surface.length;
  if(reading&&hasKanji(surface))spans.push(...sourceReadings(surface,reading,start));
 }
 if(!spans.length&&entry.reading&&(!entry.form||entry.form===entry.term)){const target=entry.term,start=vocabularyOccurrence(entry).span?.start??-1;
  if(start>=0&&hasKanji(target))spans.push(...sourceReadings(target,entry.reading,start));}
 return spans;
}
/** Reviewed overrides bind an entire source span, independent of lookup tokens. */
function passageReadings(entry,text,field){
 if(field!=='passage'||text!==entry.ja)return [];
 const rules=reviewedByGuid.get(entry.noteGuid);
 if(!rules)return sourcePassageReadings(entry,text,field);
 // Only the few reviewed GUIDs pay for hashing. A stale binding cannot reuse
 // the known-wrong passage readings, or infer a pronunciation from the term.
 const digest=sha256(text),points=[...text],overrides=[];
 for(const rule of rules){
  if(entry.taskKey!==rule.sourceTaskKey||digest!==rule.sourceJaSha256||points.slice(rule.span.start,rule.span.end).join('')!==rule.surface)return [];
  const start=points.slice(0,rule.span.start).join('').length,end=start+rule.surface.length;
  overrides.push({start,end,readings:sourceReadings(rule.surface,rule.reading,start)});
 }
 // If an old ruby overlaps a reviewed suffix, discard the complete old ruby:
 // splitting its pronunciation to preserve the unreviewed prefix would guess.
 return [...sourcePassageReadings(entry,text,field).filter(old=>!overrides.some(span=>old.start<span.end&&old.end>span.start)),...overrides.flatMap(span=>span.readings)].sort((a,b)=>a.start-b.start);
}
// Every source address, including a unique literal, owns its exact ink.
// Rebuild only broken windows and preserve independent indexed neighbours.
function passageSegments(entry,text,indexed,occurrence){
 const original=indexed?.length?indexed:null;
 if(!original&&occurrence?.span){
  const {start,end}=occurrence.span;
  return {segments:[...wordSegments(text.slice(0,start)),
   {surface:text.slice(start,end),start,end,isWord:true},
   ...wordSegments(text.slice(end)).map(s=>({...s,start:s.start+end,end:s.end+end}))]};
 }
 const base=original?original.flatMap((s,i)=>{
  const before=i?original[i-1].end:0,items=[];
  if(s.start>before)items.push({surface:text.slice(before,s.start),start:before,end:s.start,isWord:false});
  items.push(s);
  if(i===original.length-1&&s.end<text.length)items.push({surface:text.slice(s.end),start:s.end,end:text.length,isWord:false});
  return items;
 }):wordSegments(text);
 if(!occurrence||!original)return {segments:base};
 const repairs=reviewedWordRepairs(entry,occurrence,base);
 const host=reviewedAffixHost(entry,occurrence,base);
 if(occurrence.span&&!host){
  const {start,end}=occurrence.span;
  let at=start;
  for(const s of base){
   if(s.end<=start||s.start>=end)continue;
   if(!s.isWord||s.start!==at||s.end<=at||s.end>end||text.slice(s.start,s.end)!==s.surface){
    at=-1;break;
   }
   at=s.end;
  }
  if(at!==end)repairs.push({surface:text.slice(start,end),start,end,isWord:true});
 }
 if(!repairs.length)return {segments:base,host};
 const segments=[];
 function native(start,end){
  if(start>=end)return;
  for(const s of wordSegments(text.slice(start,end)))segments.push({...s,start:s.start+start,end:s.end+start});
 }
 function gap(start,end){
  if(start>=end)return;
  const intact=base.filter(s=>s.start>=start&&s.end<=end);
  // Keep an orphaned kana tail with its contiguous kana neighbours (って).
  const kana=s=>/^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(s);
  if(intact.length&&kana(text.slice(start,intact[0].start)))
   while(intact.length&&kana(intact[0].surface))intact.shift();
  if(intact.length&&kana(text.slice(intact.at(-1).end,end)))
   while(intact.length&&kana(intact.at(-1).surface))intact.pop();
  if(!intact.length){native(start,end);return;}
  native(start,intact[0].start);
  segments.push(...intact);
  native(intact.at(-1).end,end);
 }
 let cursor=0;
 for(const fixed of repairs.sort((a,b)=>a.start-b.start)){
  gap(cursor,fixed.start);segments.push(fixed);cursor=fixed.end;
 }
 gap(cursor,text.length);
 return {segments,host,retained:new Set(original)};
}
/** Readings belong to their exact passage. Definition homographs never borrow passage ruby. */
export function renderVocabularyPassage(document,entry,text,{front=false,field='passage',onWord=()=>{},dictionary=null}={}){
 const h=(tag,attrs,...children)=>createNode(document,tag,attrs,...children),node=h('p',{class:'passage','data-passage':field,'data-readings':front?'reserved':'visible',lang:'ja'});
 const occurrence=field==='passage'&&text===entry.ja?vocabularyOccurrence(entry):null;
 const target=entry.form||entry.term,at=occurrence?.span?.start??-1;
 const indexed=dictionary?.segments(entry,text,field);
 const {segments,host,retained}=passageSegments(entry,text,indexed,occurrence);
 const readings=passageReadings(entry,text,field),boundaries=[...new Set(segments.flatMap(s=>[s.start,s.end]))].sort((a,b)=>a-b);
 // A source reading can span several dictionary tokens (e.g. 博士号). Its
 // single ruby wraps those lookup buttons rather than inventing split readings.
 let boundaryIndex=0;
 const crossing=readings.filter(r=>{while(boundaryIndex<boundaries.length&&boundaries[boundaryIndex]<=r.start)boundaryIndex++;return boundaries[boundaryIndex]<r.end;});
 let tokenIndex=0,readingIndex=0;
 const content=(start,end,withRuby)=>{
  const children=[];let cursor=start;
  while(readingIndex<readings.length&&readings[readingIndex].end<=start)readingIndex++;
  while(withRuby&&readingIndex<readings.length&&readings[readingIndex].start<end){
   const r=readings[readingIndex];if(r.start<start||r.end>end)break;
   children.push(text.slice(cursor,r.start),h('ruby',{'data-ruby-alignment':r.alignment,'data-ruby-fallback':r.reason},text.slice(r.start,r.end),h('rt',{'aria-hidden':front?'true':null},h('span',{class:'ruby-reading'},r.reading))));cursor=r.end;readingIndex++;
  }
  children.push(text.slice(cursor,end));return children;
 };
 const renderRange=(start,end,withRuby=true)=>{
  const children=[];
  while(tokenIndex<segments.length&&segments[tokenIndex].start<end){
   const s=segments[tokenIndex],from=Math.max(start,s.start),to=Math.min(end,s.end);
   if(from<to){
    const parts=content(from,to,withRuby);
    if(!s.isWord)children.push(...parts);
    else {
     const selected=at>=0&&s.start>=at&&s.end<=at+target.length;
     const marked=selected||s===host;
     children.push(h(front?'span':'button',{type:front?null:'button',class:`word ${marked?'target':''}`,'data-word':front?null:s.surface,'aria-label':!front&&(from!==s.start||to!==s.end)?s.surface:null,tabindex:!front&&from>s.start?-1:null,'data-target-token':marked,...(!front?{onclick:e=>onWord({surface:s.surface,span:{start:s.start,end:s.end,unit:'utf16-code-unit'},location:field,source:{context:text,field},dictionaryToken:indexed?.length&&(!retained||retained.has(s))?s:null,isMarkedForm:selected,isTarget:selected&&ownsMarkedToken(entry,s)},e.currentTarget)}:{} )},...parts));
    }
   }
   if(s.end>end)break;tokenIndex++;
  }
  return children;
 };
 let cursor=0;
 for(const r of crossing){node.append(...renderRange(cursor,r.start),h('ruby',{'data-ruby-alignment':r.alignment,'data-ruby-fallback':r.reason},...renderRange(r.start,r.end,false),h('rt',{'aria-hidden':front?'true':null},h('span',{class:'ruby-reading'},r.reading))));cursor=r.end;}
 node.append(...renderRange(cursor,text.length));return applyKinsoku(node);
}
/** Compact source-backed relationships; no inferred kanji facts or readings. */
export function renderVocabularyRelated(document,entry,{onWord=()=>{},relatedWords=[],onRelated=()=>{},dictionary=null,locale=document.documentElement?.dataset?.kanjiInterfaceLanguage||(document.documentElement?.lang==='en'?'en':'ja'),learningReport=null}={}){
 return renderKanjiPanel(document,buildKanjiModel(entry,{relatedWords,dictionary,learningReport}),{
  locale,onRelated,renderCollocation:text=>{
   const passage=renderVocabularyPassage(document,entry,text,{field:'sheet',onWord,dictionary});
   passage.setAttribute('data-collocation',text);return passage;
  }
 });
}
/** One entry layout serves the card back, deck lookup, dictionary and phrase lookup. */
export function renderVocabularyEntry(document,entry,{onWord=()=>{},kanjiPanel=null,relatedWords=[],dictionary=null,hideUnavailable=false}={}){
 const h=(tag,attrs,...children)=>createNode(document,tag,attrs,...children),fold=(label,...children)=>h('details',{class:'fold'},h('summary',{'data-interface-copy':''},label),...children);
 const body=h('div',{'data-vocabulary-entry':''},h('div',{class:'term-block'},h('h1',{class:`pos-${entry.posClass||'noun'}`},entry.term),entry.reading?h('p',{class:'reading'},entry.reading):null,entry.pos?h('span',{class:'pos-label'},entry.pos):null));
 if(entry.defJa)body.append(h('div',{class:'definition'},renderVocabularyPassage(document,entry,entry.defJa,{field:'definition',onWord,dictionary})));
 if(entry.meaning)body.append(h('p',{lang:'en',class:'english short-gloss','data-short-gloss':'','data-dictionary-gloss':''},entry.meaning));
 if(entry.note)body.append(h('p',{class:'usage-note',lang:/[A-Za-z]/.test(entry.note)?'en':'ja'},entry.note));
 if(entry.en)body.append(fold('全文の英訳',h('p',{lang:'en',class:'english','data-full-translation':''},entry.en)));
 if(!hideUnavailable||entry.kanji?.length||entry.collocations?.length)body.append(fold('漢字と、つながる言葉',kanjiPanel||renderVocabularyRelated(document,entry,{onWord,relatedWords,dictionary})));
 if(entry.source||dictionary)body.append(fold('出典と確認',entry.source?h('p',entry.sourceIsInterfaceCopy?{'data-interface-copy':''}:{},entry.source):null,dictionary?h('p',{class:'dictionary-attribution','data-interface-copy':''},'JMdict・KANJIDIC2 © ',h('a',{href:'https://www.edrdg.org/',target:'_blank',rel:'noopener noreferrer'},'EDRDG'),' / ',h('a',{href:'https://www.edrdg.org/edrdg/newlic.html',target:'_blank',rel:'noopener noreferrer'},'CC BY-SA 4.0'),' · ',h('span',{'data-interface-copy':''},'語の原形・読みは形態素解析、英語の語義と漢字情報は各辞書に基づきます。')):null,h('p',{class:'secondary','data-interface-copy':''},'読みは機械処理によるものです。ピッチは未対応。')));
 return body;
}
export function renderVocabularyBack(document,entry,options={}){
 const whole=vocabularyOccurrence(entry).compound;
 const vocabulary=renderVocabularyEntry(document,entry,options);
 if(whole){
  // The answer distinguishes what the learner just saw and heard from
  // the dictionary reading. Keep the full compound and its sound intact.
  const lang=document.documentElement?.lang;
  const en=lang==='en'||lang?.startsWith('en-');
  const usage=createNode(document,'p',{'data-passage-compound':''},
   createNode(document,'span',{'data-interface-copy':'','data-interface-ja':'本文では','data-interface-en':'In this passage','data-interface-layout':'inline'},en?'In this passage':'本文では'),' · ',
   createNode(document,'span',{'data-vocabulary-source':'',lang:'ja'},whole.surface+'（'+whole.reading+'）'));
  vocabulary.firstElementChild?.append(usage);
 }
 return createNode(document,'div',{'data-vocabulary-back':''},renderVocabularyPassage(document,entry,entry.ja,options),vocabulary);
}
