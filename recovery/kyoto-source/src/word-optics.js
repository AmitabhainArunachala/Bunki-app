// Geometry for the selected caption only. All sizes here are host CSS pixels.
const finite = Number.isFinite;
const validPoint = p => p && [p.x, p.y, p.z].every(finite);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function carriedWord(route, { wordRows, starRecords, kanjiByChar, hideWordSet }) {
  const s = route?.sentence, f = s?.focus, row = wordRows?.[route?.wi];
  if (!f || !row || !Number.isInteger(s.sid) || !Number.isInteger(route.wi) || route.wi < 0 || hideWordSet?.has(route.wi) ||
      !Array.isArray(route.stars) || !Array.isArray(row[4]) || !Array.isArray(s.seq) ||
      !f.text || f.text !== route.text || f.text !== row[0] || f.wi !== route.wi ||
      !Number.isInteger(f.start) || f.start < 0 || f.end !== f.start + f.text.length ||
      typeof s.jaText !== 'string' || s.jaText.slice(f.start, f.end) !== f.text) return null;
  const points = new Map(), slots = [], links = [], seen = new Set();
  let at = f.start, previous = null;
  for (const ch of f.text) {
    const ki = kanjiByChar.get(ch);
    const matches = s.seq.filter(x => x.charIndex === at);
    if (ki == null) {
      if (matches.length) return null;
      previous = null; // kana or an uncharted form never makes a star or a short cut
    } else {
      const star = starRecords[ki];
      if (!/^\p{Script=Han}$/u.test(ch) || /[々〻]/u.test(ch) || !Number.isInteger(ki) || ki < 0 || !row[4].includes(ki) || !route.stars.includes(ki) ||
          star?.ch !== ch || star.ki !== ki || !validPoint(star.pos) || matches.length !== 1 ||
          matches[0].ch !== ch || matches[0].ki !== ki) return null;
      if (!points.has(ki)) points.set(ki, { ki, ch, at, count: 0, pos: star.pos });
      points.get(ki).count++;
      slots.push({ki, ch, at, seq:s.seq.indexOf(matches[0])});
      if (previous != null && previous !== ki) {
        const edge = [Math.min(previous,ki),Math.max(previous,ki)].join('/');
        if (!seen.has(edge)) links.push([previous,ki]);
        seen.add(edge);
      }
      previous = ki;
    }
    at += ch.length;
  }
  if (!slots.length || slots.length > 10 || route.stars.length !== points.size ||
      ![...points.keys()].every((id,i) => route.stars[i]===id) ||
      slots.some((s,i) => i>0 && s.seq<=slots[i-1].seq) ||
      !row[4].every(id => points.has(id))) return null;
  return { slots, points:[...points.values()], links };
}

// Pick an eye for the EXISTING perspective camera. Projecting half of the
// longest world distance ignores depth, HUD space and the 1050 distance cap.
// For each angle intersect the permissible horizontal and vertical pivot
// intervals of all stars. No clamping of star positions, fov or projection.
function axes(yaw, pitch) {
  const x = Math.sin(yaw), z = Math.cos(yaw), u = Math.sin(pitch), v = Math.cos(pitch);
  return {
    right: { x:z, y:0, z:-x }, up: { x:-x*u, y:v, z:-z*u },
    eye: { x:x*v, y:u, z:z*v }
  };
}
const dot = (a,b) => a.x*b.x + a.y*b.y + a.z*b.z;
const delta = (p,c) => ({x:p.x-c.x, y:p.y-c.y, z:p.z-c.z});
const inside = p => p.x >= -540 && p.x <= 540 && p.y >= 1.55 && p.y <= 520 && p.z >= -540 && p.z <= 240;

export function viewingRoom(w, h, foot) {
  if (![w,h,foot].every(finite) || w < 240 || h < 260 || foot < 0) return null;
  const phone = w <= 820;
  // Reserve two caption lines, translation and the real rail. Actual bounds
  // are checked again against the laid-out caption before any ink is drawn.
  const left = phone ? Math.max(86,.14*w) : Math.max(116,.17*w);
  const right = w - (phone ? Math.max(78,.16*w) : Math.max(192,.19*w));
  const top = phone ? 225 : 148;
  const bottom = Math.min(h*.68,h-foot-(phone ? 237 : 185));
  return right-left >= 92 && bottom-top >= 58 ? {left, right, top, bottom} : null;
}

export function fitWord(points, { w, h, foot=0, fov=44 }) {
  const room = viewingRoom(w,h,foot);
  if (!room || !Array.isArray(points) || !points.length || points.length>10 ||
      !points.every(validPoint) || !finite(fov) || fov<10 || fov>120) return null;
  const f=.5*h / Math.tan(fov*Math.PI/360), n=points.length;
  const mid={x:0,y:0,z:0};
  for (const p of points) { mid.x+=p.x/n; mid.y+=p.y/n; mid.z+=p.z/n; }
  const offsets=points.map(p=>delta(p,mid));
  const {left:L,right:R,top:T,bottom:B}=room;
  let best=null;
  for (let turn=0;turn<=48;turn++) {
    const yaw=.24 + (turn%2 ? 1 : -1)*Math.ceil(turn/2)*.125;
    for (const pitch of [.12,.28,.02,.48,.68]) {
      const {right,up,eye}=axes(yaw,pitch);
      const projected=offsets.map(d=>({x:dot(d,right),y:dot(d,up),z:dot(d,eye)}));
      for (const dist of [168,225,300,410,555,710,855,960,1050]) {
        let lo=-Infinity,hi=Infinity,bottom=-Infinity,top=Infinity,ok=true;
        for (const p of projected) {
          const d=dist-p.z;
          if (d<36 || d>1850) { ok=false; break; }
          lo=Math.max(lo,p.x-(R-w/2)*d/f);
          hi=Math.min(hi,p.x-(L-w/2)*d/f);
          bottom=Math.max(bottom,p.y+(T-h/2)*d/f);
          top=Math.min(top,p.y+(B-h/2)*d/f);
        }
        if (!ok || lo>hi || bottom>top) continue;
        const a=(lo+hi)/2, b=(bottom+top)/2;
        const pivot={x:mid.x+a*right.x+b*up.x,y:mid.y+a*right.y+b*up.y,z:mid.z+a*right.z+b*up.z};
        if (!inside(pivot) || pivot.y+dist*eye.y<126) continue;
        const screen=projected.map(p=>({x:w/2+(p.x-a)*f/(dist-p.z),y:h/2-(p.y-b)*f/(dist-p.z)}));
        let roominess=1;
        for (let i=0;i<n;i++) for (let j=0;j<i;j++) {
          const dx=Math.abs(screen[i].x-screen[j].x), dy=Math.abs(screen[i].y-screen[j].y);
          if (dx<62 && dy<79) ok=false;
          roominess=Math.min(roominess,Math.hypot(dx,dy)/136);
        }
        if (!ok) continue;
        const xs=screen.map(p=>p.x),ys=screen.map(p=>p.y);
        const spread=(Math.max(...xs)-Math.min(...xs))/(R-L);
        const rise=(Math.max(...ys)-Math.min(...ys))/(B-T);
        // Prefer the printed order, horizontally or in a descending column.
        // The camera can turn to read the stars. The stars never trade places.
        let order=0;
        for (let i=1;i<n;i++) {
          const dx=screen[i].x-screen[i-1].x, dy=screen[i].y-screen[i-1].y;
          if (dx>=62 || (Math.abs(dx)<62 && dy>=79)) order++;
        }
        const score=.85*order/Math.max(n-1,1)+.6*spread+.35*roominess-.16*Math.abs(rise-.45)
          -.13*Math.abs(yaw-.24)-.12*Math.abs(pitch-.12)-.04*dist/1050;
        if (!best || score>best.score) best={yaw,pitch,dist,pivot,score};
      }
    }
  }
  return best;
}

// Reject the complete ink footprint if a nearer row owns any of it.
export function visibleWord(word, { w,h,top,bottom,left,right,boxes }, project) {
  if (!word || ![w,h,top,bottom,left,right].every(finite) || !Array.isArray(boxes)) return null;
  const marks = new Map();
  for (const star of word.points) {
    const pt=project(star.pos,w,h);
    if (!pt || ![pt.x,pt.y,pt.z,pt.depth].every(finite) || pt.depth<8 || pt.z < -1 || pt.z>1) return null;
    const {x,y}=pt;
    if (x-29<Math.max(0,left) || x+29>Math.min(w,right) || y-57<Math.max(0,top) || y+18>Math.min(h,bottom)) return null;
    if (boxes.some(b=>Math.abs(x-b.x)<29+b.hw && Math.abs(y-20-b.y)<39+b.hh)) return null;
    for (const m of marks.values()) if (Math.abs(m.x-x)<62 && Math.abs(m.y-y)<79) return null;
    marks.set(star.ki,{...star,x,y});
  }
  const links=[];
  for (const [a,b] of word.links) {
    const p=marks.get(a),q=marks.get(b);
    if (!p || !q || a===b) continue;
    const l=Math.min(p.x,q.x), r=Math.max(p.x,q.x);
    const t=Math.min(p.y,q.y), u=Math.max(p.y,q.y);
    const fall=clamp(Math.hypot(q.x-p.x,q.y-p.y)*.16,9,56);
    const cy=Math.min(bottom-6,(p.y+q.y)/2+fall);
    const edgeBottom=Math.max(u,cy);
    // A Bézier stays in its convex hull. A conservative exclusion keeps
    // the thread off controls and off every unrelated constellation stroke.
    if (boxes.some(c=>l-4<c.x+c.hw && r+4>c.x-c.hw && t-4<c.y+c.hh && edgeBottom+4>c.y-c.hh)) continue;
    if ([...marks.values()].some(m=>m!==p && m!==q && m.x+28>l && m.x-28<r && m.y+15>t && m.y-55<edgeBottom)) continue;
    links.push({a,b,x1:p.x,y1:p.y,x2:q.x,y2:q.y,cx:(p.x+q.x)/2,cy});
  }
  return {marks:[...marks.values()],links};
}
