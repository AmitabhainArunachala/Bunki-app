import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installNightChart } from '../../prototypes/corridor/sky/star7/night-chart.mjs';
class Element {
 getContext(){return null}
 contains(e){return all(this).includes(e)}
 prepend(child){this.children.unshift(child); child.parentNode=this}
 get hidden(){return this.isHidden??false} set hidden(h){this.isHidden=!!h}
 querySelector(s){return s.startsWith('.')?many(this,s.slice(1))[0]||null:null}

 constructor(tag,doc){Object.assign(this,{tagName:tag.toUpperCase(),ownerDocument:doc,children:[],listeners:{},dataset:{},attrs:{},value:'',className:'',text:'',open:false,style:{setProperty(k,v){this[k]=v;}},isConnected:true});}
 append(...nodes){for(const n of nodes){if(typeof n==='string')this.text+=n;else {n.parentNode=this;this.children.push(n)}}}
 appendChild(n){this.append(n);return n}
 replaceChildren(...nodes){this.text='';this.children=[];this.append(...nodes)}
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='class')this.className=String(v)}
 getAttribute(k){return this.attrs[k]??null}
 get textContent(){return this.text+this.children.map(c=>c.textContent).join('')}
 set textContent(t){this.text=String(t);this.children=[]}
 addEventListener(k,f){(this.listeners[k]??=[]).push(f)}
 removeEventListener(k,f){this.listeners[k]=this.listeners[k]?.filter(x=>x!==f)}
 fire(k,v={}){let e={target:this,currentTarget:this,preventDefault(){},stopPropagation(){},...v};for(const f of this.listeners[k]||[])f(e);this['on'+k]?.(e)}
 click(){this.fire('click')}
 remove(){this.isConnected=false;if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(c=>c!==this)}
 focus(){this.ownerDocument.activeElement=this} scrollIntoView(){} scrollTo(){}
 showModal(){assert.ok(!this.open);this.open=true}
 close(){if(this.open){this.open=false;this.fire('close')}}
}
const all=el=>[el,...el.children.flatMap(all)];
const many=(el,cls)=>all(el).filter(c=>c.className.split(/\s+/).includes(cls));
const one=(el,cls)=>{const found=many(el,cls)[0];assert.ok(found,cls);return found};

function arrange(ja=false){
 const doc={createTextNode(t){return String(t)},createElement(tag){return new Element(tag,doc)},intro:null,querySelector(s){return s==='.pl-intro'?this.intro:null}};
 const ui=doc.createElement('div'),wrap=doc.createElement('div');wrap.append(ui);
 const chars=Array.from('人言手水木糸宀一');
 const realms=chars.map((mark,i)=>({i,mark,ja:mark+'の世界',en:'Realm '+mark}));
 const cons=chars.map((label,i)=>({i,label,realm:i,nameJa:label+'の仲間',gloss:'Family '+label,members:[i]}));
 const star={ok:true,hid:new Set(),realms,cons,con:cons.map(c=>c.i),words:chars.map((_,i)=>[3,4].includes(i)?[0]:[]),wv:null,face:3,sel:-1,word:-1,con1:-1,far:false,fzS:0};
 const S={W:390,H:844,foot:56,px:195,py:390,dpr:2,look:'hokusai',frame:0,dead:false,paused:false};
 const calls=[];
 const W={ready:true,lens:'star',star,D:{kanji:chars.map(c=>[c]),words:[['水木',0,0,0,[3,4]]]},rdS:['すいもく'],web:{isOpen:()=>false},
 nightPoint(i,out){if(this.noPin===i)return false;out[0]=195+80*Math.cos(i*Math.PI/4);out[1]=390+80*Math.sin(i*Math.PI/4);return true},
 nightBookmark(){return ()=>{calls.push('back');star.con1=-1;return true}},
 starFrame(i){calls.push(['frame',i]);star.con1=i;return true},
 starGo(k){calls.push(['go',k]);star.sel=k;return true},
 starWordOpen(w){calls.push(['word',w]);star.wv={wi:w};return true}};
 const api={ok:true,W,S,ui,wrap,opt:{lang:ja?'ja':'en'},wall:{mode:()=>''}};
 const chart=installNightChart(api);
 const sync=()=>{S.frame++;chart.sync()};
 sync();
 return {api,doc,W,S,star,chart,ui,calls,sync};
}
test('Within a view, aim eight pins at true points. No stale pins on losing a point or fallback',()=>{
 const {chart,W,S,api,star,ui,sync,doc}=arrange();
 assert.equal(W.nightChart,chart);
 assert.equal(installNightChart(api),chart);
 assert.equal(many(ui,'nc-chart').length,1);
 const root=one(ui,'nc-chart');assert.ok(!root.hidden);
 assert.equal(chart.ready,false);
 star.far=true;star.fzS=1;sync();
 assert.equal(chart.ready,true);assert.ok(!one(ui,'nc-rose').hidden);
 const pins=many(ui,'nc-pin');assert.equal(pins.length,8);
 assert.equal(new Set(pins.map(p=>p.style.transform)).size,8);
 for(const pin of pins) assert.ok(pin.getAttribute('aria-label')&&pin.textContent.length);
 W.noPin=3;sync();assert.equal(chart.ready,false);assert.ok(one(ui,'nc-rose').hidden);
 W.noPin=null;sync();assert.equal(chart.ready,true);
 star.sel=2;sync();assert.equal(chart.ready,false);assert.ok(root.hidden);
 star.sel=-1;sync();assert.ok(!root.hidden);
 assert.equal(pins[2].dataset.seen,'1');
 assert.notEqual(pins[3].dataset.seen,'1');
 api.wall.mode=()=> 'wall';sync();assert.ok(root.hidden);api.wall.mode=()=>'';
 W.lens='river';sync();assert.ok(root.hidden);W.lens='star';
 W.web.isOpen=()=>true;sync();assert.ok(root.hidden);W.web.isOpen=()=>false;
 doc.intro={hidden:false};sync();assert.ok(root.hidden);doc.intro.hidden=true;sync();assert.ok(!root.hidden);
 chart.destroy();chart.destroy();sync();
 assert.ok(!W.nightChart);assert.equal(ui.children.length,0);
});
test('Opening and searching never fly. Choosing follows the original world API and returns exactly once',()=>{
 const {chart,ui,W,S,star,calls,sync}=arrange();
 one(ui,'nc-map').click();
 const sheet=one(ui,'nc-sheet');assert.ok(sheet.open);assert.deepEqual(calls,[]);
 assert.equal(chart.key({key:'ArrowUp',composedPath:()=>[one(ui,'nc-query')]}),true);
 one(sheet,'nc-row').click();sync();assert.deepEqual(calls,[['frame',3]]);assert.ok(!sheet.open);
 const prior=one(ui,'nc-prior');assert.ok(!prior.hidden);prior.click();sync();assert.deepEqual(calls,[['frame',3],'back']);assert.ok(prior.hidden);
 function find(q){one(ui,'nc-map').click();const box=one(sheet,'nc-query');box.value=q;box.fire('input');one(sheet,'nc-row').click();sync()}
 find('水木');assert.deepEqual(calls.at(-1),['word',0]);assert.ok(one(ui,'nc-chart').hidden);
 star.wv=null;sync();find('手');assert.deepEqual(calls.at(-1),['go',2]);
 star.sel=-1;sync();one(ui,'nc-map').click();chart.destroy();assert.ok(!sheet.open);
});
test('No mystery work during loading or destruction. Native dialog keys, no timers or storage',()=>{
 assert.equal(installNightChart(null),null);
 const {W,S,chart,star,ui,sync}=arrange(true);
 const root=one(ui,'nc-chart');
 assert.match(one(ui,'nc-map').textContent,/[\u3040-\u9faf]/u);
 assert.equal(chart.key({key:'ArrowLeft',composedPath:()=>[]}),false);
 S.paused=true;sync();assert.ok(root.hidden);
 S.paused=false;sync();assert.ok(!root.hidden);
 S.dead=true;sync();assert.equal(ui.children.length,0);assert.ok(!W.nightChart);
 const s=readFileSync(new URL('../../prototypes/corridor/sky/star7/night-chart.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(s,/localStorage|sessionStorage|indexedDB|innerHTML|insertAdjacentHTML|fetch\s*\(|requestAnimationFrame|setInterval|setTimeout|getBoundingClientRect|offsetWidth|eval\(/u);
});
test('mobile word branches reserve the native front room and close with a stale or covered view',()=>{
 const {W,S,api,star,chart,ui,sync,doc}=arrange();
 const lay={W:S.W,H:S.H,nar:true,wi:0,text:'水木',capY:208,groups:[],glyphs:[{k:3,ch:'水'},{k:4,ch:'木'}]};
 const v=star.wv={wi:0,a:.2,lay,cap:{h:98,w:200}};
 sync();assert.equal(chart.forked,null);
 v.a=1;sync();
 assert.equal(chart.forked===v,true,'live word only');
 const tray=one(ui,'nc-inlay');assert.ok(tray&&!tray.hidden);
 assert.equal(ui.dataset.wordBranches,'on');assert.equal(one(ui,'nc-chart').hidden,true);
 const keys=all(tray).filter(b=>b.tagName==='BUTTON');
 assert.equal(keys.length,2);
 for(const key of ['Enter',' '])assert.equal(chart.key({key,composedPath:()=>[keys[0],tray,ui]}),true);
 assert.equal(chart.key({key:'Escape',composedPath:()=>[keys[1],tray,ui]}),false);
 W.web.isOpen=()=>true;sync();assert.equal(chart.forked,null);assert.ok(tray.hidden);
 W.web.isOpen=()=>false;sync();assert.equal(chart.forked===v,true);
 S.paused=true;sync();assert.equal(chart.forked,null);assert.equal(ui.dataset.wordBranches,undefined);
 S.paused=false;v.lay.nar=false;sync();assert.equal(chart.forked,null);
 v.lay.nar=true;sync();assert.equal(chart.forked===v,true);
 chart.destroy();assert.equal(many(ui,'nc-inlay').length,0);assert.equal(chart.forked,null);assert.equal(ui.dataset.wordBranches,undefined);
});
test('the central word and native close target remain when narrow branches take their turn',()=>{
 const src=readFileSync('prototypes/corridor/sky/star7/sky-world.js','utf8');
 const body=src.slice(src.indexOf('function wordDraw('),src.indexOf('function wordOpen('));
 const ownership=body.indexOf('W.nightChart?.forked');
 assert.ok(ownership>body.indexOf('if (cur) st.vHits.length = 0'));
 assert.ok(ownership < body.indexOf("st.vHits.push({ t: 'vk'"));
 assert.ok(body.includes("st.vHits.push({ t: 'vv'"));
 assert.ok(body.includes('lay.nar'));const layout=src.slice(src.indexOf('function wordLayout('),src.indexOf('function wordRoute('));
 assert.ok(layout.includes('(S.W - 120) / (n * 1.03)'));
 assert.ok(layout.includes('nar ? S.W - 120 : S.W - 28'));
 assert.ok(layout.includes('cx = nar ? (S.W - 24) / 2 : S.px'));
 for(let width=320;width<900;width++){
  const cx=(width-24)/2,span=width-120;
  assert.ok(cx-span/2>=48 && cx+span/2<=width-72);
 }
});

test('Selected phone stars yield only to their live word group, which gives back the keyboard on exit',()=>{
 const {doc,ui,star,S,W,chart,sync,api}=arrange();
 doc.createElementNS=(ns,t)=>doc.createElement(t);
 Object.assign(star,{sel:3,selA:1,diveZ:0,fzS:0,far:false,
   sx:{3:190},sy:{3:390},cs:{3:76},dx:{3:0},dy:{3:0},
   lay:{k:3,cs:70,items:[{wi:0}]},places:[{k:3}]});
 sync();
 assert.equal(chart.fanned?.lay,star.lay);
 assert.equal(ui.dataset.starWords,'on');
 const word=one(ui,'nc-star-word');
 assert.match(word.textContent,/水木/u);
 for(const key of ['Enter',' '])assert.equal(chart.key({key,composedPath:()=>[word,ui]}),true);
 assert.equal(chart.key({key:'Escape',composedPath:()=>[word,ui]}),false);
 assert.equal(chart.forked,null);
 api.wall.mode=()=>'open';sync();assert.equal(chart.fanned,null);
 assert.ok(one(ui,'nc-star-words').hidden);
 api.wall.mode=()=>'';sync();assert.equal(chart.fanned?.k,3);
 W.web.isOpen=()=>true;sync();assert.equal(chart.fanned,null);
 W.web.isOpen=()=>false;S.paused=true;sync();assert.equal(chart.fanned,null);
 S.paused=false;sync();assert.equal(chart.fanned?.k,3);
 star.sel=-1;sync();assert.ok(!ui.dataset.starWords);assert.equal(chart.fanned,null);
 chart.destroy();assert.equal(ui.children.length,0);assert.ok(!ui.dataset.starWords);
});
