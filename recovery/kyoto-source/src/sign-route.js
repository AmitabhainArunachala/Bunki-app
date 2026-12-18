import {BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, NormalBlending} from 'three';
import {mountLight} from './night-train.mjs';
import {captureInk, liftFrame, liftView} from './lift-frame.js';
import {createLiftPlayer, makeInkPlane} from './lift-player.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = t => t * t * (3 - 2 * t);
const snapshot = ({pivot,dist,pitch,yaw}) => ({pivot:pivot.clone(),dist,pitch,yaw});

// The street owns plain taps. A gesture is claimed only on actual ink and only once its intent is clear.
export function attachSignLift({canvas,stage,camera,scene,control,button,rect,pick,choose,open,ready,reduced,say,neighbors=[],now=()=>performance.now()}) {
  const doc=canvas.ownerDocument;
  const ac=new AbortController();
  const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:ac.signal,capture:true,passive:false});
  let current=null, pending=null, pinch=null, wheelAt=null, suppressUntil=0, nextCheck=0, shown=null;
  let torn=false, arrival=null;
  const peers=Array.isArray(neighbors)?neighbors:[];
  let peerVisible=null;
  const eat=e=>{e.preventDefault();e.stopImmediatePropagation();};
  const local=(x,y)=>({x:x-rect().left,y:y-rect().top});
  function hidePeers() {
    if(!peers.length||peerVisible)return;
    peerVisible=peers.map(mesh=>mesh.visible===true);
    for(const mesh of peers)mesh.visible=false;
  }
  function restorePeers() {
    const flags=peerVisible;
    peerVisible=null;
    if(!flags)return;
    peers.forEach((mesh,i)=>{mesh.visible=flags[i];});
  }
  function haloBox(halo) {
    try {
      if(!halo||typeof halo.getBoundingClientRect!=='function')return null;
      if(halo.isConnected===false)return null;
      const box=halo.getBoundingClientRect();
      const r=rect();
      if(!box||!r)return null;
      const nums=[box.left,box.top,box.width,box.height,r.left,r.top,r.width,r.height];
      if(!nums.every(v=>typeof v==='number'&&Number.isFinite(v)))return null;
      if(!(box.width>0)||!(box.height>0)||!(r.width>0)||!(r.height>0))return null;
      const x=box.left+box.width*.5-r.left;
      const y=box.top+box.height*.5-r.top;
      if(x<-box.width||x>r.width+box.width||y<-box.height||y>r.height+box.height)return null;
      const layout=halo.offsetWidth;
      const scale=typeof layout==='number'&&Number.isFinite(layout)&&layout>0?box.width/layout:1;
      return {x,y,size:Math.max(box.width,box.height),scale:Number.isFinite(scale)&&scale>0?scale:1,
        rectWidth:r.width,rectHeight:r.height};
    } catch { return null; }
  }
  function cachedBox(home) {
    try {
      if(!home)return null;
      const r=rect();
      if(!r)return null;
      const nums=[home.x,home.y,home.size,home.rectWidth,home.rectHeight,r.width,r.height];
      if(!nums.every(v=>typeof v==='number'&&Number.isFinite(v)))return null;
      if(!(home.size>0)||!(home.rectWidth>0)||!(home.rectHeight>0)||!(r.width>0)||!(r.height>0))return null;
      const sx=r.width/home.rectWidth, sy=r.height/home.rectHeight;
      const x=home.x*sx, y=home.y*sy, size=home.size*Math.min(sx,sy);
      if(![x,y,size].every(v=>typeof v==='number'&&Number.isFinite(v))||!(size>0))return null;
      return {x,y,size,scale:home.scale};
    } catch { return null; }
  }
  function stopArrival(measure) {
    const a=arrival;
    arrival=null;
    if(!a)return null;
    const target=measure?(haloBox(a.halo)||cachedBox(a.home)):null;
    try{a.animation?.cancel();}catch{}
    a.plate?.classList.remove('is-ink-crossing');
    try{a.panel?.classList?.remove('is-ink-arrival');}catch{}
    return target;
  }
  function startInkArrival(s) {
    if(reduced()||!s.lastFrame)return;
    try {
      if(typeof stage.querySelector!=='function')return;
      const halo=stage.querySelector('.fw-centre-kanji .fw-kanji-halo');
      if(!halo)return;
      const panel=typeof halo.closest==='function'?halo.closest('#fractal-stage'):null;
      if(!panel)return;
      stopArrival(false);
      const spot=haloBox(halo);
      if(!spot)return;
      try{panel.classList.add('is-ink-arrival');}catch{return;}
      const record={panel,halo,animation:null,home:spot};
      arrival=record;
      if(typeof halo.animate!=='function')return;
      const f=s.lastFrame;
      if(![f.x,f.y,f.a,f.b,f.c,f.d].every(v=>typeof v==='number'&&Number.isFinite(v)))return;
      const size=Math.sqrt(Math.abs(f.a*f.d-f.b*f.c));
      if(!(size>0)||!Number.isFinite(size))return;
      const dx=(f.x-spot.x)/spot.scale;
      const dy=(f.y-spot.y)/spot.scale;
      const scale=size/spot.size;
      if(![dx,dy,scale].every(v=>Number.isFinite(v)))return;
      try {
        record.animation=halo.animate([
          {transform:`translate3d(${dx}px, ${dy}px, 0) scale(${Math.max(scale,.0001)})`},
          {transform:'translate3d(0px, 0px, 0) scale(1)'}
        ],{duration:190,easing:'cubic-bezier(0.22, 1, 0.36, 1)',fill:'both'});
        const done=record.animation?.finished;
        const plate=halo.parentElement?.querySelector('.fw-kanji-plate');
        if(plate&&typeof done?.then==='function'){
          const reveal=()=>{if(arrival===record)plate.classList.remove('is-ink-crossing');};
          record.plate=plate;
          done.then(reveal,reveal);
          plate.classList.add('is-ink-crossing');
        }
      } catch {}
    } catch {}
  }
  let landing=null;
  function focusStreet(){
    const trip=landing;
    if(!trip)return;
    if(torn||current||doc.hidden||now()>trip.until||button?.isConnected===false){landing=null;return;}
    // The dock is still hidden during a synchronous reduced-motion close.
    // Only accept focus when the original sign is back on this visible street.
    const active=doc.activeElement;
    if(active&&active!==doc.body&&active!==doc.documentElement&&active!==button){landing=null;return;}
    if(!ready()||button.hidden||button.closest?.('.is-hidden, [inert], [hidden]')||
        button.checkVisibility?.({visibilityProperty:true})===false)return;
    const hit=choose(trip.char);
    if(hit?.source!==trip.source||hit?.ink?.ki!==trip.ki||shown!==trip.char){landing=null;return;}
    landing=null;
    button.focus({preventScroll:true});
  }
  function retire(restore) {
    landing=null;
    const r=current;
    pending=null;pinch=null;wheelAt=null;current=null;
    stopArrival(false);
    restorePeers();
    if(!r)return;
    r.player.destroy();
    r.light.dispose();
    r.plane.dispose();
    if(restore) putEye(r.start);
    stage.classList.remove('is-lifting-ink');
    nextCheck=0;
  }
  function putEye(view) {
    if(!view)return;
    control.flyTo(view.pivot,view.dist,{yaw:view.yaw,pitch:view.pitch,durationMs:0});
  }
  function begin(hit,viaButton=false){
    if(current || torn || !ready() || !hit?.ink || !hit.target?.isVector3)return false;
    const r=rect();
    const lifted=captureInk(hit.ink,camera,r.width,r.height);
    if(!lifted)return false;
    let plane;
    try{plane=makeInkPlane(lifted,doc);}catch{return false;}
    control.holdHere();
    const start=snapshot(control.state);
    const dest={pivot:hit.target.clone(),dist:134,pitch:.012,yaw:.02};
    const s={lifted,plane,start,dest,viaButton,inside:false,source:hit.source};
    s.light=mountLight({BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, NormalBlending},plane.mesh,lifted);
    current=s;
    plane.mesh.visible=false;
    scene.add(plane.mesh);
    hidePeers();
    stage.classList.add('is-lifting-ink');
    s.player=createLiftPlayer({
      paint(packet){
        if(current!==s||s.inside)return;
        const {width,height}=rect();
        const still=reduced();
        let f=liftFrame(lifted,{...packet,width,height,fov:camera.fov,reduced:still});
        const v=liftView(start,dest,packet.progress);
        if(!f||!v)return;
        if(s.homeReturn && !packet.pointer && !packet.handover){
          const w=packet.progress<=.5?0:smooth((packet.progress-.5)/.5);
          if(w>0){
            const size=Math.hypot(f.a,f.b);
            const next=size>0?size+(s.homeReturn.size-size)*w:s.homeReturn.size;
            const k=size>0?next/size:1;
            f={...f,x:f.x+(s.homeReturn.x-f.x)*w,y:f.y+(s.homeReturn.y-f.y)*w,
              a:f.a*k,b:f.b*k,c:f.c*k,d:f.d*k};
          }
        }
        s.lastFrame=f;
        if(!still)putEye(v);
        plane.mesh.visible=!still&&packet.progress>.000001;
        plane.place(f,camera,width,height);
        s.light.paint(f,width,height,packet.progress,still,stage.dataset?.look);
      },
      arrive(end){
        if(current!==s)return;
        if(end===1){
          if(reduced())putEye(liftView(start,dest,1));
          plane.mesh.visible=false;
          stage.classList.remove('is-lifting-ink');
          restorePeers();
          s.inside=true;
          wheelAt=null;
          if(open(lifted.ki)===false){retire(true);return;}
          if(viaButton&&!torn&&(doc.activeElement===button||doc.activeElement===doc.body))
            stage.querySelector?.('#fractal-trail [data-ft-close]')?.focus({preventScroll:true});
          startInkArrival(s);
        } else {
          if(reduced())putEye(liftView(start,dest,0));
          retire(false);
          if(viaButton&&!torn&&button){
            landing={source:s.source,ki:lifted.ki,char:hit.ink.char,until:now()+900};
            focusStreet();
          }
        }
      }
    });
    return true;
  }
  function liveInk(el,hero=false){
    const box=haloBox(el);
    if(!box||el.checkVisibility?.({opacityProperty:true,visibilityProperty:true})===false)return null;
    const r=rect(), x=r.left+box.x, y=r.top+box.y;
    // Relief replaces the canvas visually but keeps its inset layout box.
    const glyph=hero?el.querySelector('.fw-hero-cv'):el;
    const b=glyph?.getBoundingClientRect();
    if(!b||!b.width||!b.height||!el.contains(doc.elementFromPoint(x,y)))return null;
    const area=el.closest('.is-flow #fractal-nodes')?.getBoundingClientRect();
    if(area&&(b.top<area.top+14-.5||b.bottom>area.bottom-20+.5||
        b.left<area.left||b.right>area.right))return null;
    if(!hero)box.size=Math.min(b.width,b.height);
    return box;
  }
  function prepareHome(cur,row){
    const s=current;
    if(!s?.inside||reduced())return;
    // Sample synchronously while the current world and its animations are
    // still attached. Only the lifted character and the selected row qualify.
    s.pendingHome=null;
    try{
      const {ki,char}=s.lifted;
      let letters;
      if(cur.kind==='k'&&cur.id===ki){
        const halo=stage.querySelector('.fw-centre-kanji .fw-kanji-halo');
        s.pendingHome=liveInk(halo,true);
        if(s.pendingHome||!row)return;
        letters=row.querySelectorAll('.fw-sw-text .fw-mark');
      }else if(cur.kind==='w'){
        letters=stage.querySelectorAll('.fw-big-word .fw-word-char[data-open-k="'+ki+'"]');
      }else return;
      const matches=Array.from(letters).filter(el=>el.textContent===char);
      if(matches.length===1)s.pendingHome=liveInk(matches[0]);
    }catch{}
  }
  function home(){
    if(!current)return false;
    const fallback=stopArrival(current.pendingHome===undefined);
    if(current.pendingHome!==undefined)current.homeReturn=current.pendingHome;
    else if(fallback)current.homeReturn=fallback;
    current.pendingHome=undefined;
    current.inside=false;wheelAt=null;pinch=null;pending=null;
    hidePeers();
    stage.classList.add('is-lifting-ink');
    current.player.to(0,now(),reduced());
    return true;
  }
  function interrupted(e){if(e)eat(e);if(current&&!current.inside)retire(true);pending=null;pinch=null;wheelAt=null;}
  function tick(t){
    if(torn)return;
    if(landing)focusStreet();
    if(current){
      if(current.inside)return;
      if(wheelAt!==null && t-wheelAt>145){
        wheelAt=null;
        current.player.release(t,reduced());
      }
      current?.player.tick(t);
      return;
    }
    if(!button||t<nextCheck)return;
    nextCheck=t+420;
    if(!ready()){
      button.hidden=true;shown=null;return;
    }
    const candidate=choose();
    if(!candidate?.ink){button.hidden=true;shown=null;return;}
    const text=say('Lift '+candidate.ink.char, candidate.ink.char+'を空へ');
    if(button.textContent!==text)button.textContent=text;
    shown=candidate.ink.char;
    button.hidden=false;
  }
  if(button)on(button,'click',e=>{
    if(torn||!ready())return;
    if(current){eat(e);return;}
    const hit=choose(shown);
    if(!hit?.ink||hit.ink.char!==shown)return;
    eat(e);
    if(begin(hit,true)){pending=null;pinch=null;wheelAt=null;current.player.to(1,now(),reduced());}
  });
  on(canvas,'pointerdown',e=>{
    if(torn||e.button!==0||e.isPrimary===false||e.shiftKey||pinch||pending?.gripped||current?.inside)return;
    suppressUntil=0;
    if(current||ready()){
      const hit=current?null:pick(e.clientX,e.clientY);
      if(!current&&!hit)return;
      pending={id:e.pointerId,x:e.clientX,y:e.clientY,hit,base:current?.player.progress||0,gripped:false};
    }
  });
  on(canvas,'pointermove',e=>{
    if(!pending||pinch||pending.id!==e.pointerId)return;
    const d=pending.y-e.clientY;
    if(!pending.gripped){
      if(Math.hypot(d,pending.x-e.clientX)<9)return;
      if((!current&&d<=0)||Math.abs(d)<.96*Math.abs(e.clientX-pending.x)){
        pending=null;
        if(current)interrupted();
        return;
      }
      if(!current&&!begin(pending.hit)){pending=null;return;}
      pending.gripped=true;wheelAt=null;
      try{canvas.setPointerCapture(e.pointerId);}catch{}
    }
    if(!current)return;
    eat(e);
    const range=clamp(rect().height*.28,90,215);
    current.homeReturn=null;
    current.player.drag(pending.base+d/range,local(e.clientX,e.clientY),now());
  });
  on(canvas,'pointerup',e=>{
    if(!pending||pending.id!==e.pointerId)return;
    const claimed=pending.gripped;
    pending=null;
    if(!claimed||!current)return;
    eat(e);
    const receipt=now();
    suppressUntil=receipt+460;
    const stamp=e.timeStamp;
    const forward=current.player.progress>=.5;
    const at=forward&&Number.isFinite(stamp)&&stamp>0&&stamp<=receipt&&receipt-stamp<=64?stamp:receipt;
    current.player.release(at,reduced());
  });
  on(canvas,'pointercancel',e=>{if(!pinch&&pending?.id===e.pointerId)interrupted(e);});
  on(canvas,'click',e=>{if(now()<suppressUntil){eat(e);suppressUntil=0;}});
  on(stage,'wheel',e=>{
    if(torn||e.target!==canvas||current?.inside)return;
    if(pinch||pending?.gripped){if(current)interrupted();return;}
    if(!e.ctrlKey&&!e.metaKey){if(current)interrupted();return;}
    if(!Number.isFinite(e.deltaY)||e.deltaY===0){if(current)interrupted();return;}
    if(!current && (e.deltaY>0||!ready()||!begin(pick(e.clientX,e.clientY))))return;
    eat(e);
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?rect().height:1);
    wheelAt=now();pending=null;
    current.homeReturn=null;
    current.player.drag(current.player.progress-clamp(delta/144,-.46,.46),local(e.clientX,e.clientY),wheelAt);
  });
  function fingers(e) {
    const [a,b]=e.touches;
    return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,span:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)};
  }
  on(stage,'touchstart',e=>{
    if(torn||e.target!==canvas||current?.inside||e.touches.length!==2)return;
    const f=fingers(e);
    pending=null;
    if(f.span<10||(!current&&(!ready()||!begin(pick(f.x,f.y)))))return;
    pinch={...f,base:current.player.progress};wheelAt=null;
    eat(e);
  });
  on(stage,'touchmove',e=>{
    if(!pinch||!current||e.touches.length!==2)return;
    const f=fingers(e);
    eat(e);
    current.homeReturn=null;
    current.player.drag(pinch.base+Math.log2(Math.max(f.span,1)/pinch.span),local(f.x,f.y),now());
  });
  on(stage,'touchend',e=>{
    if(!pinch||e.touches.length>=2)return;
    pinch=null;suppressUntil=now()+460;eat(e);current?.player.release(now(),reduced());
  });
  on(stage,'touchcancel',e=>{
    if(e.target!==canvas||(!pending&&!pinch&&(!current||current.inside)))return;
    interrupted(e);
  });
  const win=doc.defaultView;
  on(win,'blur',e=>{if(e.target===win){landing=null;interrupted();}});
  for(const type of ['pointerdown','focusin','wheel'])win.addEventListener(type,()=>{landing=null;},{signal:ac.signal,capture:true,passive:true});
  on(win,'keydown',e=>{
    landing=null;
    if(current&&!current.inside&&e.key==='Escape'){eat(e);home();}
  });
  return {tick,home,prepareHome,interrupted,forget(){retire(false);},get inside(){return current?.inside===true;},
    get source(){return current?.inside ? current.source : null;},
    get heldKi(){return current?.inside ? current.lifted.ki : null;},
    get active(){return !!current&&!current.inside;},
    destroy(){if(torn)return;torn=true;ac.abort();retire(false);}};
}
