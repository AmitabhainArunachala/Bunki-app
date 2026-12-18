/**
 * Lift/settle interaction player and the camera-facing ink plane it hands off to.
 * All motion is driven by the caller's tick; nothing here owns time or RAF state.
 */

import * as THREE from 'three';
import {handoff} from './carry.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp01 = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const copyPoint = (p) => ({x: p.x, y: p.y});

const FULL_TRAVEL_MS = 560;
const MIN_TRAVEL_MS = 155;

function durationFor(from, to) {
  return Math.max(MIN_TRAVEL_MS, FULL_TRAVEL_MS * Math.abs(to - from));
}

export function createLiftPlayer(options = {}) {
  const paint = typeof options.paint === 'function' ? options.paint : () => {};
  const arrive = typeof options.arrive === 'function' ? options.arrive : () => {};

  let progress = 0;
  let active = false;
  let destroyed = false;
  let pointer = null;
  let animation = null;
  let lastMix = 0;

  function finish(end) {
    progress = end;
    animation = null;
    active = false;
    pointer = null;
    lastMix = 0;
    paint({progress: end});
    arrive(end);
  }

  function start(end, nowMs, withHandover, trackForward) {
    const from = progress;
    const held = withHandover && pointer !== null ? copyPoint(pointer) : null;
    const baseMix = held !== null ? lastMix : 0;
    animation = {
      from,
      to: end,
      start: nowMs,
      duration: durationFor(from, end),
      handover: held,
      mix: baseMix,
      trackForward
    };
    active = true;
    if (held) {
      lastMix = baseMix;
      paint({progress: from, handover: {pointer: copyPoint(held), mix: baseMix}});
    } else {
      paint({progress: from});
    }
  }

  function tick(nowMs) {
    if (destroyed || !animation || !isNum(nowMs)) return;
    const a = animation;
    const t = (nowMs - a.start) / a.duration;
    if (!(t > 0)) {
      return;
    }
    if (t >= 1) {
      finish(a.to);
      return;
    }
    const eased = handoff(0, 1, t);
    progress = a.from + (a.to - a.from) * eased;
    if (a.handover) {
      let mix;
      if (a.trackForward) {
        // The last, short segment should let go of the finger just before
        // the letter settles. Keep the full trip and a reversal on their
        // own clocks. A short lift still follows its original arc.
        const u = clamp01((a.from - .70) / .20);
        const near = u * u * (3 - 2 * u);
        const span = .58 - .08 * near;
        mix = a.mix + (1 - a.mix) * clamp01(t / span);
      } else {
        mix = handoff(a.mix, 1, t);
      }
      lastMix = mix;
      paint({progress, handover: {pointer: copyPoint(a.handover), mix}});
    } else {
      paint({progress});
    }
  }

  function drag(next, point, nowMs) {
    if (destroyed) return;
    if (!isNum(next) || !isNum(nowMs)) return;
    if (!point || typeof point !== 'object' || !isNum(point.x) || !isNum(point.y)) return;
    animation = null;
    lastMix = 0;
    progress = clamp01(next);
    pointer = {x: point.x, y: point.y};
    active = true;
    paint({progress, pointer: copyPoint(pointer)});
  }

  function release(nowMs, reduced = false) {
    if (destroyed || !isNum(nowMs)) return;
    const end = progress >= 0.5 ? 1 : 0;
    animation = null;
    if (reduced) {
      finish(end);
      return;
    }
    start(end, nowMs, true, end === 1);
  }

  function to(end, nowMs, reduced = false) {
    if (destroyed || !isNum(nowMs)) return;
    if (end !== 0 && end !== 1) return;
    animation = null;
    if (reduced) {
      finish(end);
      return;
    }
    start(end, nowMs, true);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    animation = null;
    active = false;
  }

  return {
    drag,
    release,
    to,
    tick,
    destroy,
    get progress() {
      return progress;
    },
    get active() {
      return active;
    }
  };
}

function glyphFont(font) {
  if (typeof font !== 'string' || font.length === 0) return '256px serif';
  return /\d+(?:\.\d+)?px/.test(font) ? font.replace(/\d+(?:\.\d+)?px/, '256px') : `256px ${font}`;
}

export function makeInkPlane(capture = {}, doc = globalThis.document) {
  const canvas = doc.createElement('canvas');
  const size = 384;
  const center = size * 0.5;
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.font = glyphFont(capture.font);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = capture.color || '#ffe4b8';
  ctx.shadowColor = 'rgba(255, 186, 112, 0.55)';
  ctx.shadowBlur = 18;
  ctx.fillText(capture.char == null ? '' : String(capture.char), center, center);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const geometry = new THREE.PlaneGeometry(1.5, 1.5);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 1000;
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};

  let disposed = false;
  const local = new THREE.Matrix4();

  function place(frame, camera, width, height) {
    if (disposed || !frame || !camera || !camera.matrixWorld) return;
    if (!isNum(width) || !isNum(height) || width <= 0 || height <= 0) return;
    if (!isNum(frame.x) || !isNum(frame.y) || !isNum(frame.depth) || frame.depth <= 0) return;
    if (!isNum(frame.a) || !isNum(frame.b) || !isNum(frame.c) || !isNum(frame.d)) return;
    if (!isNum(camera.fov) || camera.fov <= 0 || camera.fov >= 180) return;

    const zoom = isNum(camera.zoom) && camera.zoom > 0 ? camera.zoom : 1;
    const unit = (2 * frame.depth * Math.tan((camera.fov * Math.PI) / 360)) / (height * zoom);
    if (!isNum(unit) || unit <= 0) return;

    local.set(
      unit * frame.a, -unit * frame.c, 0, unit * (frame.x - width * 0.5),
      -unit * frame.b, unit * frame.d, 0, unit * (height * 0.5 - frame.y),
      0, 0, 1, -frame.depth,
      0, 0, 0, 1
    );

    mesh.matrix.multiplyMatrices(camera.matrixWorld, local);
    mesh.matrixWorldNeedsUpdate = true;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    mesh.removeFromParent();
    geometry.dispose();
    texture.dispose();
    material.dispose();
  }

  return {mesh, place, dispose};
}
