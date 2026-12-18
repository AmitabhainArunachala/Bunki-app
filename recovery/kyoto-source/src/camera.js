import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function wrapAngleDelta(delta) {
  return ((delta + Math.PI) % TAU + TAU) % TAU - Math.PI;
}

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function clampToWorldVolume(v) {
  v.x = clamp(v.x, -540, 540);
  v.y = clamp(v.y, 1.55, 520);
  v.z = clamp(v.z, -540, 240);
  return v;
}

/**
 * Enforces the continuous architectural Kyoto street envelope below machiya roof height (y < 14.2m)
 * so even violent high-speed sideways trackpad bursts slide cleanly along storefronts and NEVER tunnel
 * out the far back wall of a building!
 */
function clampStreetCorridor(v) {
  if (v.y >= 14.2) return false;
  const oldX = v.x;
  if (v.z > -44 && v.z < 34) {
    // Narrow historic Pontocho stone alley (storefronts stand at x = ±3.8)
    v.x = clamp(v.x, -2.65, 2.65);
  } else if (v.z <= -44 && v.z >= -68) {
    // Kyoto Crossing (flanking corner buildings stand at x = ±26)
    v.x = clamp(v.x, -22.5, 22.5);
  } else if (v.z < -68 && v.z > -118) {
    // Shrine approach under viaduct (piers at x = ±9.5)
    v.x = clamp(v.x, -8.2, 8.2);
  }
  return Math.abs(v.x - oldX) > 1e-4;
}

/**
 * V12 VELVET SPRING + INERTIAL FREE-FLIGHT & KYOTO STREET CAMERA
 *  - Spike-clamped wheel steps followed at one rate; the view has no glide of its own
 *  - Exact 3D sphere-vs-AABB architectural wall/roof/viaduct collision slide (NEVER clips through walls!)
 *  - Effortless Alley -> Rooftops -> Night Sky ascent via upward swipe OR pinch-out
 *  - Protected flight locks (`lockMs`) so micro-scroll jitter never interrupts constellation dives
 *  - Built-in Click-to-Walk on Kyoto wet stones + meditative Guided Kyoto Stroll autopilot
 */
const _anchorTmp = new THREE.Vector3();

// THE HAND (17 Dec 2026, John: the view must follow the fingers and stop when they stop).
// The view has no motion of its own. It follows its target at HAND_RATE a second while a hand moves it, so nine tenths of a
// stroke are drawn within 100 ms of its last step, and what glides on after the fingers is only what the trackpad itself
// still sends. ARRIVE_RATE is for the two arrivals the hand did not draw: the eye settling in the alley, and a flight that a
// swipe took over half way.
const HAND_RATE = 26;
const ARRIVE_RATE = 13;
const SWIPE_GAIN = 0.78;          // how much of a swipe's step the view takes
const STREET_FLOOR = 2.6;         // under this the eye stands in the street
const SKY_HEIGHT = 276;           // the height of the whole sky: one rise from the street ends here
/** Units climbed for one unit of swipe, by height: the street leaves gently, the way between the roofs and the sky is quick,
 * so that one full swipe (about 500) goes from the stones to the sky and one comes back. */
const FINGER_GAIN = 1.7;          // a finger has no tail and less room than a trackpad: 330 px of glass go from the street to the sky
const WAY_HOME = 0.82;            // coming down from the sky is a little quicker, so the same swipe ends on the stones and not over the roofs
function climbScale(y) { return 0.40 + 0.28 * clamp((y - 2) / 38, 0, 1); }

export function createGalaxyFlightCamera(canvas, camera, params, {
  getHostRect = null,
  stageEl = null,
  getZoneConstraint = null,
  onZoneZoomOut = null,
  resolveWorldCollision = null,
  onStrollChange = null,
  getPinchAnchor = null,   // HAND MEND 1: (clientX, clientY, target) -> { kind, id, point: Vector3, minDist } | null
  onPinchThrough = null,   // HAND MEND 3: (anchor) -> void, when a pinch goes on at the nearest distance to its anchor
  skyHome = null,          // HAND MEND 1: the pivot of the whole atlas, where a long pinch out comes to rest
  isWorldOpen = null,      // HAND MEND 3: () -> true while a kanji's world covers the scene; the camera's wheel then does not move it
} = {}) {
  const ac = new AbortController();
  const sig = ac.signal;
  const wheelHost = stageEl || canvas;

  const state = {
    pivot: new THREE.Vector3(0, 2.25, -14),
    tPivot: new THREE.Vector3(0, 2.25, -14),
    yaw: 0.0,
    tYaw: 0.0,
    pitch: -0.015,
    tPitch: -0.015,
    dist: 36,
    tDist: 36,

    flight: null,
    strolling: false,
    strollT: 0,

    dragging: false,
    shiftDrag: false,
    activePointerId: null,
    lastX: 0,
    lastY: 0,
    movedDist: 0,
    downX: 0,
    downY: 0,
    fingerWay: 'look',       // what this stroke of one finger is: 'asking' until 8 px tell, then 'swipe' or 'look'
    keys: new Set(),
    // HAND MENDS: what the hand is in the middle of. resetHand() clears it; nothing here outlives its gesture by more than three seconds.
    pinchAnchor: null,       // the thing this pinch holds
    pinchAnchorAt: 0,
    pinchAnchorX: 0,
    pinchAnchorY: 0,
    pinchAnchorZone: null,   // the family view the anchor was taken in
    pinchDir: 0,             // 1 in, -1 out
    pinchBack: 0,            // travel the other way inside a running pinch (a twitch is not a turn)
    pinchPush: 0,            // going in at the nearest of the anchor
    pinchPushAt: 0,
    pinchOut: 0,             // going out at a family's far limit
    pinchOutAt: 0,
    pinchOutZone: null,
    pinchSpent: false,       // this gesture has done its one step
    pinchSpentDir: 0,
    pinchSpentX: 0,
    pinchSpentY: 0,
    pinchSpentBack: 0,
    lastPinchAt: 0,
    comingDown: false,       // a way down by swipes, begun high above the eaves
    upSince: 0,
    swipeLanded: false,
    landedOff: 0,            // after a landing: how far the stream has since gone another way than down, net of what went down again (a twitch, or a new swipe)
    landedPaused: false,     // the stream has paused since the landing: a step level to the side may now be a new swipe
    swGap: 16,               // the usual gap between this stream's wheel steps, in ms (a trackpad's are 8 apart; a slow page or a driver sends them 30 to 70 apart)
    landing: false,          // from a landing until the eye has arrived and turned in: the street's walls do not push the landed target
    landingLeft: 0,          // seconds of drawn time a landing may still last
    riseFlip: false,         // this trip left the street with the fingers going up: until it ends, fingers up is up and fingers down is down
    riseAsk: 0,              // fingers going up in the street, added up until it is a swipe and not a twitch
    riseCap: false,          // this stream rose from the street: it ends at the whole sky
    landSign: 0,             // the way the fingers went when the eye came down to the street
    landSignAt: 0,
    followRate: HAND_RATE,
    easeUntil: 0,
    slidTo: 0,               // the height up to which this rise has already slid along the street (mend 5)
    lastSwipeAt: 0,
    townPinchAt: 0,          // a way down by pinch
    townPinchX: 0,
    townPinchY: 0,
    ambientDrift: false,
    onInteract: null,
    lastInputAt: performance.now(),
  };

  const _forward = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3();
  const _flatFwd = new THREE.Vector3();
  const _offset = new THREE.Vector3();
  const _rayDir = new THREE.Vector3();
  const _ndc = new THREE.Vector2();
  const _raycaster = new THREE.Raycaster();
  const _prePos = new THREE.Vector3();
  const _lastCamPos = new THREE.Vector3(0, 2.0, 22);
  const _stepPos = new THREE.Vector3();
  let _hasLastCam = false;

  function markInput() {
    state.lastInputAt = performance.now();
    if (state.strolling) setStroll(false);
    if (state.onInteract) state.onInteract();
  }

  function cancelFlight() {
    state.flight = null;
  }

  // HAND MEND 4 (the wheel handler calls this, nothing else does): a wheel or pinch step that arrives while the eye flies
  // does not strand it half way. The flight's end becomes the target the camera's own springs go to, and the step then
  // moves that target: nothing locked, nothing stranded. The flight's own arrival call is dropped, as cancelFlight drops it.
  // A click, a drag and fingers on glass still stop a flight where it is, through cancelFlight, exactly as in version 11.
  function handOverFlight() {
    const f = state.flight;
    if (f) {
      state.tPivot.copy(f.endPivot);
      state.tYaw = f.startYaw + f.dYaw;
      state.tPitch = f.startPitch + f.dPitch;
      state.tDist = f.endDist;
      state.easeUntil = performance.now() + 450;
    }
    state.flight = null;
  }

  // HAND MENDS: forget what the hand was in the middle of. A flight to a named place, a click, a key, and a kanji's world
  // opening or closing all call it, so no count and no held thing is carried from one act into the next. The one-step
  // latches of a running stream (a spent pinch, a landed swipe) are left alone unless `alsoSpent`: each only ever swallows
  // the rest of the stream that set it, and ends by itself when that stream pauses.
  function resetHand(alsoSpent = false) {
    state.pinchAnchor = null;
    state.pinchAnchorAt = 0;
    state.pinchAnchorZone = null;
    state.pinchDir = 0;
    state.pinchBack = 0;
    state.pinchPush = 0;
    state.pinchPushAt = 0;
    state.pinchOut = 0;
    state.pinchOutAt = 0;
    state.pinchOutZone = null;
    state.comingDown = false;
    state.landing = false;
    state.slidTo = 0;        // a new act begins a new rise (mend 5): the same swipe from the same view always slides the same
    state.upSince = 0;
    state.townPinchAt = 0;
    if (alsoSpent) { state.pinchSpent = false; state.pinchSpentBack = 0; state.swipeLanded = false; }
  }

  function spendPinch(dir, e) {
    state.pinchSpent = true;
    state.pinchSpentDir = dir;
    state.pinchSpentX = e.clientX;
    state.pinchSpentY = e.clientY;
    state.pinchSpentBack = 0;
  }

  // HAND MEND 2: the eye has come down to the street; it stands in the alley's own opening view, turned back along the street.
  // Called where a swipe lands it, and from the frame update: version 14's glide can carry the eye past the landing height
  // after the last wheel step has come, and then no wheel step is left to land it (review of 1 Dec, case X1).
  // HAND MEND 5: on the way up over the roofs the view slides back along the street toward the middle of the town (z -75), so
  // that the sky opens over the town's middle. The slide follows the height climbed and nothing else: every 40 units of climb
  // between the roofs (16) and 120 take the view 63 per cent of what is left of the way, in however many steps the climb
  // comes, a wheel step or the glide after it, and a small climb is a small slide at every height. Heights already climbed
  // pay nothing a second time (slidTo), so a hand that goes down a little and up again is not carried further along the
  // street. The mark belongs to one run of swipes: it comes down again where a way down by swipes pulls the view home and so
  // takes the slide back, a landing clears it, and so does every other act (a pinch; resetHand: a key, a click or a drag, a
  // flight, a stroll), so that the same swipe after the same act always slides the same. It has no edge at the roofs: a dip
  // to just under them and a dip to just over them are followed by the same climb. Above 120 the slide does nothing: the
  // lowest families stand there, and a swipe up among them must not pull the view along the street.
  // (Version 14 took a fixed share of what was left at every wheel event, however small: the same swipe ended 38 units apart
  // along the street as 43 events and as 344, and nine tenths of the slide came during the momentum tail, after the fingers.)
  function slideWithTheClimb(yFrom, yTo) {
    const from = Math.max(16, yFrom, state.slidTo);
    const to = Math.min(120, yTo);
    if (!(to > from)) return;
    state.tPivot.z += (-75 - state.tPivot.z) * (1 - Math.exp(-(to - from) / 40));
    state.slidTo = to;
  }

  function landInAlley() {
    state.tPivot.set(0, 2.25, -14);
    state.tDist = 36;
    state.tYaw += wrapAngleDelta(0 - state.tYaw);
    state.tPitch = -0.015;
    state.comingDown = false;
    state.swipeLanded = true;
    state.landedOff = 0;
    state.landedPaused = false;
    state.landing = true;    // until the eye has arrived and turned in (second review of 1 Dec, case Y1)
    state.landingLeft = 1.5;
    state.slidTo = 0;        // the next rise begins again
    state.landSign = state.riseFlip ? -1 : 1;
    state.landSignAt = performance.now();
  }

  function setStroll(active) {
    const next = Boolean(active);
    if (state.strolling === next) return;
    state.strolling = next;
    if (next) {
      cancelFlight();
      resetHand();   // HAND MENDS: a stroll is a new act; a way down by swipes that was under way must not land it later (second review of 1 Dec, case Y3)
      // Start stroll cleanly from current alley position or hero alley entrance
      if (state.pivot.y > 28 || state.pivot.z < -85 || state.pivot.z > 22) {
        state.tPivot.set(0, 2.15, 6);
        state.tDist = 14;
        state.tYaw = 0;
        state.tPitch = -0.03;
      }
      state.strollT = 0;
    }
    if (onStrollChange) onStrollChange(next);
  }

  /** The eye stays exactly where it is drawn: no flight, no glide, no way left to go. */
  function holdHere() {
    resetHand(true);
    cancelFlight();
    if (state.strolling) setStroll(false);
    clearHeldInputs();
    state.tPivot.copy(state.pivot);
    state.tYaw = state.yaw;
    state.tPitch = state.pitch;
    state.tDist = state.dist;
  }

  function clearHeldInputs() {
    state.keys.clear();
    state.dragging = false;
    state.activePointerId = null;
    canvas.classList.remove('is-dragging');
  }

  function flyTo(targetVec3, targetDist = 26, { yaw = null, pitch = null, durationMs = 960, lockMs = 0, onArrive = null } = {}) {
    resetHand();   // HAND MENDS: on every path through this function, the one for reduced motion included
    state.riseFlip = false;
    if (state.strolling) setStroll(false);
    const startPivot = state.pivot.clone();
    const endPivot = clampToWorldVolume(targetVec3.clone());
    const travel = startPivot.distanceTo(endPivot);

    state.yaw = wrapAngleDelta(state.yaw);
    state.tYaw = state.yaw;
    const rawTargetYaw = yaw !== null ? wrapAngleDelta(yaw) : state.yaw;
    const dYaw = wrapAngleDelta(rawTargetYaw - state.yaw);
    const targetPitch = pitch !== null ? clamp(pitch, -1.18, 1.25) : clamp(state.pitch, -0.75, 0.75);
    const startDist = state.dist;
    const endDist = clamp(targetDist, 6, 1050);


    if (prefersReducedMotion() || durationMs <= 0) {
      state.flight = null;
      state.pivot.copy(endPivot);
      state.tPivot.copy(endPivot);
      state.yaw = state.tYaw = state.yaw + dYaw;
      state.pitch = state.tPitch = targetPitch;
      state.dist = state.tDist = endDist;
      applyCamera();
      if (onArrive) onArrive();
      return;
    }

    const intoStreet = endPivot.y < 32;
    const peakDist = intoStreet
      ? Math.min(Math.max(startDist, endDist), 76)
      : clamp(Math.max(startDist, endDist) + Math.min(travel * 0.12, 62), endDist, 1020);
    const nowMs = performance.now();

    state.flight = {
      t0: nowMs,
      lockUntil: lockMs > 0 ? nowMs + lockMs : 0,
      dur: clamp(durationMs + travel * 0.78, 520, 1480),
      startPivot,
      endPivot,
      startYaw: state.yaw,
      dYaw,
      startPitch: state.pitch,
      dPitch: targetPitch - state.pitch,
      startDist,
      endDist,
      peakDist,
      onArrive,
    };
  }

  function walkToStreetPoint(worldPoint) {
    if (!worldPoint) return;
    const tx = clamp(worldPoint.x, -2.1, 2.1);
    const tz = clamp(worldPoint.z, -90, 20);
    // Keep camera comfortably behind look point along alley corridor
    const lookZ = tz - 14;
    const targetPivot = new THREE.Vector3(tx * 0.65, 2.2, lookZ);
    flyTo(targetPivot, 16.5, { yaw: clamp(tx * -0.08, -0.25, 0.25), pitch: -0.02, durationMs: 780 });
  }

  function applyZoneConstraints(allowZoomOutExit = false) {
    if (state.flight || !getZoneConstraint) return;
    const zc = getZoneConstraint();
    if (!zc || !zc.center) return;
    const maxDist = zc.maxDist ?? 185;
    const minDist = zc.minDist ?? 26;
    const maxPan = zc.maxPan ?? 110;
    if (allowZoomOutExit && state.tDist > maxDist + 4 && onZoneZoomOut) {
      onZoneZoomOut();
      return;
    }
    state.tDist = clamp(state.tDist, minDist, maxDist);
    state.tPivot.x = clamp(state.tPivot.x, zc.center.x - maxPan, zc.center.x + maxPan);
    state.tPivot.y = clamp(state.tPivot.y, zc.center.y - maxPan * 0.75, zc.center.y + maxPan * 0.75);
    state.tPivot.z = clamp(state.tPivot.z, zc.center.z - maxPan * 1.15, zc.center.z + maxPan * 1.15);
  }

  function applyCamera() {
    // 1. Enforce continuous architectural corridor + solid AABBs on pivot below rooftop height!
    if (!state.flight && state.pivot.y < 14.5) {
      clampStreetCorridor(state.tPivot);
      clampStreetCorridor(state.pivot);
      if (resolveWorldCollision) {
        resolveWorldCollision(state.tPivot, 0.72, 1.42);
        resolveWorldCollision(state.pivot, 0.72, 1.42);
      }
    }

    const cosP = Math.cos(state.pitch);
    _offset.set(
      Math.sin(state.yaw) * cosP * state.dist,
      Math.sin(state.pitch) * state.dist,
      Math.cos(state.yaw) * cosP * state.dist
    );
    camera.position.copy(state.pivot).add(_offset);

    // 2. Sub-stepped 3D corridor + sphere-vs-AABB collision slide (ZERO wall/roof/viaduct tunneling at ANY speed!)
    _prePos.copy(camera.position);
    if (!state.flight && camera.position.y < 24) {
      clampStreetCorridor(camera.position);
      if (resolveWorldCollision) {
        if (_hasLastCam && _lastCamPos.distanceToSquared(camera.position) < 400) {
          const distMove = _lastCamPos.distanceTo(camera.position);
          const steps = Math.min(12, Math.max(1, Math.ceil(distMove / 0.45)));
          _stepPos.copy(_lastCamPos);
          for (let s = 1; s <= steps; s++) {
            _stepPos.lerp(camera.position, 1 / (steps - s + 1));
            clampStreetCorridor(_stepPos);
            resolveWorldCollision(_stepPos, 0.98, 1.48);
          }
          camera.position.copy(_stepPos);
        } else {
          resolveWorldCollision(camera.position, 0.98, 1.48);
        }
        const hitDeltaSq = camera.position.distanceToSquared(_prePos);
        if (hitDeltaSq > 1e-4) {
          // Pull pivot & tPivot along the slide vector and damp lateral velocity cleanly!
          const sx = camera.position.x - _prePos.x;
          const sz = camera.position.z - _prePos.z;
          state.pivot.x += sx * 0.65;
          state.pivot.z += sz * 0.65;
          // HAND MENDS: while the eye is still arriving at a landing, the landed target is the opening view and the walls do not
          // push it (second review of 1 Dec, case Y1: a way down begun while looking sideways ended 0.9 off the alley's middle)
          if (!state.landing) {
            state.tPivot.x += sx * 0.65;
            state.tPivot.z += sz * 0.65;
          }
          clampStreetCorridor(state.pivot);
          clampStreetCorridor(state.tPivot);
        }
      }
    } else if (resolveWorldCollision && camera.position.y < 26) {
      resolveWorldCollision(camera.position, 0.98, 1.48);
    } else if (camera.position.y < 1.48) {
      camera.position.y = 1.48;
    }

    _lastCamPos.copy(camera.position);
    _hasLastCam = true;

    camera.lookAt(state.pivot);
    camera.updateMatrixWorld();

    camera.getWorldDirection(_forward);
    _right.crossVectors(_forward, camera.up).normalize();
    _up.crossVectors(_right, _forward).normalize();
    _flatFwd.set(_forward.x, 0, _forward.z);
    if (_flatFwd.lengthSq() > 1e-5) _flatFwd.normalize();
    else _flatFwd.set(0, 0, -1);
  }

  function liftOutOfCityOnZoomOut(oldDist, newDist) {
    if (newDist <= oldDist) return;
    const zc = getZoneConstraint ? getZoneConstraint() : null;
    if (zc) return;
    if (state.tPivot.y < 252 && newDist > 40) {
      const grow = newDist - oldDist;
      state.tPivot.y = Math.min(276, state.tPivot.y + grow * 1.18);
      state.tPivot.z = state.tPivot.z + (-75 - state.tPivot.z) * clamp(grow * 0.008, 0, 0.25);
      state.tPitch = clamp(state.tPitch + grow * 0.00045, -0.35, 0.08);
    }
  }

  function isScrollableUiTarget(target) {
    if (!target || !target.closest) return false;
    if (target.closest('.search-drop, .tp-rotv, .fw-sent-box, .fw-g-ex-list')) return true;
    const fStage = target.closest('#fractal-stage');
    if (fStage && !fStage.classList.contains('is-hidden')) return true;
    return false;
  }

  // === TRACKPAD & MOUSE WHEEL (SPIKE-CLAMPED, VELOCITY-SMOOTHED, BOUND TO STAGE WRAP!) ===
  wheelHost.addEventListener('wheel', (e) => {
    if (isScrollableUiTarget(e.target)) return;
    e.preventDefault();

    const isPinch = e.ctrlKey || e.metaKey;
    const isLineWheel = !isPinch && e.deltaMode !== 0;
    const rect = getHostRect ? getHostRect() : canvas.getBoundingClientRect();
    const u = e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? (rect.height || window.innerHeight) : 1;
    // Spike-clamp individual wheel deltas so erratic macOS trackpad packets never cause sudden jerks!
    const dx = clamp(e.deltaX * u, -95, 95);
    let dy = clamp(e.deltaY * u, -95, 95);

    if (state.flight && performance.now() < state.flight.lockUntil) {
      if (!isPinch && (Math.abs(dx) + Math.abs(dy) < 48)) return;
    }
    // HAND MEND 3: under an open kanji's world the camera does not move; the engine takes the pinch there.
    if (isWorldOpen && isWorldOpen()) return;
    const tNow = performance.now();
    if (isPinch || isLineWheel) {
      const gap = tNow - state.lastPinchAt;
      state.lastPinchAt = tNow;
      const way = dy < 0 ? 1 : dy > 0 ? -1 : 0;
      // HAND MEND 3: the pinch that carried the hand through a limit is spent. While that same gesture goes on (steps closer
      // together than 260 ms, the pointer within 14 px) it does nothing more, however long it lasts. A pause, a pinch
      // elsewhere, or a real turn the other way (more than a twitch: 4 in all) is a new gesture and is never swallowed.
      // A mouse wheel's zoom counts as a pinch here, as it does everywhere in this camera.
      if (state.pinchSpent) {
        const near = Math.hypot(e.clientX - state.pinchSpentX, e.clientY - state.pinchSpentY) < 14;
        if (gap < 260 && near) {
          if (way === 0 || way === state.pinchSpentDir) { state.pinchSpentBack = 0; return; }
          state.pinchSpentBack += Math.abs(dy);
          if (state.pinchSpentBack < 4) return;
        }
        state.pinchSpent = false;
        state.pinchSpentBack = 0;
      }
      // A twitch the other way inside a running pinch (the fingers relaxing) is not a turn: it is dropped until it adds up to 4.
      if (gap < 260 && state.pinchDir !== 0 && way !== 0 && way !== state.pinchDir) {
        state.pinchBack += Math.abs(dy);
        if (state.pinchBack < 4) return;
        state.pinchBack = 0;   // taken as a real turn: the next twitch is counted from nothing
      } else if (way !== 0) {
        state.pinchBack = 0;
      }
    }

    handOverFlight();   // HAND MEND 4: the lab called cancelFlight() here
    markInput();

    if (isPinch || isLineWheel) {
      _ndc.set(
        ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
        -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1)
      );
      _raycaster.setFromCamera(_ndc, camera);
      _rayDir.copy(_raycaster.ray.direction);

      const stepRatio = isPinch
        ? clamp(-dy * 0.011 * params.zoomSpeed, -0.34, 0.34)
        : clamp(-Math.sign(dy) * 0.16 * params.zoomSpeed, -0.34, 0.34);

      const oldDist = state.tDist;
      const newDist = clamp(oldDist * Math.exp(-stepRatio * 0.90), 6, 1050);
      const dDist = oldDist - newDist;

      state.riseFlip = false;     // a pinch ends the trip: from here the sky moves as paper under the fingers
      state.comingDown = false;   // a pinch ends a way down by swipes
      state.landing = false;      // and a landing (a pinch on the town that arrives begins one of its own, below)
      state.slidTo = 0;           // and a rise (mend 5): a swipe up after a pinch slides as after any other act (fourth and fifth review, cases Y21 and Y31)
      // HAND MEND 1: what is under the pointer when a pinch begins is the point the view scales about, so it stays under the pointer.
      // One gesture keeps one anchor: steps closer together than 260 ms, the pointer within 14 px, the same way, in the same family view.
      const zcNow = getZoneConstraint ? getZoneConstraint() : null;
      const zoneNow = zcNow ? zcNow.center : null;
      const wayNow = stepRatio > 0 ? 1 : stepRatio < 0 ? -1 : 0;
      const sameGesture = state.pinchAnchorAt > 0 && tNow - state.pinchAnchorAt < 260
        && Math.hypot(e.clientX - state.pinchAnchorX, e.clientY - state.pinchAnchorY) < 14
        && state.pinchAnchorZone === zoneNow
        && (wayNow === 0 || state.pinchDir === 0 || wayNow === state.pinchDir);
      if (!sameGesture) {
        const before = state.pinchAnchor;
        const beforeZone = state.pinchAnchorZone;
        state.pinchAnchor = getPinchAnchor ? getPinchAnchor(e.clientX, e.clientY, e.target) : null;
        // HAND MEND 1: the held thing is picked in the drawn view, and the view may still be on its way to its target (a second
        // pinch begun before the first has settled, or before a swipe's pan has). The target is moved across the view so that
        // the held point lies at the same place on the screen there as it is drawn now; place and distance going at one rate,
        // it then keeps that place all the way. A view at rest is not moved at all, wherever in its figure the pointer is.
        // Not for the town (a way down, not a hold), and not while the view is still turning (the two views then look two
        // ways, and the sum below would be wrong; a flight just cut short is such a view): then nothing is moved, as before.
        // (Fifth review of 1 Dec, case Y26: the star of a second pinch begun 150 ms after the first ended 13 px from the
        // pointer. A first form brought the held point under the pointer itself and so pulled a kanji picked off its middle
        // toward the pointer, on a view at rest, and it skipped the move above a certain size, which made an edge: a pan of
        // 2.97 units left was taken up, one of 3.04 was not. The narrow reading of 1 Dec, case Y33.)
        if (state.pinchAnchor && state.pinchAnchor.point && state.pinchAnchor.kind !== 'town' && stepRatio > 0
          && Math.abs(wrapAngleDelta(state.tYaw - state.yaw)) < 0.002 && Math.abs(state.tPitch - state.pitch) < 0.002) {
          _anchorTmp.copy(state.pinchAnchor.point).sub(camera.position);   // from the drawn eye to the held point
          const zDrawn = _anchorTmp.dot(_forward), aDrawn = _anchorTmp.dot(_right), bDrawn = _anchorTmp.dot(_up);
          _anchorTmp.copy(state.pinchAnchor.point).sub(state.tPivot).addScaledVector(_forward, state.tDist);   // from the target view's eye to it
          const zThere = _anchorTmp.dot(_forward);
          if (zDrawn > 1 && zThere > 1) {
            const moveRight = _anchorTmp.dot(_right) - aDrawn * zThere / zDrawn;
            const moveUp = _anchorTmp.dot(_up) - bDrawn * zThere / zDrawn;
            state.tPivot.addScaledVector(_right, moveRight).addScaledVector(_up, moveUp);
          }
        }
        state.pinchAnchorX = e.clientX;
        state.pinchAnchorY = e.clientY;
        state.pinchAnchorZone = zoneNow;
        // A gentle hand pinches in small pinches. Those at the nearest of the same thing add up, for three seconds each,
        // so two or three small pinches go in as one firm pinch does. Anything else starts the count again.
        const sameThing = !!before && !!state.pinchAnchor && before.kind === state.pinchAnchor.kind
          && before.id === state.pinchAnchor.id && beforeZone === zoneNow;
        if (!(sameThing && tNow - state.pinchPushAt < 3000)) state.pinchPush = 0;
      }
      state.pinchAnchorAt = tNow;
      if (wayNow !== 0) state.pinchDir = wayNow;
      if (wayNow < 0) state.pinchPush = 0;     // only a pinch that keeps going in, at the limit, counts toward going through
      if (wayNow < 0) state.townPinchAt = 0;   // a pinch out ends a way down by pinch
      const townAnchor = !!state.pinchAnchor && state.pinchAnchor.kind === 'town';
      // Version 11 calls everything under 252 the city, but 68 of the 194 families stand under that line (the lowest at 146).
      // So the city's rules hold only where nothing is named under the pointer; the engine names nothing below the roofs.
      // A pinch out below 252 is always version 11's own rise over the roofs.
      const inCity = !zcNow && state.tPivot.y < 252 && (stepRatio < 0 || !state.pinchAnchor);

      if (inCity) {
        // Below the roofs the camera keeps version 11's own rules, unchanged.
        const lateralOffset = _rayDir.clone().sub(_forward);
        state.tDist = newDist;
        if (stepRatio < 0) {
          // Zooming OUT from Kyoto Alley cranes effortlessly UP into Rooftops -> Night Sky!
          liftOutOfCityOnZoomOut(oldDist, newDist);
        } else if (stepRatio > 0 && state.tPivot.y < 140 && _forward.y > 0.22) {
          state.tPivot.addScaledVector(_forward, Math.max(2.4, oldDist * 0.72) * stepRatio);
        } else {
          state.tPivot.addScaledVector(lateralOffset, dDist * 0.62);
          if (newDist <= 7.5 && stepRatio > 0) {
            state.tPivot.addScaledVector(_rayDir, Math.max(1.8, oldDist * 0.35) * stepRatio);
          }
        }
        state.pinchPush = 0;
        state.pinchOut = 0;
      } else {
        // Going in, the view scales about the named thing. Going out it scales about the pointer's own point and comes home
        // to the whole atlas: a hand that pinches out wants the wide view, not one star held in place.
        const anchor = stepRatio > 0 ? state.pinchAnchor : null;
        // The nearest the view comes to its anchor: a family fills the view at 62, a kanji at 9 (36 inside a family).
        let useDist = newDist;
        if (zcNow && stepRatio > 0) useDist = Math.max(useDist, Math.min(oldDist, zcNow.minDist ?? 26));   // at a family's nearest the view stays where it is
        if (anchor && anchor.minDist && stepRatio > 0) useDist = Math.max(useDist, Math.min(oldDist, anchor.minDist));
        // In a family the far limit is the family's. A step never lands past it, so version 11's own rule (leave when one
        // single step lands four past the limit) never fires for a pinch; what a step would go past the limit is push out.
        let over = 0;
        if (zcNow && stepRatio < 0) {
          const farLimit = zcNow.maxDist ?? 185;
          if (useDist > farLimit) {
            over = Math.log(useDist / farLimit) / 0.90;
            useDist = Math.max(oldDist, farLimit);
          }
        }
        const k = useDist / Math.max(1e-6, oldDist);
        if (anchor && anchor.arriveAtMin) {
          // The town: a way down, not a magnifier. What is left of the way shrinks with what is left of the distance,
          // so the eye stands in the alley's own opening view when the distance is the alley's.
          if (useDist - anchor.minDist < 1.5) useDist = anchor.minDist;   // within a hair of arriving is arrived
          const left = clamp((useDist - anchor.minDist) / Math.max(1e-6, oldDist - anchor.minDist), 0, 1);
          state.tPivot.sub(anchor.point).multiplyScalar(left).add(anchor.point);
          // HAND MENDS: arrived by pinch is a landing too: until the eye has turned in, the walls do not push the landed target
          // (fourth review of 1 Dec, case Y23: a pinch down from a sideways view ended 1.2 off the alley's middle)
          if (useDist === anchor.minDist) { state.landing = true; state.landingLeft = 1.5; }
          if (anchor.pitch != null) {
            state.tPitch += (anchor.pitch - state.tPitch) * (1 - left);
            state.tYaw += wrapAngleDelta((anchor.yaw || 0) - state.tYaw) * (1 - left);
          }
          state.townPinchAt = tNow;
          state.townPinchX = e.clientX;
          state.townPinchY = e.clientY;
        } else if (anchor) {
          state.tPivot.sub(anchor.point).multiplyScalar(k).add(anchor.point);
        } else {
          // Nothing named under the pointer: the point the eye sees there now, on the pointer's ray at the pivot's depth.
          const along = state.dist / Math.max(0.05, _rayDir.dot(_forward));
          _anchorTmp.copy(camera.position).addScaledVector(_rayDir, along);
          state.tPivot.sub(_anchorTmp).multiplyScalar(k).add(_anchorTmp);
          if (newDist <= 7.5 && stepRatio > 0) {
            state.tPivot.addScaledVector(_rayDir, Math.max(1.8, oldDist * 0.35) * stepRatio);
          }
        }
        state.tDist = useDist;
        // The far end of a pinch out is the whole atlas: the view comes home as it nears the limit.
        if (stepRatio < 0 && skyHome && !zcNow && useDist > 420) {
          const far = clamp((useDist - 420) / 520, 0, 1);
          state.tPivot.lerp(skyHome, Math.min(1, far * far * 0.6 + (useDist >= 1040 ? 0.5 : 0)));
        }
        // HAND MEND 3, the way in: a pinch that goes on when the view can come no nearer goes into the thing.
        if (anchor && !townAnchor && stepRatio > 0 && onPinchThrough && useDist >= oldDist - 1e-3) {
          state.pinchPush += stepRatio;
          state.pinchPushAt = tNow;
          if (state.pinchPush > 0.42) {
            resetHand();
            spendPinch(1, e);
            clampToWorldVolume(state.tPivot);
            onPinchThrough(anchor);
            return;
          }
        } else if (stepRatio !== 0) {
          state.pinchPush = 0;
        }
        // HAND MEND 3, the way out: version 11 lets a family go only when one single step lands four past its far limit,
        // so a hand whose pinch comes in small steps (a real trackpad's) stays held at the limit for ever. A pinch out that
        // goes on at the limit leaves the family; small pinches add up for three seconds each, as they do on the way in.
        if (zcNow && stepRatio < 0 && onZoneZoomOut) {
          if (state.pinchOutZone !== zoneNow || tNow - state.pinchOutAt > 3000) state.pinchOut = 0;
          if (over > 0) {
            state.pinchOut += over;
            state.pinchOutAt = tNow;
            state.pinchOutZone = zoneNow;
            if (state.pinchOut > 0.25) {
              resetHand();
              spendPinch(-1, e);
              clampToWorldVolume(state.tPivot);
              onZoneZoomOut();
              return;
            }
          }
        } else if (stepRatio > 0) {
          state.pinchOut = 0;
        }
      }
      clampToWorldVolume(state.tPivot);
      applyZoneConstraints(stepRatio < 0);
    } else if (e.shiftKey) {
      state.landing = false;   // HAND MENDS: a turn by the hand ends a landing (third review of 1 Dec)
      state.tYaw -= dx * 0.0036 * params.orbitSpeed;
      state.tPitch = clamp(state.tPitch + dy * 0.0036 * params.orbitSpeed, -1.28, 1.28);
    } else {
      const zc = getZoneConstraint ? getZoneConstraint() : null;
      const horizScale = Math.max(0.038, state.tDist * 0.00145) * params.panSpeed;
      const inCityCanyon = !zc && state.tPivot.y < 252;
      const vertScale = inCityCanyon
        ? (state.comingDown ? WAY_HOME : climbScale(state.tPivot.y)) * params.panSpeed
        : Math.max(0.058, state.tDist * 0.00165) * params.panSpeed;

      const tSwipe = performance.now();
      // WHICH WAY IS UP. A Mac sends deltaY > 0 when the fingers go up (its scrolling is "natural" unless a person turns that
      // off), and this camera has always read that as down: in the street, where there is no further down, a swipe up did
      // nothing at all. In the street both ways now lead up, and the way he took is remembered for the trip: the other way
      // brings him back. A pinch, a click that flies, or the place bar ends the trip; after that the sky moves as paper
      // under the fingers, as it always has.
      const raw = dy;
      const sinceSwipe = tSwipe - state.lastSwipeAt;
      if (!zc && state.tPivot.y <= STREET_FLOOR && state.landSign !== 0) {
        // Down is done. A hand that goes on the same way after it has landed is still coming down, not asking for the sky again.
        if (Math.sign(raw) === state.landSign && Math.abs(raw) > 0.6 * Math.abs(dx) && tSwipe - state.landSignAt < 700) {
          state.landSignAt = tSwipe;
          state.lastSwipeAt = tSwipe;
          return;
        }
        if (tSwipe - state.landSignAt >= 700) { state.landSign = 0; state.riseFlip = false; state.swipeLanded = false; state.landedOff = 0; }
      }
      if (!zc && !state.riseFlip && state.tPivot.y <= STREET_FLOOR && state.landSign === 0) {
        if (sinceSwipe > 250) state.riseAsk = 0;
        if (raw > 0 && raw > 1.5 * Math.abs(dx)) {
          state.riseAsk += raw;
          if (state.riseAsk > 16) state.riseFlip = true;
        }
      }
      if (state.riseFlip) dy = -raw;
      else if (!zc && raw > 0 && state.tPivot.y <= STREET_FLOOR) dy = 0;   // (the stones: a swipe that asks for the sky must not first sink the eye)
      if (sinceSwipe > 250 || state.tPivot.y <= STREET_FLOOR) state.riseCap = !zc && state.tPivot.y < 100;

      const stepR = dx * horizScale;
      const stepU = -dy * vertScale;
      // HAND MEND 2: a swipe that has just landed the eye in the alley is spent; its momentum tail moves nothing more.
      // HAND MENDS: the usual gap between this stream's wheel steps. A pause is a gap much longer than that: 50 ms means lifted
      // fingers on a trackpad whose steps come 8 ms apart, and means nothing in a stream that comes 67 ms apart (a slow page; the
      // test driver: the older case W5 arrives so). The measure follows the smallest gaps: it drops to a smaller gap at once and
      // creeps up by one ms a step, so a pause does not raise it and a stream that is slow all along does. (An average let one
      // gap of 60 ms hide the next pause of 60: the fourth narrow reading of 1 Dec.)
      const gapNow = tSwipe - state.lastSwipeAt;
      const usualGap = state.swGap;
      if (gapNow < 200) state.swGap = Math.max(4, Math.min(gapNow, state.swGap + 1));
      if (state.swipeLanded) {
        if (tSwipe - state.lastSwipeAt < 200) {
          // What is swallowed is the rest of the swipe that landed it: every step that still goes down, whatever its slant and
          // however the tail curves, and every step level to the side while the stream has not paused (a slanting tail whose
          // downward part has died away). Travel another way adds up by its length, what goes down again takes it back, and at
          // 4 a new swipe begins: a step up always counts; a step level to the side counts once the stream has paused since the
          // landing (the fingers have lifted and come down again: a gap of 50 ms or more that is also three times the stream's
          // usual gap). So a twitch in the tail releases nothing, and a swipe up, or a swipe to the side begun after the
          // smallest pause, is felt after its first few units.
          // (Version 14 with the first set swallowed every step that did not go up and let any step up release the landing:
          // second review of 1 Dec, case Y2, one step of a tenth upward and the rest of the tail lowered the eye under the
          // opening view; and a swipe level to the side begun 58 ms after a landing was swallowed whole, case Y32. His own
          // recorded swipes to the side are mostly exactly level: 111 of 155 steps in one. Five forms of mine in between each
          // lost something: a rule by single steps swallowed a gentle swipe (Y10); a count that any step down emptied did the
          // same with mixed steps (Y20); a rule by the landing swipe's direction let a curving or slanting tail release itself
          // and swallowed a fresh swipe within 60 degrees of the old (Y18, Y28, Y29); a count of upward travel alone swallowed
          // a swipe to the side (Y32); a count of every level step let a tail that ran on level pan the view, the older case W5;
          // and a pause read as 50 ms flat did the same wherever the steps themselves come 67 ms apart, W5 again.)
          if (gapNow >= 50 && gapNow >= 3 * usualGap) state.landedPaused = true;
          if (dy > 0) state.landedOff = Math.max(0, state.landedOff - dy);
          else if (dy < 0 || state.landedPaused) state.landedOff += Math.hypot(dx, dy);
          if (state.landedOff < 4) { state.lastSwipeAt = tSwipe; return; }
        }
        state.swipeLanded = false;
        state.landedOff = 0;
      }
      state.landSign = 0;
      state.landing = false;      // HAND MENDS: a swipe that moves the view ends a landing
      state.lastSwipeAt = tSwipe;
      state.pinchAnchor = null;   // a swipe ends what a pinch was holding and counting
      state.pinchAnchorAt = 0;
      state.pinchDir = 0;
      state.pinchPush = 0;
      state.pinchOut = 0;
      const yBeforeSwipe = state.tPivot.y;
      state.tPivot.addScaledVector(_right, stepR * SWIPE_GAIN);
      state.tPivot.addScaledVector(_up, stepU * SWIPE_GAIN);
      if (state.riseCap && dy < 0 && state.tPivot.y > SKY_HEIGHT) state.tPivot.y = Math.max(yBeforeSwipe, SKY_HEIGHT);
      // HAND MEND 2: at the ground a swipe down stops. The part of the move that would go under the ground is taken back
      // whole, so it no longer creeps the eye along the street.
      if (dy > 0 && state.tPivot.y < 1.55 && yBeforeSwipe > state.tPivot.y) {   // version 14's floor (it was 1.85 in version 11; review of 1 Dec, case X3)
        const under = (1.55 - state.tPivot.y) / (yBeforeSwipe - state.tPivot.y);
        state.tPivot.x += _up.x * dy * vertScale * SWIPE_GAIN * under;
        state.tPivot.z += _up.z * dy * vertScale * SWIPE_GAIN * under;
      }

      // Smooth natural framing expansion as you rise above the Kyoto rooftops into the open Night Sky!
      if (inCityCanyon && dy < 0 && state.tPivot.y > 16) {
        const climbFrac = clamp((state.tPivot.y - 16) / 245, 0, 1);
        const naturalDist = 36 + climbFrac * 265;
        if (state.tDist < naturalDist) {
          state.tDist = Math.min(naturalDist, state.tDist + Math.abs(dy) * 0.15);
        }
        slideWithTheClimb(yBeforeSwipe, state.tPivot.y);   // HAND MEND 5 (version 14: a fixed share of what is left, at every wheel event)
      }
      // HAND MEND 2: the way down is the way up reversed. It is for a hand that comes down from high above the eaves: a swipe
      // down that begins at 100 or higher begins it; a hand that turns upward again by more than a twitch ends it; a pinch,
      // a click, a key or a flight ends it. It works under 120 only: no kanji stands lower than 125, so nothing in the sky
      // is pulled. The pull follows how far this step really came down: a step that covers a tenth of the way that is left
      // brings the eye a tenth of the way home. So the momentum tail of a swipe, many tiny steps, moves it by tiny amounts,
      // a hand that stops above the street is left where it stopped, and a way down taken up again after a pause is the
      // same way down. At the ground the eye stands in the alley's own opening view, turned back along the street.
      state.townPinchAt = 0;   // a swipe ends a way down by pinch
      if (dy < 0) {
        state.upSince += -dy;
        if (state.upSince > 6) state.comingDown = false;
      } else if (dy > 0) {
        state.upSince = 0;
      }
      if (dy > 0 && !zc && yBeforeSwipe >= 100 && state.tPivot.y < 252) state.comingDown = true;
      if (state.comingDown && dy > 0 && !zc) {
        const top = Math.min(yBeforeSwipe, 120);
        const drop = top - state.tPivot.y;
        if (drop > 0) {
          const share = clamp(drop / Math.max(1e-6, top - 2.25), 0, 1);
          state.tDist += (36 - state.tDist) * share;
          state.tPivot.z += (-14 - state.tPivot.z) * share;
          state.tPivot.x += (0 - state.tPivot.x) * share;
          state.slidTo = Math.min(state.slidTo, state.tPivot.y);   // HAND MEND 5: this way down takes the slide back, so these heights are climbed anew (fourth review of 1 Dec, case Y19)
          state.tYaw += wrapAngleDelta(0 - state.tYaw) * share;
          state.tPitch += (-0.015 - state.tPitch) * share;
        }
        if (state.tPivot.y <= 2.25) landInAlley();
      }

      clampToWorldVolume(state.tPivot);
      if (!zc && dy > 0 && yBeforeSwipe > STREET_FLOOR && state.tPivot.y <= STREET_FLOOR && state.landSign === 0) {
        state.landSign = Math.sign(raw);   // a short hop that comes down is down too
        state.landSignAt = tSwipe;
      }
      clampStreetCorridor(state.tPivot);
      applyZoneConstraints(false);
    }
  }, { passive: false, signal: sig });

  // (Safari's pinch comes here as a wheel step with Control held, like every other trackpad's: safari-pinch.js.)

  // 3-LAW TOUCH HANDLER
  let multiTouchActive = false;
  let touchPinchDist = 0;
  let touchMidX = 0;
  let touchMidY = 0;
  wheelHost.addEventListener('touchstart', (e) => {
    if (isScrollableUiTarget(e.target)) return;
    if (e.touches.length >= 2) {
      e.preventDefault();
      multiTouchActive = true;
      state.dragging = false;
      state.activePointerId = null;
      canvas.classList.remove('is-dragging');
      cancelFlight();
      markInput();
      const [a, b] = [e.touches[0], e.touches[1]];
      touchPinchDist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      touchMidX = (a.clientX + b.clientX) * 0.5;
      touchMidY = (a.clientY + b.clientY) * 0.5;
    }
  }, { passive: false, signal: sig });
  wheelHost.addEventListener('touchmove', (e) => {
    if (isScrollableUiTarget(e.target)) return;
    if (e.touches.length >= 2) {
      e.preventDefault();
      multiTouchActive = true;
      state.dragging = false;
      markInput();
      const [a, b] = [e.touches[0], e.touches[1]];
      const d = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      const mx = (a.clientX + b.clientX) * 0.5;
      const my = (a.clientY + b.clientY) * 0.5;
      const rect = getHostRect ? getHostRect() : canvas.getBoundingClientRect();
      let zoomedOut = false;
      if (touchPinchDist > 8 && d > 8) {
        const ratio = d / touchPinchDist;
        const oldDist = state.tDist;
        const newDist = clamp(oldDist / Math.pow(ratio, params.zoomSpeed * 1.05), 6, 1050);
        zoomedOut = newDist > oldDist;
        _ndc.set(
          ((mx - rect.left) / Math.max(1, rect.width)) * 2 - 1,
          -(((my - rect.top) / Math.max(1, rect.height)) * 2 - 1)
        );
        _raycaster.setFromCamera(_ndc, camera);
        const lateral = _raycaster.ray.direction.clone().sub(_forward);
        state.tDist = newDist;
        if (zoomedOut) liftOutOfCityOnZoomOut(oldDist, newDist);
        else state.tPivot.addScaledVector(lateral, (oldDist - newDist) * 0.55);
      }
      const moveScale = Math.max(0.055, state.tDist * 0.0018) * params.panSpeed;
      const vertTouchScale = state.tPivot.y < 245 ? Math.max(0.20, moveScale) : moveScale;
      state.tPivot.addScaledVector(_right, -(mx - touchMidX) * moveScale);
      state.tPivot.addScaledVector(_up, (my - touchMidY) * vertTouchScale);
      clampToWorldVolume(state.tPivot);
      applyZoneConstraints(zoomedOut);
      touchPinchDist = d;
      touchMidX = mx;
      touchMidY = my;
    }
  }, { passive: false, signal: sig });
  wheelHost.addEventListener('touchend', (e) => {
    if (e.touches.length < 2) multiTouchActive = false;
  }, { signal: sig });

  // Single-pointer orbit / shift-pan
  canvas.addEventListener('pointerdown', (e) => {
    if (multiTouchActive || (e.pointerType === 'touch' && !e.isPrimary)) return;
    if (e.button !== 0 && e.button !== 2) return;
    resetHand();   // HAND MENDS: a click or a drag begins a new act (the flight is stopped where it is, as in version 11)
    if (!state.flight || performance.now() >= state.flight.lockUntil) cancelFlight();
    state.dragging = true;
    state.activePointerId = e.pointerId;
    state.shiftDrag = e.shiftKey || e.button === 2;
    state.lastX = state.downX = e.clientX;
    state.lastY = state.downY = e.clientY;
    state.movedDist = 0;
    state.fingerWay = e.pointerType === 'touch' && !state.shiftDrag ? 'asking' : 'look';
    canvas.classList.add('is-dragging');
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  }, { signal: sig });

  canvas.addEventListener('pointermove', (e) => {
    if (!state.dragging || multiTouchActive || e.pointerId !== state.activePointerId) return;
    const dx = e.clientX - state.lastX;
    const dy = e.clientY - state.lastY;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    state.movedDist += Math.hypot(dx, dy);
    if (state.flight && performance.now() < state.flight.lockUntil) {
      if (state.movedDist < 18) return;
      cancelFlight();
    }
    markInput();

    // One finger on glass: across is a look round, up or down is the swipe of a trackpad (the same steps, by the same road),
    // so on a phone too one swipe up goes to the sky. The first 8 px say which, and the stroke keeps it. No tail: the finger is the whole of it.
    if (state.fingerWay === 'asking') {
      if (state.movedDist < 8) return;
      state.fingerWay = Math.abs(e.clientY - state.downY) > 1.3 * Math.abs(e.clientX - state.downX) ? 'swipe' : 'look';
    }
    if (state.fingerWay === 'swipe') {
      canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -dy * FINGER_GAIN, clientX: e.clientX, clientY: e.clientY, bubbles: true, cancelable: true }));
      return;
    }

    if (state.shiftDrag) {
      const moveScale = Math.max(0.042, state.tDist * 0.00155) * params.panSpeed;
      state.tPivot.addScaledVector(_right, -dx * moveScale);
      state.tPivot.addScaledVector(_up, dy * moveScale);
      clampToWorldVolume(state.tPivot);
      applyZoneConstraints(false);
    } else {
      const dYaw = -dx * 0.0038 * params.orbitSpeed;
      const dPitch = dy * 0.0034 * params.orbitSpeed;
      state.tYaw += dYaw;
      state.tPitch = clamp(state.tPitch + dPitch, -1.28, 1.28);
    }
  }, { signal: sig });

  const endDrag = (e) => {
    if (state.activePointerId === null || e.pointerId === state.activePointerId) {
      state.dragging = false;
      state.activePointerId = null;
      canvas.classList.remove('is-dragging');
    }
  };
  canvas.addEventListener('pointerup', endDrag, { signal: sig });
  canvas.addEventListener('pointercancel', endDrag, { signal: sig });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal: sig });

  window.addEventListener('keydown', (e) => {
    if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
    const k = e.key.toLowerCase();
    // HAND MENDS: a key begins a new act. Not the keys that only accompany a wheel (a mouse's zoom is the wheel with Control held).
    if (!['control', 'meta', 'shift', 'alt'].includes(k)) resetHand();
    if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      state.keys.add(k);
      markInput();
    }
  }, { signal: sig });
  window.addEventListener('keyup', (e) => {
    state.keys.delete(e.key.toLowerCase());
    // HAND MENDS: a mouse user who lets go of Control has ended the wheel gesture (a trackpad's pinch sends no key at all).
    if (e.key === 'Control' || e.key === 'Meta') { state.pinchSpent = false; state.pinchSpentBack = 0; state.pinchDir = 0; state.pinchBack = 0; }
  }, { signal: sig });
  window.addEventListener('blur', clearHeldInputs, { signal: sig });

  function update(dt) {
    const safeDt = Math.min(dt, 0.05);

    if (state.keys.size && !state.flight) {
      const atStreet = state.pivot.y < 14;
      const cruise = (atStreet ? 10.5 : Math.max(18, state.dist * 0.72)) * safeDt * params.panSpeed;
      const fwdAxis = atStreet ? _flatFwd : _forward;
      if (state.keys.has('w') || state.keys.has('arrowup')) state.tPivot.addScaledVector(fwdAxis, cruise);
      if (state.keys.has('s') || state.keys.has('arrowdown')) state.tPivot.addScaledVector(fwdAxis, -cruise);
      if (state.keys.has('d') || state.keys.has('arrowright')) state.tPivot.addScaledVector(_right, cruise * (atStreet ? 0.6 : 1.0));
      if (state.keys.has('a') || state.keys.has('arrowleft')) state.tPivot.addScaledVector(_right, -cruise * (atStreet ? 0.6 : 1.0));
      if (state.keys.has('e')) state.tPivot.addScaledVector(_up, cruise * (atStreet ? 1.4 : 0.7));
      if (state.keys.has('q')) state.tPivot.addScaledVector(_up, -cruise * 0.7);
      clampToWorldVolume(state.tPivot);
      applyZoneConstraints(false);
    }

    if (state.flight) {
      const f = state.flight;
      const rawT = clamp((performance.now() - f.t0) / f.dur, 0, 1);
      // Quintic smootherstep for cinema-grade zero-jerk acceleration & landing!
      const t = rawT * rawT * rawT * (rawT * (rawT * 6 - 15) + 10);

      state.pivot.lerpVectors(f.startPivot, f.endPivot, t);
      state.tPivot.copy(state.pivot);
      state.yaw = state.tYaw = f.startYaw + f.dYaw * t;
      state.pitch = state.tPitch = f.startPitch + f.dPitch * t;

      const lift = 4 * t * (1 - t);
      const linD = f.startDist + (f.endDist - f.startDist) * t;
      state.dist = state.tDist = linD + (f.peakDist - linD) * lift * 0.45;

      if (rawT >= 1) {
        const cb = f.onArrive;
        state.flight = null;
        if (cb) cb();
      }
    } else if (state.strolling) {
      // Gentle meditative Kyoto night stroll down the wet stone alley -> crossing -> gazing up to the sky!
      state.strollT += safeDt;
      const st = state.strollT;
      if (state.tPivot.z > -82) {
        state.tPivot.z -= safeDt * 2.45;
        state.tPivot.x = Math.sin(st * 0.35) * 0.55;
        state.tPivot.y = 2.2 + Math.max(0, (-state.tPivot.z - 42) * 0.08);
        state.tYaw = Math.sin(st * 0.28) * 0.14;
        state.tPitch = -0.025 - Math.max(0, (-state.tPivot.z - 55) * 0.004);
        state.tDist = 15.5;
      } else {
        // Gracefully ascend past the Torii & viaduct into the Night Sky!
        state.tPivot.y = Math.min(276, state.tPivot.y + safeDt * 24.0);
        state.tDist = Math.min(310, state.tDist + safeDt * 26.0);
        state.tPitch = state.tPitch + (0.04 - state.tPitch) * safeDt * 1.2;
        if (state.tPivot.y >= 274) setStroll(false);
      }
      const sAlpha = 1 - Math.exp(-safeDt * 4.2);
      state.pivot.lerp(state.tPivot, sAlpha);
      state.yaw += (state.tYaw - state.yaw) * sAlpha;
      state.pitch += (state.tPitch - state.pitch) * sAlpha;
      state.dist += (state.tDist - state.dist) * sAlpha;
    } else {
      if (state.ambientDrift && !state.dragging) {
        state.tYaw += safeDt * 0.04;
      }

      // Everything follows its target at one rate (HAND_RATE). An arrival the hand did not draw takes the gentler one; the
      // change from one to the other is itself gradual, so no step is seen.
      const wanted = state.landing || performance.now() < state.easeUntil ? ARRIVE_RATE : HAND_RATE;
      state.followRate += (wanted - state.followRate) * Math.min(1, safeDt * 18);
      const follow = 1 - Math.exp(-safeDt * state.followRate);
      // HAND MEND 1: the place follows its target at the distance's rate. A pinch scales the view about the held point in its
      // targets; drawn at two rates (the place at 5.5 a second, the distance at 6.2) the held point swung away from the pointer
      // on the way and came back at rest, up to 60 px for a near star (second review of 1 Dec, case Y5). Two forms that switched
      // rates, by a clock and then by the distance's own state, each left a hitch where they switched; a third that slowed the
      // distance to the place's rate moved what the page decides by the drawn distance (third, fourth and fifth review). The
      // distance is drawn exactly as version 14 draws it; the place is a little quicker after the fingers, always.
      state.pivot.lerp(state.tPivot, follow);
      state.yaw += (state.tYaw - state.yaw) * follow;
      state.pitch += (state.tPitch - state.pitch) * follow;
      state.dist += (state.tDist - state.dist) * follow;
      // HAND MENDS: a landing is over when the eye has arrived and turned in, and after a second and a half of drawn time at the latest
      if (state.landing) {
        state.landingLeft -= safeDt;
        const there = state.pivot.distanceToSquared(state.tPivot) < 0.0025 && Math.abs(state.dist - state.tDist) < 0.2
          && Math.abs(wrapAngleDelta(state.tYaw - state.yaw)) < 0.01 && Math.abs(state.tPitch - state.pitch) < 0.01;
        if (state.landingLeft <= 0 || there) state.landing = false;
      }
    }

    applyCamera();
  }

  function destroy() {
    clearHeldInputs();
    cancelFlight();
    ac.abort();
  }

  applyCamera();

  return {
    state,
    flyTo,
    walkToStreetPoint,
    setStroll,
    cancelFlight,
    resetHand,
    spendPinch,
    clearHeldInputs,
    holdHere,
    markInput,
    update,
    destroy,
    wasClick: () => state.movedDist < 6,
  };
}
