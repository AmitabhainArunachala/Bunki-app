/** An article read in his pocket (package L1 of the speech lane, 2026-11-12). The plan: "An article plays through with
 * the screen locked. Done when: your iPhone, in your pocket, reads an article to the end." John: "when i hit play, the
 * only thing that should stop that is hitting the pause button itself."
 *
 * Three small pieces the voice layer (voice-layer.mjs) puts around the article reader, each with plain inputs:
 *  - gapSleep: the pause between two sentences. A hidden page's timers are slowed or stopped, so while the page is
 *    hidden there is no pause at all: the next sentence starts from the end of the one before. Shown, it is as before.
 *  - createPocketPlayer: the one audio element as the seam drives it, plus what the reader needs from it. A pause this
 *    app did not ask for (a call, another app's sound, the lock screen's own button, headphones taken out) is told, so
 *    the read is paused there and the bar and the lock screen say so; a resume the browser refuses is told the same way,
 *    and so is a next clip it will not let start (for the article's read only: refusalIsPause).
 *    While a read waits for its next clip on a hidden page, the element plays silence in a loop (hold), so the page is
 *    still playing sound when the clip comes; it lets go when the clip plays, when he pauses and when the read ends.
 *  - createReaderMediaSession: the lock screen. The article's title, "Bunki", the app's icon; play, pause, next and
 *    previous sentence; its state follows the read; cleared when the read ends or is stopped. Where the interface does
 *    not exist, nothing happens.
 *  - liveSource and openLive: a sentence of the private voice starts while its recording is still arriving.
 * Nothing here decides when a read ends: that stays the reader's (voice-layer.mjs) and the seam's (voice-seam.mjs). */

/** The pause between two sentences of a read, for the queue (`sleep(ms)`): a timer while the page is shown; none while
 * it is hidden; and a pause under way when the page is hidden ends then, so it never waits on a stopped timer. */
export function gapSleep(doc, view = doc.defaultView) {
  return (ms) => new Promise((resolve) => {
    if (doc.hidden || !(ms > 0)) { resolve(); return; }
    let timer = 0;
    const end = () => { view.clearTimeout(timer); doc.removeEventListener('visibilitychange', onHide); resolve(); };
    const onHide = () => { if (doc.hidden) end(); };
    doc.addEventListener('visibilitychange', onHide);
    timer = view.setTimeout(end, ms);
  });
}

/** The page's clock for a deadline in the path to the next sentence (the client's 20 s, the device store's 1.5 s):
 * `after(ms, run)` runs `run` once `ms` have passed by the wall clock and returns a cancel. A timer stands as before; and
 * because a hidden page's timers may be held (L1-2), the clock is also read at every tick of the element that is sounding
 * (`timeupdate`: a clip, or the silence a waiting read holds) and at every change of visibility, so a held timer cannot
 * leave a read waiting without end (fix round 1, the review's F2). */
export function pageTimer({ doc, ticks = null, view = doc.defaultView, now = () => Date.now() }) {
  return (ms, run) => {
    const until = now() + ms;
    let over = false;
    let timer = 0;
    const off = () => {
      over = true;
      view.clearTimeout(timer);
      ticks?.removeEventListener?.('timeupdate', check);
      doc.removeEventListener('visibilitychange', check);
    };
    const fire = () => { if (over) return; off(); run(); };
    function check() { if (!over && now() >= until) fire(); }
    ticks?.addEventListener?.('timeupdate', check);
    doc.addEventListener('visibilitychange', check);
    timer = view.setTimeout(fire, ms);
    return off;
  };
}

const LIVE_TYPE = 'audio/mpeg';
/** The media source this engine can feed an MP3 piece by piece, or null: iPhone Safari has only the managed one. */
export function liveSource(win) {
  for (const Source of [win.MediaSource, win.ManagedMediaSource]) {
    try { if (typeof Source === 'function' && Source.isTypeSupported(LIVE_TYPE)) return Source; } catch { /* not this one */ }
  }
  return null;
}
/** A recording that is still arriving, as a source for the audio element. Its stream ends cleanly only when the whole
 * recording is known to be good, so the element can reach 'ended' only then. A stream that breaks is told to onFail
 * as an interruption ('network-failed'), never as a bad clip. */
export function openLive(win, Source, stream, onFail) {
  const source = new Source(), url = win.URL.createObjectURL(source), reader = stream.getReader();
  let closed = false;
  const close = () => { if (closed) return; closed = true; reader.cancel().catch(() => {}); };
  const broken = error => {
    if (closed) return;
    close();
    onFail(error?.name === 'MediaError' ? error
      : Object.assign(new Error('network-failed'), {name: 'NetworkError', code: 'network-failed', interrupted: true}));
  };
  source.addEventListener('sourceopen', async () => {
    try {
      const buffer = source.addSourceBuffer(LIVE_TYPE);
      const settled = () => new Promise((resolve, reject) => {
        const done = event => {
          buffer.removeEventListener('updateend', done); buffer.removeEventListener('error', done);
          if (event.type === 'error') reject(Object.assign(new Error('audio-error'), {name: 'MediaError', mediaCode: 3}));
          else resolve();
        };
        buffer.addEventListener('updateend', done); buffer.addEventListener('error', done);
      });
      for (;;) {
        const {value, done} = await reader.read();
        if (closed) return;
        if (source.readyState !== 'open') throw new Error('source-closed');
        if (done) { source.endOfStream(); return; }
        const appended = settled();
        buffer.appendBuffer(value);
        await appended;
        if (closed) return;
      }
    } catch (error) { broken(error); }
  }, {once: true});
  return {url, close};
}

/** `player` is the speech team's player on `audio` (speech-player.mjs, unchanged); `silence()` gives the address of a
 * short silent clip. `refusalIsPause()` says whether the read now playing takes a clip the browser will not let sound
 * (a locked phone may refuse a new start) as a pause from outside, held at its sentence; otherwise that clip fails as
 * before. `heldPaused()` says whether his read is paused now: the element started by nobody in this app meanwhile (an
 * interruption that ends, a headset button) is paused again at once, so the sound never disagrees with the bar and the
 * lock screen (fix round 1). Returns { player, hold, letGo, holding, onOutsidePause }: `player` is what the seam drives. */
export function createPocketPlayer({ player, audio, silence, refusalIsPause = () => false, heldPaused = () => false }) {
  // what this app last asked of the element: a clip to play, silence to hold, or nothing sounding
  let intent = 'still';
  let serial = 0;
  let keeping = false;
  const listeners = new Set();
  const tell = () => { for (const listener of listeners) { try { listener(); } catch { /* a listener's own fault */ } } };
  const unkeep = () => { if (!keeping) return; keeping = false; try { audio.loop = false; } catch { /* nothing to undo */ } };
  // the browser tells a pause a moment after it happened: by then a pause this app asked for has changed the intent,
  // a clip that reached its end is ended, and a new clip has the element playing again
  audio?.addEventListener?.('pause', () => {
    if ((intent !== 'play' && intent !== 'keep') || !audio.paused || audio.ended) return;
    intent = 'still';
    unkeep();
    tell();
  });
  // a start this app did not ask for while his read is paused: his pause wins, and the element is paused again at once
  // (its own pause is then not told: nothing in this app asked it to play)
  audio?.addEventListener?.('play', () => {
    if (intent !== 'still' || audio.paused || !heldPaused()) return;
    try { audio.pause(); } catch { /* already still */ }
  });
  // WebKit can report ended on the last timeupdate without pausing or dispatching
  // the ended event the underlying player awaits. Release that clip through its
  // normal stop path, but let the queue advance only for this exact play.
  let endedOnTick = 0;
  audio?.addEventListener?.('timeupdate', () => {
    if (intent !== 'play' || audio.paused || !audio.ended || audio.error || audio.seeking) return;
    if (!Number.isFinite(audio.duration) || audio.duration <= 0 || audio.currentTime !== audio.duration) return;
    endedOnTick = serial;
    intent = 'still';
    player.stop();
  });
  return {
    player: {
      live: player.live === true,
      play(clip, rate) {
        unkeep();
        intent = 'play';
        const mine = ++serial;
        const pending = Promise.resolve(player.play(clip, rate)).catch((error) => {
          if (error?.name !== 'NotAllowedError' || serial !== mine || !refusalIsPause()) {
            // a clip that could not play: a browser leaves the element not paused after a source it cannot play; it is
            // made still, so it never reads as playing once the read has ended (fix round 1). Not told: this app did it.
            if (serial === mine) { intent = 'still'; try { audio?.pause(); } catch { /* already still */ } }
            throw error;
          }
          // told first, so the read is paused while this clip is still its own; the clip ends as stopped, and play says
          // its sentence again
          intent = 'still';
          tell();
          return 'stopped';
        });
        return pending.then((outcome) => {
          if (serial === mine && intent === 'play') intent = 'still';
          return outcome === 'stopped' && endedOnTick === mine ? 'ended' : outcome;
        });
      },
      pause() { intent = 'still'; unkeep(); player.pause?.(); },
      // as the speech team's resume, and a refusal is told: the read must not say "playing" with nothing to hear
      resume() {
        intent = 'play';
        const refused = () => { if (intent === 'play' && audio.paused) { intent = 'still'; tell(); } };
        try { Promise.resolve(audio.play()).catch(refused); } catch { refused(); }
      },
      stop() { intent = 'still'; unkeep(); player.stop?.(); },
      setRate(rate) { player.setRate?.(rate); },
    },
    /** A read waits for its next clip on a hidden page: the element plays silence in a loop until the clip comes. */
    hold() {
      if (keeping || !audio) return;
      keeping = true;
      intent = 'keep';
      const mine = ++serial;
      const refused = () => {
        if (serial !== mine || !keeping || intent !== 'keep') return;
        intent = 'still';
        unkeep();
        tell();
      };
      try {
        audio.loop = true;
        audio.src = silence();
        Promise.resolve(audio.play()).catch(refused);
      } catch {
        // The initial hold can run before the reader has bound its session.
        Promise.resolve().then(refused);
      }
    },
    /** The wait ended without a clip (paused, stopped, ended, shown again): the silence stops. A clip is never touched. */
    letGo() {
      if (!keeping) return;
      unkeep();
      intent = 'still';
      try { audio.pause(); } catch { /* already still */ }
    },
    holding: () => keeping,
    onOutsidePause(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}

const ACTIONS = ['play', 'pause', 'nexttrack', 'previoustrack'];
/** The lock screen's view of the article read. `show({ title, playing, actions })` while a read exists (playing or
 * paused): the metadata when the title changes, the four handlers once, the state every time. `clear()` when it ends. */
export function createReaderMediaSession({ navigator: nav, MediaMetadata: Metadata, artwork = [] } = {}) {
  const session = nav?.mediaSession;
  const works = !!session && typeof session.setActionHandler === 'function';
  let title = null;
  let armed = false;
  const handle = (action, run) => { try { session.setActionHandler(action, run); } catch { /* this browser does not take that action */ } };
  return {
    show({ title: next = '', playing = false, actions = {} } = {}) {
      if (!works) return;
      if (next !== title) {
        title = next;
        try { session.metadata = typeof Metadata === 'function' ? new Metadata({ title: next || 'Bunki', artist: 'Bunki', artwork }) : null; } catch { /* no metadata here */ }
      }
      if (!armed) {
        armed = true;
        for (const action of ACTIONS) handle(action, typeof actions[action] === 'function' ? () => actions[action]() : null);
      }
      try { session.playbackState = playing ? 'playing' : 'paused'; } catch { /* the state is the browser's own here */ }
    },
    clear() {
      if (!works || (!armed && title === null)) return;
      title = null;
      armed = false;
      try { session.metadata = null; } catch { /* nothing shown */ }
      for (const action of ACTIONS) handle(action, null);
      try { session.playbackState = 'none'; } catch { /* the state is the browser's own here */ }
    },
  };
}

/** Offer practice at an article break, after a word has been looked up more than once. This is a decision only: it
 * keeps a reading's observations in memory, returns new frozen values, and never records a failure, a grade, a card or
 * an enrollment. Help itself is immediate and always allowed; the optional offer exists only once the reading is over. */
const ARTICLE_BREAK_MAX_OFFERS = 1;
const ARTICLE_BREAK_OFFER_PREFIX = 'article-break-offer';

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim().length > 0;

/** A copy for values this module returns: caller arrays and objects are never frozen or changed in place. */
function copyPlain(value) {
  const seen = new WeakMap();
  const copy = (item) => {
    if (item === null || typeof item !== 'object') return item;
    if (seen.has(item)) return seen.get(item);
    if (Array.isArray(item)) {
      const out = [];
      seen.set(item, out);
      for (const child of item) out.push(copy(child));
      return out;
    }
    const out = {};
    seen.set(item, out);
    for (const key of Object.keys(item)) {
      Object.defineProperty(out, key, { value: copy(item[key]), enumerable: true, writable: true, configurable: true });
    }
    return out;
  };
  return copy(value);
}

function freezeDeep(value, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Object.keys(value)) freezeDeep(value[key], seen);
  return Object.freeze(value);
}

function articleBreakOfferId(articleId, word, sentenceId, sourceId) {
  return [
    ARTICLE_BREAK_OFFER_PREFIX,
    encodeURIComponent(articleId ?? ''),
    encodeURIComponent(word),
    encodeURIComponent(sentenceId),
    encodeURIComponent(sourceId),
  ].join(':');
}

function parseArticleBreakOfferId(value) {
  if (!isText(value)) return null;
  const parts = value.trim().split(':');
  if (parts.length !== 5 || parts[0] !== ARTICLE_BREAK_OFFER_PREFIX) return null;
  try {
    return {
      articleId: decodeURIComponent(parts[1]) || null,
      word: decodeURIComponent(parts[2]),
      sentenceId: decodeURIComponent(parts[3]),
      sourceId: decodeURIComponent(parts[4]),
    };
  } catch {
    return null;
  }
}

function isSkipEvent(item) {
  if (!isRecord(item)) return false;
  const name = typeof item.type === 'string' ? item.type : (typeof item.kind === 'string' ? item.kind : '');
  return name.includes('skip');
}

/** Supplied observations only count for this reading: another article or reading instance is dropped. */
function observationBelongs(observation, articleId, readingId) {
  if (observation.articleId !== undefined && observation.articleId !== null) {
    if (!isText(observation.articleId) || articleId === null || observation.articleId.trim() !== articleId) return false;
  }
  if (observation.readingId !== undefined && observation.readingId !== null) {
    if (!isText(observation.readingId)) return false;
    if (readingId !== null && observation.readingId.trim() !== readingId) return false;
  }
  return true;
}

/** The stable identity a dismissal is scoped to: the reading's own id when one was supplied, otherwise its evidence. */
function breakReadingKey({ articleId, readingId, reveals }) {
  if (readingId !== null) return `reading:${encodeURIComponent(readingId)}`;
  const words = reveals.map((entry) => {
    const identities = entry.observations.map((observation) => (observation.observationId !== null
      ? `id:${encodeURIComponent(observation.observationId)}`
      : `at:${observation.paragraphIndex}:${observation.at}`)).sort();
    return `${encodeURIComponent(entry.word)}:${identities.join(',')}`;
  }).sort();
  return `evidence:${encodeURIComponent(articleId ?? '')}:${words.join(';')}`;
}

function lastSkipFor(history, articleId, readingKey, readingId) {
  if (articleId === null || !Array.isArray(history)) return null;
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const item = history[index];
    if (!isSkipEvent(item)) continue;
    const id = isText(item.articleId) ? item.articleId.trim() : null;
    if (id !== articleId) continue;
    const key = isText(item.readingKey) ? item.readingKey.trim() : null;
    if (key !== null) {
      if (key === readingKey) return item;
      continue;
    }
    if (readingId !== null && isText(item.readingId) && item.readingId.trim() === readingId) return item;
  }
  return null;
}

/** The observations of one reading, rebuilt as plain mutable data so a pure function can return a fresh frozen copy. */
function revealsFrom(state, articleId = null, readingId = null) {
  const byWord = new Map();
  const add = (word, observation) => {
    let bucket = byWord.get(word);
    if (!bucket) {
      bucket = { word, observations: [], ids: new Set(), tuples: new Set() };
      byWord.set(word, bucket);
    }
    if (observation.observationId !== null) {
      if (bucket.ids.has(observation.observationId)) return;
      bucket.ids.add(observation.observationId);
    } else {
      const tuple = `${observation.paragraphIndex}\u0000${observation.at}`;
      if (bucket.tuples.has(tuple)) return;
      bucket.tuples.add(tuple);
    }
    bucket.observations.push(observation);
  };
  if (Array.isArray(state.reveals)) {
    for (const entry of state.reveals) {
      if (!isRecord(entry) || !isText(entry.word)) continue;
      const word = entry.word.trim();
      if (Array.isArray(entry.observations)) {
        for (const observation of entry.observations) {
          if (!isRecord(observation)) continue;
          if (!Number.isInteger(observation.paragraphIndex) || observation.paragraphIndex < 0) continue;
          if (!Number.isFinite(observation.at) || observation.at < 0) continue;
          if (!observationBelongs(observation, articleId, readingId)) continue;
          add(word, {
            paragraphIndex: observation.paragraphIndex,
            at: observation.at,
            observationId: isText(observation.observationId) ? observation.observationId.trim() : null,
          });
        }
      } else if (Number.isInteger(entry.count) && entry.count > 0) {
        for (let index = 0; index < entry.count; index += 1) {
          add(word, { paragraphIndex: index, at: index, observationId: `restored:${word}:${index}` });
        }
      }
    }
  } else if (isRecord(state.reveals)) {
    for (const word of Object.keys(state.reveals)) {
      const count = state.reveals[word];
      if (!isText(word) || !Number.isInteger(count) || count <= 0) continue;
      for (let index = 0; index < count; index += 1) {
        add(word.trim(), { paragraphIndex: index, at: index, observationId: `restored:${word.trim()}:${index}` });
      }
    }
  }
  if (byWord.size === 0 && isRecord(state.revealCounts)) {
    for (const word of Object.keys(state.revealCounts)) {
      const count = state.revealCounts[word];
      if (!isText(word) || !Number.isInteger(count) || count <= 0) continue;
      for (let index = 0; index < count; index += 1) {
        add(word.trim(), { paragraphIndex: index, at: index, observationId: `restored:${word.trim()}:${index}` });
      }
    }
  }
  return [...byWord.values()].map((bucket) => ({ word: bucket.word, observations: bucket.observations }));
}

function breakSnapshot(state) {
  const source = isRecord(state) ? state : {};
  const articleId = isText(source.articleId) ? source.articleId.trim() : null;
  const readingId = isText(source.readingId) ? source.readingId.trim() : null;
  const totalParagraphs = Number.isInteger(source.totalParagraphs) && source.totalParagraphs >= 0
    ? source.totalParagraphs
    : null;
  const readSentences = [];
  const readSentenceIds = [];
  if (Array.isArray(source.readSentences)) {
    for (const item of source.readSentences) {
      if (typeof item === 'string') readSentences.push(item);
      else if (isRecord(item) && typeof item.text === 'string') readSentences.push(item.text);
      if (!isRecord(item)) continue;
      const id = isText(item.id) ? item.id.trim() : (isText(item.sentenceId) ? item.sentenceId.trim() : null);
      if (id !== null && !readSentenceIds.includes(id)) readSentenceIds.push(id);
    }
  }
  if (Array.isArray(source.readSentenceIds)) {
    for (const id of source.readSentenceIds) {
      if (isText(id) && !readSentenceIds.includes(id.trim())) readSentenceIds.push(id.trim());
    }
  }
  const history = Array.isArray(source.history)
    ? copyPlain(source.history)
    : (Array.isArray(source.priorHistory) ? copyPlain(source.priorHistory) : []);
  const reveals = revealsFrom(source, articleId, readingId);
  const readingKey = breakReadingKey({ articleId, readingId, reveals });
  const remembered = lastSkipFor(history, articleId, readingKey, readingId);
  const dismissedInArticle = source.dismissedInArticle === true || remembered !== null;
  const dismissedAt = Number.isFinite(source.dismissedAt)
    ? source.dismissedAt
    : (remembered && Number.isFinite(remembered.at) ? remembered.at : null);
  const dismissedWord = isText(source.dismissedWord)
    ? source.dismissedWord.trim()
    : (remembered && isText(remembered.word) ? remembered.word.trim() : null);
  const skippedOfferId = isText(source.skippedOfferId)
    ? source.skippedOfferId.trim()
    : (remembered && isText(remembered.offerId) ? remembered.offerId.trim() : null);
  return {
    articleId,
    readingId,
    readingKey,
    totalParagraphs,
    readSentences,
    readSentenceIds,
    reveals,
    history,
    dismissedInArticle,
    dismissedAt,
    dismissedWord,
    skippedOfferId,
  };
}

function finalizeBreakState(snapshot) {
  const reveals = snapshot.reveals
    .filter((entry) => entry.observations.length > 0)
    .map((entry) => ({
      word: entry.word,
      count: entry.observations.length,
      observations: entry.observations.map((observation) => ({
        paragraphIndex: observation.paragraphIndex,
        at: observation.at,
        observationId: observation.observationId,
      })),
    }));
  const revealCounts = {};
  for (const entry of reveals) {
    Object.defineProperty(revealCounts, entry.word, {
      value: entry.count, enumerable: true, writable: true, configurable: true,
    });
  }
  return freezeDeep({
    articleId: snapshot.articleId,
    readingId: snapshot.readingId ?? null,
    totalParagraphs: snapshot.totalParagraphs,
    readSentences: snapshot.readSentences.slice(),
    readSentenceIds: snapshot.readSentenceIds.slice(),
    reveals,
    revealCounts,
    immediateHelpAllowed: true,
    dismissedInArticle: snapshot.dismissedInArticle === true,
    dismissedAt: snapshot.dismissedAt ?? null,
    dismissedWord: snapshot.dismissedWord ?? null,
    skippedOfferId: snapshot.skippedOfferId ?? null,
    maxOffersPerArticle: ARTICLE_BREAK_MAX_OFFERS,
    history: copyPlain(snapshot.history),
  });
}

function breakDecision(offer, reason) {
  return freezeDeep({
    offer: offer ? { ...offer } : null,
    reason,
    immediateHelpAllowed: true,
    maxOffersPerArticle: ARTICLE_BREAK_MAX_OFFERS,
  });
}

function freshSentenceFor(candidate, word, snapshot) {
  if (!isRecord(candidate)) return null;
  const candidateWord = isText(candidate.word) ? candidate.word.trim() : null;
  if (candidateWord !== word) return null;
  const sentenceId = isText(candidate.id)
    ? candidate.id.trim()
    : (isText(candidate.sentenceId) ? candidate.sentenceId.trim() : null);
  if (sentenceId === null) return null;
  const text = typeof candidate.text === 'string' ? candidate.text : '';
  if (!text.trim() || !text.includes(word)) return null;
  const sourceId = isText(candidate.sourceId) ? candidate.sourceId.trim() : null;
  if (sourceId === null) return null;
  if (snapshot.articleId === null || sourceId === snapshot.articleId) return null;
  const textKey = text.trim();
  for (const read of snapshot.readSentences) {
    if (typeof read === 'string' && read.trim() === textKey) return null;
  }
  for (const readId of snapshot.readSentenceIds) {
    if (readId === sentenceId) return null;
  }
  return { sentenceId, text, sourceId };
}

/** A new reading's decision state. `readSentences` are the article's own sentences (already read); `priorHistory` is
 * only a record of earlier readings, so a skip in another article cannot carry over into this one. */
export function createArticleBreakState(input = {}) {
  const source = isRecord(input) ? input : {};
  const readSentences = Array.isArray(source.readSentences)
    ? source.readSentences
    : (typeof source.readSentences === 'string'
      ? [source.readSentences]
      : (isRecord(source.readSentences) && typeof source.readSentences.text === 'string'
        ? [source.readSentences]
        : (typeof source.articleText === 'string' ? [source.articleText] : [])));
  return finalizeBreakState(breakSnapshot({
    articleId: source.articleId,
    readingId: source.readingId,
    totalParagraphs: source.totalParagraphs,
    readSentences,
    readSentenceIds: source.readSentenceIds,
    history: Array.isArray(source.priorHistory)
      ? source.priorHistory
      : (Array.isArray(source.history) ? source.history : []),
  }));
}

/** One explicit look-up. A repeated observationId, or (without an id) the same word, paragraph and time, is the same
 * observation. Invalid observations leave the reading as it was. Help is never withheld. */
export function recordReaderReveal(state, observation) {
  const snapshot = breakSnapshot(state);
  if (!isRecord(observation)
    || !isText(observation.word)
    || !Number.isInteger(observation.paragraphIndex)
    || observation.paragraphIndex < 0
    || (snapshot.totalParagraphs !== null && observation.paragraphIndex >= snapshot.totalParagraphs)
    || !Number.isFinite(observation.at)
    || observation.at < 0) {
    return finalizeBreakState(snapshot);
  }
  if (!observationBelongs(observation, snapshot.articleId, snapshot.readingId)) {
    return finalizeBreakState(snapshot);
  }
  let observationId = null;
  if (observation.observationId !== undefined && observation.observationId !== null) {
    if (!isText(observation.observationId)) return finalizeBreakState(snapshot);
    observationId = observation.observationId.trim();
  }
  const word = observation.word.trim();
  const entry = snapshot.reveals.find((item) => item.word === word);
  if (observationId !== null) {
    for (const item of snapshot.reveals) {
      for (const known of item.observations) {
        if (known.observationId === observationId) return finalizeBreakState(snapshot);
      }
    }
    if (entry) {
      for (const known of entry.observations) {
        if (known.observationId === null
          && known.paragraphIndex === observation.paragraphIndex
          && known.at === observation.at) {
          return finalizeBreakState(snapshot);
        }
      }
    }
  } else if (entry) {
    for (const known of entry.observations) {
      if (known.paragraphIndex === observation.paragraphIndex
        && known.at === observation.at) {
        return finalizeBreakState(snapshot);
      }
    }
  }
  const observed = { paragraphIndex: observation.paragraphIndex, at: observation.at, observationId };
  if (entry) entry.observations.push(observed);
  else snapshot.reveals.push({ word, observations: [observed] });
  return finalizeBreakState(snapshot);
}

/** The optional practice offer at a genuine article end, or no offer and the plain reason. The offer is only in a
 * supplied fresh sentence that is not this article and not one already read; nothing is fabricated when none exists. */
export function evaluateArticleBreakOffer(state, options = {}) {
  const snapshot = breakSnapshot(state);
  const settings = isRecord(options) ? options : {};
  if (settings.atArticleEnd !== true) return breakDecision(null, 'not-at-article-end');
  if (snapshot.articleId === null) return breakDecision(null, 'unknown-article');
  if (snapshot.dismissedInArticle) return breakDecision(null, 'skipped-in-article');
  const hasParagraph = settings.paragraphIndex !== undefined && settings.paragraphIndex !== null;
  const hasUnread = settings.unreadParagraphsRemaining !== undefined && settings.unreadParagraphsRemaining !== null;
  const paragraphIndex = settings.paragraphIndex;
  const unread = settings.unreadParagraphsRemaining;
  if (hasUnread && !Number.isFinite(unread)) return breakDecision(null, 'position-contradicts-end');
  if (hasUnread && unread < 0) return breakDecision(null, 'position-contradicts-end');
  if (hasUnread && unread > 0) return breakDecision(null, 'unread-paragraphs-remaining');
  if (hasParagraph) {
    if (!Number.isInteger(paragraphIndex) || paragraphIndex < 0) {
      return breakDecision(null, 'position-contradicts-end');
    }
    if (snapshot.totalParagraphs !== null) {
      const lastParagraph = snapshot.totalParagraphs - 1;
      if (paragraphIndex > lastParagraph) return breakDecision(null, 'position-contradicts-end');
      if (paragraphIndex < lastParagraph) {
        return breakDecision(null, hasUnread ? 'position-contradicts-end' : 'unread-paragraphs-remaining');
      }
    }
  }
  const repeated = snapshot.reveals.filter((entry) => entry.observations.length >= 2);
  if (repeated.length === 0) return breakDecision(null, 'not-enough-reveals');
  const candidates = Array.isArray(settings.freshSentences) ? settings.freshSentences : [];
  for (const entry of repeated) {
    for (const candidate of candidates) {
      const fresh = freshSentenceFor(candidate, entry.word, snapshot);
      if (fresh === null) continue;
      return breakDecision({
        offerId: articleBreakOfferId(snapshot.articleId, entry.word, fresh.sentenceId, fresh.sourceId),
        word: entry.word,
        sentenceId: fresh.sentenceId,
        text: fresh.text,
        sourceId: fresh.sourceId,
        articleId: snapshot.articleId,
        optional: true,
        createsCard: false,
        createsGrade: false,
        maxOffersPerArticle: ARTICLE_BREAK_MAX_OFFERS,
      }, null);
    }
  }
  return breakDecision(null, 'no-fresh-sentence');
}

function skipEffect({ applied, stale, alreadySkipped }) {
  return {
    applied: applied === true,
    stale: stale === true,
    alreadySkipped: alreadySkipped === true,
    failureRecorded: false,
    cardCreated: false,
    gradeCreated: false,
    enrollmentCreated: false,
    banned: false,
    laterEligible: true,
    immediateHelpAllowed: true,
  };
}

function finishSkip(snapshot, effect) {
  const state = finalizeBreakState(snapshot);
  return freezeDeep({
    state,
    effect,
    history: state.history,
    dismissedInArticle: state.dismissedInArticle,
  });
}

/** "Not now": clear this reading's offer only. A skip must bind to an offer made in this reading and article; a skip
 * from another reading or article is stale and does nothing. No failure, grade, card, enrollment or later ban follows. */
export function skipArticleBreakOffer(state, input = {}) {
  const snapshot = breakSnapshot(state);
  const settings = isRecord(input) ? input : {};
  const offered = isRecord(settings.offer) ? settings.offer : null;
  const offerId = isText(settings.offerId)
    ? settings.offerId.trim()
    : (offered && isText(offered.offerId) ? offered.offerId.trim() : null);
  const word = isText(settings.word)
    ? settings.word.trim()
    : (offered && isText(offered.word) ? offered.word.trim() : null);
  const saidArticle = isText(settings.articleId)
    ? settings.articleId.trim()
    : (offered && isText(offered.articleId) ? offered.articleId.trim() : null);
  const statedReadingId = isText(settings.readingId)
    ? settings.readingId.trim()
    : (offered && isText(offered.readingId) ? offered.readingId.trim() : null);
  const parsed = offerId === null ? null : parseArticleBreakOfferId(offerId);
  let stale = parsed === null || parsed.articleId === null
    || !isText(parsed.word) || !isText(parsed.sentenceId) || !isText(parsed.sourceId);
  if (snapshot.articleId !== null) {
    if (saidArticle !== null && saidArticle !== snapshot.articleId) stale = true;
    if (parsed !== null && parsed.articleId !== snapshot.articleId) stale = true;
  } else if (parsed !== null && parsed.articleId !== null) {
    // an offer made in an identified article cannot belong to this anonymous reading
    stale = true;
  }
  if (!stale && parsed !== null) {
    if (saidArticle !== null && parsed.articleId !== saidArticle) stale = true;
    if (word !== null && parsed.word !== word) stale = true;
    if (parsed.articleId === snapshot.articleId && parsed.sourceId === snapshot.articleId) stale = true;
    const genuine = snapshot.reveals.some((entry) => entry.word === parsed.word
      && entry.observations.length >= 2);
    if (!genuine) stale = true;
  }
  if (statedReadingId !== null && snapshot.readingId !== null && statedReadingId !== snapshot.readingId) {
    stale = true;
  }
  if (stale) return finishSkip(snapshot, skipEffect({ applied: false, stale: true, alreadySkipped: false }));
  if (snapshot.dismissedInArticle) {
    return finishSkip(snapshot, skipEffect({ applied: false, stale: false, alreadySkipped: true }));
  }
  if (snapshot.readingId === null && statedReadingId !== null) snapshot.readingId = statedReadingId;
  snapshot.dismissedInArticle = true;
  snapshot.dismissedWord = word ?? parsed.word;
  snapshot.dismissedAt = Number.isFinite(settings.at) ? settings.at : null;
  snapshot.skippedOfferId = offerId;
  snapshot.history.push({
    type: 'article-break-offer-skipped',
    articleId: snapshot.articleId,
    word: snapshot.dismissedWord,
    offerId,
    at: snapshot.dismissedAt,
    readingId: snapshot.readingId,
    readingKey: breakReadingKey(snapshot),
  });
  return finishSkip(snapshot, skipEffect({ applied: true, stale: false, alreadySkipped: false }));
}
