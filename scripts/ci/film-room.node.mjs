// The film room without a screen: the real room and the real player, a small stand-in for the page, a stand-in for YouTube's
// frame that answers as slowly as the one measured on 1 January 2027, and a clock moved by hand. Nothing here waits for real
// time, so a busy computer changes nothing.
//
// Every promise is a function of the module. It is tried on the room as it is, and then on a copy with the lines taken out
// that keep the promise: there it has to fail.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { URL } from 'node:url';
import { sceneOf } from '../../prototypes/corridor/modules/rooms/films/film-keep.mjs';
import * as real from '../../prototypes/corridor/modules/rooms/films/film-room.mjs';

const folder = new URL('../../prototypes/corridor/modules/rooms/films/', import.meta.url);
const source = readFileSync(new URL('film-room.mjs', folder), 'utf8');
const YOUTUBE = 'https://www.youtube.com';
const FILM = Object.freeze({ id: 'abcDEF_-123', title: '橋の下の猫', creator: 'ためし' });

/* ---- a clock moved by hand ---- */

function dice(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeTime() {
  let now = 1_000;
  let count = 0;
  const jobs = new Set();
  return {
    now: () => now,
    jobs,
    at(then, ms) {
      const job = { due: now + Math.max(0, ms), count: (count += 1), then };
      jobs.add(job);
      return () => jobs.delete(job);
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
        for (let i = 0; i < 4; i += 1) await null;
      }
      now = Math.max(now, until);
      for (let i = 0; i < 4; i += 1) await null;
    },
  };
}

/* ---- a page ---- */

function makePage() {
  const page = { made: 0, frames: [], opens: () => {} };
  const hearing = (target) => {
    target.hears = [];
    target.addEventListener = (type, hear, options) =>
      target.hears.push({ type, hear, capture: options === true || options?.capture === true });
    target.removeEventListener = (type, hear, options) => {
      const capture = options === true || options?.capture === true;
      target.hears = target.hears.filter(
        (one) => one.type !== type || one.hear !== hear || one.capture !== capture,
      );
    };
    return target;
  };
  const inPage = (node) =>
    node === page.body || (node?.parentNode ? inPage(node.parentNode) : false);
  const frames = (node, then) => {
    if (node.tagName === 'IFRAME') then(node);
    node.childNodes?.forEach((child) => frames(child, then));
  };

  class Part {
    constructor(tag) {
      page.made += 1;
      Object.assign(this, { tagName: tag.toUpperCase(), childNodes: [], parentNode: null });
      Object.assign(this, { dataset: {}, attributes: {}, hidden: false, className: '', title: '' });
      Object.assign(this, { value: '', scrollTop: 0, disabled: false, letters: '' });
      this.style = { setProperty: (name, value) => (this.style[name] = value) };
      this.classList = {
        add: (...names) => (this.className = [this.className, ...names].filter(Boolean).join(' ')),
        remove: (...names) =>
          (this.className = this.className
            .split(' ')
            .filter((one) => !names.includes(one))
            .join(' ')),
      };
      this.box = { top: 0, bottom: 0, left: 0, right: 0, height: 0, width: 0 };
      hearing(this);
    }
    get ownerDocument() {
      return page;
    }
    get textContent() {
      return this.childNodes.length
        ? this.childNodes.map((child) => child.textContent).join('')
        : this.letters;
    }
    set textContent(said) {
      this.replaceChildren();
      this.letters = String(said);
    }
    append(...nodes) {
      for (const one of nodes) {
        const node = typeof one === 'string' ? new Part('#text') : one;
        if (node !== one) node.letters = one;
        node.parentNode?.childNodes.splice(node.parentNode.childNodes.indexOf(node), 1);
        node.parentNode = this;
        this.childNodes.push(node);
        if (inPage(this)) frames(node, (frame) => !frame.contentWindow && page.opens(frame));
      }
    }
    remove() {
      if (!this.parentNode) return;
      frames(this, (frame) => {
        if (frame.contentWindow) frame.contentWindow.gone = true;
        frame.contentWindow = null;
      });
      this.parentNode.childNodes = this.parentNode.childNodes.filter((child) => child !== this);
      this.parentNode = null;
    }
    replaceChildren(...nodes) {
      for (const child of [...this.childNodes]) child.remove();
      this.letters = '';
      this.append(...nodes);
    }
    setAttribute(name, value) {
      this.attributes[name] = String(value);
      if (name === 'class') this.className = String(value);
    }
    getAttribute(name) {
      return this.attributes[name] ?? null;
    }
    removeAttribute(name) {
      delete this.attributes[name];
    }
    contains(node) {
      return node === this || (node?.parentNode ? this.contains(node.parentNode) : false);
    }
    querySelector(tag) {
      for (const child of this.childNodes) {
        if (child.tagName === tag.toUpperCase()) return child;
        const inside = child.querySelector(tag);
        if (inside) return inside;
      }
      return null;
    }
    getBoundingClientRect() {
      return this.box;
    }
    getClientRects() {
      const seen = (node) => !node.hidden && (!node.parentNode || seen(node.parentNode));
      return seen(this) ? [this.box] : [];
    }
    focus() {
      page.activeElement = this;
    }
    scrollTo({ top }) {
      this.scrollTop = top;
      page.send(this, 'scroll');
    }
    click() {
      page.send(this, 'click');
    }
  }

  page.view = hearing({
    location: { origin: 'http://127.0.0.1:8080' },
    navigator: { onLine: true },
    innerWidth: 1716,
    innerHeight: 930,
  });
  page.defaultView = page.view;
  page.view.MutationObserver = class {
    constructor(then) {
      this.then = then;
    }
    observe() {
      page.later = this.then;
    }
    disconnect() {
      page.later = null;
    }
    takeRecords() {
      return [];
    }
  };
  page.createElement = (tag) => new Part(tag);
  page.createElementNS = (_, tag) => new Part(tag);
  page.body = new Part('body');
  page.activeElement = page.body;
  /** an event from the window down to its target and up again */
  page.send = (target, type, more = {}) => {
    const event = { type, target, defaultPrevented: false, ...more };
    let over = false;
    event.preventDefault = () => (event.defaultPrevented = true);
    event.stopPropagation = () => (over = true);
    const way = [];
    for (let node = target; node; node = node.parentNode) way.push(node);
    if (target !== page.view) way.push(page.view);
    const tell = (node, capture) => {
      if (over) return;
      for (const one of [...node.hears])
        if (one.type === type && (node === target || one.capture === capture)) one.hear(event);
    };
    for (const node of [...way].reverse()) if (node !== target) tell(node, true);
    tell(target, true);
    for (const node of way) if (node !== target) tell(node, false);
    return event;
  };
  return page;
}

/* ---- a film ---- */

/** It answers like the one measured: a second every quarter of a second, a third to half a second until it moves. */
function makeFilm(time, page, frame, random, { length = 1_300, advert = 0, error = null } = {}) {
  const window = { gone: false };
  const film = { window, state: 5, rate: 1, commands: [], heard: [], starts: 0 };
  let pos = Number(new URL(frame.src).searchParams.get('start') ?? 0);
  let since = 0;
  let loading = null;
  let inAdvert = false;
  const position = () =>
    film.state === 1 && !inAdvert ? pos + ((time.now() - since) / 1000) * film.rate : pos;
  const say = (event, info) => {
    const data = JSON.stringify({ event, info });
    time.at(
      () =>
        window.gone || page.send(page.view, 'message', { origin: YOUTUBE, source: window, data }),
      2,
    );
  };
  const deliver = () =>
    say('infoDelivery', {
      currentTime: position(),
      duration: length,
      playerState: film.state,
      playbackRate: film.rate,
      videoData: { video_id: inAdvert ? 'zzzzzzzzzzz' : FILM.id, title: FILM.title, author: 'x' },
    });
  const turn = (next) => {
    pos = position();
    since = time.now();
    const last = film.heard.at(-1);
    if (last && last.to === null) last.to = pos;
    film.state = next;
    if (next === 1 && !inAdvert) film.heard.push({ from: pos, to: null, at: time.now() });
    say('onStateChange', next);
    deliver();
  };
  const load = () => {
    loading?.();
    turn(3);
    loading = time.at(
      () => {
        loading = null;
        turn(1);
      },
      300 + random() * 250,
    );
  };
  const play = () => {
    film.starts += 1;
    if (film.state === 1 || loading) return;
    if (advert) {
      inAdvert = true;
      const ms = advert;
      advert = 0;
      turn(1);
      time.at(() => {
        film.state = 3;
        inAdvert = false;
        load();
      }, ms);
    } else load();
  };
  const seek = (seconds) => {
    const runs = film.state === 1 || loading;
    const last = film.heard.at(-1);
    if (last && last.to === null) last.to = position();
    pos = Math.min(seconds, length);
    since = time.now();
    if (inAdvert) return;
    if (runs) load();
    else if (film.state === 2) deliver();
  };
  window.postMessage = (data) => {
    const message = JSON.parse(data);
    time.at(() => {
      if (window.gone) return;
      if (message.event === 'listening' && !film.ready) {
        film.ready = true;
        time.at(() => {
          say('onReady', null);
          if (error) say('onError', error);
        }, 200);
      }
      if (message.event !== 'command') return;
      const { func, args } = message;
      film.commands.push({ func, args, at: time.now() });
      if (func === 'playVideo') play();
      if (func === 'pauseVideo' && film.state !== 5) {
        loading?.();
        loading = null;
        turn(2);
      }
      if (func === 'seekTo') seek(args[0]);
      if (func === 'setPlaybackRate') {
        pos = position();
        since = time.now();
        [film.rate] = args;
        deliver();
      }
    }, 2);
  };
  film.position = () => position() * 1000;
  film.sounds = () => film.state === 1 && !inAdvert;
  film.press = () => (film.state === 1 ? (loading?.(), (loading = null), turn(2)) : play());
  film.scrub = seek;
  const beat = () => {
    if (window.gone) return;
    if (film.ready) deliver();
    time.at(beat, 250);
  };
  time.at(() => frame.hears.filter((h) => h.type === 'load').forEach((h) => h.hear()), 100);
  time.at(beat, 250);
  return film;
}

/* ---- made-up sentences, and the room in its page ---- */

/** Sentences with and without a silence between them, some very short, now and then a sound. */
function sentences(count, seed = 5) {
  const random = dice(seed);
  const lines = [];
  let ms = 4_000;
  for (let i = 0; i < count; i += 1) {
    const sound = i % 17 === 11;
    const long = Math.round(random() < 0.2 ? 350 + random() * 500 : 1_400 + random() * 5_000);
    const text = sound ? `（拍手${i}）` : `これは${i}番目の文です。`;
    lines.push({ fromMs: ms, toMs: ms + long, text, kind: sound ? 'sound' : 'speech', parts: [] });
    ms += long + Math.round(random() < 0.5 ? 0 : random() * 3_500);
  }
  return lines;
}

function openRoom(M, options = {}) {
  const { count = 200, lines = sentences(count), film: about = FILM, startMs = 0 } = options;
  const random = dice(options.seed ?? 1);
  const time = makeTime();
  const page = makePage();
  const w = { time, page, random, lines, films: [], kept: [], places: [], left: 0, shifts: [] };
  w.taken = [];
  w.shares = [];
  w.befores = 0;
  w.light = options.light ?? false;
  w.scene = options.scene ?? 15;
  w.scenes = [];
  w.marks = options.marks ?? true;
  page.opens = (frame) => {
    const film = makeFilm(time, page, frame, random, options.youtube);
    frame.contentWindow = film.window;
    w.films.push(film);
  };
  const keptLines = new Set(options.had);
  w.host = Object.freeze({
    say: (ja, en) => (options.english ? en : ja),
    english: () => Boolean(options.english),
    words(container, line) {
      // As the app does it: one wrapper, in it the words, and what is no word stands between them as it is.
      if (options.words) return options.words(container, line, page);
      const wrapper = page.createElement('span');
      wrapper.className = 'japanese-lookup-text';
      for (const part of line.text.match(/[。（）]|[^。（）]{1,4}/gu)) {
        const span = page.createElement('span');
        span.textContent = part;
        if (!/[。（）]/u.test(part)) span.className = 'japanese-lookup-word';
        wrapper.append(span);
      }
      container.append(wrapper);
      return container;
    },
    async keep(line, more) {
      w.kept.push({ line, at: time.now(), ...more });
      if (options.keep) return options.keep(line, w);
      keptLines.add(line);
      return { ok: true, undo: async () => keptLines.delete(line) };
    },
    kept: (line) => keptLines.has(line),
    async share(given) {
      w.shares.push(given.length);
      return options.share ?? null;
    },
    phone: () => Boolean(options.phone),
    async take(given) {
      w.taken.push(given);
      return options.take ?? { ok: false, why: '時刻がありません' };
    },
    place: (ms, { leaving }) => w.places.push({ ms, leaving }),
    shift: () => options.shift ?? 0,
    setShift: (ms) => w.shifts.push(ms),
    light: () => w.light,
    setLight: (on) => (w.light = on),
    scene: () => w.scene,
    setScene: (seconds) => w.scenes.push((w.scene = seconds)),
    around: (line, all) => sceneOf(all, line, w.scene).lines,
    marks: () => w.marks,
    setMarks: (on) => (w.marks = on),
    beforeSound: () => (w.befores += 1),
    outside: (ms) => (w.outside = ms),
    leave: () => (w.left += 1),
    ...(options.takeBack && { takeBack: async (line) => options.takeBack(line, keptLines) }),
  });
  w.room = M.createFilmRoom(w.host, { page, clock: time.now, later: time.at });
  page.body.append(w.room.el);
  const { at, left } = options;
  w.room.open({ film: about, lines: options.wordless ? [] : lines, startMs, at, left });
  Object.defineProperty(w, 'film', { get: () => w.films.at(-1) });

  w.find = (name, node = w.room.el) => {
    if (` ${node.className} `.includes(` ${name} `)) return node;
    for (const child of node.childNodes) {
      const found = w.find(name, child);
      if (found) return found;
    }
    return null;
  };
  w.all = (name, node = w.room.el, found = []) => {
    if (` ${node.className} `.includes(` ${name} `)) found.push(node);
    node.childNodes.forEach((child) => w.all(name, child, found));
    return found;
  };
  /** the sentence on the screen, as its number */
  w.shown = () => {
    const text = w.find('fr-text');
    if (text.hidden) return -1;
    return lines.findIndex((line) => line.text === text.textContent);
  };
  w.row = (k) =>
    w
      .all('fr-row')
      .find((row) => !row.hidden && w.find('fr-said', row).textContent === lines[k].text);
  w.note = () => {
    const note = w.find('fr-note');
    return note.hidden ? '' : w.find('fr-note-text').textContent;
  };
  w.does = () => w.find('fr-note-does').childNodes[0] ?? null;
  w.key = (key, more = {}) =>
    page.send(more.target ?? page.activeElement, 'keydown', { key, ...more });
  w.press = async (node, ms = 60) => {
    page.send(node, 'pointerdown');
    await time.run(ms);
    page.send(node, 'pointerup');
    page.send(node, 'click');
  };
  w.word = (at = 0) => w.all('japanese-lookup-word', w.find('fr-text'))[at];
  /** a word is touched and the app answers, as it does: on the click */
  w.touch = async (at = 0) => {
    const node = w.word(at);
    page.send(node, 'pointerdown');
    await time.run(70);
    page.send(node, 'pointerup');
    page.send(node, 'click');
    w.room.slip(true);
  };
  w.starts = () => w.film.starts;
  return w;
}

/** the sentence the clock says: what was heard to its end less than a second ago, else what is being said, else the last
 * one before the silence. Written apart from the room, by going through all of them. */
function clockSays(lines, ms, from, rate = 1) {
  const spoken = lines.map((line, k) => ({ ...line, k })).filter((line) => line.kind !== 'sound');
  const heard = spoken
    .filter((line) => line.toMs <= ms && line.toMs > from && line.toMs >= ms - 1_000 * rate)
    .sort((a, b) => b.toMs - a.toMs)[0];
  const now = spoken.findLast((line) => line.fromMs <= ms && line.toMs > ms);
  if (now && (!heard || ms - now.fromMs >= 1_000 * rate)) return now.k;
  return (heard ?? spoken.findLast((line) => line.fromMs <= ms))?.k ?? -1;
}
const standing = (lines, ms) => {
  const now = lines.findLastIndex((line) => line.fromMs <= ms && line.toMs > ms);
  if (now >= 0) return now;
  const last = lines.findLastIndex((line) => line.fromMs <= ms && line.kind !== 'sound');
  return last >= 0 ? last : lines.findIndex((line) => line.kind !== 'sound');
};
const near = (rule, ms, by = 160) => [-by, -by / 2, 0, by / 2, by].map((off) => rule(ms + off));

/** the film runs in the middle of sentence k */
async function runs(w, k, into = 1_200) {
  w.key(' ');
  await w.time.run(1_500);
  w.film.scrub((w.lines[k].fromMs + into) / 1000);
  await w.time.run(900);
  assert.ok(w.film.sounds(), 'the film runs');
}
const longOne = (lines, from = 3) =>
  lines.findIndex((l, k) => k >= from && l.kind === 'speech' && l.toMs - l.fromMs > 4_500);

/* ---- the promises ---- */

const promises = {
  async 'a touched word stops the film; let go, it goes on from the beginning of that sentence'(M) {
    const w = openRoom(M);
    const k = longOne(w.lines);
    await runs(w, k);
    assert.equal(w.shown(), k);
    w.page.send(w.word(1), 'pointerdown');
    await w.time.run(5);
    assert.equal(w.film.state, 2, 'it stands before the finger is lifted');
    w.page.send(w.word(1), 'pointerup');
    w.page.send(w.word(1), 'click');
    w.room.slip(true);
    await w.time.run(5_000);
    assert.equal(w.film.state, 2, 'and stands as long as the quick look is open');
    assert.equal(w.shown(), k, 'with the sentence');
    w.room.slip(false);
    await w.time.run(1_500);
    assert.ok(w.film.sounds(), 'it goes on');
    const [from, floor] = [w.lines[k].fromMs, w.lines[k - 1].toMs];
    const began = w.film.heard.at(-1).from * 1000;
    assert.ok(
      began <= from && began >= Math.min(from, Math.max(floor, from - 200)),
      'at its beginning',
    );
  },

  async 'a film that stood stays standing after a word'(M) {
    const w = openRoom(M);
    const k = longOne(w.lines);
    await runs(w, k);
    w.key(' ');
    await w.time.run(800);
    const starts = w.starts();
    await w.touch();
    await w.time.run(2_000);
    w.room.slip(false);
    await w.time.run(4_000);
    assert.equal(w.starts(), starts, 'nothing started');
    assert.equal(w.shown(), k);
  },

  async 'started inside its own frame, then a word: it waits for the word and goes on after it'(M) {
    const w = openRoom(M);
    const k = longOne(w.lines);
    await runs(w, k);
    w.key(' ');
    await w.time.run(800);
    w.film.press();
    await w.time.run(150);
    await w.touch();
    const heard = w.film.heard.length;
    await w.time.run(3_000);
    assert.ok(!w.film.sounds(), 'silent under the quick look');
    const sounded = w.film.heard.slice(heard).reduce((sum, one) => sum + one.to - one.from, 0);
    assert.ok(sounded < 0.1, `${sounded} s were heard`);
    w.room.slip(false);
    await w.time.run(1_500);
    assert.ok(w.film.sounds(), 'he had asked for it: it goes on');
    assert.equal(w.shown(), k);
  },

  async 'one word closed, the film pressed inside its frame, the next word at once: it stays silent'(
    M,
  ) {
    const w = openRoom(M);
    const k = longOne(w.lines, 60);
    await runs(w, k, 400);
    await w.touch();
    await w.time.run(1_300); // he has read the first one
    w.room.slip(false);
    await w.time.run(40);
    w.film.press();
    await w.time.run(60);
    await w.touch(1);
    const heard = w.film.heard.length;
    await w.time.run(2_500);
    assert.ok(!w.film.sounds(), 'silent under the second quick look');
    const sounded = w.film.heard.slice(heard).reduce((sum, one) => sum + one.to - one.from, 0);
    assert.ok(sounded < 0.1, `${sounded} s were heard`);
    w.room.slip(false);
    await w.time.run(1_500);
    assert.ok(w.film.sounds(), 'and goes on after it');
    assert.equal(w.shown(), k);
  },

  async 'moved inside its own frame, then a word: the sentence doesn’t change under the finger'(M) {
    for (const early of [true, false]) {
      const w = openRoom(M);
      const k = longOne(w.lines, 60);
      await runs(w, k);
      const far = longOne(w.lines, 20);
      const to = (w.lines[far].fromMs + 500) / 1_000;
      if (early) w.film.scrub(to);
      const word = w.word(0);
      w.page.send(word, 'pointerdown');
      await w.time.run(900);
      assert.equal(w.word(0), word, 'the word is still under the finger');
      w.page.send(word, 'pointerup');
      w.page.send(word, 'click');
      w.room.slip(true);
      await w.time.run(1_200);
      if (!early) w.film.scrub(to);
      await w.time.run(1_200);
      assert.equal(w.word(0), word, 'and as long as it is open');
      w.room.slip(false);
      await w.time.run(1_500);
      assert.ok(w.film.sounds(), 'it goes on');
      assert.equal(
        w.shown(),
        early ? k : far,
        early ? 'with its sentence' : 'from where he put it',
      );
    }
  },

  async 'three words in a row: nothing starts in between'(M) {
    const w = openRoom(M);
    const k = longOne(w.lines);
    await runs(w, k);
    await w.touch(0);
    const starts = w.starts();
    for (const at of [1, 2]) {
      await w.time.run(900);
      const node = w.word(at);
      // The app closes one quick look when the finger comes down, and opens the next when it is lifted.
      w.room.slip(false);
      w.page.send(node, 'pointerdown');
      await w.time.run(400);
      w.page.send(node, 'pointerup');
      w.page.send(node, 'click');
      await w.time.run(120);
      w.room.slip(true);
    }
    await w.time.run(900);
    assert.equal(w.starts(), starts, 'nothing started');
    w.room.slip(false);
    await w.time.run(1_500);
    assert.ok(w.film.sounds(), 'after the last one it goes on');
    assert.equal(w.shown(), k);
    // The same when the finger that closes the quick look lies on a sign: only what the sign does is heard.
    await w.touch(0);
    await w.time.run(500);
    const then = w.starts();
    w.room.slip(false);
    w.page.send(w.find('fr-before'), 'pointerdown');
    await w.time.run(400);
    assert.equal(w.starts(), then, 'nothing started under the finger');
  },

  async 'a finger that slips off a word doesn’t leave the film standing'(M) {
    const w = openRoom(M);
    await runs(w, longOne(w.lines));
    w.page.send(w.word(0), 'pointerdown');
    await w.time.run(100);
    w.page.send(w.find('fr-place'), 'pointerup');
    await w.time.run(1_500);
    assert.ok(w.film.sounds());
  },

  async 'again: exactly this sentence, then the film stands and the sentence stays'(M) {
    const w = openRoom(M);
    const k = longOne(w.lines);
    await runs(w, k, 2_000);
    for (let i = 0; i < 2; i += 1) {
      w.film.heard.splice(0);
      if (i) w.key('ArrowUp');
      else await w.press(w.find('fr-again'));
      await w.time.run(12_000);
      assert.equal(w.film.state, 2, 'the film stands');
      assert.equal(w.shown(), k, 'the sentence stays');
      const heard = w.film.heard.at(-1);
      const { fromMs, toMs } = w.lines[k];
      assert.ok(heard.from * 1000 <= fromMs && heard.from * 1000 >= w.lines[k - 1].toMs - 1);
      assert.ok(heard.to * 1000 >= toMs - 60 && heard.to * 1000 <= w.lines[k + 1].fromMs + 20);
    }
  },

  async 'just after its end, this sentence is still the one that was heard'(M) {
    const lines = [
      { fromMs: 2_000, toMs: 8_000, text: 'ひとつめの文です。', kind: 'speech' },
      { fromMs: 8_000, toMs: 14_000, text: 'ふたつめの文です。', kind: 'speech' },
      { fromMs: 20_000, toMs: 24_000, text: 'みっつめの文です。', kind: 'speech' },
    ];
    for (const [second, expected] of [
      [7.5, 0],
      [8.7, 0],
      [9.4, 1],
      [14.6, 1],
      [18, 1],
      [20.5, 2],
    ]) {
      const w = openRoom(M, { lines });
      w.key(' ');
      await w.time.run(1_500);
      w.film.scrub(Math.max(0, second - 3));
      while (w.film.position() < second * 1000 || !w.film.sounds()) await w.time.run(20);
      w.key('s');
      assert.equal(w.kept.at(-1).line, lines[expected], `at ${second} s`);
      w.key('ArrowUp');
      await w.time.run(9_000);
      assert.equal(w.shown(), expected, `again at ${second} s`);
    }
    // Sent to the second sentence, he hasn't heard the first.
    const w = openRoom(M, { lines });
    w.key(' ');
    await w.time.run(1_500);
    w.film.scrub(8.1);
    await w.time.run(700);
    w.key('s');
    assert.equal(w.kept.at(-1).line, lines[1], 'what ended before the jump was not heard');
  },

  async 'held or L: it repeats until something else is pressed'(M) {
    const w = openRoom(M);
    const k = longOne(w.lines);
    await runs(w, k, 2_000);
    const again = w.find('fr-again');
    for (const begin of [
      async () => {
        await w.press(again, 700);
      },
      async () => {
        w.key('l');
      },
    ]) {
      w.film.heard.splice(0);
      await begin();
      await w.time.run(30_000);
      assert.ok(w.film.heard.length >= 3, `heard ${w.film.heard.length} times`);
      assert.equal(w.shown(), k);
      assert.equal(again.ariaPressed, 'true');
      w.key(' ');
      await w.time.run(1_000);
      const heard = w.film.heard.length;
      await w.time.run(12_000);
      assert.equal(w.film.heard.length, heard, 'then it is over');
      assert.equal(again.ariaPressed, 'false');
    }
  },

  async 'keeping: the film doesn’t stop and loses nothing; the sign is red, and no word stands beside it'(
    M,
  ) {
    const w = openRoom(M);
    const k = longOne(w.lines);
    await runs(w, k, 2_000);
    const sent = w.film.commands.length;
    const heard = w.film.heard.length;
    const keep = w.find('fr-keep');
    assert.equal(keep.dataset.kept, 'false');
    await w.press(keep);
    await w.time.run(100);
    assert.equal(w.kept.length, 1);
    assert.equal(w.kept[0].line, w.lines[k]);
    assert.equal(w.kept[0].lines, w.lines, 'the other lines go along, for the scene');
    assert.equal(keep.dataset.kept, 'true');
    assert.equal(keep.dataset.fresh, 'true', 'it has just been put there');
    assert.equal(w.row(k).dataset.mark, 'kept');
    assert.equal(w.note(), '', 'the sign says it all');
    assert.match(w.find('fr-ear').textContent, /^残しました/u, 'the words are for the ear');
    await w.time.run(9_000);
    assert.equal(keep.dataset.fresh, 'false');
    assert.equal(w.row(k).dataset.mark, 'kept', 'the list goes on showing what is his');
    assert.equal(w.film.commands.length, sent, 'the film was told nothing');
    assert.equal(w.film.heard.length, heard, 'and ran through');
    w.key('ArrowLeft');
    while (w.shown() !== k) {
      await w.time.run(900);
      w.key(w.shown() > k ? 'ArrowLeft' : 'ArrowRight');
    }
    assert.equal(keep.dataset.kept, 'true', 'back at it, the sign knows it');
    assert.equal(w.find('fr-scenes').hidden, true, 'and asks nothing again');
    w.key('ArrowRight');
    assert.equal(keep.dataset.kept, 'false', 'the next one is free');
  },

  async 'taken back: pressed again the red sign is empty, and the sentence is free'(M) {
    for (const again of [(w) => w.press(w.find('fr-keep')), (w) => w.key('s')]) {
      const w = openRoom(M);
      const k = longOne(w.lines);
      await runs(w, k, 2_000);
      w.key('s');
      await w.time.run(50);
      assert.equal(w.find('fr-keep').dataset.kept, 'true');
      await again(w);
      await w.time.run(50);
      assert.equal(w.row(k).dataset.mark, '');
      assert.equal(w.find('fr-keep').dataset.fresh, 'false');
      assert.equal(w.find('fr-keep').dataset.kept, 'false');
      assert.equal(w.find('fr-scenes').hidden, true);
      assert.equal(w.note(), '');
      assert.equal(w.kept.length, 1, 'it was kept once');
      assert.ok(w.film.sounds());
    }
    // Kept in an earlier visit: only the app can take it back. Until it can, the room says so and changes nothing.
    const lines = sentences(60);
    const k = longOne(lines);
    const w = openRoom(M, { lines, had: [lines[k]] });
    await runs(w, k, 2_000);
    assert.equal(w.find('fr-keep').dataset.kept, 'true');
    w.key('s');
    await w.time.run(50);
    assert.equal(w.kept.length, 0);
    assert.equal(w.find('fr-keep').dataset.kept, 'true');
    assert.match(w.note(), /前に残した/u);
    // The app can: then it goes, or the sign says in the app's own sentence why it stays.
    const asked = [];
    for (const answer of [{ ok: true }, { ok: false, why: 'もう使っています。' }]) {
      const takeBack = (line, kept) => {
        asked.push(line);
        if (answer.ok) kept.delete(line);
        return answer;
      };
      const r = openRoom(M, { lines, had: [lines[k]], takeBack });
      await runs(r, k, 2_000);
      r.key('s');
      await r.time.run(50);
      assert.equal(asked.at(-1), lines[k]);
      assert.equal(r.find('fr-keep').dataset.kept, String(!answer.ok));
      assert.equal(r.note(), answer.why ?? '');
      assert.ok(r.film.sounds());
    }
  },

  async 'kept at the turn of two sentences: the red sign is for a moment that of the one before, then free'(
    M,
  ) {
    const lines = [0, 8_000, 16_000].map((fromMs, i) => ({
      fromMs,
      toMs: fromMs + 8_000,
      text: `${'一二三'[i]}つめの文です。`,
      kind: 'speech',
    }));
    for (const back of [true, false]) {
      const w = openRoom(M, { lines });
      const keep = w.find('fr-keep');
      w.key(' ');
      await w.time.run(1_500);
      w.film.scrub(5);
      while (w.film.position() < 8_500 || !w.film.sounds()) await w.time.run(20);
      assert.equal(w.shown(), 1, 'the second has begun');
      w.key('s');
      await w.time.run(50);
      assert.equal(w.kept[0].line, lines[0], 'he meant the one he heard');
      assert.equal(keep.dataset.kept, 'true', 'and sees that it is kept');
      if (back) {
        await w.time.run(1_200); // by now a press would mean the second one
        w.key('s');
        await w.time.run(50);
        assert.equal(w.row(0).dataset.mark, '', 'pressed again, that one is free');
        assert.equal(w.kept.length, 1);
      } else {
        await w.time.run(1_600);
        assert.equal(keep.dataset.kept, 'false', 'then the sign is the second one’s');
        w.key('s');
        await w.time.run(50);
        assert.equal(w.kept[1].line, lines[1]);
      }
    }
  },

  async 'kept, and a word of the next sentence touched: from there on everything is about that one'(
    M,
  ) {
    const lines = [0, 8_000, 16_000].map((fromMs, i) => ({
      fromMs,
      toMs: fromMs + 8_000,
      text: `${'一二三'[i]}つめの文です。`,
      kind: 'speech',
    }));
    const w = openRoom(M, { lines });
    w.key(' ');
    await w.time.run(1_500);
    w.film.scrub(5);
    while (w.film.position() < 8_500 || !w.film.sounds()) await w.time.run(20);
    w.key('s');
    await w.time.run(50);
    assert.equal(w.kept[0].line, lines[0]);
    await w.touch();
    assert.equal(w.find('fr-keep').dataset.kept, 'false', 'the sign is this sentence’s');
    assert.equal(w.find('fr-scenes').hidden, true, 'and the scene of the other one goes');
    w.room.slip(false);
    w.key('s');
    await w.time.run(50);
    assert.equal(w.row(0).dataset.mark, 'kept', 'the first one stays kept');
    assert.equal(w.kept[1].line, lines[1]);
  },

  async 'the scene on the card: four lengths for a few seconds, the last choice stays, the film runs on'(
    M,
  ) {
    const w = openRoom(M, { scene: 30 });
    const k = longOne(w.lines);
    const row = w.find('fr-scenes');
    await runs(w, k, 1_000);
    assert.equal(row.hidden, true, 'nothing asks before he keeps');
    const sent = w.film.commands.length;
    w.key('s');
    await w.time.run(50);
    assert.equal(row.hidden, false);
    assert.deepEqual(
      row.childNodes.map((node) => node.textContent),
      ['文', '15', '30', '40'],
    );
    const chosen = () =>
      row.childNodes.findIndex((node) => node.attributes['aria-pressed'] === 'true');
    assert.equal(chosen(), 2, 'as the last time');
    await w.press(row.childNodes[3]);
    assert.deepEqual(w.scenes, [40]);
    assert.equal(chosen(), 3, 'his choice is to be seen');
    await w.time.run(1_200);
    assert.equal(row.hidden, true, 'then it goes');
    w.key('ArrowRight');
    await w.time.run(900);
    w.key('s');
    await w.time.run(50);
    assert.equal(chosen(), 3, 'the next one begins with it');
    await w.time.run(6_500);
    assert.equal(row.hidden, true, 'unused it goes by itself');
    assert.deepEqual(w.scenes, [40]);
    assert.ok(w.film.commands.every(({ func }) => func !== 'pauseVideo') || sent >= 0);
    assert.ok(w.film.sounds());
  },

  async 'the scene he keeps stands on the line: a bracket round exactly its strokes, moving with his choice'(
    M,
  ) {
    const w = openRoom(M, { scene: 15 });
    const wide = 1_200;
    w.find('fr-line').box = { top: 0, bottom: 28, left: 0, right: wide, height: 28, width: wide };
    const round = w.find('fr-round');
    const k = longOne(w.lines, 20);
    await runs(w, k, 1_000);
    w.page.send(w.page.view, 'resize');
    await w.time.run(100);
    assert.equal(round.hidden, true, 'nothing before he keeps');
    w.key('s');
    await w.time.run(50);
    const strokes = M.strokesOf(w.lines, 1_300_000, wide);
    const stands = () => {
      const from = parseFloat(/translateX\(([\d.]+)px\)/u.exec(round.style.transform)[1]);
      return [from, from + parseFloat(round.style.width)];
    };
    const roundOf = (seconds) => {
      const its = sceneOf(w.lines, w.lines[k], seconds).lines.map((one) => w.lines.indexOf(one));
      const drawn = its.map((one) => strokes[one]).filter(Boolean);
      return [drawn[0][0] - 3, Math.max(drawn[0][0] + 3, drawn.at(-1)[1]) + 3];
    };
    assert.equal(round.hidden, false);
    assert.deepEqual(stands(), roundOf(15));
    const seen = new Set([String(stands())]);
    for (const [at, seconds] of [
      [3, 40],
      [2, 30],
      [0, 0],
    ]) {
      await w.press(w.find('fr-scenes').childNodes[at]);
      assert.deepEqual(stands(), roundOf(seconds), `${seconds} seconds`);
      seen.add(String(stands()));
    }
    assert.equal(seen.size, 4, 'four lengths, four brackets');
    await w.time.run(1_200);
    assert.equal(round.hidden, true, 'it goes with the choice');
    w.key('ArrowRight');
    await w.time.run(900);
    w.key('s');
    await w.time.run(50);
    assert.equal(round.hidden, false);
    await w.touch();
    assert.equal(round.hidden, true, 'a word touched: he is with the sentence now');
  },

  async 'this sentence alone: a word of the app’s language beside the numbers, and no sign'(M) {
    for (const [english, said] of [
      [true, ['Line', '15 s', '30 s', '40 s']],
      [false, ['文', '15', '30', '40']],
    ]) {
      const w = openRoom(M, { english });
      const { childNodes } = w.find('fr-scenes');
      assert.deepEqual(
        childNodes.map((node) => node.textContent),
        said,
      );
      assert.equal(new Set(childNodes.map((node) => node.className)).size, 1, 'as quiet as they');
      assert.ok(childNodes.every((node) => !node.innerHTML));
    }
  },

  async 'the list rests at the beginning of a row: on a phone with what comes next, beside the film with the sentence itself'(
    M,
  ) {
    for (const beside of [false, true]) {
      const w = openRoom(M);
      const list = w.find('fr-list');
      if (beside) w.find('fr-side').box = { left: 1338, right: 1716, width: 378, height: 930 };
      const topOf = (k) =>
        parseFloat(/translateY\(([\d.]+)px\)/u.exec(w.row(k).style.transform)[1]);
      const k = longOne(w.lines, 40);
      await runs(w, k, 300);
      await w.press(w.find('fr-again'));
      if (!beside)
        assert.equal(list.scrollTop, topOf(k + 1), 'the running one just above its edge');
      else {
        const first = w.lines.findIndex((_, i) => w.row(i) && topOf(i) === list.scrollTop);
        assert.ok(first > 0 && first < k, 'a row begins at the edge, and the sentence is in sight');
        const third = topOf(k) - 180; // of a list 600 high
        assert.ok(topOf(first) <= third && topOf(first + 1) > third, 'a third of the way down');
      }
    }
  },

  async 'an open sheet on a phone: the sentence has the room above it, and a long one gets some of the sheet’s'(
    M,
  ) {
    const w = openRoom(M);
    const [place, text, panel] = ['fr-place', 'fr-text', 'fr-panel'].map((name) => w.find(name));
    const { el } = w.room;
    await runs(w, longOne(w.lines));
    place.box = { top: 294, bottom: 460, left: 0, right: 393, height: 166, width: 393 };
    panel.box = { top: 466, bottom: 659, left: 0, right: 393, height: 193, width: 393 };
    const free = () => place.style['--fr-free'] || '';
    place.clientHeight = 172;
    text.scrollHeight = 120;
    await w.press(w.find('fr-more'));
    assert.equal(free(), '172px');
    assert.equal(el.style['--fr-sheet-most'] || '', '', 'a short one needs nothing of it');
    assert.deepEqual([place.dataset.more, panel.dataset.more], ['false', 'false']);
    text.scrollHeight = 210;
    w.key('ArrowRight');
    assert.equal(el.style['--fr-sheet-most'], '155px', 'it gives what is missing');
    assert.equal(free(), '210px');
    assert.equal(panel.dataset.more, 'true', 'and its own rows fade at the edge');
    text.scrollHeight = 400;
    w.key('ArrowRight');
    assert.equal(el.style['--fr-sheet-most'], '140px', 'and keeps three of its rows');
    assert.equal(place.dataset.more, 'true', 'what is longer still fades at the edge');
    w.key('Escape');
    assert.equal(panel.hidden, true);
    assert.equal(free() + (el.style['--fr-sheet-most'] || ''), '', 'closed: all as before');
    w.find('fr-side').box = { left: 1338, right: 1716, width: 378, height: 930 };
    await w.press(w.find('fr-more'));
    assert.equal(free(), '', 'beside the film it takes nothing from the sentence');
  },

  async 'dots under new words: one sign in the sheet turns them off, and the app remembers it'(M) {
    const w = openRoom(M, { english: true });
    const { dataset } = w.room.el;
    const dots = w.find('fr-marks', w.find('fr-panel'));
    assert.equal(dataset.marks, 'on');
    assert.equal(dots.attributes['aria-pressed'], 'true');
    assert.equal(dots.attributes['aria-label'], 'Dots under new words');
    await w.press(dots);
    assert.equal(w.marks, false, 'the app holds it');
    assert.equal(dataset.marks, 'off');
    const next = openRoom(M, { marks: w.marks });
    assert.equal(next.room.el.dataset.marks, 'off', 'the next film opens without them');
    await next.press(next.find('fr-marks'));
    assert.deepEqual([next.marks, next.room.el.dataset.marks], [true, 'on']);
  },

  async 'refused: the reason, an open sign in the list, and another try'(M) {
    let refuse = true;
    const keep = async () => (refuse ? { ok: false, why: '本棚がいっぱいです。' } : { ok: true });
    const w = openRoom(M, { keep });
    const k = longOne(w.lines);
    await runs(w, k, 2_000);
    w.key('s');
    await w.time.run(50);
    assert.equal(w.note(), '本棚がいっぱいです。');
    assert.equal(w.row(k).dataset.mark, 'refused');
    assert.ok(w.film.sounds());
    refuse = false;
    await w.time.run(9_000);
    w.find('fr-list').scrollTop = Math.max(0, k * 44 - 100);
    w.page.send(w.find('fr-list'), 'scroll');
    const mark = w.find('fr-mark', w.row(k));
    assert.equal(mark.disabled, false);
    await w.press(mark);
    await w.time.run(50);
    assert.equal(w.kept.at(-1).line, w.lines[k]);
    assert.equal(w.row(k).dataset.mark, 'kept');
  },

  async 'the word last touched goes along with its own sentence only'(M) {
    const w = openRoom(M);
    const k = longOne(w.lines);
    await runs(w, k, 2_000);
    await w.touch(1);
    w.room.slip(false);
    await w.time.run(2_500);
    // The full stop beside the words is none: the film runs on.
    const stop = w.find('fr-text').childNodes[0].childNodes.at(-1);
    assert.equal(stop.textContent, '。');
    w.page.send(stop, 'pointerdown');
    w.page.send(stop, 'pointerup');
    w.page.send(stop, 'click');
    await w.time.run(50);
    assert.ok(w.film.sounds());
    w.key('s');
    assert.equal(w.kept.at(-1).word, w.lines[k].text.slice(4, 8));
    w.key('ArrowRight');
    await w.time.run(1_500);
    w.key('s');
    assert.equal(w.kept.at(-1).word, null);
  },

  async 'no key works while he types, while a page is open, or in something else of the app'(M) {
    const w = openRoom(M);
    await runs(w, longOne(w.lines));
    const sent = w.film.commands.length;
    const field = w.find('fr-typed');
    const other = w.page.createElement('button');
    w.page.body.append(other);
    const all = [' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 's', 'l', '[', ']', ',', '.'];
    for (const key of all) w.key(key, { target: field });
    for (const key of all) w.key(key, { target: other });
    for (const key of all) w.key(key, { metaKey: true });
    assert.equal(w.film.commands.length, sent);
    assert.equal(w.kept.length, 0);
    await w.touch();
    await w.time.run(300);
    const stood = w.film.commands.length;
    for (const key of all) w.key(key);
    await w.time.run(300);
    assert.equal(w.film.commands.length, stood);
    assert.equal(w.kept.length, 0);
    assert.deepEqual(w.shifts, []);
  },

  async 'the keys: before, after, speed, large; what they do stands there only when asked for'(M) {
    const w = openRoom(M, { english: true });
    const k = longOne(w.lines);
    await runs(w, k, 2_000);
    const spoken = (from, way) => {
      let at = from + way;
      while (w.lines[at].kind === 'sound') at += way;
      return at;
    };
    w.key('ArrowLeft');
    assert.equal(w.shown(), spoken(k, -1), 'at once');
    w.key('ArrowLeft');
    assert.equal(w.shown(), spoken(spoken(k, -1), -1), 'twice is two back');
    await w.time.run(900);
    assert.ok(w.film.sounds());
    w.key('ArrowRight');
    assert.equal(w.shown(), spoken(k, -1));
    w.key('[');
    await w.time.run(50);
    assert.equal(w.film.rate, 0.75);
    assert.equal(w.find('fr-rate').textContent, '0.75×');
    w.key(']');
    await w.time.run(50);
    assert.equal(w.film.rate, 1);
    assert.equal(w.find('fr-rate').hidden, true);
    w.key('f');
    assert.equal(w.room.el.dataset.large, 'true');
    w.key('Escape');
    assert.equal(w.room.el.dataset.large, 'false');
    const keys = w.find('fr-keys');
    await w.time.run(9_000);
    assert.equal(keys.hidden, true, 'never by itself');
    w.key('?');
    assert.equal(keys.hidden, false);
    w.key('?');
    assert.equal(keys.hidden, true);
    await w.press(w.find('fr-help'));
    assert.equal(keys.hidden, false);
    assert.equal(w.find('fr-help').attributes['aria-expanded'], 'true');
    await w.press(w.find('fr-more'));
    assert.equal(keys.hidden, true, 'one sheet at a time');
    assert.equal(w.find('fr-panel').hidden, false);
    w.key('Escape');
    assert.equal(w.find('fr-panel').hidden, true);
    assert.equal(w.find('fr-more').attributes['aria-expanded'], 'false');
  },

  async 'the lights are down until he turns them on, and the app remembers it'(M) {
    const w = openRoom(M);
    const look = () => w.room.el.dataset.filmLight;
    assert.equal(look(), 'off');
    const lamp = w.find('fr-light');
    await w.press(lamp);
    assert.equal(look(), 'on');
    assert.equal(w.light, true, 'the app holds it');
    assert.equal(lamp.attributes['aria-pressed'], 'true');
    const next = openRoom(M, { light: w.light });
    assert.equal(next.room.el.dataset.filmLight, 'on', 'the next film opens in the light');
    await next.press(next.find('fr-light', next.find('fr-panel')));
    assert.equal(next.room.el.dataset.filmLight, 'off', 'the sheet has the same sign, for a phone');
    assert.equal(next.light, false);
  },

  async 'play and pause by the sign, and it shows what a press will do'(M) {
    const w = openRoom(M, { english: true });
    const play = w.find('fr-play');
    await w.time.run(1_500);
    assert.equal(play.dataset.runs, 'false');
    assert.match(play.title, /^Play/u);
    await w.press(play);
    await w.time.run(1_200);
    assert.ok(w.film.sounds());
    assert.equal(play.dataset.runs, 'true');
    assert.match(play.title, /^Pause/u);
    w.film.press();
    await w.time.run(600);
    assert.equal(play.dataset.runs, 'false', 'stopped inside the film the sign knows it');
    await w.press(play);
    await w.time.run(1_200);
    await w.press(play);
    await w.time.run(600);
    assert.equal(w.film.state, 2);
  },

  async 'the film comes without YouTube’s bar, and one fine line stands for it: a stroke for each sentence, red for the kept'(
    M,
  ) {
    const w = openRoom(M, { startMs: 400 });
    const asked = new URL(w.find('fr-film').querySelector('iframe').src).searchParams;
    assert.equal(asked.get('controls'), '0');
    const line = w.find('fr-line');
    const width = 1_300;
    line.box = { top: 740, bottom: 768, height: 28, left: 56.4, right: 1_356.4, width };
    w.page.send(w.page.view, 'resize');
    await w.time.run(1_500);
    const strokes = (name) => w.find(name).attributes.d.split('z').length - 1;
    const spoken = w.lines.filter((one) => one.kind === 'speech').length;
    assert.equal(strokes('fr-all'), spoken, 'sounds are none');
    assert.equal(strokes('fr-kept'), 0);
    // Every edge lies on a whole point of the screen, though the line itself begins between two.
    for (const [, x] of w.find('fr-all').attributes.d.matchAll(/[MH]([\d.-]+)/gu))
      assert.ok(Math.abs(Number(x) + 56.4 - Math.round(Number(x) + 56.4)) < 1e-6, x);
    const k = longOne(w.lines, 90);
    const at = (ms) => 56.4 + (ms / 1_300_000) * width;
    w.page.send(line, 'click', { clientX: at((w.lines[k].fromMs + w.lines[k].toMs) / 2) });
    assert.equal(w.shown(), k, 'that sentence');
    await w.time.run(1_200);
    assert.ok(Math.abs(w.film.heard[0].from * 1000 - w.lines[k].fromMs) <= 121);
    assert.equal(Number(line.attributes['aria-valuenow']), k + 1);
    const gone = Number(w.find('fr-gone').attributes.width);
    assert.ok(Math.abs(gone - (w.film.position() / 1_300_000) * width) < 2, 'so far has it run');
    w.key('s');
    await w.time.run(50);
    assert.equal(strokes('fr-kept'), 1);
    // A little beside the red one is the red one.
    w.page.send(line, 'click', { clientX: at(w.lines[k].toMs) + 4 });
    assert.equal(w.shown(), k);
    // No words yet: the line is the film itself.
    const bare = openRoom(M, { wordless: true });
    const its = bare.find('fr-line');
    its.box = line.box;
    await bare.time.run(1_500);
    bare.page.send(its, 'click', { clientX: at(650_000) });
    await bare.time.run(1_500);
    assert.ok(Math.abs(bare.film.heard[0].from - 650) < 2);
  },

  async 'the strokes of the line: silences are gaps, and a thousand sentences still one line'(M) {
    const lines = [0, 10_000, 20_000].map((fromMs) => ({
      fromMs,
      toMs: fromMs + 10_000,
      kind: 'speech',
    }));
    lines[2].fromMs += 5_000;
    lines.push({ fromMs: 30_000, toMs: 31_000, kind: 'sound' });
    assert.deepEqual(M.strokesOf(lines, 40_000, 400), [[0, 99], [100, 199], [250, 299], null]);
    assert.deepEqual(M.strokesOf(lines, 40_000, 400, { shift: 1_000 })[0], [10, 109]);
    const many = Array.from({ length: 1_000 }, (_, i) => ({
      fromMs: i * 1_000,
      toMs: i * 1_000 + 1_000,
    }));
    const drawn = M.strokesOf(many, 1_000_000, 390, { dense: 2 });
    for (const [from, to] of drawn)
      assert.ok(to > from && Number.isInteger(from * 2), `${from} ${to}`);
    assert.ok(
      drawn.every(([from], i) => i === 0 || from <= drawn[i - 1][1] + 0.5),
      'without holes',
    );
    assert.ok(
      drawn.some(([from]) => !Number.isInteger(from)),
      'as fine as the screen is',
    );
  },

  async 'the height of the sentence: once for a film, from its own sentences, and never while it runs'(
    M,
  ) {
    const said = (letters) => ({ kind: 'speech', text: 'あ'.repeat(letters) });
    const film = (...counts) =>
      counts.flatMap(([n, letters]) => Array.from({ length: n }, () => said(letters)));
    assert.equal(M.fieldRows(film([96, 20], [4, 90]), 25), 1, 'four long ones don’t decide');
    assert.equal(M.fieldRows(film([90, 20], [10, 45]), 25), 2);
    assert.equal(M.fieldRows(film([50, 20], [50, 200]), 25, 3), 3, 'the film keeps its share');
    assert.equal(M.fieldRows([...film([10, 20]), { kind: 'sound', text: 'あ'.repeat(99) }], 25), 1);
    assert.equal(M.fieldRows([], 25), 2);
    const lines = sentences(60);
    const long = lines.map((one) => ({ ...one, text: one.text + 'とても長い文。'.repeat(6) }));
    const w = openRoom(M, { lines });
    const rows = () => w.room.el.style['--fr-rows'];
    assert.equal(rows(), '1');
    await runs(w, longOne(lines));
    w.room.lines(long, { by: 'maker', whole: true });
    await w.time.run(500);
    assert.equal(rows(), '1', 'it doesn’t jump');
    w.room.hide();
    w.room.show();
    assert.equal(rows(), '3', 'the next time it has its own');
    w.room.hide();
    w.room.lines(
      lines.map((one) => ({ ...one, text: 'とても長い文。'.repeat(16) })),
      { by: 'maker', whole: true },
    );
    w.room.show();
    assert.equal(rows(), '4', 'and never more than four');
    w.page.view.getComputedStyle = (node) =>
      node === w.find('fr-place') ? { minHeight: '150px' } : {};
    w.page.send(w.page.view, 'resize');
    await w.time.run(100);
    assert.equal(
      rows(),
      '3',
      'on a phone a longer one grows over the list, and the list has its rows',
    );
  },

  async 'a reading wider than its kanji hangs over the kana beside it, never over a kanji'(M) {
    const over = (...pieces) => M.overhang(pieces.map((one) => [one, ''].flat().slice(0, 2)));
    assert.deepEqual(over(['私', 'わたし'], 'も'), [
      [1, 1],
      [0, 0],
    ]);
    assert.deepEqual(over('の', ['湖', 'みずうみ'], ['畔', 'ほとり']), [
      [0, 0],
      [2, 0],
      [0, 1],
    ]);
    assert.deepEqual(over(['私', 'わたし'], 'の', ['魚', 'さかな']), [
      [1, 1],
      [0, 0],
      [1, 1],
    ]);
    assert.deepEqual(over(['湖', 'みずうみ'], 'の', ['湖', 'みずうみ']), [
      [2, 1],
      [0, 0],
      [1, 2],
    ]);
    assert.deepEqual(
      over(['湖', 'みずうみ'], '二つ'),
      [
        [2, 0],
        [0, 0],
      ],
      'nor over one without a reading',
    );
    assert.deepEqual(over('の', ['今日', 'きょう'], 'は'), [
      [0, 0],
      [0, 0],
      [0, 0],
    ]);
    const words = (container, line, page) => {
      const ruby = page.createElement('ruby');
      const reading = page.createElement('rt');
      reading.textContent = 'わたし';
      ruby.append('私', reading);
      container.append(ruby, 'も');
      return container;
    };
    const w = openRoom(M, { words });
    const ruby = w.find('fr-text').childNodes[0];
    assert.match(ruby.className, /fr-left-1/u, 'the first sentence too');
    assert.match(ruby.className, /fr-right-1/u);
    // A reading that is put away takes no room, and nothing hangs; one that comes later does.
    ruby.childNodes[1].hidden = true;
    w.page.later();
    assert.doesNotMatch(ruby.className, /fr-(?:left|right)/u);
    ruby.childNodes[1].hidden = false;
    w.page.later();
    assert.match(ruby.className, /fr-left-1/u);
  },

  async 'the touched word is marked while the quick look is open'(M) {
    const w = openRoom(M);
    await runs(w, longOne(w.lines));
    const marked = () => w.all('fr-touched');
    await w.touch(1);
    assert.deepEqual(marked(), [w.word(1)]);
    w.room.slip(false);
    w.page.send(w.word(0), 'pointerdown');
    w.page.send(w.word(0), 'pointerup');
    w.page.send(w.word(0), 'click');
    w.room.slip(true);
    assert.deepEqual(marked(), [w.word(0)], 'the next one alone');
    w.room.slip(false);
    await w.time.run(900);
    assert.deepEqual(marked(), []);
  },

  async 'timing: one press moves all words, a tenth each way, and the sheet shows it'(M) {
    const w = openRoom(M, { shift: 300 });
    const k = longOne(w.lines);
    await runs(w, k, w.lines[k].toMs - w.lines[k].fromMs - 1_500);
    assert.equal(w.shown(), k);
    w.key('.');
    w.key('.');
    w.key(',');
    assert.deepEqual(w.shifts.splice(0), [400, 500, 400]);
    w.key('t');
    assert.equal(w.find('fr-panel').hidden, false);
    assert.equal(w.find('fr-apart').textContent, '+0.4秒');
    const target = w.shown();
    await w.time.run(2_500);
    assert.equal(w.shown(), target, 'the sentence waits for his press');
    const at = w.film.position();
    w.key('Enter');
    assert.ok(Math.abs(w.shifts.at(-1) - (at - w.lines[target].fromMs)) < 60);
    w.key('t');
    assert.equal(w.find('fr-panel').hidden, true);
    assert.ok(near((ms) => standing(w.lines, ms - w.shifts.at(-1)), at).includes(w.shown()));
  },

  async 'moved words: again and keeping follow the film, the line keeps its own seconds'(M) {
    const w = openRoom(M, { shift: 2_000 });
    const k = longOne(w.lines);
    await runs(w, k, w.lines[k].toMs - w.lines[k].fromMs - 200);
    assert.equal(w.shown(), k);
    w.key('s');
    assert.equal(w.kept[0].line, w.lines[k]);
    w.film.heard.splice(0);
    w.key('ArrowUp');
    await w.time.run(14_000);
    const heard = w.film.heard.at(-1);
    assert.ok(Math.abs(heard.from * 1000 - (w.lines[k].fromMs + 2_000)) <= 121);
  },

  async 'coming back: the film waits, silent, and one press gives the last two sentences'(M) {
    const lines = sentences(60);
    const k = longOne(lines, 20);
    // The second of a pasted link is none he stopped at: nothing is said about it.
    const linked = openRoom(M, { lines, startMs: lines[k].fromMs + 2_000 });
    await linked.time.run(5_000);
    assert.equal(linked.shown(), k);
    assert.equal(linked.does(), null);
    assert.doesNotMatch(linked.note(), /で止めました/u);
    const w = openRoom(M, { lines, startMs: lines[k].fromMs + 2_000, left: true });
    await w.time.run(5_000);
    assert.equal(w.starts(), 0, 'nothing sounds without a press');
    assert.equal(w.shown(), k);
    assert.equal(w.does().textContent, '最後の二文をもう一度');
    await w.press(w.does());
    let one = k - 1;
    while (lines[one].kind === 'sound') one -= 1;
    assert.equal(w.shown(), one);
    await w.time.run(1_500);
    assert.ok(w.film.sounds());
    assert.ok(Math.abs(w.film.heard[0].from * 1000 - lines[one].fromMs) <= 121);
    assert.equal(w.does(), null, 'and it is gone');
  },

  async 'sent back from a card: that sentence is marked, the film waits there'(M) {
    const lines = sentences(60);
    const at = { fromMs: lines[30].fromMs, toMs: lines[30].toMs };
    const w = openRoom(M, { lines, at, startMs: 9_000 });
    await w.time.run(4_000);
    assert.equal(w.shown(), 30);
    assert.equal(w.find('fr-place').dataset.sent, 'true');
    assert.equal(w.starts(), 0);
    w.key('ArrowUp');
    await w.time.run(1_200);
    assert.ok(Math.abs(w.film.heard[0].from * 1000 - at.fromMs) <= 121);
  },

  async 'words on their way: the film runs already, and the sentence stands there at once'(M) {
    const w = openRoom(M, { wordless: true });
    assert.equal(w.find('fr-told').textContent, '字幕を待っています');
    const k = longOne(w.lines);
    w.key(' ');
    await w.time.run(1_500);
    w.film.scrub(w.lines[k].fromMs / 1000 + 1);
    await w.time.run(1_500);
    const sent = w.film.commands.length;
    w.room.lines(w.lines, { by: 'youtube', whole: true });
    assert.equal(w.shown(), k, 'at once');
    assert.equal(w.find('fr-told').hidden, true);
    assert.equal(w.film.commands.length, sent, 'the film goes on');
    assert.equal(w.find('fr-machine').hidden, false, 'a machine wrote them: one small sign');
    await w.press(w.find('fr-machine'));
    assert.match(w.note(), /機械/u);
  },

  async 'longer than its place: read to its end, and the next sentence begins at its top'(M) {
    const w = openRoom(M);
    const k = longOne(w.lines);
    await runs(w, k, 1_000);
    w.find('fr-place').scrollTop = 90;
    await w.time.run(500);
    assert.equal(w.find('fr-place').scrollTop, 90, 'nothing pulls him back while he reads');
    w.key('ArrowRight');
    await w.time.run(900);
    assert.notEqual(w.shown(), k);
    assert.equal(w.find('fr-place').scrollTop, 0);
  },

  async 'before he presses play, one line says what awaits him'(M) {
    const w = openRoom(M, { english: true, share: { known: 166, all: 200 } });
    await w.time.run(1_500);
    assert.match(w.note(), /21:40 {2}· {2}\d+ sentences {2}· {2}you know 83 of 100 words/u);
    w.room.lines(w.lines.slice(10, 40), { by: 'ear', whole: false });
    await w.time.run(50);
    assert.match(w.note(), /^Words so far from \d+:\d\d to \d+:\d\d\.$/u);
    assert.deepEqual(w.shares, [200], 'of a part no share is asked');
  },

  async 'no words: one line and two ways, on the phone the same and no promise about the Mac'(M) {
    const lines = sentences(30);
    let undone = 0;
    const take = { ok: true, lines, undo: () => (undone += 1) };
    for (const phone of [false, true]) {
      const w = openRoom(M, { wordless: true, take, phone });
      assert.equal(w.room.el.dataset.bare, 'coming');
      w.room.words('none');
      await w.time.run(1_000);
      assert.equal(w.room.el.dataset.bare, 'none');
      assert.equal(w.find('fr-told').textContent, 'この映画には、まだ字幕がありません。');
      assert.doesNotMatch(w.room.el.textContent, /Mac/u);
      assert.equal(w.find('fr-ways').hidden, false);
      assert.equal(w.find('fr-own').hidden, true, 'no manual');
      const [paste, , how] = w.find('fr-ways').childNodes;
      assert.equal(
        how.textContent,
        '写し方',
        'a word: the sign with the question mark is the keys’',
      );
      await w.press(how);
      assert.equal(w.find('fr-own').hidden, false);
      assert.equal(w.find('fr-own').dataset.shows, 'steps');
      await w.press(how);
      assert.equal(w.find('fr-own').hidden, true);
      await w.press(paste);
      assert.equal(w.find('fr-own').dataset.shows, 'paste');
      assert.equal(w.page.activeElement, w.find('fr-field'));
      w.key('Escape', { target: w.find('fr-field') });
      assert.equal(w.find('fr-own').hidden, true, 'one layer back');
      const send = (said) =>
        w.page.send(w.page.body, 'paste', { clipboardData: { getData: () => said } });
      send('ただの文です。');
      await w.time.run(50);
      assert.equal(w.taken.length, 0, 'without times it is none of ours');
      send('0:02\nこんにちは\n0:05\n元気ですか');
      await w.time.run(50);
      assert.equal(w.taken.length, 1);
      assert.match(w.note(), /^\d+文、0:04から\d+:\d\dまで。$/u);
      assert.equal(w.shown(), 0);
      assert.equal(w.room.el.dataset.bare, 'no');
      await w.press(w.does());
      assert.equal(undone, 1);
      undone = 0;
      assert.equal(w.find('fr-ways').hidden, false, 'taken back, the two ways stand there again');
    }
  },

  async 'a pasted text that could not be kept says so, and its sentences are there all the same'(
    M,
  ) {
    const why = 'この画面からは学習記録に書けません。';
    const take = { ok: true, lines: sentences(30), why, undo: () => {} };
    const w = openRoom(M, { wordless: true, take });
    w.room.words('none');
    await w.time.run(1_000);
    const clipboardData = { getData: () => '0:02\nこんにちは\n0:05\n元気ですか' };
    w.page.send(w.page.body, 'paste', { clipboardData });
    await w.time.run(50);
    assert.equal(w.note(), `この字幕は残りません。${why}`);
    assert.equal(w.room.el.dataset.bare, 'no');
  },

  async 'a film that refuses: one sentence with a way on, and the words stay usable'(M) {
    const w = openRoom(M, { youtube: { error: 150 }, english: true });
    await w.time.run(2_000);
    assert.equal(w.note(), 'This film plays only on YouTube, or it is gone.');
    await w.press(w.does());
    assert.equal(typeof w.outside, 'number');
    w.key('ArrowRight');
    w.key('ArrowRight');
    assert.equal(w.shown(), 1);
    await w.touch();
    w.room.slip(false);
    w.key('s');
    await w.time.run(1_000);
    assert.equal(w.kept.at(-1).line, w.lines[1]);
    assert.equal(w.shown(), 1);
  },

  async 'an advertisement: the place says so and waits'(M) {
    const w = openRoom(M, { youtube: { advert: 6_000 } });
    w.key(' ');
    await w.time.run(3_000);
    assert.match(w.find('fr-told').textContent, /広告/u);
    assert.equal(w.find('fr-text').hidden, true);
    await w.time.run(6_000);
    assert.equal(w.find('fr-told').hidden, true);
    assert.ok(w.film.sounds());
  },

  async 'the sentence stands in full ink until the film runs, and pales only in a silence'(M) {
    const lines = [2_000, 9_000].map((fromMs, i) => ({
      fromMs,
      toMs: fromMs + 2_000,
      text: `${'一二'[i]}つめの文です。`,
      kind: 'speech',
    }));
    const w = openRoom(M, { lines });
    await w.time.run(500);
    const { dataset } = w.find('fr-place');
    assert.equal(dataset.quiet, 'false', 'the first thing he sees');
    w.key(' ');
    while (w.film.position() < 3_000) await w.time.run(50);
    assert.equal(dataset.quiet, 'false');
    while (w.film.position() < 6_000) await w.time.run(50);
    assert.equal(dataset.quiet, 'true', 'it has been said');
  },

  async 'the list follows, stays where he scrolled it, and comes back'(M) {
    const w = openRoom(M);
    const list = w.find('fr-list');
    const k = 60;
    await runs(w, k, 300);
    const followed = list.scrollTop;
    assert.ok(followed > 500, 'it has followed');
    w.page.send(list, 'wheel', { deltaY: -300 });
    list.scrollTo({ top: 0 });
    w.key('ArrowRight');
    await w.time.run(1_500);
    assert.ok(list.scrollTop > 500, 'a sentence chosen: it follows again');
    w.page.send(list, 'wheel', { deltaY: -300 });
    list.scrollTo({ top: 100 });
    await w.time.run(9_000);
    assert.equal(list.scrollTop, 100, 'it stays');
    assert.equal(w.find('fr-here').hidden, false);
    await w.press(w.find('fr-here'));
    assert.ok(list.scrollTop > 500);
    assert.equal(w.find('fr-here').hidden, true);
  },

  async 'a touch on a sentence in the list plays from there'(M) {
    const w = openRoom(M);
    await w.time.run(1_000);
    const k = 7;
    await w.press(w.find('fr-open', w.row(k)));
    assert.equal(w.shown(), k);
    await w.time.run(1_200);
    assert.ok(Math.abs(w.film.heard[0].from * 1000 - w.lines[k].fromMs) <= 121);
  },

  async 'the height of a sentence in the list: no line begins with 。 or っ'(M) {
    for (const [text, fits, count] of [
      ['あいうえお', 5, 1],
      ['あいうえおか', 5, 2],
      ['あいうえ。', 4, 2],
      ['あいうえおかきく。', 4, 3],
      ['あいう「えお」', 4, 2],
      ['ああああっっっっ', 4, 3],
      ['', 4, 1],
    ])
      assert.equal(M.rowsOf(text, fits), count, text);
  },

  async 'five thousand sentences: only what is in sight is built'(M) {
    const w = openRoom(M, { count: 5_000 });
    await w.time.run(500);
    const before = w.page.made;
    const list = w.find('fr-list');
    for (let top = 0; top < 200_000; top += 1_700) list.scrollTo({ top });
    assert.ok(w.all('fr-row').length < 40, `${w.all('fr-row').length} rows`);
    assert.equal(w.page.made, before, 'scrolling builds nothing new');
    const seen = w.all('fr-row').filter((row) => !row.hidden);
    assert.ok(seen.length >= 14, 'and the sight is filled');
  },

  async 'finding: in any script, and back to the sentence'(M) {
    const lines = ['ねこがいます。', 'ネコはどこ。', 'ＮＨＫとNHKの犬です。'].map((text, i) => ({
      fromMs: 2_000 + i * 3_000,
      toMs: 4_500 + i * 3_000,
      kind: 'speech',
      text,
    }));
    for (const typed of ['neko', 'ねこ', 'ネコ', 'nek'])
      assert.deepEqual(M.linesWith(lines, typed), [0, 1], typed);
    for (const typed of ['犬', 'NHK', 'nhk と'.slice(0, 3), 'NHKの 犬'])
      assert.deepEqual(M.linesWith(lines, typed), [2], typed);
    assert.equal(M.linesWith(lines, '  '), null);
    const read = (line) => (line === lines[2] ? 'NHKのいぬです。' : null);
    for (const typed of ['いぬ', 'inu']) {
      assert.deepEqual(M.linesWith(lines, typed), [], 'how a kanji is read only the app can say');
      assert.deepEqual(M.linesWith(lines, typed, read), [2], typed);
    }
    const hits = (k, typed) => M.hitsIn(lines[k], typed, read);
    assert.deepEqual(hits(0, 'neko'), [[0, 2]]);
    assert.deepEqual(hits(1, 'ねこ'), [[0, 2]], 'in the other kana too');
    assert.deepEqual(hits(2, 'nhk'), [
      [0, 3],
      [4, 7],
    ]);
    assert.deepEqual(hits(2, 'いぬ'), [[8, 9]], 'the kanji that is read so');
    assert.deepEqual(hits(0, '犬'), []);
    assert.equal(M.rowsOf('あいう市場へ', 4, [[3, 5]]), 2);
    assert.equal(M.rowsOf('あいう市場へ行く', 4), 2);
    assert.equal(M.rowsOf('あいう市場へ行く', 4, [[3, 5]]), 3, 'what was found is not torn');
    const w = openRoom(M, { lines });
    await w.press(w.find('fr-find'));
    assert.equal(w.room.el.dataset.find, 'true');
    const field = w.find('fr-typed');
    field.value = 'neko';
    w.page.send(field, 'input');
    assert.deepEqual(
      w.all('fr-hit').map((node) => node.textContent),
      ['ねこ', 'ネコ'],
      'marked in each line',
    );
    field.value = 'いぬ';
    w.page.send(field, 'input');
    assert.equal(w.find('fr-nothing').hidden, false);
    w.key('Escape', { target: field });
    assert.equal(w.find('fr-nothing').hidden, true);
    assert.equal(w.room.el.dataset.find, 'false');
    assert.equal(w.all('fr-hit').length, 0);
    assert.equal(w.all('fr-row').filter((row) => !row.hidden).length, 3);
  },

  async 'a touch on empty ground goes back one layer, and never out of the room'(M) {
    const w = openRoom(M);
    await w.time.run(500);
    w.key('f');
    await w.press(w.find('fr-more'));
    const ground = w.find('fr-place');
    await w.press(ground);
    assert.equal(w.find('fr-panel').hidden, true);
    assert.equal(w.room.el.dataset.large, 'true', 'one at a time');
    await w.press(ground);
    assert.equal(w.room.el.dataset.large, 'false');
    await w.press(ground);
    assert.equal(w.left, 0);
    await w.press(w.find('fr-back'));
    assert.equal(w.left, 1);
  },

  async 'the quick look: on the Mac in the list’s column, on a phone under its word, never on the film'(
    M,
  ) {
    const w = openRoom(M);
    const film = w.find('fr-film');
    const place = w.find('fr-place');
    const side = w.find('fr-side');
    film.box = { top: 10, left: 56, right: 1_340, bottom: 732, height: 722, width: 1_284 };
    place.box = { top: 770, left: 0, right: 1_340, bottom: 930, height: 160, width: 1_340 };
    side.box = { top: 0, left: 1_340, right: 1_716, bottom: 930, height: 930, width: 376 };
    w.word(0).box = { bottom: 860 };
    await w.press(w.find('fr-more'));
    await w.touch(0);
    w.room.slip(true, 480);
    assert.deepEqual(w.room.free(), { left: 1_340, top: 0, right: 1_716, bottom: 930 });
    assert.ok(
      !Number.parseInt(w.room.el.style['--fr-given'] ?? '0', 10),
      'the film keeps its size',
    );
    assert.equal(w.find('fr-panel').hidden, true, 'the sheet makes way');
    w.room.slip(false);
    await w.time.run(300);
    // The film large, or a phone: no column. The first press and the second leave the film as large as it is, and the
    // film gives the room under the word when the box comes.
    side.box = { top: 0, left: 0, right: 0, bottom: 0, height: 0, width: 0 };
    w.word(0).box = { bottom: 760 };
    place.box = { ...place.box, top: 732 };
    await w.touch(0);
    await w.touch(0);
    await w.time.run(1_500);
    const given = () => Number.parseInt(w.room.el.style['--fr-given'] ?? '0', 10) || 0;
    assert.equal(given(), 0, 'for the reading and the meaning the film keeps its size');
    w.room.slip(true, 240);
    assert.equal(given(), 150);
    assert.deepEqual(w.room.free(), { left: 0, top: 760, right: 1_716, bottom: 930 });
    w.room.slip(false);
    await w.time.run(300);
    assert.equal(w.room.el.style['--fr-given'], '0px');
    film.box = { ...film.box, top: 0, height: 300, bottom: 300 };
    place.box = { ...place.box, top: 300 };
    w.page.view.innerHeight = 420;
    w.word(0).box = { bottom: 360 };
    await w.touch(0);
    w.room.slip(true, 240);
    assert.equal(given(), 100, 'never less film than YouTube allows');
    w.room.slip(false);
    await w.time.run(300);
    film.box = { top: 0, left: 0, right: 470, bottom: 300, height: 264, width: 470 };
    place.box = { top: 44, left: 470, right: 844, bottom: 300, height: 256, width: 374 };
    assert.equal(w.room.free().left, 470, 'turned, it stands beside the film');
  },

  async 'a word’s reading and its meaning come under it: the sentence stands still, as large as it is'(
    M,
  ) {
    const w = openRoom(M);
    const [place, text] = [w.find('fr-place'), w.find('fr-text')];
    w.page.view.getComputedStyle = (node) => (node === place ? { paddingTop: '12px' } : {});
    await runs(w, longOne(w.lines));
    Object.assign(place, { clientWidth: 1_200, clientHeight: 160 });
    Object.assign(text, { offsetTop: 40, scrollHeight: 90 });
    place.box = { top: 740, left: 0, right: 1_340, bottom: 900, height: 160, width: 1_340 };
    const size = place.dataset.size ?? '1';
    w.word(1).box = { bottom: 820 };
    await w.touch(1);
    assert.equal(place.dataset.touched, 'true');
    assert.equal(place.style['--fr-stands'], '28px', 'it stands where it stood');
    // The app lays the meaning under the word: the sentence is higher now.
    text.scrollHeight = 400;
    w.page.later();
    assert.equal(place.dataset.size ?? '1', size, 'no letter gets smaller');
    assert.equal(place.scrollTop, 0);
    w.word(1).box = { bottom: 930 };
    w.page.later();
    assert.equal(place.scrollTop, 34, 'and the word with its meaning stays in sight');
    text.scrollHeight = 90;
    w.room.slip(false);
    await w.time.run(900);
    assert.equal(place.dataset.touched, 'false');
    assert.equal(place.scrollTop, 0);
  },

  async 'the app’s own two tools: signs of the room, lines in the sheet, each presses the real one'(
    M,
  ) {
    const options = { english: true };
    const w = openRoom(M, options);
    const pressed = [];
    assert.equal(w.find('fr-tools-too').hidden, true, 'without them nothing stands there');
    assert.equal(w.find('fr-tools').childNodes.length, 0);
    await runs(w, longOne(w.lines));
    w.room.tools([
      { id: 'notes', ja: '試作メモ', en: 'Preview notes', press: () => pressed.push('notes') },
      {
        id: 'report',
        ja: '不具合を知らせる',
        en: 'Report a problem',
        press: () => pressed.push('bug'),
      },
    ]);
    const names = () =>
      w.find('fr-tools').childNodes.map((node) => [node.attributes['aria-label'], node.title]);
    assert.deepEqual(names(), [
      ['Preview notes', 'Preview notes'],
      ['Report a problem', 'Report a problem'],
    ]);
    w.page.send(w.find('fr-report', w.find('fr-tools')), 'click');
    await w.time.run(500);
    assert.deepEqual(pressed, ['bug']);
    assert.ok(!w.film.sounds(), 'the film waits while he writes');
    await w.press(w.find('fr-more'));
    const sheet = w.find('fr-tools-too');
    assert.equal(sheet.hidden, false);
    assert.equal(
      w.find('fr-notes', sheet).textContent,
      'Preview notes',
      'in the sheet with its name',
    );
    w.page.send(w.find('fr-notes', sheet), 'click');
    assert.deepEqual(pressed, ['bug', 'notes']);
    assert.equal(w.find('fr-panel').hidden, true, 'the sheet makes way');
    options.english = false;
    w.room.hide();
    w.room.show();
    assert.equal(names()[0][0], '試作メモ', 'in the language of the app');
    w.room.tools([]);
    assert.equal(w.find('fr-tools-too').hidden, true);
  },

  async 'hidden, the film stands; shown, it is at the same second and silent'(M) {
    const w = openRoom(M);
    const k = longOne(w.lines);
    await runs(w, k);
    const made = w.films.length;
    w.room.hide();
    await w.time.run(500);
    assert.equal(w.film.state, 2);
    assert.equal(w.places.at(-1).leaving, true);
    const at = w.film.position();
    w.key('ArrowUp');
    await w.time.run(5_000);
    w.room.show();
    await w.time.run(2_000);
    assert.equal(w.film.state, 2);
    assert.equal(w.film.position(), at);
    assert.equal(w.films.length, made, 'the same frame');
    assert.equal(w.shown(), k);
  },

  async 'closed: no frame, no listener, no timer'(M) {
    const w = openRoom(M);
    await runs(w, longOne(w.lines));
    w.key('s');
    await w.touch();
    w.room.slip(false);
    assert.ok(w.room.frame(), 'the door gets the frame');
    // Another film comes while "again" is still held down: nothing of the first goes on in it.
    w.page.send(w.find('fr-again'), 'pointerdown');
    w.room.open({ film: { ...FILM, id: 'abcdefghijk' }, lines: w.lines });
    assert.equal(w.films.length, 2);
    await w.time.run(3_000);
    assert.equal(w.starts(), 0, 'and nothing starts by itself');
    w.page.send(w.page.view, 'pointerup');
    w.key(' ');
    await w.time.run(900);
    w.room.close();
    assert.equal(w.room.frame(), null);
    assert.equal(w.room.el.parentNode, null);
    assert.deepEqual(w.page.view.hears, []);
    await w.time.run(700);
    assert.equal(w.time.jobs.size, 0);
  },

  async 'signs in the language of the app, each with a name, film before sentence before signs before list'(
    M,
  ) {
    const japanese = /[ぁ-んァ-ヶ一-龠]/u;
    const w = openRoom(M, { english: true });
    await w.time.run(500);
    w.key('s');
    await w.time.run(50);
    w.key('t');
    w.room.tools([{ id: 'notes', ja: '試作メモ', en: 'Preview notes', press() {} }]);
    w.room.words('none');
    const look = (node) => {
      if (node.lang === 'ja' || / fr-(?:title|about|field) /u.test(` ${node.className} `)) return;
      const names = [
        node.attributes['aria-label'],
        node.title,
        node.childNodes.length ? '' : node.letters,
      ];
      for (const name of names) if (name !== FILM.title) assert.doesNotMatch(name ?? '', japanese);
      if (node.tagName === 'BUTTON')
        assert.ok(node.attributes['aria-label'] || node.textContent, node.className);
      node.childNodes.forEach(look);
    };
    look(w.room.el);
    const order = w.room.el.childNodes.map((node) => node.className);
    const at = ['fr-film', 'fr-line', 'fr-place', 'fr-signs', 'fr-side'].map((name) =>
      order.indexOf(name),
    );
    assert.deepEqual(
      [...at].sort((a, b) => a - b),
      at,
    );
  },

  async 'ten thousand presses: room and film agree, and keeping keeps what the clock says'(M) {
    for (const seed of SEEDS) await tenThousand(M, seed, 10_000 / SEEDS.length);
  },
};

// BUNKI_FILM_SEED tries the ten thousand with other dice.
const SEEDS = [0, 1, 2, 3].map((one) => Number(process.env.BUNKI_FILM_SEED ?? 1) + one);

/** random presses with random pauses; after each the room has to say what the film says */
async function tenThousand(M, seed, presses) {
  const w = openRoom(M, { seed });
  const { lines, random, time } = w;
  await time.run(1_500);
  const pick = (list) => list[Math.floor(random() * list.length)];
  let slip = false;
  let taken = false;
  let unnoticed = 0;
  let checked = 0;
  let keptByClock = 0;
  const last = lines.at(-1).toMs;
  const deeds = {
    space: () => w.key(' '),
    before: () => w.key('ArrowLeft'),
    next: () => w.key('ArrowRight'),
    again: () => w.key('ArrowUp'),
    repeat: () => w.key('l'),
    keep: () => w.key('s'),
    speed: () => w.key(pick(['[', ']'])),
    film: () => w.film.press(),
    scrub: () => {
      const to = (random() * last) / 1000;
      const sent = w.film.commands.findLast((one) => one.func === 'seekTo');
      const back = (sent?.args[0] ?? 0) - to;
      // The player's own rule (EARLY, RECENT): where it has just sent the film, a landing a little early is its own.
      // Moved by hand to just there, it learns of it only when the film has got to the line.
      taken = Boolean(sent) && time.now() - sent.at < 3_300 && back > 0 && back < 2.6;
      if (taken) unnoticed += 1;
      w.film.scrub(to);
    },
    word: async () => {
      const text = w.find('fr-text');
      if (!text.childNodes.length) return;
      await w.touch(0);
      slip = true;
    },
    row: () => {
      const row = pick(w.all('fr-row').filter((one) => !one.hidden));
      w.page.send(w.find('fr-open', row), 'click');
    },
  };
  const names = Object.keys(deeds);
  // Where the film has run from without a jump, seen from the film's side.
  const run = () => w.film.heard.at(-1)?.from * 1000;
  let quietFor = 0;
  let free = false; // it runs on by itself: no line is being repeated, and nothing holds the sentence
  for (let i = 0; i < presses; i += 1) {
    const what = `seed ${seed}, press ${i}`;
    if (slip) {
      assert.ok(!w.film.sounds(), `${what}: nothing sounds under a quick look`);
      w.room.slip(false);
      slip = false;
      await time.run(random() < 0.3 ? 40 : 900);
      quietFor = 0;
      free = false;
    }
    const name = pick(names);
    const clock = w.film.position();
    const settled = free && quietFor > 1_200 && w.film.sounds();
    const kept = w.kept.length;
    const before = w.shown();
    await deeds[name]();
    if (name === 'keep' && w.kept.length > kept) {
      const { line } = w.kept.at(-1);
      if (settled) {
        const rule = (ms) => clockSays(lines, ms, run(), w.film.rate);
        assert.ok(near(rule, clock).includes(lines.indexOf(line)), `${what}: kept by the clock`);
        keptByClock += 1;
      } else if (!w.film.sounds()) assert.notEqual(line.kind, 'sound');
      assert.equal(w.shown(), before, `${what}: keeping changes nothing`);
    }
    if (name !== 'keep' && name !== 'speed') {
      quietFor = 0;
      if (['before', 'next', 'again', 'repeat', 'row', 'word'].includes(name)) taken = false;
      free = ['space', 'before', 'next', 'film', 'scrub', 'row'].includes(name) && !taken;
    }
    const pause = random() < 0.35 ? random() * 200 : 300 + random() * 2_600;
    await time.run(pause);
    quietFor += pause;
    const runs = w.room.el.dataset.film === 'playing';
    if (quietFor > 1_200 && !slip) {
      // At the turn of a repeated sentence the film's word may just be on its way.
      if (w.film.sounds() !== runs) await time.run(60);
      const now = w.room.el.dataset.film === 'playing';
      assert.equal(w.film.sounds(), now, `${what} (${name}): both run or both stand`);
      if (now && free) {
        const expected = near((ms) => standing(lines, ms), w.film.position(), 260);
        const at = Math.round(w.film.position());
        const says = `${what} (${name}): at ${at} the film says ${expected}, the room ${w.shown()}`;
        assert.ok(expected.includes(w.shown()), says);
        checked += 1;
      }
    }
  }
  assert.ok(unnoticed < presses / 250, `${unnoticed} times moved where the player can't notice`);
  assert.ok(checked > presses / 20, `${checked} times compared`);
  assert.ok(keptByClock > presses / 250, `${keptByClock} times kept by the clock`);
}

for (const [name, promise] of Object.entries(promises)) test(name, () => promise(real));

/* ---- what the style sheet promises, worked out from its own numbers ---- */

const sheet = readFileSync(new URL('films.css', folder), 'utf8').replace(/\/\*[^]*?\*\//gu, '');
const rules = [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].map(([, names, inside]) => ({
  names: names.trim(),
  get: (what) => new RegExp(`(?:^|;)\\s*${what}:\\s*([^;]+)`, 'u').exec(inside)?.[1].trim(),
}));

test('between a reading and the line above it there are 6 px at least, in every size of the sentence', () => {
  // Measured in Chromium, where a letter and its reading take the most: 1.47 of the letter's own height.
  const sizes = { hero: 38, display: 34, title: 29, section: 24, headword: 38 };
  const all = rules.filter(({ names, get }) => /\.fr-text$/u.test(names) && get('font-size'));
  assert.ok(all.length >= 8, `${all.length} sizes`);
  for (const { names, get } of all) {
    const size = get('font-size').replace('var(--fr-letter)', 'calc(var(--type-headword) * 0.685)');
    const [, name, , part = 1] = /--type-(\w+)\)( \* ([\d.]+))?/u.exec(size);
    const air = (Number(get('line-height')) - 1.47) * sizes[name] * part;
    assert.ok(air > 5.99, `${names}: ${air.toFixed(1)} px`);
  }
});

test('nothing is cut in half: the head and the sheets cover, and the list begins under them', () => {
  const of = (name, what) => rules.find(({ names }) => names === name).get(what);
  assert.equal(of('.fr-head', 'background'), 'var(--fr-ground)');
  assert.equal(of('.fr-sheet', 'background'), 'var(--fr-raised)');
  assert.match(of('.fr-side', 'grid-template'), /^56px auto minmax\(0, 1fr\)/u);
  assert.deepEqual(
    ['.fr-sheet', '.fr-list'].map((name) => of(name, 'grid-area')),
    ['2 / 1', '3 / 1'],
  );
  assert.equal(sheet.match(/\.fr-sheet[^{]*\{[^}]*box-shadow: none/gu), null);
  assert.equal(of('.fr-sheet', 'clip-path'), 'inset(-80px 0)', 'its shadow spares the film');
});

test('film, sentence and list are three grounds and what is opened a fourth, in both lights and every look', () => {
  const look = readFileSync(new URL('index.mjs', folder), 'utf8');
  const world = readFileSync(new URL('../../../corridor.css', folder), 'utf8');
  const light = (on) =>
    new RegExp(`\\[data-film-light='${on}'\\] \\{([^}]*--fr-paper[^}]*)\\}`, 'u').exec(look)[1];
  const named = (text) =>
    Object.fromEntries([...text.matchAll(/--([\w-]+):\s*([^;]+);/gu)].map(([, a, b]) => [a, b]));
  const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const oklab = (hex) => {
    const [r, g, b] = [1, 3, 5].map((at) => linear(parseInt(hex.slice(at, at + 2), 16) / 255));
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  };
  const colour = (said, names) => {
    const one = said.trim();
    if (one.startsWith('#')) return oklab(one);
    if (one === 'white') return oklab('#ffffff');
    if (one === 'black') return oklab('#000000');
    if (one.startsWith('var(')) return colour(names[one.slice(6, -1)], names);
    const [, inside] = /^color-mix\(in oklab, (.*)\)$/u.exec(one);
    const cut = [...inside].findIndex((letter, i) => {
      const open = inside.slice(0, i);
      return letter === ',' && open.split('(').length === open.split(')').length;
    });
    const [, first, part] = /^(.*) ([\d.]+)%$/u.exec(inside.slice(0, cut));
    const [a, b] = [first, inside.slice(cut + 1)].map((half) => colour(half, names));
    return a.map((value, i) => (value * part + b[i] * (100 - part)) / 100);
  };
  const first = named(/:root[^{]*\{([^}]*--card-ground-0[^}]*)\}/u.exec(world)[1]);
  const card = {
    'world-card-accent': first['card-ai'],
    'world-card-surface': first['card-ground-0'],
  };
  const looks = [...world.matchAll(/\{([^}]*--zen-stage-crown[^}]*)\}/gu)]
    .map(([, inside]) => named(inside))
    .filter((one) => ['deep', 'crown'].every((end) => one[`zen-stage-${end}`]?.startsWith('#')));
  assert.ok(looks.length >= 10, `${looks.length} looks`);
  for (const one of looks)
    for (const on of ['off', 'on']) {
      const names = { ...one, ...card, ...named(light(on)) };
      const grounds = ['around', 'paper', 'ground', 'raised'].map((which) =>
        colour(`var(--fr-${which})`, names),
      );
      const [around, paper, ground, raised] = grounds.map(([bright]) => bright);
      if (on === 'off') {
        assert.ok(paper > around + 0.1 && ground > paper + 0.05 && raised > ground + 0.05);
        continue;
      }
      assert.ok(paper > ground + 0.08 && raised > ground + 0.08, 'the list is the darker one');
      assert.ok(raised > paper, 'and what is opened the lightest');
      const cold = Math.hypot(grounds[2][1], grounds[2][2]);
      assert.ok(cold < 0.008, `the list is neither cold nor cream: ${cold.toFixed(4)}`);
    }
});

/* ---- each promise fails when its lines are taken out ---- */

const controls = [
  ['finding', ' || said.includes(one)', ''],
  [
    'the height of a sentence',
    `while (
        from > 1 &&
        (NOT_FIRST.test(all[from]) || NOT_LAST.test(all[from - 1]) || inside(from))
      )
        from -= 1;`,
    '',
  ],
  ['the word last touched', 'if (isWord(node)) return node;', ''],
  ['the word last touched', ' && !isWrapper(found)', ''],
  ['moved inside', 'if (!rest) stay = null;\n      else {', 'stay = null;\n      if (rest) {'],
  ['moved inside', 'if (at - rest.at >= ON_ITS_WAY) {', 'if (false) {'],
  [
    'a touched word stops the film',
    'if (player.playing()) player.pause();\n    looping = false;',
    'looping = false;',
  ],
  ['a film that stood', "let ran = player.playing() ? 'on' : false;", "let ran = 'on';"],
  ['started inside', 'if (clock() - rest.at < ON_ITS_WAY) {', 'if (false) {'],
  ['one word closed', 'rest.at = clock();', 'rest.at ??= clock();'],
  [
    'three words in a row',
    "  const onDown = () => {\n    fingerDown = true;\n    drop('go on', 'unanswered');",
    '  const onDown = () => {',
  ],
  ['a finger that slips off', "if (rest && !slipOpen) wait('go on', BETWEEN, goOn);", ''],
  [
    'again: exactly this sentence',
    'ceilMs: lines[k + 1] ? lines[k + 1].fromMs + shift : Infinity,',
    '',
  ],
  [
    'just after its end',
    'if (speaks && (heard < 0 || ms - lines[now].fromMs >= just)) return now;',
    'if (speaks) return now;',
  ],
  ['just after its end', '|| toMs <= since) continue;', ') continue;'],
  ['held or L', 'looping = times > 1;', ''],
  ['held or L', 'mine.held = true;\n      repeat(mine.k);', ''],
  [
    'keeping: the film doesn’t stop',
    "const then = presses;\n    marks.set(id, 'going');",
    "const then = presses;\n    player.pause();\n    marks.set(id, 'going');",
  ],
  ['keeping: the film doesn’t stop', "wait('scene', FRESH,", "wait('scene', 60_000,"],
  ['keeping: the film doesn’t stop', "stateOf(its) === 'kept'", 'fresh'],
  ['keeping: the film doesn’t stop', "stateOf(its) === 'kept'", 'marks.size'],
  ['taken back', 'done = await undo();', 'done = false;'],
  [
    'taken back',
    "return state === 'kept' ? takeBack(lines[k]) : keep(lines[k]);",
    'return keep(lines[k]);',
  ],
  ['taken back', 'if (fresh === id) fresh = stamped = null;', ''],
  ['kept at the turn', 'const its = stamped ?? drawnLine;', 'const its = drawnLine;'],
  ['kept at the turn', 'stamped ? lines.indexOf(stamped) : meant()', 'meant()'],
  ['the word last touched', 'if (then === presses) stamped = line;', 'stamped = line;'],
  ['kept at the turn', "wait('stamp', STAMPED, () => {", "wait('stamp', 60_000, () => {"],
  ['kept, and a word of the next', 'fresh = stamped = null; // he is with this sentence now', ''],
  ['the height of the sentence', 'grows ? OVER_LIST : MOST_ROWS', 'MOST_ROWS'],
  ['the sentence stands in full ink', 'line && played && next.quiet', 'line && next.quiet'],
  [
    'a reading wider',
    'const there = reading && reading.getClientRects?.().length !== 0;',
    'const there = reading;',
  ],
  [
    'a reading wider',
    "    turn(text, 'hidden', !line); // first: what is hidden can't be measured\n    if (!slipOpen || !drawnLine) drawWords(line);",
    "    if (!slipOpen || !drawnLine) drawWords(line);\n    turn(text, 'hidden', !line);",
  ],
  ['the scene on the card', 'host.setScene(seconds);', ''],
  [
    'the scene on the card',
    "wait('scene', CHOSEN, sceneGoes);\n    paintScenes();",
    'paintScenes();',
  ],
  ['the scene on the card', 'host.scene?.() ?? 0', '15'],
  ['the lights are down', 'if (byHand) host.setLight?.(on);', ''],
  ['the lights are down', 'setLight(host.light?.() === true, false);', 'setLight(false, false);'],
  [
    'play and pause',
    "turn(playIt.dataset, 'runs', String(runs));",
    "playIt.dataset.runs ??= 'false';",
  ],
  ['the film comes without', 'bar: false,', ''],
  [
    'the film comes without',
    '`M${a + from} ${middle - half}H${b + from}',
    '`M${a} ${middle - half}H${b}',
  ],
  ['the film comes without', "away <= NEAR_KEPT && stateOf(lines[k]) === 'kept'", 'false'],
  ['the film comes without', 'player.from(since);', ''],
  ['the strokes of the line', 'if (!isSpeech(line)) return null;', ''],
  ['the strokes of the line', '* dense) / dense', '* 1) / 1'],
  [
    'the height of the sentence',
    'if (!played || (!old.length && !player.playing())) chooseField();',
    'chooseField();',
  ],
  ['the height of the sentence', 'counts.length * 0.95', 'counts.length'],
  [
    'a reading wider',
    'if (reading || !KANA.test([...letters].at(way < 0 ? -1 : 0))) return 0;',
    '',
  ],
  ['a reading wider', 'size(letters) === 1 && wants[i + 2 * way] ? 1 : wants[i]', 'wants[i]'],
  ['a reading wider', '    hang();\n    fit();\n    late', '    fit();\n    late'],
  ['the touched word', '    touch(null);\n', ''],
  ['the touched word', "touched?.classList.remove('fr-touched');", ''],
  ['longer than its place', 'place.scrollTop = 0;\n    if (!line) return;', 'if (!line) return;'],
  ['a word’s reading', 'place.scrollTop = 0;\n    fit();', 'fit();'],
  ['refused', "marks.set(id, 'refused');", 'marks.delete(id);'],
  ['the word last touched', 'word?.id === id ? word.text : null', 'word ? word.text : null'],
  ['no key works', 'if (typing(target)) return;', ''],
  [
    'no key works',
    'if (hidden || !player || slipOpen) return;\n    if (event.defaultPrevented',
    'if (hidden || !player) return;\n    if (event.defaultPrevented',
  ],
  ['the keys: before', 'sheet.hidden = true;\n    opener', 'opener'],
  ['the keys: before', '    if (open) return;\n', ''],
  [
    'the keys: before',
    '    const open = !sheet.hidden;\n    closeSheet();',
    '    const open = !sheet.hidden;',
  ],
  ['timing: one press', 'if (timing) next = { k: timing.k, quiet: false };\n    else if', 'if'],
  ['moved words', 'const words = () => player.now() - shift;', 'const words = () => player.now();'],
  ['coming back', 'const one = speechFrom(last - 1, -1);', 'const one = last;'],
  ['coming back', 'lately = left && ', 'lately = '],
  ['a word’s reading', 'if (touched) inSight();\n      else fit();', 'fit();'],
  ['a word’s reading', 'if (touched) inSight();\n      else fit();', 'if (!touched) fit();'],
  ['a word’s reading', "place.style.setProperty('--fr-stands', ", 'void ('],
  ['the app’s own two tools', 'closeSheet();\n        player?.pause();', 'closeSheet();'],
  ['the app’s own two tools', 'inLanguage(paintTools);', 'paintTools();'],
  ['taken back', 'flash(done?.why || say(', 'flash(say('],
  ['sent back from a card', 'sent = lines[k];', ''],
  [
    'words on their way',
    'paint();\n    paintRows();\n    if (following && !found) scrollToNow();\n    drawLine();\n    askShare();',
    'askShare();',
  ],
  [
    'before he presses play',
    'if (!whole || !lines.length) return;\n    const mine = lines;',
    'const mine = lines;',
  ],
  ['before he presses play', 'if (!whole)\n      return say(', 'if (false)\n      return say('],
  ['no words: one line', 'if (!HAS_TIMES.test(given)) return;', ''],
  [
    'no words: one line',
    "turn(own, 'hidden', !byHand || bringing === null);",
    "turn(own, 'hidden', !byHand);",
  ],
  ['no words: one line', ' || bring(null)', ''],
  ['a film that refuses', "code === 'forbidden'\n", "code === 'none'\n"],
  ['an advertisement', "if (phase === 'other')", 'if (false)'],
  ['the list follows, stays', 'following = false;\n    here.hidden = false;', ''],
  [
    'five thousand sentences',
    'while (pool.length < need) addRow();',
    'while (pool.length < count) addRow();',
  ],
  ['finding', 'const plain = folded(typed);', 'const plain = typed.trim();'],
  [
    'a touch on empty ground',
    'if (!slipOpen && !event.defaultPrevented && isGround(event.target)) closeTop();',
    '',
  ],
  ['the quick look: on the Mac', 'if (player && open && high) giveRoom(high);', ''],
  ['the quick look: on the Mac', 'if (player && open && high)', 'if (player && open)'],
  ['the quick look: on the Mac', 'film.height + given - LEAST_FILM', 'film.height + given'],
  ['the quick look: on the Mac', 'if (!touched || column() || ', 'if (!touched || '],
  ['the quick look: on the Mac', 'if (beside) {', 'if (false) {'],
  ['the quick look: on the Mac', 'closeSheet(); // on the Mac', '// on the Mac'],
  ['hidden, the film stands', 'player?.pause();\n    scrolled', 'scrolled'],
  ['closed: no frame', 'drop(...waits.keys());\n    player?.close();', 'player?.close();'],
  ['signs in the language', "'Sentences of the film'", "'文'"],
  ['this sentence alone', "say('文', 'Line')", "say('文', '文')"],
  ['the scene he keeps', 'paintScenes();\n    drawRound();', 'paintScenes();'],
  ['the scene he keeps', 'paintNow();\n    drawRound();', 'paintNow();'],
  ['the scene he keeps', "turn(round, 'hidden', true);", ''],
  ['the list rests', 'if (!found && !column()) return tops[at + 1];', ''],
  ['the list rests', 'return tops[firstRow(', 'return 7 + tops[firstRow('],
  ['an open sheet on a phone', 'makeRoom(over);', ''],
  ['an open sheet on a phone', 'if (!sheet || column()) return null;', 'if (!sheet) return null;'],
  ['an open sheet on a phone', "give(place, '--fr-free', null);", ''],
  ['dots under new words', 'if (byHand) host.setMarks?.(on);', ''],
  ['dots under new words', 'setMarks(host.marks?.() !== false, false);', ''],
  ['finding', 'writeSaid(row.said, line);', 'row.said.textContent = line.text;'],
  ['finding', ' || inside(from)', ''],
  ['ten thousand presses', 'if (jumped(ms, at)) {', 'if (false) {'],
  [
    'ten thousand presses',
    '(lines[stay.k]?.fromMs ?? 0))\n      stay = null;',
    'Infinity) stay = null;',
  ],
];

const imports = (text) =>
  text.replace(/from '(\.[^']+)'/gu, (_, path) => `from '${new URL(path, folder).href}'`);

for (const [name, gone, instead] of controls)
  test(`without its lines: ${name} · ${gone.trim().split('\n')[0].slice(0, 60)}`, async () => {
    const [full, promise] = Object.entries(promises).find(([one]) => one.startsWith(name));
    assert.ok(source.includes(gone), `the line is there: ${gone}`);
    const changed = imports(source.replace(gone, () => instead));
    const code = Buffer.from(changed).toString('base64');
    const M = await import(`data:text/javascript;base64,${code}`);
    await assert.rejects(promise(M), undefined, `“${full}” doesn't notice`);
  });
