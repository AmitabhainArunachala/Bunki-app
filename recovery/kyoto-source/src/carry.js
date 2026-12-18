/**
 * Camera-plane helpers for the sign-to-kanji carry transition.
 * Coordinates and sizes are CSS pixels; no renderer state is consulted.
 */

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const unit = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const smooth = (t) => t * t * (3 - 2 * t); // C1
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10); // C2

function readEnd(p) {
  if (!p || typeof p !== 'object') return null;
  if (!isNum(p.x) || !isNum(p.y) || !isNum(p.depth) || !isNum(p.size)) return null;
  if (p.depth <= 0 || p.size <= 0) return null;
  return p;
}

function cameraPlane(x, y, size, depth, width, height, fov) {
  if (!isNum(x) || !isNum(y) || !isNum(size) || !isNum(depth)) return null;
  if (size <= 0 || depth <= 0) return null;
  const focal = (height * 0.5) / Math.tan((fov * Math.PI) / 360);
  const scale = focal / depth;
  const viewX = (x - width * 0.5) / scale;
  const viewY = (height * 0.5 - y) / scale;
  const worldSize = size / scale;
  if (!isNum(viewX) || !isNum(viewY) || !isNum(worldSize)) return null;
  return {x, y, size, depth, viewX, viewY, worldSize};
}

function fits(p, width, height) {
  const hx = p.size * 0.5;
  const hy = p.size * 0.5;
  return p.x - hx >= 0 && p.x + hx <= width && p.y - hy >= 0 && p.y + hy <= height;
}

export function carryPose(options) {
  if (!options || typeof options !== 'object') return null;
  const {origin, destination, width, height, fov, progress, treatment = 'still', reduced = false} = options;
  let {ink, pointer} = options;

  if (!isNum(width) || !isNum(height) || width <= 0 || height <= 0) return null;
  if (!isNum(fov) || fov <= 0 || fov >= 180) return null;
  if (!isNum(progress)) return null;

  const from = readEnd(origin);
  const to = readEnd(destination);
  if (!from || !to) return null;

  if (pointer == null) {
    pointer = null;
  } else if (typeof pointer !== 'object' || !isNum(pointer.x) || !isNum(pointer.y)) {
    return null;
  }

  ink = ink == null ? {x: 0, y: 0} : ink;
  if (typeof ink !== 'object' || !isNum(ink.x) || !isNum(ink.y)) return null;

  const t = unit(progress);
  const held = pointer !== null;

  if (reduced) {
    const end = t < 0.5 ? from : to;
    if (held) {
      return cameraPlane(pointer.x - end.size * ink.x, pointer.y - end.size * ink.y,
        end.size, end.depth, width, height, fov);
    }
    return cameraPlane(end.x, end.y, end.size, end.depth, width, height, fov);
  }

  if (!held && (t === 0 || t === 1)) {
    const end = t === 0 ? from : to;
    return cameraPlane(end.x, end.y, end.size, end.depth, width, height, fov);
  }

  const logDepth = Math.log(from.depth) + (Math.log(to.depth) - Math.log(from.depth)) * t;
  const depth = t === 0 ? from.depth : t === 1 ? to.depth
    : clamp(Math.exp(logDepth), Math.min(from.depth, to.depth), Math.max(from.depth, to.depth));

  let size = from.size + (to.size - from.size) * smoother(t);
  size = clamp(size, Math.min(from.size, to.size), Math.max(from.size, to.size));
  if (t > 0 && t < 1 && size < 28) size = 28;

  if (held) {
    return cameraPlane(pointer.x - size * ink.x, pointer.y - size * ink.y,
      size, depth, width, height, fov);
  }

  const e = smooth(t);
  let x = from.x + (to.x - from.x) * e;
  let y = from.y + (to.y - from.y) * e;
  const view = Math.min(width, height);

  if (treatment === 'lantern') {
    // One drawn upward arc on the warm-air layer.
    y -= view * 0.13 * Math.sin(Math.PI * t);
  } else if (treatment === 'ribbon') {
    // A single lateral gust, turning once through the slipstream.
    x += view * 0.18 * Math.sin(2 * Math.PI * t);
  }

  if (fits(from, width, height) && fits(to, width, height)) {
    if (size <= width) x = clamp(x, size * 0.5, width - size * 0.5);
    if (size <= height) y = clamp(y, size * 0.5, height - size * 0.5);
  }

  return cameraPlane(x, y, size, depth, width, height, fov);
}

export function stepCarry(current, target, dtSeconds, reduced = false) {
  const hasCurrent = isNum(current);
  const hasTarget = isNum(target);
  if (reduced) return hasTarget ? target : hasCurrent ? current : 0;
  if (!hasTarget) return hasCurrent ? current : 0;
  if (!hasCurrent) return target;
  if (!isNum(dtSeconds) || dtSeconds <= 0) return current;
  const k = 1 - Math.exp(-32 * dtSeconds);
  const next = current + (target - current) * k;
  return isNum(next) ? next : target;
}

export function nearestInk(boxes, px, py) {
  if (!Array.isArray(boxes) || !isNum(px) || !isNum(py)) return null;
  let best = null;
  let bestDistance = Infinity;

  for (let index = 0; index < boxes.length; index++) {
    const box = boxes[index];
    if (!box || typeof box !== 'object') continue;
    if (!isNum(box.x) || !isNum(box.y) || !isNum(box.width) || !isNum(box.height)) continue;
    if (box.width <= 0 || box.height <= 0) continue;
    if (px < box.x || px > box.x + box.width || py < box.y || py > box.y + box.height) continue;

    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;
    const distance = (px - cx) * (px - cx) + (py - cy) * (py - cy);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = {box, index, cx, cy};
    }
  }

  if (!best) return null;
  const {box, index, cx, cy} = best;
  return {
    char: box.char,
    ki: box.ki,
    index,
    ink: {x: (px - cx) / box.width, y: (py - cy) / box.height}
  };
}

export function handoff(from, to, progress) {
  if (!isNum(from) || !isNum(to) || !isNum(progress)) return null;
  if (progress <= 0) return from;
  if (progress >= 1) return to;
  const p = progress;
  const e = p * p * p * (p * (p * 6 - 15) + 10);
  return from + (to - from) * e;
}

export function clipRoute(current, delta) {
  const c = isNum(current) ? current : 0;
  const d = isNum(delta) ? delta : 0;
  return clamp(c + d, 0, 1);
}
