/**
 * Ink capture and camera-plane pose helpers for the sign-to-star lift.
 *
 * The returned pose describes a one-em square in CSS pixels: (x, y) is its
 * centre and (a, b) / (c, d) are the right / down edge vectors. Nothing here
 * touches renderer state, and every function is a pure read of its inputs.
 */

import {Vector3} from 'three';
import {carryPose} from './carry.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const unit = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const smooth = (t) => t * t * (3 - 2 * t);

const TAU = Math.PI * 2;
function shortestAngle(from, to) {
  let delta = (to - from) % TAU;
  if (delta > Math.PI) delta -= TAU;
  if (delta < -Math.PI) delta += TAU;
  return delta;
}

function vector(value) {
  if (!value || !isNum(value.x) || !isNum(value.y) || !isNum(value.z)) return null;
  return new Vector3(value.x, value.y, value.z);
}

function project(point, camera, width, height) {
  const view = point.clone().applyMatrix4(camera.matrixWorldInverse);
  if (!isNum(view.x) || !isNum(view.y) || !isNum(view.z)) return null;
  // Three cameras look down -Z. A non-negative coordinate is at or behind the eye.
  const depth = -view.z;
  if (!(depth > 0) || !isNum(depth)) return null;

  const projected = point.clone().project(camera);
  if (!isNum(projected.x) || !isNum(projected.y) || !isNum(projected.z)) return null;

  return {
    x: (projected.x + 1) * width * 0.5,
    y: (1 - projected.y) * height * 0.5,
    depth
  };
}

/**
 * Capture the actual projected ink frame of a sign mark.
 * mark.ink is in em units from the mark centre; across/down span one full em.
 */
export function captureInk(mark, camera, width, height) {
  if (!mark || typeof mark !== 'object') return null;
  if (!camera || !camera.matrixWorldInverse) return null;
  if (!isNum(width) || !isNum(height) || width <= 0 || height <= 0) return null;

  const center = vector(mark.center);
  const across = vector(mark.across);
  const down = vector(mark.down);
  const ink = mark.ink;
  if (!center || !across || !down) return null;
  if (!ink || typeof ink !== 'object' || !isNum(ink.x) || !isNum(ink.y)) return null;

  const projectedCenter = project(center, camera, width, height);
  if (!projectedCenter) return null;

  const left = project(center.clone().addScaledVector(across, -0.5), camera, width, height);
  const right = project(center.clone().addScaledVector(across, 0.5), camera, width, height);
  const up = project(center.clone().addScaledVector(down, -0.5), camera, width, height);
  const low = project(center.clone().addScaledVector(down, 0.5), camera, width, height);
  if (!left || !right || !up || !low) return null;

  // The touched point is projected directly from world space, never rebuilt
  // from the edge axes, so the pointer stays the real point under the finger.
  const touched = center.clone().addScaledVector(across, ink.x).addScaledVector(down, ink.y);
  const pointer = project(touched, camera, width, height);
  if (!pointer) return null;

  const a = right.x - left.x;
  const b = right.y - left.y;
  const c = low.x - up.x;
  const d = low.y - up.y;
  const det = a * d - b * c;
  if (!isNum(det) || !(det > 1e-9)) return null;

  const result = {
    char: mark.char,
    ki: mark.ki,
    index: mark.index,
    color: mark.color,
    font: mark.font,
    ink: {x: ink.x, y: ink.y},
    x: projectedCenter.x,
    y: projectedCenter.y,
    a,
    b,
    c,
    d,
    pointer: {x: pointer.x, y: pointer.y},
    width,
    height,
    depth: projectedCenter.depth
  };
  if (isNum(camera.fov) && camera.fov > 0 && camera.fov < 180) result.fov = camera.fov;
  return result;
}

function readCapture(capture) {
  if (!capture || typeof capture !== 'object' || !capture.ink) return null;
  const {ink} = capture;
  const values = [
    capture.x, capture.y, capture.a, capture.b, capture.c, capture.d,
    capture.width, capture.height, capture.depth, ink.x, ink.y
  ];
  if (!values.every(isNum)) return null;
  if (!(capture.width > 0) || !(capture.height > 0) || !(capture.depth > 0)) return null;
  const det = capture.a * capture.d - capture.b * capture.c;
  if (!(det > 0)) return null;
  return capture;
}

/**
 * Re-express an oblique projected frame as a signed rotation plus an upper
 * triangular scale/shear. Both ends reconstruct exactly.
 */
function axesAt(frame, targetSize, progress) {
  const {a, b, c, d} = frame;
  const len = Math.hypot(a, b);
  if (!isNum(len) || !(len > 0)) return null;

  const cos = a / len;
  const sin = b / len;
  const shear = cos * c + sin * d;
  const height = -sin * c + cos * d;
  if (!isNum(height) || !(height > 0)) return null;

  const e = smooth(progress);
  const sx = len + (targetSize - len) * e;
  const sy = height + (targetSize - height) * e;
  const k = shear * (1 - e);
  const angle = Math.atan2(b, a) * (1 - e);
  const ct = Math.cos(angle);
  const st = Math.sin(angle);

  return {
    a: ct * sx,
    b: st * sx,
    c: ct * k - st * sy,
    d: st * k + ct * sy
  };
}

/**
 * Lift a captured mark into a free, screen-aligned pose.
 * progress is already clamped by the caller.
 */
function solve(capture, t, pointer, width, height, fov) {
  const capWidth = capture.width;
  const capHeight = capture.height;
  const capFov = isNum(capture.fov) && capture.fov > 0 && capture.fov < 180 ? capture.fov : fov;

  const capFocal = capHeight * 0.5 / Math.tan((capFov * Math.PI) / 360);
  const focal = height * 0.5 / Math.tan((fov * Math.PI) / 360);
  if (!isNum(capFocal) || !(capFocal > 0) || !isNum(focal) || !(focal > 0)) return null;

  const viewScale = focal / capFocal;
  if (!isNum(viewScale) || !(viewScale > 0)) return null;

  const frame = {
    a: capture.a * viewScale,
    b: capture.b * viewScale,
    c: capture.c * viewScale,
    d: capture.d * viewScale
  };
  const det = frame.a * frame.d - frame.b * frame.c;
  if (!(det > 0)) return null;

  const originX = width * 0.5 + (capture.x - capWidth * 0.5) * viewScale;
  const originY = height * 0.5 + (capture.y - capHeight * 0.5) * viewScale;
  const targetSize = 64 * viewScale;
  const originSize = Math.max(28, Math.sqrt(det));

  const free = carryPose({
    origin: {x: originX, y: originY, size: originSize, depth: capture.depth},
    destination: {x: width * 0.5, y: height * 0.5, size: targetSize, depth: 134},
    width,
    height,
    fov,
    progress: t,
    pointer: null,
    treatment: 'lantern',
    reduced: false
  });
  if (!free) return null;

  let axes;
  if (t <= 0) {
    axes = frame;
  } else if (t >= 1) {
    axes = {a: free.size, b: 0, c: 0, d: free.size};
  } else {
    axes = axesAt(frame, free.size, t);
    if (!axes) return null;
  }

  const depth = free.depth;
  if (pointer === null) {
    return {x: free.x, y: free.y, a: axes.a, b: axes.b, c: axes.c, d: axes.d, depth};
  }

  return {
    x: pointer.x - axes.a * capture.ink.x - axes.c * capture.ink.y,
    y: pointer.y - axes.b * capture.ink.x - axes.d * capture.ink.y,
    a: axes.a,
    b: axes.b,
    c: axes.c,
    d: axes.d,
    depth
  };
}

/**
 * Pure, deterministic CSS-pixel pose for the lifted mark.
 */
export function liftFrame(capture, options = {}) {
  if (!capture || typeof capture !== 'object') return null;
  if (!options || typeof options !== 'object') return null;

  const {
    progress,
    pointer = null,
    handover = null,
    width,
    height,
    fov = 44,
    reduced = false
  } = options;

  if (!isNum(progress) || !isNum(width) || !isNum(height) || !isNum(fov)) return null;
  if (!(width > 0) || !(height > 0) || !(fov > 0) || !(fov < 180)) return null;

  const source = readCapture(capture);
  if (!source) return null;

  let direct = null;
  if (pointer !== null) {
    if (typeof pointer !== 'object' || !isNum(pointer.x) || !isNum(pointer.y)) return null;
    direct = {x: pointer.x, y: pointer.y};
  }

  let transition = null;
  if (handover !== null) {
    if (typeof handover !== 'object') return null;
    const p = handover.pointer;
    if (!p || typeof p !== 'object' || !isNum(p.x) || !isNum(p.y)) return null;
    if (!isNum(handover.mix)) return null;
    transition = {pointer: {x: p.x, y: p.y}, mix: unit(handover.mix)};
  }

  const t = reduced ? (progress < 0.5 ? 0 : 1) : unit(progress);

  const free = solve(source, t, null, width, height, fov);
  if (!free) return null;

  if (transition !== null) {
    const held = solve(source, t, transition.pointer, width, height, fov);
    if (!held) return null;
    const e = smooth(transition.mix);
    if (e <= 0) return held;
    if (e >= 1) return free;
    return {
      x: held.x + (free.x - held.x) * e,
      y: held.y + (free.y - held.y) * e,
      a: held.a + (free.a - held.a) * e,
      b: held.b + (free.b - held.b) * e,
      c: held.c + (free.c - held.c) * e,
      d: held.d + (free.d - held.d) * e,
      depth: held.depth + (free.depth - held.depth) * e
    };
  }

  if (direct === null) return free;
  return solve(source, t, direct, width, height, fov);
}

/**
 * Camera pose for the world-space lift from the sign to the star.
 * Vertical/depth motion leads; lateral travel waits for safe clearance.
 */
export function liftView(from, to, progress) {
  if (!isNum(progress)) return null;
  if (!from || typeof from !== 'object' || !to || typeof to !== 'object') return null;
  if (!from.pivot || typeof from.pivot !== 'object' || !to.pivot || typeof to.pivot !== 'object') return null;
  if (!isNum(from.pivot.x) || !isNum(from.pivot.y) || !isNum(from.pivot.z)) return null;
  if (!isNum(to.pivot.x) || !isNum(to.pivot.y) || !isNum(to.pivot.z)) return null;
  if (!isNum(from.dist) || !isNum(to.dist) || !(from.dist > 0) || !(to.dist > 0)) return null;
  if (!isNum(from.pitch) || !isNum(to.pitch) || !isNum(from.yaw) || !isNum(to.yaw)) return null;

  const t = unit(progress);
  if (t <= 0) {
    return {
      pivot: new Vector3(from.pivot.x, from.pivot.y, from.pivot.z),
      dist: from.dist,
      pitch: from.pitch,
      yaw: from.yaw
    };
  }
  if (t >= 1) {
    return {
      pivot: new Vector3(to.pivot.x, to.pivot.y, to.pivot.z),
      dist: to.dist,
      pitch: to.pitch,
      yaw: to.yaw
    };
  }

  const s = smooth(t);
  const vertical = s * s;
  const lateral = s * s * s * s;

  const x = from.pivot.x + (to.pivot.x - from.pivot.x) * lateral;
  const y = from.pivot.y + (to.pivot.y - from.pivot.y) * vertical;
  const z = from.pivot.z + (to.pivot.z - from.pivot.z) * s;

  const dist = from.dist + (to.dist - from.dist) * vertical;
  const pitch = from.pitch + shortestAngle(from.pitch, to.pitch) * s;
  const yaw = from.yaw + shortestAngle(from.yaw, to.yaw) * s;

  if (![x, y, z, dist, pitch, yaw].every(isNum)) return null;
  return {pivot: new Vector3(x, y, z), dist, pitch, yaw};
}
