/* global document, getComputedStyle, innerWidth, matchMedia */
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

// Eyes: every opening on the page shuts to one line, the upper lid doing most of the way
const eyes = [...document.querySelectorAll('.eye')];
const shut = `inset(${199.6 * u}px ${-30 * u}px ${100.4 * u}px ${-30 * u}px round ${225 * u}px / ${0.5 * u}px)`;
const lids = (frames, duration) => () => [eyes.map((el) => el.animate(frames(getComputedStyle(el).clipPath), { duration }))];
on($('#eyes .quick'), () => play('eyes', lids((open) => [{ clipPath: open }, { clipPath: shut, offset: 0.45 }, { clipPath: open }], 330)), 1.15);
document.querySelectorAll('#wide .slow').forEach((el) => on(el, () => play('eyes', lids((open) => [
  { clipPath: open, easing: ease }, { clipPath: shut, offset: 0.72 }, { clipPath: shut, offset: 0.84, easing: 'ease-out' }, { clipPath: open },
], 8300)), 0.6));

// The request, at two speeds. At full speed the four letters lose their room; slowly, they have it.
const request = [...document.querySelectorAll('#ask .req')].flatMap(letters);
const given = letters($('#given'));
const packed = [0, -75, -149, -224];
on($('#fast'), () => play('ask', () => [
  pass(request, 1300),
  given.map((el, n) => el.animate([{ transform: 'none', easing: 'ease-out' }, { transform: `translateX(${packed[n] * u}px)`, offset: 0.1 }, { transform: `translateX(${packed[n] * u}px)`, offset: 0.55, easing: ease }, { transform: 'none' }], { duration: 2600 })),
]));
on($('#slower'), () => play('ask', () => [pass(request, 5200)]));

// The host's word is said at the pace it offers
const host = $('#host');
on(host, () => play('room', () => [pass(letters(host), 5000)]), 0.6);

// The train: down at the last instant
const late = $('#train .quick');
on(late, () => play('train', () => [late.animate([{ transform: `translateY(${-300 * u}px)`, easing: 'cubic-bezier(.6,0,.9,.6)' }, { transform: 'none' }], { duration: 520 })]), 1.15);

// The sentence is read at its own pace, both columns, wherever it is touched
const early = [...document.querySelectorAll('#early .v')];
early.forEach((el) => on(el, () => play('train', () => [pass(early.flatMap(letters), 5200)]), 0.7));

// のんびり drifts, level and all of a piece. ゆっくり doesn't.
const float = $('#float');
on(float, () => play('float', () => [float.animate([{ transform: 'none' }, { transform: `translateX(${-9 * u}px)` }, { transform: `translateX(${7 * u}px)` }, { transform: 'none' }], { duration: 6000, easing: 'ease-in-out' })]));
