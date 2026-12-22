/* global IntersectionObserver, document, innerHeight, matchMedia */
// Three things run on until まで, once each, when they come into view. With reduced motion, or already on screen, they are simply there.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const once = (section, mover, before, after) => {
  if (calm || section.getBoundingClientRect().top < innerHeight) return;
  mover.classList.add(before);
  // The mover may be hidden, so watch the section around it.
  new IntersectionObserver((seen, eye) => {
    if (!seen.some((s) => s.isIntersecting)) return;
    eye.disconnect();
    mover.classList.replace(before, after);
  }, { rootMargin: '0px 0px -45% 0px' }).observe(section);
};
const $ = (id) => document.getElementById(id);
once($('day'), $('sun'), 'wait', 'fall'); // 昼 is lit already; the day comes down the page and stops at まで.
once($('marrow'), $('bone'), 'far', 'near'); // The whole bone first, then in, as far as the marrow.
once($('made-ni'), $('made-ni'), 'wait', 'go'); // 待つ fills the time right up to seven; 帰る happens once before it.
