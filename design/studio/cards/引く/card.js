/* global document, matchMedia */
// The ox pulls the last stroke of 引 down out of line. Touch the word to see it again.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const open = document.getElementById('open');
const pull = () => { if (calm.matches) return; open.classList.remove('go'); void open.offsetWidth; open.classList.add('go'); };
document.getElementById('line').addEventListener('animationend', () => open.classList.remove('go'));
document.getElementById('ox').addEventListener('click', pull);
pull();
