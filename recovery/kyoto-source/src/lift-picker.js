import {Raycaster, Vector2} from 'three';
import {hitSignInk} from './sign-ink.js';
import {captureInk} from './lift-frame.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const MAX_PICK_DISTANCE = 210;
const MAX_CHOOSE_RAYS = 12;

function readRect(rect) {
  let value = rect;
  if (typeof value === 'function') {
    try {
      value = value();
    } catch (_) {
      return null;
    }
  }
  if (!value || typeof value !== 'object') return null;

  const left = isNum(value.left) ? value.left : value.x;
  const top = isNum(value.top) ? value.top : value.y;
  const {width, height} = value;
  if (!isNum(left) || !isNum(top) || !isNum(width) || !isNum(height)) return null;
  if (width <= 0 || height <= 0) return null;
  return {left, top, width, height};
}

function visibleChain(object) {
  let node = object;
  let depth = 0;
  while (node && depth++ < 1024) {
    if (node.visible === false) return false;
    node = node.parent;
  }
  return true;
}

function readSignTarget(object) {
  const userData = object && object.userData;
  const sg = userData && userData.signTarget;
  if (!sg || typeof sg !== 'object') return null;
  if (typeof sg.text !== 'string' || !sg.text.length) return null;
  if (!isNum(sg.radius)) return null;
  if (!sg.pos || sg.pos.isVector3 !== true) return null;
  if (!isNum(sg.pos.x) || !isNum(sg.pos.y) || !isNum(sg.pos.z)) return null;
  if (!sg.mesh || typeof sg.mesh !== 'object') return null;
  return sg;
}

function eligibleStar(mark, stars) {
  if (!mark || !Number.isInteger(mark.ki) || mark.ki < 0) return null;
  if (!Array.isArray(stars)) return null;
  const star = stars[mark.ki];
  if (!star || star.ch !== mark.char) return null;
  const pos = star.pos;
  if (!pos || pos.isVector3 !== true) return null;
  if (!isNum(pos.x) || !isNum(pos.y) || !isNum(pos.z)) return null;
  return pos;
}

function signProjection(sg, camera, rect) {
  if (!sg || !sg.mesh || sg.mesh.visible === false) return null;
  if (!visibleChain(sg.mesh)) return null;
  if (!isNum(sg.radius) || sg.radius <= 0) return null;
  if (!sg.pos || sg.pos.isVector3 !== true) return null;
  if (!isNum(sg.pos.x) || !isNum(sg.pos.y) || !isNum(sg.pos.z)) return null;
  if (!isNum(camera.fov) || camera.fov <= 0 || camera.fov >= 180) return null;

  let view;
  let projected;
  try {
    view = sg.pos.clone().applyMatrix4(camera.matrixWorldInverse);
    projected = sg.pos.clone().project(camera);
  } catch (_) {
    return null;
  }
  if (!view || !projected) return null;

  // Three cameras look down -Z; anything at or behind the eye is not visible.
  const depth = -view.z;
  if (!isNum(depth) || depth <= 0) return null;
  if (!isNum(projected.x) || !isNum(projected.y) || !isNum(projected.z)) return null;
  if (projected.x < -1 || projected.x > 1 || projected.y < -1 || projected.y > 1) return null;

  const focal = rect.height * 0.5 / Math.tan((camera.fov * Math.PI) / 360);
  const radius = sg.radius * focal / depth;
  if (!isNum(focal) || focal <= 0 || !isNum(radius) || radius <= 0) return null;

  const x = rect.left + (projected.x + 1) * rect.width * 0.5;
  const y = rect.top + (1 - projected.y) * rect.height * 0.5;
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  return {sg, x, y, radius, centerDistance: (x - cx) * (x - cx) + (y - cy) * (y - cy)};
}

/**
 * Screen hit testing for the sign marks that stand in front of the lift.
 * The pointer is always a real raycast; no mark is inferred from the camera.
 */
export function createLiftPicker({camera, targets, signs, stars, kanjiByChar, rect} = {}) {
  const raycaster = new Raycaster();
  raycaster.near = 0;
  raycaster.far = MAX_PICK_DISTANCE;

  function pick(clientX, clientY) {
    if (!isNum(clientX) || !isNum(clientY)) return null;
    if (!camera || typeof camera !== 'object') return null;

    const host = readRect(rect);
    if (!host) return null;
    if (clientX < host.left || clientX > host.left + host.width) return null;
    if (clientY < host.top || clientY > host.top + host.height) return null;

    const ndcX = ((clientX - host.left) / host.width) * 2 - 1;
    const ndcY = 1 - ((clientY - host.top) / host.height) * 2;
    if (!isNum(ndcX) || !isNum(ndcY)) return null;
    if (ndcX < -1 || ndcX > 1 || ndcY < -1 || ndcY > 1) return null;

    let hits;
    try {
      raycaster.setFromCamera(new Vector2(ndcX, ndcY), camera);
      hits = raycaster.intersectObjects(Array.isArray(targets) ? targets : [], true);
    } catch (_) {
      return null;
    }
    if (!Array.isArray(hits) || !hits.length) return null;
    hits.sort((a, b) => a.distance - b.distance);

    // The first rendered hit is the only candidate: an occluder must win,
    // and an invisible mesh never blocks the sign behind it.
    let first = null;
    for (const hit of hits) {
      if (hit && hit.object && visibleChain(hit.object)) {
        first = hit;
        break;
      }
    }
    if (!first) return null;
    if (!isNum(first.distance) || !(first.distance < MAX_PICK_DISTANCE)) return null;

    const sg = readSignTarget(first.object);
    if (!sg) return null;

    const mark = hitSignInk(first, sg, kanjiByChar);
    if (!mark) return null;

    const starPos = eligibleStar(mark, stars);
    if (!starPos) return null;

    // Reject mirrored or degenerate projections of the selected glyph.
    if (!captureInk(mark, camera, host.width, host.height)) return null;

    return {ink: mark, target: starPos.clone(), source: sg};
  }

  function choose(wantedChar) {
    if (!camera || typeof camera !== 'object') return null;

    const host = readRect(rect);
    if (!host || !Array.isArray(signs) || !signs.length) return null;

    const candidates = [];
    for (const sg of signs) {
      const projection = signProjection(sg, camera, host);
      if (projection) candidates.push(projection);
    }
    if (!candidates.length) return null;

    // Bigger, more central signs are the easiest one-tap targets.
    candidates.sort((a, b) => (b.radius - a.radius) || (a.centerDistance - b.centerDistance));

    const wanted = wantedChar == null ? null : wantedChar;
    let rays = 0;

    for (const target of candidates) {
      const dx = target.radius * 0.22;
      const dy = target.radius * 0.5;
      const offsets = [
        [0, 0],
        [0, -1],
        [0, 1],
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ];

      for (const [ox, oy] of offsets) {
        if (rays >= MAX_CHOOSE_RAYS) return null;
        rays++;

        const hit = pick(target.x + ox * dx, target.y + oy * dy);
        if (!hit) continue;
        if (wanted !== null && hit.ink.char !== wanted) continue;
        return hit;
      }
    }

    return null;
  }

  return {pick, choose};
}
