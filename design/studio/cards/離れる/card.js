/* global document, matchMedia, setTimeout */
// The two panels start closed, with 離 whole, and part once. A touch closes them and lets them part again.
const leaves = [...document.querySelectorAll('.leaf')];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const shut = (i) => `translateX(calc(${i ? -34 : 34} * var(--u)))`;
let moving = [];
function come(first) {
  if (calm) return;
  moving.forEach((a) => a.cancel());
  moving = leaves.map((el, i) => {
    const frames = first
      ? [{ transform: shut(i) }, { transform: shut(i), offset: 0.3, easing: 'cubic-bezier(.45,0,.12,1)' }, { transform: 'none' }]
      : [{ transform: 'none', easing: 'cubic-bezier(.5,0,.4,1)' }, { transform: shut(i), offset: 0.24 }, { transform: shut(i), offset: 0.42, easing: 'cubic-bezier(.45,0,.12,1)' }, { transform: 'none' }];
    return el.animate(frames, { duration: first ? 3400 : 4400 });
  });
}
const button = document.getElementById('part');
button.addEventListener('click', () => {
  button.classList.add('parted');
  setTimeout(() => button.classList.remove('parted'), 4400);
  come(false);
});
come(true);
