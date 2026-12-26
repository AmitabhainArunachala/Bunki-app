/* global document, matchMedia */
// The face leans in once when the page opens, and again when it is touched.
const open = document.getElementById('open');
const come = () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  open.classList.remove('come');
  void open.offsetWidth;
  open.classList.add('come');
};
document.getElementById('face').addEventListener('animationend', () => open.classList.remove('come'));
document.getElementById('again').addEventListener('click', come);
come();
