// The day comes down the section once and stops at まで. With reduced motion, or already on screen, it is simply there.
const sun = document.getElementById('sun');
const box = sun.getBoundingClientRect();
if (!matchMedia('(prefers-reduced-motion: reduce)').matches && box.top > innerHeight) {
  sun.classList.add('wait');
  // 'wait' hides the layer itself, so watch the section around it.
  new IntersectionObserver((seen, eye) => {
    if (!seen.some((s) => s.isIntersecting)) return;
    eye.disconnect();
    sun.classList.replace('wait', 'fall');
  }, { rootMargin: '0px 0px -35% 0px' }).observe(sun.parentElement);
}
