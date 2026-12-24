/* global document, matchMedia */
// Reach for the hat and it rolls on, out of the hand, off the edge of the road. Then it is ahead again.
const hat = document.getElementById('hat');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let busy = false;
hat.addEventListener('click', () => {
  if (busy || calm) return;
  busy = true;
  hat.dataset.rolling = 'yes';
  const u = document.getElementById('w').getBoundingClientRect().width / 390;
  const roll = hat.animate(
    [
      { transform: 'none', easing: 'cubic-bezier(.5,0,.8,.6)' },
      { transform: `translate(${-100 * u}px, ${30 * u}px) rotate(-200deg)`, offset: 0.34 },
      { transform: `translate(${380 * u}px, ${-14 * u}px) rotate(380deg)`, offset: 0.341, easing: 'cubic-bezier(.2,.5,.3,1)' },
      { transform: 'none' },
    ],
    { duration: 3400 },
  );
  roll.onfinish = () => {
    busy = false;
    delete hat.dataset.rolling;
  };
});
