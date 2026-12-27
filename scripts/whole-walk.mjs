#!/usr/bin/env node
/* global setTimeout, clearTimeout, window, document, location, innerWidth, innerHeight, scrollY, getComputedStyle, NodeFilter, Navigator, HTMLMediaElement, AudioNode, AudioDestinationNode, AudioBufferSourceNode */
/** The seam walk: one person, one finished whole app, across every join between its parts.
 *
 *   URL=http://127.0.0.1:4173/ node scripts/whole-walk.mjs                  two sizes, two engines, one after another
 *   URL=... SIZE=393x659 ENGINE=webkit node scripts/whole-walk.mjs          one of the four
 *   PATHS=a,c      only these paths (each must be available and named once)      TRACE=1    every step with its time
 *   OUT=<folder>   a picture of every place, and of the screen at the moment something went wrong
 *   WITHOUT_SKY=1  the app's own rooms alone, for a build that carries no new sky: the paths begin in Today, and those
 *                  that need the sky, the street or the mountains are left out
 *   SLOW=1         for a computer without a graphics card, which draws a few pictures a second: four times the patience,
 *                  pictures of faults only, and without the street (too heavy there) and the film of the first second
 *                  (SLOW=10: ten times the patience, for the large screen there)
 *   WORKER=1       with the offline worker, which keeps the whole app on the disk of the machine that walks
 *
 * One line for each path: ok, or what a person would see go wrong. Exit code 0 when every path is ok, 1 when one is
 * not, 2 when the walk could not be made at all (no address, no browser, a page that never answers).
 *
 * How it walks
 *   It presses with a finger (small screen) or a mouse (large screen) on what stands on the screen, never through a
 *   function of the app. It reads the page only to find where a thing stands and what the screen shows.
 *   It waits for what a person waits for (the sky stands, the room has come), never for a fixed time. Every question to
 *   the page has a deadline of its own, so a page that hangs is a fault with a name and not a walk without an end.
 *   Nothing is heard, and no voice is bought: the speech route is answered here with a short silent clip.
 *   Every path begins afresh, so one that fails does not spoil the next.
 */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const SIZES = ['393x659', '1716x930'];
const ENGINES = ['webkit', 'chromium'];
/** Each path: what it goes through, and what is left of it without the sky ('' = nothing). */
export const PATHS = {
  a: ['first visit, a kanji, a word, its page, empty space goes back', ''],
  b: [
    'a word in the sky is saved, its star shows it, Words has it, a reload keeps it',
    'a word is saved in Words, a reload keeps it',
  ],
  c: [
    'the six rooms from the menu, and Back to the same place in the sky',
    'the rooms by their tabs, and Back to Today',
  ],
  d: [
    'a card in the Study Room, Back, and the card again',
    'a card in the Study Room, Back, and the card again',
  ],
  e: [
    'an article: its speaker, a word, its page, Back, Back',
    'an article: its speaker, a word, its page, Back, Back',
  ],
  f: ['the Kyoto street: a sign, its card, Back, Back', ''],
  g: ['the Kii mountains and Back', ''],
  h: [
    'colour, level and language, changed once, hold everywhere',
    'colour and language, changed once, hold in every room',
  ],
  i: [
    'no error, no failed request, nothing covered, nothing cut off',
    'no error, no failed request, nothing covered, nothing cut off',
  ],
  j: ['nothing old shows', ''],
};
/** The six rooms: the ids of their doors, the view that opens, the name in the report. */
const ROOMS = {
  today: { ids: ['home-review', 'tab-today'], view: 'tray', name: 'Today' },
  study: { ids: ['tab-study-room'], view: 'study-room', name: 'the Study Room' },
  read: { ids: ['tab-read'], view: 'shelf', name: 'Read' },
  learn: { ids: ['tab-learn'], view: 'dojo', name: 'Learn' },
  words: { ids: ['tab-words'], view: 'search', name: 'Words' },
  me: { ids: ['tab-me'], view: 'me', name: 'Me' },
};
/** Kanji most people know: the first of them that stands on the screen is the one that is pressed. */
const KANJI = [...'水話言人日木火心手目車語食山川海星月花雨時学国本生'];
const WORD = '電話';
/** The way back must bring the same sky: its names may sway this many pixels, and grow or shrink by this much. */
const SWAY = 46;
const GROW = 1.14;
/** A page is light when more than this share of the screen is as light as paper. Pages by day measure 0.45 to 1, by night
 * 0 to 0.2, with a bright picture on them too. */
const LIGHT = 0.4;
const PAPER = 0.72; // of 0 black to 1 white
const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff]/u;
const KEPT = { sel: '#sheet-take[aria-pressed=true]' };
const STONES = '.lk-chooser .lk-stone[data-look], .world-picker .world-stone';

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;
const oneLine = (e, n) =>
  String(e?.message || e)
    .split('\n')[0]
    .slice(0, n);
class Fault extends Error {}

/** Runs in the page before anything of the app: silence, a list of what would have been heard, and a pair of eyes. */
function eyes() {
  try {
    Object.defineProperty(Navigator.prototype, 'webdriver', {
      get: () => false,
      configurable: true,
    });
  } catch {
    /* the browser keeps its own answer */
  }
  const heard = [];
  const note = (what) => heard.push(String(what).replace(location.origin, '').slice(0, 140));
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...rest) {
    this.muted = true;
    note(this.currentSrc || this.src || 'a sound');
    return play.apply(this, rest);
  };
  if (window.AudioContext || window.webkitAudioContext) {
    const { connect } = AudioNode.prototype;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (!(to instanceof AudioDestinationNode)) return connect.call(this, to, ...rest);
      const mute = to.context.createGain();
      mute.gain.value = 0;
      connect.call(mute, to);
      return connect.call(this, mute, ...rest);
    };
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...rest) {
      note(`a recording of ${(this.buffer?.duration || 0).toFixed(1)} s`);
      return start.apply(this, rest);
    };
  }
  if (window.speechSynthesis)
    window.speechSynthesis.speak = (said) => note(`the system's own voice: ${said?.text}`);

  const all = (sel, root = document) => [...(root?.querySelectorAll(sel) || [])];
  const shown = (e) => {
    if (!e?.isConnected) return false;
    const r = e.getBoundingClientRect();
    const out = r.right < 3 || r.bottom < 3 || r.left > innerWidth - 3 || r.top > innerHeight - 3;
    if (r.width < 3 || r.height < 3 || out) return false;
    if (
      e.checkVisibility &&
      !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    )
      return false;
    if (getComputedStyle(e).visibility !== 'visible') return false;
    for (let n = e; n && n !== document.documentElement; n = n.parentElement) {
      const s = getComputedStyle(n);
      // (text for a screen reader stands in the page, but cut to nothing)
      if (
        Number(s.opacity) < 0.1 ||
        /^inset\((?:50|100)%/.test(s.clipPath) ||
        /^rect\((?:0px,? ?){4}\)/.test(s.clip)
      )
        return false;
    }
    return true;
  };
  /** The middle of the part of a thing that is on the screen. */
  const middle = (e) => {
    const r = e.getBoundingClientRect();
    const half = (a, b, end) => (Math.max(a, 0) + Math.min(b, end)) / 2;
    return [half(r.left, r.right, innerWidth), half(r.top, r.bottom, innerHeight)];
  };
  /** What lies over the middle of a thing, or null when a finger there reaches it. */
  const over = (e) => {
    const [x, y] = middle(e);
    let at = document.elementFromPoint(x, y);
    for (let inner = at; inner?.shadowRoot; at = inner) {
      inner = inner.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === at) break;
    }
    return !at || at === e || e.contains(at) || at.contains(e) ? null : at;
  };
  const words = (e) =>
    (
      e.getAttribute('aria-label') ||
      e.innerText ||
      e.textContent ||
      e.getAttribute('placeholder') ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim();
  const called = (e) => {
    const said = words(e).slice(0, 34);
    const sign = e.id
      ? `#${e.id}`
      : [e.tagName.toLowerCase(), ...[...e.classList].slice(0, 2)].join('.');
    return said ? `"${said}" (${sign})` : sign;
  };
  const far = ([x, y]) => Math.hypot(x - innerWidth / 2, y - innerHeight * 0.45);
  const matching = ({ sel, say, ids }) => {
    const like = say && new RegExp(say, 'iu');
    return all(sel).filter(
      (e) =>
        !e.disabled &&
        (!ids || ids.includes(e.dataset.door || e.id)) &&
        (!like || like.test(words(e))),
    );
  };
  /** Scroll the first thing that matches to the middle of the screen. */
  const bring = (what) =>
    matching(what)[0]?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  /** The first shown thing that matches and that a finger reaches (`near`: the nearest to the middle of the screen). */
  const find = ({ near, ...what }) => {
    let list = matching(what).filter(shown);
    if (near)
      list = list
        .map((e) => [far(middle(e)), e])
        .sort((a, b) => a[0] - b[0])
        .map((pair) => pair[1]);
    const free = list.find((e) => !over(e));
    const e = free || list[0];
    if (!e) return null;
    const [x, y] = middle(e);
    return {
      x,
      y,
      name: called(e),
      words: words(e),
      char: e.dataset.char || '',
      index: e.dataset.index,
      under: free ? '' : called(over(e)),
    };
  };
  /** Where the page stands: the room, and the sky with its names, its chosen star, its open page or street. */
  const state = () => {
    const html = document.documentElement;
    const field = document.getElementById('night-field');
    const veil = document.getElementById('night-passage');
    const names = [];
    for (const e of all('.sk-world button.sv-name', field)) {
      const r = e.getBoundingClientRect();
      if (r.width < 2 || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight)
        continue;
      const s = getComputedStyle(e);
      if (s.visibility !== 'visible' || Number(s.opacity) < 0.1) continue;
      names.push([
        e.dataset.id,
        Math.round(r.x + r.width / 2),
        Math.round(r.y + r.height / 2),
        Math.round(r.height * 10) / 10,
      ]);
    }
    const chosen = all('.sk-legend [data-kind]', field).find(shown);
    return {
      room: document.body?.dataset.view || '',
      moving:
        !!html.dataset.roomTransition ||
        !!field?.matches('[data-travelling],:has([data-travelling])'),
      sheet: all('#sheet').some(shown),
      scroll: Math.round(scrollY),
      stands: !!field && !html.hasAttribute('data-night-dawn'),
      whole: field?.querySelector('.sk-world')?.dataset.complete === 'true',
      view: field?.dataset.nfView || '',
      quiet: !!field?.querySelector('.sk-world.sk-quiet'),
      char: chosen?.dataset.char || '',
      kind: chosen?.dataset.kind || '',
      street: html.dataset.nightStreet || (html.hasAttribute('data-bunki-street') ? 'loading' : ''),
      veil: !!veil && !veil.hidden,
      menu: html.hasAttribute('data-night-tools'),
      card: all('#st-word').some(shown),
      engine: window.__bunkiSkyApp?.engine || '',
      look: field?.dataset.look || '',
      names,
    };
  };
  /** The things of an open page of the sky that are drawn and not written: their keys and places. */
  const drawn = () => {
    const room = all('.sp-room')
      .filter((e) => e.offsetParent)
      .pop();
    const o = room?.getBoundingClientRect();
    return (room?.space?.seen?.() || [])
      .filter((q) => q.vis)
      .map((q) => ({
        key: String(q.key),
        x: o.left + q.x,
        y: o.top + q.y,
        clear: q.res > 0.5 && q.a > 0.3,
        box: [
          o.left + (q.x0 ?? q.x - 16),
          o.top + (q.y0 ?? q.y - 16),
          o.left + (q.x1 ?? q.x + 16),
          o.top + (q.y1 ?? q.y + 16),
        ],
      }));
  };
  /** What a page measures and whether something in it is still on its way. (The sky is never still, and is not waited for.) */
  const shape = () =>
    document.body?.dataset.view === 'drift'
      ? ''
      : [
          document.documentElement.scrollHeight,
          document.getElementById('sheet')?.scrollHeight,
          document.getElementsByTagName('*').length,
          document
            .getAnimations()
            .filter(
              (a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity,
            ).length,
        ].join();
  /** A point of the sky with nothing near it. */
  const empty = () => {
    const field = document.getElementById('night-field');
    const boxes = drawn().map((q) => q.box);
    for (const e of all(
      'button,a,input,select,label,.sp-hero,.fo-hero,.nf-hero,.sk-caption,.nf-nav,h1,h2,h3,p',
      field,
    ))
      if (shown(e)) {
        const r = e.getBoundingClientRect();
        boxes.push([r.left, r.top, r.right, r.bottom]);
      }
    let best = null;
    for (let y = innerHeight * 0.16; y < innerHeight * 0.9; y += 19)
      for (let x = innerWidth * 0.06; x < innerWidth * 0.94; x += 23) {
        const gaps = boxes.map((b) =>
          Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3])),
        );
        const gap = Math.min(...gaps);
        if (gap > (best?.[2] ?? 12) && field?.contains(document.elementFromPoint(x, y)))
          best = [x, y, gap];
      }
    return best;
  };
  /** Controls that something lies over, and text that runs off the side of the screen. */
  const faults = () => {
    const list = new Set();
    /** Whether what lies over a thing belongs to a layer over the whole page (a room, a dialog, a menu's scrim): what is
     * under such a layer waits there. */
    const waits = (e, at) => {
      for (let n = at; n && !n.contains(e); n = n.parentElement) {
        const r = n.getBoundingClientRect();
        const whole = r.width > innerWidth * 0.9 && r.height > innerHeight * 0.8;
        if (
          whole &&
          (n.tagName === 'IFRAME' || /fixed|absolute/.test(getComputedStyle(n).position))
        )
          return true;
      }
      return false;
    };
    /** Whether a finger reaches a thing once it is brought to the middle of the screen: a page passes under its own bars.
     * Everything is put back as it stood. */
    const comesFree = (e) => {
      const before = [];
      for (let n = e.parentElement; n; n = n.parentElement)
        before.push([n, n.scrollLeft, n.scrollTop]);
      e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      const free = shown(e) && !over(e);
      for (const [n, left, top] of before)
        if (n.scrollLeft !== left || n.scrollTop !== top)
          n.scrollTo({ left, top, behavior: 'instant' });
      return free;
    };
    const controls =
      'button,a[href],input,select,textarea,summary,[role=button],[role=menuitem],[role=tab]';
    let tries = 14; // each one lays the page out twice
    for (const e of all(controls)) {
      // (the sky's own names drift, one behind the other)
      if (
        e.disabled ||
        e.matches('.sv-name,.sp-k,.sk-peak') ||
        e.closest('[inert],[aria-hidden=true]') ||
        !shown(e)
      )
        continue;
      const at = over(e);
      if (
        !at ||
        at.closest('label')?.contains(e) ||
        [...(e.labels || [])].some((l) => l.contains(at))
      )
        continue;
      if (waits(e, at) || (tries -= 1) < 0 || comesFree(e)) continue;
      list.add(`${called(e)} lies under ${called(at)}`);
    }
    // a list with its own scrolling is meant to run on past its edge, and a line that ends in three dots says that it goes on
    const slides = (e) => {
      for (let n = e; n && n !== document.documentElement; n = n.parentElement) {
        const { overflowX, textOverflow } = getComputedStyle(n);
        const runsOn =
          /auto|scroll/.test(overflowX) || (overflowX !== 'visible' && textOverflow === 'ellipsis');
        if (runsOn && n.scrollWidth > n.clientWidth + 2) return true;
      }
      return false;
    };
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      const e = t.parentElement;
      const r = t.data.trim() && e.getBoundingClientRect();
      if (!r || (r.left > -3 && r.right < innerWidth + 3) || r.bottom < 0 || r.top > innerHeight)
        continue;
      if (e.closest('script,style,[aria-hidden=true],.sk-world,.sp-room,#sky,svg') || !shown(e))
        continue;
      const range = document.createRange();
      range.selectNodeContents(t);
      const cut = [...range.getClientRects()].some(
        (q) =>
          q.width > 2 &&
          q.right > 0 &&
          q.left < innerWidth &&
          (q.left < -3 || q.right > innerWidth + 3),
      );
      if (cut && !slides(e)) list.add(`${called(e)} runs off the side of the screen`);
    }
    return [...list].slice(0, 8);
  };
  /** What only an older build would still put on the screen. */
  const old = () => {
    const list = [];
    const field = document.getElementById('night-field');
    const engine = window.__bunkiSkyApp?.engine || '';
    if (field && all('#drift-layer > #sky .word').some(shown))
      list.push('the words of the older first screen stand in the sky');
    if (
      !field &&
      document.documentElement.dataset.bunkiSky === '1' &&
      !/^(night|kyoto|)$/.test(engine)
    )
      list.push(`the older star field (${engine}) stands in place of the sky`);
    const still = document.getElementById('bunki-street-still');
    if (
      shown(still) &&
      /street-still/.test(still.style.backgroundImage) &&
      Number(getComputedStyle(still).opacity) > 0.15
    )
      list.push('an older picture of the street shows while the street loads');
    const menus = ['#night-rooms', '.world-picker', '.lk-chooser', '#gate-menu'];
    for (const e of all(menus.map((m) => `${m} button,${m} a`).join()))
      if (/previous sky|older sky|前の星空|以前の星空|\bstudio\b|試作/iu.test(words(e)) && shown(e))
        list.push(`a menu still offers ${called(e)}`);
    return list;
  };
  Object.defineProperty(window, '__eyes', {
    value: {
      heard,
      all,
      shown,
      middle,
      over,
      find,
      bring,
      state,
      shape,
      drawn,
      empty,
      faults,
      old,
    },
  });
}

/** One second of silence: what the speech route answers here. */
function silence() {
  const rate = 8000;
  const wav = Buffer.alloc(44 + rate, 128);
  wav.write('RIFF');
  wav.writeUInt32LE(36 + rate, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt32LE(0x00010001, 20); // plain samples, one channel
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate, 28);
  wav.writeUInt32LE(0x00080001, 32); // one byte a sample
  wav.write('data', 36);
  wav.writeUInt32LE(rate, 40);
  return wav;
}

/** The share of a picture of the screen that is as light as paper, and its mean colour. */
function tone(PNG, picture) {
  const { data } = PNG.sync.read(picture);
  const sum = [0, 0, 0];
  let n = 0;
  let light = 0;
  for (let i = 0; i < data.length; i += 28, n += 1) {
    for (const k of [0, 1, 2]) sum[k] += data[i + k];
    if (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2] > PAPER * 255) light += 1;
  }
  return { light: light / n, colour: sum.map((v) => Math.round(v / n)) };
}

/** How far the names two looks have in common have moved: [median distance, median growth, how many]. */
function moved(before, after) {
  const then = new Map(before.names.map((n) => [n[0], n]));
  const both = after.names.filter((n) => then.has(n[0]));
  const way = both.map((n) => Math.hypot(n[1] - then.get(n[0])[1], n[2] - then.get(n[0])[2]));
  return [median(way), median(both.map((n) => n[3] / then.get(n[0])[3])), both.length];
}
/** Whether two looks at the sky are the same place: '' or what a person would say is different. */
export function elsewhere(before, after) {
  if (before.char && !after.char) return `${before.char} is no longer chosen`;
  if (before.char !== after.char) return `${after.char} is chosen, not ${before.char || 'nothing'}`;
  if (!after.names.length) return 'the sky has no names';
  const [way, growth, both] = moved(before, after);
  if (both < Math.min(before.names.length, after.names.length) / 2)
    return `other names stand there (${both} of ${before.names.length} are left)`;
  if (growth > GROW || growth < 1 / GROW)
    return `the sky stands ${growth > 1 ? 'nearer' : 'farther'} (its names ${growth.toFixed(2)} times as large)`;
  return way > SWAY ? `the sky has moved by ${Math.round(way)} px` : '';
}

class Walk {
  constructor(options) {
    Object.assign(this, options); // url, engine, size, out, trace, rooms (true without the sky), slow (1, 4 or what SLOW says), worker, tools
    [this.w, this.h] = this.size.split('x').map(Number);
    this.phone = this.w < 600;
    this.tag = `${this.engine} ${this.size}${this.rooms ? ' rooms' : ''}`;
    this.t0 = Date.now();
    // (?sky=1: the sky is asked for by name where only the processor draws, or the app would keep its older screen)
    this.start = this.url + (this.rooms ? '?room=tray' : this.slow > 1 ? '?sky=1' : '');
    this.wrong = new Map(); // what the eyes found covered or cut off: text → places
    this.aged = new Map(); // what was old, the same way
    this.trouble = new Set(); // page errors and requests that failed
    this.spoken = 0;
    this.shots = 0;
    this.place = 'the first screen';
  }
  log(...said) {
    if (this.trace) console.log(`   ${((Date.now() - this.t0) / 1000).toFixed(1)}s`, ...said);
  }
  async open() {
    const chromium = this.engine === 'chromium';
    this.browser = await this.tools.playwright[this.engine].launch(
      chromium
        ? {
            args: [
              '--mute-audio',
              ...(process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : []),
            ],
          }
        : {},
    );
    this.context = await this.browser.newContext({
      viewport: { width: this.w, height: this.h },
      hasTouch: this.phone,
      deviceScaleFactor: this.phone ? 2 : 1,
      serviceWorkers: this.worker ? 'allow' : 'block',
      ...(this.phone && chromium ? { isMobile: true } : {}),
    });
    await this.context.addInitScript(eyes);
    const clip = silence();
    await this.context.route('**/v1/audio/speak', (route) => {
      this.spoken += 1;
      return route.fulfill({ status: 200, contentType: 'audio/wav', body: clip });
    });
    // the rooms alone carry no voice of their own: here they are told that there is one
    if (this.rooms)
      await this.context.route('**/api/voice-route.json', (route) =>
        route.fulfill({ json: { schemaVersion: 1, voice: true, route: '/v1/audio/speak' } }),
      );
    this.page = await this.context.newPage();
    const at = (url) => url.replace(this.url, '/').slice(0, 90);
    this.page.on('crash', () => this.trouble.add(`${this.place}: page crashed`));
    this.page.on('pageerror', (e) =>
      this.trouble.add(`${this.place}: page error ${oneLine(e, 140)}`),
    );
    this.page.on('response', (r) => {
      // (the slow computer keeps no recordings)
      if (r.status() < 400 || (this.slow > 1 && r.url().includes('/api/recordings/'))) return;
      this.trouble.add(`${this.place}: ${r.status()} for ${at(r.url())}`);
    });
    this.page.on('requestfailed', (r) => {
      const why = r.failure()?.errorText || '';
      // a sound or a file the page itself no longer wanted is not a failure
      if (!/abort|cancel/i.test(why))
        this.trouble.add(`${this.place}: no answer for ${at(r.url())} (${why.slice(0, 40)})`);
    });
  }
  nap(ms) {
    return sleep(ms * this.slow);
  }
  /** A question to the page (or to one of its frames), with a deadline: a page that hangs must not hang the walk. */
  async ask(run, arg, frame = this.page, ms = 6000) {
    let timer;
    const patience = ms * this.slow;
    const late = new Promise((_, no) => {
      timer = setTimeout(
        () => no(new Fault(`the page did not answer for ${patience / 1000} s`)),
        patience,
      );
    });
    try {
      return await Promise.race([frame.evaluate(run, arg), late]);
    } finally {
      clearTimeout(timer);
    }
  }
  /** Ask again until the answer is a yes; null when the time is over. */
  async until(question, ms = 5000, step = 70) {
    for (const end = Date.now() + ms * this.slow; ; await sleep(step)) {
      let answer = null;
      try {
        answer = await question();
      } catch (e) {
        if (e instanceof Fault && Date.now() > end) throw e; // (a page on its way elsewhere is asked again)
      }
      if (answer || Date.now() > end) return answer || null;
    }
  }
  state() {
    return this.ask(() => window.__eyes.state());
  }
  find(what) {
    return this.ask((q) => window.__eyes.find(q), what);
  }
  async picture(options) {
    try {
      const bytes = await this.page.screenshot(options);
      if (!bytes?.length) throw new Fault('missing picture');
      return bytes;
    } catch (error) {
      this.trouble.add(`${this.place}: ${oneLine(error, 140)}`);
      return null;
    }
  }
  async shot(name) {
    if (!this.out || (this.slow > 1 && !name.startsWith('fault'))) return;
    const number = String((this.shots += 1)).padStart(2, '0');
    const file = `${this.engine[0]}${this.w}-${number}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`;
    const how = {
      path: join(this.out, file),
      type: 'jpeg',
      quality: 78,
      scale: 'css',
      timeout: 5000 * this.slow,
    };
    await this.picture(how);
  }
  async ground() {
    return tone(
      this.tools.PNG,
      await this.page.screenshot({ scale: 'css', timeout: 6000 * this.slow }),
    );
  }
  async press({ x, y }) {
    if (this.phone) await this.page.touchscreen.tap(x, y);
    else await this.page.mouse.click(x, y);
  }
  /** Find a thing (waiting for it, and scrolling to it when it is out of sight or passes under a bar) and press it. A
   * thing that is not there, or lies under another even so, is a fault. */
  async touch(what, name, ms = 5000) {
    let hit = null;
    const seen = async () => {
      hit = await this.find(what);
      return hit && !hit.under && hit;
    };
    let at = await this.until(seen, ms / 2);
    if (!at) {
      await this.ask((q) => window.__eyes.bring(q), what);
      at = await this.until(seen, ms / 2);
    }
    if (!at)
      throw new Fault(
        hit ? `${name}: ${hit.name} lies under ${hit.under}` : `${name} is not on the screen`,
      );
    this.log('press', name, at.name);
    await this.press(at);
    return at;
  }
  /** One press of the browser's Back. Leaving the app is a fault. */
  async back(from) {
    this.log('Back from', from);
    await Promise.race([
      this.page.goBack({ timeout: 3000 * this.slow, waitUntil: 'commit' }).catch(() => {}),
      this.nap(3300),
    ]);
    if (!this.page.url().startsWith(this.url)) throw new Fault(`Back from ${from} leaves the app`);
  }
  /** The sky at rest: no flight, and its names stand still but for their sway. */
  rest(ms = 7000) {
    let last = null;
    const calm = async () => {
      const s = await this.state();
      const before = last;
      last = s;
      if (
        !before ||
        !s.stands ||
        s.veil ||
        s.street ||
        s.room !== 'drift' ||
        s.moving ||
        !s.names.length
      )
        return null;
      const [way, , both] = moved(before, s);
      return both >= s.names.length * 0.8 && way < 2.5 * this.slow && s;
    };
    return this.until(calm, ms, 260 * this.slow);
  }
  /** Look at the place that stands: what is covered, cut off or old. (A page comes in parts: first it has to stand still.) */
  async audit(place, frame) {
    this.place = place;
    let last = null;
    const still = async () => {
      const before = last;
      last = await this.ask(() => window.__eyes.shape(), null, frame);
      return last === before;
    };
    await this.until(still, 2500, 220);
    const [wrong, aged] = await this.ask(
      () => [window.__eyes.faults(), window.__eyes.old()],
      null,
      frame,
    );
    const add = (map, list) =>
      list.forEach((text) => map.set(text, [...new Set([...(map.get(text) || []), place])]));
    add(this.wrong, wrong);
    add(this.aged, aged);
    this.audited = true;
    await this.shot(place);
  }
  /** The sky stands, with all its stars. (The slow computer needs minutes for the last of them: there the walk goes on
   * with those that are there.) */
  async stands(ms = 40000) {
    const seen = async (whole) => {
      const now = await this.state();
      return now.stands && (!whole || now.whole) && now.names.length && now;
    };
    const s = await this.until(() => seen(this.slow === 1), ms);
    if (!s) throw new Fault(`the sky does not stand after ${(ms * this.slow) / 1000} s`);
    return (this.slow > 1 && (await this.until(() => seen(true), 5000))) || s;
  }
  /** The app opened anew (with a page before it, so that a Back too many is seen to leave the app). */
  async load() {
    this.place = 'the first screen';
    await this.page.goto('about:blank');
    await this.page.goto(this.start, { waitUntil: 'commit', timeout: 30000 * this.slow });
    if (!this.rooms) {
      await this.stands();
      return this.rest();
    }
    const s = await this.until(() => this.inRoom(ROOMS.today), 40000);
    if (!s) throw new Fault('Today does not open');
    return s;
  }
  /** The beginning of a path: the sky with nothing open; without the sky, Today. */
  async home() {
    if (this.rooms) return this.load();
    for (let i = 0; i < 4 && this.page.url().startsWith(this.url); i += 1) {
      const s = await this.state().catch(() => ({}));
      if (!s.stands || s.room !== 'drift' || s.street || s.veil || s.sheet || s.quiet) break;
      if (!s.menu && s.view === 'sky' && !s.char) return this.rest();
      await this.page.keyboard.press('Escape');
      await this.nap(350);
    }
    return this.load();
  }
  /** Choose a kanji in the sky. */
  async kanji() {
    const names = await this.until(async () => {
      const list = await this.ask(() => {
        const { all, shown, over, middle } = window.__eyes;
        return all('#night-field .sk-world button.sv-name[data-char]')
          .filter((e) => /^\p{Script=Han}$/u.test(e.dataset.char) && shown(e) && !over(e))
          .map((e) => ({ char: e.dataset.char, x: middle(e)[0], y: middle(e)[1] }))
          .filter(
            ({ x, y }) =>
              x > 40 && x < innerWidth - 40 && y > innerHeight * 0.14 && y < innerHeight * 0.74,
          );
      });
      return list.length && list;
    });
    if (!names) throw new Fault('no kanji stands on the screen');
    const far = (n) => Math.hypot(n.x - this.w / 2, n.y - this.h * 0.42);
    const known = names.filter((n) => KANJI.includes(n.char));
    const one = (known.length ? known : names).sort((a, b) => far(a) - far(b))[0];
    this.log('press the kanji', one.char);
    await this.press(one);
    const s = await this.until(async () => {
      const now = await this.state();
      return (now.view !== 'sky' || now.char === one.char) && now;
    });
    if (!s) throw new Fault(`${one.char} pressed in the sky does not open`);
    if (s.view !== 'sky')
      throw new Fault(`${one.char} pressed in the sky opens a page (${s.view}), not in place`);
    return (await this.rest()) || s;
  }
  /** A place that is not the opening one, to be found again by Back: a kanji chosen in the sky; without it, Today. */
  async begin() {
    const s = await this.home();
    return this.rooms ? s : this.kanji();
  }
  /** Through the sky's own search to a word. */
  async seek(word) {
    await this.touch({ sel: '#night-field .sk-find' }, 'the search of the sky');
    await this.touch({ sel: '#night-field input[type=search]' }, 'the search field of the sky');
    await this.page.keyboard.type(word, { delay: 25 });
    await this.touch(
      { sel: '#night-field .ki-hit', say: `^\\s*${word}` },
      `${word} in the search of the sky`,
      this.slow > 1 ? 24000 : 8000, // (the slow computer reads the dictionary for a minute)
    );
    const s = await this.until(async () => {
      const now = await this.state();
      return ((now.view === 'sky' && now.char === word) || now.view === 'word') && now;
    }, 7000);
    if (!s) throw new Fault(`${word}, chosen in the search of the sky, does not open`);
    return s.view === 'word' ? s : (await this.rest()) || s;
  }
  async menu() {
    if (!(await this.state()).menu) await this.touch({ sel: '#night-more' }, 'the menu button');
    if (!(await this.until(async () => (await this.state()).menu)))
      throw new Fault('the menu does not open');
    if (this.sawMenu) return;
    this.sawMenu = true;
    await this.nap(400);
    await this.audit('the menu');
  }
  /** Whether this room stands, with something to read (the Study Room is a page of its own inside the app). */
  async inRoom({ view }) {
    const s = await this.state();
    if (s.room !== view || s.moving) return null;
    const frame = view === 'study-room' ? this.study() : this.page;
    const reads = () =>
      (document.querySelector('#app main') || document.body)?.innerText.trim().length > 20;
    return !!frame && (await this.ask(reads, null, frame)) && s;
  }
  /** Into a room: from the sky by its menu, from another room by its tab. */
  async room(room) {
    const tabs = this.rooms || (await this.state()).room !== 'drift';
    if (!tabs) await this.menu();
    this.place = room.name;
    const doors = tabs ? '#primary-tabs .primary-tab' : '#night-rooms [data-door]';
    await this.touch({ sel: doors, ids: room.ids }, `${room.name} in the ${tabs ? 'bar' : 'menu'}`);
    const there = await this.until(() => this.inRoom(room), room === ROOMS.study ? 30000 : 8000);
    if (!there) throw new Fault(`${room.name} does not open`);
  }
  /** Back, one press, to the place where the path began. */
  async returns(from, at) {
    await this.back(from);
    const where = at.room === 'drift' ? 'the sky' : 'Today';
    const s = await this.until(async () => {
      const now = await this.state();
      return (
        now.room === at.room &&
        !now.sheet &&
        !now.moving &&
        !now.street &&
        !now.veil &&
        (now.stands || this.rooms) &&
        now
      );
    }, 6000);
    if (!s)
      throw new Fault(
        `Back from ${from} does not come back to ${where} (${(await this.state()).room} stands there)`,
      );
    if (this.rooms) return;
    const other = elsewhere(at, (await this.rest()) || s);
    if (other) throw new Fault(`after Back from ${from} ${other}`);
  }
  study() {
    return this.page.frames().find((f) => f.url().includes('shared-frame.html'));
  }
  /** Close the menu or panel that stands over the page, as a person does: a press beside it. */
  async shut() {
    for (let i = 0; i < 3; i += 1) {
      const beside = await this.ask(() => {
        const { all, shown } = window.__eyes;
        const scrims = all('.world-picker-scrim,.nav-scrim').filter(shown);
        for (let y = innerHeight - 20; scrims.length && y > 40; y -= 24)
          for (let x = innerWidth / 2; x < innerWidth; x += 40)
            if (scrims.includes(document.elementFromPoint(x, y))) return { x, y };
        return null;
      });
      if (!beside) return;
      await this.press(beside);
      await this.nap(400);
    }
  }
  /** Save on a word's own page. The app asks where the word goes before it keeps it: Review is its first answer. */
  async keep() {
    await this.touch({ sel: '#sheet-take' }, 'Save', 8000);
    const review = { sel: '#vocabulary-list-popover .save-place.is-review' };
    const asks = async () =>
      (await this.find(KEPT)) ? 'kept' : (await this.find(review)) && 'asks';
    if ((await this.until(asks, 8000)) === 'asks')
      await this.touch(review, 'Review, where the word is kept');
    return this.until(() => this.find(KEPT), 5000);
  }
}

/** From the first paint to the sky: one band of the screen, as fast as the browser gives its pictures. */
async function film(w, bad) {
  const band = [];
  const clip = { x: 0, y: Math.round(w.h * 0.3), width: w.w, height: 24 };
  await w.page.goto('about:blank');
  await w.page.goto(w.url, { waitUntil: 'commit', timeout: 30000 });
  const from = Date.now();
  let watching = true;
  const camera = (async () => {
    for (; watching; await sleep(15)) {
      const at = Date.now() - from;
      const shot = await w.picture({ clip, scale: 'css', timeout: 4000 });
      if (!shot) break;
      band.push([at, shot]);
    }
  })();
  const sky = await w.stands().finally(() => {
    watching = false;
    return camera;
  });
  w.log(
    `the sky stands after ${Date.now() - from} ms, ${band.length} pictures of the way there, ${sky.names.length} names`,
  );
  const light = band
    .map(([at, shot]) => [at, tone(w.tools.PNG, shot)])
    .find(([, t]) => t.light > LIGHT);
  if (light)
    bad(
      `a light page (rgb ${light[1].colour.join(' ')}) shows ${light[0]} ms after the start, before the night`,
    );
}

const walks = {
  async a(w, bad) {
    if (w.slow > 1) await w.load();
    else await film(w, bad);
    await w.rest();
    await w.audit('the sky');
    const { char } = await w.kanji();
    await w.audit('a kanji in the sky');
    // From the kanji to one of its words: a word's star beside it, else the words behind its caption.
    const star = () => w.find({ sel: '#night-field .sv-name[data-id^="w:"]', near: true });
    let word = await star();
    if (!word) {
      await w.touch(
        { sel: '#night-field .sk-words, #night-field .sk-legend [data-kind]' },
        `the words of ${char}`,
      );
      word = await w.until(async () => {
        const list = await w.ask(() =>
          window.__eyes
            .drawn()
            .filter(
              (q) =>
                q.clear &&
                q.key.startsWith('w:') &&
                q.x > 20 &&
                q.x < innerWidth - 20 &&
                q.y > 80 &&
                q.y < innerHeight - 60,
            ),
        );
        return (await star()) || list[list.length >> 1];
      }, 6000);
    }
    if (!word) throw new Fault(`no word of ${char} can be reached from it`);
    w.log('press the word', word.name || word.key);
    await w.press(word);
    const open = await w.until(async () => {
      const s = await w.state();
      return (s.view === 'word' || (s.view === 'sky' && s.char && s.char !== char)) && s;
    });
    if (!open) throw new Fault(`a word pressed beside ${char} does not open`);
    if (open.view === 'sky') {
      await w.rest();
      await w.touch(
        { sel: '#night-field .sk-legend [data-kind]' },
        `the way to the page of ${open.char}`,
      );
      if (!(await w.until(async () => (await w.state()).view === 'word')))
        throw new Fault(`the page of ${open.char} does not open`);
    }
    await w.nap(600);
    await w.audit("a word's page in the sky");
    const free = await w.until(() => w.ask(() => window.__eyes.empty()), 4000);
    if (!free) throw new Fault("the word's page has no empty space to press");
    await w.press({ x: free[0], y: free[1] });
    const after = await w.until(async () => {
      const s = await w.state();
      return s.view !== 'word' && s;
    }, 3500);
    if (!after) throw new Fault("a press on empty space does not close the word's page");
    if (after.view === 'sky' && !after.char)
      bad("a press on empty space beside a word's page closes everything, not one layer");
  },

  async b(w, bad) {
    /** Words, the word typed, its page. */
    const inWords = async (when) => {
      await w.room(ROOMS.words);
      await w.touch({ sel: '#nav-search-input' }, 'the field in Words');
      await w.page.keyboard.type(WORD, { delay: 20 });
      await w.touch(
        { sel: '.search-page-results button', say: WORD },
        `${WORD} in Words${when}`,
        8000,
      );
      if (!(await w.until(async () => (await w.state()).sheet)))
        throw new Fault(`${WORD} in Words${when} does not open`);
    };
    const kept = async (when) => {
      await inWords(when);
      if (!(await w.until(() => w.find(KEPT), 4000)))
        bad(`Words does not show ${WORD} as saved${when}`);
      await w.audit(`a word's page in Words${when}`);
    };
    await w.home();
    if (w.rooms) {
      await inWords('');
      if (!(await w.keep())) bad('the word is not saved after Save and a press on Review');
      await w.audit("a word's page in Words");
    } else {
      const star = () =>
        w.ask((word) => {
          const e = window.__eyes.all('#night-field .sv-name').find((n) => n.dataset.char === word);
          const s = e && getComputedStyle(e);
          return (
            e &&
            JSON.stringify([e.dataset, [...e.classList].sort(), s.color, s.textShadow, s.filter])
          );
        }, WORD);
      const s = await w.seek(WORD);
      if (s.view === 'word') bad(`the search of the sky opens the page of ${WORD}, not its star`);
      const before = await star();
      // the button's name begins with the word it saves: "電話 · Save"
      const save = { sel: '#night-field button', say: '(?:^|· )(?:save|keep|保存|しまう)$' };
      if (await w.until(() => w.find(save), 1500)) {
        await w.touch(save, `Save beside ${WORD}`);
        const from = Date.now();
        const answer = await w.until(
          () => w.find({ sel: save.sel, say: '(?:^|· )(?:saved|kept|保存済|保存した)' }),
          4000,
        );
        if (!answer) bad(`Save beside ${WORD} gives no answer`);
        else if (Date.now() - from > 1200 * w.slow)
          bad(`Save beside ${WORD} answers only after ${Date.now() - from} ms`);
        const changed = await w.until(async () => ![before, null].includes(await star()), 3000);
        if (!changed) bad(`the star of ${WORD} looks the same after Save`);
        await w.audit('a saved word in the sky');
      } else {
        bad(
          `${WORD} open in the sky has no Save (kept here by the way round, over its dictionary page)`,
        );
        if (s.view !== 'word')
          await w.touch(
            { sel: '#night-field .sk-legend [data-kind]' },
            `the way to the page of ${WORD}`,
          );
        await w.touch({ sel: '#night-field button', say: 'dictionary|辞書' }, 'Dictionary');
        if (!(await w.keep())) bad('the word is not saved on its dictionary page either');
      }
      await w.home();
      await kept('');
    }
    await w.load();
    await kept(' after a reload');
  },

  async c(w, bad) {
    let at = await w.begin();
    for (const room of Object.values(ROOMS)) {
      if (w.rooms && room === ROOMS.today) continue;
      try {
        await w.room(room);
        await w.audit(room.name);
        await w.returns(room.name, at);
      } catch (e) {
        if (!(e instanceof Fault)) throw e;
        bad(e.message);
        await w.shot(`fault c ${room.name}`);
        at = await w.begin();
      }
    }
    if (w.rooms) return;
    // The chosen kanji is a layer of its own: one more Back closes it and stays in the app.
    await w.back(`${at.char}, open in the sky,`);
    const shut = await w.until(async () => {
      const s = await w.state();
      return s.room === 'drift' && s.view === 'sky' && s.char !== at.char;
    }, 3500);
    if (!shut) bad(`with ${at.char} open in the sky, Back does nothing`);
  },

  async d(w, bad) {
    const at = await w.begin();
    await w.room(ROOMS.study);
    const front = () =>
      w.ask(
        () => {
          const side = document.querySelector('[data-study="front"]');
          return (side?.querySelector('.study-card') || side)?.innerText
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 60);
        },
        null,
        w.study(),
      );
    const start = w.study().locator('[data-start]:not(:disabled)').first();
    // (the card decides: the room draws itself anew at the press, and the browser may wait in vain for the button's answer)
    await start.click({ timeout: 9000 * w.slow }).catch(() => {});
    const first = await w.until(front, 9000);
    if (!first) {
      const offered = await start.isVisible().catch(() => false);
      throw new Fault(`the Study Room ${offered ? 'shows no card' : 'offers no way to begin'}`);
    }
    await w.nap(400);
    await w.audit('a card in the Study Room', w.study());
    // (without a way back there is no coming again: whether the card is kept can only be seen after it)
    await w.returns('a card in the Study Room', at);
    await w.room(ROOMS.study);
    const again = await w.until(front, 9000);
    if (!again) bad('back in the Study Room, the card that was open is gone');
    // (the words of a card stand apart while its page is being laid out: the same card reads with and without spaces)
    else if (again.replace(/\s/gu, '') !== first.replace(/\s/gu, ''))
      bad(
        `back in the Study Room another card stands there ("${again.slice(0, 20)}", before "${first.slice(0, 20)}")`,
      );
  },

  async e(w, bad) {
    const at = await w.begin();
    await w.room(ROOMS.read);
    const story = await w.touch(
      { sel: '#app button.shelf-open[data-article-id]' },
      'an article in Read',
    );
    const token = () => w.find({ sel: '#reader span.tok.content[data-word]', near: true });
    if (!(await w.until(token, 9000))) throw new Fault(`the article ${story.name} does not open`);
    await w.audit('an article');
    // the speaker: a recording plays, or the voice is asked for
    const sounds = async () => w.spoken + (await w.ask(() => window.__eyes.heard.length));
    const before = await sounds();
    const heard = async () => (await sounds()) > before;
    if (!(await w.until(() => w.find({ sel: '#listen-open, #listen-toggle' }), 4000)))
      bad('the article has no speaker');
    else {
      if (await w.find({ sel: '#listen-open' }))
        await w.touch({ sel: '#listen-open' }, 'the speaker of the article');
      if (!(await w.until(heard, 700)))
        await w.touch({ sel: '#listen-toggle' }, 'Play in the article');
      if (!(await w.until(heard, 5000))) bad('the speaker of the article says nothing');
      if (await w.ask(() => window.__eyes.heard.some((h) => h.startsWith('the system'))))
        bad("the article is read by the system's own voice");
    }
    let word = await token();
    for (let i = 0; i < 12 && (!word || word.under); i += 1) {
      await w.ask((by) => window.scrollBy({ top: by, behavior: 'instant' }), w.h * 0.4);
      await w.nap(250);
      word = await token();
    }
    if (!word || word.under) throw new Fault('no word of the article can be reached');
    // (the app answers a word in steps: its reading, its English, then the small page of both)
    let small = null;
    for (let i = 0; i < 4 && !small; i += 1) {
      await w.press((await w.find({ sel: `#reader .tok[data-index="${word.index}"]` })) || word);
      small = await w.until(() => w.find({ sel: '#mini' }), 1600);
    }
    if (!small) throw new Fault('a word pressed in the article opens nothing');
    await w.audit('a word in an article');
    const { scroll } = await w.state();
    await w.touch({ sel: '#mini .mini-word' }, "the way to the word's page");
    if (!(await w.until(async () => (await w.state()).sheet)))
      throw new Fault("the word's page does not open from the article");
    await w.nap(400);
    await w.audit("a word's page from an article");
    await w.back("the word's page");
    const reading = await w.until(async () => {
      const s = await w.state();
      return !s.sheet && s.room === 'reader' && s;
    }, 6000);
    if (!reading)
      throw new Fault(
        `Back from the word's page does not come back to the article (${(await w.state()).room} stands there)`,
      );
    if (Math.abs(reading.scroll - scroll) > 40)
      bad(`after Back from the word's page the article has moved by ${reading.scroll - scroll} px`);
    // the word that was pressed is still open in its line (its reading, its English): Back closes it first, as Escape does
    const opened = () =>
      w.ask(() => Boolean(document.querySelector('#mini, #reader .tok[data-ladder-rung]')));
    if (await opened()) {
      await w.back('the open word');
      if (!(await w.until(async () => !(await opened()), 3000)))
        throw new Fault('Back does not close the open word of the article');
      if ((await w.state()).room !== 'reader')
        bad('Back closes the open word and leaves the article too');
    }
    await w.back('the article');
    const next = await w.until(async () => {
      const s = await w.state();
      return s.room !== 'reader' && s;
    }, 6000);
    if (!next) throw new Fault('Back from the article does nothing');
    if (next.room === 'shelf') await w.returns('Read, after an article,', at);
    else if (next.room !== at.room) bad(`Back from the article opens ${next.room}, not Read`);
  },

  async f(w, bad) {
    const at = await w.begin();
    w.place = 'the Kyoto street';
    const door = { sel: '#night-field .sk-lane, #night-field .sk-pagoda' };
    if (await w.find(door)) await w.touch(door, 'the way to Kyoto');
    else {
      await w.menu();
      await w.touch(
        { sel: '#night-rooms [data-door]', ids: ['bunki-sky-switch'] },
        'Kyoto street in the menu',
      );
    }
    const from = Date.now();
    const street = await w.until(async () => {
      const [s, aged, signs] = await w.ask(() => {
        const { state, old } = window.__eyes;
        return [state(), old(), window.__SKY_LAB__?.city?.signTargets?.length];
      });
      for (const text of aged) w.aged.set(text, ['on the way to Kyoto']);
      return s.street === 'live' && !s.veil && signs;
    }, 30000);
    if (!street) throw new Fault('the Kyoto street does not come');
    w.log(`the street stands after ${Date.now() - from} ms`);
    // a sign near the eye that a finger reaches, found by the street's own sight
    const sign = await w.until(
      () =>
        w.ask(() => {
          const { camera, city, pickTargetAt } = window.__SKY_LAB__;
          const r = document.querySelector('.bunki-kyoto-wrap').getBoundingClientRect();
          const list = [];
          for (const s of city.signTargets) {
            const p = s.pos.clone().project(camera);
            const x = r.left + (p.x / 2 + 0.5) * r.width;
            const y = r.top + (0.5 - p.y / 2) * r.height;
            if (Math.abs(p.z) > 1 || Math.abs(p.x) > 0.86 || Math.abs(p.y) > 0.7) continue;
            if (
              document.elementFromPoint(x, y)?.tagName !== 'CANVAS' ||
              pickTargetAt(x, y)?.sign?.text !== s.text
            )
              continue;
            list.push({ x, y, text: s.text, far: camera.position.distanceTo(s.pos) });
          }
          return list.sort((a, b) => a.far - b.far)[0];
        }),
      8000,
      200,
    );
    await w.audit('the Kyoto street');
    let left = false;
    if (!sign) bad('no sign of the street can be pressed');
    else {
      w.log('press the sign', sign.text);
      await w.press(sign);
      if (!(await w.until(async () => (await w.state()).card, 3500)))
        bad(`the sign ${sign.text} opens no card`);
      else {
        await w.audit("a sign's card in the street");
        await w.back("a sign's card");
        await w.until(async () => !(await w.state()).card, 3000);
        await w.nap(500);
        const s = await w.state();
        left = s.street !== 'live' || s.veil;
        if (s.card) bad("Back does not close the sign's card");
        if (left) bad("Back from a sign's card leaves the street as well");
      }
    }
    if (!left) return w.returns('the Kyoto street', at);
    const now = await w.rest(9000);
    const other = now ? elsewhere(at, now) : 'the sky does not stand';
    if (other) bad(`after the Kyoto street ${other}`);
  },

  async g(w) {
    await w.home();
    if (await w.find({ sel: '#night-field .sk-home' }))
      await w.touch({ sel: '#night-field .sk-home' }, 'Home sky');
    const at = await w.rest();
    await w.touch({ sel: '#night-field .sk-yama' }, 'the sign Kii at the foot of the sky');
    const hills = await w.until(
      async () => (await w.state()).quiet && w.find({ sel: '#night-field .sk-peak' }),
      6000,
    );
    if (!hills) throw new Fault('the Kii mountains do not come');
    await w.nap(900);
    await w.audit('the Kii mountains');
    await w.back('the Kii mountains');
    if (!(await w.until(async () => !(await w.state()).quiet, 4000)))
      throw new Fault('Back from the Kii mountains does nothing');
    const now = await w.rest();
    const other = now ? elsewhere(at, now) : 'the sky does not stand';
    if (other) throw new Fault(`after the Kii mountains ${other}`);
  },

  async h(w, bad) {
    await w.home();
    const { look } = await w.state();
    // Today as it was, to be held against Today as it will be
    if (!w.rooms) await w.room(ROOMS.today);
    const paper = await w.ground();
    if (!w.rooms) await w.back('Today').then(() => w.home());

    // one choice of colour: a night one
    if (w.rooms) {
      await w.touch({ sel: '.bar-gate' }, 'the menu of the room');
      await w.touch({ sel: '#nav-look' }, 'Look in the menu of the room');
    } else {
      await w.menu();
      await w.touch({ sel: '#night-rooms [data-door]', say: '^(?:look|配色)' }, 'Look in the menu');
    }
    if (!(await w.until(() => w.find({ sel: STONES }), 4000)))
      throw new Fault('Look opens no colours');
    await w.nap(300);
    await w.audit('the colours');
    const stone =
      '.lk-chooser .lk-stone[data-look=kaku], .world-picker [data-row=night] .world-stone[aria-pressed=false]';
    await w.touch({ sel: stone }, 'a night colour');
    await w.nap(900);
    // under a finger the stones stay until it presses beside them (Escape would give the colour back)
    const beside = await w.ask(() => {
      const panel = window.__eyes
        .all('.lk-chooser .lk-panel')
        .find(window.__eyes.shown)
        ?.getBoundingClientRect();
      return (
        panel && {
          x: innerWidth / 2,
          y: panel.bottom + 40 < innerHeight ? panel.bottom + 40 : panel.top - 40,
        }
      );
    });
    if (beside) await w.press(beside);
    await w.shut();
    const chosen = (await w.state()).look;
    if (!w.rooms && chosen === look) bad('the colour chosen in the menu does not change the sky');

    // one choice of level
    const levelSaid = async () => {
      await w.menu();
      return (
        /N[1-5]/.exec(
          (await w.find({ sel: '#night-rooms [data-door=night-level]' }))?.words || '',
        )?.[0] || ''
      );
    };
    let level = '';
    if (!w.rooms) {
      const former = await levelSaid();
      await w.touch({ sel: '#night-rooms [data-door=night-level]' }, 'Level in the menu');
      const slider = await w.until(() => w.find({ sel: '#lvl' }), 4000);
      if (!slider) throw new Fault('Level opens no slider');
      // the sky's slider may stand at "All levels": the first press down comes to the learner's own level, the next moves it
      await w.page.keyboard.press('ArrowRight');
      await w.nap(250);
      await w.page.keyboard.press(former === 'N5' ? 'ArrowLeft' : 'ArrowRight');
      await w.nap(250);
      await w.shot('the level');
      await w.page.keyboard.press('Enter');
      level = await levelSaid();
      if (!level) bad('the menu does not say which level is chosen');
      else if (level === former) bad(`the level stays ${former} when it is moved`);
    }

    // one choice of language
    if (w.rooms) await w.touch({ sel: '#lang button' }, 'the language in the bar');
    else await w.touch({ sel: '#night-rooms [data-door=lang]' }, 'the language in the menu');
    const label = () =>
      w.ask(
        (rooms) =>
          document
            .querySelector(rooms ? '#primary-tabs .primary-tab-label' : '#night-more')
            ?.getAttribute(rooms ? 'title' : 'aria-label') ||
          document.querySelector('#primary-tabs .primary-tab-label')?.textContent ||
          '',
        w.rooms,
      );
    if (!(await w.until(async () => JAPANESE.test(await label()), 5000)))
      throw new Fault('the language chosen does not change the screen');

    const said = {
      today: () =>
        document.querySelector('#primary-tabs .primary-tab-label')?.innerText ||
        document.querySelector('#app main')?.innerText,
      words: () => document.getElementById('nav-search-input')?.placeholder,
      read: () => document.querySelector('#app .shelf-masthead h1, #app main h1')?.innerText,
      study: () =>
        window.__eyes
          .all('button')
          .filter(window.__eyes.shown)
          .map((e) => e.innerText)
          .join(' '),
    };
    const dark = async (name, when) => {
      const now = await w.ground();
      if (now.light > LIGHT)
        bad(
          `${when}${name} is a light page (rgb ${now.colour.join(' ')}) after a night colour was chosen`,
        );
      else if (
        name === 'Today' &&
        Math.hypot(...now.colour.map((c, i) => c - paper.colour[i])) < 2.5
      )
        bad(`${when}Today keeps the colour it had`);
    };
    const look2 = async (when, keys) => {
      if (!w.rooms) {
        const s = await w.state();
        if (s.look !== chosen) bad(`${when}the sky has lost its colour`);
        if (!JAPANESE.test(await label())) bad(`${when}the sky is not in Japanese`);
        const now = level && (await levelSaid());
        if (now !== level) bad(`${when}the sky says ${now || 'no level'}, not ${level}`);
      }
      for (const key of keys) {
        const room = ROOMS[key];
        if (!(await w.inRoom(room))) await w.room(room);
        const words = await w.until(
          () => w.ask(said[key], null, key === 'study' ? w.study() : undefined),
          5000,
        );
        if (!JAPANESE.test(words || ''))
          bad(`${when}${room.name} is not in Japanese ("${(words || '').slice(0, 24)}")`);
        if (key !== 'study') await dark(room.name, when); // (the Study Room keeps a look of its own)
        if (key === 'words' && level) {
          const near = await w.ask(
            () => /N[1-5]/.exec(document.getElementById('words-idioms')?.innerText || '')?.[0],
          );
          if (near && near !== level) bad(`${when}Words says ${near}, the sky ${level}`);
        }
        await w.audit(`${room.name} in Japanese`);
        if (key === 'read') {
          await w.touch({ sel: '#app button.shelf-open[data-article-id]' }, 'an article in Read');
          const tool = await w.until(
            () =>
              w.ask(
                () =>
                  document.querySelector(
                    '#listen-open .tool-word, #primary-tabs .primary-tab-label',
                  )?.innerText,
              ),
            6000,
          );
          if (!JAPANESE.test(tool || ''))
            bad(`${when}an article is not in Japanese ("${tool || ''}")`);
          await dark('an article', when);
          await w.audit('an article in Japanese');
          await w.back('the article');
          await w.until(() => w.inRoom(ROOMS.read), 3000);
        }
      }
    };
    await look2('', ['today', 'words', 'read', 'study']);
    await w.load();
    await look2('after a reload ', ['today', 'study']);
  },

  async i(w) {
    // When no earlier path has checked a screen, check the opening screen.
    if (!w.audited) {
      await w.home();
      await w.audit('the first screen');
    }
  },

  async j(w) {
    await w.home();
    await w.menu();
    await w.touch({ sel: '#night-rooms [data-door=ginga-symbol]' }, 'All destinations in the menu');
    await w.nap(600);
    await w.audit('all destinations');
  },
};

/** One engine at one size. Resolves to the number of paths that failed. */
async function walk(options, paths) {
  const w = new Walk(options);
  let failed = 0;
  try {
    await w.open();
    for (const key of paths) {
      const faults = [];
      const start = Date.now();
      const what = PATHS[key][w.rooms ? 1 : 0];
      w.log(`--- ${key}: ${what}`);
      try {
        await walks[key](w, (text) => faults.push(text));
      } catch (e) {
        faults.push(e instanceof Fault ? e.message : `the walk stopped: ${oneLine(e, 160)}`);
        const { names, ...where } = await w.state().catch(() => ({ names: [] }));
        w.log('it stopped at', JSON.stringify({ ...where, names: names.length }));
        await w.shot(`fault ${key}`);
      }
      // Include faults found after i, or on a subset that does not request i.
      const last = key === paths.at(-1);
      if (key === 'i' || last) {
        for (const [text, places] of w.wrong)
          faults.push(`${text} [${places.slice(0, 3).join(', ')}]`);
        for (const text of w.trouble) faults.push(text);
        w.wrong.clear();
        w.trouble.clear();
      }
      if (last && !w.rooms)
        for (const [text, places] of w.aged)
          faults.push(`${text} [${places.slice(0, 3).join(', ')}]`);
      if (faults.length) failed += 1;
      const seconds = Math.round((Date.now() - start) / 1000);
      console.log(
        `${w.tag} ${key} ${faults.length ? `NO  ${faults.join(' | ')}` : `ok  ${what}`} (${seconds} s)`,
      );
    }
  } finally {
    await Promise.race([
      w.browser?.close(),
      sleep(5000).then(() => {
        throw new Fault('browser did not close within 5 s');
      }),
    ]);
  }
  if (w.trouble.size) throw new Fault([...w.trouble].join(' | '));
  const seconds = Math.round((Date.now() - w.t0) / 1000);
  console.log(
    `${w.tag} ${failed ? `${failed} of ${paths.length} paths failed` : `all ${paths.length} paths ok`} in ${seconds} s`,
  );
  return failed;
}

async function main() {
  const {
    URL: url,
    SIZE,
    ENGINE,
    PATHS: only,
    OUT,
    TRACE,
    WITHOUT_SKY,
    SLOW,
    WORKER,
  } = process.env;
  if (!/^https?:\/\//.test(url || '')) {
    console.error('need URL=http://… (a finished whole app)');
    return 2;
  }
  const rooms = WITHOUT_SKY === '1';
  const slow = SLOW === '1' ? 4 : Math.max(1, Number(SLOW) || 1);
  const available = Object.keys(PATHS).filter(
    (key) => (!rooms || PATHS[key][1]) && (slow === 1 || key !== 'f'),
  );
  const wanted = only?.split(',').map((key) => key.trim());
  const paths = wanted ? available.filter((key) => wanted.includes(key)) : available;
  if (!paths.length || (wanted && paths.length !== wanted.length)) {
    console.error(`Invalid PATHS: choose one or more of ${available.join(',')}, each only once`);
    return 2;
  }
  process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = '1'; // a picture shows the screen as it stands, without waiting for a font
  const need = createRequire(import.meta.url);
  const tools = { playwright: need('playwright'), PNG: need('pngjs').PNG };
  if (OUT) mkdirSync(OUT, { recursive: true });
  let failed = 0;
  let broken = false;
  for (const size of SIZE ? [SIZE] : SIZES)
    for (const engine of ENGINE ? [ENGINE] : ENGINES)
      try {
        const options = {
          url: url.replace(/\/*$/, '/'),
          engine,
          size,
          out: OUT && resolve(OUT),
          trace: !!TRACE,
          rooms,
          slow,
          worker: WORKER === '1',
          tools,
        };
        failed += await walk(options, paths);
      } catch (e) {
        broken = true;
        console.log(`${engine} ${size} the walk could not be made: ${oneLine(e, 200)}`);
      }
  if (broken) return 2;
  return failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  process.exit(await main());
