/* global document, matchMedia */
// The claws strike in at the edge, he starts, and the word flies up. Touch him to startle him again.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const open = document.getElementById('open');
const tiger = document.getElementById('tiger');
const jump = () => { if (calm.matches) return; open.classList.remove('go'); void open.offsetWidth; open.classList.add('go'); };
document.getElementById('k4').addEventListener('animationend', () => open.classList.remove('go'));
document.getElementById('boo').addEventListener('click', jump);
document.getElementById('beast').addEventListener('animationend', () => tiger.classList.remove('up'));
document.getElementById('roar').addEventListener('click', () => { tiger.classList.remove('up'); void tiger.offsetWidth; tiger.classList.add('up'); });
jump();
