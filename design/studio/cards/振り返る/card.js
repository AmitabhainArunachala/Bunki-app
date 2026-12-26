/* global document, matchMedia, performance, requestAnimationFrame, scrollTo, scrollY, addEventListener */
// The last button does the word: the page turns round and goes back over everything that was passed. A touch or a wheel stops it.
const again = document.getElementById('again');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let going = 0;
const stop = () => {
  going++;
  document.body.classList.remove('back');
};
again.addEventListener('click', () => {
  document.body.classList.add('back');
  if (calm) return scrollTo(0, 0);
  const mine = ++going;
  const from = scrollY;
  const start = performance.now();
  const step = (now) => {
    if (mine !== going) return;
    const t = Math.min(1, Math.max(0, (now - start) / 7000));
    scrollTo(0, from * (1 - t * t * (3 - 2 * t)));
    if (t < 1) requestAnimationFrame(step);
    else document.body.classList.remove('back');
  };
  requestAnimationFrame(step);
});
for (const e of ['wheel', 'touchmove', 'keydown']) addEventListener(e, () => going && stop(), { passive: true });
