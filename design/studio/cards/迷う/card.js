/* global clearTimeout, document, matchMedia, setTimeout */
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
  const out = () => open.style.setProperty('--s', `calc(${side * 62}*var(--u))`);
  if (calm) return out();
  clearTimeout(wait);
  open.classList.remove('true');
  open.classList.add('back');
  wait = setTimeout(() => {
    out();
    open.classList.remove('back');
  }, 900);
});
// Between right and left: 迷 leans towards one, う towards the other. Each goes part of the way back, and lets go.
const torn = document.getElementById('torn');
let rest;
for (const [name, to] of [['a', 'r'], ['b', 'l']])
  document.querySelector(`#choice .${name}`).addEventListener('click', () => {
    if (calm) return;
    clearTimeout(rest);
    torn.classList.remove('r', 'l');
    torn.classList.add(to);
    rest = setTimeout(() => torn.classList.remove('r', 'l'), 1700);
  });
// さんざん迷った: this way, that way, and in the end nothing.
const long = document.querySelector('#sentence .slip');
long.addEventListener('click', () => long.classList.add('sway'));
long.addEventListener('animationend', () => long.classList.remove('sway'));
// The child comes when it is called, and wanders off again.
const child = document.getElementById('maigo');
let away;
child.addEventListener('click', () => {
  if (calm) return;
  clearTimeout(away);
  child.classList.add('home');
  away = setTimeout(() => child.classList.remove('home'), 2400);
});
