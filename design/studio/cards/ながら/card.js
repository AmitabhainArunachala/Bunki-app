/* global document, matchMedia, requestAnimationFrame, innerHeight, addEventListener */
// She is longer than the phone: scrolling walks from her feet, lying down, to the book, reading.
const lie = document.getElementById('lie');
const pan = document.getElementById('pan');
let due = false;
const walk = () => {
  due = false;
  const b = lie.getBoundingClientRect();
  if (b.bottom < 0 || b.top > innerHeight) return;
  const from = innerHeight * 0.45;
  const to = 0;
  const t = Math.min(1, Math.max(0, (from - b.top) / (from - to)));
  const w = (pan.getBoundingClientRect().width / b.width) * 390;
  pan.style.setProperty('--at', (-(1 - t) * (w - 390)).toFixed(2));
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
