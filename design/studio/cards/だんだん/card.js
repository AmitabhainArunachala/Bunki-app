/* global document, matchMedia, requestAnimationFrame, innerHeight, addEventListener */
// The screen comes in from its autumn side and rests while the phrase is read. Once the phrase has gone by, it walks on into the snow.
const cold = document.getElementById('cold');
const pan = document.getElementById('pan');
const between = (t) => Math.min(1, Math.max(0, t));
let due = false;
const walk = () => {
  due = false;
  const b = cold.getBoundingClientRect();
  if (b.bottom < 0 || b.top > innerHeight) return;
  const u = b.width / 390;
  const come = between((innerHeight - b.top) / (innerHeight * 0.55));
  const go = between((-b.top / u - 385) / 300);
  pan.style.setProperty('--at', (-642 - (1 - come) * 330 + go * 330).toFixed(2));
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
