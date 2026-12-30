/**
 * Writing a kanji by hand, and the model to compare it with. pad.css goes with it.
 * Everything is kept in the model's own box of 109 by 109, so ink and model fit each other at every size of the sheet.
 * Nothing here judges the writing: it counts strokes and shows the model.
 */
const BOX = 109;
const SVG = 'http://www.w3.org/2000/svg';

const STROKE_MS = 250;
const PALM = 100; // px across: no fingertip touches this wide
const PEN_REST = 20_000; // ms after a pen was near, in which a touch is the hand that holds it

// the ink, in units of the box
const THICK = 5;
const THIN = 1.9;
const FIRST = 3.6;
const HALF_SPEED = 0.16; // units per ms at which the line is halfway between thick and thin
const NEAR = 0.5; // a point closer than this to the last one says nothing new
const FINE = 0.8; // distance between two samples of the drawn line

let penNear = -Infinity;

const round = (n) => Math.round(n * 100) / 100;
const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t });
const away = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function svg(name, attributes = {}, parent = null) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  parent?.append(node);
  return node;
}
const layer = (parent, name) => svg('svg', { class: name, viewBox: `0 0 ${BOX} ${BOX}`, 'aria-hidden': 'true' }, parent);

/* ---- the ink ---- */

/** the points of a hand made into a smooth line: curves through the middles, sampled finely */
function smooth(points) {
  const line = [points[0]];
  for (let i = 1; i < points.length; i += 1) {
    const from = line.at(-1);
    const to = i === points.length - 1 ? points[i] : mix(points[i], points[i + 1], 0.5);
    const steps = Math.max(1, Math.ceil((away(from, points[i]) + away(points[i], to)) / FINE));
    for (let s = 1; s <= steps; s += 1) line.push(mix(mix(from, points[i], s / steps), mix(points[i], to, s / steps), s / steps));
  }
  return line;
}

/** the outline of a piece without sharp turns: along one side, round the end, back along the other, round the start */
function outline(piece) {
  const sides = piece.map((p, i) => {
    const from = piece[Math.max(0, i - 1)];
    const to = piece[Math.min(piece.length - 1, i + 1)];
    const length = away(from, to) || 1;
    const x = ((from.y - to.y) / length) * (p.w / 2);
    const y = ((to.x - from.x) / length) * (p.w / 2);
    return [`${round(p.x + x)} ${round(p.y + y)}`, `${round(p.x - x)} ${round(p.y - y)}`];
  });
  const cap = (p) => `A${round(p.w / 2)} ${round(p.w / 2)} 0 0 0 `;
  const there = sides.map(([one]) => one).join('L');
  const back = sides.map(([, other]) => other).reverse().join('L');
  return `M${there}${cap(piece.at(-1))}${back}${cap(piece[0])}${sides[0][0]}z`;
}

/** one stroke as one filled shape. Where the hand turns sharper than the line is wide, a new piece begins on the same spot */
function inkShape(points) {
  if (points.length === 1) {
    const { x, y } = points[0];
    const dot = { x, y, w: THICK };
    return outline([dot, { ...dot, x: x + 0.01 }]);
  }
  const line = smooth(points).filter((p, i, all) => i === 0 || away(p, all[i - 1]) > 0.01);
  let shape = '';
  let first = 0;
  for (let i = 1; i < line.length - 1; i += 1) {
    const [a, p, b] = [line[i - 1], line[i], line[i + 1]];
    const turn = Math.atan2((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x), (p.x - a.x) * (b.x - p.x) + (p.y - a.y) * (b.y - p.y));
    if ((Math.abs(turn) * p.w) / 2 < 0.8 * Math.min(away(a, p), away(p, b))) continue;
    shape += outline(line.slice(first, i + 1));
    first = i;
  }
  return shape + outline(line.slice(first));
}

/** the next point of a stroke, its width taken from the speed; null when the hand has hardly moved */
function nextPoint(last, x, y, at) {
  const length = Math.hypot(x - last.x, y - last.y);
  if (length < NEAR) return null;
  const time = Math.max(1, at - last.at);
  const speed = length / time;
  const wanted = THICK - ((THICK - THIN) * speed) / (speed + HALF_SPEED);
  const change = (wanted - last.w) * (1 - Math.exp(-time / 40));
  const most = 0.3 * length;
  return { x, y, at, w: last.w + Math.max(-most, Math.min(most, change)) };
}

/* ---- the sheet ---- */

/** a square as wide as its box (pad.css); here only: when the box is lower than it is wide, the square is that much smaller */
function mountSheet(el, name) {
  const root = document.createElement('div');
  root.className = `kpad ${name}`;
  const guide = layer(root, 'kpad-guide');
  svg('path', { d: `M${BOX / 2} 0V${BOX}M0 ${BOX / 2}H${BOX}` }, guide);
  el.append(root);

  const fit = () => {
    root.style.maxWidth = '';
    if (el.scrollHeight <= el.clientHeight + 1) return;
    const { paddingTop, paddingBottom } = getComputedStyle(el);
    root.style.maxWidth = `${el.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom)}px`;
  };
  fit();
  let frame = 0;
  // in the next frame: a box that changes inside its own observer is reported as an error of the page
  const watch = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fit);
  });
  watch.observe(el);
  return {
    root,
    remove() {
      watch.disconnect();
      cancelAnimationFrame(frame);
      root.remove();
    },
  };
}

/* ---- the model ---- */

/** where each number stands: beside the start of its stroke, where the fewest lines and numbers are in the way */
function numberPlaces(lines, size) {
  const drawn = lines.flatMap((line) => {
    const length = line.getTotalLength();
    const steps = Math.max(2, Math.ceil(length / 2.5));
    return Array.from({ length: steps + 1 }, (_, i) => line.getPointAtLength((length * i) / steps));
  });
  const places = [];
  for (const line of lines) {
    const start = line.getPointAtLength(0);
    const ahead = line.getPointAtLength(Math.min(6, line.getTotalLength()));
    const back = Math.atan2(start.y - ahead.y, start.x - ahead.x);
    let best = null;
    for (const distance of [size * 0.85, size * 1.15]) {
      for (let turn = 0; turn < 16; turn += 1) {
        const angle = back + (turn * Math.PI) / 8;
        const at = { x: start.x + Math.cos(angle) * distance, y: start.y + Math.sin(angle) * distance };
        const edge = size * 0.6;
        if (at.x < edge || at.y < edge || at.x > BOX - edge || at.y > BOX - edge) continue;
        let cost = distance / size + (1 - Math.cos(angle - back)) * 0.3;
        for (const p of drawn) cost += Math.max(0, 1 - away(p, at) / (size * 0.75)) * 2;
        for (const p of places) cost += Math.max(0, 1 - away(p, at) / (size * 1.25)) * 12;
        if (!best || cost < best.cost) best = { ...at, cost };
      }
    }
    places.push(best ?? { x: start.x, y: start.y });
  }
  return places;
}

/**
 * The model in a sheet. It stands finished; draw() lets it draw itself once more.
 * numbersLast: the numbers come when the whole kanji stands, not one with each stroke.
 */
function mountModel(root, { char, paths, reducedMotion, numbersLast = false }) {
  const model = layer(root, 'kpad-model');
  model.removeAttribute('aria-hidden');
  model.setAttribute('role', 'img');
  model.setAttribute('aria-label', char);
  const lines = paths.map((d) => svg('path', { d, pathLength: 1 }, model));
  let numbers = null;
  let running = [];

  const number = () => {
    const size = paths.length > 14 ? 5.2 : 7;
    numbers = numberPlaces(lines, size).map((at, i) => {
      const text = svg('text', { x: round(at.x), y: round(at.y), 'font-size': size, 'aria-hidden': 'true' }, model);
      text.textContent = i + 1;
      return text;
    });
  };
  const still = () => {
    for (const animation of running) animation.cancel();
    running = [];
  };

  return {
    model,
    still,
    /** resolves when the kanji stands, or when it was stopped */
    async draw() {
      still();
      if (!numbers) number();
      if (reducedMotion) return;
      const run = (node, frames, turn) =>
        running.push(node.animate(frames, { duration: STROKE_MS, delay: turn * STROKE_MS, fill: 'backwards', easing: 'ease-in-out' }));
      lines.forEach((line, i) => run(line, [
        { strokeDasharray: '1 1', strokeDashoffset: 1, opacity: 0 },
        { strokeDasharray: '1 1', strokeDashoffset: 0.98, opacity: 1, offset: 0.02 },
        { strokeDasharray: '1 1', strokeDashoffset: 0, opacity: 1 },
      ], i));
      numbers.forEach((text, i) => run(text, [{ opacity: 0 }, { opacity: 1 }], numbersLast ? lines.length : i));
      await Promise.allSettled(running.map((animation) => animation.finished));
    },
    finish() {
      still();
      if (!numbers) number();
    },
  };
}

const quiet = (asked) => asked ?? matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---- what the screens use ---- */

/**
 * The sheet to write on.
 *   count()    strokes on the sheet          undo(), clear()
 *   reveal()   the ink pales, the model draws itself over it; the sheet takes no ink until hide()
 *   strokes()  the ink as [[[x, y], …], …] in the model's box
 * onChange(count) is called whenever the number of strokes changes.
 */
export function mountPad(el, { char, paths, reducedMotion, onChange = () => {}, label = '' }) {
  const sheet = mountSheet(el, 'kpad-write');
  const { root } = sheet;
  const ink = layer(root, 'kpad-ink');
  const wet = document.createElement('canvas');
  wet.className = 'kpad-wet';
  wet.setAttribute('role', 'img');
  if (label) wet.setAttribute('aria-label', label);
  root.append(wet);
  const pen = wet.getContext('2d');
  const model = mountModel(root, { char, paths, reducedMotion: quiet(reducedMotion) });
  root.classList.toggle('is-still', quiet(reducedMotion));
  model.model.style.display = 'none';

  const done = []; // { points, shape }
  let live = null; // { id, type, points } the stroke under the hand
  let shown = false;

  const changed = () => onChange(done.length);
  const place = (event) => {
    const box = wet.getBoundingClientRect();
    return { x: ((event.clientX - box.left) * BOX) / box.width, y: ((event.clientY - box.top) * BOX) / box.height };
  };
  const wipe = () => pen.clearRect(0, 0, BOX, BOX);
  const paint = () => {
    const size = Math.round(wet.clientWidth * devicePixelRatio);
    if (wet.width !== size) wet.width = wet.height = size;
    pen.setTransform(size / BOX, 0, 0, size / BOX, 0, 0);
    pen.fillStyle = getComputedStyle(wet).color;
    wipe();
    pen.fill(new Path2D(inkShape(live.points)));
  };
  const drop = () => {
    live = null;
    wipe();
  };
  const settle = () => {
    const { points } = live;
    done.push({ points, shape: svg('path', { d: inkShape(points) }, ink) });
    drop();
    changed();
  };

  const isHand = (event) =>
    event.pointerType === 'touch' && (Math.max(event.width, event.height) > PALM || event.timeStamp - penNear < PEN_REST);
  const follow = (event) => {
    const batch = event.getCoalescedEvents?.() ?? [];
    for (const one of batch.length ? batch : [event]) {
      const { x, y } = place(one);
      const point = nextPoint(live.points.at(-1), x, y, one.timeStamp);
      if (point) live.points.push(point);
    }
  };

  const listening = new AbortController();
  const on = (type, does, options = {}) => wet.addEventListener(type, does, { ...options, signal: listening.signal });
  on('pointerdown', (event) => {
    if (event.pointerType === 'pen') penNear = event.timeStamp;
    if (shown || event.button !== 0 || isHand(event)) return;
    // one stroke at a time; only a pen takes over, from the hand that came down before it
    if (live && !(event.pointerType === 'pen' && live.type === 'touch')) return;
    live = { id: event.pointerId, type: event.pointerType, points: [{ ...place(event), at: event.timeStamp, w: FIRST }] };
    paint();
    try { wet.setPointerCapture(event.pointerId); } catch { /* the pointer has already left */ }
  });
  on('pointermove', (event) => {
    if (event.pointerType === 'pen') penNear = event.timeStamp;
    if (event.pointerId !== live?.id) return;
    if (isHand(event)) return drop();
    follow(event);
    paint();
  });
  on('pointerup', (event) => {
    if (event.pointerId !== live?.id) return;
    follow(event);
    settle();
  });
  for (const lost of ['pointercancel', 'lostpointercapture']) on(lost, (event) => event.pointerId === live?.id && drop());
  // while there is something to write, the sheet neither scrolls nor zooms nor selects; with the model on it, it is page again
  for (const touch of ['touchstart', 'touchmove']) on(touch, (event) => shown || event.preventDefault(), { passive: false });
  on('wheel', (event) => live && event.preventDefault(), { passive: false });
  on('contextmenu', (event) => event.preventDefault());

  return {
    count: () => done.length,
    strokes: () => done.map(({ points }) => points.map(({ x, y }) => [round(x), round(y)])),
    undo() {
      if (live) return drop();
      const last = done.pop();
      if (!last) return;
      last.shape.remove();
      changed();
    },
    clear() {
      if (live) drop();
      if (!done.length) return;
      done.length = 0;
      ink.replaceChildren();
      changed();
    },
    reveal() {
      if (live) settle();
      shown = true;
      root.classList.add('is-shown');
      model.model.style.display = '';
      return model.draw();
    },
    hide() {
      shown = false;
      root.classList.remove('is-shown');
      model.still();
      model.model.style.display = 'none';
    },
    destroy() {
      listening.abort();
      live = null;
      model.still();
      sheet.remove();
    },
  };
}

/** The model alone, for teaching. It stands finished and numbered; play() draws it once, stop() lets it stand at once. */
export function mountStrokes(el, { char, paths, reducedMotion }) {
  const sheet = mountSheet(el, 'kpad-taught');
  const ghost = layer(sheet.root, 'kpad-ghost');
  for (const d of paths) svg('path', { d }, ghost);
  const model = mountModel(sheet.root, { char, paths, reducedMotion: quiet(reducedMotion), numbersLast: true });
  model.finish();
  return {
    play: () => model.draw(),
    stop: () => model.finish(),
    destroy() {
      model.still();
      sheet.remove();
    },
  };
}
