/* global document, matchMedia, requestAnimationFrame, performance */
// The sheet starts with its pinholes dark. They are pricked open one small patch at a time, in the order the word is written.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pins = document.getElementById('pins');
const again = document.getElementById('again');
const dark = document.getElementById('dark');
const S = 15;
const COLS = 1170 / S;
const ROWS = Math.ceil(2100 / S);
let turn = 0;
const prick = () => {
  if (calm || !dark.complete || !dark.naturalWidth) return;
  const mine = ++turn;
  const c = pins.getContext('2d');
  c.globalCompositeOperation = 'source-over';
  c.drawImage(dark, 0, 0, 1170, 2100);
  const at = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    // 細, then か, then い, each from the left
    const top = [0, 940, 1540].filter((v) => v <= y * S).length - 1;
    const order = top * 0.31 + (x / COLS) * 0.26;
    at.push([order + Math.random() * 0.12, x * S, y * S]);
  }
  at.sort((a, b) => a[0] - b[0]);
  let n = 0;
  const from = performance.now();
  again.classList.add('on');
  const step = (now) => {
    if (mine !== turn) return;
    const t = Math.min(1.05, (now - from) / 2600);
    while (n < at.length && at[n][0] <= t) { c.clearRect(at[n][1], at[n][2], S, S); n++; }
    if (n < at.length) requestAnimationFrame(step);
    else again.classList.remove('on');
  };
  requestAnimationFrame(step);
};
if (dark.complete) prick();
else dark.addEventListener('load', prick, { once: true });
again.addEventListener('click', () => { document.getElementById('open').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); prick(); again.classList.add('on'); });

const near = document.getElementById('near');
near.addEventListener('click', (e) => {
  const b = near.getBoundingClientRect();
  if (!near.classList.contains('in') && e.clientX) {
    near.style.setProperty('--x', `${((e.clientX - b.left) / b.width) * 100}%`);
    near.style.setProperty('--y', `${((e.clientY - b.top) / b.height) * 100}%`);
  }
  near.classList.toggle('in');
});
