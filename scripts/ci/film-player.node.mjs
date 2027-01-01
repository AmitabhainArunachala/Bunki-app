// A film inside the app, line by line. No browser and no YouTube: a stand-in for the frame that behaves like the one measured
// on 1 January 2027 (a second every 250 to 270 ms, 300 to 550 ms until it moves after a jump), and a clock moved by hand.
//
// Every promise is a function of the module. It is tried on the module as it is, and then on a copy with the line taken out
// that keeps the promise: there it has to fail.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { URL } from 'node:url';
import * as real from '../../prototypes/corridor/modules/rooms/films/film-player.mjs';

const source = readFileSync(
  new URL('../../prototypes/corridor/modules/rooms/films/film-player.mjs', import.meta.url),
  'utf8',
);
const YOUTUBE = 'https://www.youtube.com';
const FILM = Object.freeze({ id: 'abcDEF_-123', startMs: 0, short: false });

/* ---- a clock moved by hand, a page, and a film ---- */

function dice(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeTime(random) {
  let now = 1_000;
  let count = 0;
  const jobs = new Set();
  const at = (then, ms) => {
    const job = { due: now + Math.max(0, ms), count: (count += 1), then };
    jobs.add(job);
    return () => jobs.delete(job);
  };
  const ours = new Set();
  return {
    now: () => now,
    at,
    /** the module's own timers: a browser's come up to 4 ms late */
    later(then, ms) {
      const job = {};
      const undo = at(
        () => {
          ours.delete(job);
          then();
        },
        ms + random() * 4,
      );
      ours.add(job);
      return () => {
        ours.delete(job);
        undo();
      };
    },
    ours,
    /** the Mac slept: the clock has gone on and nothing has happened */
    sleep(ms) {
      now += ms;
    },
    async run(ms) {
      const until = now + ms;
      for (;;) {
        let next = null;
        for (const job of jobs)
          if (
            job.due <= until &&
            (!next || job.due < next.due || (job.due === next.due && job.count < next.count))
          )
            next = job;
        if (!next) break;
        jobs.delete(next);
        now = Math.max(now, next.due);
        next.then();
        await null;
        await null;
      }
      now = Math.max(now, until);
      await null;
      await null;
    },
  };
}

function makePage({ onLine = true } = {}) {
  const listeners = new Set();
  const watched = [];
  const view = {
    location: { origin: 'http://127.0.0.1:8080' },
    navigator: { onLine },
    addEventListener: (type, hear) => listeners.add(hear) && watched.push(type),
    removeEventListener: (type, hear) => listeners.delete(hear),
  };
  const page = { defaultView: view, frames: [], opens: () => {} };
  const element = (tag) => ({
    tag,
    ownerDocument: page,
    style: {},
    children: [],
    parent: null,
    on: [],
    addEventListener(type, hear) {
      this.on.push([type, hear]);
    },
    removeEventListener(type, hear) {
      this.on = this.on.filter((pair) => pair[0] !== type || pair[1] !== hear);
    },
    append(child) {
      child.parent = this;
      this.children.push(child);
      page.look(child);
    },
    remove() {
      if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
      this.parent = null;
      page.look(this);
    },
  });
  const inPage = (node) => node === page.seat || (node.parent !== null && inPage(node.parent));
  page.look = (node) => {
    for (const child of [node, ...node.children]) {
      if (child.tag !== 'iframe') continue;
      if (inPage(child) && !child.contentWindow) page.opens(child);
      if (!inPage(child) && child.contentWindow) {
        child.contentWindow.gone = true;
        child.contentWindow = null;
      }
    }
  };
  page.createElement = element;
  page.seat = element('div');
  return Object.assign(page, {
    view,
    listeners,
    watched,
    hear: (event) => [...listeners].forEach((listener) => listener(event)),
  });
}

/**
 * The film's side of the frame. `heard` is what came out of the loudspeaker: stretches of the film, in seconds.
 * stale: so long after a jump it still tells seconds from before. lost: share of its messages that never arrive. blocked: nothing starts before a finger has pressed the film.
 */
function makeFilm(time, page, frame, random, options) {
  const { lost = 0, length = 1_800, readyIn = 900, blocked = null, diff = true } = options;
  const lag = options.lag ?? (() => 300 + random() * 250);
  const asked = new URL(frame.src).searchParams;
  const window = { gone: false };
  const film = { window, asked, commands: [], heard: [], state: -1, rate: 1, allowed: !blocked };
  let pos = Number(asked.get('start') ?? 0);
  let since = 0;
  let loading = null;
  let advert = null;
  let listening = false;
  let answering = false;
  const events = new Set();
  const last = {};
  let inbox = 0;
  let outbox = 0;

  const position = () =>
    film.state === 1 && !advert ? pos + ((time.now() - since) / 1000) * film.rate : pos;
  const say = (event, info, sure = false) => {
    if (window.gone || (!sure && random() < lost)) return;
    outbox = Math.max(outbox, time.now() + 1 + random() * 11);
    if (options.step && info?.currentTime !== undefined)
      info.currentTime =
        (Math.floor((info.currentTime * 1_000) / options.step) * options.step) / 1_000;
    const data = JSON.stringify({ event, info, id: 'bunki', channel: 'widget' });
    const send = () => window.gone || page.hear({ origin: YOUTUBE, source: window, data });
    time.at(send, outbox - time.now());
    if (options.doubled && event === 'infoDelivery') {
      outbox += 5;
      time.at(send, outbox - time.now());
    }
  };
  const facts = () => ({
    currentTime: advert?.clock
      ? (time.now() - advert.since) / 1000
      : time.now() < film.staleTo
        ? film.was + (options.stale + time.now() - film.staleTo) / 10_000
        : position() + film.offset,
    duration: advert?.length ?? film.length ?? length,
    playerState: film.state,
    playbackRate: film.rate,
  });
  // Only what has changed since the last time, as YouTube does it.
  const deliver = () => {
    if (!answering) return;
    const info = {};
    for (const [key, value] of Object.entries(facts()))
      if (!diff || last[key] !== value) info[key] = last[key] = value;
    if (advert?.id || last.id !== undefined)
      info.videoData = { video_id: (last.id = advert?.id ?? FILM.id), title: 'x', author: 'y' };
    if (Object.keys(info).length) say('infoDelivery', info);
  };
  const turn = (state) => {
    if (state === film.state) return;
    pos = position();
    since = time.now();
    const open = film.heard.at(-1);
    if (open && open.to === null) open.to = pos;
    film.state = state;
    if (state === 1 && !advert) film.heard.push({ from: pos, to: null });
    if (events.has('onStateChange')) say('onStateChange', state);
    deliver();
  };
  const load = (then = 1) => {
    loading?.();
    turn(3);
    loading = time.at(() => {
      loading = null;
      turn(then);
    }, lag());
  };
  const play = (finger) => {
    if (finger) film.allowed = true;
    if (!film.allowed) {
      if (blocked === 'says') say('onAutoplayBlocked', null);
      if (blocked === 'loads') turn(3);
      return;
    }
    if (advert || film.state === 1 || (film.state === 3 && loading)) return;
    if (options.advert && !film.advertSeen) film.advert(options.advert);
    else load();
  };
  /** kind: what gives it away. quiet: state -1 and nothing else; clock: its own seconds; length, name */
  film.advert = ({ ms = 6_000, clock = false, length: long = null, id = null, state = -1 }) => {
    film.advertSeen = true;
    loading?.();
    loading = null;
    turn(3);
    advert = { since: time.now(), clock, length: long, id };
    film.state = state;
    if (events.has('onStateChange')) say('onStateChange', state);
    deliver();
    time.at(() => {
      advert = null;
      film.state = 3;
      deliver();
      load();
    }, ms);
  };
  film.seek = (seconds) => {
    pos = Math.min(seconds, length);
    since = time.now();
    const open = film.heard.at(-1);
    if (advert) return;
    if (!film.allowed && blocked === 'silently') pos = 0; // it forgets where it was sent
    if (film.state === 2) deliver();
    else if (film.state === 5) play(false);
    else if (film.allowed) {
      if (open && open.to === null) open.to = film.was;
      load();
    }
  };
  const obey = ({ event, func, args }) => {
    if (event === 'listening') {
      if (listening) return;
      listening = true;
      time.at(() => {
        answering = true;
        film.state = 5;
        const info = { ...facts(), availablePlaybackRates: [2, 0.25, 0.5, 0.75, 1, 1.25, 1.5] };
        info.videoData = {
          video_id: FILM.id,
          title: '橋の下の猫',
          author: 'ためし',
          isLive: false,
        };
        say('initialDelivery', info, true);
        say('onReady', null, true);
        if (options.error) say('onError', options.error, true);
      }, readyIn);
      return;
    }
    if (func === 'addEventListener') events.add(args[0]);
    if (func === 'playVideo') play(false);
    if (func === 'pauseVideo' && film.state !== 5) {
      loading?.();
      loading = null;
      turn(2);
    }
    if (func === 'seekTo') {
      film.was = position();
      if (options.stale) film.staleTo = time.now() + options.stale;
      film.seek(args[0]);
    }
    if (func === 'setPlaybackRate') {
      film.speed(args[0]);
      deliver();
    }
  };
  film.offset = 0;
  film.speed = (rate) => {
    pos = position();
    since = time.now();
    film.rate = rate;
  };
  window.postMessage = (data, target) => {
    assert.equal(target, YOUTUBE, 'the frame is spoken to by its own address only');
    const message = JSON.parse(data);
    if (message.event === 'command') film.commands.push({ at: time.now(), ...message });
    inbox = Math.max(inbox, time.now() + 1 + random() * 5);
    time.at(() => window.gone || obey(message), inbox - time.now());
  };
  /** the learner's finger on the film itself */
  film.press = () => (film.state === 1 ? turn(2) : play(true));
  film.scrub = (seconds) => {
    film.was = position();
    film.seek(seconds);
  };
  film.buffer = load;
  film.position = position;
  film.mute = (yes) => (answering = !yes);
  film.sent = (func) => film.commands.filter((c) => c.func === func);

  const beat = () => {
    if (window.gone) return;
    if (film.state === 1 && !advert && position() >= length) {
      pos = length;
      since = time.now();
      turn(0);
    }
    deliver();
    time.at(beat, options.report ?? 250 + random() * 20);
  };
  if (!options.dead) {
    time.at(() => frame.on.filter(([t]) => t === 'load').forEach(([, hear]) => hear()), 200);
    time.at(beat, 300);
  }
  return film;
}

function open(M, options = {}) {
  const { seed = 1, given = {}, ...film } = options;
  const random = dice(seed);
  const time = makeTime(random);
  const page = makePage(options);
  const w = { time, page, random, films: [], problems: [], states: [], clocks: [], befores: [] };
  page.opens = (frame) => {
    const made = makeFilm(time, page, frame, random, { ...film, ...w.next });
    frame.contentWindow = made.window;
    w.films.push(made);
  };
  w.make = (more = {}) =>
    M.createFilmPlayer({
      seat: page.seat,
      film: FILM,
      clock: time.now,
      later: (fn, ms) => time.later(fn, Math.max(options.timer ?? 0, ms)),
      onProblem: (p) => w.problems.push(p),
      onState: (s) => w.states.push(s),
      onClock: (ms) => w.clocks.push({ at: time.now(), ms }),
      beforeSound: () =>
        w.befores.push({ at: time.now(), starts: w.film.sent('playVideo').length }),
      ...given,
      ...more,
    });
  Object.defineProperty(w, 'film', { get: () => w.films.at(-1) });
  w.player = w.make();
  w.codes = () => w.problems.map((p) => p.code);
  return w;
}

/** how a promise stands, without waiting for it */
function follow(promise) {
  const seen = { how: null };
  promise.then((how) => (seen.how = how));
  return seen;
}

async function until(w, seen, most = 30_000) {
  for (let spent = 0; seen.how === null && spent < most; spent += 50) await w.time.run(50);
  assert.notEqual(seen.how, null, 'the line never ended');
  await w.time.run(400);
  return seen.how;
}

// Only the reports are rounded. Score the independent film clock after it has had
// time to run past an incorrect pause, including the end of any advertisement.
async function playModel({
  seed,
  step,
  report,
  doubled,
  timer,
  rate,
  interruption = 'none',
  line,
  changes,
}) {
  const random = dice(seed);
  const from = 20_000 + Math.floor(1_000 * random());
  const end = from + (line === 'short' ? 600 : 6_000);
  const w = open(real, {
    seed,
    step,
    report,
    doubled,
    timer,
    diff: false,
    length: line === 'last' ? end / 1_000 : 1_800,
  });
  await w.time.run(4_000);
  const seen = follow(w.player.line(from, end, { rate, floorMs: from, ceilMs: end }));
  const cut = from + (changes ? changes.at : (end - from) * (0.2 + random() * 0.45));
  if (changes || interruption !== 'none') {
    const limit = w.time.now() + 16_000;
    while (!seen.how && w.film.position() * 1_000 < cut && w.time.now() < limit)
      await w.time.run(25);
    assert.ok(w.film.position() * 1_000 >= cut && !seen.how, 'reached the break');
    if (interruption === 'buffer') w.film.buffer();
    else if (interruption !== 'none') {
      w.film.advert({ ms: 7_000, state: 1, clock: interruption === 'ad clock' });
      await w.time.run(6_000);
      if (!changes) assert.equal(seen.how, null, 'still waiting during the ad');
    }
    if (changes) {
      // A frame can apply the new rate to the time already played, or only
      // to what comes next. Neither clock correction moves the sound.
      const { speed, jump, stranger } = changes;
      if (speed === 'revised') w.film.offset = w.film.position() - from / 1_000;
      if (speed) w.film.speed(speed === 'revised' ? 2 : speed);
      await w.time.run(200);
      w.film.offset += jump;
      await w.time.run(300);
      w.film.offset += stranger;
    }
  }
  if (changes) {
    // Only the safety bound is observable when a report and the sound differ.
    const limit = end + 3_000;
    const deadline = w.time.now() + 20_000;
    while (w.film.state !== 2 && w.film.position() * 1_000 <= limit && w.time.now() < deadline)
      await w.time.run(100);
    await w.time.run(3_000);
    const position = w.film.position() * 1_000;
    assert.ok(
      w.film.state === 2 && position <= limit,
      `state ${w.film.state} at ${position}, end ${end}`,
    );
    w.player.close();
    return;
  }
  await until(w, seen, 25_000);
  const stopped = w.film.position();
  await w.time.run(3_000);
  const off = stopped * 1_000 - end;
  const seeks = w.film.sent('seekTo').length;
  const detail = `seed ${seed}: ${seen.how}, off ${Math.round(off)} ms, state ${w.film.state}, seeks ${seeks}`;
  assert.equal(seen.how, 'done', detail);
  assert.ok(w.film.state === 2 || (line === 'last' && w.film.state === 0), detail);
  assert.equal(w.film.position(), stopped, detail);
  assert.ok(off >= -60 && off <= Math.max(180, report, timer) * rate, detail);
  assert.ok(seeks <= 1, detail);
  w.player.close();
}

test('the film clock model keeps the last syllable after buffering at double speed (seed 37850)', () =>
  playModel({
    seed: 37850,
    step: 1_000,
    report: 50,
    doubled: true,
    timer: 0,
    rate: 2,
    interruption: 'buffer',
    line: 'last',
  }));

test('the film clock model keeps the fraction across a break between background reports (seed 767820)', () =>
  playModel({
    seed: 767820,
    step: 1_000,
    report: 1_000,
    doubled: true,
    timer: 1_000,
    rate: 1,
    interruption: 'ad clock',
    line: 'long',
  }));

test('the film clock model stops every line across delivery, speed and interruption combinations', async () => {
  let seed = 20270102;
  const failures = [];
  for (const step of [10, 250, 1_000])
    for (const report of [50, 250, 1_000])
      for (const doubled of [false, true])
        for (const timer of [0, 1_000])
          for (const rate of [0.5, 1, 1.5, 2])
            for (const interruption of ['none', 'film clock', 'ad clock', 'buffer'])
              for (const line of ['long', 'short', 'last']) {
                const scenario = {
                  seed: seed++,
                  step,
                  report,
                  doubled,
                  timer,
                  rate,
                  interruption,
                  line,
                };
                try {
                  await playModel(scenario);
                } catch (error) {
                  failures.push(`${JSON.stringify(scenario)} ${error.message.split('\n')[0]}`);
                }
              }
  assert.equal(failures.length, 0, failures.join('\n'));
});

test('the film clock model stands within three seconds after speed changes, jumps and lasting clock shifts', async () => {
  // Clock resolution, report interval, duplicate, minimum timer delay, time into line (ms).
  const deliveries = [
    [10, 250, false, 0, 2_000],
    [1_000, 50, true, 0, 2_000],
    [250, 1_000, false, 1_000, 2_000],
    [1_000, 1_000, false, 1_000, 2_000],
    [250, 1_000, false, 1_000, 4_600],
    [10, 250, false, 0, 2_000, 'ad clock'],
  ];
  const failures = [];
  for (let seed = 1; seed <= 20; seed++)
    for (const [rate, speed] of [
      [1, null],
      [2, null],
      [1, 2],
      [1, 'revised'],
      [1, 0.5],
      [2, 1],
    ])
      for (const jump of [0, -0.3, 0.3, 1.8])
        for (const stranger of [0, 30, -1.2])
          for (const [step, report, doubled, timer, at, interruption] of deliveries) {
            const scenario = {
              seed,
              rate,
              changes: { at, speed, jump, stranger },
              interruption,
              step,
              report,
              doubled,
              timer,
            };
            try {
              await playModel(scenario);
            } catch (error) {
              failures.push(`${JSON.stringify(scenario)} ${error.message.split('\n')[0]}`);
            }
          }
  assert.equal(failures.length, 0, failures.slice(0, 10).join('\n'));
});

/* ---- the promises ---- */

// A frame may report PLAYING throughout a break and omit times that have not changed.
async function heldClock(M, { at = 2_000, rate = 1, ...frame } = {}) {
  const w = open(M, frame);
  await w.time.run(3_000);
  const seen = follow(w.player.line(40_000, 45_000, { rate }));
  await w.time.run(at);
  const stood = w.film.position();
  w.film.advert({ ms: 12_000, state: 1, clock: false });
  return { w, seen, stood };
}

async function standsAtEnd(w, seen, end) {
  assert.equal(await until(w, seen), 'done');
  await w.time.run(2_000);
  assert.equal(w.film.state, 2, 'the film stays paused');
  const off = w.film.position() * 1_000 - end;
  assert.ok(off >= -60 && off <= 20, `stopped ${Math.round(off)} ms from the end`);
}

const frozen = {};
for (const [where, options] of [
  ['at the first second', { at: 350 }],
  ['in the middle', {}],
  ['in the last half second', { at: 5_400 }],
  ['at three-quarter speed', { rate: 0.75, seed: 4 }],
  ['at one and a half speed', { rate: 1.5 }],
  ['with the same time sent on every beat', { diff: false }],
  ['just before the end with every time sent', { at: 5_600, diff: false }],
]) {
  frozen[`a film clock standing ${where} keeps the line open`] = async (M) => {
    const { w, seen, stood } = await heldClock(M, options);
    await w.time.run(9_000);
    assert.equal(seen.how, null, `still at ${stood}`);
    assert.equal(w.film.sent('pauseVideo').length, 0);
    assert.ok(Math.abs(w.player.now() - stood * 1_000) < 40);
    await standsAtEnd(w, seen, 45_180);
  };
}

for (const [where, press] of [
  ['in the room', (w) => w.player.pause()],
  ['in the frame', (w) => w.film.press()],
]) {
  frozen[`during a still clock the learner presses pause ${where}`] = async (M) => {
    // A final PLAYING can be on its way when the learner presses Pause.
    for (const options of [{}, { diff: false, seed: 6 }]) {
      const { w, seen, stood } = await heldClock(M, options);
      await w.time.run(1_500);
      press(w);
      await w.time.run(15_000);
      assert.equal(seen.how, 'interrupted');
      assert.equal(w.film.state, 2);
      assert.equal(w.player.playing(), false);
      assert.ok(w.film.position() - stood < 0.04);
      await standsAtEnd(w, follow(w.player.line(46_000, 48_000)), 48_180);
    }
  };
}

for (const [action, from] of [
  ['the next line', 46_000],
  ['the same line again', 40_000],
]) {
  frozen[`during a still clock the learner presses ${action}`] = async (M) => {
    const { w, seen } = await heldClock(M);
    await w.time.run(1_500);
    const next = follow(w.player.line(from, from + 5_000));
    await w.time.run(8_000);
    assert.equal(seen.how, 'interrupted');
    assert.equal(next.how, null);
    await standsAtEnd(w, next, from + 5_180);
    assert.ok(Math.abs(w.film.heard.at(-1).from * 1_000 - from + 120) < 1);
  };
}

// During a slow delivery the film can advance even though its reports repeat an old time.
for (const [name, delay, buffering] of [
  ['jumps within the line', 1_800, false],
  ['jumps past the end', 4_000, false],
  ['buffers then reports PLAYING twice at the same time', 1_800, true],
]) {
  frozen[`a film clock stands then ${name}`] = async (M) => {
    const w = open(M);
    await w.time.run(3_000);
    const seen = follow(w.player.line(40_000, 45_000));
    await w.time.run(2_000);
    w.film.mute(true);
    const currentTime = w.film.position();
    const say = (playerState) =>
      w.page.hear({
        origin: YOUTUBE,
        source: w.film.window,
        data: JSON.stringify({ event: 'infoDelivery', info: { currentTime, playerState } }),
      });
    if (buffering) {
      say(3);
      await w.time.run(600);
    }
    say(1);
    await w.time.run(80);
    say(1);
    const stood = w.player.now();
    await w.time.run(delay - 80);
    assert.equal(seen.how, null);
    assert.equal(w.player.now(), stood);
    w.film.mute(false);
    if (delay < 4_000) await standsAtEnd(w, seen, 45_180);
    else {
      const back = w.film.position();
      await w.time.run(2_000);
      assert.equal(seen.how, 'done');
      assert.equal(w.film.state, 2);
      assert.ok(w.film.position() - back < 0.3, 'pause on the first report past the end');
    }
  };
}

const promises = {
  ...frozen,
  async 'a film clock that falls silent is not advanced by PLAYING alone'(M) {
    const w = open(M);
    await w.time.run(3_000);
    const seen = follow(w.player.line(40_000, 45_000));
    await w.time.run(2_000);
    w.film.mute(true);
    const stood = w.player.now();
    for (let i = 0; i < 16; i++) {
      await w.time.run(250);
      w.page.hear({
        origin: YOUTUBE,
        source: w.film.window,
        data: JSON.stringify({ event: 'onStateChange', info: 1 }),
      });
    }
    assert.equal(seen.how, null);
    assert.ok(w.player.now() - stood <= 500);
    w.player.speed(1.5);
    await w.time.run(100);
    assert.equal(seen.how, null, 'a speed change cannot make an old time current');
    w.film.mute(false);
    assert.equal(await until(w, seen), 'done');
    assert.equal(w.film.state, 2);
  },

  async 'a faster line behind the playhead starts before its end is watched'(M) {
    const w = open(M);
    w.player.from(105_700);
    await w.time.run(3_000);
    const seen = follow(
      w.player.line(104_694, 104_894, {
        rate: 2,
        floorMs: 104_644,
        ceilMs: 104_944,
      }),
    );
    assert.equal(seen.how, null);
    await standsAtEnd(w, seen, 104_944);
    assert.equal(w.film.heard.at(-1).from, 104.644);
  },

  async 'a line stops between 60 ms before and 20 ms after its end, at every speed'(M) {
    // The line can fit entirely between PLAYING and the first advancing time.
    const short = open(M, { seed: 4 });
    await short.time.run(3_000);
    await standsAtEnd(
      short,
      follow(
        short.player.line(40_000, 40_100, {
          floorMs: 40_000,
          ceilMs: 40_100,
          rate: 1.5,
        }),
      ),
      40_100,
    );
    const w = open(M, { seed: 7 });
    for (let i = 0; i < 200; i += 1) {
      const from = Math.round(2_000 + w.random() * 1_700_000);
      const to = from + Math.round(i % 4 ? 300 + w.random() * 5_500 : 120 + w.random() * 300);
      const rate = [undefined, 0.5, 0.75, 1.25, 1.5, 2][i % 6];
      const floorMs = from - Math.round(w.random() * 200);
      const ceilMs = to + Math.round(w.random() * 300);
      w.film?.heard.splice(0);
      const seen = follow(w.player.line(from, to, { rate, floorMs, ceilMs }));
      assert.equal(await until(w, seen), 'done');
      const end = Math.min(to + 180, ceilMs);
      const start = Math.max(from - 120, floorMs);
      const off = w.film.position() * 1000 - end;
      const which = `line ${i}, speed ${rate ?? 1}: stood ${Math.round(off)} ms from its end`;
      assert.ok(off >= -60 && off <= 20, which);
      assert.equal(w.film.state, 2, 'the film stands');
      assert.equal(w.film.heard.length, 1, 'one stretch of the film was heard');
      assert.ok(Math.abs(w.film.heard[0].from * 1000 - start) < 1, 'from its first sound');
      assert.ok(w.player.now() >= to - 60 && w.player.now() <= end + 20, 'the clock says so');
    }
    assert.deepEqual(w.codes(), []);
  },

  async 'the margins stop where a neighbour speaks'(M) {
    const w = open(M);
    const seen = follow(w.player.line(20_000, 22_000, { floorMs: 19_960, ceilMs: 22_030 }));
    await until(w, seen);
    const [{ from, to }] = w.film.heard;
    assert.ok(from >= 19.959 && to <= 22.05, `heard ${from} to ${to}`);
    const overlapping = follow(w.player.line(30_000, 31_000, { floorMs: 30_400, ceilMs: 30_700 }));
    await until(w, overlapping);
    const whole = w.film.heard.at(-1);
    assert.ok(whole.from <= 30 && whole.to >= 30.94, 'the line itself is never cut');
  },

  async 'messages that get lost don’t move the end'(M) {
    const w = open(M, { seed: 11, lost: 0.15 });
    for (let i = 0; i < 120; i += 1) {
      const from = Math.round(2_000 + w.random() * 1_700_000);
      const to = from + Math.round(1_800 + w.random() * 4_000);
      const rate = [1, 0.5, 1.5, 0.75][i % 4];
      const seen = follow(w.player.line(from, to, { rate }));
      assert.equal(await until(w, seen), 'done', `line ${i}`);
      const off = w.film.position() * 1000 - (to + 180);
      assert.ok(off >= -60 && off <= 20, `line ${i}: ${Math.round(off)} ms`);
    }
  },

  async 'ten presses in a second leave one line playing, the last'(M) {
    for (const same of [false, true])
      for (const between of [40, 100, 390, 610]) {
        const w = open(M, { seed: between });
        await w.time.run(3_000);
        const all = [];
        for (let i = 0; i < 10; i += 1) {
          const from = same ? 60_000 : 60_000 + i * 700;
          all.push(follow(w.player.line(from, from + 650)));
          await w.time.run(between);
        }
        await until(w, all.at(-1));
        assert.deepEqual(
          all.map((s) => s.how),
          [...Array(9).fill('interrupted'), 'done'],
          `${between} ms apart`,
        );
        const whole = w.film.heard.at(-1);
        const from = same ? 59.88 : 66.18;
        assert.ok(Math.abs(whole.from - from) < 0.01, 'the last one from its beginning');
        const end = (same ? 60_000 : 66_300) + 650 + 180;
        assert.ok(Math.abs(whole.to * 1000 - end + 20) <= 40, `to its end: ${whole.to * 1000}`);
        await w.time.run(5_000);
        assert.equal(w.film.state, 2);
      }
  },

  async 'whatever was pressed before, the last line is heard right'(M) {
    for (let seed = 1; seed <= 150; seed += 1) {
      const w = open(M, { seed, lost: seed % 3 ? 0 : 0.1 });
      const lines = [];
      const acts = [
        () => w.player.play(),
        () => w.player.pause(),
        () => w.player.toggle(),
        () => w.player.step((w.random() - 0.5) * 9_000),
        () => w.player.from(w.random() * 1_500_000),
        () => w.player.speed(0.5 + w.random() * 1.5),
        () => w.film.state > 0 && w.film.press(),
        () => w.film.state > 0 && w.film.state < 3 && w.film.scrub(w.random() * 1_500),
      ];
      const line = (from) => follow(w.player.line(from, from + 2_000, { times: 2, gapMs: 300 }));
      for (let i = 0; i < 14; i += 1) {
        const pick = Math.floor(w.random() * (acts.length + 3));
        if (acts[pick]) acts[pick]();
        else lines.push(line(w.random() * 1_500_000));
        await w.time.run(w.random() ** 3 * 2_500);
      }
      lines.push(line(700_000));
      assert.equal(await until(w, lines.at(-1)), 'done', `run ${seed}`);
      assert.ok(lines.slice(0, -1).every(({ how }) => how !== null));
      const off = w.film.position() * 1000 - 702_180;
      assert.ok(off >= -60 && off <= 20, `run ${seed}: ${Math.round(off)} ms`);
      assert.equal(w.film.state, 2);
      assert.equal(w.player.playing(), false);
      w.player.close();
      assert.equal(w.time.ours.size, 0);
    }
  },

  async 'nothing starts without a press'(M) {
    for (const startMs of [0, 75_000]) {
      const w = open(M, { given: { startMs, title: '猫' } });
      await w.time.run(20_000);
      w.player.step(5_000);
      w.player.speed(0.75);
      w.player.pause();
      w.player.step(-2_000);
      await w.time.run(5_000);
      w.player.own(true);
      await w.time.run(20_000);
      for (const film of w.films) {
        assert.deepEqual(film.heard, []);
        assert.equal(film.sent('playVideo').length, 0);
        assert.equal(film.sent('seekTo').length, 0, 'a jump would start a film that waits');
        assert.equal(film.asked.get('autoplay'), null);
      }
      assert.equal(w.befores.length, 0);
      assert.equal(w.player.now(), startMs + 3_000, 'the place is remembered');
      w.player.play();
      await w.time.run(1_500);
      assert.ok(w.film.heard[0].from * 1000 >= startMs + 2_000);
      w.player.pause();
      await w.time.run(1_000);
      w.film.heard.splice(0);
      w.player.step(-500);
      await w.time.run(3_000);
      assert.deepEqual(w.film.heard, [], 'a film that stands stays standing when it is moved');
    }
  },

  async 'a foreign window, a foreign address and broken messages change nothing'(M) {
    const w = open(M);
    const seen = follow(w.player.line(40_000, 44_000));
    await w.time.run(3_000);
    const before = [w.player.now(), w.states.length, w.film.commands.length];
    const good = { event: 'infoDelivery', info: { currentTime: 900, playerState: 2 } };
    const from = (data, more) => ({ origin: YOUTUBE, source: w.film.window, data, ...more });
    const foreign = [
      from(JSON.stringify(good), { source: {} }),
      from(JSON.stringify(good), { source: null }),
      from(JSON.stringify({ event: 'onError', info: 150 }), { source: {} }),
      ...['https://youtube.com', 'https://www.youtube.com.evil.example', 'null', ''].map((origin) =>
        from(JSON.stringify(good), { origin }),
      ),
    ];
    const broken = [
      undefined,
      null,
      7,
      good,
      '',
      '{',
      'null',
      '[]',
      '"x"',
      '{"event":7}',
      '{"event":"infoDelivery"}',
      '{"event":"infoDelivery","info":[1,2]}',
      '{"event":"onStateChange","info":"2"}',
      '{"event":"onStateChange","info":17}',
      '{"event":"infoDelivery","info":{"currentTime":"900","duration":-4,"playbackRate":0}}',
      '{"event":"infoDelivery","info":{"currentTime":1e999,"duration":null,"playbackRate":1e9}}',
      '{"event":"infoDelivery","info":{"currentTime":-3,"availablePlaybackRates":["a",null,-1]}}',
      '{"event":"infoDelivery","info":{"videoData":{"video_id":{},"title":["<img>"]}}}',
      JSON.stringify({ event: 'infoDelivery', info: { currentTime: 900, x: 'x'.repeat(400_000) } }),
    ].map((data) => from(data));
    for (const message of [...foreign, ...broken].flatMap((m) => [m, m])) {
      w.page.hear(message);
      assert.deepEqual([w.player.now(), w.states.length, w.film.commands.length], before);
    }
    assert.deepEqual(w.player.speeds(), [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2]);
    assert.deepEqual(w.codes(), []);
    assert.equal(await until(w, seen), 'done');
    const { title, maker, lengthMs } = await w.player.ready;
    assert.deepEqual([title, maker, lengthMs], ['橋の下の猫', 'ためし', 1_800_000]);
  },

  async 'texts from the frame are cut to a sane length'(M) {
    const w = open(M);
    await w.time.run(1_000);
    const info = { videoData: { video_id: FILM.id, title: '猫'.repeat(9_000), author: 'x' } };
    w.page.hear({
      origin: YOUTUBE,
      source: w.film.window,
      data: JSON.stringify({ event: 'initialDelivery', info }),
    });
    w.page.hear({ origin: YOUTUBE, source: w.film.window, data: '{"event":"onReady"}' });
    assert.ok((await w.player.ready).title.length <= 300);
  },

  async 'close leaves nothing behind, whatever it was doing'(M) {
    const moments = [0, 100, 250, 1_000, 1_300, 1_500, 2_600, 9_000, 9_200];
    for (const moment of moments)
      for (const act of ['line', 'from', 'none']) {
        const w = open(M, { seed: moment + 1, readyIn: 900 });
        const seen = act === 'line' ? follow(w.player.line(30_000, 33_000, { times: 3 })) : null;
        if (act === 'from') w.player.from(30_000);
        await w.time.run(moment);
        const { film } = w;
        const told = [w.states.length, w.clocks.length];
        w.player.close();
        await w.time.run(0);
        assert.equal(w.time.ours.size, 0, `no timer after ${moment} ms`);
        assert.equal(w.page.listeners.size, 0);
        assert.equal(w.page.seat.children.length, 0);
        assert.equal(film.window.gone, true, 'the frame is out of the page');
        if (seen) assert.equal(seen.how, 'interrupted');
        w.player.play();
        w.player.from(1_000);
        w.player.step(1_000);
        w.player.own(true);
        assert.equal(await w.player.line(1, 2), 'interrupted');
        await w.time.run(15_000);
        assert.equal(w.time.ours.size, 0);
        assert.deepEqual([w.states.length, w.clocks.length], told, 'nothing is told any more');
        assert.deepEqual(w.codes(), []);
        assert.equal(w.films.length, 1);
      }
  },

  async 'the clock never goes back by itself and stands while the film loads'(M) {
    const w = open(M, { seed: 5 });
    w.player.from(50_000);
    let last = -1;
    const look = async (ms) => {
      for (let spent = 0; spent < ms; spent += 17) {
        await w.time.run(17);
        assert.ok(w.player.now() >= last, `${w.player.now()} after ${last}`);
        last = w.player.now();
      }
    };
    await look(250);
    assert.equal(last, 50_000, 'it stands at the wanted second until the film moves');
    await look(4_000);
    const off = () => w.player.now() - w.film.position() * 1000;
    assert.ok(Math.abs(off()) < 40, `${off()} ms from the film`);
    // It loads in the middle.
    w.film.seek(w.film.position() - 0.1);
    await look(30);
    const stood = last;
    await look(200);
    assert.ok(last - stood <= 20, `went on ${last - stood} ms while the film was loading`);
    await look(3_000);
    w.player.speed(2);
    await look(3_000);
    w.player.speed(0.5);
    await look(3_000);
    assert.ok(Math.abs(off()) < 40);
    // Sent a little way while it runs, it may still tell a second from before.
    for (let i = 0; i < 80; i += 1) {
      const wanted = w.player.now() + (i % 2 ? 400 : -400);
      w.player.from(wanted);
      for (let spent = 0; spent < 290; spent += 5) {
        await w.time.run(5);
        assert.equal(w.player.now(), wanted, 'it stands where the film was sent');
      }
      await w.time.run(700 + w.random() * 300);
    }
    last = w.player.now();
    const many = w.clocks.length;
    await look(6_000);
    const told = w.clocks.slice(many);
    assert.ok(told.every((c, i) => !i || c.ms > told[i - 1].ms));
    const waits = told.map((c, i, all) => (i ? c.at - all[i - 1].at : 0));
    assert.ok(Math.max(...waits) <= 105, 'ten times a second');
  },

  async 'without a message the clock runs on for half a second at most'(M) {
    const w = open(M);
    w.player.from(10_000);
    await w.time.run(4_000);
    w.film.mute(true);
    await w.time.run(30);
    const before = w.player.now();
    await w.time.run(5_000);
    const ran = w.player.now() - before;
    assert.ok(ran > 200 && ran <= 501, `it ran on for ${ran} ms`);
    w.time.sleep(3_600_000);
    assert.ok(w.player.now() - before <= 501, 'nor after the Mac has slept');
  },

  async 'a line that has to load in the middle is still heard to its end'(M) {
    for (let seed = 1; seed < 60; seed += 1) {
      const w = open(M, { seed });
      const seen = follow(w.player.line(20_000, 24_000));
      const left = seed < 30 ? 0.05 + w.random() * 0.3 : 0.5 + w.random() * 3;
      await w.time.run(1_500);
      while (w.film.position() < 24.18 - left) await w.time.run(10);
      w.film.was = w.film.position();
      w.film.seek(w.film.position());
      assert.equal(await until(w, seen), 'done');
      const off = w.film.position() * 1000 - 24_180;
      assert.ok(off >= -60 && off <= 20, `${Math.round(off)} ms`);
    }
  },

  async 'a second that is told once and doesn’t fit is not believed'(M) {
    const w = open(M);
    const seen = follow(w.player.line(20_000, 24_000));
    await w.time.run(3_300);
    const data = JSON.stringify({ event: 'infoDelivery', info: { currentTime: 3.5 } });
    w.page.hear({ origin: YOUTUBE, source: w.film.window, data });
    assert.ok(w.player.now() > 21_000);
    assert.equal(await until(w, seen), 'done');
    const off = w.film.position() * 1000 - 24_180;
    assert.ok(off >= -60 && off <= 20, `${Math.round(off)} ms`);
  },

  async 'a press or a jump inside the film itself ends the line'(M) {
    for (const act of ['press', 'scrub', 'scrub back']) {
      const w = open(M);
      const seen = follow(w.player.line(20_000, 26_000));
      await w.time.run(3_500);
      if (act === 'press') w.film.press();
      if (act === 'scrub') w.film.scrub(300);
      if (act === 'scrub back') w.film.scrub(5);
      await w.time.run(1_500);
      assert.equal(seen.how, 'interrupted', act);
      await w.time.run(6_000);
      assert.equal(w.film.state, act === 'press' ? 2 : 1, 'what the learner did stays');
      assert.equal(w.player.playing(), act !== 'press');
      const off = w.player.now() - w.film.position() * 1000;
      assert.ok(Math.abs(off) < 60, `${act}: the clock is ${off} ms from the film`);
      if (act === 'press') {
        w.film.press();
        await w.time.run(12_000);
        assert.equal(w.film.state, 1, 'pressed on inside the film, it runs beyond the old end');
        assert.equal(w.player.playing(), true);
        assert.ok(w.befores.length >= 2, 'the app’s voice hears of it');
      }
    }
  },

  async 'on after a line, and out of a line: the film goes on'(M) {
    const w = open(M);
    const seen = follow(w.player.line(20_000, 22_000));
    await until(w, seen);
    w.player.play();
    await w.time.run(5_000);
    assert.equal(w.film.state, 1);
    assert.ok(Math.abs(w.film.heard.at(-1).from - 22.16) < 0.06, 'from where it stood');
    const cut = follow(w.player.line(40_000, 42_000));
    await w.time.run(1_500);
    w.player.play();
    await w.time.run(5_000);
    assert.equal(cut.how, 'interrupted');
    assert.ok(w.film.position() > 45, 'beyond the end of the line');
    w.player.toggle();
    await w.time.run(1_000);
    assert.equal(w.film.state, 2);
    const at = w.film.position();
    w.player.step(-5_000);
    await w.time.run(1_000);
    assert.equal(w.film.state, 2);
    assert.ok(Math.abs(w.film.position() - at + 5) < 0.05);
    assert.ok(Math.abs(w.player.now() - at * 1000 + 5_000) < 60);
    w.player.step(-400);
    await w.time.run(1_000);
    assert.ok(Math.abs(w.player.now() - at * 1000 + 5_400) < 60, 'a small step back stays');
    w.film.scrub(700);
    await w.time.run(1_000);
    assert.ok(Math.abs(w.player.now() - 700_000) < 1, 'moved by hand while it stands, it is there');
    w.player.from(900_000);
    await w.time.run(100);
    w.player.pause();
    await w.time.run(1_000);
    assert.equal(w.player.now(), 900_000, 'stopped on the way, it stands where it was sent');
    w.film.scrub(800);
    await w.time.run(1_000);
    assert.ok(Math.abs(w.player.now() - 800_000) < 1);
    w.player.toggle();
    await w.time.run(2_000);
    assert.equal(w.film.state, 1);
  },

  async 'a line as often as asked, with its own speed, and then the old speed again'(M) {
    const w = open(M);
    w.player.speed(1.25);
    const seen = follow(w.player.line(20_000, 21_500, { times: 3, gapMs: 700, rate: 0.5 }));
    while (w.film.state !== 1) await w.time.run(10);
    assert.equal(w.film.rate, 0.5, 'from its first sound');
    await until(w, seen, 60_000);
    assert.equal(seen.how, 'done');
    assert.equal(w.film.heard.length, 3);
    for (const { from, to } of w.film.heard)
      assert.ok(Math.abs(from - 19.88) < 0.01 && Math.abs(to - 21.66) < 0.05, `${from} to ${to}`);
    assert.equal(w.film.rate, 1.25);
    assert.equal(w.player.speed(), 1.25);
    assert.equal(w.player.speed(0.8), 0.75, 'the nearest speed on offer');
    const endless = follow(w.player.line(30_000, 31_000, { times: Infinity, gapMs: 0 }));
    await w.time.run(40_000);
    assert.equal(endless.how, null);
    w.player.pause();
    await w.time.run(5_000);
    assert.equal(endless.how, 'interrupted');
    assert.equal(w.film.state, 2);
    assert.equal(w.time.ours.size, 0, 'a film that stands needs no timer');
  },

  async 'the app’s voice is told before every start'(M) {
    const w = open(M);
    const seen = follow(w.player.line(20_000, 21_000, { times: 2 }));
    await until(w, seen);
    w.player.play();
    await w.time.run(2_000);
    w.player.from(90_000);
    await w.time.run(2_000);
    const starts = w.film.sent('playVideo');
    assert.equal(starts.length, 4);
    assert.deepEqual(
      w.befores.map((b) => b.starts),
      [0, 1, 2, 3],
      'each time before the film is told to play',
    );
    // The voice may stop the film from there.
    const stopping = open(M, { given: { beforeSound: () => stopping.player.pause() } });
    const never = follow(stopping.player.line(20_000, 21_000));
    await stopping.time.run(5_000);
    assert.equal(never.how, 'interrupted');
    assert.deepEqual(stopping.film.heard, []);
  },

  async 'a film that needs the learner’s finger says so, and then obeys'(M) {
    for (const blocked of ['silently', 'says', 'loads']) {
      const w = open(M, { blocked });
      await w.time.run(3_000);
      const seen = follow(w.player.line(20_000, 22_000));
      const pressed = w.time.now();
      while (!w.problems.length && w.time.now() - pressed < 5_000) await w.time.run(10);
      const after = w.time.now() - pressed;
      if (blocked === 'says') assert.ok(after < 100, 'at once where the browser says so');
      else assert.ok(after >= 1_490 && after < 1_530, `after ${after} ms`);
      await w.time.run(blocked === 'loads' ? 3_000 : 40_000);
      assert.deepEqual(w.codes(), ['tap'], 'once');
      assert.equal(seen.how, null, 'the line waits for the finger');
      w.film.press();
      assert.equal(await until(w, seen), 'done');
      assert.ok(Math.abs(w.film.heard.at(-1).from - 19.88) < 0.01, 'and is heard from its start');
      assert.ok(Math.abs(w.film.position() - 22.16) < 0.06);
      const next = follow(w.player.line(50_000, 51_000));
      assert.equal(await until(w, next), 'done');
      assert.deepEqual(w.codes(), ['tap']);
    }
    const w = open(M, { blocked: 'silently' });
    await w.time.run(3_000);
    w.player.from(20_000);
    await w.time.run(2_000);
    w.player.pause();
    await w.time.run(2_000);
    w.film.press();
    await w.time.run(4_000);
    assert.equal(w.film.state, 1, 'a start by hand after a pause isn’t taken back');
  },

  async 'every refusal has its words, a way on and the address at that second'(M) {
    const codes = { 2: 'address', 5: 'cannot', 100: 'gone', 101: 'forbidden', 150: 'forbidden' };
    for (const [error, code] of Object.entries({ ...codes, 153: 'unnamed', 999: 'cannot' })) {
      const w = open(M, { error: Number(error) });
      const seen = follow(w.player.line(75_400, 80_000));
      await w.time.run(15_000);
      assert.deepEqual(w.codes(), [code], `error ${error}, told once`);
      assert.equal(seen.how, 'interrupted');
      assert.equal(w.states.at(-1), 'failed');
      const [{ ja, en, address }] = w.problems;
      assert.match(ja, /[ぁ-ん].*。/u);
      assert.match(en, /^[A-Z].*\.$/u);
      assert.doesNotMatch(ja + en, /\b\d{1,3}\b|error|embed|iframe|API/iu);
      assert.equal(address, `${YOUTUBE}/watch?v=${FILM.id}&t=75s`);
      w.next = { error: null };
      const again = follow(w.player.line(1_000, 2_000));
      const how = await until(w, again);
      const worth = code === 'cannot';
      assert.equal(how, worth ? 'done' : 'interrupted');
      assert.deepEqual(w.codes(), worth ? [code] : [code, code], 'a press tries or says it again');
    }
    const nowhere = open(M, { given: { film: null } });
    await nowhere.time.run(10);
    assert.deepEqual(nowhere.codes(), ['address']);
    assert.equal(nowhere.films.length, 0);
  },

  async 'no answer and no connection are told, and the next press tries again'(M) {
    const w = open(M, { dead: true });
    const seen = follow(w.player.line(20_000, 21_000));
    await w.time.run(9_900);
    assert.deepEqual(w.codes(), []);
    await w.time.run(200);
    assert.deepEqual(w.codes(), ['silent']);
    assert.equal(seen.how, 'interrupted');
    w.next = { dead: false };
    const again = follow(w.player.line(20_000, 21_000));
    assert.equal(await until(w, again), 'done');
    assert.equal(w.films.length, 2);
    assert.equal(w.page.seat.children[0].children.length, 1, 'one frame, not two');

    const off = open(M, { dead: true, onLine: false });
    await off.time.run(1_000);
    assert.deepEqual(off.codes(), ['offline']);

    const lag = { ms: 300 };
    const cut = open(M, { lag: () => lag.ms });
    const late = follow(cut.player.line(20_000, 60_000));
    await cut.time.run(4_000);
    lag.ms = 1e9;
    cut.film.seek(cut.film.position());
    cut.page.view.navigator.onLine = false;
    await cut.time.run(10_500);
    assert.deepEqual(cut.codes(), ['offline']);
    assert.equal(late.how, 'interrupted');
    lag.ms = 300;
    cut.page.view.navigator.onLine = true;
    await cut.time.run(20_000);
    assert.equal(cut.film.state, 2, 'it doesn’t begin by itself when the connection is back');
    const back = follow(cut.player.line(20_000, 21_000));
    assert.equal(await until(cut, back), 'done');
  },

  async 'an advertisement’s seconds are not the film’s'(M) {
    const kinds = {
      'without a word': {},
      'with its own name': { state: 1, clock: true, id: 'adadadadada' },
      'with its own length': { state: 1, clock: true, length: 15 },
      'longer than the film': { state: 1, clock: true, length: 2_400 },
      'with its own clock only': { state: 1, clock: true },
    };
    for (const [kind, advert] of Object.entries(kinds))
      for (const from of [40_000, 2_000]) {
        const w = open(M, { advert: { ms: 9_000, ...advert } });
        await w.time.run(3_000);
        const seen = follow(w.player.line(from, from + 2_000));
        await w.time.run(8_000);
        assert.equal(seen.how, null, `${kind}: the line waits`);
        assert.equal(w.player.now(), from - 120, `${kind}: the clock stands at the line`);
        if (advert.length) assert.equal(w.states.at(-1), 'other', kind);
        assert.equal(await until(w, seen), 'done', kind);
        assert.ok(Math.abs(w.film.heard.at(-1).from * 1000 - from + 120) < 1);
        assert.ok(Math.abs(w.film.position() * 1000 - from - 2_160) < 60);
      }
    // In the middle of the film.
    for (const kind of Object.keys(kinds)) {
      const w = open(M);
      const seen = follow(w.player.line(40_000, 46_000));
      await w.time.run(4_000);
      w.film.advert({ ms: 12_000, ...kinds[kind] });
      await w.time.run(1_000);
      const stood = w.player.now();
      await w.time.run(9_000);
      assert.equal(w.player.now(), stood, `${kind}: the clock stands`);
      assert.equal(seen.how, null);
      assert.equal(await until(w, seen), 'done', kind);
      assert.ok(Math.abs(w.film.position() * 1000 - 46_160) < 60, kind);
      assert.deepEqual(w.codes(), []);
    }
    const w = open(M, { advert: { ms: 9_000, state: 1, clock: true, id: 'adadadadada' } });
    await w.time.run(2_000);
    w.player.play();
    await w.time.run(3_000);
    assert.equal(w.states.at(-1), 'other');
    const seen = follow(w.player.line(40_000, 41_000));
    assert.deepEqual(w.codes(), ['other'], 'a press in the meantime says what is the matter');
    assert.equal(await until(w, seen), 'done');
  },

  async 'an advertisement’s length is not the film’s, whenever it comes'(M) {
    const advert = { ms: 9_000, state: 1, clock: true, length: 15 };
    // In one message with the film's own second, in the middle of the sentence.
    const w = open(M);
    const seen = follow(w.player.line(40_000, 46_000));
    await w.time.run(4_000);
    const stood = w.player.now();
    w.film.length = 15;
    await w.time.run(300);
    w.film.advert(advert);
    w.film.length = null;
    await w.time.run(8_000);
    assert.equal(seen.how, null, 'the line isn’t over');
    assert.ok(w.player.now() >= stood && w.player.now() < 46_000);
    assert.equal(await until(w, seen), 'done');
    assert.ok(Math.abs(w.film.position() * 1000 - 46_160) < 60);
    // Before anybody has pressed.
    const early = open(M, { advert });
    await early.time.run(2_000);
    early.film.length = 15;
    await early.time.run(500);
    const waits = follow(early.player.line(40_000, 42_000));
    early.film.length = null;
    await early.time.run(7_000);
    assert.equal(waits.how, null, 'the line waits');
    assert.equal(await until(early, waits), 'done');
    assert.ok(Math.abs(early.film.heard.at(-1).from * 1000 - 39_880) < 1);
    assert.ok(Math.abs(early.film.position() * 1000 - 42_160) < 60);
  },

  async 'a short line asked for again where it ended is heard from its beginning'(M) {
    // For a while after the jump it still tells seconds from where it stood. Until then it can't be known whether it plays
    // the line or what comes after it: the line is never cut short, it may end a moment late.
    const w = open(M, { seed: 11, stale: 450 });
    for (let i = 0; i < 120; i += 1) {
      const from = Math.round(4_000 + w.random() * 900_000);
      const to = from + Math.round(180 + w.random() * 500);
      const rate = [1, 2, 1.5][i % 3];
      const hear = () => follow(w.player.line(from, to, { rate, floorMs: from, ceilMs: to }));
      await until(w, hear());
      await w.time.run(w.random() * 900);
      w.film.heard.splice(0);
      assert.equal(await until(w, hear()), 'done');
      const { from: first } = w.film.heard.at(-1);
      assert.ok(Math.abs(first * 1000 - from) < 1, `line ${i} at ${rate}: from its first sound`);
      const over = w.film.position() * 1000 - to;
      assert.ok(over > -60 && over < 400 * rate, `line ${i} at ${rate}: to its last, ${over}`);
    }
  },

  async 'a different clock and duration never become the film just because time passed'(M) {
    const w = open(M, { length: 60 });
    const seen = follow(w.player.line(20_000, 26_000));
    await w.time.run(3_000);
    w.film.advert({ state: 1, ms: 130_000, clock: true, length: 150 });
    await w.time.run(125_000);
    assert.equal(seen.how, null);
    assert.equal(w.states.at(-1), 'other');
    assert.equal(await until(w, seen), 'done');
    assert.ok(Math.abs(w.film.position() * 1000 - 26_180) < 60);
  },

  async 'an end reported with the wrong clock waits for the film itself'(M) {
    for (const currentTime of [0.1, 60]) {
      const w = open(M);
      const seen = follow(w.player.line(20_000, 24_000));
      await w.time.run(3_300);
      w.page.hear({
        origin: YOUTUBE,
        source: w.film.window,
        data: JSON.stringify({ event: 'infoDelivery', info: { playerState: 0, currentTime } }),
      });
      await w.time.run(100);
      assert.equal(seen.how, null);
      assert.equal(await until(w, seen), 'done');
      assert.ok(Math.abs(w.film.position() * 1000 - 24_180) < 60);
    }
  },

  async 'the line waits when only the clock changes and resumes on the film clock'(M) {
    const w = open(M);
    const seen = follow(w.player.line(20_000, 24_000));
    await w.time.run(3_000);
    const stood = w.player.now();
    w.film.mute(true);
    const say = (currentTime) =>
      w.page.hear({
        origin: YOUTUBE,
        source: w.film.window,
        data: JSON.stringify({ event: 'infoDelivery', info: { currentTime } }),
      });
    for (let i = 0; i < 24; i++) {
      say(18 + i / 4);
      await w.time.run(250);
    }
    assert.equal(seen.how, null);
    assert.equal(w.player.now(), stood);
    assert.equal(w.film.sent('pauseVideo').length, 0);
    say(stood / 1000);
    for (let i = 1; i <= 15 && !seen.how; i++) {
      await w.time.run(250);
      say(stood / 1000 + i / 4);
    }
    assert.equal(seen.how, 'done');
  },

  async 'a shorter duration near the end is not a signal to stop the line'(M) {
    const w = open(M, { length: 60 });
    const seen = follow(w.player.line(56_000, 59_500));
    await w.time.run(3_000);
    w.film.length = 58;
    await w.time.run(1_000);
    assert.equal(seen.how, null);
    assert.equal(await until(w, seen), 'done');
    assert.ok(w.film.position() >= 59.5);
  },

  async 'an ignored seek cannot finish a line as another clock passes through it'(M) {
    const w = open(M);
    await w.time.run(2_000);
    w.film.advert({ state: 1, ms: 8_000, clock: true });
    await w.time.run(300);
    const seen = follow(w.player.line(2_000, 4_000));
    await w.time.run(6_000);
    assert.equal(seen.how, null);
    assert.equal(w.player.now(), 1_880);
    assert.equal(w.film.sent('pauseVideo').length, 0);
    assert.equal(await until(w, seen), 'done');
    assert.ok(Math.abs(w.film.position() * 1_000 - 4_180) < 60);
  },

  async 'a longer estimate can arrive in the first seconds without breaking the line'(M) {
    const w = open(M, { length: 60 });
    await w.time.run(2_000);
    const seen = follow(w.player.line(400, 2_400));
    await w.time.run(1_500);
    assert.ok(w.film.position() > 0 && w.film.position() < 2);
    w.film.length = 90;
    assert.equal(await until(w, seen), 'done');
    assert.equal(w.states.includes('other'), false);
    assert.ok(Math.abs(w.film.position() * 1_000 - 2_580) < 60);
  },

  async 'changing length estimates before play never start sound or announce an ad'(M) {
    const w = open(M);
    await w.time.run(2_000);
    for (const length of [90, 1_800, 1_804, 1_810, 90, 1_814]) {
      w.film.length = length;
      await w.time.run(500);
    }
    assert.equal(w.film.sent('playVideo').length, 0);
    assert.equal(w.states.includes('other'), false);
    assert.equal(await until(w, follow(w.player.line(20_000, 22_000))), 'done');
  },

  async 'the first and last fractions of a second stay within their neighbours'(M) {
    const w = open(M, { length: 60 });
    await w.time.run(2_000);
    const first = w.player.line(0, 200, { ceilMs: 250 });
    assert.equal(await until(w, follow(first)), 'done');
    assert.equal(w.film.sent('seekTo').length, 0, 'no second start at zero');
    assert.ok(w.film.position() >= 0.18);
    const last = w.player.line(59_950, 60_000, { floorMs: 59_900, ceilMs: 60_000 });
    assert.equal(await until(w, follow(last)), 'done');
    assert.ok(w.film.heard.at(-1).from >= 59.9);
    assert.ok(w.film.position() >= 59.94);
  },

  async 'a film that tells its length anew goes on obeying'(M) {
    for (const [when, more] of [
      ['before the press', 3],
      ['in the line', 5],
      ['in the line', -4],
    ]) {
      const w = open(M);
      await w.time.run(2_000);
      if (when === 'before the press') w.film.length = 1_800 + more;
      await w.time.run(700);
      const seen = follow(w.player.line(20_000, 26_000));
      await w.time.run(3_000);
      if (when === 'in the line') w.film.length = 1_800 + more;
      assert.equal(await until(w, seen), 'done', when);
      assert.ok(Math.abs(w.film.position() * 1000 - 26_160) < 60, `${when}: it stops at the end`);
      assert.equal(w.film.state, 2);
      assert.deepEqual(w.codes(), []);
    }
    // The duration is corrected before the first delivery.
    const w = open(M);
    if (!w.film) await w.time.run(1_000);
    const seen = follow(w.player.line(1_000, 2_000));
    w.film.length = 2_500;
    assert.equal(await until(w, seen, 200_000), 'done');
  },

  async 'the frame is YouTube’s own, named, in place, and nothing lies on it'(M) {
    const w = open(M, { given: { startMs: 75_400, title: '<b>猫</b>' } });
    const [box] = w.page.seat.children;
    const [frame] = box.children;
    assert.equal(box, w.player.el);
    assert.equal(box.children.length, 1);
    const url = new URL(frame.src);
    assert.equal(url.origin + url.pathname, `${YOUTUBE}/embed/${FILM.id}`);
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      enablejsapi: '1',
      playsinline: '1',
      rel: '0',
      hl: 'ja',
      cc_load_policy: '0',
      cc_lang_pref: 'ja',
      origin: 'http://127.0.0.1:8080',
      start: '75',
    });
    assert.equal(frame.referrerPolicy, 'strict-origin-when-cross-origin');
    assert.match(frame.allow, /autoplay/u);
    for (const style of [box.style, frame.style]) {
      assert.equal(style.minWidth, '200px');
      assert.equal(style.minHeight, '200px');
    }
    assert.deepEqual(
      frame.on.map(([type]) => type),
      ['load'],
    );
    assert.deepEqual(box.on, []);
    assert.deepEqual(w.page.watched, ['message']);
    assert.doesNotMatch(source, /innerHTML|insertAdjacentHTML|document\.write/u);
    assert.doesNotMatch(source, /^\s*import\b|\bimport\(/mu, 'it needs nothing of the app');
  },

  async 'without YouTube’s own bar only the bar goes, and it stays away when the frame is made anew'(
    M,
  ) {
    const asked = [];
    for (const given of [{}, { bar: false }]) {
      const w = open(M, { given: { startMs: 75_400, ...given } });
      await w.time.run(2_000);
      asked.push(Object.fromEntries(w.film.asked));
      w.player.own(true);
      await w.time.run(2_000);
      assert.equal(w.films.length, 2);
      assert.equal(w.film.asked.get('controls'), given.bar === false ? '0' : null);
      w.player.close();
    }
    assert.deepEqual(asked[1], { ...asked[0], controls: '0' });
  },

  async 'two films never play at once'(M) {
    const w = open(M);
    const seen = follow(w.player.line(20_000, 24_000));
    await w.time.run(2_500);
    const first = w.film;
    const second = w.make();
    assert.equal(w.page.seat.children.length, 1);
    assert.equal(first.window.gone, true);
    await w.time.run(0);
    assert.equal(seen.how, 'interrupted');
    const next = follow(second.line(20_000, 21_000));
    w.player.close();
    assert.equal(await until(w, next), 'done', 'closing the old one leaves the new one alone');
    second.close();
  },

  async 'YouTube’s own subtitles come with the same second'(M) {
    const w = open(M);
    w.player.from(30_000);
    await w.time.run(4_000);
    const at = w.player.now();
    assert.equal(w.player.own(), false);
    assert.equal(w.player.own(true), true);
    await w.time.run(4_000);
    assert.equal(w.films.length, 2);
    assert.equal(w.film.asked.get('cc_load_policy'), '1');
    assert.equal(w.film.state, 1, 'it goes on, because it was running');
    assert.ok(Math.abs(w.film.heard[0].from * 1000 - at) <= 1_000);
    w.player.own(true);
    assert.equal(w.films.length, 2);
  },

  async 'the film is told to pause until it does'(M) {
    const w = open(M);
    const seen = follow(w.player.line(20_000, 22_000));
    await w.time.run(1_500);
    const deaf = w.film.window.postMessage;
    let swallowed = 0;
    w.film.window.postMessage = (data, target) => {
      if (JSON.parse(data).func === 'pauseVideo' && (swallowed += 1) === 1) return;
      deaf(data, target);
    };
    await until(w, seen);
    await w.time.run(1_500);
    assert.equal(w.film.state, 2);
    assert.ok(w.film.position() < 23.2);
  },

  async 'a speed the learner sets in the film counts here too'(M) {
    const w = open(M);
    w.player.from(20_000);
    await w.time.run(3_000);
    const press = w.film.window.postMessage;
    press(JSON.stringify({ event: 'command', func: 'setPlaybackRate', args: [2] }), YOUTUBE);
    await w.time.run(1_000);
    assert.equal(w.player.speed(), 2);
    const seen = follow(w.player.line(60_000, 64_000));
    assert.equal(await until(w, seen), 'done');
    assert.ok(Math.abs(w.film.position() * 1000 - 64_130) < 60);
  },

  async 'the end of the film is the end of its last line'(M) {
    const w = open(M, { length: 60 });
    const seen = follow(w.player.line(58_000, 59_950));
    assert.equal(await until(w, seen), 'done');
    assert.ok(w.film.position() >= 59.9);
    w.player.play();
    await w.time.run(2_000);
    assert.equal(w.film.state, 1);
    assert.ok(w.film.position() < 3, 'after the end it begins again');
    w.player.from(1e9);
    await w.time.run(3_000);
    assert.equal(w.player.playing(), false);
    assert.equal(w.states.at(-1), 'ended');
    w.film.heard.splice(0);
    w.player.step(-20_000);
    await w.time.run(3_000);
    assert.deepEqual(w.film.heard, [], 'a step back from the end starts nothing');
    w.player.play();
    await w.time.run(2_000);
    assert.ok(Math.abs(w.film.heard[0].from - 40) < 0.05, `on from ${w.film.heard[0].from}`);
  },

  async 'an address gives its film, its second and its kind, or nothing'(M) {
    filmAddresses(M);
  },
};

const ID = 'dQw4w9WgXcQ';
/** the address with a name in front of its host, as a false link has it */
const asUser = (user, address) => Object.assign(new URL(address), user).href;
function filmAddresses(M) {
  const good = [
    [`https://www.youtube.com/watch?v=${ID}`, 0],
    [`http://www.youtube.com/watch?v=${ID}`, 0],
    [`https://youtube.com/watch?v=${ID}`, 0],
    [`https://m.youtube.com/watch?v=${ID}`, 0],
    [`https://music.youtube.com/watch?v=${ID}&si=x`, 0],
    [`HTTPS://WWW.YouTube.com/watch?v=${ID}`, 0],
    [`www.youtube.com/watch?v=${ID}`, 0],
    [`youtube.com/watch?v=${ID}`, 0],
    [`  https://youtu.be/${ID}\n`, 0],
    [`https://youtu.be/${ID}`, 0],
    [`youtu.be/${ID}`, 0],
    [`https://www.youtu.be/${ID}`, 0],
    [`https://youtu.be/${ID}?si=abcdefghijk&t=75`, 75_000],
    [`https://youtu.be/${ID}?t=75s`, 75_000],
    [`https://youtu.be/${ID}/`, 0],
    [`https://www.youtube.com/watch?v=${ID}&t=75`, 75_000],
    [`https://www.youtube.com/watch?v=${ID}&t=75s`, 75_000],
    [`https://www.youtube.com/watch?t=1h2m3s&v=${ID}`, 3_723_000],
    [`https://www.youtube.com/watch?v=${ID}&t=2m`, 120_000],
    [`https://www.youtube.com/watch?v=${ID}&t=1h`, 3_600_000],
    [`https://www.youtube.com/watch?v=${ID}&t=1M30S`, 90_000],
    [`https://www.youtube.com/watch?v=${ID}&t=12.5s`, 12_500],
    [`https://www.youtube.com/watch?v=${ID}#t=75`, 75_000],
    [`https://www.youtube.com/watch?v=${ID}&start=30`, 30_000],
    [`https://www.youtube.com/watch?v=${ID}&t=soon`, 0],
    [`https://www.youtube.com/watch?v=${ID}&t=-5`, 0],
    [`https://www.youtube.com/watch?v=${ID}&t=99999999999`, 0],
    [`https://www.youtube.com/watch?v=${ID}&t=`, 0],
    [`https://www.youtube.com/watch?v=${ID}&list=PL0123456789&index=4`, 0],
    [`https://www.youtube.com/watch?list=PL0123456789&v=${ID}&t=9s`, 9_000],
    [`https://www.youtube.com/watch/?v=${ID}`, 0],
    [`https://www.youtube.com/embed/${ID}?start=75&autoplay=1`, 75_000],
    [`https://www.youtube-nocookie.com/embed/${ID}?start=8`, 8_000],
    [`https://www.youtube.com/live/${ID}?feature=share`, 0],
    [`https://www.youtube.com/v/${ID}`, 0],
    [`https://www.youtube.com/shorts/${ID}`, 0, true],
    [`https://m.youtube.com/shorts/${ID}?si=x`, 0, true],
    [`youtube.com/shorts/${ID}`, 0, true],
    ['https://youtu.be/-_-_-_-_-_-', 0],
    ['https://www.youtube.com/watch?v=00000000000', 0],
  ];
  for (const [address, startMs, short = false] of good) {
    const id = /[\w-]{11}(?=[^\w-]|$)/u.exec(address.replace(/PL0123456789|abcdefghijk/u, ''));
    const found = M.filmOf(address);
    assert.ok(found, address);
    assert.equal(found.startMs, startMs, address);
    assert.equal(found.short, short, address);
    assert.match(found.id, /^[\w-]{11}$/u);
    if (address.includes(ID)) assert.equal(found.id, ID, `${address} ${id}`);
  }
  const wrong = [
    '',
    '   ',
    ID,
    'neko',
    null,
    undefined,
    42,
    {},
    'https://www.youtube.com/',
    'https://www.youtube.com/watch',
    `https://www.youtube.com/watch?v=${ID}x`,
    `https://www.youtube.com/watch?v=${ID.slice(1)}`,
    `https://www.youtube.com/watch?v=${ID}&v=aaaaaaaaaaa`,
    'https://www.youtube.com/watch?v=%3Cscript%3E',
    'https://www.youtube.com/playlist?list=PL0123456789',
    'https://www.youtube.com/embed/videoseries?list=PL0123456789',
    'https://www.youtube.com/embed/live_stream?channel=UC012345',
    'https://www.youtube.com/@aaaaaaaaaa',
    `https://www.youtube.com/results?search_query=${ID}`,
    `https://www.youtube.com/clip/${ID}`,
    `https://youtube.com.evil.example/watch?v=${ID}`,
    `https://evilyoutube.com/watch?v=${ID}`,
    `https://evil.example/youtu.be/${ID}`,
    asUser({ username: 'youtube.com' }, `https://evil.example/watch?v=${ID}`),
    asUser({ username: 'u', password: 'p' }, `https://www.youtube.com/watch?v=${ID}`),
    `https://www.youtube.com:8443/watch?v=${ID}`,
    `javascript:alert("youtu.be/${ID}")`,
    `ftp://youtu.be/${ID}`,
    `https://vimeo.com/${ID}`,
    `見て https://youtu.be/${ID}`,
    `https://youtu.be/${ID}/more`,
    `https://www.youtube.com/shorts/${ID}/more`,
    `https://youtu.be/${ID}?x=${'x'.repeat(5_000)}`,
  ];
  for (const address of wrong) assert.equal(M.filmOf(address), null, String(address).slice(0, 80));
  assert.ok(good.length + wrong.length >= 60 && wrong.length >= 20);
}

for (const [name, holds] of Object.entries(promises)) test(name, () => holds(real));

/* ---- each promise with the line taken out that keeps it ---- */

async function without(line, instead) {
  assert.equal(source.split(line).length, 2, `this stands in the module once: ${line}`);
  return import(
    `data:text/javascript;charset=utf-8,${encodeURIComponent(source.replace(line, instead))}`
  );
}

const controls = [
  ['a film clock standing at the first second', 'if (!fresh(at)) return null;', ''],
  ['a film clock standing in the last half second', ' && at - mark.at >= DEAF', ''],
  [
    'a film clock stands then jumps within',
    'if (previous?.deed === PLAYING && at - mark.at > mark.step / rate + 15) moving = false;',
    '',
  ],
  [
    'during a still clock the learner presses pause in the room',
    'if (hush.held) {',
    'if (false) {',
  ],
  ['a line stops', 'const STOP_LEAD = 18;', 'const STOP_LEAD = -45;'],
  ['a line stops', 'return aim?.begun && !other ?', 'return false ?'],
  [
    'whatever was pressed',
    '    hush = null;\n    odd = null;\n    moving = false;\n    place = null;',
    '    odd = null;',
  ],
  ['a film that needs', 'hush = null; // it stood, and', 'void 0; // it stood, and'],
  ['the margins stop', 'Math.min(toMs + after, ceilMs)', 'toMs + after'],
  ['the margins stop', 'Math.max(fromMs - before, floorMs, 0)', 'fromMs - before'],
  ['messages that get lost', 'creeps(said.ms, at) ? PLAYING : null', 'null'],
  ['ten presses', "      finish('interrupted');\n      return new Promise", 'return new Promise'],
  ['nothing starts', 'if (deed === PAUSED || hush) {', 'if (ready) {'],
  ['nothing starts', "cc_lang_pref: 'ja',", "cc_lang_pref: 'ja', autoplay: '1',"],
  ['a foreign window', 'message.source !== frame.contentWindow', 'false'],
  ['a foreign window', 'message.origin !== YOUTUBE ||', ''],
  ['a foreign window', "typeof value === 'number' && value >= least", 'value >= least'],
  ['texts from the frame', 'value.slice(0, 300)', 'value'],
  ['close leaves', '      drop(...waits.keys());\n      view', '      view'],
  ['close leaves', "view.removeEventListener('message', hear);", ''],
  ['the clock never', 'shown = Math.max(shown, length &&', 'shown = (0, length &&'],
  [
    'the clock never',
    ' || at - aim.at < DEAF) return;\n    if (!fits(aim, ms, at) || notYetThere(ms, at)) {',
    ') return;\n    if (!fits(aim, ms, at)) {',
  ],
  ['without a message', 'Math.min(clock(), mark.at + HOLD)', 'clock()'],
  [
    'a line that has to load',
    'const here = reached(at);\n    if (here === null) return;',
    'const here = reached(at) ?? (aim ? null : line.end);\n    if (here === null) return;',
  ],
  [
    'a second that is told once',
    '        odd = { ms, at, loading: deed === LOADING };\n        return;',
    '',
  ],
  ['a press or a jump', 'next === PAUSED && want && !aim && !resting', 'false'],
  ['a press or a jump', "      finish('interrupted');\n      shown = ms;", '      shown = ms;'],
  [
    'on after a line',
    "        finish('interrupted');\n        if (between)",
    '        if (between)',
  ],
  ['a line as often', 'if (!closed) setRate(chosen);', ''],
  ['a line as often', "if (rate !== 1) command('setPlaybackRate', rate);", ''],
  ['the app’s voice', '    tell(beforeSound);\n    if (closed || aim !== mine) return;', ''],
  ['a film that needs', "wait('start', START, notMoving);\n      wait('stall'", "wait('stall'"],
  ['a film that needs', "command('seekTo', aim.ms / 1000, true);\n      return;", 'return;'],
  ['every refusal', "  [153, 'unnamed'],", ''],
  ['no answer', 'if (reload) load(to);', 'if (!reload);'],
  ['an advertisement', '(filmSaid !== null && filmSaid !== film.id)', 'false'],
  ['a short line asked', ' || notYetThere(ms, at)) {', ') {'],
  ['a film that tells', 'if (lengthSaid !== null && ownLength(said, at)) length = lengthSaid;', ''],
  ['an advertisement', 'return due > 3_000 && Math.abs(said.ms - due) < 500;', 'return true;'],
  ['an advertisement', 'Math.abs(lengthSaid - length) > LENGTHS_APART);', 'false);'],
  ['an advertisement’s length', 'lengthSaid < length * MUCH_SHORTER', 'false'],
  ['two films never', '  open?.close();', ''],
  ['the film is told to pause', 'at - hush.at >= SETTLE) insist(at);', 'at < 0) insist(at);'],
  ['a speed the learner', 'rate = chosen = rateSaid;', ''],
  ['the end of the film', 'if (deed === PAUSED || hush) {', 'if (deed !== 5) {'],
  ['an address gives', 'NO_FILM.has(id)', 'false'],
  ['without YouTube’s own bar', "if (!bar) asked.set('controls', '0');", ''],
];
for (const [promise, line, instead] of controls) {
  const [name] = Object.keys(promises).filter((key) => key.startsWith(promise));
  test(`control: “${name}” fails without ${line.trim().slice(0, 60)}`, async (t) => {
    const broken = await without(line, instead);
    const fault = await promises[name](broken).then(
      () => assert.fail('it held all the same'),
      (caught) => caught,
    );
    assert.equal(fault.name, 'AssertionError', fault.stack);
    assert.notEqual(fault.message, 'it held all the same');
    t.diagnostic(`red: ${fault.message.split('\n')[0]}`);
  });
}
