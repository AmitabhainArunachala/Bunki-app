/* global document, matchMedia */
// The word lies still in the dark, then the face comes up and throws it. Touch it to be startled again.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const open = document.getElementById('open');
const box = document.getElementById('box');
const jump = () => { if (calm.matches) return; open.classList.remove('go'); void open.offsetWidth; open.classList.add('go'); };
document.getElementById('k4').addEventListener('animationend', () => open.classList.remove('go'));
document.getElementById('boo').addEventListener('click', jump);
document.getElementById('imp').addEventListener('animationend', () => box.classList.remove('up'));
document.getElementById('lid').addEventListener('click', () => { box.classList.remove('up'); void box.offsetWidth; box.classList.add('up'); });
jump();
