// A kanji as cut architectural relief: its own strokes, raised, hinged and lit.
// Stroke geometry: KanjiVG by Ulrich Apel, CC BY-SA 3.0, supplied at runtime (unmodified paths).

const SVG = 'http://www.w3.org/2000/svg';
const HTML = 'http://www.w3.org/1999/xhtml';

const BOX = 109;                // KanjiVG's square
const BLEED = 7;                // room around it for raised and swung pieces
const SPAN = BOX + BLEED * 2;
const RAIL = {x: 26.5, y: 106.5, length: 56};

const HEIGHT = 4.8;             // how far the faces stand above the ground
const VIEW = [-.08, -.4];       // page drift of one unit of height, as the reader sees it
const CAST = [.3, .5];          // the same unit, as the light throws it onto the ground

const SLOP = 3;                 // px of travel before a press counts as a drag
const STEP = .05;
const KEY_STEPS = {ArrowRight: STEP, ArrowUp: STEP, ArrowLeft: -STEP, ArrowDown: -STEP, PageUp: .2, PageDown: -.2};

// Pieces are contiguous stroke ranges, in stroke order. Angles are degrees at full travel:
// yaw lifts the right-hand side about x = hx, pitch lifts the lower side about y = hy.
const PIECES = {
  gate: [
    {skin: 'timber', from: 0, to: 4, hx: 14, yaw: 50},
    {skin: 'timber', from: 4, to: 8, hx: 95, yaw: -54},
    {skin: 'ivory', from: 8},
  ],
  rain: [
    {skin: 'patina', from: 0, to: 4, hy: 12, pitch: 24, lift: 12},
    {skin: 'drops', from: 4, to: 8, hy: 12, pitch: 16, lift: 8},
    {skin: 'ivory', from: 8},
  ],
  thread: [
    {skin: 'cord', from: 0, to: 6, hx: 12, yaw: 26, dx: -6},
    {skin: 'chalk', from: 6, hx: 97, yaw: -10, dx: 3},
  ],
  cord: [{skin: 'cord', from: 0, yaw: 26, dx: -6}],
  stone: [{skin: 'ivory', from: 0, yaw: 34, pitch: 12}],
};

// Painted from the ground up. depth is measured back from the face; nudge is in page units.
const WALLS = [1, .75, .5, .25].map((part, i) => ({name: `wall-${i + 1}`, depth: HEIGHT * part}));
const SURFACE = {
  timber: [{name: 'grain'}],
  patina: [{name: 'fleck'}],
  cord: [{name: 'strand', nudge: [-.5, -.4]}, {name: 'ply', nudge: [.5, .4]}],
};
const layersFor = skin => [
  ...WALLS,
  {name: 'windows', depth: HEIGHT / 2, edge: true},
  {name: 'bevel', depth: .5},
  {name: 'face'},
  ...(SURFACE[skin] ?? []),
  {name: 'glint', nudge: [-.35, -.5]},
];

const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi;
const ARITY = {M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, Z: 0};
const MAX_PATH = 4000;
const MAX_COMMAND = 256;       // keeps a single command's argument regexes bounded

const clamp = t => Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
const startOf = d => (String(d).match(NUMBER) ?? []).slice(0, 2).map(Number);

function isStroke(d) {
  if (typeof d !== 'string' || d.length > MAX_PATH || !/^\s*M[MLHVCSQTZ\d.,\s+e-]+$/i.test(d)) return false;
  let drawn = false;
  for (const [segment] of d.trim().matchAll(/[MLHVCSQTZ][^MLHVCSQTZ]*/gi)) {
    if (segment.length > MAX_COMMAND) return false;
    const command = segment[0].toUpperCase(), args = segment.slice(1);
    const numbers = args.match(NUMBER) ?? [], arity = ARITY[command];
    if (arity ? !numbers.length || numbers.length % arity : numbers.length) return false;
    if (!numbers.every(n => Math.abs(n) <= BOX * 2)) return false;
    // What is left between the numbers may only be space and single commas.
    if (!/^\s*(?:#\s*(?:,\s*(?=#))?)*$/.test(args.replace(NUMBER, '#'))) return false;
    // A lone move (or a run of moves) has no stroke to draw.
    if (command !== 'M' && command !== 'Z') drawn = true;
  }
  return drawn && d.match(NUMBER)?.length > 2 && startOf(d).every(n => n >= 0 && n <= BOX);
}

// A split needs the part to be named, and the strokes to begin where that part is written.
function structureOf({ch, paths, radical, components}) {
  const starts = Array.isArray(paths) ? Array.from(paths, startOf) : [];
  const named = part => ch === part
    || (Array.isArray(components) ? components[0] === part : components == null && radical === part);
  const lie = (from, to, test) => starts.length >= to && starts.slice(from, to).every(([x, y]) => test(x, y));

  if (named('門') && lie(0, 4, x => x < 46) && lie(4, 8, x => x > 54)) return {mode: 'gate', pieces: PIECES.gate};
  if (named('雨') && lie(0, 8, (x, y) => ch === '雨' || y <= 54)) return {mode: 'rain', pieces: PIECES.rain};
  if (ch === '糸' && starts.length >= 6) return {mode: 'thread', pieces: PIECES.cord};
  // The two low dots tell a left-hand 糸 from forms such as 緊, which also begin on the left.
  if (named('糸') && lie(0, 6, x => x < 47) && lie(4, 6, (x, y) => y > 54)) return {mode: 'thread', pieces: PIECES.thread};
  return {mode: 'stone', pieces: PIECES.stone};
}

// Turn a flat piece about its hinge in space, then flatten it along one oblique direction.
function pose({yaw = 0, pitch = 0, hx = BOX / 2, hy = BOX / 2, dx = 0, lift = 0}, t, [vx, vy] = VIEW) {
  const turn = yaw * t * Math.PI / 180, tip = pitch * t * Math.PI / 180;
  const cy = Math.cos(turn), sy = Math.sin(turn), cp = Math.cos(tip), sp = Math.sin(tip);
  const flatten = (x, y, z) => [x + vx * z, y + vy * z];
  const [a, b] = flatten(cy, -sy * sp, sy * cp);
  const [c, d] = flatten(0, cp, sp);
  const [mx, my] = flatten(dx * t, 0, lift * t);
  return {
    // + 0 keeps negative zero out of the resting identity
    matrix: [a, b, c, d, hx + mx - a * hx - c * hy, hy + my - b * hx - d * hy].map(n => n + 0),
    normal: flatten(-sy, -cy * sp, cy * cp),
  };
}

export function reliefPlan(input, progress) {
  const t = clamp(progress), {mode, pieces} = structureOf(input ?? {}), total = input?.paths?.length ?? 0;
  const matrices = [];
  for (const piece of pieces) {
    const {matrix} = pose(piece, t);
    for (let i = piece.from; i < Math.min(piece.to ?? total, total); i++) matrices.push([...matrix]);
  }
  return {mode, matrices};
}

const place = (node, [a, b, c, d, e, f], x, y) =>
  node.setAttribute('transform', `matrix(${[a, b, c, d, e + x, f + y].map(n => +n.toFixed(4)).join(' ')})`);

const weightFor = count => count <= 6 ? 4.2 : count <= 11 ? 3.7 : count <= 20 ? 3.3 : 2.9;

const mounted = new WeakMap();

export function mountInkRelief(stageBox, options) {
  const {ch, paths, radical, components, say = en => en} = options ?? {};
  const doc = stageBox?.ownerDocument;
  if (!doc?.createElementNS || !stageBox.classList || typeof stageBox.appendChild !== 'function') return null;
  if (typeof ch !== 'string' || !/^\p{Script=Han}$/u.test(ch) || typeof say !== 'function') return null;
  if (!Array.isArray(paths) || paths.length < 1 || paths.length > 40) return null;
  const strokes = Array.from(paths);
  if (!strokes.every(isStroke)) return null;

  const make = (ns, name, className, parent) => {
    const node = doc.createElementNS(ns, name);
    if (className) node.setAttribute('class', className);
    parent?.appendChild(node);
    return node;
  };
  const draw = (parent, className, from, to) => {
    const group = make(SVG, 'g', className, parent);
    for (const d of strokes.slice(from, to)) make(SVG, 'path', '', group).setAttribute('d', d);
    return group;
  };

  const {mode, pieces} = structureOf({ch, paths: strokes, radical, components});
  const weight = weightFor(strokes.length);

  const slider = make(HTML, 'div', `ink-relief ink-relief--${mode}`);
  slider.style.setProperty('--ink-relief-weight', `${weight}px`);
  for (const [name, value] of Object.entries({
    role: 'slider', tabindex: 0, 'aria-valuemin': 0, 'aria-valuemax': 100,
    'aria-label': say(`${ch}, carved in relief`, `${ch}の浮き彫り`),
  })) slider.setAttribute(name, value);
  make(HTML, 'div', 'ink-relief__light', slider);

  const svg = make(SVG, 'svg', 'ink-relief__art', slider);
  svg.setAttribute('viewBox', `${-BLEED} ${-BLEED} ${SPAN} ${SPAN}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');

  // Shadows lie on the ground beneath everything; moving pieces stand in front of still ones.
  const ground = make(SVG, 'g', '', svg);

  const rail = make(SVG, 'g', 'ink-relief__rail', svg);
  for (const [name, y] of [['lip', RAIL.y + .7], ['groove', RAIL.y]])
    make(SVG, 'path', `ink-relief__${name}`, rail).setAttribute('d', `M${RAIL.x} ${y}h${RAIL.length}`);
  const bead = make(SVG, 'circle', 'ink-relief__bead', rail);
  bead.setAttribute('cx', RAIL.x);
  bead.setAttribute('cy', RAIL.y);
  bead.setAttribute('r', 2);

  const built = pieces.filter(piece => piece.from < strokes.length).reverse().map(piece => {
    const shadow = draw(ground, 'ink-relief__shadow', piece.from, piece.to);
    const body = make(SVG, 'g', `ink-relief__piece ink-relief__piece--${piece.skin}`, svg);
    const layers = layersFor(piece.skin).map(layer =>
      ({...layer, node: draw(body, `ink-relief__${layer.name}`, piece.from, piece.to)}));
    return {piece, shadow, layers};
  });

  const cord = built.find(({piece}) => piece.skin === 'cord');
  const face = cord?.layers.find(({name}) => name === 'face')?.node;
  let progress = 0, drag = null, draggedAt = null, destroyed = false, held = null, swallow = false;

  // A point in the SVG page or in the actual, already projected yarn. CTMs include the
  // viewBox, scrolling, ancestor scaling and a previously parked grip. No screen-pixel ratios.
  function local(node, event) {
    try {
      const {a,b,c,d,e,f} = node.getScreenCTM().inverse();
      const x = a * event.clientX + c * event.clientY + e;
      const y = b * event.clientX + d * event.clientY + f;
      return Number.isFinite(x) && Number.isFinite(y) ? {x,y} : null;
    } catch { return null; }
  }
  function pick(event) {
    // visibleStroke on the actual face paths supplies the hit test, never a guessed rectangle.
    if (!face || event.target?.parentNode !== face) return null;
    const anchor = local(face, event), start = local(svg, event);
    if (!anchor || !start || start.y >= RAIL.y - 4) return null;
    if (!held) return {anchor, home: start, base: progress, rate: 1 / RAIL.length};
    // A second grip may select a different stroke. Its own point determines the way home.
    const [a,b,c,d,e,f] = pose(cord.piece, held.base).matrix;
    const home = {x: a*anchor.x + c*anchor.y + e, y: b*anchor.x + d*anchor.y + f};
    const offset = Math.hypot(start.x - home.x, start.y - home.y);
    const rate = offset > .01 ? (progress - held.base) / offset : 1 / RAIL.length;
    return {anchor, home, base: held.base, rate};
  }

  function pull(event) {
    const p = local(svg, event);
    if (!p) return endDrag(event, true);
    const {anchor, home, base, rate} = drag.grip;
    // Keep a lost/outside contact on the rim, never across a neighbouring control.
    const x = p.x - BOX/2, y = p.y - BOX/2;
    const k = Math.min(1, (SPAN/2) / Math.hypot(x,y));
    const u = BOX/2 + k*x, v = BOX/2 + k*y;
    const travel = Math.hypot(u - home.x, v - home.y);
    if (travel < .01) return show(base);
    // Either direction lifts a resting thread. Retracing the contact restores its start.
    const t = clamp(base + travel * rate);
    const [a,b,c,d,e,f] = pose(cord.piece, t).matrix;
    // Translate the whole carved piece by the residual after rotation about its hinge.
    // u,v = pose(t) · anchor + residual. Recompute from the origin, never integrate deltas.
    show(t, {base, x: u - (a*anchor.x + c*anchor.y + e), y: v - (b*anchor.x + d*anchor.y + f)});
  }

  function show(value, grip = null) {
    progress = clamp(value);
    if (grip && !held) slider.setAttribute('data-gripped', '');
    if (!grip && held) slider.removeAttribute('data-gripped');
    held = grip;
    for (const {piece, shadow, layers} of built) {
      const moving = grip && piece === cord?.piece;
      const t = grip && !moving ? grip.base : progress;
      const x = moving ? grip.x : 0, y = moving ? grip.y : 0;
      const cast = pose(piece, t, CAST);
      place(shadow, cast.matrix, x + HEIGHT * (CAST[0] - VIEW[0]), y + HEIGHT * (CAST[1] - VIEW[1]));
      const {matrix, normal: [nx, ny]} = pose(piece, t);
      for (const {node, depth = 0, edge, nudge = [0, 0]} of layers) {
        // Windows sit past the edge of the face, so only the walls turned to the reader show them.
        const back = depth + (edge ? weight / 2 / Math.hypot(nx, ny) : 0);
        place(node, matrix, x + nudge[0] - nx * back, y + nudge[1] - ny * back);
      }
    }
    bead.setAttribute('transform', `translate(${+(RAIL.length * progress).toFixed(4)} 0)`);
    slider.style.setProperty('--ink-relief-t', progress);
    const percent = Math.round(progress * 100);
    slider.setAttribute('aria-valuenow', percent);
    slider.setAttribute('aria-valuetext', percent === 0 ? say('Closed', '閉じた状態')
      : percent === 100 ? say('Fully open', '開ききった状態')
        : say(`${percent}% open`, `${percent}％開いた状態`));
  }
  const toggle = () => show(progress >= .5 ? 0 : 1);

  // Only this layer's own gesture is kept from the page; other pointers passing over are left alone.
  const keep = event => event.stopPropagation();
  const owns = event => drag !== null && event.pointerId === drag.id;

  function endDrag(event, restore) {
    if (!owns(event)) return;
    keep(event);
    const {from, moved, before} = drag;
    drag = null;
    if (moved) draggedAt = event.timeStamp ?? 0;
    if (restore) show(from, before);
  }

  // A normal release parks the material exactly under the last contact. No spring,
  // timer or reduced-motion exception. The first Escape restores the previous pose.
  function retirePointer() {
    if (!drag) return;
    const {id} = drag;
    drag = null;
    swallow = true;
    if (slider.hasPointerCapture?.(id)) slider.releasePointerCapture(id);
  }
  function cancelGrip() {
    if (destroyed || (!drag && !held)) return false;
    if (drag) {
      const {from, before} = drag;
      retirePointer();
      show(from, before);
    } else show(held.base);
    return true;
  }

  const cancel = event => endDrag(event, true);
  const listeners = {
    pointerdown(event) {
      keep(event);
      if (event.isPrimary === false || event.button || (drag && !owns(event))) return;
      draggedAt = null;
      // The bead keeps pace with the finger: one rail length of travel is the whole range.
      const {width, height} = slider.getBoundingClientRect();
      const grip = pick(event);
      swallow = false;
      drag = {id: event.pointerId, x: event.clientX, y: event.clientY, from: progress, before: held, grip, moved: false,
        reach: Math.min(width, height) * RAIL.length / SPAN};
      try { slider.setPointerCapture(event.pointerId); } catch { /* the pointer has already gone */ }
    },
    pointermove(event) {
      if (!owns(event)) return;
      if (event.pointerType === 'mouse' && event.buttons === 0) return cancel(event);
      keep(event);
      const travel = event.clientX - drag.x;
      if (!drag.moved && (drag.grip ? Math.hypot(travel, event.clientY - drag.y) < 1 : Math.abs(travel) < SLOP)) return;
      drag.moved = true;
      if (drag.grip) return pull(event);
      show(drag.from + travel / drag.reach);
    },
    pointerup: event => endDrag(event, false),
    pointercancel: cancel,
    lostpointercapture: cancel,
    click(event) {
      keep(event);
      // The click that closes a drag arrives with its pointerup; a later one is a fresh tap.
      const trailing = draggedAt !== null && !(event.timeStamp - draggedAt > 300);
      draggedAt = null;
      if (swallow && event.detail !== 0) { swallow = false; return; }
      if (!trailing) toggle();
    },
    keydown(event) {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const {key} = event;
      if (key === 'Escape') { if (!cancelGrip()) return; }
      else if (key in KEY_STEPS) show(progress + KEY_STEPS[key]);
      else if (key === 'Home') show(0);
      else if (key === 'End') show(1);
      else if (key === ' ' || key === 'Enter') { if (!event.repeat) toggle(); }
      else return;
      if (key !== 'Escape') retirePointer();
      event.preventDefault();
      keep(event);
    },
    mousedown: keep,
    touchstart: keep,
  };

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    drag = null;
    for (const [type, listener] of Object.entries(listeners)) slider.removeEventListener(type, listener);
    slider.remove();
    // A newer mount may already own the stage; an older teardown must not strip its state.
    if (mounted.get(stageBox) === destroy) {
      stageBox.classList.remove('has-ink-relief');
      mounted.delete(stageBox);
    }
  }

  show(0);
  for (const [type, listener] of Object.entries(listeners))
    slider.addEventListener(type, listener, {passive: listener === keep});
  mounted.get(stageBox)?.();
  stageBox.appendChild(slider);
  stageBox.classList.add('has-ink-relief');
  mounted.set(stageBox, destroy);

  return {setProgress(t) { if (!destroyed) { retirePointer(); show(t); } }, cancelGrip, destroy};
}
