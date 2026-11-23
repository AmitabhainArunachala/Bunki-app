/** A painted plate seen with depth. One WebGL2 program and two textures: the painting and its depth map (white is
 * near). The near moves against the far as the eye moves, and a painting wider than the screen is walked along.
 * Returns null where WebGL2 is missing; the caller then shows the painting flat. */

const VERT = `#version 300 es
in vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uPlate;   // the painting
uniform sampler2D uDepth;   // its depth, white is near
uniform vec2 uRes; uniform vec2 uEye; uniform float uTime; uniform float uPlateAspect; uniform float uPan;
out vec4 o;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

void main(){
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = frag / uRes; uv.y = 1.0 - uv.y;
  // the painting fills the frame by its shorter side; what is left over along the longer side is walked with uPan
  float sa = uRes.x / uRes.y;
  vec2 s = sa > uPlateAspect ? vec2(1.0, uPlateAspect / sa) : vec2(sa / uPlateAspect, 1.0);
  vec2 st = (uv - 0.5) * s + 0.5 + vec2(uPan * (1.0 - s.x) * 0.5, 0.0);
  // two passes of offset mapping on a smooth depth map: the near shifts against the far and edges do not tear
  vec2 view = vec2(-uEye.x, uEye.y) * 0.022;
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
  // the near takes a little more of the light, from the side the eye is on
  vec2 e = vec2(2.0) / uRes;
  float dx = texture(uDepth, p + vec2(e.x, 0.0)).r - texture(uDepth, p - vec2(e.x, 0.0)).r;
  float dy = texture(uDepth, p + vec2(0.0, e.y)).r - texture(uDepth, p - vec2(0.0, e.y)).r;
  vec3 n = normalize(vec3(-dx * 5.0, dy * 5.0, 1.0));
  vec3 L = normalize(vec3(uEye.x, uEye.y, 0.9));
  c *= 0.90 + 0.16 * max(dot(n, L), 0.0) + 0.05 * d;
  c += (hash(frag + uTime) - 0.5) * 0.018;   // a very light grain, so flat darks do not band
  o = vec4(c, 1.0);
}`;

const clamp1 = (v) => Math.max(-1, Math.min(1, v));

export function createPlate(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['uPlate', 'uDepth', 'uRes', 'uEye', 'uTime', 'uPlateAspect', 'uPan'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  const texture = (unit, image) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, image);
  };
  const st = { eye: [0, 0], pan: 0, aspect: 16 / 9, ready: false, still: false, t0: performance.now(), dead: false };

  function size() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = canvas.getBoundingClientRect();
    const w = Math.max(2, Math.round(r.width * dpr));
    const h = Math.max(2, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    return [w, h];
  }

  return {
    /** the painting and its depth map, both loaded images; `still` holds the breathing light for reduced motion */
    setPlate(image, depth, { still = false } = {}) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      texture(0, image);
      texture(1, depth);
      gl.uniform1i(U.uPlate, 0);
      gl.uniform1i(U.uDepth, 1);
      st.aspect = image.naturalWidth / image.naturalHeight;
      st.still = still;
      st.ready = true;
    },
    setEye(x, y) { st.eye = [clamp1(x), clamp1(y)]; },
    setPan(v) { st.pan = clamp1(v); },
    render() {
      if (st.dead || !st.ready) return;
      const [w, h] = size();
      gl.uniform2f(U.uRes, w, h);
      gl.uniform2f(U.uEye, st.eye[0], st.eye[1]);
      gl.uniform1f(U.uTime, st.still ? 0 : (performance.now() - st.t0) / 1000);
      gl.uniform1f(U.uPlateAspect, st.aspect);
      gl.uniform1f(U.uPan, st.pan);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    destroy() { st.dead = true; gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
