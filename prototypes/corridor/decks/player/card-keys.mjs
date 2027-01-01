/** SRS Study Room · a key pressed under a layer is not the card's.
 * In the study engine 1 to 4, Space and Enter answer the card wherever the focus is. The engine waits for its own boxes;
 * what Bunki lays over the card it cannot know: the room's Menu and Colour sheet, a dialog or a page of the app, a room put
 * away. So the rule is decided here, and without a list of names: no open layer is seen, and the card is what one sees at
 * its place. Not held: a small thing that is no layer of its own, such as a line that something was saved. */

/** Down the middle of what is on the screen. Two of the three have to be the room's: a small thing there covers nothing. */
const PLACES=[.25,.5,.75];
/** What says of itself that it is open and wants everything: the browser's own dialogs and every sheet that is marked so. */
const LAYER='dialog[open],[aria-modal="true"]';

/** The part of a box that is on the screen, or null. */
function onScreen(node,{innerWidth,innerHeight}) {
  const box=node.getBoundingClientRect();
  const left=Math.max(0,box.left),right=Math.min(innerWidth,box.left+box.width);
  const top=Math.max(0,box.top),bottom=Math.min(innerHeight,box.top+box.height);
  return right>left&&bottom>top?{x:(left+right)/2,top,height:bottom-top,box}:null;
}

/** An open layer that one sees; one left standing underneath, or out of sight, holds nothing. */
function layerSeen(document,win,own=null) {
  return [...document.querySelectorAll(LAYER)].some(layer=>{
    if(own?.contains(layer))return false;
    const part=onScreen(layer,win),at=part&&document.elementFromPoint(part.x,part.top+part.height/2);
    return !!at&&layer.contains(at);
  });
}

/** Whether the room's own screen is what one sees: no layer is open in the app or in the room, nothing lies over the frame,
 * and in the frame nothing that is not the engine's own (`root` holds its card, its boxes and its dialogs). */
export function cardInSight({win,root}) {
  const frame=win.frameElement,{document}=win;
  if(!frame)return true;
  const app=frame.ownerDocument,part=onScreen(frame,app.defaultView);
  if(!part||layerSeen(app,app.defaultView)||layerSeen(document,win,root))return false;
  return PLACES.filter(place=>{
    const y=part.top+part.height*place;
    if(app.elementFromPoint(part.x,y)!==frame)return false;
    const at=document.elementFromPoint(part.x-part.box.left,y-part.box.top);
    return !at||at===document.body||at===document.documentElement||root.contains(at);
  }).length>1;
}

/** Set up before the engine, whose own listener stands on the document too and is then not reached. The layer keeps its
 * keys as ever: Tab and Escape, and Enter or Space on a button in it. */
export function keepCardKeys({win,root}) {
  const {document}=win;
  const hold=event=>{
    if(cardInSight({win,root}))return;
    event.stopImmediatePropagation();
    // nor does the key scroll the page under the layer, or press a button there
    const under=event.target===document.body||event.target===document.documentElement||root.contains(event.target);
    if(under&&event.key!=='Tab'&&!event.metaKey&&!event.ctrlKey)event.preventDefault();
  };
  for(const type of ['keydown','keypress','keyup']){root.addEventListener(type,hold,true);document.addEventListener(type,hold);}
}

/** Verbs that only help the word before them (増えて|いる, 知って|おく). */
const HELPERS=new Set('為る 居る 来る 行く 仕舞う 置く 見る 呉れる 貰う 頂く 有る 無い 下さる 致す 出来る 欲しい する いる くる いく しまう おく みる くれる もらう いただく ある ない くださる できる ほしい'.split(' '));
/** Text of a node without its ruby kana (rt/rp), trimmed. */
const plainText=(node)=>{const copy=node?.cloneNode(true);copy?.querySelectorAll('rt,rp').forEach(kana=>kana.remove());return (copy?.textContent??'').trim();};
/** The word the engine's own small box is about, in the reading the box gives it: { term, reading }, or null. The engine has
 * looked it up by its own rules, so nothing is looked up a second time. A phrase the box takes apart (読んで|いる) is about its
 * one word when only helping verbs follow it; in a content-word chunk (案内+文) the tapped part's lemma when the box's own
 * headword names the whole; a compound box headword (読書会) still names its entry. The engine's "not in dictionary" box (h2) names its word too. */
function chunkParts(box) {
  const chunk=box.querySelector?.('[data-lookup-chunk]');
  const folds=chunk?[...chunk.querySelectorAll(':scope > details')]:[];
  const pairs=folds.map(d=>plainText(d.querySelector(':scope > summary')).split('→').map(x=>x.trim()));
  return {folds,pairs,lemmas:pairs.map(p=>p[p.length-1]||'')};
}
export function wordInBox(box) {
  const entry=box.querySelector('[data-vocabulary-entry] .term-block');
  const reading=plainText(box.querySelector('[data-lexical-reading] [data-vocabulary-source]'))||plainText(entry?.querySelector('.reading'));
  const {folds,pairs,lemmas}=chunkParts(box);
  if(lemmas.length&&lemmas[0]&&lemmas.slice(1).every(part=>HELPERS.has(part)))
    return {term:lemmas[0],reading:plainText(folds[0]?.querySelector('.term-block .reading'))||''};
  const touchedPart=plainText(box.querySelector('.surface-form [data-vocabulary-source]'));
  const at=touchedPart?pairs.findIndex(p=>p[0]===touchedPart||p[p.length-1]===touchedPart):-1;
  if(at>=0)return {term:lemmas[at],reading:plainText(folds[at]?.querySelector('.term-block .reading'))||''};
  const term=plainText(entry?.querySelector('h1'))||plainText(box.querySelector('h2[data-vocabulary-entry]'));
  return term?{term,reading}:null;
}
const PLAIN_SKIP=new Set(['RT','RP']);
function plainOffset(root,target) {
  let offset=0,found=false;
  const walk=(node)=>{
    if(found)return;
    if(node===target){found=true;return;}
    if(PLAIN_SKIP.has(node.tagName))return;
    if(node.nodeType===3){offset+=String(node.data??node.textContent??'').length;return;}
    for(const child of node.childNodes||[]){walk(child);if(found)return;}
  };
  if(root&&target&&root.childNodes)walk(root);
  return found?offset:null;
}
/** What else the box and its card know about the touch: the main part's surface, the passage the pressed element stands
 * in (sentence without ruby kana, not trimmed past its place), and that element's place in it counted without ruby. */
export function boxContext(box,root,term='',pressed=null) {
  const q=(sel)=>box?.querySelector?.(sel)||null;
  const h1=plainText(q('[data-vocabulary-entry] .term-block h1'))||plainText(q('h2[data-vocabulary-entry]'))||plainText(q('h1'));
  const {pairs,lemmas}=chunkParts(box),helperChunk=!!(lemmas[0]&&lemmas.slice(1).every(part=>HELPERS.has(part)));
  const surface=(helperChunk?pairs[0][0]:'')||plainText(q('.surface-form [data-vocabulary-source]'))||h1||term;
  const passages=typeof root?.querySelectorAll==='function'?[...root.querySelectorAll('p.passage, section.study .passage')].filter(p=>!p.getClientRects||p.getClientRects().length>0):[];
  const inP=(p,el)=>{for(let n=el;n;n=n.parentNode)if(n===p)return true;return false;};
  const exactIn=(p)=>surface?[...(p.querySelectorAll?.('[data-word], .grammar-lookup')||[])].filter(el=>plainText(el)===surface||el.getAttribute?.('data-word')===surface):[];
  const passage=(pressed?passages.find(p=>inP(p,pressed)):null)||passages.find(p=>exactIn(p).length)||(surface?passages.find(p=>plainText(p).includes(surface)):null)||passages[0];
  if(!passage)return { ...(surface?{surface}:{}) };
  const exact=exactIn(passage)[0];
  const touched=(inP(passage,pressed)&&(plainText(pressed)===surface||pressed.getAttribute?.('data-word')===surface))?pressed:exact;
  const els=[...(passage.querySelectorAll?.('[data-word], .grammar-lookup')||[])];
  const inner=touched|| (pressed&&inP(passage,pressed)?pressed:null)|| (surface?els.find(el=>plainText(el).includes(surface)):null);
  const copy=passage.cloneNode?.(true);copy?.querySelectorAll?.('rt,rp').forEach(kana=>kana.remove());
  const raw=copy?.textContent??'',sentence=raw.trim(),shift=raw.length-raw.trimStart().length;
  // a phrase the box takes apart (空いて|いる) starts with its stem: the phrase that was pressed, not the first one like it
  const phrase=helperChunk&&inP(passage,pressed)?raw.lastIndexOf(h1,plainOffset(passage,pressed)):-1;
  const at=phrase>=0?phrase:inner?plainOffset(passage,inner):null;
  return { ...(surface?{surface}:{}), ...(sentence?{sentence}:{}), ...(at!==null&&at-shift>=0?{offset:at-shift}:{}) };
}
/** M12 · a word touched in the room opens the page that every word of Bunki opens. The box gives way when Bunki has that word
 * in that reading (`open` answers true); otherwise it stays, as before. `open` is told how to see whether the box still stands
 * (also true only for the latest touch), and given closeBox to close the small box just before the page opens. */
export function openInBunki({root,open}) {
  const asked=new WeakSet();
  let ticket=0,pressed=null,pressedAt=0;
  const note=event=>{const el=event.target?.closest?.('[data-word],.grammar-lookup');if(el){pressed=el;pressedAt=Date.now();}};
  for(const type of ['pointerdown','click','focusin'])root.addEventListener?.(type,note,true);
  new MutationObserver(()=>{
    const box=root.querySelector('aside.word-popover');
    if(!box||asked.has(box))return;
    asked.add(box);
    const word=wordInBox(box);
    if(!word)return;
    const mine=++ticket;
    const active=(box.ownerDocument||root.ownerDocument)?.activeElement,fromPress=pressed&&pressed.isConnected&&Date.now()-pressedAt<15000;
    const ctx=boxContext(box,root,word.term,fromPress?pressed:active?.closest?.('[data-word],.grammar-lookup'));
    const stands=()=>mine===ticket&&box.isConnected;
    const closeBox=()=>{if(box.isConnected)box.querySelector('.popover-close')?.click();};
    void Promise.resolve(open({...word,...ctx,formSurface:ctx.surface},stands,closeBox)).then(opened=>{if(opened&&stands())closeBox();}).catch(()=>{});
  }).observe(root,{childList:true});
}
/** A key still held down from closing that page is no answer to the card that stands here again. Keys pressed on the parent
 * page (where the page's bar and focus stand) are marked until their keyup; repeats after focus returns are held too. */
export function ignoreHeldKeys(win) {
  const down=new Set(),held=new Set(),away=new Set();
  const key=event=>String(event?.code||event?.key||'');
  const release=event=>{const k=key(event);down.delete(k);held.delete(k);away.delete(k);};
  win.addEventListener('focus',()=>{for(const k of down)held.add(k);});
  win.addEventListener('keyup',release,true);
  win.addEventListener('keydown',event=>{const k=key(event);if(away.has(k)||(held.has(k)&&event.repeat)){event.preventDefault();event.stopImmediatePropagation();return;}held.delete(k);down.add(k);},true);
  try {
    const parent=win.parent;
    if(parent&&parent!==win&&typeof parent.addEventListener==='function'){
      parent.addEventListener('keydown',event=>{away.add(key(event));},true);
      parent.addEventListener('keyup',release,true);
      parent.addEventListener('blur',(event)=>{const lost=typeof parent.document?.hasFocus==='function'?parent.document.hasFocus()===false:event?.target===parent;if(lost)away.clear();},true);
    }
  } catch { /* cross-origin parent has no keys here */ }
}
