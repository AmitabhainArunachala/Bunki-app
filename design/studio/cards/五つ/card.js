/* global clearTimeout, document, matchMedia, setTimeout */
// Four handles are counted round the jar, then the word comes up from behind it, where the fifth one is.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const open = document.getElementById('open');
let timers = [];
const at = (ms, does) => timers.push(setTimeout(does, ms));
const run = () => {
  timers.forEach(clearTimeout);
  timers = [];
  open.classList.remove('c1', 'c2', 'c3');
  open.classList.add('c0', 'hid', 'back');
  for (const n of [1, 2, 3, 4])
    at(200 + n * 550, () => {
      open.classList.remove(`c${n - 1}`);
      if (n < 4) open.classList.add(`c${n}`);
    });
  at(3000, () => {
    open.classList.remove('hid');
    void open.offsetWidth;
    open.classList.remove('back');
  });
};
if (!calm) {
  run();
  document.getElementById('word').addEventListener('click', run);
}
