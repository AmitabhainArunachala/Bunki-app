/**
 * Star7's chart remains ordinary DOM for all words and controls. This pass
 * draws only authenticated family counts and visits, around the fitted
 * bearings. The world supplies every projected leader point.
 */
const TAU = Math.PI * 2;

const DARK = Object.freeze({
  brass: '#c3a56c',
  brassFine: '#9b804c',
  leader: '#b7a06f',
  glint: '#ffe8b0',
  saffron: '#f3c363',
  ink: '#d9c9a2',
  cues: Object.freeze([
    '#7293cc',
    '#66ae8b',
    '#d08060',
    '#d3b568',
    '#6fa7c1',
    '#c1849e',
    '#a07460',
    '#89a26c',
  ]),
});

const LIGHT = Object.freeze({
  brass: '#806035',
  brassFine: '#95794a',
  leader: '#846738',
  glint: '#8c5a1d',
  saffron: '#b47324',
  ink: '#5d4b33',
  cues: Object.freeze([
    '#45658e',
    '#3f7658',
    '#9a4c32',
    '#9b7a2e',
    '#3f7088',
    '#8e5368',
    '#75493b',
    '#5a7045',
  ]),
});

function finite(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function positive(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function angleAt(cx, cy, x, y) {
  return Math.atan2(y - cy, x - cx);
}

// A register of real families at the fitted chapter bearings. Only the eight
// hairlines represent projected coordinates. Inside each sector, stable table
// order follows the same winding as the pins, outside row first.
export function familyPositions(seat, groups) {
  if (!Array.isArray(groups) || groups.length !== 8 || !Array.isArray(seat?.pins)
    || seat.pins.length !== 8 || !Number.isFinite(seat.cx) || !Number.isFinite(seat.cy)
    || !Number.isFinite(seat.radius) || seat.radius < 80) return null;
  const { cx, cy, radius, pins } = seat;
  const angles = [];
  for (let i = 0; i < 8; i++) {
    const pin = pins[i], group = groups[i];
    if (pin?.i !== i || group?.i !== i || !Array.isArray(group.items)
      || group.items.length > 44 || !Number.isFinite(pin.x) || !Number.isFinite(pin.y)
      || Math.abs(Math.hypot(pin.x - cx, pin.y - cy) - radius) > .01) return null;
    angles.push(angleAt(cx, cy, pin.x, pin.y));
  }
  const winding = Math.sign(Math.sin(angles[1] - angles[0]));
  const outer = radius - 23;
  const inner = Math.max(46, radius * .58, outer - 54);
  const pitch = (outer - inner) / 3;
  const plotted = new Set(), sectors = [];
  let hasNext = false;
  for (let i = 0; i < groups.length; i++) {
    const angle = angles[i], items = groups[i].items;
    if (!winding || Math.cos(angle - angles[0] - winding * i * TAU / 8) < .99999) return null;
    const rows = Math.ceil(items.length / 11), marks = [];
    for (let row = 0, offset = 0; row < rows; row++) {
      const columns = Math.ceil((items.length - offset) / (rows - row));
      const r = outer - row * pitch;
      for (let col = 0; col < columns; col++) {
        const item = items[offset++];
        if (!Number.isInteger(item?.ci) || plotted.has(item.ci) ||
          (item.next && (hasNext || item.seen))) return null;
        plotted.add(item.ci);
        if (item.next) hasNext = true;
        const theta = angle + winding * .66 * ((col + .5) / columns - .5);
        const dx = Math.cos(theta), dy = Math.sin(theta);
        marks.push({ ci: item.ci, seen: !!item.seen, next: !!item.next,
          x: cx + r * dx, y: cy + r * dy, dx, dy });
      }
    }
    sectors.push({ i, angle, marks, inner: outer - pitch * (rows - .55), outer: outer + .45 * pitch });
  }
  return sectors;
}

// A single pool of quiet ink across the busy star field. The feathered edge
// clears the letters without drawing a button behind each one.
function ground(ctx, cx, cy, radius, light) {
  const edge = radius + 35;
  const rgb = light ? '250,242,219' : '9,14,26';
  const shade = ctx.createRadialGradient?.(cx, cy, 0, cx, cy, edge);
  if (shade?.addColorStop) {
    shade.addColorStop(0, `rgba(${rgb},.99)`);
    shade.addColorStop(radius * .57 / edge, `rgba(${rgb},.97)`);
    shade.addColorStop((radius - 21) / edge, `rgba(${rgb},.95)`);
    shade.addColorStop((radius + 17) / edge, `rgba(${rgb},.94)`);
    shade.addColorStop(1, `rgba(${rgb},0)`);
  }
  ctx.fillStyle = shade || `rgba(${rgb},.88)`;
  ctx.beginPath();
  ctx.arc(cx, cy, shade ? edge : radius + 16, 0, TAU);
  ctx.fill();
}

function familyInk(ctx, sectors, radius, light, palette) {
  // Batch by state. A cool slit is unopened, a warm seed is a visit,
  // an outlined diamond is the exact unseen family named in the caption.
  const size = Math.min(2.5, radius / 84);
  let next = null;
  ctx.globalAlpha = .95;
  ctx.lineCap = 'butt';
  ctx.lineWidth = Math.max(1, size * .76);
  ctx.strokeStyle = light ? '#3d556a' : '#b1c8d3';
  ctx.beginPath();
  for (const { marks } of sectors) for (const m of marks) {
    if (m.next) next = m;
    if (m.next || m.seen) continue;
    ctx.moveTo(m.x - size * m.dx, m.y - size * m.dy);
    ctx.lineTo(m.x + size * m.dx, m.y + size * m.dy);
  }
  ctx.stroke();
  ctx.fillStyle = light ? '#914808' : palette.saffron;
  ctx.beginPath();
  for (const { marks } of sectors) for (const m of marks) if (m.seen) {
    ctx.moveTo(m.x + size, m.y);
    ctx.arc(m.x, m.y, size, 0, TAU);
  }
  ctx.fill();
  if (!next) return;
  const { x, y } = next, d = size * 1.42;
  ctx.strokeStyle = light ? '#2d3855' : '#fff6ca';
  ctx.lineWidth = Math.max(1, size * .72);
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(x, y - d); ctx.lineTo(x + d, y);
  ctx.lineTo(x, y + d); ctx.lineTo(x - d, y);
  ctx.closePath();
  ctx.stroke();
}

// A folded fan for each region. More real families open more rows.
// One stationary light is above and to the left. A turning leaf moves
// through it. Its shadow offset and bevel never rotate with the drawing.
function fan(ctx, cx, cy, sector, palette, selected, light, preview) {
  const { i, angle, inner, outer } = sector;
  const left = angle - .347, right = angle + .347;
  const key = .5 - .3 * Math.cos(angle) - .4 * Math.sin(angle);
  const lift = preview ? 2.8 : 1.6;
  const fold = (a, b, alpha, colour, x = cx, y = cy) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, outer, a, b);
    ctx.arc(x, y, inner, b, a, true);
    ctx.closePath();
    ctx.fill();
  };
  fold(left, right, light ? .14 : .67, light ? '#6b5236' : '#00030c',
    cx + .6 * lift, cy + .8 * lift);
  fold(left, right, 1, light ? '#f6ecd7' : '#101929');
  fold(left, right, (light ? .10 : .19) + .15 * key, palette.cues[i]);
  fold(left, angle - .073, .036 + .12 * key, light ? '#fffcf2' : palette.glint);
  fold(angle, right, .025 + .09 * (1 - key), palette.brass);
  // The same double line as the label is visible inside the thumb.
  if (preview) {
    ctx.strokeStyle = light ? '#175267' : '#a9e4f3';
    ctx.lineWidth = 1;
    ctx.globalAlpha = .96;
    ctx.beginPath();
    ctx.arc(cx, cy, inner - 2.2, left + .07, right - .07);
    ctx.stroke();
  }
  // The cut edge is a warm thread. At the active chapter it turns red.
  ctx.strokeStyle = selected ? (light ? '#a53627' : '#ff886b') : palette.brass;
  ctx.lineWidth = selected ? 1.25 : .7;
  ctx.globalAlpha = selected ? 1 : .58 + .42 * key;
  ctx.beginPath();
  ctx.arc(cx, cy, outer, left, right);
  ctx.stroke();
  ctx.strokeStyle = preview ? (light ? '#175267' : '#a9e4f3') : palette.cues[i];
  ctx.lineWidth = preview ? 1.2 : .8;
  ctx.globalAlpha = .9;
  ctx.beginPath();
  ctx.arc(cx, cy, inner, left, right);
  ctx.stroke();
}

export function engrave(canvas, seat, options) {
  if (!canvas || typeof canvas.getContext !== 'function') return;
  const opt = options || {};
  const w = opt.w;
  const h = opt.h;
  if (!positive(w) || !positive(h)) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (!seat || !Array.isArray(seat.pins) || seat.pins.length !== 8) return;

  const cx = seat.cx;
  const cy = seat.cy;
  const radius = seat.radius;
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || !positive(radius)) {
    return;
  }

  const pins = new Array(8);
  for (let i = 0; i < 8; i++) {
    const pin = seat.pins[i];
    if (!pin || !Number.isFinite(pin.x) || !Number.isFinite(pin.y)) return;
    pins[i] = {
      index: Number.isInteger(pin.i) && pin.i >= 0 && pin.i < 8 ? pin.i : i,
      x: pin.x,
      y: pin.y,
      angle: angleAt(cx, cy, pin.x, pin.y),
      tx: finite(pin.toX, pin.x),
      ty: finite(pin.toY, pin.y),
    };
  }

  const dprValue = finite(opt.dpr, 1);
  const scale = Math.min(dprValue > 0 ? dprValue : 1, 2);
  const pixelWidth = Math.round(w * scale);
  const pixelHeight = Math.round(h * scale);
  if (!Number.isFinite(pixelWidth) || !Number.isFinite(pixelHeight)) return;

  // Resizing a canvas clears it and resets its context state. Only touch the
  // backing store when the CSS viewport or pixel ratio actually changed.
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }

  const canSave =
    typeof ctx.save === 'function' && typeof ctx.restore === 'function';
  if (canSave) ctx.save();
  if (typeof ctx.setTransform === 'function') {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  ctx.clearRect(0, 0, pixelWidth, pixelHeight);
  if (typeof ctx.setTransform === 'function') {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }
  if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  const light = opt.light === true;
  const palette = light ? LIGHT : DARK;
  const sectors = familyPositions(seat, opt.groups);
  ground(ctx, cx, cy, radius, light);
  if (sectors) {
    for (const sector of sectors) {
      if (sector.marks.length) fan(ctx, cx, cy, sector, palette,
        sector.i === opt.selected, light, sector.i === opt.preview);
    }
  } else {
    // Older callers or a larger future table get the chapter marks alone.
    for (const pin of pins) {
      const current = pin.index === opt.selected;
      const seen = !!opt.seen?.[pin.index];
      ctx.lineWidth = current ? 2 : seen ? 1.5 : .7;
      ctx.strokeStyle = current ? (light ? '#a53627' : '#ff886b') :
        seen ? palette.saffron : palette.cues[pin.index];
      ctx.beginPath();
      ctx.arc(cx, cy, radius * .68, pin.angle - .32, pin.angle + .32);
      ctx.stroke();
    }
  }

  // Hairline leaders run from the pins to the exact projected region points.
  ctx.strokeStyle = palette.leader;
  ctx.lineWidth = 0.55;
  ctx.globalAlpha = light ? 0.42 : 0.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < pins.length; i++) {
    const pin = pins[i];
    ctx.moveTo(pin.x, pin.y);
    ctx.lineTo(pin.tx, pin.ty);
  }
  ctx.stroke();

  // Each anchor gets a tiny glint plus a barely-there halo.
  ctx.fillStyle = palette.glint;
  ctx.globalAlpha = light ? 0.78 : 0.9;
  ctx.beginPath();
  for (let i = 0; i < pins.length; i++) {
    const pin = pins[i];
    ctx.moveTo(pin.tx + 1.25, pin.ty);
    ctx.arc(pin.tx, pin.ty, 1.25, 0, TAU);
  }
  ctx.fill();

  ctx.globalAlpha = light ? 0.1 : 0.14;
  ctx.beginPath();
  for (let i = 0; i < pins.length; i++) {
    const pin = pins[i];
    ctx.moveTo(pin.tx + 2.9, pin.ty);
    ctx.arc(pin.tx, pin.ty, 2.9, 0, TAU);
  }
  ctx.fill();

  if (sectors) familyInk(ctx, sectors, radius, light, palette);
  if (canSave) ctx.restore();
}
