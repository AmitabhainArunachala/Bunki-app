/* global document, matchMedia, IntersectionObserver */
// The moor is dark when it comes into view, and the moon comes only after a while. Once.
const moor = document.getElementById('moor');
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  moor.classList.add('dark');
  const seen = new IntersectionObserver((e) => { if (e[0].isIntersecting) { seen.disconnect(); moor.classList.add('rise'); moor.classList.remove('dark'); } }, { threshold: 0.5 });
  seen.observe(moor);
}
