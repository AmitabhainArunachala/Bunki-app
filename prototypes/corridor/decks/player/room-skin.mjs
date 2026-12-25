/** SRS Study Room · focus skin (owner, 2026-12-20).
 * One small bar in place of Study's header, QA strip and tabs: the way back to Bunki, a colour dot and a menu.
 * It opens in the lake look (owner, 2026-12-22): Study's own day and night print and colours, which follow the phone or
 * the theme the learner chose in Settings. The dot offers six looks of the room's own and any accent colour besides. The menu holds the other screens (Words, Record, Settings; language lives in Settings), the preview's notes
 * and bug buttons, and Back to Bunki. Study's files stay as they are: this module reads Study's public
 * app.read()/navigate() and sets Study's own pickers, as a tap on them would. */

// 湖 is Study itself: its own theme (day and night by the phone unless the learner chose one), nothing painted over
const LAKE='lake';
const LOOKS=Object.freeze([
  {id:'sumi',ja:'墨',en:'Sumi',scheme:'night',base:'dark',ground:'#08090b',surface:'#15181c',ink:'#eeeae2',accent:'#e3b566'},
  {id:'ai',ja:'藍',en:'Ai',scheme:'night',base:'ai',ground:'#070a14',surface:'#121830',ink:'#e8ecf6',accent:'#8fb0ff'},
  {id:'koke',ja:'苔',en:'Koke',scheme:'night',base:'dark',ground:'#070a08',surface:'#131a14',ink:'#e6ece7',accent:'#8fd1a8'},
  {id:'shu',ja:'朱',en:'Shu',scheme:'night',base:'dark',ground:'#0c0807',surface:'#1b1411',ink:'#f3eae4',accent:'#ff7a59'},
  {id:'washi',ja:'紙',en:'Washi',scheme:'day',base:'washi',ground:'#ebe4d6',surface:'#fbf7ef',ink:'#1d1913',accent:'#b23a26'},
  {id:'kiri',ja:'霧',en:'Kiri',scheme:'day',base:'light',ground:'#e6e9ed',surface:'#ffffff',ink:'#12161b',accent:'#2f5bd3'},
]);
// the same six hues, bright on a night look and deep on a day look, so the asked word always reads
const ACCENTS=Object.freeze({
  night:[['#e3b566','金','Gold'],['#ff7a59','朱','Vermilion'],['#8fd1a8','翠','Jade'],['#8fb0ff','空','Sky'],['#c1aef0','藤','Wisteria'],['#f4a9c6','桜','Sakura']],
  day:[['#9a6a12','金','Gold'],['#b23a26','朱','Vermilion'],['#2c7a52','翠','Jade'],['#2f5bd3','空','Sky'],['#6b4fb0','藤','Wisteria'],['#b8457a','桜','Sakura']],
});
const SCREENS=Object.freeze({today:['今日','Today'],words:['単語','Words'],record:['記録','Record'],settings:['設定','Settings']});
const SVG='http://www.w3.org/2000/svg';
const icon=(paths)=>{const svg=document.createElementNS(SVG,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  for(const d of paths){const path=document.createElementNS(SVG,'path');path.setAttribute('d',d);svg.append(path);}return svg;};
const CHEVRON=['M14.5 5.5 8 12l6.5 6.5'];
const DOTS=['M5.5 12h.01','M12 12h.01','M18.5 12h.01'];
const el=(tag,props={},...children)=>{const node=document.createElement(tag);
  for(const [key,value] of Object.entries(props)){
    if(value==null||value===false)continue;
    if(key==='class')node.className=value;else if(key==='style')node.style.cssText=value;
    else if(key.startsWith('on'))node.addEventListener(key.slice(2),value);else node.setAttribute(key,value===true?'':String(value));
  }
  node.append(...children.filter(child=>child!=null&&child!==false));return node;};
const luminance=(hex)=>{const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b;};
const HEX=/^#[0-9a-f]{6}$/i;
const rgbOf=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const hexOf=rgb=>'#'+rgb.map(c=>Math.round(c).toString(16).padStart(2,'0')).join('');
const blend=(a,b,share)=>a.map((c,i)=>c*share+b[i]*(1-share));
const contrast=(a,b)=>{const [x,y]=[luminance(hexOf(a)),luminance(hexOf(b))].sort((p,q)=>q-p);return (x+.05)/(y+.05);};
/** The accent as text. Any colour may be picked for the room, so words written in it (the asked word above all) take as
 * much of it as still reads at 7:1, and the rest from the ink. */
export function readableAccent({accent,ink,surface,floor=7}) {
  if(![accent,ink,surface].every(value=>HEX.test(value)))return null;
  const [a,i,s]=[accent,ink,surface].map(rgbOf);
  for(let step=20;step>0;step-=1){const text=hexOf(blend(a,i,step/20));if(contrast(rgbOf(text),s)>=floor)return text;}
  return ink;
}
/** The saved look, by today's names: Study's own colours were "classic" before the lake look took their place. */
export const roomLookOf=saved=>LOOKS.some(item=>item.id===saved)?saved:LAKE;

export function mountRoomSkin({app,root,port,storagePrefix='bunki-srs-study-room:'}) {
  const html=document.documentElement;
  const store={
    get:key=>{try{return localStorage.getItem(storagePrefix+key);}catch{return null;}},
    set:(key,value)=>{try{if(value==null)localStorage.removeItem(storagePrefix+key);else localStorage.setItem(storagePrefix+key,value);}catch{/* not kept */}},
  };
  const state=()=>{try{return app.read();}catch{return {};}};
  const language=()=>state().interfaceLanguage||(html.lang==='en'?'en':'ja');
  const say=(ja,en)=>{const lang=language();return lang==='en'?en:lang==='both'?`${ja} · ${en}`:ja;};
  const lookId=()=>html.dataset.roomLook||LAKE;
  const look=()=>LOOKS.find(item=>item.id===lookId())||null;
  const scheme=()=>look()?.scheme||(html.style.colorScheme==='light'?'day':'night');

  // ---- Study's own pickers, set as a tap would set them ----
  function setPicker(selector,value){
    const select=root.querySelector(selector);
    if(!select||select.value===value||![...select.options].some(option=>option.value===value))return;
    select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));
  }
  const ownTheme=()=>root.querySelector('select[data-theme-picker]')?.value||'auto';
  function applyLook(id,{save=true}={}){
    const chosen=LOOKS.find(item=>item.id===id);
    if(!chosen&&id!==LAKE)return;
    // A look of the room's own borrows one of Study's themes for its base. The theme the learner has is kept apart, and
    // the lake look gives it back.
    if(chosen){
      if(store.get('room-own-theme')===null&&lookId()===LAKE)store.set('room-own-theme',ownTheme());
      html.dataset.roomLook=id;setPicker('select[data-theme-picker]',chosen.base);
    } else {
      html.dataset.roomLook=LAKE;
      const own=store.get('room-own-theme');
      if(own!==null){setPicker('select[data-theme-picker]',own);store.set('room-own-theme',null);}
    }
    if(save)store.set('room-look',id);
    sync();
  }
  function applyAccent(hex,{save=true}={}){
    if(hex&&HEX.test(hex)){
      html.style.setProperty('--room-accent',hex);
      html.style.setProperty('--room-on-accent',luminance(hex)>.3?'#0b0b0c':'#ffffff');
    } else {html.style.removeProperty('--room-accent');html.style.removeProperty('--room-on-accent');hex=null;}
    if(save)store.set('room-accent',hex);
    sync();
  }

  // ---- The bar ----
  const back=el('button',{type:'button',class:'room-back'});
  const title=el('p',{class:'room-title'});
  const swatch=el('button',{type:'button',class:'room-swatch',onclick:()=>openSheet(swatch,'look')},el('span'));
  const menu=el('button',{type:'button',class:'room-menu',onclick:()=>openSheet(menu)},icon(DOTS));
  const bar=el('header',{class:'room-bar'},back,title,el('div',{class:'room-tools'},swatch,menu));
  back.addEventListener('click',()=>{if(screen()==='today')port.leave?.();else{app.navigate('today');window.scrollTo(0,0);}});
  document.body.append(bar);
  const screen=()=>state().screen||'today';
  let barKey='';
  function paintBar(){
    const now=screen(),key=`${now}|${language()}`;
    if(key===barKey)return;barKey=key;lastAttention=null;
    const home=now==='today';
    back.replaceChildren(icon(CHEVRON),el('span',{},home?'Bunki':say(...SCREENS.today)));
    back.setAttribute('aria-label',home?say('Bunkiに戻る','Back to Bunki'):say('今日に戻る','Back to Today'));
    // Today's own heading names the room; the other screens carry their name in the bar
    if(home||!SCREENS[now])title.replaceChildren();else title.replaceChildren(el('i',{'aria-hidden':'true'}),el('span',{},say(...SCREENS[now])));
    swatch.setAttribute('aria-label',say('色を選ぶ','Colours'));
    menu.setAttribute('aria-label',say('メニュー','Menu'));
  }
  const onScroll=()=>{if(window.scrollY>4)bar.dataset.scrolled='';else delete bar.dataset.scrolled;};
  window.addEventListener('scroll',onScroll,{passive:true});

  // ---- Today: one number, one door; the rest behind one quiet toggle ----
  function wrapNumbers(line){
    // Study's language pass rewrites the line's text in place, so the line is read again whenever its numbers are bare
    if(line.querySelector('.room-num'))return;
    const walker=document.createTreeWalker(line,NodeFilter.SHOW_TEXT),nodes=[];
    while(walker.nextNode())nodes.push(walker.currentNode);
    for(const node of nodes){
      if(node.parentElement?.closest('.room-num,.interface-secondary')||!/\d/.test(node.nodeValue))continue;
      const parts=document.createDocumentFragment();let inside=0,afterNumber=false;
      for(let part of node.nodeValue.split(/(\d[\d,]*)/)){
        if(!part)continue;
        // a zero stays in the words: "0 due" is not a number worth standing up
        if(/^\d/.test(part)&&inside===0&&!/^0+$/.test(part)){parts.append(el('b',{class:'room-num'},part));afterNumber=true;continue;}
        // a number keeps its word on its line ("1 min" never breaks after the 1)
        if(afterNumber)part=part.replace(/^ /,'\u00a0');
        afterNumber=false;
        parts.append(part);inside+=(part.match(/[(（]/g)||[]).length-(part.match(/[)）]/g)||[]).length;
      }
      // no number stood up (a line of zeros): the text stays as Study wrote it, or each pass would write it again and wake
      // the next one for as long as the room is open
      if(parts.querySelector('.room-num'))node.replaceWith(parts);
    }
    // a lone number that leads its line stands above its words ("20 / new cards"); otherwise the line reads across
    // ("5 due · 20 new", "新規カード 20 枚")
    const nums=line.querySelectorAll('.room-num'),lead=nums.length===1?nums[0]:null;
    let before='';if(lead)for(let node=lead.previousSibling;node;node=node.previousSibling)before+=node.textContent;
    line.classList.toggle('room-single',!!lead&&!before.trim());
  }
  function enhanceToday(){
    // the sitting's own counts stand up on the finish screen too
    for(const line of root.querySelectorAll('.finish-screen [data-session-totals]'))wrapNumbers(line);
    const today=root.querySelector('section.today');
    if(!today)return;
    for(const line of today.querySelectorAll('.today-counts'))wrapNumbers(line);
    sayWhyEmpty(today);
    sayWhySilent(today);
    const extra=[...today.children].filter(child=>!child.matches('.screen-head,.today-plan,.room-more-toggle'));
    const hiddenHero=today.querySelector('.today-plan>p.secondary:not([data-study-estimate]):not([data-study-scope]):not([data-day-condition]),.today-plan>.text-link');
    let toggle=today.querySelector(':scope>.room-more-toggle');
    if(!extra.length&&!hiddenHero){toggle?.remove();return;}
    if(!toggle){
      toggle=el('button',{type:'button',class:'room-more-toggle',onclick:()=>{
        if('roomMore' in html.dataset)delete html.dataset.roomMore;else html.dataset.roomMore='';paintToggle(toggle);}});
      today.append(toggle);
    }
    paintToggle(toggle);
  }
  /** A Today with nothing to start never stands bare: Study's own reason stays on the first screen (room-skin.css), a line
   * is written where Study gives none, and one button names the next thing to press. */
  function sayWhyEmpty(today){
    const plan=today.querySelector('.today-plan');
    if(!plan)return;
    const canGoOn=plan.querySelector('[data-start],[data-show-all-decks]');
    let why=plan.querySelector(':scope>[data-room-empty]');
    if(canGoOn){why?.remove();return;}
    const reasons=[...plan.querySelectorAll('[data-day-condition]')],finished=today.dataset.todayState==='finished';
    const needsSettings=reasons.some(line=>/設定|Settings/.test(line.textContent));
    const line=reasons.length||finished?'':say('今、学習できるカードはありません。','There are no cards to study right now.');
    const label=needsSettings?say('設定を開く','Open Settings'):finished?say('もっと練習する','Practise more'):say('学ぶ範囲を選ぶ','Choose what to study');
    const key=`${line}|${label}`;
    if(why?.dataset.roomEmpty===key&&(why===plan.lastElementChild||why.nextElementSibling?.matches('[data-room-silent]')))return;
    why?.remove();
    why=el('div',{class:'room-empty','data-room-empty':key},...(line?[el('p',{},line)]:[]),el('button',{type:'button',class:'primary',onclick:()=>{
      if(needsSettings){app.navigate('settings');window.scrollTo(0,0);return;}
      html.dataset.roomMore='';enhanceToday();
      today.querySelector('[data-custom-session],.library-sheet')?.scrollIntoView({block:'start'});}},label));
    plan.append(why);
  }
  /** Where the address has no voice, Study draws no speaker at all: the first screen says so once, so a silent card is no
   * riddle. */
  function sayWhySilent(today){
    const plan=today.querySelector('.today-plan');
    if(!plan||port.silent!==true)return;
    const text=say('このアドレスには声がないため、カードは読み上げられません。','There is no voice at this address, so cards stay silent here.');
    let line=plan.querySelector(':scope>[data-room-silent]');
    if(line?.textContent===text&&line===plan.lastElementChild)return;
    line?.remove();line=el('p',{class:'room-silent','data-room-silent':''},text);plan.append(line);
  }
  function paintToggle(toggle){
    const open='roomMore' in html.dataset,label=open?say('閉じる','Less'):say('その他の設定','More options');
    if(toggle.textContent!==label)toggle.textContent=label;
    toggle.setAttribute('aria-expanded',String(open));
  }

  // ---- Study's save and sync line: out of the room's screens, into its menu (a dot on ⋯ when it needs a look) ----
  function syncStatus(){
    const offline=root.querySelector('[data-offline-status]:not([hidden])')?.textContent.trim()||'';
    const saved=root.querySelector('[data-save-status]')?.textContent.trim()||'';
    const attention=!!offline||!!root.querySelector('[data-study-sync=attention]');
    return {text:[offline,saved].filter(Boolean).join(' '),attention};
  }
  let lastAttention=null;
  function paintAttention(){
    const {attention}=syncStatus();
    if(attention===lastAttention)return;lastAttention=attention;
    if(attention)menu.dataset.attention='';else delete menu.dataset.attention;
    menu.setAttribute('aria-label',attention?say('メニュー（保存の状態を確認）','Menu (check saving)'):say('メニュー','Menu'));
  }

  // ---- Keeping the room in step with Study ----
  let lastGround='',lastScheme='';
  function paintAccentText(){
    const style=getComputedStyle(html),read=name=>style.getPropertyValue(name).trim();
    const text=lookId()===LAKE?null:readableAccent({accent:html.style.getPropertyValue('--room-accent').trim()||look()?.accent||'',ink:read('--ink'),surface:read('--surface')});
    // A colour of the learner's own also draws the focus ring, the main button and the marks of a choice: it moves toward
    // the ink until it stands out from the ground (3 to 1), and its letters take whichever of dark and white reads better.
    const pick=html.style.getPropertyValue('--room-accent').trim(),mark=pick?readableAccent({accent:pick,ink:read('--ink'),surface:read('--ground'),floor:3}):null;
    const put=(name,value)=>{if((html.style.getPropertyValue(name)||null)===value)return;if(value)html.style.setProperty(name,value);else html.style.removeProperty(name);};
    put('--room-accent-text',text);put('--room-accent-mark',mark);
    if(mark)put('--room-on-accent',contrast(rgbOf('#0b0b0c'),rgbOf(mark))>=contrast(rgbOf('#ffffff'),rgbOf(mark))?'#0b0b0c':'#ffffff');
  }
  function sync(){
    paintAccentText();
    const sch=scheme();
    if(sch!==lastScheme){lastScheme=sch;html.dataset.roomScheme=sch;}
    const ground=getComputedStyle(html).getPropertyValue('--ground').trim();
    if(ground&&ground!==lastGround){lastGround=ground;port.setGround?.(ground);const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=ground;}
    paintBar();paintAttention();
  }
  let queued=false;
  const tick=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;if(screen()!=='today'&&'roomMore' in html.dataset)delete html.dataset.roomMore;enhanceToday();sync();refreshSheet();});};
  const appObserver=new MutationObserver(tick);appObserver.observe(root,{childList:true,subtree:true});
  const rootObserver=new MutationObserver(tick);rootObserver.observe(html,{attributes:true,attributeFilter:['data-theme','lang']});

  // ---- The look sheet (and the menu: the same sheet, the looks first) ----
  let sheet=null,scrim=null,opener=null;
  function close(){
    if(!sheet)return;
    const [s,c]=[sheet,scrim];sheet=scrim=null;
    s.dataset.closing='';c.dataset.closing='';
    const done=()=>{s.remove();c.remove();};
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)done();else setTimeout(done,180);
    document.removeEventListener('keydown',onKey,true);
    opener?.focus?.({preventScroll:true});opener=null;
  }
  function onKey(event){
    if(!sheet)return;
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();return;}
    if(event.key==='Tab'){
      const focusable=[...sheet.querySelectorAll('button,input')].filter(node=>!node.disabled&&node.offsetParent!==null);
      if(!focusable.length)return;
      const first=focusable[0],last=focusable.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  }
  function lookBody(){
    const current=lookId(),accent=html.style.getPropertyValue('--room-accent').trim().toLowerCase();
    const lake=el('button',{type:'button',class:'room-look room-look-lake','aria-pressed':String(current===LAKE),'aria-label':say('湖（昼と夜）','Lake, day and night'),
      onclick:()=>{applyAccent(null);applyLook(LAKE);}},el('b',{lang:'ja'},'湖'),el('small',{},'Lake'));
    const looks=el('div',{class:'room-looks',role:'group','aria-label':say('色合い','Looks')},lake,...LOOKS.map(item=>el('button',{
      type:'button',class:'room-look','aria-pressed':String(current===item.id),'aria-label':`${item.ja} ${item.en}`,
      style:`--sw-ground:${item.ground};--sw-surface:${item.surface};--sw-ink:${item.ink};--sw-accent:${current===item.id&&accent?accent:item.accent}`,
      onclick:()=>{applyAccent(null);applyLook(item.id);}},el('b',{lang:'ja'},item.ja),el('small',{},item.en))));
    const palette=ACCENTS[scheme()]||ACCENTS.night,known=palette.some(([hex])=>hex===accent);
    const shown=accent||(look()?.accent??'');
    const custom=el('input',{type:'color',value:HEX.test(shown)?shown:'#e3b566','aria-label':say('好きな色','Any colour'),
      oninput:event=>{if(lookId()===LAKE)applyLook(scheme()==='day'?'kiri':'sumi');applyAccent(event.target.value,{save:false});},onchange:event=>applyAccent(event.target.value)});
    const accents=el('div',{class:'room-accents',role:'group','aria-label':say('アクセント','Accent')},
      ...palette.map(([hex,ja,en])=>el('button',{type:'button',class:'room-accent','aria-label':say(ja,en),
        'aria-pressed':String(current!==LAKE&&(accent?accent===hex:look()?.accent===hex)),style:`--sw:${hex};--room-check:${luminance(hex)>.3?'#111':'#fff'}`,
        onclick:()=>{if(current===LAKE)applyLook(scheme()==='day'?'kiri':'sumi');applyAccent(hex===look()?.accent?null:hex);}})),
      el('span',{class:'room-accent room-accent-custom','data-selected':!!accent&&!known||null},custom));
    const note=current===LAKE?el('p',{class:'room-note'},say('昼と夜は端末の表示に合わせて変わります。ほかの色は「設定」で選べます。','Day and night follow your device. More colours are in Settings.')):null;
    return [
      el('div',{class:'room-grab','aria-hidden':'true'}),
      el('h2',{id:'room-sheet-title'},say('色','Colour')),
      el('section',{class:'room-sec'},el('p',{class:'room-label'},say('色合い','Look')),looks,note),
      el('section',{class:'room-sec'},el('p',{class:'room-label'},say('アクセント','Accent')),accents),
    ];
  }
  function menuBody(){
    const now=screen();
    const row=(label,onclick,extra={})=>el('button',{type:'button',class:'room-row',onclick,...extra},el('span',{},label));
    const go=Object.entries(SCREENS).filter(([id])=>id!==now).map(([id,words])=>row(say(...words),()=>{close();app.navigate(id);window.scrollTo(0,0);}));
    const tools=(port.tools?.list?.()||[]).map(tool=>row(say(tool.ja,tool.en),()=>{close();port.tools.open(tool.id);},{'data-tool':tool.id}));
    const status=syncStatus();
    return [
      el('div',{class:'room-grab','aria-hidden':'true'}),
      el('h2',{id:'room-sheet-title',class:'room-visually-hidden'},say('メニュー','Menu')),
      status.text?el('p',{class:'room-status','data-attention':status.attention||null,role:'status'},status.text):null,
      el('div',{class:'room-rows',role:'group','aria-label':say('移動','Go to')},...go),
      tools.length?el('div',{class:'room-rows room-rows-quiet'},...tools):null,
      el('div',{class:'room-rows'},el('button',{type:'button',class:'room-row room-exit',onclick:()=>{close();port.leave?.();}},icon(CHEVRON),el('span',{},say('Bunkiに戻る','Back to Bunki')))),
    ];
  }
  let sheetMode='menu';
  const sheetBody=()=>sheetMode==='look'?lookBody():menuBody();
  let sheetKey='';
  function refreshSheet(){
    if(!sheet)return;
    const key=`${sheetMode}|${lookId()}|${html.style.getPropertyValue('--room-accent')}|${language()}|${screen()}|${sheetMode==='menu'?syncStatus().text:''}`;
    if(key===sheetKey)return;sheetKey=key;
    const focused=document.activeElement,index=[...sheet.querySelectorAll('button,input')].indexOf(focused),scroll=sheet.scrollTop;
    const picking=focused?.type==='color';
    if(picking)return; // the colour picker stays open while its colour is tried
    sheet.replaceChildren(...sheetBody());sheet.scrollTop=scroll;
    if(index>=0)sheet.querySelectorAll('button,input')[index]?.focus({preventScroll:true});
  }
  function openSheet(from,mode='menu'){
    if(sheet){close();return;}
    opener=from;sheetMode=mode;
    scrim=el('div',{class:'room-scrim',onclick:close});
    sheet=el('div',{class:'room-sheet','data-mode':mode,role:'dialog','aria-modal':'true','aria-labelledby':'room-sheet-title'},...sheetBody());
    sheetKey='';
    document.body.append(scrim,sheet);
    document.addEventListener('keydown',onKey,true);
    sheet.querySelector('.room-look[aria-pressed=true],.room-row')?.focus({preventScroll:true});
    // a downward swipe that starts at the top of the sheet puts it away
    let startY=null;
    sheet.addEventListener('touchstart',event=>{startY=sheet.scrollTop<=0?event.touches[0].clientY:null;},{passive:true});
    sheet.addEventListener('touchmove',event=>{if(startY!=null&&event.touches[0].clientY-startY>70){startY=null;close();}},{passive:true});
  }

  // a theme picked by hand in Study's own Settings is a choice of Study's colours: the room steps aside for it
  const onPick=event=>{if(event.isTrusted&&event.target?.matches?.('select[data-theme-picker]')&&lookId()!==LAKE){store.set('room-own-theme',null);applyAccent(null);applyLook(LAKE);}};
  root.addEventListener('change',onPick,true);

  // the preview's floating notes and bug buttons move into the menu while the room is open
  port.tools?.carry?.(true);

  // ---- First paint ----
  const savedLook=roomLookOf(store.get('room-look'));
  // a look kept from before the learner's theme was kept apart: what the picker shows now is the look's base, not a choice
  if(savedLook!==LAKE&&store.get('room-own-theme')===null)store.set('room-own-theme','auto');
  applyLook(savedLook,{save:false});
  const savedAccent=store.get('room-accent');
  if(savedLook!==LAKE&&savedAccent&&HEX.test(savedAccent))applyAccent(savedAccent,{save:false});
  enhanceToday();sync();
  // the bar is up: the host may take its own way out away
  port.barReady?.();

  return {
    close,
    dispose(){close();port.tools?.carry?.(false);root.removeEventListener('change',onPick,true);appObserver.disconnect();rootObserver.disconnect();window.removeEventListener('scroll',onScroll);bar.remove();},
  };
}
