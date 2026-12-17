/**
 * Engrave the star7 bearing seat as a quiet instrument on a transparent
 * overlay. Coordinates are CSS pixels; the backing store is scaled by dpr so
 * the inlay stays crisp without hiding the live sky behind it.
 *
 * Pins define the orientation. The brass rim opens around each pin, short
 * calibrated ticks sit inside it, and each pin has a hairline leader to its
 * real projected point. Selection is a tapered arc; visits are saffron pips.
 * Eight low-contrast mineral ticks preserve the region palette.
 */
const TAU = Math.PI * 2;
const TICKS = 48;
const TICK_STEP = TAU / TICKS;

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
  const order = pins.slice().sort((a, b) => a.angle - b.angle);
  let phase = pins[0].angle;
  for (let i = 1; i < pins.length; i++) {
    if (pins[i].index === 0) phase = pins[i].angle;
  }

  // A colored-glass lens in four barely-there layers: almost nothing at the
  // rim and only a breath at the center, so the moving stars remain the
  // subject. Separate solid fills avoid any hard gradient stop and keep the
  // inlay inexpensive.
  const lens = light
    ? [
        'rgba(126, 108, 76, 0.012)',
        'rgba(142, 120, 84, 0.012)',
        'rgba(120, 104, 78, 0.01)',
        'rgba(152, 132, 96, 0.008)',
      ]
    : [
        'rgba(54, 85, 112, 0.012)',
        'rgba(74, 78, 126, 0.012)',
        'rgba(88, 67, 112, 0.012)',
        'rgba(70, 96, 118, 0.008)',
      ];
  for (let i = 0; i < lens.length; i++) {
    const r = radius * (1 - i * 0.23);
    ctx.fillStyle = lens[i];
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
  }

  // A faint inner index ring gives the instrument a measured center without
  // covering the middle of the sky.
  ctx.strokeStyle = palette.brassFine;
  ctx.lineWidth = 0.45;
  ctx.globalAlpha = light ? 0.16 : 0.2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.46, 0, TAU);
  ctx.stroke();

  // Precision hairline ticks, grouped with eight longer majors. The grid is
  // locked to the pin phase rather than to the screen axes.
  ctx.strokeStyle = palette.brassFine;
  ctx.lineWidth = 0.6;
  ctx.globalAlpha = light ? 0.42 : 0.48;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  for (let k = 0; k < TICKS; k++) {
    const major = k % 6 === 0;
    const angle = phase + k * TICK_STEP;
    const jitter = 0.5 * Math.sin(k * 2.17 + 0.4);
    const outer = radius * 0.942;
    const length = major
      ? radius * 0.086 + jitter
      : radius * 0.034 + jitter * 0.45;
    const inner = outer - length;
    const co = Math.cos(angle);
    const si = Math.sin(angle);
    ctx.moveTo(cx + outer * co, cy + outer * si);
    ctx.lineTo(cx + inner * co, cy + inner * si);
  }
  ctx.stroke();

  // Eight mineral color cues, one per region, deliberately close to the
  // threshold of visibility.
  ctx.lineWidth = 0.9;
  ctx.lineCap = 'round';
  for (let i = 0; i < pins.length; i++) {
    const pin = pins[i];
    const cueRadius = radius * 0.7;
    const half = 1.7;
    const co = Math.cos(pin.angle);
    const si = Math.sin(pin.angle);
    ctx.strokeStyle = palette.cues[pin.index];
    ctx.globalAlpha = light ? 0.36 : 0.42;
    ctx.beginPath();
    ctx.moveTo(cx + (cueRadius - half) * co, cy + (cueRadius - half) * si);
    ctx.lineTo(cx + (cueRadius + half) * co, cy + (cueRadius + half) * si);
    ctx.stroke();
  }

  // The brass rim itself, broken cleanly at every pin.
  const gap = Math.min(0.19, Math.max(0.1, 21 / radius));
  ctx.strokeStyle = palette.brass;
  ctx.lineWidth = 0.95;
  ctx.globalAlpha = light ? 0.78 : 0.86;
  ctx.beginPath();
  for (let k = 0; k < order.length; k++) {
    const start = order[k].angle + gap;
    const next =
      k + 1 < order.length ? order[k + 1].angle : order[0].angle + TAU;
    const end = next - gap;
    if (!(end > start)) continue;
    ctx.moveTo(cx + radius * Math.cos(start), cy + radius * Math.sin(start));
    ctx.arc(cx, cy, radius, start, end);
  }
  ctx.stroke();

  // A fine tapered arc marks the current region.
  let selectedPin = null;
  if (Number.isInteger(opt.selected)) {
    for (let i = 0; i < pins.length; i++) {
      if (pins[i].index === opt.selected) {
        selectedPin = pins[i];
        break;
      }
    }
  }
  if (selectedPin) {
    const spread = 0.17;
    const mid = radius * 0.8;
    const halfWidth = radius * 0.0125;
    const steps = 10;
    ctx.fillStyle = palette.ink;
    ctx.globalAlpha = light ? 0.48 : 0.56;
    ctx.beginPath();
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const a = selectedPin.angle - spread + spread * 2 * t;
      const r = mid + halfWidth * Math.sin(Math.PI * t);
      const x = cx + r * Math.cos(a);
      const y = cy + r * Math.sin(a);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let k = steps; k >= 0; k--) {
      const t = k / steps;
      const a = selectedPin.angle - spread + spread * 2 * t;
      const r = mid - halfWidth * Math.sin(Math.PI * t);
      ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
    }
    ctx.closePath();
    ctx.fill();
  }

  // Visits: warm saffron pips just inside the mineral ring.
  const seen = Array.isArray(opt.seen) ? opt.seen : [];
  const visits = pins.filter((pin) => seen[pin.index]);
  if (visits.length > 0) {
    ctx.fillStyle = palette.saffron;
    ctx.globalAlpha = light ? 0.74 : 0.82;
    ctx.beginPath();
    for (let k = 0; k < visits.length; k++) {
      const pin = visits[k];
      const r = radius * (0.606 + 0.008 * Math.sin(pin.index * 1.7));
      const x = cx + r * Math.cos(pin.angle);
      const y = cy + r * Math.sin(pin.angle);
      ctx.moveTo(x + 1.7, y);
      ctx.arc(x, y, 1.7, 0, TAU);
    }
    ctx.fill();

    ctx.globalAlpha = light ? 0.12 : 0.16;
    ctx.beginPath();
    for (let k = 0; k < visits.length; k++) {
      const pin = visits[k];
      const r = radius * (0.606 + 0.008 * Math.sin(pin.index * 1.7));
      const x = cx + r * Math.cos(pin.angle);
      const y = cy + r * Math.sin(pin.angle);
      ctx.moveTo(x + 3.6, y);
      ctx.arc(x, y, 3.6, 0, TAU);
    }
    ctx.fill();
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

  if (canSave) ctx.restore();
}
