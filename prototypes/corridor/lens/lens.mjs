/** The lens: a character or word that has a painted place opens into it. The painting has a depth map made for it,
 * so the near moves against the far as the eye moves, and on a narrow screen a wide painting is walked along by
 * dragging. Which characters have a place is not known here: a door carries its painting's name (corridor.js
 * lensDoor), and this module is loaded on the first press of one. */
import { createPlate } from './plate.mjs';

const HERE = new URL('.', import.meta.url);
const load = (name) => new Promise((ok, no) => {
  const image = new Image();
  image.onload = () => ok(image);
  image.onerror = () => no(new Error(`lens: ${name} did not load`));
  image.src = new URL(`art/${name}`, HERE).href;
});

function ensureCss() {
  if (document.querySelector('link[data-lens-css]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('lens.css', HERE).href;
  link.dataset.lensCss = '';
  document.head.append(link);
}

let open = false;

/** Opens the painting `art` (lens/art/<art>.jpg with <art>.depth.png). `pan` is where a narrow screen first looks
 * along it, -1 left to 1 right. `hint` is shown when the painting is wider than the screen and can be walked, `hintLook`
 * when all of it is in view. Resolves true once the room is open, false when one already is. */
export async function openLens({ art, pan = 0, label = '', backLabel = 'Back', hint = '', hintLook = '', opener = null } = {}) {
  if (open || !art) return false;
  open = true;
  ensureCss();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // a modal dialog: it sits in the browser's top layer, above every floating control, and holds the focus
  const root = document.createElement('dialog');
  root.className = 'lens';
  root.setAttribute('aria-label', label);
  const canvas = document.createElement('canvas');
  canvas.className = 'lens-view';
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'lens-back';
  back.textContent = backLabel;
  const tip = document.createElement('p');
  tip.className = 'lens-hint';
  root.append(canvas, back, tip);
  document.body.append(root);
  if (typeof root.showModal === 'function') root.showModal(); else root.setAttribute('open', '');
  document.documentElement.setAttribute('data-lens-open', '');   // the page's floating helpers step aside meanwhile

  let plate = null;
  try { plate = createPlate(canvas); } catch { plate = null; }
  const state = { alive: true, raf: 0, eye: [0, 0], eyeTo: [0, 0], pan, panTo: pan, down: null, moved: false };

  const frame = () => {
    state.raf = 0;
    if (!state.alive || !plate) return;
    const ease = (a, b) => a + (b - a) * 0.12;
    state.eye = [ease(state.eye[0], state.eyeTo[0]), ease(state.eye[1], state.eyeTo[1])];
    state.pan = ease(state.pan, state.panTo);
    plate.setEye(state.eye[0], state.eye[1]);
    plate.setPan(state.pan);
    plate.render();
    const settling = Math.abs(state.eye[0] - state.eyeTo[0]) + Math.abs(state.eye[1] - state.eyeTo[1]) + Math.abs(state.pan - state.panTo) > 0.002;
    // the light breathes, so the room keeps drawing while it is on the screen; held still, it draws only as it moves
    if ((!still || settling) && !document.hidden) state.raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!state.raf && state.alive) state.raf = requestAnimationFrame(frame); };

  Promise.all([load(`${art}.jpg`), load(`${art}.depth.png`)]).then(([image, depth]) => {
    if (!state.alive) return;
    // a painting wider than the view is walked by dragging; one that is all in view is only looked into
    const box = canvas.getBoundingClientRect();
    state.walk = box.width / box.height < (image.naturalWidth / image.naturalHeight) * 0.85;   // a sixth or more is out of view
    tip.textContent = state.walk ? hint : hintLook;
    if (plate) { plate.setPlate(image, depth, { still }); kick(); } else {
      // no WebGL2 here: the painting is shown flat
      image.className = 'lens-view';
      image.alt = '';
      canvas.replaceWith(image);
    }
    root.dataset.ready = '';
  }).catch(() => { root.dataset.failed = ''; tip.textContent = ''; });

  // dragging walks along the painting and turns the eye; a mouse turns the eye by moving over it
  const view = (e) => {
    const r = root.getBoundingClientRect();
    state.eyeTo = [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2];
  };
  root.addEventListener('pointerdown', (e) => {
    if (e.target === back) return;
    state.down = { x: e.clientX, pan: state.panTo };
    root.setPointerCapture?.(e.pointerId);
  });
  root.addEventListener('pointermove', (e) => {
    if (state.down) {
      state.panTo = Math.max(-1, Math.min(1, state.down.pan - ((e.clientX - state.down.x) / root.clientWidth) * 2.2));
      if (!state.moved && Math.abs(e.clientX - state.down.x) > 12) { state.moved = true; root.dataset.walked = ''; }
    }
    if (state.down || e.pointerType === 'mouse') {
      view(e);
      kick();
      // the hint has done its work once the eye has moved across a painting that cannot be walked
      if (!state.walk && !state.moved && e.pointerType === 'mouse' && (state.looked = (state.looked || 0) + 1) > 40) { state.moved = true; root.dataset.walked = ''; }
    }
  });
  const up = () => { state.down = null; };
  root.addEventListener('pointerup', up);
  root.addEventListener('pointercancel', up);
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    state.panTo = Math.max(-1, Math.min(1, state.panTo + (e.key === 'ArrowLeft' ? -0.25 : 0.25)));
    root.dataset.walked = '';
    kick();
  });
  const onResize = () => kick();
  const onVisible = () => { if (!document.hidden) kick(); };
  addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisible);

  const close = () => {
    if (!state.alive) return;
    state.alive = false;
    removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisible);
    if (state.raf) cancelAnimationFrame(state.raf);
    plate?.destroy();
    document.documentElement.removeAttribute('data-lens-open');
    if (root.open && typeof root.close === 'function') root.close();
    root.remove();
    open = false;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  };
  root.addEventListener('cancel', (e) => { e.preventDefault(); close(); });   // Escape, or the system's back
  back.addEventListener('click', close);
  back.focus({ preventScroll: true });
  return true;
}
