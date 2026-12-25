/* global console, SpeechSynthesisUtterance, IntersectionObserver, document, location, matchMedia, speechSynthesis, window */
import { MOVES } from './moves.mjs';

const $ = (css, from = document) => from.querySelector(css);
const all = (css, from = document) => [...from.querySelectorAll(css)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wide = matchMedia('(min-width: 900px)');

// the word acts itself out
const stage = $('.stage[data-word]');
if (stage) {
  const word = stage.dataset.word;
  const [name, move] = Object.entries(MOVES).find(([, m]) => m.words.includes(word)) ?? ['rest', MOVES.rest];
  document.head.append(Object.assign(document.createElement('style'), { textContent: move.css }));
  stage.dataset.move = name;
  let stop = move.start(stage, { still });
  stage.addEventListener('click', () => { stop(); stop = move.start(stage, { still }); });
}

// a finished card's pictures: inside the parts on a phone, one at a time on the left of a wide screen
const plates = all('.plate');
const holder = $('#plates');
let shown = '';
const show = (id) => {
  if (!plates.length || !wide.matches) return;
  const next = plates.find((p) => p.dataset.plate === id) ?? plates[0];
  if (next.dataset.plate === shown) return;
  shown = next.dataset.plate;
  for (const p of plates) p.toggleAttribute('data-shown', p === next);
  holder.style.setProperty('--plate', window.getComputedStyle($('.sc', next)).backgroundColor);
};
// a tall picture moves up slowly while its part is read, so all of it is seen
const pan = () => {
  if (!plates.length || !wide.matches) return;
  const plate = plates.find((p) => p.dataset.plate === shown);
  const part = $(`#s-${shown}`);
  const over = plate.offsetHeight - holder.clientHeight;
  const box = part?.getBoundingClientRect();
  const gone = box ? Math.min(1, Math.max(0, (60 - box.top) / Math.max(1, box.height - window.innerHeight * 0.6))) : 0;
  plate.style.transform = over > 0 ? `translateY(${(-over * gone).toFixed(1)}px)` : '';
};
const place = () => {
  for (const p of plates) {
    p.style.transform = '';
    const part = $(`#s-${p.dataset.plate}`);
    if (wide.matches || !part) holder.append(p);
    else if (['meaning', 'story'].includes(p.dataset.plate)) part.after(p); // the first meaning is worth more than any picture
    else part.before(p);
  }
  shown = '';
  show('open');
};
place();
wide.addEventListener('change', place);

// where you are
const tabs = all('.tabs a');
const parts = all('.part[data-part]');
// a picture standing before its part belongs to it
const top = (p) => (p.previousElementSibling?.dataset.plate === p.dataset.part ? p.previousElementSibling : p).getBoundingClientRect().top;
const where = () => {
  const line = $('.tabs').offsetHeight + window.innerHeight * 0.22;
  const there = parts.filter((p) => p.offsetHeight);
  const ended = window.scrollY > 8 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4; // a short last part never reaches the line
  const at = ended ? there.at(-1) : there.filter((p) => top(p) <= line).at(-1);
  const id = window.scrollY < 8 && wide.matches ? 'open' : at?.dataset.part;
  tabs.forEach((t) => (t.dataset.to === at?.dataset.part ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current')));
  show(id ?? 'open');
  pan();
};
document.addEventListener('scroll', where, { passive: true });
window.addEventListener('resize', where);
where();

// the phone's own Japanese voice, until the page is in the app and uses its recordings
const say = (text) => {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(text), { lang: 'ja-JP', rate: 0.85 }));
};
const peek = $('#peek');
document.addEventListener('click', (event) => {
  const hit = event.target.closest('[data-say], [data-steps], [data-peek], .study button, .ink, .tabs a');
  peek.hidden = true;
  if (!hit) return;
  if (hit.dataset.say) say(hit.dataset.say);
  if ('steps' in hit.dataset) {
    const list = $('.steps', hit.closest('.ex, figure, .stand'));
    list.hidden = !list.hidden;
    hit.setAttribute('aria-expanded', String(!list.hidden));
  }
  if (hit.dataset.peek) {
    const { peek: w, r, m } = hit.dataset;
    peek.replaceChildren(Object.assign(document.createElement('span'), { className: 'jp', lang: 'ja', textContent: w }), Object.assign(document.createElement('span'), { className: 'jp', lang: 'ja', textContent: r === w ? '' : r }), m);
    peek.hidden = false;
    say(r || w);
  }
  if (hit.closest('.know')) all('.know button').forEach((b) => b.setAttribute('aria-pressed', String(b === hit && b.getAttribute('aria-pressed') !== 'true')));
  if (hit.closest('.study')) $('#told').textContent = 'A test: nothing is saved';
});
document.addEventListener('keydown', (event) => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('[role=button]')) { event.preventDefault(); event.target.click(); }
});

// the kanji written in the app's living ink, the first time you come to it and whenever you touch it
const strokes = JSON.parse($('#strokes').textContent);
const palette = { mode: 0, low: [0.512, 0.448, 0.352], high: [0.16, 0.16, 0.24], sheen: [0.05, 0.055, 0.06] };
const white = (_r, size) => {
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, size, size);
  return c;
};
const write = async (box) => {
  const hand = strokes[box.dataset.ink];
  if (!hand) return;
  if (box.handle) { box.handle.rewrite(); return; }
  if (box.busy) return;
  box.busy = true;
  try {
    const INK = await import('./ink.js');
    let canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    box.append(canvas);
    const spec = { pal: palette, wetScale: 1, still: '#1c1913', ground: white, gpuN: 768, gl2Sim: 640, strokes: hand.strokes ? INK.deriveStrokes(hand.strokes, hand.medians) : INK.strokesFromKanjiVG(hand.lines) };
    if (still) { INK.paintStillFor(canvas, spec); box.dataset.on = ''; return; }
    spec.freshCanvas = () => { const next = canvas.cloneNode(false); canvas.replaceWith(next); canvas = next; return next; };
    box.dataset.on = '';
    box.handle = await INK.startInk(canvas, spec);
  } catch (error) {
    delete box.dataset.on; // the printed character stays
    all('canvas', box).forEach((c) => c.remove());
    console.warn('No living ink here:', error.message);
  }
  box.busy = false;
};
const inks = all('.ink');
if (location.hash !== '#plain') {
  const seen = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { seen.unobserve(e.target); write(e.target); } }), { threshold: 0.6 });
  inks.forEach((box) => { seen.observe(box); box.addEventListener('click', () => write(box)); });
}
