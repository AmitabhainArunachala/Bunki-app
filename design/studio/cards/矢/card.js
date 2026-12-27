/* global document, matchMedia */
// The word flies up the shaft and sticks. Touch it to shoot it again.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const open = document.getElementById('open');
const fly = () => { if (calm.matches) return; open.classList.remove('go'); void open.offsetWidth; open.classList.add('go'); };
document.getElementById('ya').addEventListener('animationend', () => open.classList.remove('go'));
document.getElementById('shoot').addEventListener('click', fly);
fly();
