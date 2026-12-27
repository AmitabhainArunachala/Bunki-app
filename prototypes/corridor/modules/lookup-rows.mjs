// The short index and the worker finish in either order. Rank is mutable.
// Keep each live door attached to the exact public entry that drew it.
// Captions, current query and learner context stay out of saved identifiers.
const owners = new WeakMap();
function identity(e, scope) {
  return JSON.stringify([scope, e.t, String(e.id), String(e.seq ?? ''), e.w, e.reading || e.r || '']);
}
export function resultDoor(row) { return owners.get(row)?.key || null; }
export function findResultDoor(root, key) {
  if (!key) return null;
  const candidates = [...root.querySelectorAll('.nav-search-row')].filter(n => resultDoor(n) === key);
  return candidates.length === 1 ? candidates[0] : null;
}
// The word guide may print a hit the way a learner meets it: its common
// spelling, the reading only where it differs, and a plainer gloss. It
// changes what the row shows, never the door's identity or its target.
let describe = null;
export function setResultCaptions(fn) { describe = typeof fn === 'function' ? fn : null; }
function face(entry) {
  return describe?.(entry) || { word: entry.w, reading: entry.r || '', gloss: entry.g || '' };
}
function paintStack(el, stack, shown) {
  if (shown.reading) stack.append(el('span', 'nsr-read', shown.reading));
  if (shown.gloss) stack.append(el('span', 'nsr-gloss', shown.gloss));
}
export function resultRow(el, entry, scope, open) {
  const row = el('button', 'nav-search-row');
  row.type = 'button';
  const record = { key: identity(entry, scope), entry };
  owners.set(row, record);
  const shown = face(entry);
  row.append(el('span', 'nsr-glyph', shown.word));
  const stack = el('span', 'nsr-stack');
  paintStack(el, stack, shown);
  row.append(stack);
  row.addEventListener('click', () => {
    const e = record.entry;
    if (row.isConnected) open(e.seq
      ? { t:e.t, id:e.id, seq:String(e.seq), reading:e.reading || '', matchedGloss:e.matchedGloss || '' }
      : { t:e.t, id:e.id }, { invoker:row });
  });
  return row;
}

// Reorder around the node holding focus. Moving that node with insertBefore
// would reset keyboard focus in engines without Element.moveBefore.
export function presentResults({ el, results, input, hits, message, open }) {
  const old = [...results.children];
  const active = results.ownerDocument.activeElement;
  const focus = old.find(n => owners.has(n) && n.contains(active));
  const scope = message ? 'near' : 'result';
  const available = new Map();
  for (const n of old) {
    const key = resultDoor(n);
    if (!key) continue;
    if (!available.has(key)) available.set(key, []);
    available.get(key).push(n);
  }
  const desired = [];
  if (message) {
    const msg = old.find(n=>n.classList.contains('nav-search-empty') && n.textContent===message);
    desired.push(msg || el('div','nav-search-empty',message));
  }
  hits.forEach((entry, ix) => {
    const key = identity(entry,scope);
    const row = available.get(key)?.shift() || resultRow(el,entry,scope,open);
    const existing = owners.get(row);
    if (existing.entry.r !== entry.r || existing.entry.g !== entry.g) {
      const stack = row.querySelector('.nsr-stack');
      stack.replaceChildren();
      paintStack(el, stack, face(entry));
    }
    existing.entry = entry;
    if (row.dataset.ix !== String(ix)) row.dataset.ix = String(ix);
    if (message && row.dataset.near == null) row.dataset.near = '';
    desired.push(row);
  });
  const keep = new Set(desired);
  for (const n of old) if (!keep.has(n)) n.remove();
  const anchor = focus && keep.has(focus) ? focus : null;
  const slot = anchor ? desired.indexOf(anchor) : desired.length;
  let before = anchor;
  for (let i = slot-1; i >= 0; i--) {
    const row = desired[i];
    if (row.parentElement !== results || row.nextElementSibling !== before) results.insertBefore(row,before);
    before = row;
  }
  for (let i=slot+1; i<desired.length; i++) {
    const row = desired[i], prev = desired[i-1];
    if (row.parentElement !== results || row.previousElementSibling !== prev) results.insertBefore(row,prev.nextElementSibling);
  }
  if (focus && !anchor) input.focus({preventScroll:true});
}

// Do not change a ranking under a pressed finger. Only index replies wait.
// A fresh query always renders immediately, as do SKIP and the other finders.
export function guardResultPress(results, refresh) {
  const win = results.ownerDocument.defaultView;
  const pressed = new Map();
  const released = new Map();
  const cancelled = Symbol('cancelled contact');
  function remember(id, owner) {
    released.set(id, owner);
    // Retain just the few contacts needed for delayed compatibility clicks.
    if (released.size > 8) released.delete(released.keys().next().value);
  }
  let draining = false, pending = false, generation = 0;
  const end = ev => {
    if (ev.type === 'blur') {
      for (const id of pressed.keys()) remember(id, cancelled);
      pressed.clear();
    } else {
      const row = pressed.get(ev.pointerId);
      if (!row) return;
      pressed.delete(ev.pointerId);
      remember(ev.pointerId, ev.type === 'pointerup' ? row : cancelled);
    }
    if (pressed.size) return;
    win.removeEventListener('pointerup',end,true);
    win.removeEventListener('pointercancel',end,true);
    win.removeEventListener('blur',end);
    draining = true;
    const ticket = ++generation;
    win.setTimeout(() => {
      if (ticket !== generation) return;
      draining = false;
      const repaint = pending;
      pending = false;
      if (repaint && results.isConnected) refresh();
    },0);
  };
  results.addEventListener('pointerdown', e => {
    const row = e.target.closest?.('.nav-search-row');
    if (e.button !== 0 || !row) return;
    generation++;
    if (!pressed.size) {
      win.addEventListener('pointerup',end,true);
      win.addEventListener('pointercancel',end,true);
      win.addEventListener('blur',end);
    }
    released.delete(e.pointerId);
    pressed.set(e.pointerId,row);
  },true);
  results.addEventListener('click',e=>{
    if (e.detail === 0 || e.pointerId == null) return;
    const first = released.get(e.pointerId) || pressed.get(e.pointerId);
    released.delete(e.pointerId);
    if (first && first !== e.target.closest?.('.nav-search-row')) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },true);
  return () => {
    if (!draining && !pressed.size) return refresh();
    pending = true;
  };
}

// What stands under a query: its rows, or why there are none. Until the full
// dictionary has answered, an empty list says that it is opening; "nothing
// found", with the words the search probably meant, is said only after that.
export function searchAnswer({ tx, found, opening, near }) {
  if (found.length) return { hits:found, message:'' };
  if (opening) return { hits:[], message:tx('辞書の奥をひらいています…', 'Opening the rest of the dictionary…') };
  const hits = near();
  return { hits, message:hits.length
    ? tx('見つからない。もしかして：', 'Nothing found. Did you mean:')
    : tx('見つからない。', 'Nothing found.') };
}
// Enter opens the first row. Pressed before the full dictionary has answered,
// it waits for that word's first row; typing on or leaving the field takes it
// back, and a guess is never opened unasked.
export function firstRowOnEnter(input, results, isOpening) {
  let waiting = null;
  const forget = () => { waiting = null; };
  input.addEventListener('input', forget, true);
  input.addEventListener('blur', forget);
  input.addEventListener('keydown', ev => {
    if (ev.key !== 'Enter') return;
    const first = results.querySelector('.nav-search-row, .skip-hit');
    const q = input.value.trim();
    if (first) first.click();
    else if (q && isOpening(q)) waiting = q;
  });
  return {
    answered(q, opening) {
      if (waiting == null || opening) return;
      const first = results.querySelector('.nav-search-row');
      const mine = waiting === q && input.ownerDocument.activeElement === input;
      forget();
      if (mine && first && first.dataset.near == null) first.click();
    },
  };
}
