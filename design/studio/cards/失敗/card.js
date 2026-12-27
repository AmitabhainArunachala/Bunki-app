/* global document, matchMedia */
// 敗 slips out of her hand once, when the page opens. Touch the word to drop it again.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const open = document.getElementById('open');
const drop = () => { if (calm.matches) return; open.classList.remove('go'); void open.offsetWidth; open.classList.add('go'); };
document.getElementById('hai').addEventListener('animationend', () => open.classList.remove('go'));
document.getElementById('drop').addEventListener('click', drop);
drop();
