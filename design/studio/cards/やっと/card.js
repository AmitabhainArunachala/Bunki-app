/* global document, matchMedia, requestAnimationFrame, innerHeight, addEventListener */
// The road goes by: each strip slides a little to the left as it comes up the screen.
const strips = [...document.querySelectorAll('.strip')];
let due = false;
const walk = () => {
  due = false;
  for (const s of strips) {
    const b = s.getBoundingClientRect();
    if (b.bottom < 0 || b.top > innerHeight) continue;
    const t = Math.min(1, Math.max(0, (innerHeight - b.top) / (innerHeight + b.height)));
    s.firstElementChild.style.setProperty('--at', (28 - 56 * t).toFixed(2));
  }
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
