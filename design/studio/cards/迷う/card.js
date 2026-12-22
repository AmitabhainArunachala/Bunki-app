// The slip. The word opens in line and drifts out; touched, it comes back and drifts to the other side.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const open = document.getElementById('open');
let side = -1;
let wait;
if (!calm) {
  open.classList.add('true');
  wait = setTimeout(() => open.classList.remove('true'), 1000);
}
open.querySelector('.v').addEventListener('click', () => {
  side = -side;
  const out = () => open.style.setProperty('--s', `calc(${side * 60}*var(--u))`);
  if (calm) return out();
  clearTimeout(wait);
  open.classList.remove('true');
  open.classList.add('back');
  wait = setTimeout(() => {
    out();
    open.classList.remove('back');
  }, 900);
});
// Between right and left: it goes part of the way to what you touch, and comes back.
const mid = document.querySelector('#choice .m');
let rest;
for (const [name, to] of [['a', 'r'], ['b', 'l']])
  document.querySelector(`#choice .${name}`).addEventListener('click', () => {
    if (calm) return;
    clearTimeout(rest);
    mid.classList.remove('r', 'l');
    mid.classList.add(to);
    rest = setTimeout(() => mid.classList.remove('r', 'l'), 1700);
  });
