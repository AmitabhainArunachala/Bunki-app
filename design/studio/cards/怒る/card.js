/* global document, matchMedia */
// Touch the face and it comes at you, shakes, and goes back.
const open = document.getElementById('open');
const face = document.getElementById('face');
const go = () => { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) open.classList.add('mad'); };
face.addEventListener('animationend', () => open.classList.remove('mad'));
document.getElementById('glare').addEventListener('click', go);
