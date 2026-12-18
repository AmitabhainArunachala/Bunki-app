// The choice is a browsing preference. It never writes a goal, an assessment,
// a card or a learner record. Only the selected stop is persisted on this device.
const KEY = 'bunki-discovery-level-v1';
export const LEVELS = Object.freeze(['N5', 'N4', 'N3', 'N2', 'N1']);
export const STOPS = Object.freeze(['auto', ...LEVELS.slice().reverse(), 'all']);

export function levelCode(value) {
  if (Number.isInteger(value) && value >= 1 && value <= 5) return 'N' + value;
  if (typeof value !== 'string') return '';
  const match = /^N?([1-5])\+?$/iu.exec(value.trim());
  return match ? 'N' + match[1] : '';
}

// This is the rail's school-grade grouping, not a claim that a JLPT exam
// prescribes a Kanken syllabus. Keep the actual grade names on the Wall.
const GRADES = Object.freeze({
  N5: ['10級', '9級'], N4: ['8級', '7級'], N3: ['6級', '5級'],
  N2: ['4級', '3級'], N1: ['準2級', '2級'],
});
export function gradesFor(level) {
  return GRADES[levelCode(level)]?.slice() || [];
}

export function automaticLevel(goal, lexis) {
  const aim = levelCode(goal?.level);
  if (aim) return aim;
  return lexis?.sampled && !lexis.disagreement ? levelCode(lexis.edge) : '';
}

export function createLearningLevel(storage) {
  // A missing preference means Auto. An inaccessible store says nothing.
  function read() {
    if (!storage) return undefined;
    try { return storage.getItem(KEY) ?? null; }
    catch { return undefined; }
  }
  let observed = read();
  let mode = STOPS.includes(observed) ? observed : 'auto';
  let suggested = '', draft = '', lookup = null, deferred = false, revision = 0;
  // The last measured level may arrive while a finger owns the rail.
  // Settle the suggestion and stop together. A subscriber must never see
  // a released Auto stop carrying the previous learner evidence.
  let pendingSuggestion = null;
  function endPreview() {
    draft = '';
    if (pendingSuggestion !== null) suggested = pendingSuggestion;
    pendingSuggestion = null;
  }
  const readers = new Set();
  const resolve = stop => stop === 'auto' ? suggested : levelCode(stop);
  function adopt() {
    // A delayed event can describe an older write. Read the current stop
    // once, including on wake, and never write a notification back.
    const current = read();
    if (current === undefined || current === observed) return false;
    observed = current;
    const stop = current ?? 'auto';
    if (!STOPS.includes(stop) || mode === stop) return false;
    mode = stop;
    return true;
  }
  function snapshot() {
    const stop = draft || mode;
    return Object.freeze({ stop, level: resolve(stop), preview: !!draft, mode, value: resolve(mode) });
  }
  function send() {
    const state = snapshot(), turn = ++revision;
    for (const notify of readers) {
      if (turn !== revision) break; // a subscriber made a newer choice
      notify(state);
    }
    return state;
  }
  return Object.freeze({
    get value() { return resolve(mode); },
    get mode() { return mode; },
    get state() { return snapshot(); },
    ownsStorageEvent(event, goalKey = KEY) {
      return !!storage && (event.key === KEY || event.key === goalKey || event.key === null) &&
        (!event.storageArea || event.storageArea === storage);
    },
    refresh() {
      if (draft) { deferred = true; return false; }
      if (!adopt()) return false;
      send();
      return true;
    },
    // The kana river records frequency, not difficulty. Use the actual
    // dictionary as soon as the corridor has it, including on a cold start.
    get wordLookup() { return lookup; },
    setWordLookup(fn) {
      if (typeof fn !== 'function' || fn === lookup) return;
      lookup = fn;
      send();
    },
    subscribe(notify) {
      readers.add(notify);
      notify(snapshot());
      return () => readers.delete(notify);
    },
    suggest(goal, lexis) {
      const next = automaticLevel(goal, lexis);
      if (draft) { pendingSuggestion = next; return; }
      if (suggested === next) return;
      suggested = next;
      if (mode === 'auto') send();
    },
    preview(stop) {
      if (!STOPS.includes(stop) || draft === stop) return;
      draft = stop;
      send();
    },
    cancel() {
      if (!draft) return;
      endPreview();
      if (deferred) adopt();
      deferred = false;
      send();
    },
    choose(stop) {
      if (!STOPS.includes(stop)) return false;
      const changed = !!draft || stop !== mode;
      deferred = false;
      endPreview();
      mode = stop;
      // Even the already selected stop is an explicit choice when another
      // tab committed in the meantime. A failed save remains local until
      // the actual stored value changes or the learner retries the choice.
      const current = read();
      if (current !== undefined) observed = current;
      if (storage && current !== stop) {
        try { storage.setItem(KEY, stop); observed = stop; }
        catch { /* in memory for this visit */ }
      }
      if (changed) send();
      return true;
    },
  });
}

function deviceStorage() {
  try { return globalThis.window?.localStorage; } catch { return null; }
}
export const learningLevel = createLearningLevel(deviceStorage());

// Project first, then collapse editions. An N3 adaptation is an eligible
// story in its own right when its N1 original does not match the rail.
export function storiesForLevel(articles, level, classify, collapse) {
  const code = levelCode(level);
  return collapse(code ? articles.filter(a => levelCode(classify(a).step) === code) : articles);
}

export function atLevel(items, level, get = item => item.level) {
  const code = levelCode(level);
  return code ? items.filter(item => levelCode(get(item)) === code) : items;
}

export function levelPicker(tx, redraw, control = learningLevel) {
  const select = document.createElement('select');
  select.className = 'learning-level';
  select.setAttribute('aria-label', tx('学習レベル', 'Learning level'));
  for (const stop of STOPS) {
    const option = document.createElement('option');
    option.value = stop;
    option.textContent = stop === 'all' ? tx('全レベル', 'All levels')
      : stop === 'auto' ? tx('自動', 'Auto') + (control.mode === stop && control.value ? ' · ' + control.value : '')
        : stop;
    select.append(option);
  }
  select.value = control.mode;
  select.addEventListener('change', () => {
    const focused = document.activeElement === select;
    const index = focused ? [...document.querySelectorAll('select.learning-level')].indexOf(select) : -1;
    if (!control.choose(select.value)) return;
    redraw();
    if (index < 0 || select.isConnected) return;
    // A replaced select should retain its place in the keyboard sequence.
    // Never steal focus from a newly opened question or dialog.
    const restore = () => {
      if (document.activeElement && document.activeElement !== document.body &&
          document.activeElement !== select) return;
      const next = document.querySelectorAll('select.learning-level')[index];
      if (next && !next.closest('[hidden],[inert]')) next.focus({ preventScroll: true });
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(restore);
    else restore();
  });
  return select;
}
