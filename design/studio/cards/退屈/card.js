/* global document, matchMedia */
// 屈 slowly slumps, once, when the page opens and again when the word is touched. At rest the picture already shows it slumped.
{ const s = document.getElementById('open'), hit = s.querySelector('.hit');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sag = () => { if (calm) return; s.classList.remove('sag'); void s.offsetWidth; s.classList.add('sag'); };
  hit.addEventListener('click', sag); sag(); }
