/* global document, matchMedia */
// The word jumps out of the hole in the wall, once on arrival and again when it is touched.
const open = document.getElementById('open');
const jump = () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  open.classList.remove('out');
  void open.offsetWidth;
  open.classList.add('out');
};
document.getElementById('w4').addEventListener('animationend', () => open.classList.remove('out'));
document.getElementById('again').addEventListener('click', jump);
Promise.all([...open.querySelectorAll('img')].map((i) => i.decode().catch(() => {}))).then(jump);
