/* global document, matchMedia */
// The branch comes down once, still in bloom. Touch the picture to see it again. The robe answers with the opposite sentence.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const open = document.getElementById('open');
const drop = () => { if (calm.matches) return; open.classList.remove('go'); void open.offsetWidth; open.classList.add('go'); };
document.getElementById('leaf').addEventListener('animationend', () => open.classList.remove('go'));
document.getElementById('cut').addEventListener('click', drop);
drop();
const turn = document.getElementById('turn');
turn.addEventListener('click', () => {
  const worn = document.getElementById('toogood').hidden;
  document.getElementById('toogood').hidden = !worn;
  document.getElementById('unworn').hidden = worn;
  turn.setAttribute('aria-pressed', String(worn));
  document.getElementById('ask').textContent = worn ? 'Or is it a waste not to?' : 'Or is it too good to wear?';
});
