import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {runInNewContext} from 'node:vm';

export const root=fileURLToPath(new URL('../',import.meta.url));
export const rows=await import(pathToFileURL(join(root,'modules/lookup-rows.mjs')).href);
const source=readFileSync(join(root,'corridor.js'),'utf8');
function declaration(name){
  const marker='\nfunction '+name+'(', at=source.indexOf(marker);
  assert.ok(at>=0&&at===source.lastIndexOf(marker),'Expected one named function '+name);
  const end=source.indexOf('\n}',at);
  assert.ok(end>at,'Missing closing brace for '+name);
  return source.slice(at+1,end+2);
}
const hostCode=['renderSearchPage','typedSearchLens','recentLookups','refreshWordsDiscovery','renderWordsDoors','invokerKey',
  'restoreDialogInvoker'].map(declaration).join('\n');

export const life=Object.freeze({t:'word',id:'生物',w:'生物',r:'せいぶつ',reading:'せいぶつ',
  seq:1379430,g:'living thing',matchedGloss:'living thing'});
export const food=Object.freeze({t:'word',id:'生物',w:'生物',r:'なまもの',reading:'なまもの',
  seq:'1379440',g:'raw food',matchedGloss:'raw food'});
export const core=Object.freeze({t:'word',id:'生物',w:'生物',r:'せいぶつ',g:'living thing',core:true});
export const kanji=Object.freeze({t:'kanji',id:'生',w:'生',r:'セイ',g:'life'});

const capture=opts=>opts===true||!!opts?.capture;
class Events {
  events=new Map();
  addEventListener(type,fn,opts){
    const list=this.events.get(type)||[];
    if(!list.some(l=>l.fn===fn&&l.capture===capture(opts)))
      list.push({fn,capture:capture(opts),once:!!opts?.once});
    this.events.set(type,list);
  }
  removeEventListener(type,fn,opts){
    const list=this.events.get(type)||[];
    this.events.set(type,list.filter(l=>l.fn!==fn||l.capture!==capture(opts)));
  }
  emit(type,fields={}){
    const e={type,target:this,defaultPrevented:false,detail:0,
      preventDefault(){this.defaultPrevented=true},
      stopPropagation(){this.stopped=true},
      stopImmediatePropagation(){this.stopped=this.immediate=true},...fields};
    const path=[];
    for(let n=this;n;n=n.parentElement)path.push(n);
    if(this.ownerDocument&&this.isConnected)path.push(this.ownerDocument,this.ownerDocument.defaultView);
    function visit(node,phase){
      e.currentTarget=node;
      for(const l of [...(node.events.get(type)||[])]){
        if(l.capture!==phase)continue;
        if(l.once)node.removeEventListener(type,l.fn,phase);
        l.fn.call(node,e);
        if(e.immediate)break;
      }
    }
    for(const node of path.slice().reverse()){visit(node,true);if(e.stopped&&node!==this)return e}
    if(!e.immediate)for(const node of path){visit(node,false);if(e.stopped)break}
    return e;
  }
}
class Element extends Events {
  parentElement=null; children=[]; attrs=new Map(); dataset={}; own=''; id=''; value='';
  detachCount=0;focusCount=0;scrollWidth=0;clientWidth=0;
  constructor(doc,tag,classes='',text=''){
    super();this.ownerDocument=doc;this.tagName=tag.toUpperCase();
    this.classList=new Set(classes.split(/\s+/).filter(Boolean));
    this.classList.contains=k=>this.classList.has(k);
    this.classList.toggle=(k,yes=!this.classList.has(k))=>{if(yes)this.classList.add(k);else this.classList.delete(k);return yes};
    this.own=String(text??'');
  }
  get isConnected(){return !!this.ownerDocument.body?.contains(this)}
  get firstChild(){return this.children[0]||null}
  sibling(d){const all=this.parentElement?.children;return (all&&all[all.indexOf(this)+d])||null}
  before(node){this.parentElement?.insertBefore(node,this)}
  get previousElementSibling(){return this.sibling(-1)}
  get nextElementSibling(){return this.sibling(1)}
  get textContent(){return this.own+this.children.map(c=>c.textContent).join('')}
  set textContent(s){this.replaceChildren();this.own=String(s)}
  setAttribute(k,v){this.attrs.set(k,String(v))}
  getAttribute(k){return this.attrs.get(k)??null}
  contains(n){for(;n;n=n.parentElement)if(n===this)return true;return false}
  matches(sel){
    return sel.split(',').some(s=>{
      s=s.trim();
      if(s==='[hidden]')return !!this.hidden;
      if(s==='[inert]')return !!this.inert;
      if(s[0]==='#')return this.id===s.slice(1);
      if(s[0]==='.')return s.slice(1).split('.').every(k=>this.classList.has(k));
      return this.tagName.toLowerCase()===s;
    });
  }
  closest(sel){for(let n=this;n;n=n.parentElement)if(n.matches(sel))return n;return null}
  querySelectorAll(sel){
    if(sel.startsWith(':scope > '))return this.children.filter(n=>n.matches(sel.slice(9)));
    const list=[];
    for(const c of this.children){if(c.matches(sel))list.push(c);list.push(...c.querySelectorAll(sel))}
    return list;
  }
  querySelector(sel){return this.querySelectorAll(sel)[0]||null}
  remove(){
    if(!this.parentElement)return;
    // Native remove/insert of an active button loses focus even if the same node is reinserted.
    if(this.contains(this.ownerDocument.activeElement))this.ownerDocument.activeElement=this.ownerDocument.body;
    const all=this.parentElement.children;all.splice(all.indexOf(this),1);
    this.parentElement=null;this.detachCount++;
  }
  insertBefore(n,ref){
    assert.ok(ref===null||ref.parentElement===this,'Detached reference');
    if(n===ref)return n;
    n.remove();n.parentElement=this;
    this.children.splice(ref===null?this.children.length:this.children.indexOf(ref),0,n);
    return n;
  }
  append(...nodes){for(const n of nodes)this.insertBefore(n,null)}
  replaceWith(n){const p=this.parentElement;p.insertBefore(n,this);this.remove()}
  replaceChildren(...nodes){for(const old of [...this.children])old.remove();this.own='';this.append(...nodes)}
  focus(opts){
    if(!this.isConnected||this.closest('[hidden],[inert]'))return;
    this.focusCount++;this.focusOptions=opts;
    if(this.ownerDocument.activeElement===this)return;
    this.ownerDocument.activeElement=this;this.emit('focus');
  }
  click(){return this.emit('click',{detail:0})}
}

export function dom(){
  const win=new Events(),doc=new Events(),tasks=[],frames=[];
  doc.defaultView=win;
  const el=(tag,css,text)=>new Element(doc,tag,css,text);
  doc.body=el('body');doc.activeElement=doc.body;
  doc.getElementById=id=>doc.body.querySelector('#'+id);
  doc.querySelectorAll=sel=>doc.body.querySelectorAll(sel);
  doc.querySelector=sel=>doc.body.querySelector(sel);
  win.setTimeout=(fn,ms)=>{assert.equal(ms,0);tasks.push(fn);return tasks.length};
  win.requestAnimationFrame=fn=>{frames.push(fn);return frames.length};
  const timers=()=>{for(const fn of tasks.splice(0))fn()};
  const frame=()=>{for(const fn of frames.splice(0))fn(16)};
  const main=el('main');doc.body.append(main);
  const events=[];
  function go(node,{invoker}={}){events.push({node:{...node},invoker})}
  return {win,doc,el,main,timers,frame,events,go};
}
export function list(){
  const h=dom(),input=h.el('input'),results=h.el('div','search-page-results');
  h.main.append(input,results);
  const paint=(hits,message='')=>rows.presentResults({el:h.el,input,results,hits,message,open:h.go});
  return {...h,input,results,paint,all:()=>results.querySelectorAll('.nav-search-row')};
}
export const pointer=(target,type,pointerId,fields={})=>target.emit(type,
  {pointerType:'touch',button:0,isPrimary:true,pointerId,detail:1,...fields});

export function room({ranked=null}={}){
  const h=dom(),{win,doc,el,main}=h;
  const S={view:'search',navQ:'',stack:[],searchLens:'words',obslog:[]};
  const offers=new Map(),guesses=new Map();
  const tx=(ja,en)=>en;
  win.BunkiSkipUI={parse:q=>({kind:q.startsWith('skip:')?'skip':'text'})};
  const c={...rows,S,el,tx,go:h.go,document:doc,window:win,innerInvokers:new WeakMap(),
    requestAnimationFrame:win.requestAnimationFrame,navSearchRepaint:null,
    focusProseWord:(n,opts)=>n?.focus(opts),wireLensStrip(){},
    personalHost:null,placesLayout:()=>false,withEn:(n,en)=>{n.textContent=en;return n},
    searchResults:q=>offers.get(q)||[],searchNearMisses:q=>guesses.get(q)||[],
    ensureDictionaryIndex:()=>Promise.resolve(),skipState:()=>(S.skipUi??={sessions:{}}),
    renderSkipLookup(host){const b=el('button','skip-hit');b.addEventListener('click',()=>c.skips++);host.append(b)},
    skips:0,renderSavedShelf(){},renderWordWeb:()=>null,
    D:{},wordsLevelObserver:null,ladderVisit:null,levelPicker:()=>el('select','learning-level'),
    learningLevel:{mode:'auto',value:'N5',subscribe:()=>()=>{}},
    foundationDoor(id,ja,en){const b=el('button');b.id=id;b.append(el('span','l-ja',en));return b}};
  const replies=new Map();
  if(ranked)delete c.searchResults; // the named declaration below owns this branch
  if(ranked)Object.assign(c,{
    searchIndex:ranked,buildSearchIndex(){},D:{dictionarySearchCache:replies},
    dictionarySearchContext:q=>({q,hasKanji:true}),requestDictionarySearch(){},
    // No exact display alias is present in this one synthetic ranking. Never
    // silently substitute a different D23 canonicalization rule for one.
    searchRowShownByCore(e,core){
      assert.ok(!core||e.g!==core.g||e.r!==core.r||e.w!==core.w,'Fixture needs actual D23 alias resolver');
      return false;
    }
  });
  runInNewContext(hostCode+(ranked?'\n'+declaration('searchResults'):''),c,
    {filename:'lookup host declarations',timeout:1500});
  c.renderSearchPage(main);h.frame();
  const input=doc.getElementById('nav-search-input'),results=doc.getElementById('search-skip-results');
  assert.ok(input&&results,'Expected live search room');
  const write=q=>{input.value=q;input.emit('input')};
  const all=()=>results.querySelectorAll('.nav-search-row');
  const enter=(isComposing=false)=>input.emit('keydown',{key:'Enter',isComposing});
  const keyFor=row=>c.invokerKey(row);
  const restore=key=>{S.dialogInvoker=key;doc.activeElement=doc.body;c.restoreDialogInvoker()};
  const back=row=>restore(keyFor(row));
  // Exercise the actual two focus fragments from render(), around a fresh search
  // mount. The rest of the app, including scheduling and learner records, is absent.
  function remount(){
    const capture=source.indexOf('  const focusKey = (() => {');
    const captured=source.indexOf("  const root = $('#app');",capture);
    const replay=source.indexOf('  if (focusKey && document.activeElement === document.body) {',captured);
    const done=source.indexOf('  adoptSaveMenuOwner();',replay);
    assert.ok(capture>0&&captured>capture&&replay>captured&&done>replay,'Refresh render focus extraction');
    const app=el('div');app.id='app';
    doc.body.append(app);app.append(main);
    // Appending an already connected subtree removed focus. The actual selection
    // belongs on the old row immediately before render captures the focus key.
    return selected=>{
      selected.focus();
      const program=source.slice(capture,captured)+"\nmountSearch();\n"+source.slice(replay,done);
      runInNewContext(program,{...c,$:s=>doc.querySelector(s),CSS:{escape:String},
        FOCUS_STATE_CLASSES:new Set(),lastRenderedView:S.view,root:app,
        mountSearch(){main.replaceChildren();c.renderSearchPage(main)}},{filename:'render focus fragments',timeout:1500});
    };
  }
  return {...h,S,offers,guesses,input,results,write,all,enter,back,keyFor,restore,replies,remount,
    redraw:()=>c.navSearchRepaint(),recent:()=>c.renderWordsDoors(main),skipCount:()=>c.skips};
}
