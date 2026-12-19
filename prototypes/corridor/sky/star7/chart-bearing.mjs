/**
 * Lay out the eight region labels of the 3D kanji atlas on a regular octagon.
 *
 * The eight real regions are ordered, so region i must stay on spoke i. Their
 * actual bearings are not evenly spaced, but an octagon's spokes are. Treat
 * each direction (about the projection point x,y) as a unit complex number u_i
 * and correlate against the eight roots of unity for each polar orientation s:
 *
 *   C(s) = sum_i u_i * exp(-i * s * i * pi/4)
 *
 * arg(C) is the best continuous phase and |C| is the fit quality.  Picking the
 * larger |C| chooses the winding direction (the atlas can be viewed from either
 * pole) without ever snapping the phase to a multiple of 45 degrees; as the
 * world rotates, C rotates rigidly, so the pins move continuously.  The pins
 * are the octagon vertices for that phase, which keeps the regions in order and
 * prevents crossing leaders.
 *
 * Once the continuous phase is known, its actual axis extent is measured and
 * the available half-width and half-height (minus one 44px touch half-extent
 * and a pixel of slack) are divided by that extent.  A regular octagon rotated
 * away from the axes needs less room than its cardinal orientation, so this
 * recovers the radius that keeps diagonal neighbours at least 45px apart; the
 * cap never shrinks a radius that already worked.  The octagon then follows
 * the projected disc point, clamped to the label-safe interval on each axis
 * after the radius is known.  The fit is accepted only when it is
 * coherent:
 * each pin's bearing must still be within roughly 36 degrees of its real region
 * bearing, and all eight targets must be separated.  Otherwise the caller keeps
 * its list navigation by receiving null.  This is pure geometry: no DOM, no
 * mutation, no external dependencies.
 */
const OCTANT = Math.PI / 4;
const SAFE_LEFT = 44;
const SAFE_RIGHT_INSET = 68;
const SAFE_TOP = 116;
const SAFE_BOTTOM_INSET = 124;
const TOUCH_HALF = 22;
const EDGE_SLACK = 1;
const MIN_RADIUS = 80;
const FIT_RADIUS = 84;
const MIN_GAP = 45;
const MAX_BEARING_ERROR = Math.PI / 5; // 36 degrees

export function chartBearing(w, h, foot, x, y, points) {
  if (
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    !Number.isFinite(foot) ||
    !Number.isFinite(x) ||
    !Number.isFinite(y)
  ) {
    return null;
  }
  if (!(w > 0) || !(h > 0) || !(foot >= 0) || !(foot < h)) return null;
  if (!Array.isArray(points) || points.length !== 8) return null;

  const ux = new Array(8);
  const uy = new Array(8);
  const originalX = new Array(8);
  const originalY = new Array(8);

  for (let i = 0; i < 8; i++) {
    const point = points[i];
    if (!Array.isArray(point) || point.length !== 2) return null;
    const px = point[0];
    const py = point[1];
    if (!Number.isFinite(px) || !Number.isFinite(py)) return null;

    const dx = px - x;
    const dy = py - y;
    const length = Math.hypot(dx, dy);
    if (!(length > 0)) return null;

    for (let j = 0; j < i; j++) {
      if (originalX[j] === px && originalY[j] === py) return null;
    }

    originalX[i] = px;
    originalY[i] = py;
    ux[i] = dx / length;
    uy[i] = dy / length;
  }

  let best = null;
  for (const sweep of [1, -1]) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < 8; i++) {
      const angle = sweep * i * OCTANT;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      re += ux[i] * cos + uy[i] * sin;
      im += -ux[i] * sin + uy[i] * cos;
    }
    const magnitude = Math.hypot(re, im);
    if (!best || magnitude > best.magnitude) {
      best = { sweep, magnitude, phase: Math.atan2(im, re) };
    }
  }
  if (!(best.magnitude > 0)) return null;

  const frame = roseFrame(w, h, foot, x, y, best.phase, best.sweep);
  if (!frame) return null;
  const { cx, cy, radius, left, right, top, bottom } = frame;

  const pins = new Array(8);
  for (let i = 0; i < 8; i++) {
    const pinAngle = best.phase + best.sweep * i * OCTANT;
    const pinX = cx + radius * Math.cos(pinAngle);
    const pinY = cy + radius * Math.sin(pinAngle);

    if (
      pinX - TOUCH_HALF < left ||
      pinX + TOUCH_HALF > right ||
      pinY - TOUCH_HALF < top ||
      pinY + TOUCH_HALF > bottom
    ) {
      return null;
    }

    const trueAngle = Math.atan2(originalY[i] - y, originalX[i] - x);
    const error = Math.atan2(
      Math.sin(pinAngle - trueAngle),
      Math.cos(pinAngle - trueAngle),
    );
    if (!(Math.abs(error) <= MAX_BEARING_ERROR)) return null;

    for (let j = 0; j < i; j++) {
      if (
        Math.abs(pinX - pins[j].x) < MIN_GAP &&
        Math.abs(pinY - pins[j].y) < MIN_GAP
      ) {
        return null;
      }
    }

    pins[i] = {
      i,
      x: pinX,
      y: pinY,
      toX: originalX[i],
      toY: originalY[i],
    };
  }

  return { cx, cy, radius, pins };
}

// Use exactly the same fitted frame in both directions. At the zenith a
// positive camera turn rotates all eight projected points clockwise. Their
// fitted centre can still move as the nearest label approaches a rail.
function roseFrame(w, h, foot, x, y, phase, sweep = 1) {
  const left = SAFE_LEFT;
  const right = w - SAFE_RIGHT_INSET;
  const top = SAFE_TOP;
  const bottom = h - foot - SAFE_BOTTOM_INSET;
  const halfWidth = (right - left) / 2;
  const halfHeight = (bottom - top) / 2;
  const availableWidth = halfWidth - (TOUCH_HALF + EDGE_SLACK);
  const availableHeight = halfHeight - (TOUCH_HALF + EDGE_SLACK);
  const baselineRadius = Math.min(
    availableWidth,
    availableHeight,
    0.37 * Math.min(w, h - foot),
  );

  // Retain the full projection and all eight existing target constraints.
  let extent = 0;
  for (let i = 0; i < 8; i++) {
    const theta = phase + sweep * i * OCTANT;
    extent = Math.max(
      extent,
      Math.abs(Math.cos(theta)),
      Math.abs(Math.sin(theta)),
    );
  }
  const radius = Math.min(
    Math.max(baselineRadius, FIT_RADIUS),
    availableWidth / extent,
    availableHeight / extent,
  );
  if (!(radius >= MIN_RADIUS)) return null;

  const inset = TOUCH_HALF + EDGE_SLACK;
  const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
  const cx = clamp(
    x,
    left + radius * extent + inset,
    right - radius * extent - inset,
  );
  const cy = clamp(
    y,
    top + radius * extent + inset,
    bottom - radius * extent - inset,
  );

  return { cx, cy, radius, left, right, top, bottom };
}

// Take the tangential component only. Moving radially never zooms or flies.
// The first call past slop starts at the press, not at the last tiny wobble.
export function roseMotion(seat, { W, H, foot, px, py }, x, y) {
  let phase = Math.atan2(seat.pins[0].y - seat.cy, seat.pins[0].x - seat.cx);
  let frame = seat;
  const guard = Math.min(40, seat.radius * .34);
  return (u, v) => {
    const ax = x - frame.cx, ay = y - frame.cy;
    const dx = u - x, dy = v - y;
    x = u;
    y = v;
    if (!dx && !dy) return 0;
    // A chord through the origin has no well-defined sense of rotation.
    // Ignore that chord, including a coalesced jump over the whole hub.
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy)));
    if (Math.hypot(ax + t * dx, ay + t * dy) < guard) return 0;
    const delta = ({ cx, cy }) => Math.atan2(
      ax * (v - cy) - ay * (u - cx), ax * (u - cx) + ay * (v - cy));
    let turn = delta(frame);
    let next = roseFrame(W, H, foot, px, py, phase + turn);
    // Refit the endpoint, without moving the eye or reprojecting any star.
    // At the rim the centre moves much less than the finger. Near the hub
    // avoid amplifying small movements by using the local angle on its own.
    if (Math.hypot(u - frame.cx, v - frame.cy) > .7 * seat.radius) {
      for (let n = 0; next && n < 12; n++) {
        const corrected = delta(next);
        if (Math.abs(corrected - turn) < 1e-7) break;
        turn = corrected;
        next = roseFrame(W, H, foot, px, py, phase + turn);
      }
    }
    if (!next) return 0;
    frame = next;
    phase += turn;
    return turn;
  };
}
