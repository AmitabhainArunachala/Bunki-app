/* global clearTimeout, document, matchMedia, scrollTo, scrollY, setTimeout */
// The first boast stands alone, the second arrives, and only then are the two heads one word. Once.
const open = document.getElementById('open');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
if (!calm) {
  open.classList.add('still', 'alone', 'apart');
  void open.offsetHeight;
  open.classList.remove('still');
  await wait(1300);
  open.classList.remove('alone');
  await wait(1500);
  open.classList.remove('apart');
}

// Cover either line and the word is gone.
const cover = (side) => open.classList.add(side, 'apart');
const uncover = () => open.classList.remove('noa', 'nob', 'apart');
let hold;
let held = false;
for (const [half, side] of [['.a', 'noa'], ['.b', 'nob']]) {
  const el = open.querySelector(half);
  el.addEventListener('pointerdown', () => { held = false; hold = setTimeout(() => { held = true; cover(side); }, 260); });
  for (const end of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(end, () => { clearTimeout(hold); uncover(); });
  // Letting go after a hold shouldn’t speak the line.
  el.addEventListener('click', (e) => { if (held) e.stopPropagation(); held = false; }, true);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
let next = 'nob';
let busy = false;
document.getElementById('cover').addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  if (scrollY > 40) {
    scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
    await wait(calm ? 0 : 500);
  }
  cover(next);
  next = next === 'nob' ? 'noa' : 'nob';
  await wait(2600);
  uncover();
  busy = false;
});

// Pointing at the demon’s horns or robe makes its name grow.
let last;
const point = (id) => {
  document.querySelectorAll('.tag.up').forEach((t) => t.classList.remove('up'));
  document.getElementById(id).classList.add('up');
  clearTimeout(last);
  last = setTimeout(() => document.getElementById(id).classList.remove('up'), 2600);
};
document.querySelectorAll('.hz').forEach((b) => b.addEventListener('click', () => point(b.dataset.for)));
document.querySelectorAll('.tag').forEach((t) => t.addEventListener('click', () => point(t.id)));
