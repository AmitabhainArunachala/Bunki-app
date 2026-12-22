/* global IntersectionObserver, document, matchMedia, performance, requestAnimationFrame */
// The edge of the rain crosses the horse once and stops in the middle of its back. It follows a finger, then settles.
// The three columns of 立つ stand up once. Under reduced motion both simply are where they belong.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const REST = 203;
const edge = document.getElementById('edge');
const wet = edge.querySelector('.wet');
let at = REST;
let from = REST;
let to = REST;
let start = 0;
let time = 1;
let running = false;
const put = (x) => {
  at = x;
  wet.style.setProperty('--edge', `calc(${x.toFixed(2)} * var(--u))`);
};
const frame = (now) => {
  const k = Math.min(1, (now - start) / time);
  put(from + (to - from) * (1 - (1 - k) ** 3));
  if (k < 1) requestAnimationFrame(frame);
  else running = false;
};
const go = (x, ms) => {
  [from, to, time, start] = [at, x, ms, performance.now()];
  if (!running) {
    running = true;
    requestAnimationFrame(frame);
  }
};
const once = (el, share, act) => {
  const eye = new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting) return;
      eye.disconnect();
      act();
    },
    { threshold: share },
  );
  eye.observe(el);
};

if (!calm) {
  put(0);
  once(edge, 0.55, () => go(REST, 2400));
  let held = false;
  const follow = (e) => {
    const box = edge.getBoundingClientRect();
    go(Math.max(0, Math.min(390, ((e.clientX - box.left) * 390) / box.width)), 900);
  };
  const leave = () => {
    if (held) go(REST, 2500);
    held = false;
  };
  edge.addEventListener('pointerdown', (e) => {
    held = true;
    follow(e);
  });
  edge.addEventListener('pointermove', (e) => held && follow(e));
  for (const end of ['pointerup', 'pointercancel', 'pointerleave']) edge.addEventListener(end, leave);

  const floor = document.getElementById('tatsu');
  floor.classList.add('wait');
  once(floor, 0.55, () => {
    floor.classList.add('up');
    floor.classList.remove('wait');
  });
}
