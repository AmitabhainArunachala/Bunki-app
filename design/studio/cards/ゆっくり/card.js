// One act, twice: the plain phrase is quick, the phrase with ゆっくり takes its time. Nothing moves until it is touched.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const $ = (s) => document.querySelector(s);
const u = innerWidth > 430 ? 430 / 390 : innerWidth / 390;
const ease = 'cubic-bezier(.45,.05,.4,1)';
const running = new Map();
const play = (name, make) => {
  if (calm.matches) return;
  running.get(name)?.forEach((a) => a.cancel());
  running.set(name, make().flat());
};
const on = (el, go, rate) => {
  if (rate) el.dataset.rate = rate;
  el.addEventListener('click', go);
  if (el.tagName !== 'BUTTON') el.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && go());
};
const letters = (el) => [...el.querySelectorAll(':scope > i:not(.rb)')];

// A paleness goes along the letters, once. `steps` says when it reaches each, from 0 to 1.
const pass = (list, total, steps) =>
  list.map((el, n) => {
    const at = steps ? steps[n] : n / list.length;
    return el.animate([{ opacity: 1 }, { opacity: 0.2, offset: 0.35 }, { opacity: 1 }], { duration: Math.max(260, total / 4), delay: at * total, easing: 'ease-in-out' });
  });

// Breath
const plainBreath = $('#breath .quick'), breath = $('#exhale');
on(plainBreath, () => play('breath', () => [pass(letters(plainBreath), 400)]), 1.15);
on(breath, () => play('breath', () => {
  const list = letters(breath);
  const top = list.map((el) => el.offsetTop);
  return [pass(list, 5000, top.map((t) => t / top.at(-1)))];
}), 0.6);

// Standing up: at a hop, or one letter stepping off from where the last one stands
const plainRise = $('#rise .quick'), climb = $('#climb');
on(plainRise, () => play('rise', () => [plainRise.animate([{ transform: 'none' }, { transform: `translateY(${-20 * u}px)`, offset: 0.45 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' })]), 1.15);
on(climb, () => play('rise', () => letters(climb).map((el, n) =>
  el.animate(
    [{ transform: n ? `translate(${-33 * u}px,${62 * u}px)` : `translateY(${20 * u}px)`, opacity: 0 }, { opacity: 1, offset: 0.4 }, { transform: 'none', opacity: 1 }],
    { duration: 900, delay: n * 480, easing: ease, fill: 'backwards' },
  ))), 0.6);

// Eyes: the two lids meet in the middle of the light
const plainEyes = $('#eyes .quick');
const close = (frames, duration) => () =>
  [['#upper', 113], ['#lower', -113]].map(([id, by]) => $(id).animate(frames(`translateY(${by * u}px)`), { duration }));
on(plainEyes, () => play('eyes', close((to) => [{ transform: 'none' }, { transform: to, offset: 0.45 }, { transform: 'none' }], 330)), 1.15);
document.querySelectorAll('#eyes .slow').forEach((el) => on(el, () => play('eyes', close((to) => [
  { transform: 'none', easing: ease }, { transform: to, offset: 0.72 }, { transform: to, offset: 0.84, easing: 'ease-out' }, { transform: 'none' },
], 8300)), 0.6));

// The request, at two speeds
const request = [...document.querySelectorAll('#ask .req')].flatMap(letters);
on($('#fast'), () => play('ask', () => [pass(request, 1300)]));
on($('#slower'), () => play('ask', () => [pass(request, 5200)]));

// The train: down at the last instant
const late = $('#train .quick');
on(late, () => play('train', () => [late.animate([{ transform: `translateY(${-300 * u}px)`, easing: 'cubic-bezier(.6,0,.9,.6)' }, { transform: 'none' }], { duration: 520 })]), 1.15);

// The sentence is read three times, with a rest between. Each reading is an ordinary touch, so the app's own voice can take it.
{
  const col = $('#read .v');
  col.dataset.rate = 0.7;
  let left = 0, again = false, timer;
  const next = () => {
    if (window.speechSynthesis?.speaking) return void (timer = setTimeout(next, 300));
    timer = setTimeout(() => { again = true; col.click(); again = false; }, 900);
  };
  on(col, () => {
    clearTimeout(timer);
    left = again ? left - 1 : 2;
    play('read', () => [pass(letters(col), 5200)]);
    if (left > 0) timer = setTimeout(next, 5600);
  });
}

// のんびり floats. ゆっくり doesn't.
const float = $('#float');
on(float, () => play('float', () => letters(float).map((el, n) =>
  el.animate([{ transform: 'none' }, { transform: `translateY(${(n % 2 ? 7 : -7) * u}px) rotate(${n % 2 ? 4 : -4}deg)` }, { transform: `translateY(${(n % 2 ? -4 : 4) * u}px) rotate(${n % 2 ? -2 : 2}deg)` }, { transform: 'none' }], { duration: 3600, delay: n * 160, easing: 'ease-in-out' }))));
