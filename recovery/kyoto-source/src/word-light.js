import { visibleWord } from './word-optics.js';

// The two clickable versions of a unique glyph belong to the SAME caption
// button. The optical layer itself is transparent to input and accessibility.
export function showWordLight({ wrap, bar, word, project, dirty, startedAt }) {
  const doc=wrap.ownerDocument;
  const canvas=doc.createElement('canvas');
  canvas.className='sentence-light';
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  if (!ctx) return null;
  const owners=new Map(), originals=new Map();
  for (const b of bar.querySelectorAll('[data-sky-letter]')) {
    const at=Number(b.dataset.skyAt);
    const slot=word.slots.find(s=>s.at===at);
    if (!slot || b.textContent!==slot.ch || Number(b.dataset.lsK)!==slot.ki || owners.has(at)) return null;
    owners.set(at,b);
    originals.set(b,b.getAttribute('aria-label'));
  }
  if (owners.size!==word.slots.length) return null;
  wrap.appendChild(canvas);
  let last='', lastPose='', needsBox=true;
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(()=>{
    needsBox=true; dirty();
  });
  observer?.observe(bar); observer?.observe(wrap);
  const clearInk=()=>{
    if (!last) return;
    last=''; lastPose='';
    for (const [b,label] of originals) {
      delete b.dataset.skyInk;
      b.style.removeProperty('--sky-dx');
      b.style.removeProperty('--sky-dy');
      if (label==null) b.removeAttribute('aria-label'); else b.setAttribute('aria-label',label);
    }
  };
  function destroy() {
    observer?.disconnect();
    clearInk();
    canvas.remove();
  }
  function paint(room, now, reduced) {
    const {w,h}=room;
    const cut=visibleWord(word,room,project);
    if (!cut || !bar.isConnected || bar.classList.contains('is-hidden')) {
      clearInk();
      canvas.hidden=true;
      return false;
    }
    // Text is native type. Keep the transient wash and wire at most 2 MP on a large display.
    const dpr=Math.min(2,doc.defaultView?.devicePixelRatio||1,Math.sqrt(2000000/(w*h)));
    const ratio=reduced?1:Math.max(0,Math.min(1,(now-startedAt)/1450));
    const pose=[w,h,dpr,...cut.marks.flatMap(m=>[m.x.toFixed(1),m.y.toFixed(1)]),
      ...cut.links.map(l=>l.a+'-'+l.b)].join('|');
    const key=pose+'|'+Math.floor(ratio*60);
    if (!needsBox && key===last) return true;
    if (needsBox || pose!==lastPose) {
      const host=wrap.getBoundingClientRect();
      if (!host.width || !host.height) { clearInk(); canvas.hidden=true; return false; }
      const refs=[];
      for (const m of cut.marks) {
        // One physical star can occur twice. Never choose which occurrence
        // a tap on that star represents. Both actual caption letters stay live.
        if (m.count!==1) continue;
        const b=owners.get(m.at), r=b.getBoundingClientRect();
        if (!r.width || !r.height || !b.isConnected || b.textContent!==m.ch || Number(b.dataset.lsK)!==m.ki) {
          clearInk(); canvas.hidden=true; return false;
        }
        refs.push([b,m,m.x-(r.left-host.left)*w/host.width-b.clientLeft,
          m.y-(r.top-host.top)*h/host.height-b.clientTop]);
      }
      needsBox=false;
      for (const [b,m,x,y] of refs) {
        if (!b.hasAttribute('data-sky-ink')) {
          b.dataset.skyInk=m.ch;
          b.setAttribute('aria-label',originals.get(b)||m.ch);
        }
        const dx=x.toFixed(2)+'px',dy=y.toFixed(2)+'px';
        if (b.style.getPropertyValue('--sky-dx')!==dx) b.style.setProperty('--sky-dx',dx);
        if (b.style.getPropertyValue('--sky-dy')!==dy) b.style.setProperty('--sky-dy',dy);
      }
      lastPose=pose;
    }
    last=key;
    canvas.hidden=false;
    const width=Math.ceil(w*dpr), height=Math.ceil(h*dpr);
    if (canvas.width!==width) canvas.width=width;
    if (canvas.height!==height) canvas.height=height;
    ctx.setTransform(width/w,0,0,height/h,0,0);
    ctx.clearRect(0,0,w,h);
    const veil=ctx.createLinearGradient(0,0,0,h);
    veil.addColorStop(0,'rgba(1,7,20,.31)');
    veil.addColorStop(.31,'rgba(2,10,28,.70)');
    veil.addColorStop(.61,'rgba(2,10,28,.67)');
    veil.addColorStop(1,'rgba(1,6,19,.18)');
    ctx.fillStyle=veil;ctx.fillRect(0,0,w,h);
    ctx.lineCap='round';
    // A permanent fine thread in spelling order. A single pass of warm
    // light moves along it. No moving speck is offered as a third star.
    for (const [i,l] of cut.links.entries()) {
      const {x1,y1,x2,y2,cx,cy}=l;
      const curve=(u,color,width)=>{
        const v=1-u;
        ctx.beginPath();ctx.moveTo(x1,y1);
        ctx.quadraticCurveTo(x1*v+cx*u,y1*v+cy*u,x1*v*v+2*cx*v*u+x2*u*u,y1*v*v+2*cy*v*u+y2*u*u);
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
      };
      curve(1,'rgba(226,162,66,.11)',8);
      curve(1,'rgba(230,185,111,.67)',1.1);
      const t=Math.max(0,Math.min(1,ratio*cut.links.length-i));
      if (t>0) curve(t,'rgba(255,235,180,.97)',1.55);
    }
    for (const {x,y} of cut.marks) {
      const halo=ctx.createRadialGradient(x,y,0,x,y,29);
      halo.addColorStop(0,'rgba(255,251,221,1)');
      halo.addColorStop(.095,'rgba(255,219,148,.83)');
      halo.addColorStop(.32,'rgba(235,165,77,.27)');
      halo.addColorStop(1,'rgba(243,166,82,0)');
      ctx.fillStyle=halo;ctx.fillRect(x-29,y-29,58,58);
      ctx.beginPath(); ctx.moveTo(x-15,y);ctx.lineTo(x+15,y);
      ctx.moveTo(x,y-9);ctx.lineTo(x,y+11);
      ctx.strokeStyle='rgba(255,234,175,.87)';ctx.lineWidth=.9;ctx.stroke();
      ctx.beginPath();ctx.arc(x,y,2.2,0,2*Math.PI);
      ctx.fillStyle='#fff9df';ctx.fill();
    }
    return true;
  }
  return { paint,destroy };
}
