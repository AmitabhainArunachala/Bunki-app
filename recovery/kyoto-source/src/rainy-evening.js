// A continuous stride along the walking lane. While a shoe bears weight
// it moves back exactly as far as the body advances. A cubic swing lifts
// it then meets the ground at the same horizontal velocity.
const TAU = Math.PI * 2;
const wrap = (n, d) => n - d * Math.floor(n / d);
const halves = [-1, 1];
const arrival = [0,4.8,-.9,2.3,-3,4,2.4,-1,4.2,-2.2,-5.5,1.5,-3.7];
export const laneSize = arrival.length;

export function footAt(turn, stride, out = {}) {
  const p = wrap(turn, 1), hold = .59;
  const u = Math.max(0, (p - hold) / (1 - hold));
  out.z = stride * (.5 * hold - p + u * u * (3 - 2 * u));
  out.y = .106 * (16 * u * u * (1 - u) * (1 - u));
  out.roll = -.28 * Math.sin(TAU * u) * Math.sin(Math.PI * u);
  return out;
}

// Two-link leg solved in the vertical plane. The knee points along the
// walking direction and the ankle stays on the stone, even at double support.
export function kneeAt(hip, heel, out = {}) {
  const y = hip - heel.y, d = Math.hypot(y, heel.z);
  const side = Math.sqrt(Math.max(0, .411 ** 2 - .25 * d * d)) / d;
  out.z = heel.z * .5 + side * y;
  out.y = (hip + heel.y) * .5 + side * heel.z;
  return out;
}

export function visitor(slot, side, time, still, out = {}) {
  // Keep the planted phase and the individual's scale together. A common
  // speed within each lane keeps all neighbours separated indefinitely.
  const height = (.915 + .018 * ((7 * slot + (side + 1)) % 9));
  const pace = side > 0 ? 1.19 : 1.05;
  const t = still ? 0 : time;
  const distance = t * pace;
  const angle = slot * 1.76 + side;
  const turn = distance / (1.14 * height) + slot * .18 + .33 * side;
  const rise = .5 - .5 * Math.cos((turn - .044) * 2 * TAU);
  out.phase = turn;
  out.hip = 0.81 + .058 * rise;
  out.height = height;
  out.x = side * (1.48 + .135 * Math.cos(angle));
  out.z = wrap((side > 0 ? 2.1 : 5.3) + 14 * slot + side * (arrival[slot] + distance) + 126,14 * laneSize) - 126;
  out.lean = .021 * Math.sin(turn * TAU) + .027 * side;
  out.side = side;
  out.pitch = -.048 + .014 * Math.cos(2 * turn * TAU);
  return out;
}


// Elliptic tailoring, tapered shoulders and cuffs rather than overlapping
// flat planes. Local y goes from zero to one along a bone.
function turnProfile(T, rings, sectors = 10) {
  const p = [], c = [], triangles = [];
  for (let r = 0; r < rings.length; r++) {
    const [y, radius, tint, depth = 1, shift = 0] = rings[r];
    for (let j = 0; j < sectors; j++) {
      const a = j * TAU / sectors;
      p.push(Math.cos(a) * radius, y, Math.sin(a) * radius * depth + shift);
      c.push(tint, tint, tint);
      if (r === 0) continue;
      const lo = (r - 1) * sectors, a0 = lo + j, a1 = lo + ((j + 1) % sectors);
      triangles.push(a0, a0 + sectors, a1, a1, a0 + sectors, a1 + sectors);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  geo.setIndex(triangles);
  geo.computeVertexNormals();
  return geo;
}

// Every rib springs from one collar and bows out to a lower hem. Narrow
// valleys catch warm paper light, with a darker selvage between the spokes.
function canopy(T) {
  const p = [], c = [], triangles = [];
  const spokes = 12, sections = [0, .045, .33, .67, .93, .985, 1];
  for (let i = 0; i < spokes; i++) {
    const base = p.length / 3;
    for (const u of sections) for (const f of [0, .033, .5, .967, 1]) {
      const a = TAU * (i + f) / spokes;
      const bow = f === .5 ? 1 : 0;
      const r = u * (1 - .034 * bow * u);
      const y = .273 - .103 * u - .17 * u * u + .016 * bow * u;
      p.push(r * Math.sin(a), y, r * Math.cos(a));
      const value = (i % 2 ? .81 : 1) * (u === 1 ? .29 : u === .985 ? 1.38 : 1);
      const t = value * (f === 0 || f === 1 ? .43 : bow ? 1.08 : .95);
      c.push(t, t, t);
    }
    for (let n = 1; n < sections.length; n++) for (let j = 0; j < 4; j++) {
      const b = base + 5 * n + j;
      triangles.push(b - 5, b, b + 1, b - 5, b + 1, b - 4);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  geo.setIndex(triangles);
  geo.computeVertexNormals();
  return geo;
}

const jackets = [0x44313a,0x263244,0x6b7885,0x455657,0x58485c,0x857661,0x414253,0x374457];
const silk = [0xa63225,0x566981,0x6f877b,0xd8bfa4,0x3b555d,0x605879,0x947055,0x524941];
const bags = [0xaa6943,0x433438,0xb08452,0x68513c];


// Folded leather sides, a narrow gusset and a highlight along the opening.
function bookBag(T) {
  const p=[], tint=[], indices=[];
  for (const [y,r,v] of [[-1,.98,.46],[-.92,1,.75],[.87,.82,.88],[.93,.85,1.38],[1,.77,.51]]) {
    const at = p.length/3;
    for (const [x,z] of [[-1,-1],[-1,1],[1,1],[1,-1]]) {
      p.push(x*r,y,z);
      tint.push(v,v,v);
    }
    if (at) for(let j=0;j<4;j++){
      const i=at+j, n=at+((j+1)%4);
      indices.push(i-4,n-4,i,n-4,n,i);
    }
  }
  indices.push(0,2,1,0,3,2,16,17,18,16,18,19);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(tint,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Soft, shallow contact on the paving. A solid shoe patch sits inside the
// larger pool cast by the person and the canopy. No shadow map allocation.
function puddle(T) {
  const p=[0,0,0], rgba=[1,1,1,.65], indices=[];
  for (let j=0;j<16;j++) {
    const a=TAU*j/16;
    p.push(Math.sin(a),0,Math.cos(a));
    rgba.push(1,1,1,0);
    indices.push(0,j+1,1+((j+1)%16));
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgba,4));
  geo.setIndex(indices);
  return geo;
}

// A pool of instanced coat panels, cuffs, silk and contact patches. The
// people belong to the reflection pass but never to the ink picking list.
export function rainyEvening(T, { group, trackGeo, trackMat }) {
  const count = 2 * laneSize;
  const parts = [];
  const cloth = trackMat(new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide}));
  const silkLight = trackMat(new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide}));
  const ground = trackMat(new T.MeshBasicMaterial({
    vertexColors:true, transparent:true, depthWrite:false, side:T.DoubleSide,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1,
  }));
  const batch = (shape, slots, material = cloth) => {
    const mesh = new T.InstancedMesh(trackGeo(shape), material, count * slots);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    // Allocate colors now so a quiet first view cannot compile a different program.
    mesh.setColorAt(0, new T.Color(0xffffff));
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    mesh.raycast = () => {};
    parts.push(mesh);
    group.add(mesh);
    return mesh;
  };
  const limb = batch(turnProfile(T, [
    [0,0,.65],[.025,.83,.7],[.27,.94,.86],[.68,1,1],[.87,.95,1.12],[1,.66,1.03],[1,0,.74],
  ], 8), 14);
  const oval = batch(turnProfile(T, [
    [-1,0,.54],[-.68,.77,.71],[-.19,1,.92],[.44,.94,1],[.83,.62,1.14],[1,0,1.14],
  ], 9), 15);
  const coat = batch(turnProfile(T, [
    [0,0,.51],[0,1,.64,.71],[.07,.993,.91,.7],[.34,.83,.84,.69],[.5,.76,.79,.74],
    [.77,.88,1,.64],[.91,.91,1.08,.57],[.994,.49,1.12,.68],[1,0,1],
  ], 12), 1);
  const satchel = batch(bookBag(T),1);
  const umbrella = batch(canopy(T), 1, silkLight);
  const shade = batch(puddle(T), 3, ground);
  const up = new T.Vector3(0,1,0), pos = new T.Vector3(), axis = new T.Vector3();
  const size = new T.Vector3(), turn = new T.Quaternion(), tx = new T.Matrix4(), hue = new T.Color();
  const walk = {}, shoe = {}, knee = {}, left = {}, right = {};
  let scale, x, z, facing, light;
  function put(mesh, color) {
    tx.compose(pos,turn,size);
    mesh.setMatrixAt(mesh.count,tx);
    mesh.setColorAt(mesh.count++,hue.setHex(color).multiplyScalar(light));
  }
  function dot(mesh, color, a,b,c, width,high,depth, tilt=0, pitch=0) {
    pos.set(x+a*scale,b*scale,z+facing*c*scale);
    size.set(width*scale,high*scale,depth*scale);
    const half=tilt*.5, bend=pitch*facing*.5;
    const ca=Math.cos(half),sa=Math.sin(half),cb=Math.cos(bend),sb=Math.sin(bend);
    turn.set(ca*sb,sa*sb,sa*cb,ca*cb);
    put(mesh,color);
  }
  function stroke(color, a,b,c, d,e,f, width, depth=width) {
    pos.set(x+a*scale,b*scale,z+facing*c*scale);
    axis.set(d-a,e-b,facing*(f-c));
    const length=axis.length();
    size.set(width*scale,length*scale,depth*scale);
    turn.setFromUnitVectors(up,axis.multiplyScalar(1/length));
    put(limb,color);
  }

  function drawPerson(slot, dir, t, still, spill) {
    visitor(slot,dir,t,still,walk);
    x = walk.x; z = walk.z; scale = walk.height; facing = dir;
    const kind = (slot * 3 + (dir < 0 ? 3 : 0)) % jackets.length;
    const jacket = jackets[kind], scarf = bags[kind%bags.length], trousers = kind%2 ? 0x202639 : 0x30292f;
    const phase = walk.phase, hip = walk.hip, lean = walk.lean, shoulder = hip+.532;
    // Pool of light outside the shops and the brief reflected wash under the viaduct.
    const pool = Math.max(0,Math.cos(z * .91 + dir));
    light = .62 + .35*pool + spill * 1.32 * Math.max(0,1-Math.abs(z+78)/19);
    dot(shade,0x000000,0,.012,-.02,.38,1,.59);
    for (const foot of halves) {
      footAt(phase + (foot < 0 ? .5 : 0),1.14,shoe);
      const sole = shoe.y;
      shoe.y += .077;
      kneeAt(hip,shoe,knee);
      const a = foot*.088;
      stroke(trousers,a,hip,0, a,knee.y,knee.z,.087,.079);
      // Separate coat fronts drape over the thigh instead of a moving
      // knee piercing a single rigid skirt on every stride.
      if (kind%3!==1) {
        const drape = kind%2 ? .53 : .65;
        stroke(jacket,a,hip+.085,-.014,a*1.11,hip+(knee.y-hip)*drape,knee.z*drape,.128,.134);
      }
      stroke(trousers,a,knee.y+.022,knee.z, a,shoe.y,shoe.z,.071,.069);
      dot(oval,0x181822,a,sole+.064,shoe.z+.051,.065,.061,.141,0,shoe.roll);
      if (sole<.045) dot(shade,0x000000,a,.016,shoe.z+.05,.103,1,.184);
      if (foot>0) right.swing=shoe.z; else left.swing=shoe.z;
    }
    const hem = hip - .058;
    const flutter = .022*Math.sin(phase*TAU);
    dot(coat,jacket,lean*.45,hem,-.018,.226,shoulder-hem+.039,.222,-lean*.7,.049+flutter);
    const hair=0x1e1820;
    // A lowered head, raised collar and a loose end of cloth catch the light
    // beneath the umbrella. Only the lower face sees the reflected street.
    dot(oval,0x734d41,lean,shoulder+.164,.059,.088,.125,.084,-lean,.17);
    dot(oval,hair,lean,shoulder+.214,.036,.11,.106,.121,-lean,.16);
    dot(oval,hair,lean,shoulder+.145,-.025,.105,.139,.082,-lean,.16);
    if (!(kind%3)) dot(oval,hair,lean,shoulder+.195,-.121,.055,.06,.058);
    if (kind%3===2) {
      dot(oval,jacket,lean,shoulder+.278,.024,.112,.065,.143,.044,.11);
    }
    dot(oval,scarf,lean,shoulder+.055,.027,.14,.074,.128,-lean,.06);
    dot(oval,scarf,lean,shoulder+.086,.052,.128,.043,.12,lean*.7,-.14);
    stroke(scarf,lean+.077,shoulder+.069,.11,lean+.047+flutter,shoulder-.151,.134,.036,.018);
    const canopyY=hip+.872;
    const hold = (kind%2 ? -1 : 1) * dir;
    const stick = hold*.166+lean, grip = hip+.396;
    // The hand and the ferrule share the same line as the shaft.
    const topX=lean*.72, topZ=.027, topY=canopyY+.276;
    stroke(0xab8a63,stick,grip-.105,.234, topX,topY,topZ,.011);
    const tilt = -.024 * hold + .009*Math.cos(TAU*phase);
    light *= 1.47;
    dot(umbrella,silk[kind],topX+.27*tilt,canopyY,topZ,.546,1,.546,tilt);
    light /= 1.47;
    dot(oval,0xcd965f,topX,topY+.013,topZ,.022,.043,.022);
    for (const a of halves) {
      const sleeve = a*.219+lean;
      if (a===hold) {
        stroke(jacket,sleeve,shoulder,.018,a*.254,hip+.27,.057,.073);
        stroke(jacket,a*.254,hip+.267,.057,stick,grip,.234,.069);
        dot(oval,0x533b31,stick,grip,.234,.049,.065,.054);
      } else {
        const sweep = -.64*(a===1 ? right.swing : left.swing);
        const drop = Math.sqrt(.548*.548-sweep*sweep);
        const handY = shoulder-drop, handX=a*.278+lean;
        const elbow = (handY+shoulder)*.5, midZ=sweep*.5-.049;
        stroke(jacket,sleeve,shoulder,.024,a*.262+lean,elbow,midZ,.073);
        stroke(jacket,a*.262+lean,elbow+.02,midZ,handX,handY,sweep,.063);
        dot(oval,0x422f2d,handX,handY-.026,sweep,.043,.063,.05);
        if (kind%4!==3) {
          const bagX=handX+a*.062;
          for (const end of halves) stroke(0x765236,bagX,handY-.15,sweep+end*.09,handX,handY,sweep,.009);
          dot(satchel,kind%2?0x6b4737:0x40302b,bagX,handY-.242,sweep,.061,.115,.173,0,sweep*.42);
        }
      }
    }
  }
  function update(t,camera,still,spill=0) {
    const active = camera.y<75;
    for (const mesh of parts) { mesh.visible=active; mesh.count=0; }
    if (!active) return;
    for (const dir of halves) for (let i=0;i<laneSize;i++) {
      if (i===0 || i===4 || i===7 || i===(dir>0 ? 11 : 10)) drawPerson(i,dir,t,still,spill);
    }
    for (const mesh of parts) {
      mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor.needsUpdate=true;
    }
  }
  function dispose() {
    for (const mesh of parts) { group.remove(mesh); mesh.dispose(); }
  }
  return {update,dispose};
}
