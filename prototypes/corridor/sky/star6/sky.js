/* 宙 — the sky of the language. First screen of Bunki, drawn on the graphics card.
 *
 * One file, no dependencies. BunkiSky.mount(host, options) fills `host` with the sky and returns a controller.
 * The sky is a real space: every word has a place (x wraps round, y is height, z is depth by level), the
 * camera drifts so words pass from right to left, nearer words faster. A word opens into its own characters,
 * each character gathers only the words that carry it, and every line says why it is there.
 *
 * Layers, back to front: printed sky (ramp, pigment clouds, river of heaven) and far mist at half
 * resolution; stars; giant tone-on-tone characters; threads; words (text from two atlases); front mist; paper.
 */
(function () {
  'use strict';
  if (window.BunkiSky) return;

  /* ------------------------------------------------------------------ looks
   * Each look is the app's own pigments at night depth: c0..c3 = the sky from the top band down to the glow above
   * the mist; mistA/mistB = far and near mist; paper = the horizon the tabs sit on. text/textFar = a word near and
   * far; mark = the shared character; cord = the red thread of the path; line = family threads. */
  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
  const LOOKS = {
    hokusai: { c: ['#040a1b', '#081737', '#0e2c5c', '#2560a1'], mistA: '#7fb2e0', mistM: '#d3e3ee', mistB: '#f3ecd9', glow: '#fbf3df', star: '#f4efe0', text: '#fbf6e8', textFar: '#9fbfe0', mark: '#f2cf7a', cord: '#f0563f', line: '#e9c873', ghost: '#3f78b8', ink: '#0e2238', paper: '#f6efdc' },
    sumi: { c: ['#050506', '#101113', '#22252a', '#5a5f68'], mistA: '#9a9ea6', mistM: '#cfd0d2', mistB: '#f1ece0', glow: '#faf6ea', star: '#f2eee4', text: '#faf6ea', textFar: '#b3b6bd', mark: '#e7c98a', cord: '#d8503c', line: '#d9d3c3', ghost: '#6a6f78', ink: '#14171d', paper: '#f4efe2' },
    shu: { c: ['#1c0503', '#3d0906', '#74110b', '#c24a30'], mistA: '#e09a78', mistM: '#f6c9a8', mistB: '#fbf5e9', glow: '#fff3dc', star: '#fff1dc', text: '#fff7ea', textFar: '#f0b59c', mark: '#ffd98a', cord: '#fff7ea', line: '#f6cf8a', ghost: '#b8402a', ink: '#2b2620', paper: '#faf6ec' },   // (star6: cord was the same gold as mark, so the radical's stroke and a word's line could not be told apart and the key showed one colour twice. Red cannot be seen on vermilion: the stroke is the look's own shell white)
    akafuji: { c: ['#06101f', '#0e2340', '#1c3d6b', '#5a86ae'], mistA: '#d99b7c', mistM: '#f0c6a6', mistB: '#f6e8d4', glow: '#ffe9cf', star: '#fff2df', text: '#fff6e6', textFar: '#a9c3dc', mark: '#f4c77a', cord: '#f0674a', line: '#eebf80', ghost: '#3d6a99', ink: '#2a1a12', paper: '#f6e8d4' },
    iwa: { c: ['#120903', '#27150a', '#3f2412', '#8b5a2e'], mistA: '#c99561', mistM: '#dcae80', mistB: '#e6bd92', glow: '#f3d6ae', star: '#fbeed8', text: '#fbeed8', textFar: '#cfa77c', mark: '#f6d58c', cord: '#f08a5c', line: '#e9c07a', ghost: '#7a4d28', ink: '#24140a', paper: '#e6bd92' },
    /* 板 (round 2): mark was the same white as text (#faf6ea), so his own words could not be told from any other word and the colour that means "yours" was lost. The key block has one accent, its red:
     * mark is now that red as the look keeps it for a dark ground (the app's --zen-red of 板, #d97a62). The radical's stroke was a red too (#e0503c): two reds cannot be told apart, so the stroke is the
     * look's paper white, as in 朱, and the key says "white" and "red". warm: what the leading family is tinted toward (the mark colour in every other look); here it stays white, so the sky at rest is
     * still black and white with one red thing in it, his own word. Before: mark #faf6ea, cord #e0503c. */
    keyblock: { c: ['#050505', '#0b0b0b', '#151413', '#2c2a27'], mistA: '#8d8a84', mistM: '#cfcabd', mistB: '#f4efe2', glow: '#faf6ea', star: '#f6f1e4', text: '#faf6ea', textFar: '#a9a59c', mark: '#d97a62', warm: '#faf6ea', cord: '#faf6ea', line: '#cfc9ba', ghost: '#3a3835', ink: '#1c1b1a', paper: '#faf6ea' },
    /* 漆 (star6): the app's look is shell white on black lacquer with gold and a soft red, and has no green anywhere. This row carried the green of the look's old name (緑青, verdigris) in its glow
     * band, both mists, its far ink, its mark, its line and its giants. Those seven are now the look's own lacquer brown, shell white and gold. Before: c[3] #3f5247, mistA #6f8f7c, mistM #a9b8a0,
     * textFar #a9b8a6, mark #9fd8b4, line #b9d9c2, ghost #3d5a4a. Nothing else in the row changed. */
    rokusho: { c: ['#070504', '#120e0a', '#251e16', '#544a3d'], mistA: '#8a8172', mistM: '#bdb39e', mistB: '#d9cfb8', glow: '#efe8d8', star: '#f6f1e4', text: '#f6f1e4', textFar: '#b3ab9a', mark: '#e2bd6c', cord: '#e0796b', line: '#d8c8a0', ghost: '#4d4234', ink: '#1a1512', paper: '#efe8d8' },
    yoru: { c: ['#04060f', '#0a1024', '#141d3f', '#2a3a6e'], mistA: '#6c6a86', mistM: '#8f86a0', mistB: '#ab966a', glow: '#d9c08a', star: '#f0d27a', text: '#f4ecd9', textFar: '#a8a9c4', mark: '#f0d27a', cord: '#ef8079', line: '#e3c36f', ghost: '#33457f', ink: '#121c36', paper: '#ab966a' },
    /* 浪 (round 2): the sky's body was a pale steel blue (c[3] #3f7098 under near-black) that could be taken for 藍, while the look's own pages are a deep sea blue with foam. The four bands are now the
     * look's own sea: the app's --zen-stage (#0c1b2a), --ground (#11273b), --ground-2 (#18314a, the page), and for the band over the foam its --ground-0 (#1a3450) carried a fifth of the way to its
     * foam blue --ai (#8fb3d1): #314d6a. The foam itself (the mists, the glow) is as it was. Before: c ['#030b14', '#0a1c2e', '#1a3450', '#3f7098'].
     * mark: his own words were #bfe0f6, so near the text's white that they could hardly be told from the rest; it is now the look's accent as its pages show it (#a9c8e2). Before: mark '#bfe0f6'. */
    nami: { c: ['#0c1b2a', '#11273b', '#18314a', '#314d6a'], mistA: '#8fb3d1', mistM: '#c3d6e2', mistB: '#e7dcc2', glow: '#f4f1e6', star: '#f4f1e6', text: '#f4f1e6', textFar: '#a3bfd6', mark: '#a9c8e2', cord: '#e4967d', line: '#cfe0ee', ghost: '#3a6f99', ink: '#10263c', paper: '#e7dcc2' },
    hakuu: { c: ['#090705', '#17120c', '#30271b', '#5c4a30'], mistA: '#8f8063', mistM: '#b9a985', mistB: '#e3d6ba', glow: '#f0e2c2', star: '#ecbf5a', text: '#efe5cf', textFar: '#b3a588', mark: '#ecbf5a', cord: '#e48072', line: '#d9a93f', ghost: '#5a4a30', ink: '#231a10', paper: '#e3d6ba' },
    kaku: { c: ['#02070a', '#061016', '#0d1921', '#17443f'], mistA: '#2f7d70', mistM: '#17443f', mistB: '#0d1921', glow: '#37e8b0', star: '#d8efe9', text: '#d8efe9', textFar: '#7fa9a0', mark: '#37e8b0', cord: '#ff6b4a', line: '#37e8b0', ghost: '#17443f', ink: '#d8efe9', paper: '#0d1921', moon: '#cfe9e2' },
  };

  /* (star6) What the two kinds of line among the stars are called in each look, for the key at the foot: the radical's own stroke (cord) and a word joining two kanji (mark),
   * in English and in Japanese. The key used to say red and gold in every look; five looks draw one of the two in another colour (漆 drew its words in green until its row was put right, see LOOKS). A look not named here: red and gold. */
  const LINE_SAY = { shu: { cord: ['white', '白'] }, iwa: { cord: ['orange', '柿色'] }, keyblock: { cord: ['white', '白'], mark: ['red', '赤'] } /* (round 2: see the row of 板) */, nami: { mark: ['pale blue', '水色'] }, kaku: { mark: ['green', '緑'] } };

  /* ------------------------------------------------------------------ small tools */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const mulberry = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  /** A critically damped spring: value and velocity move toward `to` without overshoot. */
  function spring(s, to, omega, dt) { const f = 1 + 2 * dt * omega, oo = omega * omega, hoo = dt * oo, hhoo = dt * hoo, det = 1 / (f + hhoo); const x = (f * s.x + dt * s.v + hhoo * to) * det; s.v = (s.v + hoo * (to - s.x)) * det; s.x = x; }

  /* The pigment the river of heaven carries: one for each of the eight realms, in their order, as three channels and a fourth number for the material, (realm + 1) / 9. With no realm in view: a quiet indigo, material 0. */
  const RIVER_REST = Object.freeze([0.28, 0.46, 0.72, 0]);
  const RIVER_INK = [[0.80, 0.43, 0.25] /* copper */, [0.55, 0.42, 0.86] /* jacaranda */, [0.95, 0.66, 0.22] /* amber */, [0.16, 0.73, 0.74] /* turquoise */, [0.57, 0.78, 0.62] /* celadon */, [0.72, 0.15, 0.30] /* wine crimson */, [0.16, 0.33, 0.84] /* lapis */, [0.80, 0.84, 0.90] /* silver */].map((c, i) => Object.freeze([...c, (i + 1) / 9]));
  /** A constellation map: a plain array, or a genuine signed 16-bit view from any realm. Nothing else. */
  const isConTable = (v) => Array.isArray(v) || (ArrayBuffer.isView(v) && Object.prototype.toString.call(v) === '[object Int16Array]');
  /** An index into `table`: an integer in range, never a numeric string or a missing entry. */
  const isIndex = (v, table) => Number.isInteger(v) && v >= 0 && v < table.length;
  /** The pigment for the chosen star's realm, or with none chosen (sel -1) the realm the eye faces. Anything malformed is the indigo, never a guess.
   *  A selected star wins over the faced family; sel below -1, or any index that is missing, fractional, negative, out of range or not a true number, is neutral. */
  function riverLight(star) {
    if (!star || typeof star !== 'object' || !Array.isArray(star.cons)) return RIVER_REST;
    const cons = star.cons, sel = star.sel;
    if (!Number.isInteger(sel) || sel < -1) return RIVER_REST;
    let index;
    if (sel === -1) {
      index = star.face;
    } else {
      const con = star.con;
      if (!isConTable(con) || sel >= con.length || !isIndex(con[sel], cons)) return RIVER_REST;
      index = con[sel];
    }
    if (!isIndex(index, cons)) return RIVER_REST;
    const con = cons[index], realm = con ? con.realm : -1;
    return Number.isInteger(realm) && realm >= 0 && realm < 8 ? RIVER_INK[realm] : RIVER_REST;
  }
  /** Carries `current` toward `target` in place, by the same path at any frame rate; with reduced motion it is there at once. */
  function easeRiver(current, target, dt, reduced) { const k = reduced ? 1 : Number.isFinite(dt) && dt > 0 ? 1 - Math.exp(-5.2 * dt) : 0; if (k) for (let i = 0; i < 4; i += 1) current[i] = k === 1 ? target[i] : current[i] + (target[i] - current[i]) * k; return current; }

  /* ------------------------------------------------------------------ shaders */
  const VS_FULL = `#version 300 es
  in vec2 aP; out vec2 vUv; void main(){ vUv = aP*0.5+0.5; gl_Position = vec4(aP,0.,1.); }`;

  const NOISE = `
  float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
  vec2 h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3 += dot(p3, p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
  float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x), mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return s; }`;

  const NOISE3 = `
  float h13(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
  float vn3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x), mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x), f.y),
               mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x), mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x), f.y), f.z); }
  float fbm3(vec3 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vn3(p); p=p*2.03+vec3(17.1,9.2,5.3); a*=.5; } return s; }
  /* value noise that repeats every per cells in x: for angles round the ring */
  float vnp(vec2 p, float per){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); float x0=mod(i.x,per), x1=mod(i.x+1.,per);
    return mix(mix(h12(vec2(x0,i.y)),h12(vec2(x1,i.y)),f.x), mix(h12(vec2(x0,i.y+1.)),h12(vec2(x1,i.y+1.)),f.x), f.y); }`;

  /* The course of the river of heaven, the same for the printed sky and for the stars in it. riverD: the signed distance of a ray from a great circle of the dome, which wanders a little; it is made
   * of the ray alone, so the river keeps its place at every bearing and zoom and has no seam, at the zenith either. riverW: a soft profile with its own width above and below the line.
   * riverCalm: the river steps back behind the writing in the middle of the view, but not in the wide far views. */
  const RIVER = `
  uniform vec4 uRiver;   // the pigment of the realm in view, and its material (0 for none)
  float riverD(vec3 d){ return dot(d, normalize(vec3(.29,.90,-.32))) + 0.026*sin(dot(d, vec3(2.3,0.9,3.1)) + 0.6) + 0.009*sin(dot(d, vec3(-7.1,3.7,6.3)) + 1.9); }
  float riverW(float r, float above, float below){ float q = r/(r > 0. ? above : below); return exp(-q*q); }
  float riverCalm(vec3 d){ float k = mix(uF, uFs, uStereo)/uRes.y; return 1. - 0.55*(1. - smoothstep(0.10, 0.32, length(d - uFwd)*k))*smoothstep(0.45, 0.95, k)*(1. - max(uOver, uZen)); }`;

  /* The printed sky as a real dome, and the cloud sea as real layers lying under the ring of words, at one sample
   * per CSS pixel. Every pixel is a ray from the eye. uMode 0: the whole sky. uMode 1: only the haze and the three
   * nearest cloud layers with their own alpha, laid over the words afterwards so words sink into them. */
  const FS_SKY = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 o;
  uniform vec2 uRes, uPP; uniform float uT, uF, uMode, uDim, uOver, uStereo, uFs, uZen;   // (uStereo, uFs: the order of the stars sees through a wide-angle eye; 0 in every other order, where nothing below changes)
  uniform vec3 uFwd, uRight, uUp, uEye;
  uniform vec3 uC0, uC1, uC2, uC3, uMistA, uMistM, uMistB, uGlow;
  uniform vec3 uMoon, uMoonCol; uniform float uMoonR;
  uniform sampler2D uRad; uniform vec4 uPl[16]; uniform float uPk[16]; uniform vec4 uGl[4]; uniform vec4 uGc[4];   // the radical order: a pool of light for each family in view (centre and radii in px, strength), and up to four radicals written in that light (centre, size, strength; cell of the glyph sheet and its blur)
  ${NOISE}
  ${NOISE3}
  ${RIVER}
  const float LY[6] = float[6](-300., -400., -510., -640., -790., -960.);
  const float LA[6] = float[6](0.30, 0.40, 0.52, 0.66, 0.80, 0.90);
  vec3 ramp(float k){ return k < 0.5 ? mix(uMistA, uMistM, k*2.) : mix(uMistM, uMistB, k*2.-1.); }
  // uBanks = hub height, inverse mean radius, lower and upper sine
  // elevations. Project the eye ray into the sphere, in radius units.
  uniform vec4 uBanks;
  vec3 skyShell(vec3 eye, vec3 ray) {
    float b = dot(eye,ray);
    float t = sqrt(max(0.,1. - dot(eye,eye) + b*b)) - b;
    return eye + ray*t;
  }
  float shellWeight(float camera2, float mapped, float stereo, float over) {
    return step(.0000001,mapped)*(1.-smoothstep(.80,.98,camera2))*stereo*(1.-over);
  }
  // Both halves of the sea follow the same open rim, above the city cut.
  float skyRim(vec3 ray, float lifted) {
    float side = dot(ray.xz,vec2(.67,-.74));
    float pools = smoothstep(.13,.9,abs(side+.15*ray.y));
    return 1. - smoothstep(.60,.98,lifted)*(.92-.39*pools);
  }
  // The blurred directional distribution of families, anchored at their
  // longitudes. The upper air turns with altitude. At the pole all moments
  // vanish continuously. There is no longitude seam or privileged chapter.
  uniform vec4 uMoments[2];
  vec2 turnSum(vec2 a, vec2 b) {
    return vec2(a.x*b.y + a.y*b.x, a.y*b.y - a.x*b.x);
  }
  float familyFlow(vec2 p) {
    vec2 q = turnSum(p,p), r = turnSum(q,p), s = turnSum(q,q);
    return 1. + 1.6*dot(p,uMoments[0].xy) + 1.2*dot(q,uMoments[0].zw)
              + .8*dot(r,uMoments[1].xy) +  .4*dot(s,uMoments[1].zw);
  }
  /* The old capital below the letters. Coordinates are on the same
   * Y-up camera as the stars. Each neighbourhood has its own radius.
   * Intersect the positive exit, never an image offset by the pointer. */
  const float TAU_TOWN = 6.28318530718;
  vec2 townArc(vec3 ray, float radius) {
    float a = max(dot(ray.xz,ray.xz),0.00001);
    float b = dot(uEye.xz, ray.xz);
    float h = max(radius*radius - dot(uEye.xz,uEye.xz),0.);
    float t = (sqrt(b*b+a*h)-b)/a;
    vec2 point = uEye.xz + ray.xz*t;
    return vec2(atan(point.x,point.y)/TAU_TOWN + 0.5, uEye.y + ray.y*t);
  }
  float band(float x,float w,float fringe) {
    return 1.-smoothstep(w-fringe,w+fringe,abs(x));
  }
  // The Kamo is one continuous plane. A ray that crosses it before
  // reaching a parcel sees the same parcel in the opposite elevation.
  const float WATER_Y = -948.;
  float returnHeight(float y) {
    return WATER_Y + abs(y-WATER_Y);
  }
  vec3 riverLight(vec3 d) {
    if (d.y>=-.025 || uEye.y<=WATER_Y) return vec3(0.);
    float t=(WATER_Y-uEye.y)/d.y;
    if (t>15900.) return vec3(0.);
    vec2 xz=uEye.xz+d.xz*t;
    // Long current streaks and a broken crosswind share the same hit.
    // Their phase is continuous across the seam and under a reversal.
    float broad=vn(xz*vec2(.004,.009)+vec2(uT*.22,0.));
    float depth=length(xz);
    float delta=clamp(t/(max(uF,220.)*-d.y),0.,350.);
    float detail=1.-smoothstep(31.,116.,delta);
    float l=sin(.069*depth+5.7*broad-1.13*uT);
    float s=sin(.152*depth+.015*xz.x+3.2*broad+1.78*uT);
    return vec3((broad-.5)*.92+.53*l*detail,.74*l+.45*s*detail,
      .34+.36*broad+.28*smoothstep(.33,.98,l)*detail);
  }
  vec2 onWater(vec2 p,float r,vec3 wave) {
    float depth=clamp(WATER_Y-p.y,0.,870.);
    float reach=depth/(depth+196.);
    return vec2(p.x+wave.x*(26.*reach)/(TAU_TOWN*r),
      returnHeight(p.y)+wave.y*(51.*reach));
  }
  vec3 onBank(vec3 paint,vec3 deep,float y,vec3 wave) {
    float night=1.-smoothstep(WATER_Y-9.,WATER_Y+5.,y);
    float depth=max(0.,WATER_Y-y);
    float flame=wave.z*(.22+.78*exp(-depth*.00197));
    return mix(paint,deep*(1.-flame*.72)+paint*flame,night);
  }
  // The narrow close-shuttered tower stands clear of the lower machiya.
  // Its spire and bells are a continuous part of the same bearing.
  vec3 tower(vec3 lit,vec3 d,vec3 ink,vec3 mist,vec3 fire,vec3 wave) {
    vec2 p=townArc(d,8790.);
    vec3 old=lit;
    float floorY=p.y;
    p=onWater(p,8790.,wave);
    float s=p.x*17.;
    float district=h12(vec2(mod(floor(s+.45),17.),.37));
    float x=(fract(s+.45)-.5)*(TAU_TOWN*8790./17.);
    if (abs(x)>690. || p.y<-1720. || p.y>360.) return lit;
    float y=p.y+1008.+district*200.;
    // Gate the number of storeys on a single parcel, not the camera.
    float summit=district>.57?3.:5.;
    float rise=(5.-summit)*171.;
    float a=clamp(6350./max(240.,uF),1.8,12.);
    float ax=abs(x);
    vec3 lacquer=ink*.84+vec3(.18,.042,.017);
    vec3 bronze=mix(ink,mist,.31)+vec3(.013,.06,.033);
    float n=smoothstep(0.,230.,y);
    lit+=fire*.102*exp(-abs(y-410.)*.0028-ax*.005);
    float h=step(0.,y)*(1.-smoothstep(964.-rise,964.-rise+a,y));
    float body=band(x,105.-19.*n,a)*h;
    lit=mix(lit,ink*.8+mist*.04,body);
    for(int j=0;j<5;j++) {
      float k=float(j);
      if (k>=summit) break;
      float span=323.-28.*k;
      float u=ax/span;
      float dy=y-(148.+k*171.);
      float lift=38.*u*u*u*u;
      float lip=lift-7.*u;
      float head=110.*(1.-min(1.,u)) * (1.-.52*min(1.,u)) + lift;
      float roof=band(x,span,a)*smoothstep(lip-a,lip+a,dy)*(1.-smoothstep(head-a,head+a,dy));
      float rim=band(x,span,a)*band(dy-lip,8.,a);
      float floor7=band(x,span*.53,a)*band(dy+76.,69.,a);
      float paper=band(dy+84.,28.,a)*band(x,span*.37,a)*band(fract(x/41.)-.5,.335,a/42.);
      float rail=band(dy+126.,6.,a)*band(x,span*.69,a);
      float bell=band(ax-span*.98,9.,a)*band(dy-7.,18.,a);
      float light=smoothstep(-.3,.64,x/span);
      vec3 ledge=mix(lacquer,fire,.12)+fire*.18*light;
      float strut=band(ax-span*.418,8.,a)*band(dy+76.,66.,a);
      float rafters=band(dy-lip+21.,10.,a)*band(x,span*.94,a)*band(mod(ax,27.)-13.5,6.,a);
      float joint=band(dy+62.+(ax-span*.46)*.61,7.,a)*band(ax-span*.585,55.,a);
      lit=mix(lit,lacquer*.59+fire*(.12+.62*paper),floor7);
      lit=mix(lit,ledge,max(rail,max(strut,max(rafters,joint))));
      lit=mix(lit,mix(ink,bronze,.84-.57*light),roof);
      lit=mix(lit,fire*.68+mist*.15,bell);
      lit=mix(lit,mix(ledge,mist,.39)+fire*.17,rim);
    }
    y+=rise;
    float finial=band(x,7.,a)*band(y-1080.,175.,a);
    float discs=band(x,max(8.,40.-.069*(y-950.)),a)*band(y-1051.,99.,a)*band(mod(y,24.)-12.,6.,a);
    lit=mix(lit,ink+fire*.36,max(finial,discs))+
      fire*.57*exp(-length(vec2(x,y-1256.))*.045);
    return onBank(lit,old,floorY,wave);
  }
  vec3 townBelow(vec3 color,vec3 d,float keep,float brush) {
    if (keep < 0.001 || d.y > 0.07 || d.y < -0.74) return color;
    float e = d.y;
    float bearing = atan(d.x,d.z)/TAU_TOWN + 0.5;
    float phase = dot(d.xz,uMoon.xz);
    vec3 ember = mix(vec3(1.,.45,.14),uGlow,.34);
    vec3 blue = mix(mix(uC3,uMistA,.33),vec3(.12,.42,.52),.3);
    vec3 ink = uC0*.65+uC1*.15;
    float cityLight = vnp(vec2(bearing*21.,13.1),21.);
    float rim = exp(-abs(e+.18)*10.);
    vec3 lit = color + (blue*.33+ember*.17*cityLight)*rim;
    // Two broken mountain ridges behind the eastern roofs.
    for (int i=0; i<2; ++i) {
      float k=float(i);
      vec2 p=townArc(d, 18400. - 4800.*k);
      float b=p.x, h=0.62*vnp(vec2(b*24.,7.8+k),24.)+
        0.27*vnp(vec2(b*61.,1.+k),61.)+0.11*vnp(vec2(b*172.,k),172.);
      float ridge = mix(-2530.,-680.,h)-410.*k+35.*(brush-.5);
      float rise=1.-smoothstep(-8.,12.,p.y-ridge);
      vec3 rock = mix(uC2,blue,.35-.26*k)+ember*.09*cityLight+uC1*(.18*brush);
      lit = mix(lit,rock,rise*(.47+.25*k));
    }
    vec3 wave=riverLight(d);
    vec3 deep=ink+blue*(.12+.23*wave.z);
    // Looking down through the gaps in three streets. Curved tile lips,
    // shutters and lit paper are deliberately a different value at each distance.
    for (int j=0; j<3; ++j) {
      float k=float(j);
      float radius=j==0?10300.:(j==1?8120.:6240.);
      vec2 p=townArc(d,radius);
      float floorY=p.y;
      p=onWater(p,radius,wave);
      if (j==0) {
        // Stone embankment at the foot of the far timber houses. A loose
        // stand of trees breaks the roof line between the stations.
        float hill=vnp(vec2(p.x*44.,3.4),44.);
        float trees=vnp(vec2(p.x*301.,6.1),301.);
        float height=p.y-WATER_Y;
        float crowns=48.+104.*hill+103.*trees;
        float wood=1.-smoothstep(crowns-9.,crowns+9.,height);
        float wall=1.-smoothstep(34.,46.,height);
        vec3 bank=mix(ink,blue,.21+.22*trees+.1*hill);
        bank=mix(bank,ink+blue*.56,wall);
        bank+=blue*.46*band(height-37.,4.,6.);
        float poll=band(fract(p.x*291.)-.5,.048,.046);
        bank+=ember*poll*band(height-55.,11.,6.)*(.34+.66*hill);
        lit=mix(lit,bank,wood);
        lit=onBank(lit,deep,floorY,wave);
      }
      // One distant street, a lower terrace, then timber riverside houses.
      float count=j==0?433.:(j==1?237.:111.);
      float cell=p.x*count+0.17*k;
      vec2 seed=h22(vec2(mod(floor(cell),count),k*31.+2.));
      float x=(fract(cell)-.5)*2.;
      float ax=abs(x);
      float size=radius*TAU_TOWN/count;
      float water=j==0?-1430.:(j==1?-1040.:-852.);
      float bottom=water+size*(.1+.3*seed.y);
      float floors=j==0?floor(seed.y*4.)+3.:(j==1?floor(seed.x*2.)+2.:1.+floor(seed.x*2.));
      float span=j==2?.360:.405;
      float ledge=bottom+floors*span*size;
      // Distant ribs form an unbroken inhabited slope.
      float quarter=vnp(vec2(p.x*72.,k+2.),72.);
      if(j==0) ledge=-924.+(seed.y-.5)*(136.+149.*quarter)+417.*quarter;
      if(j==1) ledge+=119.*(quarter-.28);
      if(j==2) ledge+=116.*seed.x;
      // Stepped roofline, open along the river and denser near the stations.
      float cut=(p.y-ledge)/size;
      float aa=clamp(abs(floorY-uEye.y)/max(.011,-d.y)/(size*max(uF,260.)),.006,.084);
      float block=1.-smoothstep(.81,.92,seed.x);
      if(j==2)block*=smoothstep(.32,.53,quarter);
      if(j==1)block*=smoothstep(.15,.40,quarter);
      float lip=-.10+.123*pow(ax,3.);
      // Long gables alternate with recessed hips. A tile edge catches the moon.
      float ridge=.212-.21*min(1.,ax*(.90+.79*seed.x))+.058*pow(ax,4.);
      float roof = (1.-smoothstep(-aa,aa,cut-ridge))*smoothstep(-aa,aa,cut-lip);
      float edge = band(cut-lip,.011,aa);
      float halfWall=.84+.11*seed.y;
      float body=band(x,halfWall,aa)*(1.-smoothstep(-aa,aa,cut));
      float wall=body*(1.-roof);
      float mask=max(roof,max(edge,body))*block;
      float roofInk=.38+.12*seed.y+.18*phase+.23*ax;
      float tile=band(fract((x+.56*cut*sign(x))*13.)-.5,.18,clamp(aa*8.,.15,.42));
      vec3 face=mix(ink,blue,.14*(1.-k*.45));
      face+=blue*(.069+.075*seed.x)*step(0.,x);
      face=mix(face,blue*roofInk*(.64+.28*tile)+ink*.56,roof);
      face+=mix(uMistB,uMoonCol,.41)*(.20+.17*seed.x)*edge;
      // Each floor can be awake or asleep. The paper, lintel and fretwork
      // use one footprint in world space and antialias separately.
      float line=-cut/span;
      float level=floor(line);
      float bay=x*(j==2?4.:2.);
      float winSeed=h12(vec2(floor(bay)+8.*seed.y,level+seed.x*17.));
      float sash=band(fract(bay)-.5,.37,min(.42,aa*3.));
      float wY=fract(line)-.58;
      float paper=band(wY,.24,aa/span)*sash*wall;
      float beam=step(1.5,k)*band(wY,.022,aa/span)*.57;
      float post=step(1.5,k)*band(fract(bay)-.5,.036,aa*4.)*.78;
      float room=smoothstep(.26,.84,h12(vec2(level*.28+seed.x*8.,seed.y*3.)));
      float warm=smoothstep(.45-.14*cityLight,.81,winSeed)*(.21+.79*room);
      warm*=.67+.175*k;
      float quiet=.013+.046*cityLight;
      vec3 lamp=mix(blue*1.45,ember,smoothstep(.15,.49,room+.16*seed.y));
      face+=lamp*(paper*(quiet+warm*.98)*(1.-beam)*(1.-post)+(.22*warm+.04)*exp(-4.6*abs(wY))*wall);
      face*=1.-.45*band(wY+.44,.07,aa/span)*wall;
      if(j>0) {
        // Above a working shop, the noren splits into cloth leaves. On
        // neighbouring plots the grill is shut and a single lamp is lit.
        float openLate=smoothstep(.21,.82,seed.y);
        float sill=(p.y-ledge)/size+.498;
        float shop=band(sill-.157,.143,aa)*wall;
        float apron=band(x,.61,aa)*band(sill-.222,.076,aa)*
          band(fract(x*4.)-.5,.455,aa*3.);
        vec3 dye=mix(blue*vec3(.4,1.,1.18),vec3(.57,.108,.064),step(.53,seed.x));
        float bars=band(fract(x*9.)-.5,.11,aa*5.);
        float grill=band(x,.62,aa)*(1.-.61*bars);
        face=mix(face,ink+ember*(.11+.68*openLate)*grill,shop);
        face=mix(face,dye*(.49+.38*fract(x*4.)),apron*shop*openLate);
        float beamY=band(sill-.307,.013,aa)*wall;
        face+=mix(ember,blue,.39)*beamY*.36;
        float lanternX=(x-mix(-.69,.69,step(.5,seed.y)))*.5;
        vec2 loc=vec2(lanternX,(sill-.188)*.72);
        float lantern=(1.-smoothstep(.034-aa*.48,.034+aa*.48,length(loc)))*wall;
        float caps=band(lanternX,.022,aa*.48)*band(abs(sill-.188)-.052,.006,aa*.7);
        float tassel=band(lanternX,.004,aa*.48)*band(sill-.269,.038,aa);
        float glow=exp(-16.*length(loc))*wall;
        vec3 wick=mix(vec3(1.,.21,.05),vec3(1.,.79,.34),.62*openLate);
        face+=wick*.52*glow;
        face=mix(face,wick*(1.17-.32*abs(loc.y)*24.),lantern);
        face=mix(face,ink,max(caps,tassel)*wall);
        // Beam and eave catch the passing headlight on this bearing.
        float railX=p.x*TAU_TOWN*7690.;
        float flash=mod(railX-uT*165.+1510.,TAU_TOWN*7690./9.);
        float catchLight=exp(-.0035*abs(flash-1267.));
        face+=vec3(.95,.84,.51)*catchLight*(.46*roof+.67*edge+.21*wall);
      }
      vec3 tiles=face;
      // Far houses dissolve into smoke-blue air. No layer is tied to the display.
      face=mix(tiles,blue,.34-.149*k);
      face*=.52+.23*k+.19*quarter;
      if(j==0) {
        // Pools of light under the eaves of the far embankment.
        float quay=smoothstep(17.,95.,p.y-WATER_Y);
        face+=ember*.31*exp(-.025*abs(p.y-WATER_Y-22.))*wall;
        float lineY=p.y-WATER_Y;
        float signLamp=band(x-.63,.075,aa)*band(lineY-108.,48.,10.)*wall;
        face+=signLamp*mix(ember,vec3(.33,.74,.81),step(.62,seed.x))*.68;
        face=mix(blue*.46,face,.67+.26*quay);
        float wood=smoothstep(43.,136.,lineY);
        mask*=.68+.32*wood;
      }
      // Coarser wind on the reflected parcels is periodic across north.
      float ripple=vnp(vec2(84.*p.x, 4.*wave.z-uT*.19),84.);
      face=onBank(face,deep+blue*.07*ripple,floorY,wave);
      if(j==1) lit=tower(lit,d,ink,blue,ember,wave);
      lit=mix(lit,face,mask*.99);
      if(j==1) {
        // The viaduct and all five cars occupy the very same reflected track.
        vec2 way=townArc(d,7690.);
        float levelY=way.y;
        way=onWater(way,7690.,wave);
        float along=way.x*TAU_TOWN*7690.;
        float z=way.y+773.;
        float trainX=mod(along-uT*165.+1510.,TAU_TOWN*7690./9.);
        float car=mod(trainX,258.);
        float pane=band(mod(car,29.)-14.5,10.,3.)*band(car-129.,112.,4.);
        float train=step(trainX,1290.)*band(car-129.,125.,3.);
        float deck=band(z+39.,13.,5.);
        float rimLight=band(z+33.,3.,3.);
        float pantograph=band(z-74.,2.,3.);
        float poleLine=band(mod(along,TAU_TOWN*7690./83.)-11.,4.,5.)*band(z-19.,71.,7.);
        // Exactly 131 bays keep the viaduct continuous across the meridian.
        float bayPitch=TAU_TOWN*7690./131.;
        float post=band(mod(along,bayPitch)-.5*bayPitch,14.,4.)*step(z,-38.)*smoothstep(-480.,-386.,z);
        float steel=band(z,30.,4.)*train;
        vec3 crossing=lit;
        lit=mix(lit,ink+blue*.23,max(max(post,deck),steel));
        lit=mix(lit,ink*.88,max(poleLine,pantograph*.74));
        lit+=mix(blue,ember,.23)*rimLight*.66;
        float headlight=exp(-length(vec2(trainX-1267.,z))*.023);
        lit+=ember*(train*(.92*pane*band(z-5.,12.,3.)+.14*exp(-.026*abs(z)))+
          .14*band(z+26.,4.,3.))+vec3(.9,1.,.9)*headlight;
        float lamps=band(z-5.,12.,3.)*pane*train;
        float tail=exp(-length(vec2(trainX-25.,z+12.))*.053);
        lit+=ember*.16*train*exp(-.011*abs(z+92.))+vec3(.18,.24,.25)*lamps;
        lit+=vec3(1.,.093,.04)*tail;
        lit=onBank(lit,crossing,levelY,wave);
      }
    }
    return mix(color,lit,keep);
  }
  /* one layer of the cloud sea: long islands that follow the ring, drifting */
  vec4 layer(vec3 d, int i){
    float fi = float(i); if (d.y > -0.015) return vec4(0.);
    float t = (LY[i] - uEye.y)/d.y; if (t <= 0.) return vec4(0.);
    vec2 h = uEye.xz + d.xz*t; float r = length(h), a = atan(h.x, h.y);
    float per = 72. + 12.*fi;
    float u = (a/6.2831853 + 0.5)*per + uT*(0.010 + 0.006*fi) + fi*3.7;
    float v = r/(150. + 22.*fi) + fi*9.1;
    float ov = smoothstep(0., 0.5, uOver);   // from above the sea is calm: only its largest shapes, no grain
    float n = vnp(vec2(u, v), per)*0.64 + mix(vnp(vec2(u*2., v*2.3 + 5.), per*2.)*0.26 + vnp(vec2(u*4., v*5.1 + 2.), per*4.)*0.10, 0.19, ov);
    float cov = smoothstep(0.47, 0.70, n)*mix(0.80 + 0.20*vnp(vec2(u*0.5, v*31.), per*0.5), 1., ov);
    cov *= smoothstep(1100., 2700., r)*(1. - smoothstep(6600., 9800., r));   // the sea lies under the ring only: a dark hub, a dark beyond
    float graze = mix(smoothstep(0.205, 0.335, -d.y), (i == 0 || i == 2 || i == 4) ? 0.20 : 0., ov);   // far cloud dissolves into the glow of the horizon; from above three thin sheets are left
    float lit = pow(max(dot(normalize(d.xz), normalize(uMoon.xz)), 0.), 10.);   // the sea under the moon catches its light
    vec3 col = mix(ramp(0.25 + 0.75*fi/5.), uGlow, min(1., 0.35*cov + 0.34*lit*cov));
    col = mix(col, mix(uC3, uMistA, 0.35), 0.62*ov);   // seen from above the sheets take the sky's own blue, like water under a chart
    return vec4(col, cov*LA[i]*graze*mix(0.30, 1., exp(-t/5200.)));
  }
  void main(){
    vec2 px = vec2(vUv.x*uRes.x, (1.-vUv.y)*uRes.y);
    vec3 d = normalize(uFwd*uF + uRight*(px.x-uPP.x) + uUp*(uPP.y-px.y));
    if (uStereo > 0.) { vec2 q = vec2(px.x-uPP.x, uPP.y-px.y)/(2.*uFs); d = normalize(mix(d, normalize(uFwd*(1.-dot(q,q)) + (uRight*q.x + uUp*q.y)*2.), uStereo)); }   // the stars' eye: equal angles keep equal shapes out to the edge of a very wide view
    float e = d.y, near = (1. - smoothstep(0., 0.42, uOver))*(1. - 0.72*(1. - smoothstep(-0.55, -0.10, uFwd.y)));   // looking down, the haze thins and the sea shows its depth; rising, it is gone before the eye is high
    near *= 1. - 0.4*uZen;   // (the farthest view of the stars: the pale haze round the ring is thinner, so the rim of cloud reads as cloud and not as a lamp; 0 in every other order)
    float rim = skyRim(d,uZen);
    float hz = (1. - smoothstep(-0.369, -0.279, e))*near*rim;
    // Let the city die back into the clouds as the whole ring opens.
    float capital=(1.-smoothstep(.02,.60,max(uOver,uZen)))*(1.-.82*uDim)*
      (1.-smoothstep(-.13,.035,e))*smoothstep(-.68,-.43,e)*
      (1.-smoothstep(.05,.45,abs(uFwd.y)));
    vec3 hzc = ramp(pow(smoothstep(-0.279, -0.449, e), 0.85));
    if (uMode > 0.5) {
      float fa = (1. - smoothstep(-0.385, -0.305, e))*near*rim;
      vec3 c = hzc*fa; float al = fa;
      for (int i=3;i<6;i++){ vec4 m = layer(d, i); m.a *= rim*(1.-smoothstep(0., 0.35, uOver)); c = c*(1.-m.a) + m.rgb*m.a; al = al*(1.-m.a) + m.a; }
      o = vec4(c*(1. - 0.55*uDim), al)*(1.-.82*capital)*(1. - uZen*0.97*(1. - smoothstep(-0.38, -0.22, e))); return;   // (uZen: in the farthest view of the stars the near haze, too, is only a rim round the horizon)
    }
    float s = e + 0.020*(vn3(d*2.3 + 3.7) - .5);
    vec3 c = mix(uC1, uC0, smoothstep(0.10, 0.34, s));
    c = mix(uC2, c, smoothstep(-0.10, 0.12, s));
    c = mix(uC3, c, smoothstep(-0.32, -0.06, s));
    c = mix(c, uC0*0.72, smoothstep(0.50, 0.98, s));
    float grain = vn3(d*170.);
    vec3 eye = vec3(uEye.x,uEye.y-uBanks.x,uEye.z)*uBanks.y;
    float openSky = shellWeight(dot(eye,eye),uBanks.y,uStereo,uOver);
    vec3 front = skyShell(eye*openSky,d);
    vec3 back = skyShell(eye*(.43*openSky),d);
    // One canopy at 1x, a deeper wash at 2.33x and the fixed star field.
    vec3 q = vec3(back.x,back.y*1.5,back.z)*1.6 + vec3(uT*0.0011, 0., 0.);
    float w = fbm3(q*1.1 + vec3(0., uT*0.003, 0.));
    vec3 paper = mix(q,vec3(front.x,front.y*1.5,front.z)*1.6,openSky);
    float cl = fbm3(paper*1.75 + 1.7*vec3(w, -w, w*0.6));
    float rd = riverD(d), river = riverW(rd, 0.145, 0.105);
    float up = 1. - 0.75*(1.-smoothstep(-0.31,-0.185,e));
    float flow = smoothstep(-0.20, 0.06, e)*riverCalm(d);
    float behind = 1.-.68*openSky;
    c += uC3*(.74*smoothstep(.38,.86,cl)*river*behind + .22*smoothstep(.52,.92,cl))*up
       + uMistA*.07*river*smoothstep(.3,.8,w)*up*behind;
    c *= 1. - .34*(1.-smoothstep(.22,.56,cl))*(1.-river)*smoothstep(-.37,.13,e);
    // Preserve a deep unprinted centre for whichever character the learner
    // follows. At the zenith keep the plane of actual figures clear instead.
    float focus = length(d-uFwd)*mix(uF,uFs,uStereo)/uRes.y;
    float writing = mix(.22+.78*smoothstep(.052,.30,focus),
                        .19+.81*smoothstep(.035,.23,abs(e)),uZen);
    float above = mix(smoothstep(-.16,.12,e),smoothstep(-.43,-.20,e),uZen);
    float light = writing*above*(1.-.48*uDim);
    float field = (1.-smoothstep(.005,.021,fwidth(front.y)));
    float grainLife = mix(.52,grain,field);
    vec3 vapour = mix(uC3,mix(uMistA,uRiver.rgb,.52),.56);
    vec3 shell = mix(uGlow,uMistM,.58);
    vec3 old = c;
    if (openSky > 0.) {
      // A tilted, broken sweep. The current turns into the distance, but
      // its density at the equator follows the real family distribution.
      float twist = -3.32*back.y;
      vec2 plane = turnSum(back.xz,vec2(sin(twist),cos(twist)));
      float rich = smoothstep(.69,1.29,familyFlow(plane));
      float lean = dot(plane,vec2(-.81,.59));
      float elbow = 2.*plane.x*plane.y;
      float range = back.y-.175+.096*lean+.145*elbow+.092*(w-.5);
      float shoulder = riverW(range,.098,.165);
      float spine = riverW(range-.055-.078*(cl-.5),.046,.018);
      float ridge = .6*rich+.4*smoothstep(.29,.72,cl);
      float bow = front.y-mix(uBanks.z,uBanks.w,.48)+.124*(cl-.5);
      float breach = riverW(bow,.017,.036);
      float sail = riverW(bow-.044,.023,.018);
      float pearl = (.42+.58*grainLife)*(.34+.66*field);
      vec3 farGas = mix(vapour,uMistA,.51*w);
      vec3 nearGas = mix(uC3,uRiver.rgb,.34+.32*uRiver.w);
      c += (farGas*(.086+.34*ridge)*shoulder + shell*.20*spine*pearl)*light;
      c *= 1.-(.32+.39*rich)*light*breach;
      c += nearGas*(.12+.31*ridge)*sail*light*pearl;
      // Beyond the figures the same shear reappears in the sea. The
      // negative channel runs through it rather than becoming a full ring.
      float outside = back.y+.265-.142*elbow+.09*lean+.12*(w-.5);
      float lip = riverW(outside,.046,.102);
      c += mix(shell,nearGas,.49)*lip*light*uZen*(.056+.31*ridge)*(.45+.55*pearl);
    }
    vec3 newSky = c;
    if (openSky < 1.) {
      c = old;
      // Retain the printed river for the other orders and data without tagged banks.
      float braid = 0.042*sin(dot(d, vec3(5.3,1.7,-4.1)) + 2.2*w), fork = 0.034*smoothstep(-0.3, 0.8, sin(dot(d, vec3(-3.1,2.2,4.7)) + 0.8));
      float strand = 0.60*riverW(rd - braid, 0.050, 0.034) + 0.55*riverW(rd + 0.8*braid - 0.010, 0.030, 0.046);
      float ln = rd + 0.10*(cl - 0.5) + 0.05*(w - 0.5), lane = max(riverW(ln - fork, 0.015, 0.015), 0.8*riverW(ln + 0.7*fork, 0.015, 0.012))*river;
      float hair = 0.5 + 0.5*sin(rd*290. + 11.*cl)*sin(rd*177. - 8.*w + dot(d, vec3(9.,4.,-7.)));
      vec3 gas = mix(mix(vec3(0.07,0.20,0.56), vec3(0.10,0.52,0.60), smoothstep(0.35, 0.65, w)), uC3, 0.35);
      c += (gas*0.30*river*(0.35 + 0.90*smoothstep(0.30, 0.70, cl)) + mix(uRiver.rgb, uMistA, 0.30)*0.32*strand*(0.45 + 0.55*hair)*(0.60 + 0.60*grain))*flow;
      c *= 1. - 0.60*lane*(0.70 + 0.30*hair)*flow;
      c += mix(uGlow, vec3(0.88,0.92,1.), 0.5)*0.26*riverW(rd - 0.078 - 0.10*(w - 0.5), 0.011, 0.006)*smoothstep(0.25, 0.85, grain)*(0.75 + 0.50*uRiver.w)*flow;
      c = mix(c,newSky,openSky);
    }
    /* light and mist carry the families (the radical order only; all strengths are zero otherwise): each family's pool of light is the sky's own lighter blue,
       grained by the same cloud as the river of heaven, and the radical of the nearest families is written in it, soft-edged: cloud, never a sign */
    float fam = 0., gly = 0.;
    for (int i=0;i<16;i++){ if (uPk[i] > 0.) { vec2 q = (px - uPl[i].xy)/uPl[i].zw; fam += uPk[i]*exp(-1.5*dot(q, q)); } }
    for (int i=0;i<4;i++){ if (uGl[i].w > 0.) { vec2 q = (px - uGl[i].xy)/uGl[i].z; vec2 aq = abs(q); if (aq.x < 0.5 && aq.y < 0.5) gly += uGl[i].w*smoothstep(0.5, 0.36, max(aq.x, aq.y))*textureLod(uRad, uGc[i].xy + (q + 0.5)*uGc[i].z, uGc[i].w).r; } }
    c += ((uC3*0.62 + uMistA*0.07)*fam*(0.56 + 0.44*smoothstep(0.30, 0.80, cl)) + mix(uC3*1.35, uMistA, 0.30)*gly*(0.62 + 0.38*smoothstep(0.25, 0.75, w)))*up;
    float st = vn3(vec3(d.x*3.5, e*130., d.z*3.5)) - .5;
    c *= 1. + 0.085*st*smoothstep(-0.26, 0.26, e);
    /* the moon: its light is a graded halo printed into the sky (the disc itself is cut at full resolution, with the stars) */
    float md = length(d - uMoon);
    float mo = max(md - uMoonR, 0.)/uMoonR;
    c += (uMoonCol*0.26*exp(-pow(mo/0.85, 1.25)) + mix(uMoonCol, uC3*1.35, 0.78)*(0.17*exp(-pow(mo/3.1, 1.15)) + 0.045*exp(-md*md/0.22)))*up*(1.-uOver);   // bokashi: cream close to the disc, then the sky's own lighter blue
    c = mix(c, max(c*0.42, uC2*0.44*smoothstep(0.10, 0.55, e)), uDim*smoothstep(-0.32, -0.117, e));   // high up, where the sky is darkest, an open pattern keeps the look's own blue under it
    c += uGlow*0.10*smoothstep(-0.13, -0.30, e)*(1.-hz);
    float ovz = max(uOver, uZen);   // (uZen: the farthest view of the stars, straight up; there too the sea is only a rim round the horizon. 0 in every other order)
    c = mix(c, mix(uC1, uC0, 0.35 + 0.35*ovz), smoothstep(mix(-0.40, -0.16, ovz), mix(-0.92, -0.50, ovz), e)*mix(0.55, 0.97, ovz));   // under the ring the deep sky goes on
    for (int i=0;i<3;i++){ vec4 m = layer(d, i); c = mix(c, m.rgb, m.a*rim*(1.-0.5*uDim)); }
    c = mix(c, hzc, hz);
    for (int i=3;i<6;i++){ vec4 m = layer(d, i); c = mix(c, m.rgb, m.a*rim); }
    c *= 1. - 0.55*uDim*smoothstep(-0.06, -0.26, e);   // while a word is open the sea steps back with the sky
    if (uZen > 0.) c = mix(c, mix(mix(uC2, uC1, 0.35), uC0, smoothstep(-0.24, -0.92, e))*(1. + 0.10*(cl - 0.5)), uZen*0.96*smoothstep(-0.22, -0.38, e));   // the farthest view of the stars: the sea of clouds is a narrow rim round the horizon; beyond it the sky's own indigo goes on, deepening outward
    vec3 quarter=townBelow(c,d,capital,grain);
    // Preserve the penumbra under the reading plane, even at the water line.
    float page=mix(1.,.46,smoothstep(-.245,-.102,e));
    c=mix(c,quarter,page);
    o = vec4(c, 1.);
  }`;

  /* Full resolution: the half-resolution sky, then stars as spatter of white pigment, fixed on the dome
   * (cube-face cells, so no seam and no pinched pole; each star is round and the same size everywhere). */
  const FS_COMP = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 o;
  uniform sampler2D uSky; uniform vec2 uRes, uPP; uniform float uT, uF, uDim, uDpr, uOver, uStereo, uFs, uStarK, uMoonH, uZen; uniform vec3 uStar, uFwd, uRight, uUp, uMoon, uMoonCol, uBand; uniform float uMoonR; uniform vec2 uTilt; uniform float uN[6];
  float gF;   // the focal length in force (uF; in the order of the stars uFs)
  ${NOISE}
  ${RIVER}
  vec3 faceDir(int f, vec2 uv){ return f==0 ? vec3(1., uv.y, -uv.x) : f==1 ? vec3(-1., uv.y, uv.x) : f==2 ? vec3(uv.x, 1., -uv.y) : f==3 ? vec3(uv.x, -1., uv.y) : f==4 ? vec3(uv.x, uv.y, 1.) : vec3(-uv.x, uv.y, -1.); }
  float stars(vec3 d, float N, float seed, float dens, float t){
    vec3 a = abs(d); int f; vec2 uv;
    if (a.x >= a.y && a.x >= a.z) { f = d.x > 0. ? 0 : 1; uv = (d.x > 0. ? vec2(-d.z, d.y) : vec2(d.z, d.y))/a.x; }
    else if (a.y >= a.z) { f = d.y > 0. ? 2 : 3; uv = (d.y > 0. ? vec2(d.x, -d.z) : vec2(d.x, d.z))/a.y; }
    else { f = d.z > 0. ? 4 : 5; uv = (d.z > 0. ? vec2(d.x, d.y) : vec2(-d.x, d.y))/a.z; }
    vec2 g = min(floor((uv*0.5+0.5)*N), N-1.), sd = g + float(f)*131.7 + seed;
    float has = step(1.-dens, h12(sd*1.7+3.1));
    vec2 c = (g + 0.18 + 0.64*h22(sd))/N*2.-1.;
    vec3 s = normalize(faceDir(f, c));
    float big = pow(h12(sd+9.2), 7.), r = mix(0.60, 2.5, big)*uDpr;
    float dist = length(d - s)*gF;
    float tw = 0.72 + 0.28*sin(t*(0.25+h12(sd+5.)*0.8) + 6.283*h12(sd+7.) + dot(uTilt, g)*0.9);
    return has*smoothstep(r, r*0.30, dist)*tw*(0.30+0.70*h12(sd+11.));
  }
  void main(){
    vec3 c = texture(uSky, vUv).rgb;
    vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    vec3 d = normalize(uFwd*uF + uRight*(px.x-uPP.x) + uUp*(uPP.y-px.y)); gF = uF;
    if (uStereo > 0.) { vec2 q = vec2(px.x-uPP.x, uPP.y-px.y)/(2.*uFs); d = normalize(mix(d, normalize(uFwd*(1.-dot(q,q)) + (uRight*q.x + uUp*q.y)*2.), uStereo)); gF = mix(uF, uFs*2./(1. + max(dot(d, uFwd), -0.6)), uStereo); }   // (the wide eye magnifies toward its edge: the measure of a pixel is taken where the star is, so a star is round and small out to the rim and never a flake)
    float e = d.y, arm = riverW(riverD(d), 0.085, 0.060)*smoothstep(-0.16, 0.06, e)*riverCalm(d);
    float fade = max(1. - smoothstep(-0.207, -0.294, e), 0.5*uZen*smoothstep(-0.25, -0.42, e));   // (uZen: in the farthest view of the stars the night, with its dust of stars, goes on beyond the rim of cloud)
    float s = stars(d, uN[0], 1., 0.55, uT)*0.50 + stars(d, uN[1], 2., 0.58, uT)*0.82 + stars(d, uN[2], 3., 0.66, uT)*1.15;
    /* in the river: a dense arm of pearl, touched by the realm's pigment, and a few flecks of amber */
    vec3 rs = (mix(uStar, mix(vec3(0.93,0.95,1.), uRiver.rgb, 0.25), 0.55)*(stars(d, uN[3], 4., 0.70, uT)*0.52 + stars(d, uN[5], 6., 0.5, uT)*0.34) + vec3(1.,0.70,0.32)*stars(d, uN[4], 5., 0.16, uT)*1.05)*arm;
    /* the moon: a disc of the paper's own light, cut clean like a block, with faint seas and a strip of mist across it */
    float md = length(d - uMoon), aa = 1.5/gF, disc = (1. - smoothstep(uMoonR - aa, uMoonR + aa, md))*(1.-uOver);
    c += (uStar*s*(uStarK + 0.7*uZen*smoothstep(0.24, 0.50, e)) + rs*mix(uStarK, 1., 0.5))*fade*(1.-0.55*uDim)*(1.-disc);   // (uStarK: 1; in the order of the stars the spatter steps back, because there the stars are the kanji. uZen: in their farthest view the zenith, inside the ring of constellations, keeps the sky's own stars: it is the deep sky, not a hole)
    if (disc > 0.) {
      vec3 mr = normalize(cross(vec3(0.,1.,0.), uMoon)), mu = cross(uMoon, mr);
      vec2 ml = vec2(dot(d, mr), dot(d, mu))/uMoonR;
      vec3 mc = uMoonCol*(0.905 + 0.095*smoothstep(0.30, 0.70, fbm(ml*1.7 + 4.3)));
      mc *= 1. - 0.09*smoothstep(0.45, 1.05, length(ml - vec2(-0.30, 0.26)));
      /* two long strips of mist lie across the lower half of the disc, flat and soft-edged, as mist is cut in a print; they drift */
      float wob = 0.05*sin(ml.x*3.1 + uT*0.05) + 0.10*(vn(vec2(ml.x*2.3 + uT*0.011, 3.7)) - .5);
      float b1 = (1. - smoothstep(0.055, 0.135, abs(ml.y + 0.20 - wob)))*smoothstep(-1.15, -0.55, ml.x - 0.5*vn(vec2(uT*0.008, 1.3)))*(1. - smoothstep(0.30, 0.95, ml.x));
      float b2 = (1. - smoothstep(0.035, 0.105, abs(ml.y + 0.47 + wob*0.7)))*smoothstep(-0.45, 0.10, ml.x)*(1. - smoothstep(0.75, 1.20, ml.x + 0.3*vn(vec2(uT*0.006, 8.1))));
      float strip = max(b1, b2);
      c = mix(c, mix(mc, uBand, 0.80*strip), disc*(1. - 0.93*uDim)*(1. - 0.8*uMoonH));   // while a word is open the moon steps back: one thing at a time (uMoonH: so it does, in the order of the stars, while a family stands in front of it; 0 in every other order)
    }
    o = vec4(c, 1.);
  }`;

  /* A textured rectangle laid over the frame (front mist: premultiplied alpha; paper: multiply). */
  const FS_TEX = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uScale; uniform float uVig;
  void main(){ vec4 t = texture(uTex, vUv*uScale);
    if (uVig > 0.) { vec2 d = vUv-0.5; float v = 1. - uVig*smoothstep(0.35, 0.95, length(d*vec2(1.05,1.25)))*smoothstep(0.10, 0.50, vUv.y); o = vec4(vec3((0.925+0.15*t.r)*v), 1.); }
    else o = t; }`;

  /* Words: one rectangle per label; text coverage lives in the red channel, the marked character in green. */
  const VS_LAB = `#version 300 es
  in vec2 aQ; in vec4 aRect; in vec4 aUv; in vec4 aCol; in vec4 aMark; in vec4 aMisc;
  uniform vec2 uRes; out vec2 vUv; out vec4 vCol; out vec4 vMark; out vec4 vMisc; out vec4 vBox;
  void main(){ vec2 p = aRect.xy + (aQ-0.5)*aRect.zw; vUv = mix(aUv.xy, aUv.zw, aQ); vCol = aCol; vMark = aMark; vMisc = aMisc; vBox = aUv;
    gl_Position = vec4(p.x/uRes.x*2.-1., 1.-p.y/uRes.y*2., 0., 1.); }`;
  const FS_LAB = `#version 300 es
  precision highp float;
  in vec2 vUv; in vec4 vCol; in vec4 vMark; in vec4 vMisc; in vec4 vBox; out vec4 o;
  uniform sampler2D uBase, uNearA, uNearB, uGhost, uStarT, uSkyT;   // (uSkyT: the printed sky of this frame, for the margin of sky round what is written among the stars)
  uniform vec3 uMoon, uInk, uFwd, uRight, uUp; uniform vec2 uPP; uniform float uMoonR, uF, uResH, uMoonOn, uStereo, uFs;
  uniform vec4 uBx[6]; uniform float uBr[6]; uniform float uBk[6]; uniform vec2 uEdgeM; uniform float uResW;
  vec2 samp(vec2 uv, float lod){
    if (vMisc.y > 4.5) return vec2(textureLod(uStarT, uv, lod).r, 0.);   // the sheet of every kanji, for the order of the stars
    if (vMisc.y < 0.5) return vec2(textureLod(uBase, uv, lod).r, 0.);
    if (vMisc.y < 1.5) return textureLod(uNearA, uv, lod).rg;
    if (vMisc.y < 2.5) return textureLod(uNearB, uv, lod).rg;
    return vec2(textureLod(uGhost, uv, lod).r, 0.);
  }
  void main(){
    vec2 fp = vec2(gl_FragCoord.x, uResH - gl_FragCoord.y);
    vec3 dd = normalize(uFwd*uF + uRight*(fp.x - uPP.x) + uUp*(uPP.y - fp.y));
    if (uStereo > 0.) { vec2 sq = vec2(fp.x - uPP.x, uPP.y - fp.y)/(2.*uFs); dd = normalize(mix(dd, normalize(uFwd*(1.-dot(sq,sq)) + (uRight*sq.x + uUp*sq.y)*2.), uStereo)); }
    float onMoon = (1. - smoothstep(uMoonR - 2./uF, uMoonR + 2./uF, length(dd - uMoon)))*uMoonOn;   // over the moon, light writing turns to ink and dark shade steps aside
    float isLight = step(0.30, dot(vCol.rgb, vec3(0.299, 0.587, 0.114)));
    float msk = smoothstep(0., uEdgeM.x, fp.x)*smoothstep(0., uEdgeM.y, uResW - fp.x);   // the soft margins of the view and the room round each button: writing slides under them letter by letter, a whole word never turns grey
    for (int i = 0; i < 6; i++) { if (uBr[i] > 0.) { vec2 q = abs(fp - uBx[i].xy) - uBx[i].zw; msk *= mix(1., smoothstep(0., uBr[i], length(max(q, 0.)) + min(max(q.x, q.y), 0.)), uBk[i]); } }
    vec3 colr = mix(vCol.rgb, uInk, onMoon*isLight); float keep = 1. - onMoon*(1. - isLight);
    if (vMisc.y > 3.5 && vMisc.y < 4.5) { float q = length(vUv - 0.5)*2.; float a = ((1. - smoothstep(0.16, 0.46, q)) + 0.38*pow(1. - min(q, 1.), 2.2))*vCol.a*keep; a = min(a, 1.)*msk; o = vec4(colr*a, a); return; }
    /* (star6) a ground of ink under lit writing (kind 6, see inkUnder in sky-world.js): where the printed sky of this frame is lighter than the writing on it can bear (vMark.x, as a
       luminance), the sky's own ink is laid over it by exactly the amount that takes it down to that; where the sky is dark enough, nothing. Flat under the writing, soft toward its edges
       (vMark.y, vMark.z: how much of each half is edge); it steps aside on the moon as every shade does. */
    if (vMisc.y > 5.5) { vec2 q = abs(vUv - 0.5)*2.; float m = (1. - smoothstep(1. - vMark.y, 1., q.x))*(1. - smoothstep(1. - vMark.z, 1., q.y));
      vec3 sk = texture(uSkyT, vec2(gl_FragCoord.x/uResW, gl_FragCoord.y/uResH)).rgb; float L = dot(pow(sk, vec3(2.2)), vec3(0.2126, 0.7152, 0.0722));
      float A = clamp(1. - pow(vMark.x/max(L, 0.0005), 0.4545), 0., 0.75)*m*vCol.a*msk*(1. - onMoon); o = vec4(vCol.rgb*A, A); return; }
    float lod = max(vMisc.x, 0.);
    vec2 px = vMisc.zw*exp2(lod);
    vec2 lo = min(vBox.xy, vBox.zw) + px*0.5, hi = max(vBox.xy, vBox.zw) - px*0.5;
    vec2 uv = clamp(vUv, lo, hi);
    vec2 s = samp(uv, lod);
    if (lod > 0.8) { vec2 r = px*0.9; s = s*0.36 + 0.16*(samp(clamp(uv+r, lo, hi), lod) + samp(clamp(uv-r, lo, hi), lod) + samp(clamp(uv+vec2(r.x,-r.y), lo, hi), lod) + samp(clamp(uv+vec2(-r.x,r.y), lo, hi), lod)); }
    /* a margin of sky (the order of the stars only; vMark.a is -1 for it and never negative otherwise): the glyph, widened by a few px, painted in the sky's own colour at this place.
       It lies over the lines and under the writing, so a line that meets a character passes behind it */
    if (vMark.a < -0.5) { vec2 bq = abs((vUv - vBox.xy)/(vBox.zw - vBox.xy) - 0.5) - vMark.xy;   // (vMark.xy: half the glyph's own box, as a part of the rectangle)
      float kc = max(smoothstep(0.03, 0.20, max(s.r, s.g)), step(0.001, vMark.x)*(1. - smoothstep(-0.035, 0.035, max(bq.x, bq.y))))*vCol.a*msk; o = vec4(texture(uSkyT, vec2(gl_FragCoord.x/uResW, gl_FragCoord.y/uResH)).rgb*kc, kc); return; }
    float a = s.r*vCol.a*keep, m = s.g*vMark.a;
    o = vec4(colr*a*(1.-m) + mix(vMark.rgb, uInk, onMoon)*m, a + m - a*m)*msk;
  }`;

  /* Threads: screen-space ribbons with soft edges; aT runs 0..1 along the line, uniform-free so one draw call. */
  /* (2026-11-24) A ribbon whose aP.w is above zero is a stroke of the brush: the radical of the family that leads, written across the sky in the figure's own pigment. Its edge is firm,
   * the pigment lies a little heavier along its rims, and toward the end of the stroke the hairs of the brush part and the sky shows between them. For such a ribbon aTp.x runs 0..1
   * along the whole stroke; the whole part of aP.w is the stroke's own number (no two strokes carry the same hairs) and its fraction is half the ribbon's width in device px over 64,
   * so the edge keeps one softness whatever the width. A ribbon with aP.w = 0 is a thread, as before. */
  const VS_LINE = `#version 300 es
  in vec4 aP; in vec4 aCol; in vec2 aTp; uniform vec2 uRes; out vec4 vCol; out vec3 vS; out float vB;
  void main(){ vCol = aCol; vS = vec3(aP.z, aTp); vB = aP.w; gl_Position = vec4(aP.x/uRes.x*2.-1., 1.-aP.y/uRes.y*2., 0., 1.); }`;
  const FS_LINE = `#version 300 es
  precision highp float; in vec4 vCol; in vec3 vS; in float vB; out vec4 o;
  float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
  void main(){
    if (vB < -2.5) { vec2 p = vec2(2.*vS.y - 1., vS.x); float r = 0.13; vec2 q = abs(p) - (1. - r); float dist = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r, aa = max(fwidth(dist), 1e-4);   // (27 Nov) a seal: the impression of a square stamp, its corners a little round, its edge clean, the ink a little uneven as pressed ink is. aP.w below -2.5 asks for it; the ribbon is as long as it is wide
      float n = 0.65*vn(p*2.3 + 7.3) + 0.35*vn(p*5.1 + 1.9), worn = smoothstep(-0.10, 0., dist)*smoothstep(0.58, 0.9, vn(p*4.6 + 4.1));
      if (vS.z < 0.5) { float sh = vCol.a*(1. - smoothstep(-0.42, 0.34, dist)); o = vec4(vCol.rgb*sh, sh); return; }   // (its shade on the sky: the same square with no edge; a ribbon whose progress is under a half asks for it)
      float a = vCol.a*(1. - smoothstep(-aa, aa, dist))*(0.95 + 0.05*n)*(1. - 0.2*worn); o = vec4(vCol.rgb*(0.95 + 0.08*n)*a, a); return; }
    if (vB > 0.5) { float seed = floor(vB), halfW = max(1.5, fract(vB)*64.), x = vS.x, s = vS.y, ax = abs(x);
      float edge = 1. - smoothstep(1. - 1.6/halfW, 1., ax);                                      // a firm edge: about a px and a half of softness whatever the width
      float hairs = 0.62*vn(vec2(x*4.2 + seed*7.31, s*2.6 + seed)) + 0.38*vn(vec2(x*11.0 + seed*3.17, s*7.0));   // streaks that run the length of the stroke
      float dry = smoothstep(0.50, 1.0, s)*0.92 + 0.05;                                         // the brush runs dry toward the end of its stroke
      float body = 1. - dry*smoothstep(0.42, 0.70, hairs);
      float rim = smoothstep(0.45, 0.92, ax);                                                   // pigment gathers along the rims
      vec3 c = vCol.rgb*(0.93 + 0.15*rim)*(0.90 + 0.20*hairs);
      float a = vCol.a*edge*body*(0.90 + 0.10*rim); o = vec4(c*a, a); return; }
    float e = 1. - smoothstep(0.45, 1., abs(vS.x)); float tip = 1. - smoothstep(vS.z-0.06, vS.z, vS.y); float a = vCol.a*e*tip; o = vec4(vCol.rgb*a, a); }`;

  /* The dust of the stars' order: every word that is not written is one round soft point of light, and all of them are
   * one draw. aP = centre (device px), diameter (device px), glint (0, or how strongly a fine four-rayed glint is laid over it: his own words). */
  const VS_PT = `#version 300 es
  in vec4 aP; in vec4 aCol; uniform vec2 uRes; out vec4 vCol; out float vG;
  void main(){ vCol = aCol; vG = aP.w; gl_Position = vec4(aP.x/uRes.x*2.-1., 1.-aP.y/uRes.y*2., 0., 1.); gl_PointSize = aP.z; }`;
  const FS_PT = `#version 300 es
  precision highp float; in vec4 vCol; in float vG; out vec4 o;
  void main(){ vec2 c = (gl_PointCoord - 0.5)*2.; float q = length(c);
    float a = (1. - smoothstep(0.16, 0.46, q)) + 0.38*pow(1. - min(q, 1.), 2.2);
    if (vG > 0.) { a *= 1. - smoothstep(0.10, 0.30, q) + 0.25*(1. - smoothstep(0.2, 0.6, q)); vec2 b = abs(c); float ray = max((1. - smoothstep(0., 0.085, b.y))*pow(1. - min(b.x, 1.), 2.4), (1. - smoothstep(0., 0.085, b.x))*pow(1. - min(b.y, 1.), 2.4)); a = max(a, ray*vG); }
    if (vG < 0.) a = exp(-5.*q*q);   // (a wide soft glow: the milk of the river of kana)
    a = min(a, 1.)*vCol.a*(1. - smoothstep(0.92, 1., q)); o = vec4(vCol.rgb*a, a); }`;

  function program(gl, vs, fs) {
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('sky shader: ' + gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('sky program: ' + gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i += 1) { const info = gl.getActiveUniform(p, i); u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, info.name); }
    return { p, u };
  }

  /* ------------------------------------------------------------------ mount */
  function mount(host, opt) {
    opt = opt || {};
    const root = host.attachShadow ? (host.shadowRoot || host.attachShadow({ mode: 'open' })) : host;
    root.innerHTML = '';
    const style = document.createElement('style'); style.textContent = SKY_CSS + (window.BunkiSky._css || ''); root.appendChild(style);
    const wrap = document.createElement('div'); wrap.className = 'sky'; root.appendChild(wrap);
    const canvas = document.createElement('canvas'); canvas.className = 'gl unborn'; wrap.appendChild(canvas);
    const ui = document.createElement('div'); ui.className = 'ui'; wrap.appendChild(ui);
    // failIfMajorPerformanceCaveat: where the browser can only draw in software (no graphics card), no context is given,
    // so the old first screen stays instead of a sky at one frame a second
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
    if (!gl) { root.innerHTML = ''; if (opt.onFail) setTimeout(() => opt.onFail(new Error('no webgl2')), 0); return { destroy() { root.innerHTML = ''; }, ok: false }; }

    const S = {
      look: LOOKS[opt.look] ? opt.look : 'hokusai', pal: null,
      W: 0, H: 0, dpr: 1, F: 1000, px: 0, py: 0, hor: 0.835, view: null, foot: 0, sized: false,   // (sized: the view has been measured from a box that is laid out; see resize)
     
      t: 0, last: 0, frame: 0, running: true, reduced: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      cam: { x: 0, xTotal: 0, y: 0, z: 0 }, camTo: { x: 0, y: 0, z: 0 }, sx: { x: 0, v: 0 }, sy: { x: 0, v: 0 }, sz: { x: 0, v: 0 },
      par: { x: 0, y: 0 }, parS: { x: { x: 0, v: 0 }, y: { x: 0, v: 0 } }, panV: { x: 0, y: 0 },
      drift: 5.4, driftK: { x: 1, v: 0 }, dim: { x: 0, v: 0 },
      stereo: 0, Fz: 1000, starK: 1,   // the order of the stars: how far its wide-angle eye is in force (0..1), that eye's focal length, and how bright the spatter of unnamed stars stays
      pools: new Float32Array(64), poolK: new Float32Array(16), glyphs: new Float32Array(16), glyphC: new Float32Array(16), radTex: null,   // the light of the radical families (filled by the world each frame; all zero in the other orders)
      river: new Float32Array(RIVER_REST),   // the pigment of the river of heaven as it is now, on its way to the realm in view
      pointer: { x: -1, y: -1, down: false, moved: 0, id: -1, sx: 0, sy: 0, lx: 0, ly: 0, lt: 0, inside: false },
    };
    /* (star6) The foot of the sky is the paper the app's own bar is made of. It used to be read once, at the moment the look was set: when the page loads, that is before the app's later
     * style sheets have given the bar its colour, and the sky kept the earlier one for good (藍: #faf6ea under a bar of #f7ebd6). It is read again twice a second (see step), so the two can
     * never stay apart. Where the bar has no paper of its own (殻), the look's own row stands. */
    const paperNow = () => { if (!opt.paper || !S.pal) return; const pc = opt.paper() || S.pal.mistB0, m = S.pal.mistB; if (pc && (pc[0] !== m[0] || pc[1] !== m[1] || pc[2] !== m[2])) S.pal.mistB = pc; };
    const setLook = (name) => { S.look = LOOKS[name] ? name : 'hokusai'; const L = LOOKS[S.look]; S.pal = { c: L.c.map(hex), mistA: hex(L.mistA), mistM: hex(L.mistM), mistB: hex(L.mistB), glow: hex(L.glow), star: hex(L.star), text: hex(L.text), textFar: hex(L.textFar), mark: hex(L.mark), warm: hex(L.warm || L.mark), cord: hex(L.cord), line: hex(L.line), ghost: hex(L.ghost), ink: hex(L.ink), paper: hex(L.paper), moon: hex(L.moon || L.glow) }; { const k = S.pal.ink; S.pal.moonInk = 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2] > 0.5 ? S.pal.c[1] : k; }   // what is written across the moon must be dark: a look whose ink is light (dark paper) writes there in its deep sky
      { const say = LINE_SAY[S.look] || {}; S.say = { cord: say.cord || ['red', '赤'], mark: say.mark || ['gold', '金'] }; }
      wrap.dataset.look = S.look; S.pal.mistB0 = S.pal.mistB; paperNow();
      for (const k of ['text', 'textFar', 'mark', 'cord', 'line', 'ink', 'paper', 'glow']) wrap.style.setProperty('--sky-' + k, L[k]); wrap.style.setProperty('--sky-deep', L.c[1]); wrap.style.setProperty('--sky-mid', L.c[2]); };
    setLook(S.look);

    /* programs and static geometry */
    const P = { sky: program(gl, VS_FULL, FS_SKY), comp: program(gl, VS_FULL, FS_COMP), tex: program(gl, VS_FULL, FS_TEX), lab: program(gl, VS_LAB, FS_LAB), line: program(gl, VS_LINE, FS_LINE), pt: program(gl, VS_PT, FS_PT) };
    const vaoFull = gl.createVertexArray(); gl.bindVertexArray(vaoFull);
    const bFull = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bFull); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    for (const pr of [P.sky, P.comp, P.tex]) { const loc = gl.getAttribLocation(pr.p, 'aP'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0); }
    gl.bindVertexArray(null);

    const mkTex = (w, h, internal, format, type, filter, wrapMode) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapMode || gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapMode || gl.CLAMP_TO_EDGE); return t; };
    const fbo = { sky: null, mist: null, tSky: null, tMist: null, w: 0, h: 0 };
    const tNone = mkTex(1, 1, gl.R8, gl.RED, gl.UNSIGNED_BYTE, gl.LINEAR), NOGLYPH = new Float32Array(16);   // what the sky reads until the sheet of radicals exists
    function sizeTargets(w, h) {
      if (fbo.w === w && fbo.h === h) return; fbo.w = w; fbo.h = h;
      for (const k of ['tSky', 'tMist']) if (fbo[k]) gl.deleteTexture(fbo[k]);
      for (const k of ['sky', 'mist']) if (fbo[k]) gl.deleteFramebuffer(fbo[k]);
      fbo.tSky = mkTex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); fbo.tMist = mkTex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); S.skyTex = fbo.tSky;
      fbo.sky = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.sky); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fbo.tSky, 0);
      fbo.mist = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.mist); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fbo.tMist, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    /* paper: a seamless tile of fibre, multiplied over the finished frame so sky, words and mist share one sheet */
    const tPaper = (() => {
      const n = 512, c = document.createElement('canvas'); c.width = n; c.height = n; const x = c.getContext('2d'); const rnd = mulberry(20261111);
      x.fillStyle = '#808080'; x.fillRect(0, 0, n, n);
      const img = x.getImageData(0, 0, n, n); for (let i = 0; i < img.data.length; i += 4) { const v = 128 + (rnd() - 0.5) * 34; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; } x.putImageData(img, 0, 0);
      x.lineCap = 'round';
      for (let i = 0; i < 1500; i += 1) { const px = rnd() * n, py = rnd() * n, a = (rnd() - 0.5) * 0.9 + (rnd() < 0.2 ? 1.5 : 0), len = 8 + rnd() * rnd() * 70, light = rnd() < 0.62; x.strokeStyle = light ? 'rgba(255,255,255,' + (0.05 + rnd() * 0.12) + ')' : 'rgba(0,0,0,' + (0.04 + rnd() * 0.08) + ')'; x.lineWidth = 0.5 + rnd() * 0.9;
        for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.quadraticCurveTo(px + ox + Math.cos(a) * len * 0.5 + (rnd() - 0.5) * 6, py + oy + Math.sin(a) * len * 0.5 + (rnd() - 0.5) * 6, px + ox + Math.cos(a) * len, py + oy + Math.sin(a) * len); x.stroke(); } }
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); return t;
    })();

    /* The measure of the view. A box that has not been laid out has no size: a tab that loads in the background gets no frame, and the app shows its first
     * screen in a frame, so the sky is mounted into a layer that is still switched off (0 by 0). Such a box is never measured (star6: it used to be taken
     * as 1 by 1, and the eye's resting place, worked out from that, was never worked out again: the whole dome was drawn inside a few pixels in the middle
     * of the view, for good). Until the first true size the view is taken to be the window's, marked as not yet measured (S.sized), and nothing is drawn;
     * when the true size comes, S.onSized tells the world, which gives the eye its place again. Returns whether the view has a true size now. */
    function resize() {
      const r = wrap.getBoundingClientRect(); let W = Math.round(r.width), H = Math.round(r.height); const real = W >= 2 && H >= 2, dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!real) { if (S.W) return false; W = window.innerWidth >= 2 ? Math.round(window.innerWidth) : 1440; H = window.innerHeight >= 2 ? Math.round(window.innerHeight) : 900; }
      const first = real && !S.sized; if (real) S.sized = true;
      if (W === S.W && H === S.H && dpr === S.dpr) { if (first && S.onSized) S.onSized(); return real; }
      S.W = W; S.H = H; S.dpr = dpr; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      S.F = Math.max(W / 1.2, H * 0.95); S.px = W / 2; S.py = H * (W < 720 ? 0.56 : 0.43); S.small = W < 720;   // held upright, the sea of clouds sits lower and there is more sky
      placeMoon(); sizeTargets(W, H); if (S.onResize) S.onResize(); if (first && S.onSized) S.onSized();
      return real;
    }

    /* the moon stands still in the heavens, in the river of heaven, a little right of where the eye first looks:
     * the lamp of this world, and the one fixed thing to steer by as the ring turns */
    const MOON = S.moon = { dir: [0, 0, 1], r: 0.052 };
    const placeMoon = () => { const az = S.small ? 0.105 : 0.335, el = S.small ? 0.285 : 0.192; MOON.dir[0] = Math.sin(az) * Math.cos(el); MOON.dir[1] = Math.sin(el); MOON.dir[2] = Math.cos(az) * Math.cos(el); MOON.r = S.small ? 0.046 : 0.052; };
    placeMoon();

    /* ---------------------------------------------------------------- frame */
    const IDENT = { eye: [0, 0, 0], fwd: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0], over: 0 };
    const noBanks = new Float32Array(4), noMoments = new Float32Array(8);
    function drawSky(mode, target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, fbo.w, fbo.h); gl.disable(gl.BLEND);
      const { p, u } = P.sky; gl.useProgram(p); const c = S.pal.c, v = S.view || IDENT;
      if (!mode) {
        gl.uniform4fv(u.uBanks, api.W?.river?.banks || noBanks);
        gl.uniform4fv(u.uMoments, api.W?.star?.moments || noMoments);
      }
      gl.uniform2f(u.uRes, fbo.w, fbo.h); gl.uniform2f(u.uPP, S.px, S.py); gl.uniform1f(u.uF, S.F); gl.uniform1f(u.uStereo, S.stereo); gl.uniform1f(u.uFs, S.Fz); gl.uniform1f(u.uZen, S.zen || 0); gl.uniform1f(u.uT, S.reduced ? 0 : S.t); gl.uniform4fv(u.uRiver, S.river); gl.uniform1f(u.uMode, mode); gl.uniform1f(u.uDim, S.dim.x); gl.uniform1f(u.uOver, v.over);
      gl.uniform3fv(u.uFwd, v.fwd); gl.uniform3fv(u.uRight, v.right); gl.uniform3fv(u.uUp, v.up); gl.uniform3fv(u.uEye, v.eye);
      gl.uniform3fv(u.uC0, c[0]); gl.uniform3fv(u.uC1, c[1]); gl.uniform3fv(u.uC2, c[2]); gl.uniform3fv(u.uC3, c[3]); gl.uniform3fv(u.uMistA, S.pal.mistA); gl.uniform3fv(u.uMistM, S.pal.mistM); gl.uniform3fv(u.uMistB, S.pal.mistB); gl.uniform3fv(u.uGlow, S.pal.glow);
      gl.uniform3fv(u.uMoon, MOON.dir); gl.uniform1f(u.uMoonR, MOON.r); gl.uniform3fv(u.uMoonCol, S.pal.moon);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.radTex || tNone); gl.uniform1i(u.uRad, 0); gl.uniform4fv(u.uPl, S.pools); gl.uniform1fv(u.uPk, S.poolK); gl.uniform4fv(u.uGl, S.radTex ? S.glyphs : NOGLYPH); gl.uniform4fv(u.uGc, S.glyphC);
      gl.bindVertexArray(vaoFull); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function frame(now) {
      if (S.dead || now === S.rafT) return; S.rafT = now;   // (one chain of frames only: a second call inside the same frame ends there)
      S.raf = requestAnimationFrame(frame); S.seen = performance.now();
      try { const w0 = performance.now(); step(now); S.workMs = performance.now() - w0; S.errs = 0; }   /* (workMs: how long this frame's own work took, for whoever measures) */ catch (err) { S.errs = (S.errs || 0) + 1; if (S.errs === 1) console.error('SKY frame', err); if (S.errs > 4) { cancelAnimationFrame(S.raf); S.running = false; if (opt.onFail) opt.onFail(err); } }
    }
    function step(now) {
      S.tick = (S.tick || 0) + 1; if (opt.paused && S.tick % 8 === 1) S.paused = !!opt.paused();
      if (S.tick % 32 === 1 || S.maskDirty) { S.maskDirty = false; const ft = opt.foot ? Math.max(0, Math.round(opt.foot() || 0)) : 0; if (ft !== S.foot) { S.foot = ft; wrap.style.setProperty('--sky-foot', ft + 'px'); }   // how much of the bottom the app's own bar covers
        paperNow();
        S.clear = opt.clear ? opt.clear() || [] : [];   // the boxes of the app's own buttons that lie over the sky: writing fades out round them
        S.maskBoxes = S.clear.slice(0, 5).map((q) => [q[0] + q[2] / 2, q[1] + q[3] / 2, q[2] / 2, q[3] / 2, 30, 1]);
        const tl = wrap.querySelector('.tools'); S.toolsEl = tl || null; if (tl && tl.getClientRects().length) { const q = tl.getBoundingClientRect(), cv = wrap.getBoundingClientRect(), room = S.small ? 0 : Math.min(120, +tl.dataset.room || 0); S.toolsBox = [q.left - cv.left - room + (q.width + room) / 2, q.top - cv.top + q.height / 2, (q.width + room) / 2, q.height / 2 + 4, S.small ? 34 : 72]; }   /* (room: the names that stand beside the seals on a wide view, see sky-web.js) */ else S.toolsBox = null; }
      if (!S.running || S.paused || !wrap.isConnected || wrap.getClientRects().length === 0) { S.last = now; return; }
      if (!resize()) { S.last = now; return; }   // (a box without a size is not drawn into: see resize)
      const dt = Math.min(0.05, Math.max(0.001, (now - S.last) / 1000)); S.last = now; S.t += dt; S.frame += 1;
      if (S.update) S.update(dt);
      easeRiver(S.river, riverLight(api.W?.star), dt, S.reduced);
      spring(S.parS.x, S.par.x * 16, 5.5, dt); spring(S.parS.y, S.par.y * 9, 5.5, dt);

      drawSky(0, fbo.sky); drawSky(1, fbo.mist);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND);
      { const { p, u } = P.comp; gl.useProgram(p); const v = S.view || IDENT, d = S.dpr; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fbo.tSky); gl.uniform1i(u.uSky, 0);
        gl.uniform2f(u.uRes, canvas.width, canvas.height); gl.uniform2f(u.uPP, S.px * d, S.py * d); gl.uniform1f(u.uF, S.F * d); gl.uniform1f(u.uStereo, S.stereo); gl.uniform1f(u.uFs, S.Fz * d); gl.uniform1f(u.uStarK, S.starK); gl.uniform1f(u.uMoonH, S.moonH || 0); gl.uniform1f(u.uZen, S.zen || 0); gl.uniform1f(u.uT, S.reduced ? 0 : S.t); gl.uniform4fv(u.uRiver, S.river); gl.uniform1f(u.uDim, S.dim.x); gl.uniform1f(u.uDpr, d); gl.uniform1f(u.uOver, v.over); gl.uniform3fv(u.uStar, S.pal.star); gl.uniform2f(u.uTilt, S.parS.x.x * 0.08, S.parS.y.x * 0.08);
        gl.uniform3fv(u.uFwd, v.fwd); gl.uniform3fv(u.uRight, v.right); gl.uniform3fv(u.uUp, v.up);
        gl.uniform3fv(u.uMoon, MOON.dir); gl.uniform1f(u.uMoonR, MOON.r); gl.uniform3fv(u.uMoonCol, S.pal.moon); { const c2 = S.pal.c[2], c3 = S.pal.c[3]; const m = S.pal.moon; gl.uniform3f(u.uBand, m[0] * 0.44 + c3[0] * 0.50 + c2[0] * 0.12, m[1] * 0.44 + c3[1] * 0.50 + c2[1] * 0.12, m[2] * 0.44 + c3[2] * 0.50 + c2[2] * 0.12); }
        gl.uniform1fv(u.uN, [21, 39, 91, 11, 27, 7].map((cell) => Math.max(4, Math.round(2 * S.F / cell))));
        gl.bindVertexArray(vaoFull); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (S.drawWorld) S.drawWorld(dt);
      { const { p, u } = P.tex; gl.useProgram(p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fbo.tMist); gl.uniform1i(u.uTex, 0); gl.uniform2f(u.uScale, 1, 1); gl.uniform1f(u.uVig, 0); gl.bindVertexArray(vaoFull); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.blendFunc(gl.DST_COLOR, gl.ZERO); gl.bindTexture(gl.TEXTURE_2D, tPaper); gl.uniform2f(u.uScale, canvas.width / 512, canvas.height / 512); gl.uniform1f(u.uVig, 0.30); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      if (S.afterFrame) S.afterFrame(dt);
      if (!S.born) { S.born = true; canvas.classList.remove('unborn'); }
    }

    canvas.addEventListener('webglcontextlost', (e) => { if (S.dead) return; e.preventDefault(); S.running = false; if (opt.onFail) opt.onFail(new Error('graphics context lost')); });   // (a sky that has been taken down answers nothing: what stands now is not its own to give back)
    /* The page is shown (a tab brought to the front, a page taken out of the browser's store), or the sky's box has got a size: the chain of frames is taken up
     * afresh, once. A hidden tab is given no frames; a browser may also drop the one that was asked for. Asking again costs nothing and can never run two chains. */
    const wake = () => { if (!S.running || S.dead || document.hidden || performance.now() - (S.seen || -1e9) < 250) return; cancelAnimationFrame(S.raf); S.raf = requestAnimationFrame(frame); };   // (a chain that ran a quarter of a second ago is alive and is left alone)
    document.addEventListener('visibilitychange', wake); window.addEventListener('pageshow', wake); window.addEventListener('focus', wake);
    let ro = null; try { if (window.ResizeObserver) { ro = new ResizeObserver(wake); ro.observe(wrap); } } catch (e) { ro = null; }
    const setPaused = (on) => { S.paused = !!on; };
    const api = { ok: true, S, gl, P, wrap, ui, canvas, setLook, setPaused, mkTex, opt, destroy() { S.dead = true; cancelAnimationFrame(S.raf); document.removeEventListener('visibilitychange', wake); window.removeEventListener('pageshow', wake); window.removeEventListener('focus', wake); if (ro) ro.disconnect(); if (S.unbind) S.unbind(); root.innerHTML = ''; gl.getExtension('WEBGL_lose_context')?.loseContext(); } };   // (the graphics memory goes back at once, not whenever the browser next clears up; it needs the S.dead line above, which this very loss reaches)
    if (window.BunkiSkyWorld) window.BunkiSkyWorld(api, opt);
    resize(); S.last = performance.now(); S.raf = requestAnimationFrame(frame);
    return api;
  }

  const SKY_CSS = `
  :host { display: block; position: absolute; inset: 0; }
  .sky { position: absolute; inset: 0; overflow: hidden; background: var(--sky-deep, #081737); touch-action: none; user-select: none; -webkit-user-select: none; cursor: grab; font-family: 'Shippori Mincho B1', 'Noto Serif JP', serif; color: var(--sky-text); }
  .sky.grabbing { cursor: grabbing; }
  .sky.on-word, .sky.on-ring { cursor: pointer; }
  canvas.gl { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  canvas.gl.unborn { visibility: hidden; }   /* (star6) until its first frame is drawn the canvas is a black sheet: the look's own deep sky shows instead */
  .ui { position: absolute; inset: 0; pointer-events: none; }
  `;

  window.BunkiSky = { mount, LOOKS, tools: { clamp, lerp, smooth, mulberry, spring, hex, riverLight, easeRiver }, css: (s) => { window.BunkiSky._css = (window.BunkiSky._css || '') + s; } };
})();
