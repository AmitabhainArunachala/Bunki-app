/* global getComputedStyle, document, ResizeObserver, window */
/* Letters that act out their word. Plain DOM, CSS and Web Animations.
 *
 *   MOVES[name].start(stage, { still }) lays the word out, moves it once, and returns stop().
 *
 * The end pose is the layout itself, so still:true and a finished move look the same, and the
 * end pose has to show the idea without any movement. Beside the letters there is one thing
 * only: a field of graded colour, the way a woodblock printer wipes a block (bokashi).
 *
 * Colours come from the page: --paper (behind the letters), --ink (the letters) and --mid (the
 * tone between them in the field). Drawn for paper #12294a, ink #f0e4c4; without --mid it is made
 * from the paper. Numbers are in --u, 1/390 of the stage's width.
 *
 * climb and edge also take --leaf, a real ground to lay in place of the graded colour, such as
 *   --leaf: #c98f2c url(../ground/gold.webp) center / calc(var(--u) * 520) auto
 * rise keeps its light: it is the dawn, and gold there would only be a floor.
 *
 * Each move says which words it honestly `fits` and which it only seems to (`not`). A word that
 * no move fits gets `rest`: large and still. */

const W = 390;
const KANA = /[\u3040-\u30ff]/;
const u = (n) => `calc(var(--u) * ${Math.round(n * 100) / 100})`;

/* Where a letter's ink sits inside its 1em box, as parts of an em. The ink is drawn and looked
 * at, because Safari's measureText gives wider bounds than the letters have. */
function inkOf(stage) {
  const { fontFamily, fontWeight } = getComputedStyle(stage.querySelector('.c'));
  const S = 200, pad = 40, side = S + pad * 2;
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.font = `${fontWeight} ${S}px ${fontFamily}`;
  return (c) => {
    const m = g.measureText(c);
    const line = (S - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
    g.clearRect(0, 0, side, side);
    g.fillText(c, pad, pad + line);
    const { data } = g.getImageData(0, 0, side, side);
    let l = side, r = 0, t = side, b = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 40) continue;
      const x = ((i - 3) / 4) % side;
      const y = Math.floor((i - 3) / 4 / side);
      if (x < l) l = x;
      if (x + 1 > r) r = x + 1;
      if (y < t) t = y;
      if (y + 1 > b) b = y + 1;
    }
    if (r <= l) return { l: 0, r: 1, t: 0, b: 1 };
    return { l: (l - pad) / S, r: (r - pad) / S, t: (t - pad) / S, b: (b - pad) / S };
  };
}

function put(el, x, y, z) {
  el.style.left = u(x);
  el.style.top = u(y);
  el.style.fontSize = u(z);
}

function field(stage, x, y, w, h) {
  const f = document.createElement('div');
  f.className = 'field';
  f.setAttribute('aria-hidden', 'true');
  f.style.left = u(x);
  f.style.top = u(y);
  f.style.width = u(w);
  f.style.height = u(h);
  stage.insertBefore(f, stage.querySelector('.word'));
  return f;
}

/* Lays out, plays, and lays out again when the stage changes size or the typeface arrives. */
function make(lay, play) {
  return (stage, { still = false } = {}) => {
    const cells = [...stage.querySelectorAll('.c')];
    const letters = cells.map((c) => c.textContent);
    const measure = () => `${stage.clientWidth}x${stage.clientHeight}`;
    let running = [];
    let live = true;
    let size = '';
    const clear = () => {
      running.forEach((a) => a.cancel());
      running = [];
      stage.querySelectorAll('.field').forEach((f) => f.remove());
    };
    const draw = (moving) => {
      clear();
      size = measure();
      const px = stage.clientWidth / W;
      if (!px) return;
      const pose = lay({ stage, cells, letters, ink: inkOf(stage), H: stage.clientHeight / px, px });
      if (moving) running = play(pose);
    };
    draw(!still);
    const { fontFamily } = getComputedStyle(cells[0]);
    if (!document.fonts.check(`20px ${fontFamily}`, letters.join(''))) {
      document.fonts.load(`20px ${fontFamily}`, letters.join('')).then(() => live && draw(!still));
    }
    const watch = new ResizeObserver(() => size !== measure() && draw(false));
    watch.observe(stage);
    return () => {
      live = false;
      watch.disconnect();
      running.forEach((a) => a.finish());
    };
  };
}

const base = (name) => `
.stage[data-move="${name}"] { position: relative; overflow: hidden; background: var(--paper); color: var(--ink);
  --tone: var(--mid, oklch(from var(--paper) calc(l + (.62 - l) * .95) calc(c * 1.05) h)); }
.stage[data-move="${name}"] .word { position: absolute; inset: 0; margin: 0; font-weight: 400; line-height: 1; }
.stage[data-move="${name}"] .c { position: absolute; display: block; line-height: 1; white-space: nowrap; }
.stage[data-move="${name}"] .field { position: absolute; pointer-events: none; }`;

const glide = (el, from, options) => el.animate([{ transform: from }, { transform: 'none' }], { fill: 'backwards', ...options });

/* ------------------------------------- rise: it goes up in one breath, and the light comes up under it */

const rise = {
  words: ['上がる'],
  fits: ['上がる', '昇る', '上昇', '浮かぶ', '浮く', '起きる', '登る', '日の出', '夜明け'],
  not: ['上手: skill, nothing rises', '召し上がる: to eat', '以上: a limit', 'five letters or more: the tail gets too small'],
  css: `${base('rise')}
.stage[data-move="rise"] .field { background: linear-gradient(in oklab to top, var(--ink) 6%, var(--tone) 52%, var(--paper)); }`,
  start: make(
    ({ stage, cells, letters, ink, H, px }) => {
      let k = letters.findIndex((c) => KANA.test(c));
      if (k < 1) k = letters.length;
      const tail = letters.length - k;
      const tz = tail > 2 ? 84 : 116;
      const boxes = letters.map(ink);
      const z = Math.min(272, (W - 30 - (tail ? tz * 0.92 : 0)) / k / 0.94);
      const head = boxes.slice(0, k);
      const top = H * 0.052 - Math.min(...head.map((b) => b.t)) * z;
      const left = 15 - boxes[0].l * z;
      const tailX = W - 15 - Math.max(0, ...boxes.slice(k).map((b) => b.r)) * tz;
      const tailY = tail ? top + boxes[0].t * z - boxes[k].t * tz : 0;
      cells.forEach((c, i) => (i < k ? put(c, left + i * z * 0.96, top, z) : put(c, tailX, tailY + (i - k) * tz * 0.98, tz)));
      const foot = Math.max(top + Math.max(...head.map((b) => b.b)) * z, tail ? tailY + (tail - 1) * tz * 0.98 + boxes.at(-1).b * tz : 0);
      const light = field(stage, 0, foot - 4, W, H - foot + 4);
      return { cells, light, k, drop: (H - 16 - foot) * px };
    },
    ({ cells, light, k, drop }) => {
      const t = { duration: 1900, easing: 'cubic-bezier(.3,.02,.12,1)' };
      return [
        ...cells.map((c, i) => glide(c, `translateY(${drop}px)`, { ...t, delay: 380 + Math.max(0, i - k + 1) * 90 })),
        glide(light, 'translateY(100%)', { ...t, delay: 380 }),
      ];
    },
  ),
};

/* ------------------------------------------------------ climb: it goes up a step at a time, and stays up */

const climb = {
  words: ['値上げ'],
  fits: ['値上げ', '値上がり', '増える', '進歩', '向上', '昇進', '成長', '上達', '階段'],
  not: ['上がる and 昇る: one smooth lift, use rise', '山: a thing, not a climb', 'five letters or more: the steps get too narrow'],
  css: `${base('climb')}
.stage[data-move="climb"] .field { background: var(--leaf, linear-gradient(in oklab to top, var(--ink), var(--tone))); }`,
  start: make(
    ({ stage, cells, letters, ink, H, px }) => {
      const n = letters.length;
      const wide = W / n;
      const boxes = letters.map(ink);
      const z = Math.min(...boxes.map((b) => (wide - 10) / (b.r - b.l)), 210);
      const floor = H * 0.085;
      const top = H * 0.07 + (boxes[n - 1].b - boxes[n - 1].t) * z + 8;
      const step = n > 1 ? (H - floor - top) / (n - 1) : 0;
      const steps = cells.map((c, i) => {
        const y = H - floor - step * i;
        const b = boxes[i];
        put(c, wide * (i + 0.5) - ((b.l + b.r) / 2) * z, y - 8 - b.b * z, z);
        return field(stage, wide * i, y, wide + (i < n - 1 ? 0.6 : 0), H - y + 1);
      });
      return { cells, steps, step: step * px };
    },
    ({ cells, steps, step }) => {
      const hold = 420, move = 620, pause = 110;
      const total = hold + (cells.length - 1) * (move + pause);
      return cells.flatMap((c, i) => {
        if (!i) return [];
        const frames = [];
        for (let s = 0; s < i; s++) {
          const at = hold + s * (move + pause);
          frames.push({ transform: `translateY(${step * (i - s)}px)`, offset: s ? at / total : 0 });
          frames.push({ transform: `translateY(${step * (i - s)}px)`, offset: at / total, easing: 'cubic-bezier(.5,0,.15,1)' });
          frames.push({ transform: `translateY(${step * (i - s - 1)}px)`, offset: (at + move) / total });
        }
        frames.push({ transform: 'translateY(0px)', offset: 1 });
        return [c, steps[i]].map((el) => el.animate(frames, { duration: total, fill: 'backwards' }));
      });
    },
  ),
};

/* ------------------------------------------ edge: pushed to the last of the space, and it only just fits */

const edge = {
  words: ['ぎりぎり'],
  fits: ['ぎりぎり', '寸前', '際', '端', '限界', '瀬戸際', '間際', '辛うじて'],
  not: ['ちょうど: exactly right, with no danger', '終わる: it ends, but nothing is close', '狭い: tight on both sides'],
  css: `${base('edge')}
.stage[data-move="edge"] .field { background: var(--leaf, linear-gradient(in oklab to right, var(--paper), var(--tone) 62%, var(--ink))); }
.stage[data-move="edge"] .field.left { background: var(--leaf, linear-gradient(in oklab to left, var(--paper), var(--tone) 62%, var(--ink))); }`,
  start: make(
    ({ stage, cells, letters, ink, H, px }) => {
      const n = letters.length;
      const boxes = letters.map(ink);
      const l = Math.min(...boxes.map((b) => b.l));
      const r = Math.max(...boxes.map((b) => b.r));
      const tall = n - boxes[0].t - (1 - boxes[n - 1].b);
      const z = Math.min(200, (H - 40) / tall);
      /* The word goes to the edge of the screen, never to a seam inside the page. */
      const box = stage.getBoundingClientRect();
      const right = box.right >= window.innerWidth - 2 || box.left > 2;
      const x = right ? W - r * z : -l * z;
      cells.forEach((c, i) => put(c, x, (H - tall * z) / 2 - boxes[0].t * z + i * z, z));
      const room = (r - l) * z + 7;
      const wall = field(stage, right ? 0 : room, 0, W - room, H);
      wall.classList.toggle('left', !right);
      return { cells, wall, away: (right ? -1 : 1) * (W - room) * 0.56 * px };
    },
    ({ cells, wall, away }) => [...cells, wall].map((el) => el.animate(
      [
        { transform: `translateX(${away}px)`, easing: 'cubic-bezier(.5,0,.7,.5)' },
        { transform: `translateX(${away * 0.13}px)`, offset: 0.5, easing: 'cubic-bezier(.12,.6,.2,1)' },
        { transform: 'none' },
      ],
      { duration: 1700, delay: 420, fill: 'backwards' },
    )),
  ),
};

/* ------------------------------------------------------------- rest: no honest movement, so none is made */

const rest = {
  words: [],
  fits: ['every word that no movement fits'],
  not: [],
  css: `${base('rest')}
.stage[data-move="rest"] .field { background: linear-gradient(in oklab to bottom, var(--tone), var(--paper)); }`,
  start: make(
    ({ stage, cells, letters, ink, H }) => {
      const n = letters.length;
      const boxes = letters.map(ink);
      const l = Math.min(...boxes.map((b) => b.l));
      const r = Math.max(...boxes.map((b) => b.r));
      const down = n > 2;
      const z = Math.min(n === 1 ? 340 : 236, down ? (H - 36) / n : (W - 28) / n);
      cells.forEach((c, i) => {
        if (down) put(c, (W - (l + r) * z) / 2, (H - n * z) / 2 + i * z, z);
        else put(c, (W - n * z) / 2 + i * z, (H - z) / 2, z);
      });
      field(stage, 0, 0, W, H * 0.3);
      return {};
    },
    () => [],
  ),
};

export const MOVES = { rise, climb, edge, rest };
