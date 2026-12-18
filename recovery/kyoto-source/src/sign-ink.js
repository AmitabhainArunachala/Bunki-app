import * as THREE from 'three';
import { nearestInk } from './carry.js';

/**
 * Ink geometry recorded alongside the ordinary canvas fillText pass.
 * WeakMap keys keep canvases collectable; the records never retain one.
 */
const signInk = new WeakMap();
const FONT_PX = /(-?(?:\d+\.?\d*|\.\d+))px/;
const HAN = /^\p{Script=Han}$/u;
const EPS = 1e-9;
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function fontHeight(font) {
  if (typeof font !== 'string') return null;
  const m = FONT_PX.exec(font);
  if (!m) return null;
  const px = Number(m[1]);
  return finite(px) && px > 0 ? px : null;
}

/** Split recorded calls into complete, non-overlapping copies of sg.text. */
function primaryChunks(calls, chars) {
  if (!calls.length || !chars.length) return null;
  const chunks = [];
  let callIndex = 0;

  while (callIndex < calls.length) {
    const parts = [];
    const packed = [];
    let count = 0;
    while (callIndex < calls.length && count < chars.length) {
      const call = calls[callIndex++];
      parts.push(call);
      for (const box of call.boxes) {
        packed.push(box);
        count++;
      }
    }
    if (count !== chars.length) return null;

    for (let i = 0; i < chars.length; i++) {
      if (packed[i].char !== chars[i]) return null;
    }
    chunks.push({calls: parts, boxes: packed, start: -1, length: packed.length});
  }

  return chunks.length ? chunks : null;
}

function transformedUv(texture, uv) {
  if (!texture.matrix || typeof texture.transformUv !== 'function') return null;
  if (texture.mapping !== THREE.UVMapping) return null;

  // Reject clipping/wrapping rather than pretending an affine texture map.
  const raw = uv.clone().applyMatrix3(texture.matrix);
  if (!finite(raw.x) || !finite(raw.y)) return null;
  if (raw.x < -EPS || raw.x > 1 + EPS || raw.y < -EPS || raw.y > 1 + EPS) return null;

  const q = uv.clone();
  texture.transformUv(q);
  if (!finite(q.x) || !finite(q.y)) return null;
  q.x = clamp01(q.x);
  q.y = clamp01(q.y);
  return q;
}

function vertexUv(attr, index) {
  const u = attr.getX(index);
  const v = attr.getY(index);
  return finite(u) && finite(v) ? new THREE.Vector2(u, v) : null;
}

function vertexWorld(position, index, matrixWorld) {
  const x = position.getX(index);
  const y = position.getY(index);
  const z = position.getZ(index);
  if (!finite(x) || !finite(y) || !finite(z)) return null;
  return new THREE.Vector3(x, y, z).applyMatrix4(matrixWorld);
}

/** World basis (one full glyph across/down) from the hit triangle's affine UV map. */
function glyphBasis(first, texture, box, width, height) {
  const object = first.object;
  const geometry = object && object.geometry;
  const face = first.face;
  if (!geometry || !face || !first.uv) return null;
  if (!finite(first.uv.x) || !finite(first.uv.y)) return null;

  const a = face.a | 0;
  const b = face.b | 0;
  const c = face.c | 0;
  if (a < 0 || b < 0 || c < 0 || a === b || a === c || b === c) return null;

  const position = geometry.getAttribute && geometry.getAttribute('position');
  const uv = geometry.getAttribute && geometry.getAttribute('uv');
  if (!position || !uv || !position.count || !uv.count) return null;
  if (a >= position.count || b >= position.count || c >= position.count) return null;
  if (a >= uv.count || b >= uv.count || c >= uv.count) return null;

  const pa = vertexWorld(position, a, object.matrixWorld);
  const pb = vertexWorld(position, b, object.matrixWorld);
  const pc = vertexWorld(position, c, object.matrixWorld);
  const ua = vertexUv(uv, a);
  const ub = vertexUv(uv, b);
  const uc = vertexUv(uv, c);
  if (!pa || !pb || !pc || !ua || !ub || !uc) return null;

  // Affine check of the raycast UV and point through this exact triangle.
  const du1 = ub.x - ua.x;
  const dv1 = ub.y - ua.y;
  const du2 = uc.x - ua.x;
  const dv2 = uc.y - ua.y;
  const det = du1 * dv2 - du2 * dv1;
  if (!finite(det) || Math.abs(det) < 1e-14) return null;

  const qu = first.uv.x - ua.x;
  const qv = first.uv.y - ua.y;
  const beta = (qu * dv2 - qv * du2) / det;
  const gamma = (du1 * qv - dv1 * qu) / det;
  const alpha = 1 - beta - gamma;
  if (!finite(alpha) || !finite(beta) || !finite(gamma)) return null;

  const rebuilt = new THREE.Vector3()
    .addScaledVector(pa, alpha)
    .addScaledVector(pb, beta)
    .addScaledVector(pc, gamma);
  const edge = Math.max(1, pa.distanceTo(pb), pa.distanceTo(pc), pb.distanceTo(pc));
  const magnitude = Math.max(1, Math.abs(pa.x), Math.abs(pa.y), Math.abs(pa.z),
    Math.abs(first.point.x), Math.abs(first.point.y), Math.abs(first.point.z));
  const tolerance = edge * 1e-6 + magnitude * Number.EPSILON * 128;
  if (!finite(rebuilt.x) || rebuilt.distanceToSquared(first.point) > tolerance * tolerance) return null;

  const ta = transformedUv(texture, ua);
  const tb = transformedUv(texture, ub);
  const tc = transformedUv(texture, uc);
  if (!ta || !tb || !tc) return null;

  const tdu1 = tb.x - ta.x;
  const tdv1 = tb.y - ta.y;
  const tdu2 = tc.x - ta.x;
  const tdv2 = tc.y - ta.y;
  const tdet = tdu1 * tdv2 - tdu2 * tdv1;
  if (!finite(tdet) || Math.abs(tdet) < 1e-14) return null;

  const d1 = new THREE.Vector3().subVectors(pb, pa);
  const d2 = new THREE.Vector3().subVectors(pc, pa);
  // World metres per unit transformed texture UV (u right, v up in texture order).
  const dPdu = new THREE.Vector3()
    .addScaledVector(d1, tdv2)
    .addScaledVector(d2, -tdv1)
    .multiplyScalar(1 / tdet);
  const dPdv = new THREE.Vector3()
    .addScaledVector(d2, tdu1)
    .addScaledVector(d1, -tdu2)
    .multiplyScalar(1 / tdet);
  if (![dPdu.x, dPdu.y, dPdu.z, dPdv.x, dPdv.y, dPdv.z].every(finite)) return null;

  // One complete glyph span, in canvas pixels, mapped into world space.
  const across = dPdu.multiplyScalar(box.width / width);
  const down = dPdv.multiplyScalar(box.height / height);
  return {across, down, transformedHit: transformedUv(texture, first.uv)};
}

/**
 * Draw once through the untouched foreground path, then remember just the
 * measured grapheme boxes for hit testing. Instrumentation never draws again.
 */
export function drawSignInk(ctx, text, x, y) {
  if (!ctx || typeof ctx.fillText !== 'function') return;
  ctx.fillText(text, x, y);

  try {
    const canvas = ctx.canvas;
    if (!canvas || !finite(canvas.width) || !finite(canvas.height)) return;
    if (canvas.width <= 0 || canvas.height <= 0 || typeof text !== 'string') return;
    if (ctx.textAlign !== 'center' || ctx.textBaseline !== 'middle') return;
    if (typeof ctx.font !== 'string' || typeof ctx.fillStyle !== 'string') return;

    const chars = [...text];
    if (!chars.length) return;
    const height = fontHeight(ctx.font);
    if (!height) return;

    const widths = [];
    let total = 0;
    for (const ch of chars) {
      const metrics = ctx.measureText(ch);
      const width = metrics && metrics.width;
      if (!finite(width) || width <= 0) return;
      widths.push(width);
      total += width;
    }
    if (!finite(total) || total <= 0 || !finite(x) || !finite(y)) return;

    let cursor = x - total * 0.5;
    const boxes = [];
    for (let i = 0; i < chars.length; i++) {
      boxes.push({
        char: chars[i],
        x: cursor,
        y: y - height * 0.5,
        width: widths[i],
        height,
      });
      cursor += widths[i];
    }

    let record = signInk.get(canvas);
    if (!record || record.width !== canvas.width || record.height !== canvas.height) {
      record = {width: canvas.width, height: canvas.height, calls: []};
      signInk.set(canvas, record);
    }
    record.calls.push({font: ctx.font, color: ctx.fillStyle, boxes});
  } catch (_) {
    // A failed annotation must not interfere with the sign that was just drawn.
  }
}

/**
 * Resolve a raycast hit on a sign to its glyph, kanji record and exact ink
 * position. Every unsupported or ambiguous input fails closed with null.
 */
export function hitSignInk(first, sg, kanjiByChar) {
  try {
    if (!first || typeof first !== 'object' || !sg || typeof sg !== 'object') return null;
    if (typeof sg.text !== 'string' || !sg.text.length) return null;
    if (!kanjiByChar || typeof kanjiByChar.has !== 'function' || typeof kanjiByChar.get !== 'function') return null;

    const object = first.object;
    const face = first.face;
    const point = first.point;
    if (!object || !object.matrixWorld || !object.geometry) return null;
    if (!face || !point || !first.uv) return null;
    if (!finite(point.x) || !finite(point.y) || !finite(point.z)) return null;
    if (!finite(first.uv.x) || !finite(first.uv.y)) return null;

    const materials = object.material;
    const materialIndex = face.materialIndex == null ? 0 : face.materialIndex;
    if (!Number.isInteger(materialIndex) || materialIndex < 0) return null;
    const material = Array.isArray(materials) ? materials[materialIndex] : materials;
    if (!material || !material.map) return null;

    const texture = material.map;
    const canvas = texture.image;
    if (!canvas || typeof canvas !== 'object') return null;
    const record = signInk.get(canvas);
    if (!record || !Array.isArray(record.calls) || !record.calls.length) return null;
    if (record.width !== canvas.width || record.height !== canvas.height) return null;
    if (!finite(record.width) || !finite(record.height) || record.width <= 0 || record.height <= 0) return null;
    if (typeof texture.flipY !== 'boolean') return null;

    const chars = [...sg.text];
    const chunks = primaryChunks(record.calls, chars);
    if (!chunks) return null;

    let next = 0;
    const boxes = [];
    for (const chunk of chunks) {
      chunk.start = next;
      for (const box of chunk.boxes) boxes.push(box);
      next += chunk.length;
    }

    const basis = glyphBasis(first, texture, boxes[0], record.width, record.height);
    if (!basis || !basis.transformedHit) return null;

    const px = basis.transformedHit.x * record.width;
    const py = basis.transformedHit.y * record.height;
    const found = nearestInk(boxes, px, py);
    if (!found || !Number.isInteger(found.index)) return null;
    const box = boxes[found.index];
    if (!box) return null;

    let chunk = null;
    let local = -1;
    for (const candidate of chunks) {
      if (found.index >= candidate.start && found.index < candidate.start + candidate.length) {
        chunk = candidate;
        local = found.index - candidate.start;
        break;
      }
    }
    if (!chunk || local < 0 || local >= chars.length) return null;

    const char = found.char;
    if (char !== chars[local] || !HAN.test(char)) return null;
    if (!kanjiByChar.has(char)) return null;
    const ki = kanjiByChar.get(char);
    if (!finite(ki)) return null;

    let call = null;
    for (const part of chunk.calls) {
      if (part.boxes.indexOf(box) !== -1) {
        call = part;
        break;
      }
    }
    if (!call) return null;

    const glyph = glyphBasis(first, texture, box, record.width, record.height);
    if (!glyph || !glyph.transformedHit) return null;

    const center = point.clone()
      .addScaledVector(glyph.across, -found.ink.x)
      .addScaledVector(glyph.down, -found.ink.y);

    return {
      char,
      ki,
      index: local,
      font: call.font,
      color: call.color,
      ink: found.ink,
      center,
      across: glyph.across,
      down: glyph.down,
    };
  } catch (_) {
    return null;
  }
}
