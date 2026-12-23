/* global clearTimeout, document, matchMedia, scrollTo, scrollY, setTimeout */
// The spear comes down once and stops where the shield begins. Only then are the two one word.
const open = document.getElementById('open');
const spear = open.querySelector('.spear');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
let busy = false;
const strike = async () => {
  if (busy || calm) return;
  busy = true;
  open.classList.add('apart');
  spear.style.transition = 'transform .9s cubic-bezier(.4,0,.3,1)';
  open.classList.add('up');
  await wait(1150);
  spear.style.transition = 'transform .5s cubic-bezier(.6,0,1,.7)';
  open.classList.remove('up');
  await wait(620);
  open.classList.remove('apart');
  busy = false;
};
if (!calm) {
  busy = true;
  open.classList.add('up', 'apart');
  await wait(900);
  spear.style.transition = 'transform .7s cubic-bezier(.6,0,1,.7)';
  open.classList.remove('up');
  await wait(850);
  open.classList.remove('apart');
  busy = false;
}
document.getElementById('touch').addEventListener('click', strike);
document.getElementById('again').addEventListener('click', async () => {
  if (scrollY > 40) {
    scrollTo({ top: 0, behavior: 'smooth' });
    await wait(600);
  }
  strike();
});

// Touch the horns or the robe: its name is spoken and the other goes quiet.
const demon = document.getElementById('demon');
let last;
demon.querySelectorAll('.hz').forEach((b) => b.addEventListener('click', () => {
  demon.classList.remove('oni', 'sou');
  demon.classList.add(b.dataset.for);
  clearTimeout(last);
  last = setTimeout(() => demon.classList.remove('oni', 'sou'), 2600);
}));
