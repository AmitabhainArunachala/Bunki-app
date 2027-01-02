/**
 * A film inside the app, line by line: YouTube's own player in its own frame, asked by messages. No script of YouTube runs
 * in our page, nothing lies over the frame, and nothing sounds before somebody has pressed.
 *
 * It knows no words, no subtitles and no record. Times are milliseconds of the film. Whoever opens a film makes one player
 * and closes it again; a second one closes the first.
 *
 *   const film = filmOf(pasted);
 *   const player = createFilmPlayer({ seat, film, onClock, onState, onProblem, beforeSound: () => voice.stop() });
 *   await player.line(12_300, 15_900, { floorMs: 12_200, ceilMs: 16_000 });   // 'done' | 'interrupted'
 */

const YOUTUBE = 'https://www.youtube.com';
const FILM_ID = /^[\w-]{11}$/u;
// Eleven letters as well, and no film: a list, and whatever a channel is sending just now.
const NO_FILM = new Set(['videoseries', 'live_stream']);

const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;
const LOADING = 3;
const CUED = 5;
const STATES = new Set([-1, ENDED, PLAYING, PAUSED, LOADING, CUED]);

const TICK = 100; // the second is told ten times a second
const STOP_LEAD = 18; // the pause is sent this much before the end: it takes a moment to get there
const HOLD = 500; // without a message the clock runs on no longer than this
const DEAF = 80; // what comes this soon after a jump was sent before it
const READY = 1_000;
const START = 1_500; // by then the film moves, or the learner has to press it
const SILENCE = 10_000;
const ASTRAY = 700; // it plays, but not where it was sent: send it again
const EARLY = 2_500; // ms of film: a jump may land a little before the wanted second …
const LATE = 600; // … and is first heard of a little after it
const BACK = 300; // the film's own clock goes back, or ahead of ours, by more than this: a jump
const AHEAD = 700;
const RECENT = 2_500; // so long a jump may still be our own
const SETTLE = 400; // an order is obeyed within this time
const LENGTHS_APART = 2_000;
const MUCH_SHORTER = 0.8; // no film shrinks like this by being told anew
const LONGEST = 360_000_000;
const SPEEDS = Object.freeze([0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);

/** Each says what is the matter and what the learner can do. */
const WORDS = Object.freeze({
  tap: [
    '映像がまだ動かないときは、映像を一度押してください。そのあとは、ここのボタンで動きます。',
    "If the film isn't moving yet, press it once. After that the buttons here work.",
  ],
  forbidden: [
    'この動画は、作った人の設定で、YouTubeでしか見られません。YouTubeで見るか、ほかの動画を選んでください。',
    "The film's maker lets it play only on YouTube. Watch it there, or choose another film.",
  ],
  gone: [
    'この動画は消されたか、非公開になっています。ほかの動画を選んでください。',
    'This film has been deleted or made private. Choose another film.',
  ],
  address: [
    'このリンクの動画が見つかりません。リンクをもう一度コピーして、開いてください。',
    'There is no film at this link. Copy the link once more and open it.',
  ],
  cannot: [
    'この動画は、ここではうまく再生できません。もう一度押すか、YouTubeで見てください。',
    "This film can't be played here. Press again, or watch it on YouTube.",
  ],
  unnamed: [
    'YouTubeがこのページを確かめられず、再生を断りました。ページを開き直すか、YouTubeで見てください。',
    "YouTube couldn't tell which page is asking and refused the film. Open the page again, or watch it on YouTube.",
  ],
  offline: [
    'インターネットにつながっていません。つながったら、もう一度押してください。',
    "There is no connection. When it's back, press again.",
  ],
  silent: [
    'YouTubeから返事がありません。もう一度押すか、YouTubeで見てください。',
    "YouTube isn't answering. Press again, or watch the film on YouTube.",
  ],
  other: [
    '今は広告か、ほかの動画が流れています。終わると、この動画に戻ります。戻らないときは、動画を開き直してください。',
    "An advertisement or another film is running. Yours comes when it's over. If it doesn't, open the film again.",
  ],
});
const REFUSALS = new Map([
  [2, 'address'],
  [5, 'cannot'],
  [100, 'gone'],
  [101, 'forbidden'],
  [150, 'forbidden'],
  [153, 'unnamed'],
]);
const WORTH_ANOTHER_PRESS = new Set(['cannot', 'offline', 'silent']);

const withoutSubdomain = (host) => host.replace(/^(?:www|m|music)\./u, '');

/** '75', '75s', '1h2m3s' → ms; anything else is the beginning of the film */
function timeIn(text) {
  const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s?)?$/iu.exec(text ?? '');
  if (!parts) return 0;
  const [hours, minutes, seconds] = parts.slice(1).map((part) => Number(part ?? 0));
  const ms = Math.round((hours * 3600 + minutes * 60 + seconds) * 1000);
  return ms <= LONGEST ? ms : 0;
}

/** the film a link leads to: { id, startMs, short }, or null */
export function filmOf(address) {
  if (typeof address !== 'string' || address.length > 2_000) return null;
  const typed = address.trim();
  if (!typed || /\s/u.test(typed)) return null;
  let url;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:/iu.test(typed) ? typed : `https://${typed}`);
  } catch {
    return null;
  }
  if (!['https:', 'http:'].includes(url.protocol)) return null;
  if (url.username || url.password || url.port) return null;

  const host = withoutSubdomain(url.hostname);
  const path = url.pathname.split('/').filter(Boolean);
  const asked = url.searchParams;
  let id = null;
  if (host === 'youtu.be' && path.length === 1) [id] = path;
  else if (host === 'youtube.com' && path.length === 1 && path[0] === 'watch')
    id = asked.getAll('v').length === 1 ? asked.get('v') : null;
  else if (host === 'youtube.com' && path.length === 2)
    id = ['shorts', 'live', 'embed', 'v'].includes(path[0]) ? path[1] : null;
  else if (host === 'youtube-nocookie.com' && path.length === 2)
    id = path[0] === 'embed' ? path[1] : null;
  if (!id || !FILM_ID.test(id) || NO_FILM.has(id)) return null;

  const time =
    asked.get('t') ?? asked.get('start') ?? /^#t=(.+)$/u.exec(url.hash)?.[1] ?? undefined;
  return { id, startMs: timeIn(time), short: path[0] === 'shorts' };
}

const number = (value, least, most) =>
  typeof value === 'number' && value >= least && value <= most ? value : null;
const words = (value) => (typeof value === 'string' ? value.slice(0, 300) : '');
const thing = (value) => (value && typeof value === 'object' ? value : {});

/** What a message of the frame says, each part checked. Whatever isn't as it should be counts as not said. */
function understood(data) {
  if (typeof data !== 'string' || data.length > 300_000) return null;
  let message;
  try {
    message = JSON.parse(data);
  } catch {
    return null;
  }
  const { event, info } = thing(message);
  if (typeof event !== 'string') return null;
  const told = thing(info);
  const about = thing(told.videoData);
  const deed = event === 'onStateChange' ? info : told.playerState;
  const rate = event === 'onPlaybackRateChange' ? info : told.playbackRate;
  const refusal = event === 'onError' ? (told.errorCode ?? info) : about.errorCode;
  const seconds = number(told.currentTime, 0, LONGEST / 1000);
  const length = number(told.duration, 0.001, LONGEST / 1000);
  const speeds = Array.isArray(told.availablePlaybackRates)
    ? told.availablePlaybackRates.slice(0, 20).filter((r) => number(r, 0.1, 16) !== null)
    : [];
  return {
    event,
    deed: STATES.has(deed) ? deed : null,
    ms: seconds === null ? null : seconds * 1000,
    length: length === null ? null : length * 1000,
    rate: number(rate, 0.1, 16),
    speeds: speeds.length ? speeds.sort((a, b) => a - b) : null,
    refusal: REFUSALS.get(Number(refusal)) ?? (event === 'onError' ? 'cannot' : null),
    id: words(about.video_id) || null,
    title: words(about.title),
    maker: words(about.author),
    live: typeof about.isLive === 'boolean' ? about.isLive : null,
  };
}

// The coarsest clock that could have reported this time, in film milliseconds.
const precision = (ms) => (ms % 1000 === 0 ? 1000 : ms % 250 === 0 ? 250 : ms % 10 === 0 ? 10 : 0);

// A rounded time names an interval. Keep the fraction already played within it.
function sample(ms, at, estimate = ms) {
  const step = precision(ms);
  return { ms: Math.max(ms, Math.min(ms + step, estimate)), at, least: ms, step };
}

const outside = (ms, point, tolerance) =>
  ms > point + tolerance || ms + precision(ms) < point - tolerance;

const laterByTimer = (then, ms) => {
  const timer = setTimeout(then, ms);
  return () => clearTimeout(timer);
};

let open = null; // two films never play at once

/**
 * @param seat      the element the film goes into; at least 200 × 200, nothing laid over it
 * @param film      what filmOf gave
 * @param own       YouTube's own subtitles from the start
 * @param onClock   (ms) ten times a second while the film runs, and after every jump
 * @param onState   'loading' | 'still' | 'waiting' (asked to run, not moving yet) | 'playing' | 'other' (an advertisement or
 *                  another film is in the frame) | 'ended' | 'failed'. It begins as 'loading', which isn't told.
 * @param onProblem ({ code, ja, en, address }). It is over when onState says 'playing' or 'still'.
 * @param beforeSound called before every start, so that the app's own voice falls silent first
 * @param clock     () → ms, never set back
 * @param later     (then, ms) → a function that takes it back
 */
export function createFilmPlayer({
  seat,
  film,
  startMs = film?.startMs ?? 0,
  title = '',
  lang = 'ja',
  own = false,
  bar = true, // false: YouTube's own setting for a frame without its bar; whoever takes it gives the room a line of its own
  onClock,
  onState,
  onProblem,
  beforeSound,
  clock = () => performance.now(),
  later = laterByTimer,
}) {
  open?.close();
  const page = seat.ownerDocument;
  const view = page.defaultView;
  const box = page.createElement('div');
  const size = { width: '100%', height: '100%', minWidth: '200px', minHeight: '200px' };
  Object.assign(box.style, size);

  let frame = null;
  let closed = false;
  let ready = false;
  let greeted = null; // when it first answered
  let started = false; // the film was told to play since it was loaded
  let broken = null;
  let stalls = 0;

  let want = false; // somebody pressed, and it is to run
  let line = null; // { start, end, left, gapMs, rate, done }
  let resting = false; // between two rounds of a line
  let aim = null; // a start or a jump that hasn't been seen to arrive: { ms, seek, at, from, last, begun, every, told, still }
  let landed = null; // the last one that has
  let place = Math.max(0, Number.isFinite(startMs) ? startMs : 0); // where the film waits without having been sent there
  let cued = 0; // the second the frame was loaded with
  let hush = null; // { at, tries, held }: a pause during a break must also stop the returning film

  let deed = -1; // what the film is doing, in YouTube's numbers ('state' is a study card's word in this app)
  let phase = 'loading';
  let ended = false;
  let moving = false;
  let mark = null; // last distinct report (least) and the position within its step (ms)
  let heard = -Infinity; // when it last told a second or a state
  let odd = null; // a possible second clock, compared with its own previous report
  let previous = null; // the preceding clock report, its time and playback state
  let shown = place;
  let told = Math.round(place);

  let rate = 1; // what the film runs at
  let rateAt = -Infinity;
  let rateSaid = null;
  let rateAgain = false;
  let chosen = 1; // what the learner set, outside a line with its own speed
  let speeds = SPEEDS;

  let length = null;
  let lengthSaid = null;
  let filmSaid = null;
  let live = false;
  let other = false;
  const about = { title: '', maker: '' };

  let isReady;
  const readyPromise = new Promise((done) => (isReady = done));

  const waits = new Map();
  const drop = (...names) => {
    for (const name of names) {
      waits.get(name)?.();
      waits.delete(name);
    }
  };
  const wait = (name, ms, then) => {
    drop(name);
    waits.set(
      name,
      later(() => {
        waits.delete(name);
        then();
      }, ms),
    );
  };

  // A fault in the caller's own code is reported, and the film goes on obeying.
  const tell = (callback, ...said) => {
    try {
      callback?.(...said);
    } catch (fault) {
      queueMicrotask(() => {
        throw fault;
      });
    }
  };
  const send = (message) =>
    frame?.contentWindow?.postMessage(
      JSON.stringify({ id: 'bunki', channel: 'widget', ...message }),
      YOUTUBE,
    );
  const command = (func, ...args) => send({ event: 'command', func, args });
  const offline = () => view.navigator?.onLine === false;

  const guess = (at) => mark.ms + (moving ? (at - mark.at) * rate : 0);
  const running = () => moving && !aim && !other && !odd;
  // A repeat within the clock step is still a report. Silence is not.
  const fresh = (at) => at - (aim?.from ?? Math.max(mark?.at ?? 0, previous?.at ?? 0)) <= 1_050;
  const stalled = (at) => !!line && deed === PLAYING && (!running() || !fresh(at));
  // A short line can be over before the film tells its first second. Then it counts from the moment it began to play.
  const reached = (at) => {
    if (!fresh(at)) return null;
    if (running()) return guess(at);
    return aim?.begun && !other ? aim.ms + (at - aim.from) * rate : null;
  };

  // A change of speed or state cannot make an old clock current.
  function advance(at) {
    if (running() && fresh(at)) mark = { ...mark, ms: guess(at), at };
  }

  function now() {
    if (running() && mark) {
      const at = guess(Math.min(clock(), mark.at + HOLD));
      shown = Math.max(shown, length && !live ? Math.min(at, length) : at);
    }
    return Math.round(shown);
  }

  function show() {
    if (closed) return;
    let next = ready ? 'still' : 'loading';
    if (broken) next = 'failed';
    // A duration estimate while cued can change several times before play.
    else if (other && (want || started || deed === PLAYING)) next = 'other';
    else if (want) next = running() ? 'playing' : 'waiting';
    else if (ended) next = 'ended';
    if (next !== phase) {
      phase = next;
      tell(onState, next);
    }
    if (closed) return;
    const ms = now();
    if (ms !== told) {
      told = ms;
      tell(onClock, ms);
    }
    if (!running()) drop('tick');
    else if (!waits.has('tick') && !closed) wait('tick', TICK, show);
  }

  function problem(code) {
    const [ja, en] = WORDS[code];
    const seconds = Math.floor(now() / 1000);
    const address = FILM_ID.test(film?.id)
      ? `${YOUTUBE}/watch?v=${film.id}&t=${seconds}s`
      : `${YOUTUBE}/`;
    tell(onProblem, { code, ja, en, address });
  }

  /* ---- the speed ---- */

  const nearest = (wanted) =>
    speeds.reduce((best, r) => (Math.abs(r - wanted) < Math.abs(best - wanted) ? r : best));

  function setRate(next) {
    if (next === rate) return;
    const at = clock();
    now();
    advance(at);
    rate = next;
    rateAt = at;
    rateAgain = false;
    if (ready) command('setPlaybackRate', rate);
    arm(at);
  }

  // Asked before the film began, a speed may be passed over. What it really runs at shows in two seconds it told.
  function checkRate(ms, at) {
    if (rateSaid === null || rateSaid === rate || at - rateAt < SETTLE) return;
    if (!moving || at - mark.at < 100) return;
    const seen = (ms - mark.ms) / (at - mark.at);
    if (Math.abs(seen - rate) < Math.abs(seen - rateSaid)) rateSaid = rate;
    else if (!rateAgain) {
      rateAgain = true;
      rateAt = at;
      command('setPlaybackRate', rate);
    } else {
      rate = rateSaid;
      if (!line?.rate) chosen = rate;
    }
  }

  /* ---- start and stop ---- */

  function finish(how) {
    const over = line;
    line = null;
    resting = false;
    drop('stop', 'rest');
    if (!over) return;
    if (!closed) setRate(chosen);
    over.done(how);
  }

  function rest() {
    now();
    want = false;
    aim = null;
    moving = false;
    drop('start', 'stall', 'stop', 'rest');
  }

  function quiet(held = false) {
    hush = { at: clock(), tries: 0, held };
    command('pauseVideo');
  }

  function go(ms, seek) {
    const old = now();
    drop('start', 'stall', 'stop', 'rest');
    want = true;
    resting = false;
    ended = false;
    hush = null;
    odd = null;
    moving = false;
    place = null;
    // A line can start inside the last 200 ms. Never seek back into its neighbour.
    const to = Math.max(0, length && !live && ms >= length ? length - 200 : ms);
    shown = to;
    aim = { ms: to, seek, at: null, from: null, last: null, begun: false, every: ASTRAY, old };
    if (broken && !WORTH_ANOTHER_PRESS.has(broken)) {
      const code = broken;
      place = to;
      rest();
      finish('interrupted');
      show();
      problem(code);
      return;
    }
    const reload = broken === 'cannot' || stalls > 1 || (!ready && !waits.has('ready'));
    broken = null;
    if (reload) load(to);
    else if (ready) start();
    show();
  }

  function start() {
    const mine = aim;
    tell(beforeSound);
    if (closed || aim !== mine) return;
    // While something else is in the frame, the film can't be sent anywhere: it goes when that is over.
    if (!other) {
      mine.at = mine.from = clock();
      // A late seek to zero would restart a short first line just as we stop it.
      if (mine.seek && !(deed === CUED && !started && !cued && !mine.ms))
        command('seekTo', mine.ms / 1000, true);
      wait('start', START, notMoving);
      wait('stall', SILENCE, noAnswer);
    }
    command('playVideo');
    started = true;
    if (other) problem('other');
  }

  function notMoving() {
    if (!want || !aim || aim.told || other || deed === PLAYING) return;
    aim.told = true;
    problem('tap');
  }

  function noAnswer() {
    if (!want || other) return;
    // During a line, PLAYING without new seconds may be a break. Keep waiting for the film.
    const gone = deed === LOADING || (!line && deed === PLAYING && clock() - heard >= SILENCE);
    if (!gone && !offline()) {
      wait('stall', SILENCE, noAnswer);
      return;
    }
    stalls += 1;
    fail(offline() ? 'offline' : 'silent');
  }

  function fail(code) {
    now();
    place = aim?.ms ?? shown;
    const sounded = want && started;
    rest();
    broken = code;
    if (sounded) quiet();
    finish('interrupted');
    show();
    problem(code);
  }

  // One watch per press. Reports and timers make the same decision. A throttled
  // timer may run late, so a new report must never postpone an earlier wakeup.
  function arm(at) {
    if (!line || resting) return;
    const here = reached(at);
    if (here === null) return;
    const due = at + ((line.end - here) / rate - STOP_LEAD);
    if (due > at) {
      if (waits.has('stop') && line.wake <= due) return;
      line.wake = due;
      wait('stop', due - at, () => arm(clock()));
      return;
    }
    drop('stop');
    shown = Math.max(shown, Math.min(line.end, here));
    aim = null;
    moving = false;
    line.left -= 1;
    quiet();
    if (line.left > 0) {
      resting = true;
      drop('stall');
      wait('rest', line.gapMs, () => go(line.start, true));
    } else {
      rest();
      finish('done');
    }
    show();
  }

  /* ---- what the film says ---- */

  // Somebody pressed inside the film. It runs from where it is; a place it was never sent to still counts.
  function pressedInside(at) {
    finish('interrupted');
    want = true;
    started = true;
    broken = null;
    hush = null;
    ended = false;
    mark = null;
    odd = null;
    moving = false;
    aim =
      place === null
        ? null
        : { ms: place, seek: true, at, from: at, last: null, begun: false, every: ASTRAY };
    place = null;
    wait('stall', SILENCE, noAnswer);
    tell(beforeSound);
  }

  // Told to pause, it runs on: say it again. After that it is taken as running.
  function insist(at) {
    if (hush.tries >= 3) {
      pressedInside(at);
      return;
    }
    hush = { at, tries: hush.tries + 1 };
    command('pauseVideo');
  }

  /** false when the message is only the echo of something that has been changed since */
  function deedSaid(next, at, ms) {
    // The state and clock can change in one message. Do not let the end of
    // another clip finish this line before its clock has been checked.
    if (next === ENDED && line && !resting) {
      const here = reached(at);
      if (
        here === null ||
        (ms !== null && outside(ms, here, BACK)) ||
        (length ?? line.end) - here > BACK
      ) {
        if (aim) aim.begun = false;
        else odd ??= { ms: ms ?? shown, at };
        return false;
      }
    }
    if (next === PAUSED && !aim && stalled(at)) hush = { at, tries: 0, held: true };
    const last = deed;
    deed = next;
    const ran = last === PLAYING || last === LOADING;
    const runs = next === PLAYING || next === LOADING;
    // During a break the frame can acknowledge Pause, then start the film on its own.
    if (hush && !ran && runs) {
      if (hush.held) {
        quiet();
        return false;
      }
      if (at - hush.at >= SETTLE) hush = null; // it stood, and was started by hand
    }
    if (next === PLAYING) {
      if (hush) return false;
      if (!want || resting) pressedInside(at);
      if (last !== PLAYING && aim && aim.at !== null && at - aim.at >= DEAF) {
        aim.from = at;
        aim.every = ASTRAY;
        if (last === LOADING) aim.begun = true;
      }
      // A switch straight back to PLAYING at the same instant isn't progress.
      if (last === LOADING && !aim && mark && !odd && at - mark.at >= DEAF) {
        mark = { ...mark, at };
        moving = true;
      }
      return true;
    }
    advance(at);
    moving = false;
    if (aim) aim.begun = false;
    if (next === LOADING) {
      if (want && !resting && !waits.has('stall')) wait('stall', SILENCE, noAnswer);
      return true;
    }
    if (!hush?.held) hush = null;
    if (next === PAUSED && want && !aim && !resting) {
      rest();
      finish('interrupted');
    }
    if (next === ENDED && !resting) {
      const arrived = !aim;
      if (arrived || (aim.at !== null && at - aim.at > SETTLE)) {
        const end = line?.end;
        const heardOut = arrived && mark && end - guess(at) < RECENT;
        rest();
        ended = true;
        place = null;
        finish(heardOut ? 'done' : 'interrupted');
      }
    }
    return true;
  }

  // A clock that ignored a seek can run through the requested second.
  // That is not an arrival. Wait for a jump or a new load.
  const continues = (sample, ms, at) =>
    sample && Math.abs(ms - sample.ms - (at - sample.at) * rate) < 100;

  // The film can't be further from where it was sent than the time it has run since.
  const fits = (jump, ms, at) =>
    !(line && jump === aim && !jump.begun && continues(jump.stray, ms, at)) &&
    ms >= jump.ms - (line && jump.seek ? Math.max(120, precision(ms)) : EARLY) &&
    ms <= jump.ms + (at - jump.from) * rate + LATE * Math.max(1, rate);

  // Sent back a little way, it may still tell the second where it stood before: further than it can have come by now.
  const notYetThere = (ms, at) =>
    aim.old > aim.ms && ms >= aim.old - 60 && ms > aim.ms + (at - aim.from) * rate + 150;

  function arrive(ms, at) {
    if (aim.at === null || at - aim.at < DEAF) return;
    if (!fits(aim, ms, at) || notYetThere(ms, at)) {
      aim.stray = { ms, at };
      aim.begun = false;
      if (at - aim.at < aim.every) return;
      aim.every = Math.min(aim.every * 2, 5_000);
      aim.at = aim.from = at;
      aim.last = null;
      command('seekTo', aim.ms / 1000, true);
      return;
    }
    const moved = aim.begun || ms > aim.ms + 20 || (aim.last !== null && ms > aim.last + 5);
    aim.last = ms;
    if (!moved) return;
    landed = aim;
    aim = null;
    odd = null;
    broken = null;
    stalls = 0;
    mark = sample(ms, at, landed.begun ? landed.ms + (at - landed.from) * rate : ms);
    moving = true;
    drop('start');
  }

  function follow(ms, at) {
    if (deed !== PLAYING && deed !== LOADING) return; // an advertisement may count here
    if (!mark) {
      mark = sample(ms, at);
      moving = deed === PLAYING;
      if (Math.abs(ms - shown) > 1_000) shown = ms;
      return;
    }
    // If the film still advances, a late report cannot undo an end that
    // was already due. After a jump compare the new clock with itself.
    if (line && deed === PLAYING && !odd?.loading && !odd?.ad) {
      const projected = moving && fresh(at) && ms > mark.least && guess(at) >= line.end;
      const reported =
        odd &&
        ms >= line.end &&
        ms > odd.ms &&
        !outside(ms, odd.ms + (at - odd.at) * rate, precision(odd.ms) + 100);
      if (projected || reported) {
        odd = null;
        if (reported) mark = sample(ms, at);
        moving = true;
        return;
      }
    }
    if (line && odd?.tracking) {
      if (continues(odd, ms, at) || outside(ms, mark.ms, AHEAD)) {
        // The clip's identity ends with its clock, even if the returning
        // film now reports a different position.
        const ad =
          odd.ad && ms <= odd.ms + precision(odd.ms) + (at - odd.at) * Math.max(1, rate) + AHEAD;
        odd = { ms, at, tracking: true, ad };
        return;
      }
      odd = null;
      moving = deed === PLAYING;
      mark = sample(ms, at, mark.ms);
      return;
    }
    // Reports can catch up after standing still, but no further than the film could have played.
    const jumped =
      ms + precision(ms) < mark.least - BACK || ms > mark.ms + (at - mark.at) * rate + AHEAD;
    if (jumped && !(landed && at - landed.at < RECENT && fits(landed, ms, at))) {
      // Told once it may be an echo. A clock change alone, without a
      // seek loading, can be an unnamed ad. Keep the line open.
      if (!odd || ms < odd.ms - BACK || ms > odd.ms + (at - odd.at) * rate + AHEAD) {
        odd = { ms, at, loading: deed === LOADING };
        return;
      }
      // A clock starting at zero during a break belongs to the clip.
      // A jump while loading anywhere else is the learner's own seek.
      const fromZero = odd?.ms < 1_000 && odd.ms < mark.least - BACK;
      if (line && odd && (!odd.loading || fromZero)) {
        odd = { ms, at, tracking: true, ad: fromZero && !moving };
        moving = false;
        return;
      }
      finish('interrupted');
      shown = ms;
    }
    odd = null;
    if (!jumped && ms === mark.least) {
      if (previous?.deed === PLAYING && at - mark.at > mark.step / rate + 15) moving = false;
      return;
    }
    if (!jumped) checkRate(ms, at);
    // Once a rounded clock advances again its interval can confirm time
    // played during the gap. Never carry the estimate outside that interval.
    moving = deed === PLAYING;
    mark = sample(ms, at, jumped ? ms : guess(at));
  }

  function timeSaid(ms, at) {
    if (want && !resting) {
      if (previous?.deed === deed && previous.ms === ms && at - previous.at <= 10) return;
      if (aim && deed === PLAYING) arrive(ms, at);
      else if (!aim) follow(ms, at);
      if (running()) wait('stall', SILENCE, noAnswer);
      return;
    }
    if (want || place !== null || hush || deed === PLAYING) return;
    // It stands. Only a real jump may set the clock back.
    if (aim) {
      if (at - aim.at < DEAF) return;
      shown = Math.abs(ms - aim.ms) > EARLY ? ms : Math.max(shown, ms);
      aim = null;
    } else shown = Math.abs(ms - shown) > 1_000 ? ms : Math.max(shown, ms);
    mark = sample(ms, at);
  }

  // An advertisement, or another film chosen inside the frame: another name, or not the length the film had before anybody
  // pressed. Its seconds are not ours.
  const somethingElse = () =>
    (filmSaid !== null && filmSaid !== film.id) ||
    (!live &&
      length !== null &&
      lengthSaid !== null &&
      Math.abs(lengthSaid - length) > LENGTHS_APART);

  /** The film's own length, told anew. Nobody had pressed yet, or its seconds go on where they were: an advertisement counts
   * its own from nothing. Waiting a long time does not identify the film. */
  function ownLength(said, at) {
    if (length === null || Math.abs(lengthSaid - length) <= LENGTHS_APART) return false;
    if (filmSaid && filmSaid !== film.id) return false;
    // An advertisement's may come before the press, or in one message with the film's own second.
    if (!live && lengthSaid < length * MUCH_SHORTER) return false;
    if (!want && (!started || !other) && (deed === -1 || deed === CUED || deed === PAUSED))
      return true;
    if (!mark || aim || said.ms === null || at - mark.at > 5_000) return false;
    const due = mark.ms + (at - mark.at) * rate;
    // Early duration estimates can grow while the original clock advances.
    if (lengthSaid > length && said.ms >= mark.least && Math.abs(said.ms - due) < 100) return true;
    return due > 3_000 && Math.abs(said.ms - due) < 500;
  }

  function learn(said, at) {
    if (said.id) filmSaid = said.id;
    if (said.live !== null) live = said.live;
    if (said.speeds) speeds = said.speeds;
    if (said.length !== null) {
      lengthSaid = said.length;
      const first = length === null && !ready; // later it may be an advertisement's
      if (first || (length !== null && Math.abs(lengthSaid - length) <= LENGTHS_APART))
        length = lengthSaid;
    }
    if (lengthSaid !== null && ownLength(said, at)) length = lengthSaid;
    if (filmSaid === film.id) {
      about.title = said.title || about.title;
      about.maker = said.maker || about.maker;
    }
    if (said.rate !== null) {
      const changed = rateSaid !== null && said.rate !== rateSaid;
      rateSaid = said.rate;
      if (changed && rateSaid !== rate && at - rateAt > SETTLE) {
        advance(at);
        rate = chosen = rateSaid;
      }
    }
  }

  const listen = () => {
    for (const event of ['onStateChange', 'onError', 'onPlaybackRateChange', 'onAutoplayBlocked'])
      command('addEventListener', event);
  };

  function opened() {
    if (ready) return;
    ready = true;
    drop('ready', 'ping');
    if (WORTH_ANOTHER_PRESS.has(broken)) broken = null;
    listen();
    if (rate !== 1) command('setPlaybackRate', rate);
    isReady({ ...about, lengthMs: length === null ? null : Math.round(length) });
    if (want && aim) start();
  }

  function hear(message) {
    if (closed || !frame || !message.source) return;
    if (message.origin !== YOUTUBE || message.source !== frame.contentWindow) return;
    const said = understood(message.data);
    if (!said) return;
    now(); // what has been shown so far stays, whatever the message changes
    const at = clock();
    learn(said, at);
    if (greeted === null) {
      // YouTube's own script asks for its events as soon as it is answered, a refusal comes before 'ready'.
      greeted = at;
      listen();
    }
    // Should its 'ready' get lost, a film that has told its second for a while is ready too.
    const tells = said.event === 'infoDelivery' && said.ms !== null && at - greeted > READY;
    if (said.event === 'onReady' || tells) opened();
    if (closed) return;
    if (said.refusal) {
      drop('ready', 'ping');
      if (broken !== said.refusal) fail(said.refusal);
      return;
    }
    if (said.event === 'onAutoplayBlocked') notMoving();

    if (said.deed !== null || said.ms !== null) heard = at;
    const was = other;
    other = somethingElse();
    if (other) {
      moving = false;
      odd = null;
      otherSaid(said.deed ?? deed, at);
      drop('start', 'stall', 'stop');
    } else {
      if (was && want && !resting) backToTheFilm(at);
      const turned = said.deed ?? (creeps(said.ms, at) ? PLAYING : null);
      // Where it stands it may have told before it answers our pause, and not again.
      const since =
        turned === PAUSED && hush && (odd || previous?.at >= hush.at) ? previous.ms : null;
      const counts = turned === null || deedSaid(turned, at, said.ms);
      const ms = said.ms ?? since;
      if (counts && ms !== null && !closed) timeSaid(ms, at);
    }
    if (closed) return;
    if (said.ms !== null) previous = { ms: said.ms, at, deed };
    if (hush && deed === PLAYING && at - hush.at >= SETTLE) insist(at);
    arm(at);
    show();
  }

  // It said that it loads, never that it plays again, and its seconds go on: it plays.
  function creeps(ms, at) {
    if (deed !== LOADING || ms === null || previous === null) return false;
    const on = ms - previous.ms;
    return on > 50 && on < (at - previous.at) * rate + 100;
  }

  // Of whatever else is in the frame only this much counts: somebody started it, or stopped it.
  function otherSaid(next, at) {
    deed = next;
    if (next === PAUSED && !hush?.held) hush = null;
    if (next === PLAYING && !want && !hush) pressedInside(at);
    if (next === PAUSED && want && aim?.at !== null) {
      place = aim?.ms ?? shown;
      rest();
      finish('interrupted');
    }
  }

  function backToTheFilm(at) {
    if (aim && aim.at === null) {
      start();
      return;
    }
    aim ??= { ms: shown, seek: true, last: null, begun: false, every: ASTRAY };
    aim.at = aim.from = at;
    wait('start', START, notMoving);
    wait('stall', SILENCE, noAnswer);
  }

  /* ---- the frame ---- */

  function greet(tries = 0) {
    if (closed || ready || tries > 40) return;
    send({ event: 'listening' });
    wait('ping', 250, () => greet(tries + 1));
  }
  const loaded = () => greet();

  // A new frame each time: another address in the same one would put a step into the browser's way back.
  function load(ms) {
    drop(...waits.keys());
    frame?.removeEventListener('load', loaded);
    frame?.remove();
    ready = started = other = moving = false;
    deed = -1;
    greeted =
      length =
      lengthSaid =
      filmSaid =
      rateSaid =
      mark =
      odd =
      previous =
      hush =
      landed =
        null;
    cued = Math.floor(ms / 1000);
    const { origin } = view.location;
    const asked = new URLSearchParams({
      enablejsapi: '1',
      playsinline: '1',
      rel: '0',
      hl: lang === 'en' ? 'en' : 'ja',
      cc_load_policy: own ? '1' : '0',
      cc_lang_pref: 'ja',
    });
    if (!bar) asked.set('controls', '0');
    if (/^https?:/u.test(origin)) asked.set('origin', origin);
    if (cued) asked.set('start', String(cued));
    frame = page.createElement('iframe');
    Object.assign(frame.style, size, { display: 'block', border: '0' });
    frame.title = title || (lang === 'en' ? 'Film' : '動画');
    frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = `${YOUTUBE}/embed/${film.id}?${asked}`;
    frame.addEventListener('load', loaded);
    wait('ready', offline() ? 300 : SILENCE, () => fail(offline() ? 'offline' : 'silent'));
    box.append(frame);
  }

  view.addEventListener('message', hear);
  seat.append(box);
  if (FILM_ID.test(film?.id)) load(place);
  else wait('ready', 0, () => fail('address'));

  const player = {
    el: box,
    /** { title, maker, lengthMs } once the film answers; null if it was closed before */
    ready: readyPromise,

    /** on from where it stands; a running line is let go and the film runs on */
    play() {
      if (closed) return;
      if (want) {
        const between = resting;
        finish('interrupted');
        if (between) go(now(), false);
        show();
        return;
      }
      const atEnd = ended || (length && !live && now() >= length - 300);
      const waiting = place !== null && Math.abs(place - cued * 1000) >= 1;
      if (atEnd && place === null) go(0, true);
      else go(now(), waiting || (started && place !== null) || aim !== null);
    },

    pause() {
      if (closed) return;
      const held = stalled(clock());
      const pending = want ? aim : null;
      const sounds = started && (want || deed === PLAYING || deed === LOADING) && !hush;
      rest();
      // Sent there already, it will stand there. Never sent, or waiting for its first press, it only has the place.
      const sent = pending && pending.at !== null && deed !== -1 && deed !== CUED;
      if (sent) aim = { ms: pending.ms, still: true, at: pending.at };
      else if (pending) place = pending.ms;
      if (sounds) quiet(held);
      finish('interrupted');
      show();
    },

    toggle() {
      if (want) player.pause();
      else player.play();
    },

    /** it runs or is about to: what pause() would stop */
    playing: () => want,

    /** the second of the film, in ms. It stands while the film loads and never goes back by itself. */
    now,

    /** go there and run on */
    from(ms) {
      if (closed || !Number.isFinite(ms)) return;
      finish('interrupted');
      go(ms, true);
    },

    /**
     * Exactly this stretch, then the film stands at its end. floorMs and ceilMs: where the neighbour before ends and the one
     * after begins; the margins stop there. times may be Infinity.
     * @returns Promise<'done' | 'interrupted'>
     */
    line(fromMs, toMs, options = {}) {
      const { times = 1, gapMs = 500, before = 120, after = 180 } = options;
      const { floorMs = 0, ceilMs = Infinity } = options;
      if (!Number.isFinite(fromMs) || !Number.isFinite(toMs))
        throw new TypeError('A line needs its beginning and its end in milliseconds');
      if (closed) return Promise.resolve('interrupted');
      finish('interrupted');
      return new Promise((done) => {
        const speed = options.rate ? nearest(options.rate) : null;
        setRate(speed ?? chosen);
        line = {
          start: Math.min(fromMs, Math.max(fromMs - before, floorMs, 0)),
          end: Math.max(fromMs, toMs, Math.min(toMs + after, ceilMs)),
          left: Math.max(1, Math.floor(times) || 1),
          gapMs: Math.max(0, gapMs),
          rate: speed,
          done,
        };
        go(line.start, true);
      });
    },

    /** so many ms on or back; what runs runs on from there, what stands stands there */
    step(ms) {
      if (closed || !Number.isFinite(ms)) return;
      const most = length && !live ? length - 200 : Infinity;
      const to = Math.max(0, Math.min(now() + ms, most));
      finish('interrupted');
      if (want) {
        go(to, true);
        return;
      }
      shown = to;
      ended = false;
      // Any film that isn't paused would begin to play when sent somewhere. Then it only remembers the place.
      if (deed === PAUSED || hush) {
        place = null;
        aim = { ms: to, still: true, at: clock() };
        command('seekTo', to / 1000, true);
      } else place = to;
      show();
    },

    /** sets the nearest speed on offer and gives back the one that holds */
    speed(wanted) {
      if (closed || !Number.isFinite(wanted) || wanted <= 0) return chosen;
      chosen = nearest(wanted);
      if (line) line.rate = null;
      setRate(chosen);
      return chosen;
    },
    speeds: () => [...speeds],

    /** YouTube's own subtitles. It takes the wish only while it loads, so the film is loaded again at the same second. */
    own(on) {
      if (closed || on === undefined || Boolean(on) === own) return own;
      own = Boolean(on);
      const ran = want;
      const ms = now();
      finish('interrupted');
      rest();
      if (broken && !WORTH_ANOTHER_PRESS.has(broken)) return own;
      broken = null;
      ended = false;
      place = ms;
      load(ms);
      if (ran) go(ms, false);
      show();
      return own;
    },

    close() {
      if (closed) return;
      closed = true;
      if (open === player) open = null;
      rest();
      drop(...waits.keys());
      view.removeEventListener('message', hear);
      frame?.removeEventListener('load', loaded);
      box.remove();
      frame = null;
      finish('interrupted');
      isReady(null);
    },
  };
  open = player;
  return player;
}
