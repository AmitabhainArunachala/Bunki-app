/* global document, matchMedia */
// The lamp comes up once behind the paper door. Touch the word and it does so again.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const open = document.getElementById('open');
const light = () => { if (calm.matches) return; open.classList.remove('go'); void open.offsetWidth; open.classList.add('go'); };
document.getElementById('cast').addEventListener('animationend', () => open.classList.remove('go'));
document.querySelector('#open .hit').addEventListener('click', light);
light();
