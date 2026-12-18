// Each region has its own real shelf. Camera bearings come from the same
// frame as the star field. Light between stars never asserts a lexical link.
// All drawing is event-driven. There is no second clock, texture or WebGL context.
const TAU = 2 * Math.PI;
const clamp = (a, b, x) => Math.min(b, Math.max(a, x));
const sin = Math.sin, cos = Math.cos;

export const regionTitles = [
  ['人と体', 'People'], ['言葉と心', 'Speech'], ['手と技', 'Craft'], ['自然と色', 'Elements'],
  ['生き物', 'Life'], ['衣と食', 'Cloth & food'], ['家と道', 'Places'], ['数と形', 'Measures'],
];

// Constrain the perspective by the space a person needs for a deliberate
// touch. Extra room lets us stagger the depths and give the bright band
// undisturbed space. A short landscape window has only two ranges.
export function valleyView(w, h, foot, bearing, reduced = false, trail = false, ranges = 0) {
  if (!(w >= 252 && h - foot >= 238 && Number.isFinite(w + h + foot + bearing))) return null;
  const floor = h - foot;
  const high = floor >= 475;
  // The two live rails keep their complete touch areas at every depth.
  const left = clamp(60, 86, w * .17), right = 70;
  const shortNarrow = w < 314 && floor < 510;
  // At high text zoom the compact chart sits under the trail. Its bottom
  // edge follows landingSpace's 104/142px header. Leave half a 44px target
  // and one clear pixel before the first centre. A strip can reflow below.
  const top = shortNarrow ? Math.min((trail ? 142 : 104) + 23, floor - 178) :
    Math.min(floor * (high ? .59 : .45), (high ? 239 : 164) + (trail ? 30 : 0));
  const lower = floor - (high ? 48 : 38);
  // A control crossing the field can leave just one range either side.
  // Use that exact capacity for the projection as well as for placement.
  const tall = ranges ? ranges === 4 : shortNarrow || (w < 620 && lower - top >= 149);
  const flat = ranges ? ranges === 2 : !tall && (floor < 500 || w / floor > 2.05);
  const rows = tall ? [
    [[0,.11],[1,.68]], [[2,.306],[3,.90]], [[4,.125],[5,.69]], [[6,.31],[7,.87]],
  ] : flat ? [
    [[0,.09],[1,.365],[2,.64],[3,.89]], [[4,.13],[5,.395],[6,.60],[7,.865]],
  ] : [
    [[0,.105],[1,.446],[2,.779]], [[3,.251],[4,.653]], [[5,.135],[6,.507],[7,.91]],
  ];
  const span = w - left - right;
  const pitch = (lower - top) / Math.max(1, rows.length - 1);
  const mobile = tall || w < 640;
  const usable = Math.min(pitch, span / (flat ? 4 : tall ? 2 : 3.8));
  const showNames = usable >= 72;
  const spare = Math.min(.365*pitch, Math.max(0, .445*(pitch - (showNames ? 72 : 48))));
  const drift = tall ? [.65,-.42,.26,-.95,.76,-.57,-.18,-.95]
    : flat ? [.37,-.31,.64,-.28,-.83,-.01,-.64,-.21] : [.47,-.98,.55,.45,-.82,-.58,-.16,-.88];
  const label = clamp(28, 47, usable * .263);
  const az = reduced ? 0 : bearing;
  const eye = sin(az), dolly = cos(az);
  const focal = .92 * Math.max(w, floor);
  const points = new Array(8);
  for (const [j, row] of rows.entries()) {
    const depth = j / (rows.length - 1);
    for (const [i, u] of row) {
      const distance = focal * (1.82 - .76 * depth + .055 * cos(2.1 * i));
      const X = span * (u - .5) * distance / focal;
      const Z = distance - .017 * focal * dolly;
      const k = focal / Z;
      const dx = .039 * span * eye;
      const x = left + span / 2 + (X - dx) * k;
      const y = top + pitch * j + spare * (.91*drift[i] + .074*dolly*k);
      const width = clamp(44, 136, Math.min(span * (tall ? .40 : flat ? .18 : .23), usable * .9));
      points[i] = {
        i, z: Z, k, depth, label, row: j, width,
        x: clamp(left + width * .5, w - right - width * .5, x),
        y: clamp(top - 10, lower, y), showNames,
      };
    }
  }
  if (shortNarrow) for (const p of points) {
    p.x = left + span * (p.i%2 ? .74 : .26);
    p.y = top + Math.floor(p.i/2) * pitch;
    p.width = 44;
    p.showNames = false;
  }
  if (flat && w < 428) for (const p of points) {
    p.width = 44;
    p.x = left + 22 + (p.i % 4) * (span - 44) / 3;
    p.showNames = false;
  }
  // Keep all eight independent on the smallest landscape phones.
  for (const p of points) {
    for (const q of points) if (q.i !== p.i && Math.abs(p.y - q.y) < 67) {
      p.width = Math.max(44, Math.min(p.width, Math.floor(Math.abs(p.x - q.x) - 6)));
    }
    if (p.width < 72) p.showNames = false;
  }
  return { w, h, floor, left, top, pitch, points, mobile, tall, flat,
    phase: az, eye, dolly, rows: rows.length, focal, showNames };
}

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// This layer is transparent. The same stellar medium remains visible at
// every distance. Each light has an actual place on the open shelf.
export function paintValley(canvas, view, { dpr, light, groups, active, origin }) {
  const g = canvas?.getContext?.('2d');
  if (!g || !view || !g.createLinearGradient || !g.createRadialGradient || !g.fillRect ||
      !g.createLinearGradient(0,0,0,1)?.addColorStop) return false;
  const { w, h, eye, dolly, points, focal } = view;
  // Keep a single bounded backing store, including on Retina monitors.
  const ratio = Math.min(dpr || 1, 2, Math.sqrt(3500000 / (w * h)));
  const width = Math.round(w * ratio), height = Math.round(h * ratio);
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  g.setTransform(width / w, 0, 0, height / h, 0, 0);
  g.clearRect?.(0,0,w,h);
  g.globalAlpha = 1;
  g.lineJoin = g.lineCap = 'round';
  const stops = (f, entries) => {
    for (const [x, tint] of entries) f.addColorStop(x, tint);
    return f;
  };
  const box = (x,y,a,b,tint,alpha=1) => {
    g.fillStyle = tint; g.globalAlpha = alpha; g.fillRect(x,y,a,b);
  };
  const dot = (x,y,r,tint,alpha=1) => {
    if (r <= 0) return;
    g.fillStyle = tint; g.globalAlpha = alpha; g.beginPath(); g.arc(x,y,r,0,TAU); g.fill();
  };
  const path = (v, tint, alpha=1, thickness=0) => {
    if (!v.length || alpha <= 0) return;
    g.globalAlpha = alpha;
    g.beginPath(); g.moveTo(v[0],v[1]);
    for (let j = 2; j < v.length; j+=2) g.lineTo(v[j],v[j+1]);
    if (thickness) { g.strokeStyle = tint; g.lineWidth = thickness; g.stroke(); }
    else { g.closePath(); g.fillStyle=tint; g.fill(); }
  };
  const glow = (x,y,r,rgb,a) => {
    const glow = stops(g.createRadialGradient(x,y,0,x,y,r), [
      [0,'rgba('+rgb+',.98)'],[.19,'rgba('+rgb+',.63)'],[.49,'rgba('+rgb+',.23)'],[1,'rgba('+rgb+',0)'],
    ]);
    box(x-r,y-r,2*r,2*r,glow,a);
  };
  const ice = light ? '#21374d' : '#bfdbff';
  // At the far shore the local light scatters in folded dust. Draw it
  // behind the actual families. The dust is continuous. Only the resolved
  // points in the next pass represent shelf destinations.
  const vapour = light
    ? ['139,63,30','80,68,143','147,87,21','26,93,135','41,100,95','137,56,93','59,94,151','106,82,45']
    : ['255,153,104','138,152,255','248,183,91','61,209,247','104,227,201','238,132,166','113,166,255','232,211,159'];
  const heading = [-.49,-.6,-.22,-.87,-.52,-.46,-.63,-.3];
  const travel = clamp(0,1,view.approach ?? 0);
  // A highlighted heading grows a little, while the cluster stays in place.
  const restSize = p => 28+6*p.depth;
  for (const p of points) {
    const { x,y,i,z,k } = p;
    const items = groups?.[i]?.items;
    if (p.hidden || !items?.length) continue;
    const selected = i === active || i === origin;
    const power = (selected ? 1 : .78)*(1-travel*.65)*(.52+.48*Math.min(1,items.length/24));
    const r = clamp(34,148,Math.min(.61*view.pitch,.45*p.width+.51*restSize(p)))*(1+.19*travel);
    const A = heading[i]+eye*.32, u = cos(A), v = sin(A);
    const rnd = randomSequence(9017 + i * 179);
    const tone = vapour[i];
    // A change of destination must not reshuffle a cloud.
    const length = 19;
    for (let j=0; j<length; j++) {
      const t = (j+.5)/length*2-1, edge = 1-t*t;
      const distance = .89+.11*t+.19*rnd();
      const X = (t + .131*(rnd()-.5))*r;
      const Y = (.113*sin(4.8*t+i)+.034*sin(14*t+i)+.081*(rnd()-.5))*r;
      const scale = focal / (z*distance);
      const dx = (u*X-v*Y)/k + r*eye*(distance-1);
      const dy = (v*X+u*Y)/k + r*(dolly-1)*(distance-1)*.61;
      const sx = x + scale*dx, sy = y + scale*dy;
      const cover = .51+.49*edge;
      const radius = 5+r*(.08+.27*rnd())*cover;
      glow(sx,sy,radius,tone,power*(.20+.24*rnd())*cover);
      if (j%2) glow(sx-1,sy-.16*radius, radius*.43, light?'54,44,39':'218,232,242',power*cover*.29);
      if (j%2) for (let l=0; l<13; l++) {
        const off = 1.75*(rnd()+rnd()-1);
        const along = 1.43*(rnd()-.5);
        const mote = .45+1.16*rnd();
        box(sx+radius*(u*along-v*off),sy+radius*(u*off+v*along),mote,.72*mote,ice, .37*power*cover*rnd());
      }
    }
  }
  // Project each family at its own depth. The orbital eye is shared by the
  // cluster and its Japanese heading, so pressing a star never causes the
  // next frame to rearrange all its neighbours. Identity survives filtering.
  const craft = light ? '#b05e24' : '#ffe1a0';
  const core = light ? '#56260e' : '#fff4d6';
  for (const p of points) {
    if (p.hidden) continue;
    const { i, x, y, depth, z, k } = p;
    const chosen = i === active;
    const home = i === origin;
    const r = clamp(38,158, Math.min(view.pitch*.62, p.width*.46+restSize(p)*.54));
    const half = p.showNames ? 37 : 27;
    const bend = heading[i]+eye*.32;
    const nx = cos(bend), ny = sin(bend);
    const items = groups?.[i]?.items || [];
    // Suppress only the light under the type, never the whole sky.
    glow(x,y,r*.71,light ? '238,224,196' : '4,10,21',.86);
    let pilot = null;
    for (const item of items) {
      // Scramble adjacent family ids before advancing the random sequence.
      // Otherwise consecutive headings can appear to be one vertical chain.
      let seed = Math.imul(item.ci+1,0x9e3779b9) ^ (i*65537);
      seed = Math.imul(seed ^ (seed >>> 16),0x7feb352d);
      const rnd = randomSequence(seed ^ (seed >>> 15));
      const u = (rnd()-.5)*2;
      const d = .85+rnd()*.37;
      const scale = focal / (z*d);
      const dx = (u < 0 ? -1 : 1)*(.49+.51*Math.abs(u));
      const dy = (rnd()+rnd()+rnd()-1.5)*.25;
      const shimmer = rnd();
      const distance = r*.96*(1+travel*.22);
      const X = distance*(dx*nx-dy*ny)/k;
      const Y = distance*(dy*nx+dx*ny)/k;
      const u1 = scale*(X+eye*distance*.31*(d-1));
      const v1 = scale*(Y+dolly*distance*.14*(d-1));
      const size = clamp(.6,1.8,(1.+.36*depth)*(.64+.84*shimmer)/d);

      // Keep one clear opening for the name. Compress the inner bank
      // just outside it so that no single return visit can disappear.
      const limit = p.showNames ? Math.min(29,p.width*.4) : 21;
      const inner = Math.max(Math.abs(u1)/limit,Math.abs(v1)/half);
      const edge = Math.max(0,1.28-inner);
      const spread = 1+.55*edge*edge/Math.max(.01,inner);
      const sx=x+u1*spread, sy=y+v1*spread;
      const mask=inner*spread;
      const fade=clamp(.52,1,(mask-.68)*2.1);
      if (item.next && (!pilot || mask > pilot.mask)) pilot = {sx,sy,mask};
      if (item.seen) glow(sx,sy,6+5*size,light?'186,111,53':'255,173,74',.67*fade);
      if (size > 1.55) glow(sx,sy,4+2.67*size,light?'79,66,52':'146,200,255',fade*.29);
      dot(sx,sy,item.seen ? size : .74*size,item.seen ? craft : ice,
        fade*(item.seen ? 1 : .4+.55*shimmer));
    }
    if (chosen || home) {
      // One bright guide belongs to the actual next family, or to the
      // departure sign if there is no unvisited family in this region.
      const use = pilot && pilot.mask >= .8;
      const sx = use ? pilot.sx : x - .58*restSize(p);
      const sy = use ? pilot.sy : y - half + 1;
      glow(sx,sy,chosen ? 29 : 19,light?'145,64,26':'255,195,100',chosen ? .57 : .32);
      dot(sx,sy,chosen ? 1.68 : 1.14,core);
      // Very short, tapered diffraction along the luminous bank.
      const length = chosen ? 16 : 8;
      path([sx-nx*length,sy-ny*length,sx-.7*ny,sy+.7*nx,
        sx+nx*length,sy+ny*length,sx+.7*ny,sy-.7*nx],craft,.59);
    }
  }
  g.globalAlpha=1;
  return true;
}
