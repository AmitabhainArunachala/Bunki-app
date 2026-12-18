// A single still, with no dependency on a GPU, remote image or animation.
// Match the altitude of the opening sun, ridge and river to the space the
// reader has left. Text and navigation never depend on a painted pixel.
export function riverPrint(root, doc) {
  const win = doc.defaultView;
  if (!win?.ResizeObserver || !win?.requestAnimationFrame || !win?.MutationObserver ||
      win.matchMedia?.('(forced-colors: active)').matches) return;
  const surface = doc.createElement('canvas');
  let g;
  try { g = surface.getContext?.('2d', { alpha:false }); } catch { return; }
  if (!g) return;
  surface.className = 'nc-river-print';
  surface.setAttribute('aria-hidden', 'true');
  const port = root.querySelector('.nc-list');
  const landing = root.querySelector('.nc-landing');
  if (!port || !landing) return;
  surface.hidden = true;
  root.append(surface);
  let pending = 0, retired = false, last = '';
  let distance=0;
  const offset = () => {
    surface.style.transform = 'translateY(' + -Math.min(distance, Math.max(0,port.scrollTop)) + 'px)';
  };
  function ink() {
    pending = 0;
    if (retired || !root.isConnected) return;
    const w = root.clientWidth, h = root.clientHeight;
    if (!w || !h) return;
    const dark = doc.documentElement.style.colorScheme === 'dark';
    const bounds=landing.getBoundingClientRect();
    const coast = Math.round(bounds.bottom-root.getBoundingClientRect().top+port.scrollTop-8);
    // A long title or enlarged kana can move the skyline down the page.
    const ceiling=Math.round(port.getBoundingClientRect().top-root.getBoundingClientRect().top);
    distance = h;
    root.style.setProperty('--print-ceiling',ceiling+'px');
    surface.hidden = !(bounds.height > 0);
    offset();
    const stamp = [w,h,coast,ceiling,dark,win.devicePixelRatio].join('/');
    if (stamp === last || surface.hidden) return;
    last = stamp;
    root.dataset.print = dark ? 'night' : 'day';
    const d = Math.min(2,win.devicePixelRatio || 1, Math.sqrt(1300000 / (w*h)));
    surface.width = Math.round(d*w);
    surface.height = Math.round(d*h);
    g.scale(surface.width/w,surface.height/h);
    printKyoto(g,w,h,dark,doc,coast);
  }
  const draw = () => {
    try { ink(); } catch { surface.hidden = true; }
  };
  const schedule = () => {
    if (!retired && !pending) pending = win.requestAnimationFrame(draw);
  };
  const size = new win.ResizeObserver(schedule);
  const light = new win.MutationObserver(schedule);
  size.observe(root);
  size.observe(landing);
  size.observe(port);
  port.addEventListener('scroll',offset,{passive:true});
  light.observe(doc.documentElement,{ attributes:true,attributeFilter:['data-theme'] });
  schedule();
  return () => {
    retired = true;
    port.removeEventListener('scroll',offset);
    size.disconnect();
    surface.remove();
    delete root.dataset.print;
    light.disconnect();
    if (pending) win.cancelAnimationFrame(pending);
  };
}

function printKyoto(g,w,h,night,doc,coast) {
  let seed = 97;
  const rnd = () => ((seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296);
  const min = Math.min(w,h), H = Math.max(h*.42,coast), u = Math.min(h/740,w/398,1.5);
  const ink = (fill,x,y,dx,dy) => { g.fillStyle=fill;g.fillRect(x,y,dx,dy); };
  const dot = (fill,x,y,r) => {
    g.fillStyle=fill;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
  };
  const ray = (x,y,r,c,t) => {
    const e=g.createRadialGradient(x,y,0,x,y,r);
    e.addColorStop(0,c);e.addColorStop(1,t);
    ink(e,x-r,y-r,2*r,2*r);
  };
  const wash = (from,to,cols) => {
    const v = g.createLinearGradient(0,from,0,to);
    for(const [at,c] of cols)v.addColorStop(at,c);
    return v;
  };
  const tone = night
    ? [[0,'#040a17'],[.32,'#0b1831'],[.67,'#1d365f'],[.91,'#95645b'],[1,'#ce8961']]
    : [[0,'#071427'],[.41,'#142f49'],[.72,'#386385'],[.85,'#a8a38f'],[.94,'#fbce97'],[1,'#eb8c63']];
  ink(wash(0,H,tone),0,0,w,h);

  // Correlated grain across the cloud belt. Only its colour wash is
  // sampled coarsely. Stars, rooftops and lamps stay at screen density.
  const smoke=doc.createElement('canvas');
  const nx=smoke.width=Math.min(448,Math.ceil(w*.5));
  const ny=smoke.height=Math.min(384,Math.ceil(H*.52));
  const gc=smoke.getContext('2d');
  if(gc) {
    const field=new Float32Array(16384);
    for(let i=0;i<field.length;i++)field[i]=rnd();
    function band(x,y) {
      const ix=Math.floor(x),iy=Math.floor(y);
      let a=x-ix,b=y-iy;
      a*=a*(3-2*a); b*=b*(3-2*b);
      const q=(iy&127)*128,r=(iy+1&127)*128,t=ix&127,s=ix+1&127;
      return ((1-a)*field[q+t]+a*field[q+s])*(1-b)+((1-a)*field[r+t]+a*field[r+s])*b;
    }
    const pix=gc.createImageData(nx,ny);
    const out=pix.data;
    for(let i=0,k=0;i<ny;i++)for(let j=0;j<nx;j++) {
      const a=j/nx, b=i/ny, x=a*4.3, y=b*6.7+x*.69;
      const drift=band(x,y)*.52+band(x*3,y*3)*.25+band(x*7,y*7)*.15+band(x*16,y*16)*.08;
      const c=b+.43*a-.69+(drift-.5)*.45;
      const t=Math.abs(c);
      const grain=rnd()*8;
      const strength=Math.max(0,1-2.2*t);
      out[k++]=night?121:234;
      out[k++]=night?191:231;
      out[k++]=night?247:211;
      out[k++]=Math.min(204,(night?315:165)*strength*strength*drift*drift + grain);
    }
    gc.putImageData(pix,0,0);
    g.drawImage(smoke,0,0,w,H);
  }
  for(let i=0;i<Math.min(4800,w*h/355);i++){
    const x=rnd()*w,y=rnd()*H,r=rnd()**9;
    g.globalAlpha=(.18+rnd()*.74)*(night?1:.52);
    dot(rnd()<.26?'#f7cc80':night?'#d5e9fa':'#fbf5df',x,y,.22+r*.84);
  }
  g.globalAlpha=1;
  const mist=night?'#e7975144':'#f5b97a66';
  const sx=w*(h<=520 && w>=552 ? .50 : .235),sy=H*.845;
  ray(sx,sy,min*.235,mist,'#ffeeac00');
  const radius=Math.max(8,19*u);
  dot(night?'#ffeac2':'#f06b42',sx,sy,radius);
  g.save();
  g.beginPath(); g.arc(sx,sy,radius,0,Math.PI*2); g.clip();
  for(let i=0;i<140;i++){
    const t=rnd();
    g.globalAlpha=(night ? .062 : .12)*rnd();
    ink(t>.69?'#b73422':'#fbf1cc',sx-radius,sy-radius+2*radius*t,radius*2,.8*u);
  }
  g.restore();

  const forms=night?['#384569','#22394e','#152740','#0c1b2e']:['#87888a','#586d78','#354f62','#21394d'];
  for (let n=0;n<4;n++) {
    // Distant wooded ridges, sweeping down to the river basin.
    const ridge=new Float32Array(513);
    ridge[0]=rnd()*28; ridge[512]=rnd()*28;
    for(let stride=256;stride;stride>>=1)
      for(let j=stride;j<512;j+=stride*2)
        ridge[j]=(ridge[j-stride]+ridge[j+stride])*.5+(rnd()-.5)*5*Math.pow(stride,.46);
    g.beginPath();g.moveTo(0,H+1);
    for(let j=0;j<=512;j++){
      const a=j/512;
      const dy=30+n*10+Math.sin(a*7+n*1.7)*7;
      g.lineTo(w*a, H-Math.max(6,(90-dy)+ridge[j])*u*(1-.58*Math.sin(a*Math.PI)));
    }
    g.lineTo(w,H+1);g.closePath();g.fillStyle=forms[n];g.fill();
    ink(wash(H-44*u,H,[[0,'#fed89400'],[1,night?'#f9c99732':'#ffd8a484']]),0,H-44*u,w,44*u);
  }
  const edge = night?'#071120':'#142f38';
  const wood = night?'#301f25':'#392d29';
  const rim=night?'#53627a':'#778481';
  const amber=night?'#ffe9a4':'#ffb76a';
  function roof(x,y,r,t) {
    g.beginPath();
    g.moveTo(x-r,y-1.6*u);
    g.quadraticCurveTo(x-.32*r,y+2*u,x,y-t);
    g.quadraticCurveTo(x+.32*r,y+2*u,x+r,y-1.6*u);
    g.lineTo(x+.91*r,y+1.9*u);
    g.quadraticCurveTo(x,y+4*u,x-.91*r,y+1.9*u);
    g.closePath();g.fillStyle=edge;g.fill();
    g.strokeStyle=rim;g.lineWidth=Math.max(.4,u*.55);g.stroke();
  }
  const bx=w*.876;
  ink(edge,bx-.8*u,H-137*u,1.6*u,125*u);
  for(let j=0;j<9;j++)ink(wood,bx-(j+2)*.45*u,H-(132-2.7*j)*u,(j+2)*.9*u,.95*u);
  for(let i=4;i>=0;i--) {
    const y=H-(102-18*i)*u,r=(21+i*3.2)*u;
    ink(wood,bx-r*.59,y,r*1.18,(i===4?32:16)*u);
    for(let j=0;j<14;j++){
      const x=bx+r*(j-6.86)*.081;
      const lit=j>1 && j<12 && (i%2 || j>6 || j<4);
      ink(lit?(j%2?'#eca36a':'#ffc175'):edge,x,y+3*u,r*(lit ? .027 : .05),5*u);
    }
    ink(edge,bx-r*.63,y+4.3*u,r*1.26,.58*u);
    ink(edge,bx-r*.81,y+8.4*u,r*1.62,.7*u);
    for(let j=-6;j<=6;j++)ink(edge,bx+j*r*.127,y+8*u,.74*u,3*u);
    ink(edge,bx-r*.8,y+10*u,r*1.6,2*u);
    roof(bx,y,r,(i?10:18)*u);
    for(let j=-6;j<=6;j++)ink(wood,bx+j*r*.126,y+u,u*1.4,u*2.7);
  }
  ink(wash(H,h,[[0,night?'#182c44':'#23415b'],[.25,night?'#0b1829':'#101f32'],[1,'#040c18']]),0,H,w,h-H);
  for(let i=0;i<Math.min(w,1440)*3.8;i++){
    const x=rnd()*w,y=H+Math.pow(rnd(),1.5)*h*.32;
    g.globalAlpha=rnd()*.46;
    ink(rnd()>.6?rim:edge,x,y,2+rnd()*26*u,.21+rnd()*.83);
  }
  g.globalAlpha=1;
  for(let x=-10;x<w;){
    const size=Math.max(3,(9+rnd()*29)*u),d=(3+rnd()*10)*u;
    ink(edge,x,H-d,size,d+1);
    roof(x+size*.5,H-d,size*.56,(2+size*.12));
    for(let b=0;b<size-2;b+=Math.max(2,4*u)){
      if (rnd()>.6) continue;
      g.globalAlpha=.5+.5*rnd();
      ink(amber,x+b,H-d*.59,2*u,Math.max(1,d*.32));
      for(let j=0;j<8;j++) {
        g.globalAlpha=.06+.4*rnd();
        ink(amber,x+b+(rnd()-.5)*13*u,H+1+(rnd()**2)*h*.21,(1+rnd()*7)*u,.55);
      }
    }
    x+=size;
  }
  g.globalAlpha=1;
  ink(wash(H-1,h,[[0,'#050e1900'],[.34,'#040e1bb0'],[1,'#050d1c']]),0,H-1,w,h-H+1);
}
