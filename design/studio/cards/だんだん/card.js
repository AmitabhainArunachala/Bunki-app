/* global document, matchMedia, requestAnimationFrame, innerHeight, addEventListener */
// Walking the screen from autumn to winter: the further you scroll, the further left the land has gone.
const cold = document.getElementById('cold');
const pan = document.getElementById('pan');
let due = false;
const walk = () => {
  due = false;
  const b = cold.getBoundingClientRect();
  if (b.bottom < 0 || b.top > innerHeight) return;
  const from = innerHeight * 0.5;
  const to = -0.45 * b.height;
  const t = Math.min(1, Math.max(0, (from - b.top) / (from - to)));
  const u = b.width / 390;
  pan.style.setProperty('--at', (-(1 - t) * (pan.getBoundingClientRect().width / u - 440)).toFixed(2));
};
const ask = () => {
  if (!due) {
    due = true;
    requestAnimationFrame(walk);
  }
};
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  addEventListener('scroll', ask, { passive: true });
}
