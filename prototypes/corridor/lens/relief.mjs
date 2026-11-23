// The lens: a character seen from close.
//
// Print is the far view of a character. From close it is the block that printed it: the strokes stand up in relief,
// inked on top, the ground cut away around them. By night it is raised lacquer and gold. The relief is computed from
// the very glyph the page draws (same font, same outline), so the printed character and the block cannot disagree.
// Nothing here reads or writes a learner's record, and nothing makes sound.
//
// Public: createRelief(canvas) -> { setGlyphs(text, opts), setPlate(image, depth), setLight(x, y), setMix(v), setPan(v), render(), destroy() }

const VERT = `#version 300 es
in vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex;      // r: plateau height, g: distance outside the strokes, b: meaning-part mask, a: coverage
uniform sampler2D uPlate;    // painted plate (optional)
uniform sampler2D uDepth;    // its depth, white is near (optional)
uniform vec2 uRes; uniform float uAspect; uniform float uScale; uniform vec2 uLight; uniform float uTime;
uniform int uNight; uniform vec3 uInk; uniform vec3 uPig; uniform vec3 uBase; uniform float uMix; uniform float uPlateAspect;
uniform float uHasPlate; uniform float uPan;
out vec4 o;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }

vec2 glyphUV(vec2 frag){ vec2 c = (frag - 0.5 * uRes) / uScale; return vec2(c.x / uAspect + 0.5, 0.5 - c.y); }
vec4 glyph(vec2 uv){ if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0, 1.0, 0.0, 0.0); return texture(uTex, uv); }

// the cut-away ground of a woodblock: shallow gouge marks, cleaner close to a line
float gouge(vec2 frag, float away){
  // the carver clears the ground in long shallow passes of a round gouge: low scallops, one direction, a little wander
  vec2 p = frag / uScale;
  vec2 q = vec2(p.x * 0.86 - p.y * 0.50, p.x * 0.50 + p.y * 0.86);
  float warp = (noise(q * vec2(0.9, 1.7)) - 0.5) * 3.4 + (noise(q * vec2(2.3, 5.0)) - 0.5) * 0.9;
  float pass = q.y * 8.0 + warp;
  float cell = floor(pass);
  float width = 0.55 + 0.45 * hash(vec2(cell, 3.7));        // no two passes of the gouge are the same width
  float scallop = smoothstep(0.0, 1.0, abs(fract(pass) - 0.5) * 2.0 / width);   // 0 in the trough, 1 on the ridge
  float depth = 0.45 + 0.55 * hash(vec2(cell, 9.1));
  return scallop * scallop * 0.020 * depth * smoothstep(0.03, 0.30, away);
}
float surface(vec2 frag){
  vec4 t = glyph(glyphUV(frag));
  float top = smoothstep(0.0, 1.0, t.r);
  float ground = uNight == 1 ? 0.0 : gouge(frag, t.g);
  return mix(ground, 1.0, top);
}

vec3 plate(vec2 frag){
  // the painted plate fills the frame by height; a wide painting is walked along with uPan. Depth shifts the near
  // against the far as the eye moves: two passes of offset mapping on a smooth depth map, so edges do not tear.
  vec2 uv = frag / uRes; uv.y = 1.0 - uv.y;
  float sa = uRes.x / uRes.y;
  vec2 s = sa > uPlateAspect ? vec2(1.0, uPlateAspect / sa) : vec2(sa / uPlateAspect, 1.0);
  vec2 st = (uv - 0.5) * s + 0.5 + vec2(uPan * (1.0 - s.x) * 0.5, 0.0);
  vec2 view = vec2(-uLight.x, uLight.y) * 0.022;
  vec2 p = st + view * (texture(uDepth, st).r - 0.45);
  p = st + view * (texture(uDepth, p).r - 0.45);
  p = clamp(p, vec2(0.001), vec2(0.999));
  float d = texture(uDepth, p).r;
  vec3 c = texture(uPlate, p).rgb;
  // the living things breathe a little: thread red and beam cyan. Nothing else moves.
  float red = smoothstep(0.25, 0.6, c.r - max(c.g, c.b));
  float cyan = smoothstep(0.12, 0.4, min(c.g, c.b) - c.r);
  c += c * red * (0.16 + 0.09 * sin(uTime * 0.9));
  c += c * cyan * (0.12 + 0.07 * sin(uTime * 0.6 + 1.7));
  // the near takes a little more of the light, from the side the light is on
  vec2 e = vec2(2.0) / uRes;
  float dx = texture(uDepth, p + vec2(e.x, 0.0)).r - texture(uDepth, p - vec2(e.x, 0.0)).r;
  float dy = texture(uDepth, p + vec2(0.0, e.y)).r - texture(uDepth, p - vec2(0.0, e.y)).r;
  vec3 n = normalize(vec3(-dx * 5.0, dy * 5.0, 1.0));
  vec3 L = normalize(vec3(uLight.x, uLight.y, 0.9));
  c *= 0.90 + 0.16 * max(dot(n, L), 0.0) + 0.05 * d;
  return c;
}

void main(){
  vec2 frag = gl_FragCoord.xy;
  vec4 t = glyph(glyphUV(frag));
  float top = smoothstep(0.0, 1.0, t.r);

  // normal from the surface
  float e = 1.25;
  float hx = surface(frag + vec2(e, 0.0)) - surface(frag - vec2(e, 0.0));
  float hy = surface(frag + vec2(0.0, e)) - surface(frag - vec2(0.0, e));
  float relief = uScale * 0.030;
  vec3 N = normalize(vec3(-hx * relief, -hy * relief, 1.0));
  vec3 L = normalize(vec3(uLight.x, uLight.y, 0.55));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 Hv = normalize(L + V);
  float diff = max(dot(N, L), 0.0);

  // a cast shadow: walk toward the light across the block
  float z0 = surface(frag); float sh = 0.0; vec2 ld = normalize(uLight + vec2(1e-4)); float lz = 0.55 / max(length(uLight), 0.12);
  for (int i = 1; i <= 9; i++) {
    float st = float(i) * uScale * 0.0065;
    float zr = z0 + lz * st / (uScale * 0.030 * 5.5);
    float zs = smoothstep(0.0, 1.0, glyph(glyphUV(frag + ld * st)).r);
    sh = max(sh, smoothstep(0.0, 0.25, zs - zr));
  }
  float shadow = 1.0 - 0.55 * sh * (1.0 - top);

  vec2 p = frag / uScale;
  vec3 col;
  if (uNight == 0) {
    // cherry block: grain along the plank, ink on the standing lines, a little ink left in the ground beside them
    // mountain cherry: a tight straight grain along the plank, a slow drift of tone, nothing loud
    float fine = fbm(vec2(p.x * 1.4 + 7.0, p.y * 85.0 + noise(p * 1.2) * 1.5));
    float slow = fbm(p * 0.9 + 11.0);
    vec3 wood = uBase * (0.93 + 0.09 * fine + 0.10 * slow);
    vec3 ink = mix(uInk, uPig, t.b);
    // the standing lines carry the ink; where the baren rubbed hardest the grain shows through a little
    vec3 inked = mix(ink, wood * 0.55, 0.10 * fine + 0.06) * (0.96 + 0.08 * noise(p * 70.0));
    vec3 lineCol = mix(mix(wood * 0.70, ink, 0.45), inked, smoothstep(0.45, 0.98, t.r));
    // ink carried over the edge of a line stains the wall of the cut and a hair of the ground beside it
    float residue = (1.0 - smoothstep(0.0, 0.10, t.g)) * 0.34;
    vec3 groundCol = mix(wood * (0.95 + 2.4 * gouge(frag, t.g)), mix(wood, ink, 0.6), residue);
    col = mix(groundCol, lineCol, smoothstep(0.02, 0.5, t.r));
    float spec = pow(max(dot(N, Hv), 0.0), 30.0) * (0.05 + 0.22 * top);
    col = col * (0.62 + 0.50 * diff) * mix(1.0, shadow, 0.85) + spec * vec3(1.0, 0.95, 0.88);
  } else {
    // black lacquer: a soft travelling sheen, gold dust near the lines, the lines raised in gold or shell
    vec3 lac = uBase * (0.9 + 0.2 * fbm(p * 2.0));
    float sheen = pow(max(dot(normalize(vec3(-hx * relief * 0.2 + (p.x) * 0.25, -hy * relief * 0.2 + (p.y) * 0.25, 1.0)), Hv), 0.0), 42.0);
    float dust = step(0.9982, hash(floor(frag * 0.75))) * (1.0 - smoothstep(0.0, 0.5, t.g)) * (0.5 + 0.5 * sin(uTime * 0.7 + hash(floor(frag * 0.75)) * 40.0 + uLight.x * 6.0));
    vec3 metal = mix(uInk, uPig, t.b);
    float spec = pow(max(dot(N, Hv), 0.0), 34.0);
    vec3 lineCol = metal * (0.42 + 0.75 * diff) + spec * (metal * 0.9 + 0.35);
    vec3 groundCol = lac * (0.75 + 0.3 * diff) * shadow + sheen * vec3(0.20, 0.22, 0.27) + dust * uInk * 0.9;
    col = mix(groundCol, lineCol, smoothstep(0.02, 0.5, t.r));
  }
  // the edge of the block falls away into the dark
  vec2 q = frag / uRes - 0.5;
  col *= 1.0 - 0.38 * smoothstep(0.46, 0.86, length(q * vec2(1.0, uRes.y / uRes.x * 0.9 + 0.1)));

  if (uHasPlate > 0.5 && uMix > 0.001) col = mix(col, plate(frag), smoothstep(0.0, 1.0, uMix));
  // film grain, very light
  col += (hash(frag + uTime) - 0.5) * 0.018;
  o = vec4(col, 1.0);
}`;

// --- distance transform (Felzenszwalb & Huttenlocher), squared distances -------------------------------------------
function edt(feature, w, h) {
  const BIG = 1e12, n = Math.max(w, h);
  const out = new Float32Array(w * h), f = new Float32Array(n), d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
  const pass = (len) => {
    let k = 0; v[0] = 0; z[0] = -BIG; z[1] = BIG;
    for (let q = 1; q < len; q++) {
      let s;
      for (;;) { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) k--; else break; }
      k++; v[k] = q; z[k] = s; z[k + 1] = BIG;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + f[p]; }
  };
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = feature[y * w + x] ? 0 : BIG; pass(h); for (let y = 0; y < h; y++) out[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = out[y * w + x]; pass(w); for (let x = 0; x < w; x++) out[y * w + x] = d[x]; }
  return out;
}

const CELL = 448; // one character's square, in texels

// Draw the text with the page's own headword font and return coverage plus where each character sits.
function drawGlyphs(text, family) {
  const chars = Array.from(text);
  const w = CELL * chars.length, h = CELL;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.clearRect(0, 0, w, h); cx.fillStyle = '#000'; cx.textBaseline = 'alphabetic'; cx.textAlign = 'left';
  const size = Math.round(CELL * 0.86);
  cx.font = `700 ${size}px ${family}`;
  const boxes = [];
  chars.forEach((ch, i) => {
    const m = cx.measureText(ch);
    const gw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, gh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const x = i * CELL + (CELL - gw) / 2 + m.actualBoundingBoxLeft, y = (CELL - gh) / 2 + m.actualBoundingBoxAscent;
    cx.fillText(ch, x, y);
    boxes.push({ x: i * CELL + (CELL - gw) / 2, y: (CELL - gh) / 2, w: gw, h: gh });
  });
  return { cv, cx, w, h, boxes, chars };
}

// Which pixels of the glyph belong to the meaning part: nearer to that part's strokes than to any other stroke.
// strokes: SVG path strings in KanjiVG's 109 box; partIx: indices of the meaning part's strokes.
function partMask(w, h, box, cellX, strokes, partIx) {
  const mk = (ix) => {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d', { willReadFrequently: true });
    // fit KanjiVG's drawn extent to the font glyph's box (the two designs sit slightly differently in their squares)
    const probe = document.createElement('canvas'); probe.width = 218; probe.height = 218; const pc = probe.getContext('2d', { willReadFrequently: true });
    pc.scale(2, 2); pc.lineWidth = 3; pc.lineCap = 'round'; pc.strokeStyle = '#000'; strokes.forEach((d) => pc.stroke(new Path2D(d)));
    const pd = pc.getImageData(0, 0, 218, 218).data; let x0 = 218, y0 = 218, x1 = 0, y1 = 0;
    for (let y = 0; y < 218; y++) for (let x = 0; x < 218; x++) if (pd[(y * 218 + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const sx = box.w / Math.max(1, (x1 - x0) / 2), sy = box.h / Math.max(1, (y1 - y0) / 2);
    cx.setTransform(sx, 0, 0, sy, box.x - (x0 / 2) * sx, box.y - (y0 / 2) * sy);
    cx.lineWidth = 2.2; cx.lineCap = 'round'; cx.strokeStyle = '#000';
    ix.forEach((i) => { if (strokes[i]) cx.stroke(new Path2D(strokes[i])); });
    const a = cx.getImageData(0, 0, w, h).data; const f = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) f[i] = a[i * 4 + 3] > 60 ? 1 : 0;
    return f;
  };
  const all = strokes.map((_, i) => i); const set = new Set(partIx);
  const dPart = edt(mk(all.filter((i) => set.has(i))), w, h), dRest = edt(mk(all.filter((i) => !set.has(i))), w, h);
  const m = new Uint8Array(w * h);
  for (let y = Math.max(0, box.y - 8 | 0); y < Math.min(h, box.y + box.h + 8); y++) for (let x = Math.max(0, cellX); x < Math.min(w, cellX + CELL); x++) { const i = y * w + x; if (dPart[i] < dRest[i]) m[i] = 1; }
  return m;
}

function buildTexture(text, family, parts) {
  const g = drawGlyphs(text, family); const { w, h } = g;
  const a = g.cx.getImageData(0, 0, w, h).data;
  const inside = new Uint8Array(w * h), outside = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { const on = a[i * 4 + 3] > 127; inside[i] = on ? 1 : 0; outside[i] = on ? 0 : 1; }
  const dIn = edt(outside, w, h), dOut = edt(inside, w, h);       // distance to the nearest pixel of the other kind
  let mask = null;
  if (parts) g.chars.forEach((ch, i) => { const p = parts[ch]; if (!p || !p.strokes || !p.partIx || !p.partIx.length) return; const m = partMask(w, h, g.boxes[i], i * CELL, p.strokes, p.partIx); if (!mask) mask = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) if (m[k]) mask[k] = 1; });
  const px = new Uint8Array(w * h * 4), bevel = CELL * 0.016, reach = CELL * 0.11;
  for (let i = 0; i < w * h; i++) {
    const di = Math.sqrt(dIn[i]), dout = Math.sqrt(dOut[i]);
    px[i * 4] = inside[i] ? Math.min(255, Math.round((0.18 + 0.82 * Math.min(1, di / bevel)) * 255)) : Math.round(Math.max(0, 0.18 - dout / (bevel * 0.9) * 0.18) * 255);
    px[i * 4 + 1] = Math.min(255, Math.round((dout / reach) * 255));
    px[i * 4 + 2] = mask && mask[i] && inside[i] ? 255 : 0;
    px[i * 4 + 3] = a[i * 4 + 3];
  }
  return { px, w, h, aspect: w / h };
}

const cssColor = (v, fallback) => {
  const el = document.createElement('i'); el.style.color = fallback; if (v) el.style.color = v; el.style.display = 'none'; document.body.append(el);
  const s = getComputedStyle(el).color; const m = s.match(/[\d.]+/g) || []; el.remove();
  if (m.length < 3) return [0.1, 0.18, 0.26];
  const k = s.startsWith('color(') ? 1 : 255;      // color(srgb r g b) is 0 to 1; rgb() is 0 to 255
  return [m[0] / k, m[1] / k, m[2] / k];
};
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

export function createRelief(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; };
  const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {}; ['uTex', 'uPlate', 'uDepth', 'uRes', 'uAspect', 'uScale', 'uLight', 'uTime', 'uNight', 'uInk', 'uPig', 'uBase', 'uMix', 'uPlateAspect', 'uHasPlate', 'uPan'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
  const tex = (unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const tGlyph = tex(0), tPlate = tex(1), tDepth = tex(2);
  gl.uniform1i(U.uTex, 0); gl.uniform1i(U.uPlate, 1); gl.uniform1i(U.uDepth, 2);
  const st = { aspect: 1, light: [-0.45, 0.55], mix: 0, pan: 0, plate: 0, plateAspect: 16 / 9, night: 0, ink: [0.11, 0.18, 0.26], pig: [0.76, 0.2, 0.16], base: [0.72, 0.54, 0.36], t0: performance.now(), dead: false };

  function palette(pigment) {
    const cs = getComputedStyle(document.body);
    const ground = cssColor(cs.getPropertyValue('--ground').trim() || cs.backgroundColor, '#f1e9d3');
    const ink = cssColor(cs.getPropertyValue('--ink').trim() || cs.color, '#1c2f42');
    const accent = cssColor(cs.getPropertyValue('--color-accent').trim() || cs.getPropertyValue('--ai').trim(), '');
    st.night = lum(ground) < 0.32 ? 1 : 0;
    // by day the line carries the look's own pigment (Prussian blue in the default look), deepened with its ink;
    // by night the line is the look's light: gold, shell, foam
    st.ink = st.night ? ink : ink.map((c, i) => c * 0.45 + accent[i] * 0.55);
    st.base = st.night ? ground.map((c) => c * 0.55 + 0.01) : [0.68, 0.46, 0.31];   // lacquer from the look's night; cherry by day
    st.pig = cssColor(pigment || '', st.night ? '#d0483a' : '#b5362a');
  }

  function setGlyphs(text, opts = {}) {
    const family = opts.family || getComputedStyle(document.body).getPropertyValue('--font-headword').trim() || getComputedStyle(document.body).getPropertyValue('--serif').trim() || 'serif';
    palette(opts.pigment);
    const g = buildTexture(text, family, opts.parts || null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tGlyph); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, g.w, g.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, g.px);
    st.aspect = g.aspect; render();
  }
  function setPlate(img, depth) {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tPlate); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tDepth); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, depth);
    st.plate = 1; st.plateAspect = img.naturalWidth / img.naturalHeight; render();
  }
  function size() {
    const dpr = Math.min(2, window.devicePixelRatio || 1), r = canvas.getBoundingClientRect();
    const w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); return [w, h];
  }
  function render() {
    if (st.dead) return; const [w, h] = size();
    // the block fills the frame with a margin: a word of two characters is as wide as the frame allows
    const scale = Math.min(h * 0.86, (w * 0.94) / st.aspect);
    gl.uniform2f(U.uRes, w, h); gl.uniform1f(U.uAspect, st.aspect); gl.uniform1f(U.uScale, scale); gl.uniform2f(U.uLight, st.light[0], st.light[1]);
    gl.uniform1f(U.uTime, (performance.now() - st.t0) / 1000); gl.uniform1i(U.uNight, st.night); gl.uniform3fv(U.uInk, st.ink); gl.uniform3fv(U.uPig, st.pig); gl.uniform3fv(U.uBase, st.base);
    gl.uniform1f(U.uMix, st.mix); gl.uniform1f(U.uPlateAspect, st.plateAspect); gl.uniform1f(U.uHasPlate, st.plate); gl.uniform1f(U.uPan, st.pan);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  return {
    setGlyphs, setPlate, render,
    setLight(x, y) { st.light = [Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y))]; },
    setMix(v) { st.mix = Math.max(0, Math.min(1, v)); },
    setPan(v) { st.pan = Math.max(-1, Math.min(1, v)); },
    get mix() { return st.mix; }, get pan() { return st.pan; },
    get hasPlate() { return !!st.plate; }, get night() { return !!st.night; },
    destroy() { st.dead = true; const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); },
  };
}
