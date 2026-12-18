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
  float ascent() { return smoothstep(.095,.62,uZen); }
  float riverCalm(vec3 d){ float k = mix(uF, uFs, uStereo)/uRes.y; return 1. - 0.55*(1. - smoothstep(0.10, 0.32, length(d - uFwd)*k))*smoothstep(0.45, 0.95, k)*(1. - max(uOver, uZen)); }`;

  /* The printed sky as a real dome, and the cloud sea as real layers lying under the ring of words, at one sample
   * per CSS pixel. Every pixel is a ray from the eye. uMode 0: the whole sky. uMode 1: only the haze and the three
   * nearest cloud layers with their own alpha, laid over the words afterwards so words sink into them. */
  const FS_SKY = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 o;
  uniform vec2 uRes, uPP; uniform float uT, uF, uMode, uDim, uOver, uStereo, uFs, uZen;   // (uStereo, uFs: the order of the stars sees through a wide-angle eye; 0 in every other order, where nothing below changes)
  uniform vec3 uFwd, uRight, uUp, uEye;
  uniform vec4 uCut;
  uniform float uPresence;
  uniform vec2 uVoyage;
  uniform float uStreetY;
  uniform vec4 uReading;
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
  // Each cell owns a single, unconnected star. The optical footprint
  // has a white nucleus, a very diffuse wing and no cross or symbol.
  float pinlight(vec2 p, float scale, float px, float seed) {
    vec2 cell = p*scale;
    vec2 address = floor(cell)+seed;
    vec2 at = .14+.72*h22(address*2.41);
    vec2 gap = (fract(cell)-at)*px/scale;
    float loud = h12(address+67.13);
    float live = h12(address*5.69+3.42);
    float r = min(.132*px/scale,mix(.33,1.31,pow(loud,10.)));
    float d2 = dot(gap,gap)/(r*r);
    float edge = smoothstep(.0,.132,.5-max(abs(fract(cell).x-.5),abs(fract(cell).y-.5)));
    return (exp(-1.47*d2)+.067*exp(-.062*d2))*edge*smoothstep(.45,.88,live)*(.31+.9*loud);
  }
  // Look along the stellar stream as the eye clears the city. The unit of
  // distance is the long side of the focal plane. Yaw is an orbital offset
  // so that the learner can turn back without ever encountering a seam.
  vec3 altitude(vec2 uv) {
    float width = max(uRes.x,uRes.y);
    float upright = smoothstep(.14,.61,1.-uRes.x/uRes.y);
    vec2 p = (uv-vec2(.5,.54))*uRes/width;
    float tilt = mix(.41,1.12,upright) + .063*uRight.z;
    vec2 axis = vec2(cos(tilt), sin(tilt));
    vec2 across = vec2(-axis.y,axis.x);
    vec2 gaze = vec2(dot(axis,p),dot(across,p));
    float lift = 1.-clamp(uZen,0.,1.);
    vec2 camera = vec2(.052*uRight.z, .034*(1.+uRight.x)) + lift*vec2(.12,-.28);
    vec3 ray = normalize(vec3(gaze, .88));
    // Intersect three strata at their actual depths, distant emission first,
    // then the bright bank and finally the cold intervening dust.
    vec2 back = camera + ray.xy*(1.51-.47*lift)/ray.z;
    vec2 lane = camera + ray.xy*(.88-.47*lift)/ray.z;
    vec2 face = camera + ray.xy*(.53-.47*lift)/ray.z;
    float reef = vn3(vec3(4.*back,1.9));
    float bay = vn3(vec3(8.*back+8.6,3.1));
    float strand=back.y-.12*sin(6.*back.x+2.6)+.29*(reef-.54)+.1*(bay-.48);
    float sea = riverW(strand,.45,.29);
    vec3 blue=mix(vec3(.063,.13,.241),uC3,.27);
    vec3 ink = mix(vec3(.007,.014,.032),uC0,.5)+blue*(.08+.43*sea*reef);
    vec2 d = vec2(lane.x,lane.y+.041*sin(lane.x*10.-.86));
    d.y += .023+.217*d.x*d.x;
    // Increasing spatial frequency reveals countercurrents and cracks.
    float w=vn(vec2(d.x*9.7,d.y*15.)+17.316);
    float h=vn(vec2(d.x*18.7,d.y*21.5)+3.13*w+3.02);
    vec2 weave = d+vec2(.066*w,.089*(w-.5)+.040*(h-.5));
    float l=vn(weave*46.+3.88);
    float v=vn(weave*98.+1.55*l);
    float s=vn(weave*168.+1.32*v);
    float fibre=vn(weave*389.+.65*s);
    float grain=vn(lane*649.);
    float powder=.52*v+.33*s+.15*fibre;
    float density=.31*w+.178*h+.22*l+.2*powder+.092*grain;
    float line=weave.y+.025*(l-.5)+.0014*(grain-.5);
    float light=riverW(line,.062,.079);
    float flare=riverW(line-.01,.015,.029);
    float stream=riverW(line+.041+.025*(v-.5),.011,.035);
    float hole=riverW(line-.023-.013*(l-.5)-.009*(s-.5),.014,.009);
    float hot=riverW(lane.x-.193,.179,.136);
    // Use the measured longitudes of the in-level families. Keep this
    // modulation diffuse. A chart visit is lit individually at its own star.
    vec2 longitude = normalize(vec2(lane.x,.21));
    float shelfLight = familyFlow(turnSum(longitude,uRight.xz));
    float energy=(.52+1.06*hot+.22*sin(16.*lane.x+.35))*
      (.73+.47*smoothstep(.42,1.48,shelfLight));
    vec3 ice=mix(vec3(.14,.49,.67),uRiver.rgb,.25);
    vec3 fire=mix(vec3(1.,.64,.32),uGlow,.31);
    vec3 pearl=vec3(.92,.93,.95);
    vec3 mixLight=mix(ice,fire,smoothstep(.37,.89,hot+.24*(w-.38)));
    float radius=length(vec2((lane.x-.183)*.72,d.y));
    float halo=1./(1.+132.*radius*radius);
    float nebula=riverW(d.y+.069*(w-.5),.19,.18)*(.42+w);
    ink+=blue*nebula*(.7+.5*l);
    ink+=fire*.23*halo;
    float pearlDust=vn(vec2(534.,392.)*weave+.68*powder);
    float porous=.3*powder+.28*grain+.28*fibre+.14*pearlDust;
    float flush=riverW(line-.016+.037*(v-.5)+.026*(l-.5),.002,.019);
    ink+=mix(ice,pearl,.5)*(.4+.4*h)*porous*flush;
    ink+=ice*.24*riverW(line-.053+.072*(s-.38),.023,.018)*powder;
    ink+=mix(ice,fire,.85)*riverW(line+.057+.084*(h-.5),.009,.02)*powder*energy*.47;
    float shine=pow(max(.1,density+.082),2.32);
    vec3 band=mixLight*(1.20*light+.56*flare+.46*stream)+pearl*(.42*flare+.24*hot*light);
    ink+=energy*band*shine*(.68+.62*grain);
    ink*=1.-hole*(.25+.47*powder)*smoothstep(.23,.69,h+.22*s);
    float gap=riverW(line+.02-.029*(v-.6),.003,.008);
    ink+=mix(pearl,mixLight,.3)*gap*.39*grain;
    // The compressed core radiates through the mottled gas.
    vec2 heart = lane - vec2(.179,-.051);
    float distance2 = dot(heart,heart*vec2(.39,1.24));
    float cluster = .39/(1.+426.*distance2) + 1.02/(1.+9200.*distance2);
    float spec = pinlight(lane,122.,width,86.);
    ink += mix(fire,pearl,.34)*cluster*(.34+.67*fibre+1.32*powder*powder+3.2*spec);
    ink += mix(fire,pearl,.4)*.5*spec*(.47+.52*s)*light;
    ink+=pearl*.52*energy*powder*powder*riverW(line+.017,.005,.008);
    // A nearer, backlit dust bank. Silhouette against the distant arm.
    float curl=vn(face*vec2(18.,27.)+2.71);
    float billow=vn(face*37.+2.13*curl);
    float soot=vn(face*94.+3.05*billow+1.1*curl);
    float wisps=vn(face*214.+1.6*soot);
    float nearY=face.y+.027-.03*sin(face.x*23.)+.058*(curl-.5)+.021*(billow-.5)+.009*(soot-.5);
    float shadow=riverW(nearY+.018*(wisps-.5),.015,.040);
    float backLight=riverW(nearY-.014,.005,.002);
    ink*=1.-shadow*(.17+.73*smoothstep(.27,.84,.44*billow+.37*soot+.19*wisps));
    ink+=mixLight*backLight*(.055+.52*wisps*wisps)*light;
    vec2 shadowBank=face*vec2(56.,193.)+vec2(3.*soot,curl+5.*billow);
    float cusp=vn(shadowBank);
    float airmass=riverW(nearY-.019-.018*(cusp-.5),.006,.012);
    ink+=mix(fire,ice,.7)*airmass*soot*cusp*(.13+.85*energy*light);
    ink+=ice*riverW(nearY+.067,.016,.022)*wisps*.11;
    // Concentrate unresolved luminous grains along the brightest ridge.
    float fine=vn(lane*463.+123.57);
    ink+=pearl*smoothstep(.8,.98,fine)*(.29+.57*grain)*light;
    ink+=pinlight(lane,93.,width,11.)*mix(pearl,fire,.38)*light*1.13;
    ink+=pinlight(back,16.,width*.58,1.)*pearl*(.36+1.43*sea);
    ink+=pinlight(back,48.,width*.58,3.)*mix(pearl,ice,.2)*(.23+sea*.91);
    ink+=mix(pearl,fire,.71)*pinlight(camera+ray.xy*(.44-.33*lift)/ray.z,16.5,width*2.,40.)*1.45;
    // A small number of nearer stars cross the field at greater speed.
    vec2 foreground = camera + ray.xy*(.31-.26*lift)/ray.z;
    float beacon = pinlight(foreground,18.,width*2.84,93.);
    ink += vec3(.87,.96,1.2)*beacon*2.;
    return (1.-exp(-ink))*mix(1.,.62,uDim);
  }
  // Kyoto at two much greater heights. The ground and the upper weather
  // are concentric. In radius units, b is the inward part of the ray and
  // v is the squared distance above a shell. Use the nearer crossing.
  float inbound(float b, float v) {
    return v / max(1.e-6,b+sqrt(max(0.,b*b-v)));
  }
  vec3 nightSide(vec3 sky, vec3 ray, float grain) {
    float high=uVoyage.y;
    // Carry the longitude round with the family, including through north.
    // A rising line of sight exposes the next valley beyond the river.
    vec2 across=vec2(uEye.z,-uEye.x)/max(length(uEye.xz),1500.);
    vec2 drift=uEye.xz*.0000038 + across*mix(-.105,.186,high);
    vec3 zenith=normalize(vec3(drift.x,1.,drift.y));
    float drop=clamp(uRes.y/max(300.,uFs),.54,1.24);
    float portrait=smoothstep(.788,1.5,uRes.y/uRes.x);
    float slope=mix(mix(.257,.171,portrait),mix(.307,.226,portrait),high)*drop;
    float radius=sqrt(1.+slope*slope);
    vec3 eye=zenith*radius;
    float b=-dot(ray,eye);
    float h=slope-b;
    float fog=mix(.013,.005,high);
    float aa=clamp(.82/max(240.,uFs),.00035,.0035);
    float land=1.-smoothstep(-aa,aa,h);
    float amber=smoothstep(.935,1.,dot(ray,normalize(vec3(-.104,-.144,-.996))));
    float sun=amber*amber;
    vec3 arc=mix(vec3(.105,.465,.97),uRiver.rgb,.22+.14*high);
    vec3 rim=mix(arc,vec3(1.,.508,.176),sun);
    vec3 mist=mix(vec3(.28,.61,1.),vec3(1.,.64,.28),.8*sun);
    // The high vault keeps a dark aperture around a reading. Only the
    // flanks of the Milky Way catch the light of the air below.
    float open=length(ray-uFwd)*uFs/uRes.y;
    float side=smoothstep(.058,.32,abs(dot(ray,uRight))*uFs/uRes.y);
    float field=smoothstep(.11,.49,open);
    vec3 farAir=sky*(.29+.32*field+.4*side) + vec3(.004,.012,.027);
    farAir+=arc*.055*smoothstep(.17,.77,open);
    if(h>.37) return farAir;
    vec3 basin=vec3(.0);
    if(land>0.){
      vec3 point=eye + ray*inbound(b,slope*slope);
      vec2 valley=point.xz*168.;
      // A range of hills separates warm chains of streets. These are
      // reflections on the ground, never additional targets to tap.
      float macro=vn(valley*.31);
      float ridge=vn(valley*1.18+1.26*macro);
      vec2 plot=valley*4.6+vec2(macro,ridge);
      float blocks=vn(plot);
      float gullies=abs(.63*macro+.23*ridge+.14*blocks-.451);
      float road=1.-smoothstep(.005,.021,gullies);
      float town=1.-smoothstep(.01,.125,gullies);
      float sparks=smoothstep(.66,.92,vn(plot*6.6));
      float life=smoothstep(.18,.80,blocks);
      float weave=.56+.44*vn(plot*12.);
      float lanes=vn(plot*38.1);
      float pin=.34+.87*smoothstep(.42,.81,lanes);
      float glitter=((.07+.85*sparks)*town*(.48+.94*life)+road*weave*.63)*pin;
      basin=vec3(.016,.033,.07)+vec3(.064,.068,.095)*ridge;
      basin+=vec3(1.,.55,.17)*(.085*town+glitter)*smoothstep(.0,.066,-h);
      // Cloud bases occupy a separate spherical surface. The true
      // change of crossing moves the opening over each city on ascent.
      float height=slope*slope*mix(.44,.118,high);
      vec3 crossing=eye + ray*inbound(b,slope*slope-height);
      vec2 air=crossing.xz*vec2(148.,307.) + vec2(-uT*.027,0.);
      vec2 curl=vec2(vn(air*.29),vn(air*.43+7.1));
      vec2 p=air+curl*2.25;
      float vapour=.46*curl.x+.28*vn(p)+.16*vn(p*2.63)+.10*vn(p*7.1);
      float cap=smoothstep(.42,.711,vapour);
      float curlLight=smoothstep(.5,.79,vapour+.04*weave);
      vec3 pearl=mix(vec3(.17,.32,.55),vec3(.95,.63,.47),.67*sun);
      vec3 cloud=vec3(.044,.076,.154)+pearl*(.07+.65*curlLight);
      basin=mix(basin,cloud,cap*(.94-.19*high));
      basin+=rim*.29*exp(9.*h);
    }
    // Two optical thicknesses, not a second border. The last sliver of
    // sun amber travels through more air than the colder upper scatter.
    float path=abs(h);
    float glow=exp(-path/(fog+.041));
    float edge=exp(-path/(fog+aa));
    float corona=exp(-abs(h-.002)/(.0016+aa));
    vec3 c=mix(farAir,basin,land);
    c+=rim*glow*(.25+.53*sun)+mist*edge*(.65+.25*sun)+vec3(.74,.95,1.)*.34*corona;
    c+=vec3(1.,.54,.205)*sun*sun*exp(-abs(h-.009)*21.)*.35;
    c+=arc*.057*glow*(grain-.5);
    return c;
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
    return vec2(atan(point.x,point.y)/TAU_TOWN + 0.5, uStreetY + ray.y*t);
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
    if (d.y>=-.025 || uStreetY<=WATER_Y) return vec3(0.);
    float t=(WATER_Y-uStreetY)/d.y;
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
    float s=p.x*17.+.172;
    // Only four precincts have a temple. Follow the actual parcel into
    // its reflection. The intervening riverfront stays low and open.
    float precinct=mod(floor(s+.45),17.);
    if (precinct!=1. && precinct!=5. && precinct!=10. && precinct!=14.) return lit;
    float district=h12(vec2(precinct,.37));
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
    // The central timber stops at the last eave. Only the finial
    // should break the silhouette of the swept upper roof.
    float crown=148.+(summit-1.)*171.;
    float h=step(0.,y)*(1.-smoothstep(crown-a,crown+a,y));
    float body=band(x,105.-19.*n,a)*h;
    lit=mix(lit,ink*.8+mist*.04,body);
    // Successive eaves are 171 units apart. The furthest floor
    // reaches 157 down with AA, the upper lip at most 122 up.
    // Only the two floors bracketing the ray can touch this pixel.
    float firstStorey=max(0.,floor((y-148.)/171.));
    for(int j=0;j<2;j++) {
      float k=firstStorey+float(j);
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
      // One bank of paper screens at a time. A shuttered room stays dark
      // at the same bearing, including in the returned image.
      float shutter=fract(district*3.7+.38197*k+.42*step(0.,x));
      float chamber=.18+.77*smoothstep(.16,.75,shutter);
      lit=mix(lit,lacquer*.58+fire*(.073+chamber*paper),floor7);
      lit=mix(lit,ledge,max(rail,max(strut,max(rafters,joint))));
      float crest=band(dy-head,6.,a);
      lit=mix(lit,mix(ink,bronze,.70-.52*light)+mist*(.58-.29*light)*crest,roof);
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
  // Above the Kamo. At this altitude the street grid foreshortens
  // into points of light. Keep all parcels and the surface of the
  // river in world space, even when tracing back against the climb.
  vec3 lanterns(vec3 c, vec3 d, float grain) {
    if(d.y>=.07) return c;
    float vapor=1.-smoothstep(-.12,.06,d.y);
    float redSun=smoothstep(.875,1.,dot(d,normalize(vec3(-.153,-.144,-.999))));
    float dawn=.245+.52*redSun;
    vec3 lacquer=vec3(.022,.031,.069);
    vec3 cold=mix(vec3(.114,.336,.631),uRiver.rgb,.17);
    vec3 flame=mix(vec3(1.,.426,.142),uGlow,.18);
    vec3 pearl=vec3(.842,.915,1.);
    vec3 rose=mix(cold,vec3(1.,.381,.146),dawn);
    float e=d.y;
    float skyLine=exp(-abs(e+.155)*8.);
    vec3 air=rose*skyLine*(.363+.138*grain);
    c+=vapor*(air+flame*(.232+.56*dawn)*exp(-abs(e+.161)*31.));
    if(e<-.13 && uStreetY>220.){
      // A regular roof field cut first by the river then by the
      // light of larger avenues. Screen footprint varies with depth.
      float t=(uStreetY+156.)/(-e);
      vec2 p=uEye.xz+t*d.xz;
      float span=clamp(t/max(300.,uFs),1.,72.);
      vec2 q=mat2(.9701,.2425,-.2425,.9701)*p;
      q.x+=330.;
      // The river cuts two terrace roads. Bridge spacing, their
      // reflections and both banks share the very same bend.
      float g=vn(q*.00053);
      float delta=q.x+302.*sin(.00125*q.y)+642.*sin(.00079*q.y);
      float margin=abs(delta)-153.;
      // Do not let sub-pixel rows turn into a moving moire pattern.
      float clarity=1.-smoothstep(22.,155.,span/(-e));
      float blur=1.-clarity;
      float water=1.-smoothstep(-span,span,margin);
      vec2 cell=q*vec2(.0042,.0051);
      cell+=.074*vn(.00088*q)+1.48*g;
      vec2 lot=floor(cell);
      vec2 edge=abs(fract(cell+.5)-.5);
      vec2 roof=h22(lot);
      vec2 w=abs(fract(vec2(cell.x*9.,cell.y*6.))-.5);
      vec2 blocks=h22(floor(cell*vec2(9.,6.)));
      float lane=min(edge.x,edge.y*.68);
      float glow=exp(-lane*14.);
      float occupancy=smoothstep(.128,.686,g+.145*roof.x);
      float arterial=1.-smoothstep(.026,.094,min(abs(fract(cell.x*.25+.5)-.5)*4.,abs(fract(cell.y*.166667+.5)-.5)*3.));
      float marks=smoothstep(.52,.94,blocks.x)*(1.-smoothstep(.08,.54,length(w)));
      float litLot=vn(p*.015);
      float pools=smoothstep(.44,.81,litLot);
      marks=mix(.14*pools,marks,clarity);
      vec3 warmth=mix(flame,pearl,.88*smoothstep(.51,.993,blocks.y));
      vec3 roofC=mix(lacquer,cold,.101+.146*blocks.x+.23*roof.y);
      vec3 street=flame*(.067+glow*.194+arterial*.197)*(.51+.65*litLot);
      street+=warmth*(marks*(.65+2.11*glow+1.62*arterial)+glow*.33*blocks.x);
      street+=vec3(.988,.355,.088)*(.157+.976*pools)*glow*(1.04+arterial);
      street+=mix(pearl,flame,blocks.y)*(.176+.801*blocks.y)*exp(-abs(margin-26.)*.059);
      float crossing=q.y/816.+.13;
      float bridge=1.-smoothstep(.006,.026+min(.127,span/595.),abs(fract(crossing+.5)-.5));
      vec3 field=roofC+street*occupancy;
      float reflected=smoothstep(.36,.87,vn(q*vec2(.005,.035)+vec2(.11*uT,0.)));
      float sunRay=pow(clamp(1.-abs(margin+76.)/103.,0.,1.),3.);
      vec3 current=vec3(.027,.089,.163)+cold*(.24*g+.21*reflected);
      current+=mix(flame,pearl,.62)*(.05+.57*reflected)*sunRay;
      float coolAir=smoothstep(.175,.37,-e)*(1.-smoothstep(.32,.55,-e));
      current+=vec3(.24,.421,.64)*(.166+.723*reflected)*coolAir;
      // A pair of headlamps crosses each bridge. Each convoy is
      // continuous through the turn and stops with the motion clock.
      float pier=floor(crossing+.5);
      float signCar=mod(pier,2.)*2.-1.;
      float carX=mod(delta*signCar-uT*26.+pier*303.,613.)-306.;
      float lamps=exp(-abs(carX)*.032)+.396*exp(-abs(carX+53.)*.045);
      current+=pearl*((.55+.83*lamps)*bridge*(1.-blur*.77)+.25*marks);
      current+=flame*exp(-abs(margin)*.02)*(.13+.3*reflected);
      field=mix(field,current,water);
      field+=rose*(.032+.021*grain+.06*g)*exp(-abs(e+.22)*5.3);
      field+=air*.086+flame*.179*exp(-abs(e+.161)*29.);
      field=mix(field,air+lacquer,.34*blur);
      c=mix(c,field,smoothstep(.13,.213,-e)*smoothstep(220.,880.,uStreetY));
    }
    // Layers of shadow between districts, each at its own distance.
    for (int i=0;i<3;++i) {
      float k=float(i);
      float radius=20000.-k*4300.;
      vec2 loc=townArc(d,radius);
      float b=loc.x;
      float a=vnp(vec2(b*39.,11.6+k),39.);
      float z=vnp(vec2(b*166.,8.4+k),166.);
      float leaf=vnp(vec2(b*641.,14.25+k),641.);
      float ridge=.794*a+.169*z+.037*leaf;
      float depth=loc.y-(-1775.+2650.*ridge-183.*k+29.*(grain-.5));
      float shadow=1.-smoothstep(-9.,7.,depth);
      float floorL=-2123.+k*769.;
      float village=1.-smoothstep(floorL-216.,floorL+169.,loc.y);
      float cloud=exp(-abs(depth+513.)*.0021);
      vec3 hill=mix(lacquer,cold,(.21+.061*leaf+.147*z)*(.91-.28*k));
      hill+=rose*(.075+.25*dawn+.048*z)*cloud;
      hill+=flame*.19*dawn*exp(-abs(depth)*.006);
      c=mix(c,hill,shadow*(1.-village)*(.57+.07*k)*vapor);
      c+=rose*vapor*(.299+.72*dawn)*exp(-abs(depth)*.0047)*(1.-smoothstep(0.,1.37,k));
    }
    return c;
  }
  vec3 townBelow(vec3 color,vec3 d,float keep,float brush) {
    if (keep < 0.001 || d.y > 0.07 || d.y < -0.74) return color;
    float e = d.y;
    float bearing = atan(d.x,d.z)/TAU_TOWN + 0.5;
    float phase = dot(d.xz,uMoon.xz);
    vec3 ember = mix(vec3(1.,.45,.14),uGlow,.34);
    vec3 blue = mix(mix(uC3,uMistA,.26),vec3(.087,.379,.497),.31);
    blue=mix(blue,uRiver.rgb*.52,.125);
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
      // The distant range is lit behind its crest, the closer ridge in
      // blue shadow. Break the upper edge with stands of pine.
      float pines=vnp(vec2(b*404.,k+6.65),404.);
      float hillShade=vnp(vec2(b*93.,12.+k),93.);
      float fern=vnp(vec2(b*1423.,k+12.533),1423.);
      float ridge=mix(-1065.,1133.,h)-359.*k+288.*(pines-.5)+72.*(fern-.5)+42.*(brush-.55);
      float fall=clamp((ridge-p.y)*.001,0.,1.);
      float rise=1.-smoothstep(-11.,9.,p.y-ridge);
      vec3 rock=mix(ink,blue,.56-.39*k+.23*fall)+
        (.041+.047*fall)*ember*cityLight+blue*.041*brush;
      float gorge=(.2+.37*pines)*fall;
      rock+=blue*.31*gorge;
      // The foothills are folded into alternating light and shadow.
      // Wind has eaten away the high slopes. Only the terraces far
      // below them have windows. Both are continuous across north.
      float chine=vnp(vec2(b*156.,k+fall*1.8+1.26*hillShade),156.);
      float summit=vnp(vec2(b*571.,k*.81+fall*4.7+2.*chine),571.);
      float forest=.66*chine+.34*summit;
      float slope=(.89-forest)*(.54-.44*fall);
      rock*=1.-.79*slope;
      rock+=mix(blue,ember,.055)*(.16+.43*forest)*fall*.34;
      float lampY=(p.y+918.+160.*(chine-.5));
      float road=exp(-abs(lampY)*.0058);
      float row=floor(lampY*.029);
      float station=mod(floor(b*3613.+row*.347),3613.);
      vec2 key=h22(vec2(station,row+122.));
      float clusters=vnp(vec2(b*121.,8.+row*.24),121.);
      float occupied=smoothstep(.57,.92,clusters);
      float window=smoothstep(.745,.94,key.x)*band(fract(lampY*.029)-.5,.205,.19);
      float town=smoothstep(-1250.,-840.,p.y)*(1.-smoothstep(-735.,-385.,p.y));
      vec3 mica=mix(mix(blue,uMistA,.6),ember,key.y);
      rock+=mica*(window+.16*road)*occupied*town*fall*(.22+.74*k);
      float fog=exp(-abs(p.y+760.)*.00175);
      vec3 air=blue*.63+ember*.092*(.57+cityLight);
      rock=mix(rock,air,fog*(.36-.21*k));
      float veil=exp(-.00297*abs(p.y-ridge));
      lit+=mix(ember,blue,.48)*.136*veil;
      lit=mix(lit,rock,rise*(.68+.21*k));
    }
    vec3 wave=riverLight(d);
    vec3 deep=ink+blue*(.12+.23*wave.z);
    // Looking down through the gaps in three streets. Curved tile lips,
    // shutters and lit paper are deliberately a different value at each distance.
    for (int j=0; j<3; ++j) {
      float k=float(j);
      float radius=j==0?10300.:(j==1?8120.:6240.);
      vec2 p=vec2(0.);
      float railBearing=0.;
      if(j==2) {
        // The near bank turns away from the bridge. Its centre is offset
        // from the railway's so the eye can look down the length of a street.
        vec2 shift=vec2(1280.,562.);
        vec2 here=uEye.xz+shift;
        float a=max(.00001,dot(d.xz,d.xz));
        float b=dot(here,d.xz);
        float t=(sqrt(b*b+a*(radius*radius-dot(here,here)))-b)/a;
        vec2 q=here+t*d.xz;
        p=vec2(atan(q.x,q.y)/TAU_TOWN+.5,uStreetY+t*d.y);
        vec2 world=q-shift;
        railBearing=atan(world.x,world.y)/TAU_TOWN+.5;
      } else {
        p=townArc(d,radius);
        railBearing=p.x;
      }
      float floorY=p.y;
      if(j<2) p=onWater(p,radius,wave);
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
      float count=j==0?418.:(j==1?157.:51.);
      float cell=p.x*count+0.17*k;
      vec2 seed=h22(vec2(mod(floor(cell),count),k*31.+2.));
      float x=(fract(cell)-.5)*2.;
      float ax=abs(x);
      float size=radius*TAU_TOWN/count;
      float span=j==2?.154:(j==1?.248:.339);
      float ledge=0.;
      // Sample the hillside at the centre of this plot. A single building
      // cannot tilt its rafters or dissolve halfway across a lit room.
      float parcel=(mod(floor(cell),count)+.5-.17*k)/count;
      float quarter=vnp(vec2(parcel*72.,k+2.),72.);
      if(j==0) ledge=-856.+(seed.y-.53)*(86.+199.*quarter)+162.*quarter;
      if(j==1) ledge=-832.+115.*seed.x+148.*quarter;
      if(j==2) ledge=-708.+seed.y*129.+184.*quarter;
      // Stepped roofline, open along the river and denser near the stations.
      float cut=(p.y-ledge)/size;
      float aa=clamp(abs(floorY-uStreetY)/max(.011,-d.y)/(size*max(uF,260.)),.006,.084);
      float block=j==0?1.-step(.937,seed.x):1.;
      // Let the river occupy the bends. Bank and house share the same
      // bearing, so a gap stays a gap under translation and reversal.
      float reachOfBank=fract(parcel*7.+.02);
      if(j==2) block*=step(.61,reachOfBank)*step(.21,quarter)+
                       (1.-step(.075,reachOfBank));
      if(j==1) block*=step(.35,quarter);
      // The face of a machiya is set behind its eaves. Solve the ray at
      // the lip, the ridge and the shutters in the plot's own tangent frame.
      // A reflected ray recedes in the opposite vertical direction.
      float yaw=(parcel-.5)*TAU_TOWN;
      vec2 normal=vec2(sin(yaw),sin(yaw+1.570796327));
      float forward=max(dot(normal,d.xz),.28);
      float run=(d.x*normal.y-d.z*normal.x)/forward;
      float grade=d.y/forward*(floorY<WATER_Y && j<2?-1.:1.);
      float skew=(.5-seed.y)*.46;
      float recede=(.056+.5*x*skew)/max(.58,1.-run*skew);
      float frontX=x+2.*run*recede;
      float eave=cut+grade*recede;
      float tilt=grade/max(.58,1.-run*skew);
      float reach=.205+.155*seed.x;
      float fall=.33+.19*seed.y;
      float through=clamp(eave/max(.16,fall-tilt),0.,reach);
      float course=frontX+2.*run*through;
      float end=abs(course);
      float gable=step(j==0?.44:.691,fract(seed.x*7.395+seed.y));
      float peak=reach*fall;
      float ridge=peak-tilt*reach;
      float slope=peak*(1.-min(.88,end*.84));
      float lip=mix(-.009+.017*pow(min(end,1.),5.),slope-.051,gable);
      float crest=mix(ridge-.092*smoothstep(.68,.995,end),
        slope+.011-tilt*.064,gable);
      float cap=band(course,.986,aa);
      float roof=(1.-smoothstep(-aa,aa,eave-crest))*smoothstep(-aa,aa,eave-lip)*cap;
      float edge=band(eave-lip,.009,aa)*cap;
      float hip=band(eave-crest,.009,aa)*cap;
      float halfWall=.942+.046*seed.y;
      float returnX=frontX+2.*run*.068;
      float houseTop=mix(-.018,slope-.022,gable);
      float body=band(returnX,halfWall,aa)*(1.-smoothstep(-aa,aa,eave-houseTop));
      float wall=body*(1.-roof);
      float mask=max(roof,max(edge,body))*block;
      // The headlight travels on the viaduct even where the street curves away.
      float railX=railBearing*TAU_TOWN*7690.;
      float flash=mod(railX-uT*245.+11450.,TAU_TOWN*7690./4.);
      float catchLight=exp(-.0035*abs(flash-1267.));
      if(j==2) {
        // A broad stone promenade runs along the near side. Unlike the far
        // buildings these houses stand on dry ground between us and the river.
        float y=p.y-WATER_Y;
        float shore=vnp(vec2(p.x*47.,.184),47.);
        float upper=y-5.-39.*shore;
        float stone=1.-smoothstep(-5.,3.,upper);
        float strata=-upper*.071;
        float bricks=band(fract(p.x*657.+.5*floor(strata))-.5,.455,.072);
        float stepDown=band(fract(strata)-.52,.405,.105);
        vec3 landing=ink+blue*(.079+.129*bricks*stepDown+.036*brush);
        float lipStone=band(upper+4.,4.,3.);
        landing+=mix(blue,ember,.215)*lipStone*.46;
        float court=1.-smoothstep(-87.,-41.,upper);
        float wet=vnp(vec2(p.x*354.,floorY*.175),354.);
        vec3 pavement=ink+blue*(.22+.22*wet);
        pavement+=ember*(.04+.31*wet)*exp(-abs(upper+69.)*.013)*quarter;
        pavement+=vec3(.83,.776,.66)*catchLight*wet*.48;
        float bend=fract(p.x*7.+.02);
        float bank=1.-smoothstep(.09,.16,bend)+smoothstep(.52,.6,bend);
        lit=mix(lit,mix(landing,pavement,court),stone*bank);
        mask*=smoothstep(-4.,6.,upper);
      }
      if(j==1) lit=tower(lit,d,ink,blue,ember,wave);
      if(j==1) {
        // Stone bank follows the river, with an unbroken walkway below the
        // slatted shopfronts. Deck and piles use the same plane in reflection.
        float lift=p.y-WATER_Y;
        float garden=vnp(vec2(p.x*110.,3.41),110.);
        float cypress=vnp(vec2(p.x*475.,.957),475.);
        float fleck=vn(vec2(p.x*2650.,p.y*.032));
        float tangle=.48*garden+.38*cypress+.14*fleck;
        float plant=lift-55.-(99.+240.*garden)*tangle;
        float shade=1.-smoothstep(-8.,6.,plant);
        vec3 brushwood=mix(ink,blue,.07+.41*tangle*fleck);
        brushwood+=vec3(.026,.085,.053)*cypress+
          mix(ember,blue,.28)*.23*band(plant+11.,13.,9.)*fleck;
        lit=mix(lit,onBank(brushwood,deep,floorY,wave),shade);
        float quay=1.-smoothstep(45.,51.,lift);
        float seam=band(fract(cell*8.+.52*floor(lift*.051))-.5,.437,.075);
        vec3 path=ink+blue*(.18+.15*seam+.061*floor(lift*.042));
        path+=mix(blue,ember,.31)*band(lift-43.,3.2,3.)*.73;
        lit=mix(lit,onBank(path,deep,floorY,wave),quay);
        mask*=smoothstep(46.,52.,lift);
      }
      // The tower and train cross empty sky too. A hidden wall has
      // no roof, panes or reflected lights to resolve on this ray.
      if(mask>0.) {
        float roofInk=.32+.24*seed.y+.16*phase+.062*end+.28*through;
        float tile=band(fract(course*16.)-.5,.118,clamp(aa*11.,.08,.45));
        float rows=band(fract(through*27.)-.5,.12,clamp(aa*15.,.1,.44));
        x=returnX;
        ax=abs(x);
        cut=eave+grade*.068;
        float across=x*(2.*step(.5,fract(3.7*seed.x+.9*seed.y))-1.);
        float returnWall=smoothstep(.51-aa,.51+aa,across)*wall;
        vec3 face=ink+blue*.084;
        face+=blue*(.14+.15*seed.y)*returnWall;
        face=mix(face,blue*roofInk*(.81+.19*tile-.28*rows)+ink*.32+
          (.086+.105*phase)*hip*uMistA,roof);
        face+=mix(uMistB,uMoonCol,.26)*(.135+.21*seed.x)*edge;
        face+=blue*.07*hip;
        // Each floor can be awake or asleep. The paper, lintel and fretwork
        // use one footprint in world space and antialias separately.
        float line=-cut/span;
        float level=floor(line);
        float bay=x*(j==2?6.:(j==0?3.:2.));
        float winSeed=h12(vec2(floor(bay)+8.*seed.y,level+seed.x*17.));
        float sash=band(fract(bay)-.5,.37,min(.42,aa*3.));
        float wY=fract(line)-.58;
        float paper=band(wY,.24,aa/span)*sash*wall;
        float beam=step(1.5,k)*band(wY,.022,aa/span)*.57;
        float post=step(1.5,k)*band(fract(bay)-.5,.036,aa*4.)*.78;
        float room=smoothstep(.26,.84,h12(vec2(level*.28+seed.x*8.,seed.y*3.)));
        float warm=smoothstep(.45-.14*cityLight,.81,winSeed)*(.21+.79*room);
        warm*=.36+.198*k;
        float quiet=.013+.046*cityLight;
        vec3 lamp=mix(blue*1.45,ember,smoothstep(.15,.49,room+.16*seed.y));
        face+=lamp*(paper*(quiet+warm*.98)*(1.-beam)*(1.-post)+(.22*warm+.04)*exp(-4.6*abs(wY))*wall);
        face*=1.-.50*band(wY+.44,.07,aa/span)*wall;
        face*=1.-.52*returnWall;
        if(j>0) {
          // The dining rooms on the Kamo have three split cloth leaves,
          // six timber bays and just one paper lamp beside the opening.
          float openLate=smoothstep(.20,.77,seed.y);
          float sill=cut+.498;
          float shop=band(sill-.150,.150,aa)*wall;
          float entry=across+.14;
          float leaf=entry*3.+.5;
          float cloth=fract(leaf);
          float bars=band(fract(leaf*2.)-.5,.094,min(.42,aa*8.));
          float grill=band(entry,.5,aa*1.4)*(1.-.73*bars);
          float apron=band(sill-.225,.072,aa)*band(cloth-.5,.43,aa*4.)*
            band(entry,.5,aa*1.4);
          vec3 dye=mix(blue*vec3(.6,1.2,1.46),vec3(.64,.102,.038),step(.56,seed.x));
          vec3 roomLight=mix(ember,uGlow,.25);
          face=mix(face,ink+roomLight*(.041+.92*openLate)*grill,shop);
          face=mix(face,dye*(.25+.24*cloth),apron*shop*openLate);
          float beamY=band(sill-.309,.018,aa)*wall;
          face+=mix(ember,blue,.46)*beamY*.42;
          // Where the shop floor clears the water, look beneath the deck
          // between two dark posts. The reflected mask uses this same cut.
          if(j==1) {
            float deckY=ledge-.514*size-WATER_Y;
            float terrace=step(.47,seed.y)*step(30.,deckY)*step(deckY,216.);
            float pier=band(ax-.61,.073,aa*1.3);
            float below=1.-smoothstep(-.048-aa,-.048+aa,sill);
            mask*=1.-terrace*below*(1.-pier);
            face=mix(face,ink+blue*.13,terrace*below);
            face+=ember*.5*terrace*band(sill+.016,.017,aa)*wall;
          }
          float lanternX=(across-.64)*.5;
          float radiusL=j==1?.058:.043;
          vec2 loc=vec2(lanternX,(sill-.182)*.72);
          float reach=length(loc);
          float hung=.19+.81*openLate;
          float lantern=(1.-smoothstep(radiusL-aa*.52,radiusL+aa*.52,reach))*wall;
          float caps=band(lanternX,.032,aa*.52)*band(abs(loc.y)-radiusL,.007,aa*.68);
          float tassel=band(lanternX,.006,aa*.48)*band(sill-.276,.035,aa);
          vec3 wick=mix(vec3(1.,.148,.036),ember,step(.57,seed.x));
          face+=wick*.62*exp(-12.*reach)*wall*hung;
          face=mix(face,(wick*(1.03-.33*abs(loc.y)/radiusL)+uGlow*.15)*hung,lantern);
          face=mix(face,ink,max(caps,tassel)*wall);
          // The same train position drives the roof, windows and paving.
          face+=vec3(.95,.84,.51)*catchLight*(.46*roof+.67*edge+.21*wall);
          vec3 timber=mix(ink,vec3(.10,.062,.047),.46);
          float columns=band(fract(x*3.8)-.5,.048,aa*5.);
          float join=band(cut+.084,.014,aa);
          face=mix(face,timber,(.62*columns+.33*join)*wall);
        }
        // Two-storey timber work has a shallow awning at the first
        // floor and a balcony casting a shadow on the room below.
        float sillY=cut+.308;
        float awning=band(sillY,.026,aa)*band(frontX,.95,aa);
        float strand=band(fract(13.*x)-.5,.082,aa*7.);
        float fence=band(sillY-.092,.042,aa)*strand+
          band(sillY-.132,.007,aa)+band(sillY-.056,.012,aa);
        face=mix(face,ink+blue*.075,wall*min(1.,fence)*smoothstep(.41,.66,seed.x));
        face=mix(face,ink+blue*(.118+.057*strand),awning*wall);
        face+=mix(blue,ember,.22)*.32*band(sillY+.008,.006,aa)*wall;
        face*=1.-.53*exp(-abs(eave+.021)*21.)*wall;
        vec3 tiles=face;
        // Far houses dissolve into smoke-blue air. No layer is tied to the display.
        face=mix(tiles,blue,.238-.096*k);
        face*=.54+.131*k+.158*quarter;
        if(j==0) {
          // A sheltered arcade along the far bank. The lower windows
          // gather in pairs, with an unlit doorway between them.
          float lineY=p.y-WATER_Y;
          float quay=smoothstep(17.,95.,lineY);
          float service=smoothstep(.18,.74,seed.y);
          float counter=band(lineY-78.,28.,9.)*wall;
          float screens=band(ax-.34,.225,aa*1.55);
          vec3 broth=mix(ember,uGlow,.16);
          face=mix(face,ink+blue*.14+broth*screens*(.075+.59*service),counter);
          face+=broth*(.08+.46*service)*band(lineY-37.,7.,7.)*wall;
          float signLamp=band(across-.64,.118,aa*1.3)*band(lineY-123.,34.,10.)*wall;
          face+=signLamp*mix(ember,blue*1.45,step(.72,seed.x))*.93*step(.29,seed.x);
          // Warm grilles behind the projecting dark timbers and narrow
          // copper ridges bring the lamps down to the river walk.
          float bays=band(fract(x*3.1)-.5,.29,aa*2.8);
          float shoji=bays*band(lineY-78.,26.,12.)*wall;
          float eaveShade=band(lineY-132.,8.,12.)*wall;
          face+=broth*(shoji*.246+.117*exp(-abs(lineY-83.)*.012))*service;
          face*=1.-.55*eaveShade;
          face=mix(blue*.38,face,.78+.17*quay);
          float wood=smoothstep(43.,136.,lineY);
          mask*=.68+.32*wood;
        }
        // Coarser wind on the reflected parcels is periodic across north.
        float ripple=vnp(vec2(84.*p.x, 4.*wave.z-uT*.19),84.);
        if(j<2) face=onBank(face,deep+blue*.07*ripple,floorY,wave);
        if (j==2) {
          float glow=exp(-abs(cut+.234)*14.);
          float chairs=band(fract(across*5.+.41)-.5,.315,aa*3.2);
          face+=ember*(.67*chairs*band(cut+.223,.041,aa)+.15*glow)*wall*
            smoothstep(.2,.6,.62*quarter+.38*seed.y);
          face+=mix(blue,ember,.21)*.24*roof*edge;
        }
        lit=mix(lit,face,mask*.99);
      }
      if(j==2 && floorY<-530.) {
        // A broken canopy on the lower terrace. Three frequencies keep
        // the crowns organic, the same twigs visible on the way back.
        float garden=vnp(vec2(p.x*38.,4.316),38.);
        float grove=vnp(vec2(p.x*171.,8.412),171.);
        float y=floorY-WATER_Y+71.;
        float leaf=vnp(vec2(965.*p.x,y*.044),965.);
        float twig=vnp(vec2(2921.*p.x,y*.13),2921.);
        float shiver=.61*leaf+.39*twig;
        float hill=(garden*.87+.54*grove-.544)*395.;
        float top=hill+98.*(shiver-.485);
        float fringe=1.-smoothstep(top-4.,top+4.,y);
        float mulch=shiver*shiver*(.15+.85*exp(-.012*abs(y-top)));
        vec3 canopy=ink*.64+(vec3(.012,.13,.095)+blue*.275)*mulch;
        canopy+=mix(blue,ember,.425)*.23*mulch*mulch;
        lit=mix(lit,canopy,fringe*smoothstep(-5.,44.,hill));
      }
      if(j==1) {
        // The viaduct and all five cars occupy the very same reflected track.
        vec2 way=townArc(d,7690.);
        float levelY=way.y;
        way=onWater(way,7690.,wave);
        float along=way.x*TAU_TOWN*7690.;
        float z=way.y+773.;
        float trainX=mod(along-uT*245.+11450.,TAU_TOWN*7690./4.);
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
        float warmth=h12(vec2(floor(trainX/258.),floor(car/29.)));
        float lamps=band(z-5.,12.,3.)*pane*train;
        // The carriages carry small pools of light, dark vestibules
        // and a pale band of reflected river on the stainless body.
        vec3 cabin=mix(ember,vec3(1.,.88,.68),warmth*.86);
        lit+=lamps*cabin*(.54+.44*warmth)+blue*.22*steel;
        lit+=ember*train*(.078*exp(-.031*abs(z))+.148*band(z+25.,4.,3.));
        lit+=mix(blue,uMistA,.52)*.593*train*band(z-25.,3.,3.);
        float cone=smoothstep(1241.,1277.,trainX)*exp(-.009*abs(trainX-1263.)-
          .025*abs(z+9.+.09*(trainX-1263.)));
        lit+=vec3(.95,1.,.94)*(.86*headlight+.306*cone);
        float tail=exp(-length(vec2(trainX-25.,z+12.))*.053);
        lit+=ember*.117*train*exp(-.011*abs(z+92.));
        lit+=vec3(.79,.091,.048)*tail;
        lit=onBank(lit,crossing,levelY,wave);
      }
    }
    return mix(color,lit,keep);
  }
  /* one layer of the cloud sea: long islands that follow the ring, drifting */
  vec4 layer(vec3 d, int i){
    float fi = float(i); if (d.y > -0.015 || (uOver<=0. && d.y>=-.205)) return vec4(0.);
    float t = (LY[i] - uStreetY)/d.y; if (t <= 0.) return vec4(0.);
    vec2 h = uEye.xz + d.xz*t; float r = length(h), a = atan(h.x, h.y);
    if (r <= 1100. || r >= 9800.) return vec4(0.);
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
    vec3 hzc = ramp(pow((1.-smoothstep(-0.449,-0.279,e)), 0.85));
    // One continuous trip through the same medium in either direction.
    // At full altitude neither the city nor the near fog needs a sample.
    float farSky=ascent();
    float rising=smoothstep(.04,.97,uVoyage.x)*(1.-farSky);
    capital*=1.-rising;
    if (uMode > 0.5) {
      if (farSky >= 1. || rising>=1.) { o=vec4(0.); return; }
      float fa = (1. - smoothstep(-0.385, -0.305, e))*near*rim;
      vec3 c = hzc*fa; float al = fa;
      for (int i=3;i<6;i++){ vec4 m = layer(d, i); m.a *= rim*(1.-smoothstep(0., 0.35, uOver)); c = c*(1.-m.a) + m.rgb*m.a; al = al*(1.-m.a) + m.a; }
      o = vec4(c*(1. - 0.55*uDim), al)*(1.-rising)*(1.-farSky)*(1.-.82*capital)*(1. - uZen*0.97*(1. - smoothstep(-0.38, -0.22, e))); return;   // (uZen: in the farthest view of the stars the near haze, too, is only a rim round the horizon)
    }
    vec3 distant = vec3(0.);
    if (farSky > 0.) distant=altitude(vUv)*(1.-.55*uDim);
    if (farSky >= 1.) { o=vec4(distant,1.); return; }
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
    // Reserve the original sample for the printed sky and riverbank.
    float timber = grain;
    if (openSky > 0.) {
      // Estimate both angular footprints on the curved near shell.
      // At a grazing bearing the strip must still break into grains.
      vec2 comb = vec2(dot(front.xz,vec2(.623,-.782)),front.y+.32*back.z);
      vec2 threads = comb*vec2(506.,633.)+vec2(5.*cl,-4.*w);
      float stride = max(length(dFdx(threads)),length(dFdy(threads)));
      float fine = vn(threads);
      grain = mix(grain,fine,.66*(1.-smoothstep(.55,1.25,stride)));
    }
    float writing = mix(.22+.78*smoothstep(.052,.30,focus),
                        .19+.81*smoothstep(.035,.23,abs(e)),uZen);
    // A life-size cut parts the light in its own projected space.
    // The field returns through the same aperture on the way back.
    vec2 offset = (px-uCut.xy) / max(vec2(1.),uCut.zw);
    float shade = uPresence * (1.-smoothstep(.3,1.68,length(offset)));
    writing *= 1.-.56*shade;
    float above = mix(smoothstep(-.16,.12,e),smoothstep(-.43,-.20,e),uZen);
    float light = writing*above*(1.-.48*uDim);
    float field = 1.-smoothstep(.004,.018,max(fwidth(front.x),max(fwidth(front.y),fwidth(front.z))));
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
      // Azimuth is encoded as complex pairs on two sky shells. The
      // winding of the distant luminous bank is distinct from the near
      // filaments. No texture repeats across the meridian or at a pole.
      vec2 p2=turnSum(back.xz,back.xz);
      vec2 p3=turnSum(p2,back.xz);
      vec2 p5=turnSum(p3,p2), p7=turnSum(p5,p2);
      vec2 n2=turnSum(front.xz,front.xz);
      vec2 n3=turnSum(n2,front.xz);
      vec2 n5=turnSum(n2,n3);
      float high = .247+.147*p5.y+.059*dot(p7,vec2(-.72,.69));
      float low = .136+.119*n5.y+.034*n3.x;
      // Layer the scales in the direction of the flow. Coarse folds
      // break the form, two finer ridges catch powder on the light side.
      float shear = dot(p3,vec2(.47,.28))+.78*back.y;
      float ribs=(back.y-high)*2.2;
      float eddy=vn(vec2(shear*7.+w*3.1,ribs*7.+cl*2.8));
      float stone=shear+.079*cl, bed=ribs+.098*w+.096*eddy;
      float vein=vn(vec2(stone*29.+3.*eddy,bed*29.+3.*w+uT*.003));
      float lace=vn(vec2(stone*86.+1.4*eddy,bed*86.+1.4*vein));
      float plume = .25*w+.25*cl+.27*eddy+.15*vein+.08*lace;
      float silk=vn(vec2(stone*110.+3.41*plume,bed*157.+4.2*eddy));
      float arc=back.y-high+.248*(plume-.49)+.019*(grainLife-.5)+.009*(silk-.5);
      float shelf=riverW(arc,.092,.133);
      float yarn=riverW(arc-.021,.018,.037);
      float peak=riverW(arc+.016-.021*vein,.012,.014);
      float tails=riverW(arc-.069-.039*(vein-.5),.012,.009);
      float hollow=front.y-low+.123*(cl-.5)+.092*(w-.5)+.024*(eddy-.5);
      float shred=vn(vec2((n3.x+.52*front.y)*45.+3.*w,hollow*135.+3.*cl));
      float split=hollow+.009*(shred-.5);
      float shadow=riverW(split,.016,.037);
      float tendril=riverW(split+.014,.003,.007)*shred;
      float ledge=riverW(split-.024,.008,.013);
      float depth=smoothstep(.31,.73,plume);
      float powder=smoothstep(.21,.89,.64*vein+.36*lace);
      float grains=mix(.55,.22*lace+.78*grainLife,field);
      float energy=.61+.36*rich+.31*p7.y+.12*silk;
      vec3 blue=mix(uC3,uRiver.rgb,.125);
      vec3 shellBlue=mix(uMistA,blue,.58);
      vec3 gas=mix(shellBlue,uRiver.rgb,.17);
      vec3 skyGold=mix(uGlow,uMistM,.25+.24*p7.x);
      vec3 fibres=mix(gas,skyGold,smoothstep(.392,.694,plume+.15*p5.x-.1*cl));
      float burst=(.43+.52*powder+.39*grains)*(.52+.71*depth);
      vec3 rear=blue*(.26+.39*depth)*shelf+gas*.131*yarn;
      rear+=fibres*(.29*yarn+.24*peak+.16*tails)*burst*energy;
      rear+=skyGold*smoothstep(.73,.937,grains)*(.49*yarn+.28*shelf)*(.6+powder);
      rear+=gas*riverW(arc+.031+.064*(eddy-.41),.015,.007)*(.19*powder+.16*silk)*depth;
      float clearAir=smoothstep(-.088,.188,back.y);
      vec3 canvas=mix(old,c,.45);
      canvas*=1.-light*clearAir*(.24+.21*(1.-plume));
      canvas+=rear*light;
      canvas*=1.-(.52+.27*shred)*shadow*light;
      canvas+=light*(blue*.54*ledge*(.2+powder)+skyGold*.29*tendril+gas*.21*riverW(split+.061,.039,.026)*depth);
      c=canvas;
    }
    vec3 newSky = mix(c,uC0,.27*shade);
    grain = timber;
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
    for (int i=0;i<4;i++){ if (uGl[i].w > 0.) { vec2 q = (px - uGl[i].xy)/uGl[i].z; vec2 aq = abs(q); if (aq.x < 0.5 && aq.y < 0.5) gly += uGl[i].w*(1.-smoothstep(.36,.5,max(aq.x,aq.y)))*textureLod(uRad, uGc[i].xy + (q + 0.5)*uGc[i].z, uGc[i].w).r; } }
    c += ((uC3*0.62 + uMistA*0.07)*fam*(0.56 + 0.44*smoothstep(0.30, 0.80, cl)) + mix(uC3*1.35, uMistA, 0.30)*gly*(0.62 + 0.38*smoothstep(0.25, 0.75, w)))*up;
    float st = vn3(vec3(d.x*3.5, e*130., d.z*3.5)) - .5;
    c *= 1. + 0.085*st*smoothstep(-0.26, 0.26, e);
    /* the moon: its light is a graded halo printed into the sky (the disc itself is cut at full resolution, with the stars) */
    float md = length(d - uMoon);
    float mo = max(md - uMoonR, 0.)/uMoonR;
    c += (uMoonCol*0.26*exp(-pow(mo/0.85, 1.25)) + mix(uMoonCol, uC3*1.35, 0.78)*(0.17*exp(-pow(mo/3.1, 1.15)) + 0.045*exp(-md*md/0.22)))*up*(1.-uOver);   // bokashi: cream close to the disc, then the sky's own lighter blue
    c = mix(c, max(c*0.42, uC2*0.44*smoothstep(0.10, 0.55, e)), uDim*smoothstep(-0.32, -0.117, e));   // high up, where the sky is darkest, an open pattern keeps the look's own blue under it
    c += uGlow*0.10*(1.-smoothstep(-.30,-.13,e))*(1.-hz);
    float ovz = max(uOver, uZen);   // (uZen: the farthest view of the stars, straight up; there too the sea is only a rim round the horizon. 0 in every other order)
    c = mix(c, mix(uC1, uC0, 0.35 + 0.35*ovz), (1.-smoothstep(mix(-.92,-.50,ovz),mix(-.40,-.16,ovz),e))*mix(0.55, 0.97, ovz));   // under the ring the deep sky goes on
    for (int i=0;i<3;i++){ vec4 m = layer(d, i); c = mix(c, m.rgb, m.a*rim*(1.-0.5*uDim)); }
    c = mix(c, hzc, hz);
    for (int i=3;i<6;i++){ vec4 m = layer(d, i); c = mix(c, m.rgb, m.a*rim); }
    c *= 1. - 0.55*uDim*(1.-smoothstep(-.26,-.06,e));   // while a word is open the sea steps back with the sky
    if (uZen > 0.) c = mix(c, mix(mix(uC2, uC1, 0.35), uC0, (1.-smoothstep(-.92,-.24,e)))*(1. + 0.10*(cl - 0.5)), uZen*0.96*(1.-smoothstep(-.38,-.22,e)));   // the farthest view of the stars: the sea of clouds is a narrow rim round the horizon; beyond it the sky's own indigo goes on, deepening outward
    vec3 quarter=townBelow(c,d,capital,grain);
    // Preserve the penumbra under the reading plane, even at the water line.
    float page=mix(1.,.46,smoothstep(-.245,-.102,e));
    c=mix(c,quarter,page);
    if (rising>0.) {
      // Passing through a family the valley remains near enough to
      // see the water between streets. Only a whole word sees the limb.
      vec3 dome=vec3(0.);
      if (uVoyage.y<1.) {
        dome=lanterns(c,d,grain);
        if (d.y<-.024 && d.y>-.66) {
          vec3 ink=uC0*.65+uC1*.15, blue=vec3(.109,.226,.445), ember=vec3(1.,.415,.162);
          dome=tower(dome,d,ink,blue,ember,vec3(0.));
        }
      }
      if (uVoyage.y>0.) dome=mix(dome,nightSide(c,d,grain),uVoyage.y);
      dome*=1.-.48*uDim;
      // The horizon can cross type during tilt, on a short screen, or
      // where a longer reading has to shift sideways. Feather only excess
      // light around the measured baseline instead of clipping the text.
      vec2 away=abs(px-uReading.xy);
      float gap=length(vec2(max(0.,away.x-uReading.z),away.y));
      float reserve=(1.-smoothstep(12.,68.,gap))*uReading.w;
      float peak=max(dome.r,max(dome.g,dome.b));
      dome*=mix(1.,min(1.,.218/max(peak,.001)),reserve);
      c=mix(c,dome,rising);
    }
    if (farSky > 0.) c=mix(c,distant,farSky);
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
    return has*(1.-smoothstep(r*.30,r,dist))*tw*(0.30+0.70*h12(sd+11.));
  }
  void main(){
    vec3 c = texture(uSky, vUv).rgb;
    float farSky=ascent();
    if (farSky >= 1.) { o=vec4(c,1.); return; }
    vec3 lightFromSky=c;
    vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    vec3 d = normalize(uFwd*uF + uRight*(px.x-uPP.x) + uUp*(uPP.y-px.y)); gF = uF;
    if (uStereo > 0.) { vec2 q = vec2(px.x-uPP.x, uPP.y-px.y)/(2.*uFs); d = normalize(mix(d, normalize(uFwd*(1.-dot(q,q)) + (uRight*q.x + uUp*q.y)*2.), uStereo)); gF = mix(uF, uFs*2./(1. + max(dot(d, uFwd), -0.6)), uStereo); }   // (the wide eye magnifies toward its edge: the measure of a pixel is taken where the star is, so a star is round and small out to the rim and never a flake)
    float e = d.y, arm = riverW(riverD(d), 0.085, 0.060)*smoothstep(-0.16, 0.06, e)*riverCalm(d);
    float fade = max(smoothstep(-.294,-.207,e), 0.5*uZen*(1.-smoothstep(-.42,-.25,e)));   // (uZen: in the farthest view of the stars the night, with its dust of stars, goes on beyond the rim of cloud)
    float s = stars(d, uN[0], 1., 0.55, uT)*0.50 + stars(d, uN[1], 2., 0.58, uT)*0.82 + stars(d, uN[2], 3., 0.66, uT)*1.15;
    /* in the river: a dense arm of pearl, touched by the realm's pigment, and a few flecks of amber */
    vec3 rs = vec3(0.);
    if (arm > .0001) rs = (mix(uStar, mix(vec3(0.93,0.95,1.), uRiver.rgb, 0.25), 0.55)*(stars(d, uN[3], 4., 0.70, uT)*0.52 + stars(d, uN[5], 6., 0.5, uT)*0.34) + vec3(1.,0.70,0.32)*stars(d, uN[4], 5., 0.16, uT)*1.05)*arm;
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
    o = vec4(mix(c, lightFromSky, farSky), 1.);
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
    vec2 px = abs(vMisc.zw)*exp2(lod);
    vec2 lo = min(vBox.xy, vBox.zw) + px*0.5, hi = max(vBox.xy, vBox.zw) - px*0.5;
    vec2 uv = clamp(vUv, lo, hi);
    vec2 s = samp(uv, lod);
    if (lod > 0.8) { vec2 r = px*0.9; s = s*0.36 + 0.16*(samp(clamp(uv+r, lo, hi), lod) + samp(clamp(uv-r, lo, hi), lod) + samp(clamp(uv+vec2(r.x,-r.y), lo, hi), lod) + samp(clamp(uv+vec2(-r.x,r.y), lo, hi), lod)); }
    /* a margin of sky (the order of the stars only; vMark.a is -1 for it and never negative otherwise): the glyph, widened by a few px, painted in the sky's own colour at this place.
       It lies over the lines and under the writing, so a line that meets a character passes behind it */
    if (vMark.a < -0.5) { vec2 bq = abs((vUv - vBox.xy)/(vBox.zw - vBox.xy) - 0.5) - vMark.xy;   // (vMark.xy: half the glyph's own box, as a part of the rectangle)
      float kc = max(smoothstep(0.03, 0.20, max(s.r, s.g)), step(0.001, vMark.x)*(1. - smoothstep(-0.035, 0.035, max(bq.x, bq.y))))*vCol.a*msk; o = vec4(texture(uSkyT, vec2(gl_FragCoord.x/uResW, gl_FragCoord.y/uResH)).rgb*kc, kc); return; }
    if (vMisc.z < 0.) {
      // Stamped type uses a negative x texel size to opt into leaf.
      // Derive the lip from the actual two-channel edges. The annotation
      // defines where the component changes alloy, never an inferred box.
      vec2 f=(vUv-vBox.xy)/(vBox.zw-vBox.xy);
      vec2 u=vec2(px.x*1.07,0.), v=vec2(0.,px.y*1.07);
      vec2 toward=samp(clamp(uv+u,lo,hi),lod)+samp(clamp(uv+v,lo,hi),lod);
      vec2 away=samp(clamp(uv-u,lo,hi),lod)+samp(clamp(uv-v,lo,hi),lod);
      float lip=clamp(.68*dot(toward-away,vec2(1.)),-1.,1.);
      float position=f.y+.168*f.x+.052*uFwd.x-.046*uFwd.z;
      float polish=exp(-pow(abs(position-.42)*11.2,2.));
      float seam=exp(-pow(abs(position-.808)*29.,2.));
      float silk=fract(52.982*fract(dot(floor(f*vec2(134.2,178.3)),vec2(.06711056,.00583715))));
      // Polished facets catch the same cool sky and warm lamps as the
      // family above. An arriving letter carries the light of its entry.
      float gilded = vMisc.w < 0. ? 1. : 0.;
      float sky = .408+.152*sin(3.8*f.x+uFwd.y*.57)+.231*f.x;
      float ridge = smoothstep(sky-.016,sky+.006,position);
      float band = exp(-27.*abs(position-sky));
      vec3 blue = mix(vec3(.54,.801,.937),vec3(.932,.986,1.),.32+.46*ridge+.19*polish);
      vec3 gold = mix(vec3(1.055,.712,.326),vec3(1.025,.917,.666),.19+.54*ridge+.27*polish);
      vec3 face=mix(blue,gold,gilded);
      float polishLine=.124*band+.082*polish+.053*seam;
      face=face*(.902+.048*silk+.217*lip+polishLine);
      face+=vec3(1.,.906,.719)*(.14*max(lip,0.)+.162*band);
      face=mix(colr,face,isLight*(1.-onMoon));
      float cover = min(1.,s.r+s.g)*msk*keep*vCol.a;
      o=vec4(face*cover,cover);
      return;
    }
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
  uniform vec4 uBayLight;
  uniform sampler2D uInset;
  uniform vec4 uEngrave;
  float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
  void main(){
    if (vB < -1000.) {
      // A cast shadow and two different light sources on one cut.
      // The water gives the base a cool fill, the high edges catch gold.
      vec2 p = vS.xy / max(.001,vS.z);
      float realm = mod(floor(.5-vB),100.);
      vec2 pixel=max(fwidth(p),vec2(.00001));
      vec3 lamp=mix(vec3(1.,.62,.214),uBayLight.rgb,.27+.73*uBayLight.a);
      vec3 day=mix(vec3(.49,.86,1.),uBayLight.rgb,uBayLight.a);
      vec3 steel=mix(vec3(.29,.49,.71),uBayLight.rgb,uBayLight.a);
      vec3 plate=vCol.rgb;
      vec3 dark=plate*.12;
      // One burnished lip, a dark reveal and a single run of lit rooms.
      // Widths are integrated across a pixel as the side turns away.
      if (vB < -1299.) {
        float v=clamp(p.y,0.,1.);
        float a=clamp(pixel.y*.36,.022,.36);
        float sheen=1.-smoothstep(.04,.32+a,abs(v-.32));
        float high=clamp(dot(plate,vec3(.25,.51,.24)),.04,1.);
        vec3 bronze=mix(day*.78,lamp,.33+.38*high);
        vec3 ridge=dark+bronze*(.1+.66*high)*(1.+.59*sheen);
        o=vec4(ridge*vCol.a,vCol.a);
        return;
      }
      if (vB < -1199.) {
        float v=clamp(p.y,0.,1.);
        float aa=clamp(pixel.y*.68,.009,.26);
        float bright=clamp(dot(plate,vec3(.57,.91,.42)),0.,1.);
        float high=1.-smoothstep(.006,.054+aa,abs(v-.128));
        float bounce=.22+.78*smoothstep(.28,.94,v);
        vec3 bed=mix(plate*.76,steel*.19,.15)*(.87-.53*smoothstep(.19,1.,v));
        bed+=day*(.12+.4*bright)*exp(-v*10.);
        bed+=lamp*(.072+.077*bright)*bounce;
        bed+=mix(lamp,day,bright)*(.018+.21*bright)*high;
        // A quiet cadence of recessed windows along the exposed wall.
        // They sit below the bevel and vanish before getting subpixel.
        float run=p.x*33.;
        float along=abs(fract(run)-.5);
        float a=clamp(pixel.x*14.,.009,.41);
        float close=(1.-smoothstep(.08,.21,pixel.y))*(1.-smoothstep(.016,.038,pixel.x));
        float bay=1.-smoothstep(.18-a,.2+a,along);
        float pane=1.-smoothstep(.039-aa,.058+aa,abs(v-.62));
        float light=h21(vec2(floor(run),realm+.21));
        float windowLight=smoothstep(.68,.8,light);
        vec3 room=mix(bed*.67,lamp*(.64+.52*light),windowLight);
        bed=mix(bed,room,bay*pane*close*.85);
        bed+=lamp*(windowLight*close*.16)*exp(-14.*abs(v-.62)-4.*along);
        o=vec4(bed*vCol.a,vCol.a);
        return;
      }
      // The broad pools belong to the sky and city. Local tool marks have
      // no authority over the shape of the gilding. As the plane rolls the
      // reflection slips across it, while wood, lacquer and silk stay put.
      vec2 q=p-vec2(.5);
      vec2 tilt=clamp(vec2(dFdx(vS.z),dFdy(vS.z))/pixel,vec2(-.45),vec2(.45));
      float neutral=uBayLight.a;
      float bloom=vn(p*vec2(3.7,3.1)+realm*1.3);
      float cloud=vn(p*vec2(7.,8.)+1.6*bloom);
      float tooth=1.-smoothstep(.002,.01,max(pixel.x,pixel.y));
      vec3 sun=mix(vec3(1.,.815,.491),lamp,.28);
      vec3 moon=mix(vec3(.79,.884,1.),day,.33);
      vec3 alloy; vec2 cut; float foil, polish;
      float ridge=0., throwLight=0.;
      if (realm<.5) {
        alloy=vec3(.875,.526,.356); cut=vec2(.35,.92); foil=.48; polish=.34;
        ridge=sin(267.*p.y+2.*bloom);
      } else if (realm<1.5) {
        alloy=vec3(.42,.55,.83); cut=vec2(-.8,.67); foil=.27; polish=.57;
        ridge=sin(182.*dot(p,vec2(.57,1.)));
      } else if (realm<2.5) {
        alloy=vec3(.96,.704,.394); cut=vec2(.63,.79); foil=.68; polish=.32;
        ridge=(vn(p*63.)-.5)*3.;
      } else if (realm<3.5) {
        alloy=vec3(.61,.81,.884); cut=vec2(.16,1.13); foil=.095; polish=.52;
        throwLight=.026*sin(39.*p.y+3.*bloom)+.028*cloud;
        ridge=sin(174.*p.y+1.7*sin(29.*p.x));
      } else if (realm<4.5) {
        alloy=vec3(.267,.53,.552); cut=vec2(.79,.54); foil=.66; polish=.45;
        float curl=5.*sin(6.*p.y+1.19*bloom);
        ridge=sin(p.x*212.+curl+3.9*cloud)+.39*sin(410.*p.x+2.*curl);
      } else if (realm<5.5) {
        alloy=vec3(.765,.322,.35); cut=vec2(-.93,.4); foil=.38; polish=.49;
        ridge=sin(248.*p.x)*cos(171.*p.y);
        throwLight=.017*sin(p.x*37.);
      } else if (realm<6.5) {
        alloy=vec3(.37,.513,.732); cut=vec2(.22,.96); foil=.49; polish=.42;
        ridge=(vn(p*vec2(63.,104.)+2.*cloud)-.5)*2.;
      } else {
        alloy=vec3(.745,.776,.817); cut=vec2(.65,.75); foil=.14; polish=.45;
        ridge=sin(dot(p,vec2(178.,-123.)));
      }
      alloy=mix(alloy,moon*.73,neutral*.81);
      float grain=tooth*(.019*ridge+.044*(vn(p*vec2(86.,153.))-.5));
      float patina=.78*(bloom-.5)+.22*(cloud-.5);
      float faceAngle=dot(q,cut+vec2(.39*tilt.y,-.19*tilt.x))+.5*tilt.x-.41*tilt.y;
      float fold=faceAngle+.068*patina+throwLight;
      float sky=exp(-abs(fold+.14)*5.9);
      float key=exp(-abs(fold+.136)*24.);
      float reflection=smoothstep(.11,.63,q.y+q.x*.26-.39*tilt.y);
      float rim=exp(-abs(fold-.23)*13.);
      float seam=dot(q,vec2(.71,.5))+.21*patina-.181;
      float aa=clamp(.8*fwidth(seam),.0007,.042);
      float line=1.-smoothstep(.001,.004+aa,abs(seam));
      float gild=smoothstep(-.008-aa,.008+aa,seam);
      vec3 face=mix(plate,alloy,.84);
      face*=.54+.15*bloom+.19*sky-.21*smoothstep(.0,.17,fold);
      face+=moon*(.13*sky+polish*key+.106*(1.-smoothstep(-.26,-.03,fold)));
      face+=sun*(.17*rim+.145*reflection);
      vec3 gold=sun*(.57+.36*rim+.34*key+.13*bloom+.26*reflection)
        +moon*(.15*sky+.36*exp(-abs(fold-.38)*32.));
      face=mix(face,gold,foil*gild);
      face+=sun*.61*foil*line;
      if (uEngrave.w>1.5 || (uEngrave.w>0. && tooth>.001)) {
        // A gilded edge follows the actual traced calligraphy. Sample
        // height on the plate, before the glyph is tilted into the world.
        vec2 texel=uEngrave.xy;
        vec2 pos=p*uEngrave.z, at=(pos+.5)*texel;
        float depth=42.5*textureLod(uInset,at,0.).r;
        vec2 feather=clamp(pixel*uEngrave.z,vec2(.22),vec2(2.3));
        float width=max(feather.x,feather.y);
        float relief=tooth*(1.-.73*neutral);
        float limit=smoothstep(1.3,4.25,depth);
        vec2 normal=21.25*vec2(
          textureLod(uInset,at+vec2(texel.x,0.),0.).r-textureLod(uInset,at-vec2(texel.x,0.),0.).r,
          textureLod(uInset,at+vec2(0.,texel.y),0.).r-textureLod(uInset,at-vec2(0.,texel.y),0.).r);
        float level=clamp(.53+dot(normal,vec2(.51,.39)+.8*tilt),0.,1.);
        float rounding=1.-smoothstep(.45,3.6,depth);
        float cutLine=1.-smoothstep(.21,.48+width*.69,abs(depth-2.1));
        vec3 metal=face*mix(1.,.38+level*.91,rounding);
        metal+=mix(day,lamp,.47)*rounding*pow(level,6.)*.66;
        metal*=1.-.33*cutLine;

        // Each facade has a few deep window bays and thin joints under
        // the gilding. No opening can cross a counter or a narrow nib.
        vec2 span=vec2(12.,21.);
        vec2 stagger=vec2(2.2+realm*1.6,4.5);
        vec2 panel=pos+stagger;
        vec2 zone=floor(panel/span);
        float phase=h21(zone+vec2(realm,.78));
        float odd=mod(zone.x,2.);
        panel.y+=odd*7.;
        vec2 tile=mod(panel,span);
        float join=1.-smoothstep(.08,.17+width*.86,min(tile.y,span.y-tile.y));
        float unit=1.-smoothstep(.07,.17+width*.82,min(tile.x,span.x-tile.x));
        float joinery=limit*clamp(.42*join+.32*unit,0.,.6);
        metal*=1.+limit*(phase-.5)*.18-joinery;
        float brass=length(abs(tile-.5*span)-(.5*span-1.52));
        float stud=1.-smoothstep(.18,.43+.62*width,brass);
        metal+=lamp*.42*limit*stud;
        float occupied=smoothstep(.56,.75,phase);
        float gallery=abs(tile.x-5.83);
        float door=1.-smoothstep(.95,.98+width,gallery);
        float floorGap=abs(mod(panel.y+1.3,4.2)-2.1);
        float pane=1.-smoothstep(.52,.67+width*.67,floorGap);
        float inside=1.-smoothstep(5.1,6.8,abs(tile.y-10.5));
        float room=limit*inside*door*occupied;
        float warmth=h21(floor(vec2(panel.x/12.,(panel.y+1.3)/4.2)));
        vec3 light=mix(vec3(.054,.142,.2),mix(lamp*1.26,moon,step(.81,phase)),smoothstep(.39,.53,warmth));
        metal=mix(metal,mix(dark,light,pane),room);
        metal+=lamp*.123*limit*inside*occupied*exp(-gallery*.21)*warmth;
        if (uEngrave.w > 1.5) {
          // The second channel contains exact stroke membership. It
          // never changes the silhouette, edge normals or openings.
          float part=smoothstep(.22,.81,textureLod(uInset,at,0.).g);
          float lit=clamp(.84+.13*ridge+.152*cloud+.18*level,0.,1.15);
          vec3 warm=mix(vec3(1.,.39,.089),sun,.46+.31*sky);
          vec3 base=metal*vec3(.46,.59,.67)+day*.126+moon*(.16*level);
          vec3 hot=warm*(lit-.36*joinery)+metal*.21-lamp*join*.13+lamp*stud*.5;
          metal=mix(mix(base,hot,part),metal,.74*room);
          relief=max(relief,.99);
        }
        face=mix(face,metal,relief);
      }
      face=clamp(face*(1.+grain),vec3(.023),vec3(1.));
      o=vec4(face*vCol.a,vCol.a);
      return;
    }
    // The low three bits of -8-vB carry the realm. The rest is a stable
    // family/stroke variation. Neither represents ownership or progress.
    if (vB < -7.5) {
      float id = floor(.5 - vB) - 8.;
      float realm = mod(id,8.);
      float street = floor(id*.125);
      vec2 panel = vS.xy / max(.0001,vS.z);
      // Bays per source unit, pitch, high opening, lattice count.
      vec4 plan;
      vec3 stain;
      if (realm < .5) {          // 人   copper, paired houses
        plan = vec4(2.32,.20,.64,2.); stain = vec3(.64,.32,.18);
      } else if (realm < 1.5) {  // 言   violet, round entrances
        plan = vec4(1.84,.08,.67,3.); stain = vec3(.38,.31,.64);
      } else if (realm < 2.5) {  // 手   amber, tall workshops
        plan = vec4(2.08,.25,.54,4.); stain = vec3(.79,.48,.15);
      } else if (realm < 3.5) {  // 水   turquoise, vaulted bridge
        plan = vec4(1.29,.50,.635,3.); stain = vec3(.11,.56,.63);
      } else if (realm < 4.5) {  // 木   celadon, deep lattice
        plan = vec4(2.41,.32,.62,5.); stain = vec3(.3,.54,.36);
      } else if (realm < 5.5) {  // 糸   mulberry, cloth over the sill
        plan = vec4(2.54,.085,.63,4.); stain = vec3(.54,.19,.36);
      } else if (realm < 6.5) {  // 宀   lapis, wide portals
        plan = vec4(1.47,.22,.74,2.); stain = vec3(.18,.3,.68);
      } else {                   // 一   silver, squared spans
        plan = vec4(2.02,.13,.61,4.); stain = vec3(.59,.64,.7);
      }
      float variant = fract(street*.381966);
      vec2 grid = vec2(panel.x * plan.x * (.94+.14*variant)+.16+.51*variant,
                       (panel.y-.39)*(2./.52));
      vec2 pitch = max(fwidth(grid),vec2(.001));
      float clear = (1. - smoothstep(.33,.78,max(pitch.x,pitch.y))) *
                    smoothstep(.39,.43,panel.y) * (1. - smoothstep(.88,.91,panel.y));
      if (clear <= .001) { o = vec4(vCol.rgb*vCol.a,vCol.a); return; }
      // Draw two unequal houses in a fixed span. Resolve footprints before
      // taking fractions, all the way down to the individual lattice bars.
      float pair = floor(.5*grid.x), across = grid.x-2.*pair;
      float divide = .72+.56*h21(vec2(pair+3.,id+.5));
      float right = step(divide,across);
      float lot = 2.*pair+right;
      float span = mix(divide,2.-divide,right);
      float x = (across-right*divide)/span, y = .5*grid.y;
      float dx = min(.18,.55*pitch.x/span), dy = min(.16,.275*pitch.y);
      float joinery = h21(vec2(lot+.73,id*1.11+3.));
      float evening = h21(vec2(lot+14.1,id+8.7));
      // Default to 藍 when a standalone line program has no palette bound.
      vec3 glow = uBayLight.g>0. ? uBayLight.rgb : vec3(251.,243.,223.)/255.;
      float colour = 1.-uBayLight.a;
      vec3 edge = mix(vCol.rgb,stain,.53*colour);
      vec3 lamp = glow*mix(vec3(1.),vec3(1.,.78,.52),colour)*1.34;
      vec3 cool = mix(glow*.65,edge*1.27,.42);
      vec3 shadow = vCol.rgb*.17;
      // One plan per face. An arch under a bridge is open at the bottom.
      // A door has a sill. A shop has two inhabited floors.
      float side = abs(x-.5), bright = .39+.66*smoothstep(.17,.77,evening+.1*right);
      float thin = 1.-smoothstep(.14,.43,max(dx*plan.w,dy*2.7));
      float rail = 1.-smoothstep(.072-dx*plan.w,.072+dx*plan.w,abs(fract(x*plan.w)-.5));
      float air = 0.;
      vec3 bay;
      if (realm==3. || realm==7.) {
        float arch = realm==3. ? 4.*side*side : smoothstep(.27,.43,side);
        float vault = plan.z-plan.y*arch;
        float openSpan = (1.-smoothstep(.427-dx,.427+dx,side)) *
                         (1.-smoothstep(vault-dy,vault+dy,y));
        float rim = 1.-smoothstep(.028-dy,.028+dy,abs(y-vault-.044));
        float deck = 1.-smoothstep(.041-dy,.041+dy,abs(y-.754));
        float post = smoothstep(.772-dy,.772+dy,y);
        float water = 1.-smoothstep(.023-dy,.023+dy,abs(y-.132));
        float gleam = 1.-smoothstep(.063-dx,.063+dx,abs(x-.26-.49*right));
        bay = mix(edge*.88,shadow,openSpan);
        bay = mix(bay,shadow,deck);
        bay += cool*(rim*.48+water*openSpan*.29);
        bay += lamp*bright*gleam*(deck*.92+openSpan*(water*.71+.13));
        bay = mix(bay,mix(shadow,edge,rail*thin),post);
        air = .72*openSpan*(1.-water)*(1.-gleam)+.47*post*(1.-rail*thin);
      } else if (realm==1. || realm==6.) {
        float gate = realm==1. ? 4.*side*side : max(0.,4.*side-1.);
        float crown = .896-plan.y*gate;
        float shape = realm==1. ? 7.6*side*side+9.*max(0.,y-.417)*max(0.,y-.417) :
                                   max(3.07*side,y/plan.z);
        float aa = min(.51,dx*3.2+dy*2.5);
        float inside = (1.-smoothstep(.96-aa,.96+aa,shape))*smoothstep(.105-dy,.105+dy,y);
        float reveal = 1.-smoothstep(.09-aa,.09+aa,abs(shape-1.15));
        float roof = 1.-smoothstep(.052-dy,.052+dy,abs(y-crown));
        float paper = 1.-smoothstep(.106-dx,.106+dx,abs(x-.348-.304*right));
        float stepLight = 1.-smoothstep(.035-dy,.035+dy,abs(y-.151));
        bay = mix(edge*.79,shadow,inside);
        bay += mix(cool,lamp,right)*inside*bright*(paper*(.97-.47*rail*thin)+.31*stepLight);
        bay += glow*reveal*.31;
        bay = mix(bay,shadow,roof);
        air = inside*(1.-paper)*(1.-stepLight)*.68;
      } else {
        float slope = realm==2. ? mix(x,1.-x,right) : 2.*side;
        float eave = .94-plan.y*slope-.07*joinery;
        float body = 1.-smoothstep(eave-dy,eave+dy,y);
        float tile = 1.-smoothstep(.056-dy,.056+dy,abs(y-eave+.056));
        float cap = 1.-smoothstep(.018-dy,.018+dy,abs(y-eave+.016));
        float door = .32+.36*right;
        float screen = 1.-smoothstep(.214-dx,.214+dx,abs(x-door));
        float low = screen*(1.-smoothstep(.171-dy,.171+dy,abs(y-.26)));
        float high = (1.-smoothstep(.093-dy,.093+dy,abs(y-plan.z))) *
                     (1.-smoothstep(.36-dx,.36+dx,side));
        bay = mix(shadow,edge*.77,(1.-smoothstep(.45-dx,.45+dx,side))*body);
        bay = mix(bay,lamp*bright,low);
        bay = mix(bay,cool*(.13+.68*joinery),high*body);
        bay = mix(bay,shadow,rail*thin*(realm==4. ? .87 : .49));
        if (realm==5.) {
          float cloth = 1.-smoothstep(.124-dy,.124+dy,abs(y-.4));
          bay = mix(bay,edge*1.28,cloth*screen*smoothstep(.02-dx,.02+dx,abs(x-door)));
        }
        vec2 oval = vec2((x+door-1.)/.071,(y-.32)/.15);
        float paper = dot(oval,oval), soft = min(.97,dx*12.+dy*6.);
        float lampK = max(.25+.45*right,joinery);
        bay += lamp*lampK*(.91*(1.-smoothstep(.9-soft,.9+soft,paper))+.19*max(0.,1.-paper*.15));
        bay = mix(bay,shadow,tile);
        bay += edge*cap*.97;
      }
      float alpha = vCol.a*(1.-clear*min(.72,air));
      vec3 col = mix(vCol.rgb,clamp(bay,0.,1.),clear);
      col += glow * clear * .17 * smoothstep(.5,1.,dot(bay,vec3(.32,.62,.06)));
      o = vec4(col*alpha,alpha);
      return;
    }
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
      // The front plane is polished along the brush. Keep its grain in
      // stroke coordinates so the light never swims during a close pass.
      float leafK = smoothstep(1.8,5.,halfW);
      float leaf = vn(vec2(x*9.8 + seed*.47, s*22.5));
      float facet = smoothstep(-.66,.84,x + .18*(hairs-.5));
      float light = smoothstep(.37,.92,.55+.35*cos(7.*s+seed)+.28*(leaf-.5));
      float bevel = 1.-smoothstep(.045,.27,abs(x+.61));
      vec3 gilt = mix(vCol.rgb*vec3(.52,.58,.76),vCol.rgb*vec3(1.12,1.02,.88),facet);
      vec3 gleam = mix(vCol.rgb,vec3(1.,.96,.83),.54);
      gilt = mix(gilt,gleam,.16*leaf+.36*light+.43*bevel);
      gilt += gleam*rim*(.15+.19*light);
      vec3 c = mix(vCol.rgb*(.93+.15*rim)*(.90+.20*hairs),gilt,leafK);
      float a = vCol.a*edge*mix(body*(.90+.10*rim),.72+.28*body,leafK);
      o = vec4(c*a, a); return; }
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
      look: LOOKS[opt.look] ? opt.look : 'hokusai', pal: null, realmInk: RIVER_INK,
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

    const mkTex = (w, h, internal, format, type, filter, wrapMode) => { const t = gl.createTexture(); if (!t) return null; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapMode || gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapMode || gl.CLAMP_TO_EDGE); return t; };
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
      if (first) S.maskDirty = true;
      if (W === S.W && H === S.H && dpr === S.dpr) { if (first && S.onSized) S.onSized(); return real; }
      S.maskDirty = true;
      releaseStars();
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
    // The same two clocks that open the kanji and word also carry the
    // atmosphere. Reading them is pure, including while reversing a move.
    function skyTravel(state, stereo) {
      const whole = clamp(state?.wvK || 0, 0, 1);
      const near = Math.max(whole, clamp(state?.selS?.x || 0, 0, 1));
      const lens = clamp(stereo || 0, 0, 1);
      const lift = smooth(0, 1, near) * lens;
      return [lift, smooth(0, 1, whole) * lens];
    }
    function drawSky(mode, target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, fbo.w, fbo.h); gl.disable(gl.BLEND);
      const { p, u } = P.sky; gl.useProgram(p); const c = S.pal.c, v = S.view || IDENT;
      if (!mode) {
        const note = S.skyReading;
        if (note) gl.uniform4f(u.uReading, note.x, note.y, note.half, note.amount);
        else gl.uniform4f(u.uReading, 0, 0, 0, 0);
        const cut = S.skyCut;
        if (cut) {
          const rx = (cut.right-cut.left)*.5, ry = (cut.bottom-cut.top)*.5;
          gl.uniform4f(u.uCut,cut.left+rx,cut.top+ry,rx+cut.em*.09,ry+cut.em*.09);
          gl.uniform1f(u.uPresence,cut.alpha*smooth(28,100,cut.em));
        } else gl.uniform1f(u.uPresence,0);
        gl.uniform4fv(u.uBanks, api.W?.river?.banks || noBanks);
        gl.uniform4fv(u.uMoments, api.W?.star?.moments || noMoments);
      }
      const [lift,whole] = skyTravel(api.W?.star, S.stereo);
      gl.uniform2f(u.uVoyage,lift,whole);
      gl.uniform2f(u.uRes, fbo.w, fbo.h); gl.uniform2f(u.uPP, S.px, S.py); gl.uniform1f(u.uF, S.F); gl.uniform1f(u.uStereo, S.stereo); gl.uniform1f(u.uFs, S.Fz); gl.uniform1f(u.uZen, S.zen || 0); gl.uniform1f(u.uT, S.reduced ? 0 : S.t); gl.uniform4fv(u.uRiver, S.river); gl.uniform1f(u.uMode, mode); gl.uniform1f(u.uDim, S.dim.x); gl.uniform1f(u.uOver, v.over);
      gl.uniform3fv(u.uFwd, v.fwd); gl.uniform3fv(u.uRight, v.right); gl.uniform3fv(u.uUp, v.up);
      // The roofs and cloud decks fall away during the climb. Keep the
      // celestial shells in the same frame as the ink and its pick rays.
      gl.uniform3fv(u.uEye, v.eye);
      gl.uniform1f(u.uStreetY, v.eye[1]+1060*lift+550*whole);
      gl.uniform3fv(u.uC0, c[0]); gl.uniform3fv(u.uC1, c[1]); gl.uniform3fv(u.uC2, c[2]); gl.uniform3fv(u.uC3, c[3]); gl.uniform3fv(u.uMistA, S.pal.mistA); gl.uniform3fv(u.uMistM, S.pal.mistM); gl.uniform3fv(u.uMistB, S.pal.mistB); gl.uniform3fv(u.uGlow, S.pal.glow);
      gl.uniform3fv(u.uMoon, MOON.dir); gl.uniform1f(u.uMoonR, MOON.r); gl.uniform3fv(u.uMoonCol, S.pal.moon);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.radTex || tNone); gl.uniform1i(u.uRad, 0); gl.uniform4fv(u.uPl, S.pools); gl.uniform1fv(u.uPk, S.poolK); gl.uniform4fv(u.uGl, S.radTex ? S.glyphs : NOGLYPH); gl.uniform4fv(u.uGc, S.glyphC);
      gl.bindVertexArray(vaoFull); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // At full word height the haze pass is transparent. While the camera
    // holds, the only changing light back there is the slow weather. Reuse
    // that colour separately from the moving ink, its relief and all picks.
    // Every value that can change a ray or occlude the background breaks a hold.
    function stillSky(s, world) {
      const state = world?.star, v = s.view;
      if (!state?.wv || state.wvK !== 1 || world.lens !== 'star' || state.fly ||
          !v || s.stereo !== 1 || s.zen > 0 || s.skyCut || s.skyReading ||
          s.poolK.some(Boolean) || s.glyphs.some(Boolean)) return null;
      const c = s.pal.c;
      return [s.W,s.H,s.dpr,s.reduced,s.F,s.Fz,s.px,s.py,s.dim.x,
        s.moonH || 0,s.starK,s.parS.x.x*.08,s.parS.y.x*.08,v.over,...v.eye,...v.fwd,...v.right,...v.up,
        ...s.moon.dir,s.moon.r,...s.river,...(world.river?.banks || []),...(state.moments || []),
        ...c[0],...c[1],...c[2],...c[3],...s.pal.glow,...s.pal.star,...s.pal.moon,
        ...s.pal.mistA,...s.pal.mistB,...s.pal.mistM,s.look,world.studyCode];
    }
    function canHold(slot, light, time, reduced, turning) {
      if (!slot || !light || slot.light.length !== light.length) return false;
      if (!reduced && (time < slot.time || time-slot.time > (turning ? 1.15 : .32))) return false;
      // The JS eye can settle by fractions much smaller than one GPU
      // float. Compare at the precision that reaches the shader.
      return slot.light.every((n,i)=>n===light[i] ||
        (typeof n === 'number' && typeof light[i] === 'number' && Math.fround(n)===Math.fround(light[i])));
    }
    let heldSky = null;
    // One DPR-sized surface for pin-sharp stars. At 1x the unused mist
    // target is already exactly the right size. Bound extra GPU memory
    // to 8 MiB and retain the direct composite path on larger displays.
    let full = null;
    function releaseStars() {
      heldSky = null;
      if (!full) return;
      if (full.tex) gl.deleteTexture(full.tex);
      if (full.frame) gl.deleteFramebuffer(full.frame);
      full = null;
    }
    function starSurface() {
      const { width:w, height:h } = canvas;
      if (w === fbo.w && h === fbo.h) return { tex:fbo.tMist, frame:fbo.mist };
      if (w*h > 2097152) return null;
      if (full) return full.frame ? full : null;
      full = {};
      const frame = gl.createFramebuffer();
      if (!frame) return null;
      const tex = mkTex(w,h,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,gl.LINEAR);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if (tex && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
        full = {frame,tex};
        return full;
      }
      gl.deleteFramebuffer(frame);
      if (tex) gl.deleteTexture(tex);
      return null;
    }
    function atmosphere(texture, paper = false) {
      const {p,u} = P.tex;
      gl.useProgram(p); gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture); gl.uniform1i(u.uTex, 0);
      gl.uniform2f(u.uScale, paper ? canvas.width/512 : 1, paper ? canvas.height/512 : 1);
      gl.uniform1f(u.uVig, paper ? .30 : 0);
      gl.bindVertexArray(vaoFull); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function starsTo(target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND);
      { const { p, u } = P.comp; gl.useProgram(p); const v = S.view || IDENT, d = S.dpr; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fbo.tSky); gl.uniform1i(u.uSky, 0);
        gl.uniform2f(u.uRes, canvas.width, canvas.height); gl.uniform2f(u.uPP, S.px * d, S.py * d); gl.uniform1f(u.uF, S.F * d); gl.uniform1f(u.uStereo, S.stereo); gl.uniform1f(u.uFs, S.Fz * d); gl.uniform1f(u.uStarK, S.starK); gl.uniform1f(u.uMoonH, S.moonH || 0); gl.uniform1f(u.uZen, S.zen || 0); gl.uniform1f(u.uT, S.reduced ? 0 : S.t); gl.uniform4fv(u.uRiver, S.river); gl.uniform1f(u.uDim, S.dim.x); gl.uniform1f(u.uDpr, d); gl.uniform1f(u.uOver, v.over); gl.uniform3fv(u.uStar, S.pal.star); gl.uniform2f(u.uTilt, S.parS.x.x * 0.08, S.parS.y.x * 0.08);
        gl.uniform3fv(u.uFwd, v.fwd); gl.uniform3fv(u.uRight, v.right); gl.uniform3fv(u.uUp, v.up);
        gl.uniform3fv(u.uMoon, MOON.dir); gl.uniform1f(u.uMoonR, MOON.r); gl.uniform3fv(u.uMoonCol, S.pal.moon); { const c2 = S.pal.c[2], c3 = S.pal.c[3]; const m = S.pal.moon; gl.uniform3f(u.uBand, m[0] * 0.44 + c3[0] * 0.50 + c2[0] * 0.12, m[1] * 0.44 + c3[1] * 0.50 + c2[1] * 0.12, m[2] * 0.44 + c3[2] * 0.50 + c2[2] * 0.12); }
        gl.uniform1fv(u.uN, [21, 39, 91, 11, 27, 7].map((cell) => Math.max(4, Math.round(2 * S.F / cell))));
        gl.bindVertexArray(vaoFull); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    }
    function frame(now) {
      if (S.dead || now === S.rafT) return; S.rafT = now;   // (one chain of frames only: a second call inside the same frame ends there)
      S.raf = requestAnimationFrame(frame); S.seen = performance.now();
      try { const w0 = performance.now(); step(now); S.workMs = performance.now() - w0; S.errs = 0; }   /* (workMs: how long this frame's own work took, for whoever measures) */ catch (err) { S.errs = (S.errs || 0) + 1; if (S.errs === 1) console.error('SKY frame', err); if (S.errs > 4) { cancelAnimationFrame(S.raf); S.running = false; if (opt.onFail) opt.onFail(err); } }
    }
    function step(now) {
      S.tick = (S.tick || 0) + 1; if (opt.paused && S.tick % 8 === 1) setPaused(opt.paused());
      if (!S.running || S.paused || !wrap.isConnected || wrap.getClientRects().length === 0) { S.last = now; return; }
      // Refit the controls on the *same* frame as their projection. The
      // periodic measurement can be many frames away during a rotation.
      if (!resize()) { S.last = now; return; }
      if (S.tick % 32 === 1 || S.maskDirty) { S.maskDirty = false; const ft = opt.foot ? Math.max(0, Math.round(opt.foot() || 0)) : 0; if (ft !== S.foot) { S.foot = ft; wrap.style.setProperty('--sky-foot', ft + 'px'); }   // how much of the bottom the app's own bar covers
        paperNow();
        S.clear = opt.clear ? opt.clear() || [] : [];   // the boxes of the app's own buttons that lie over the sky: writing fades out round them
        S.maskBoxes = S.clear.slice(0, 5).map((q) => [q[0] + q[2] / 2, q[1] + q[3] / 2, q[2] / 2, q[3] / 2, 30, 1]);
        const tl = wrap.querySelector('.tools'); S.toolsEl = tl || null; if (tl && tl.getClientRects().length) { const q = tl.getBoundingClientRect(), cv = wrap.getBoundingClientRect(), room = S.small ? 0 : Math.min(120, +tl.dataset.room || 0); S.toolsBox = [q.left - cv.left - room + (q.width + room) / 2, q.top - cv.top + q.height / 2, (q.width + room) / 2, q.height / 2 + 4, S.small ? 34 : 72]; }   /* (room: the names that stand beside the seals on a wide view, see sky-web.js) */ else S.toolsBox = null; }
      const dt = Math.min(0.05, Math.max(0.001, (now - S.last) / 1000)); S.last = now; S.t += dt; S.frame += 1;
      if (S.update) S.update(dt);
      easeRiver(S.river, riverLight(api.W?.star), dt, S.reduced);
      spring(S.parS.x, S.par.x * 16, 5.5, dt); spring(S.parS.y, S.par.y * 9, 5.5, dt);

      S.planWorld?.(dt);
      const light = stillSky(S, api.W);
      const store = light && starSurface();
      const turning = !!api.W?.star?.wv?.bridge && api.W.star.wv.a < 1;
      if (!canHold(heldSky, light, S.t, S.reduced, turning)) {
        drawSky(0, fbo.sky);
        if (!light) drawSky(1, fbo.mist);
        if (store) starsTo(store.frame);
        heldSky = light && { light, time:S.t };
      }
      if (store) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND);
        atmosphere(store.tex);
      } else starsTo(null);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (S.drawWorld) S.drawWorld(dt);
      if (!light) atmosphere(fbo.tMist);
      gl.blendFunc(gl.DST_COLOR, gl.ZERO);
      atmosphere(tPaper, true);
      if (S.afterFrame) S.afterFrame(dt);
      if (!S.born) { S.born = true; canvas.classList.remove('unborn'); }
    }

    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); S.running = false; if (opt.onFail) opt.onFail(new Error('graphics context lost')); });
    /* The page is shown (a tab brought to the front, a page taken out of the browser's store), or the sky's box has got a size: the chain of frames is taken up
     * afresh, once. A hidden tab is given no frames; a browser may also drop the one that was asked for. Asking again costs nothing and can never run two chains. */
    const wake = () => { if (!S.running || S.dead || document.hidden || performance.now() - (S.seen || -1e9) < 250) return; cancelAnimationFrame(S.raf); S.raf = requestAnimationFrame(frame); };   // (a chain that ran a quarter of a second ago is alive and is left alone)
    document.addEventListener('visibilitychange', wake); window.addEventListener('pageshow', wake); window.addEventListener('focus', wake);
    let ro = null; try { if (window.ResizeObserver) { ro = new ResizeObserver(wake); ro.observe(wrap); } } catch (e) { ro = null; }
    const setPaused = (on) => { if (S.paused && !on) S.maskDirty = true; S.paused = !!on; };
    const api = { ok: true, S, gl, P, wrap, ui, canvas, setLook, setPaused, mkTex, opt, destroy() { S.dead = true; cancelAnimationFrame(S.raf); document.removeEventListener('visibilitychange', wake); window.removeEventListener('pageshow', wake); window.removeEventListener('focus', wake); if (ro) ro.disconnect(); if (S.unbind) S.unbind(); releaseStars(); root.innerHTML = ''; } };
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
