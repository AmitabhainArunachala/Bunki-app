/**
 * The one place where the app listens to a helper that brings a film's words. There may be none, one that can do only a
 * part, or one that goes away in the middle: the app goes on all the same. It asks nobody on the network, keeps nothing,
 * and doesn't know how the words were got.
 *
 *   const helper = createHelper({ frame: () => room.frame(), film: film.id, onHere, onLines, onNow });
 *   helper.want();                                   // once; words that are stored already needn't be asked for
 *   const { sound, still, why } = await helper.keep({ fromMs, toMs });
 *
 * Nothing here throws, and no promise is rejected or left open: a frame that was closed or led elsewhere ends every question
 * within a second.
 *
 * A helper speaks from two places, each by messages with { bunki: 'film', v: 1 }: inside the player's frame (the words, the
 * sound) and beside our own page (the kept copies). Everything it says is foreign and is checked here.
 */

const PLAYER = 'https://www.youtube.com';
const FILM_ID = /^[\w-]{11}$/u;
const LAST_MS = 360_000_000;
const LONGEST_KEPT = 40_000;
const MOST_CAPTIONS = 20_000;
const LETTERS = 500;
const GREETING = 400; // by then a helper beside the page has said that it is there
const ANSWER = 3_000;
const BEAT = 250; // while somebody waits for the frame, it is greeted this often …
const ALIVE = 700; // … and has to give a sign of life by then
const CAN = ['lines', 'now', 'keep'];

/** Why there is no sound, or no words. The app finds the words for the learner; anything else a helper says is 'unknown'. */
const WHY_KEPT = new Set([
  '',
  'not here', // no helper, or it went away
  'not kept', // copy: nothing is kept of this sentence
  'speed', // it wasn't heard at normal speed …
  'jumped', // … or not from its beginning to its end …
  'not heard', // … or not at all. These three are made up when the sentence next runs through.
  'locked', // protected, live, or not given by YouTube to everybody: hands off
  'long', // more than forty seconds
  'wrong', // no such seconds
  'other film', // another film was chosen inside the player
  'no sound', // this browser can't write it
  'not stored', // the sound is in the answer, but the helper couldn't keep it
  'closed',
]);
const WHY_NO_LINES = new Set([
  'live', // the list doesn't come: the lines come one by one while the film runs
  'calm', // asked for already today, or too many films in a row: only what the player shows by itself
  'none', // the film has no subtitles
  'other', // it has some, but no Japanese: see have
  'locked',
]);

// Every helper on a page hears the answers to all the others, so no number is used twice: one count for all of them, and it
// begins somewhere else in every copy of this file.
let lastNumber = Math.floor(Math.random() * 2 ** 32) * 2 ** 20;

const thing = (value) => (value && typeof value === 'object' ? value : {});
const time = (value) =>
  typeof value === 'number' && value >= 0 && value <= LAST_MS ? Math.round(value) : null;
const count = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : 0);
const short = (value, most) =>
  typeof value === 'string' ? value.slice(0, most).toWellFormed() : '';
const idOf = (film) => {
  const id = typeof film === 'string' ? film : film?.id;
  return typeof id === 'string' && FILM_ID.test(id) ? id : null;
};
const isBlob = (value, type, most) =>
  typeof Blob === 'function' &&
  value instanceof Blob &&
  type.test(value.type) &&
  value.size > 0 &&
  value.size <= most;

/** The sound and the still of an answer, each only if it is what it says. */
function keptIn(message) {
  const { sound, still, why } = message;
  return {
    sound: isBlob(sound, /^audio\/(?:mp4|webm|ogg)\b/u, 1_000_000) ? sound : null,
    still: isBlob(still, /^image\/(?:webp|jpeg|png)$/u, 100_000) ? still : null,
    why: WHY_KEPT.has(why) ? why : 'unknown',
  };
}

function captionsIn(list) {
  const captions = [];
  for (const raw of Array.isArray(list) ? list.slice(0, MOST_CAPTIONS) : []) {
    const { fromMs, toMs, text, words } = thing(raw);
    const from = time(fromMs);
    const to = time(toMs);
    const said = short(text, LETTERS);
    if (from === null || !said.trim()) continue;
    const caption = { fromMs: from, toMs: to !== null && to > from ? to : null, text: said };
    const places = new Set();
    const timed = (Array.isArray(words) ? words.slice(0, LETTERS) : [])
      .map((word) => ({ at: thing(word).at, ms: time(thing(word).ms) }))
      .filter(({ at, ms }) => {
        const word = Number.isSafeInteger(at) && said.charAt(at).trim();
        if (!word || ms === null || ms < from || places.has(at)) return false;
        places.add(at);
        return true;
      });
    if (timed.length) caption.words = timed;
    captions.push(caption);
  }
  return captions.sort((a, b) => a.fromMs - b.fromMs);
}

/** A fault in the caller's own code is reported like any other on the page, and the helper goes on listening. */
const report = (fault) => (globalThis.reportError ?? console.error)(fault);

const laterByTimer = (then, ms) => {
  const timer = setTimeout(then, ms);
  return () => clearTimeout(timer);
};

/**
 * @param page    the app's window
 * @param frame   the player's iframe, or a function that gives the one standing now (a player may load itself anew); null
 *                while no film is open: copy, count and forget work without one
 * @param film    the film's eleven signs, or an object with them as id
 * @param onHere  ({ can }) what the helper can do for this film, each time that changes: 'lines', 'now', 'keep'. An empty
 *                list: it was there and is gone.
 * @param onLines ({ captions: [{ fromMs, toMs, text, words?: [{ at, ms }] }], by: 'maker' | 'youtube', lang, at }), the form
 *                joinCaptions takes. No list: captions is empty and why says it ('live', 'calm', 'none', 'other', 'locked'); with 'other', have
 *                names the languages there are. After 'live' the list may still come.
 * @param onNow   ({ atMs, lines }) what stands on the screen from this second on; [] when it is gone
 * @param later   (then, ms) → a function that takes it back
 */
export function createHelper({
  page = globalThis.window,
  frame = null,
  film = null,
  onHere,
  onLines,
  onNow,
  later = laterByTimer,
} = {}) {
  const id = idOf(film);
  const origin = page.location.origin;
  const waiting = new Map(); // number → { done, stop, from: 'frame' | 'page', none }
  let closed = false;
  let beside = false; // the helper beside our page is there
  let can = []; // what the one in the frame can do
  let wanted = null; // { words, keep }
  let listed = false;
  let born = null; // which loading of the player we speak with

  const playerWindow = () => {
    try {
      return (typeof frame === 'function' ? frame() : frame)?.contentWindow ?? null;
    } catch {
      return null; // the room is just closing
    }
  };
  /** → whether it went out */
  const send = (to, message, where) => {
    try {
      to.postMessage({ bunki: 'film', v: 1, ...message }, where);
      return true;
    } catch {
      return false; // no such window, or one that is just going away
    }
  };
  const toFrame = (message) => send(playerWindow(), { film: id, ...message }, PLAYER);
  const toPage = (message) => send(page, { to: 'plug', ...message }, origin);

  const tell = (callback, said) => {
    try {
      callback?.(said);
    } catch (fault) {
      report(fault);
    }
  };

  let greeted;
  const greeting = new Promise((done) => (greeted = done));
  const stopGreeting = later(() => greeted(), GREETING);

  let signs = 0; // how often the frame has spoken
  const beats = new Set(); // the timers of the greetings
  const frameAwaited = () => [...waiting.values()].some((one) => one.from === 'frame');
  const rest = () => {
    for (const stop of beats) stop();
    beats.clear();
  };
  const beat = (then, ms) => {
    const stop = later(() => {
      beats.delete(stop);
      then();
    }, ms);
    beats.add(stop);
  };

  const answer = (n, from, value) => {
    const one = waiting.get(n);
    if (!one || one.from !== from) return;
    waiting.delete(n);
    one.stop();
    one.done(value);
    if (!frameAwaited()) rest();
  };
  /** Nobody is there any more: who waits is told so at once. */
  const letGo = (from, why) => {
    for (const [n, one] of [...waiting]) if (one.from === from) answer(n, from, one.none(why));
  };
  /** The frame is gone without a word. Should it have been only very busy, its next greeting brings it back. */
  const lost = () => {
    born = null;
    letGo('frame', 'not here');
    here([]);
  };
  function greetFrame() {
    if (!frameAwaited()) return;
    const before = signs;
    if (!toFrame({ say: 'hello' })) lost();
    else {
      beat(() => signs === before && lost(), ALIVE);
      beat(greetFrame, BEAT);
    }
  }
  const ask = (from, message, none, ms) =>
    new Promise((done) => {
      const n = (lastNumber += 1);
      const stop = later(() => answer(n, from, none('not here')), ms);
      waiting.set(n, { done, from, none, stop });
      const sent = (from === 'frame' ? toFrame : toPage)({ ...message, n });
      if (from === 'page') sent || answer(n, from, none('not here'));
      else if (!sent) lost();
      else if (!beats.size) greetFrame();
    });

  const noCopy = (why) => ({ sound: null, still: null, why });
  const noCount = (why) => ({ copies: 0, bytes: 0, why });
  async function askPage(message, none) {
    if (!beside && !closed) await greeting;
    return beside && !closed ? ask('page', message, none, ANSWER) : none('not here');
  }

  const sendWant = () =>
    wanted &&
    can.length &&
    toFrame({ say: 'want', words: wanted.words && !listed, keep: wanted.keep });

  function here(next) {
    const same = next.length === can.length && next.every((one) => can.includes(one));
    can = next;
    if (!same) tell(onHere, { can: [...can] });
  }

  function fromFrame(message) {
    if (message.film !== id) return;
    signs += 1;
    if (message.say === 'here') {
      const again = born !== null && born === message.born;
      // Another one: the player has loaded itself anew. What was being kept is lost, what was wanted still is.
      if (!again) letGo('frame', 'not heard');
      born = typeof message.born === 'number' ? message.born : 0;
      here(CAN.filter((one) => Array.isArray(message.can) && message.can.includes(one)));
      if (!closed && !again) sendWant();
    } else if (message.say === 'gone') {
      born = null;
      letGo('frame', 'not here');
      here([]);
    } else if (message.say === 'kept') answer(message.n, 'frame', keptIn(message));
    else if (message.say === 'lines' && wanted?.words && !listed) lines(message);
    else if (message.say === 'now' && wanted?.words && !listed) {
      const atMs = time(message.atMs);
      const said = (Array.isArray(message.lines) ? message.lines.slice(0, 8) : [])
        .map((line) => short(line, LETTERS).trim())
        .filter(Boolean);
      if (atMs !== null) tell(onNow, { atMs, lines: said });
    }
  }

  function lines(message) {
    const captions = captionsIn(message.captions);
    const by = ['maker', 'youtube'].includes(message.by) ? message.by : null;
    const at = Number.isFinite(message.at) ? message.at : null;
    if (captions.length && by) {
      listed = true;
      tell(onLines, { captions, by, lang: short(message.lang, 20), at });
    } else if (WHY_NO_LINES.has(message.why)) {
      const have = (Array.isArray(message.have) ? message.have.slice(0, 40) : [])
        .map((name) => short(name, 60))
        .filter(Boolean);
      tell(onLines, { captions: [], by: null, lang: null, at, why: message.why, have });
    }
  }

  function fromPage(message) {
    if (message.to !== 'app') return;
    if (message.say === 'here') {
      beside = true;
      greeted();
    } else if (message.say === 'gone') {
      beside = false;
      letGo('page', 'not here');
    } else if (message.say === 'copy') answer(message.n, 'page', keptIn(message));
    else if (message.say === 'count' || message.say === 'forget')
      answer(message.n, 'page', {
        copies: count(message.copies),
        bytes: count(message.bytes),
        why: message.why ? 'not here' : '',
      });
  }

  function hear(event) {
    const message = thing(event.data);
    if (closed || message.bunki !== 'film' || message.v !== 1 || !event.source) return;
    if (event.source === page && event.origin === origin) fromPage(message);
    else if (id && event.origin === PLAYER && event.source === playerWindow()) fromFrame(message);
  }

  page.addEventListener('message', hear);
  toPage({ say: 'hello' });
  if (id) toFrame({ say: 'hello' });

  return {
    /**
     * The words of this film, once, and the memory of its last minute so that sentences can be kept. Are the words stored
     * already, { words: false } asks for the memory alone.
     */
    want(wish) {
      if (closed) return;
      const { words = true, keep = true } = thing(wish);
      wanted = { words: words === true, keep: keep === true };
      sendWant();
    },
    /** Sound and still of exactly this sentence. While it is still being said, the answer waits for its end; the film never does. */
    keep(span) {
      const { fromMs, toMs } = thing(span);
      const from = time(fromMs);
      const to = time(toMs);
      if (closed || !can.includes('keep')) return Promise.resolve(noCopy('not here'));
      if (from === null || to === null || to <= from) return Promise.resolve(noCopy('wrong'));
      if (to - from > LONGEST_KEPT) return Promise.resolve(noCopy('long'));
      return ask('frame', { say: 'keep', fromMs: from, toMs: to }, noCopy, to - from + 10_000);
    },
    /** What is kept of a sentence of any film. */
    copy(span) {
      const { film: of = id, fromMs, toMs } = thing(span);
      const [which, from, to] = [idOf(of), time(fromMs), time(toMs)];
      if (!which || from === null || to === null) return Promise.resolve(noCopy('wrong'));
      return askPage({ say: 'copy', film: which, fromMs: from, toMs: to }, noCopy);
    },
    /** One sentence { film, fromMs, toMs }, one film { film }, or everything { all: true }. → what is left */
    forget(which) {
      const { film: of, fromMs, toMs, all } = thing(which);
      if (all === true) return askPage({ say: 'forget', all: true }, noCount);
      const name = idOf(of);
      const some = fromMs !== undefined || toMs !== undefined;
      const [from, to] = [time(fromMs), time(toMs)];
      if (!name || (some && (from === null || to === null)))
        return Promise.resolve(noCount('wrong'));
      const span = some ? { fromMs: from, toMs: to } : {};
      return askPage({ say: 'forget', film: name, ...span }, noCount);
    },
    /** → { copies, bytes, why } */
    count: () => askPage({ say: 'count' }, noCount),
    /** The film is closed. The helper empties its memory; what is kept stays kept. */
    close() {
      if (closed) return;
      if (can.length) toFrame({ say: 'close' });
      closed = true;
      stopGreeting();
      greeted();
      letGo('frame', 'closed');
      letGo('page', 'closed');
      page.removeEventListener('message', hear);
    },
  };
}
