// The app's ear for a film helper, against a made-up window, frame and helper. No browser, no network, no record.
import assert from 'node:assert/strict';
import { Blob } from 'node:buffer';
import { test } from 'node:test';
import { setImmediate } from 'node:timers';
import { createHelper } from '../../prototypes/corridor/modules/rooms/films/film-helper.mjs';

const PLAYER = 'https://www.youtube.com';
const APP = 'http://127.0.0.1:8750';
const FILM = 'kkkkkkkkkkk';
const settle = () => new Promise((done) => setImmediate(done));

/** A page, a player's frame that answers every greeting as long as it is alive, and a clock moved by hand. */
function stage({ film = FILM, withFrame = true } = {}) {
  const listeners = new Set();
  const heard = { frame: [], page: [], here: [], lines: [], now: [] };
  const timers = new Set();
  let ms = 0;
  const page = {
    location: { origin: APP },
    addEventListener: (_, f) => listeners.add(f),
    removeEventListener: (_, f) => listeners.delete(f),
    postMessage: (message, to) => heard.page.push({ ...message, origin: to }),
  };
  const view = {
    postMessage: (message, to) => {
      heard.frame.push({ ...message, origin: to });
      if (message.say === 'hello' && s.alive && greeting) player(greeting);
    },
  };
  const frame = { contentWindow: view };
  let greeting = null; // what the player said last about itself
  const later = (then, wait) => {
    const timer = { at: ms + wait, then };
    timers.add(timer);
    return () => timers.delete(timer);
  };
  const send = (data, source, origin) => {
    for (const f of [...listeners]) f({ data, source, origin });
  };
  const player = (m, more = {}) => {
    if (m.say === 'here' && !more.source && !more.origin) greeting = m;
    send(
      { bunki: 'film', v: 1, film: FILM, ...m },
      more.source ?? frame.contentWindow,
      more.origin ?? PLAYER,
    );
  };
  const s = { alive: true };
  const more = (of = film) =>
    createHelper({
      page,
      film: of,
      later,
      frame: withFrame ? () => frame : null,
      onHere: (x) => heard.here.push(x),
      onLines: (x) => heard.lines.push(x),
      onNow: (x) => heard.now.push(x),
    });
  return Object.assign(s, {
    helper: more(),
    more,
    heard,
    listeners,
    timers,
    frame,
    view,
    raw: send,
    page,
    player,
    beside: (m, more = {}) =>
      send({ bunki: 'film', v: 1, to: 'app', ...m }, more.source ?? page, more.origin ?? APP),
    async pass(wait) {
      for (const end = ms + wait; ms < end;) {
        ms = Math.min(end, ms + 50);
        for (const timer of [...timers])
          if (timers.has(timer) && timer.at <= ms) {
            timers.delete(timer);
            timer.then();
          }
        await settle();
      }
    },
  });
}
const here = { say: 'here', can: ['lines', 'now', 'keep'], born: 1 };
const sound = () => new Blob([new Uint8Array(900)], { type: 'audio/mp4' });
const still = () => new Blob([new Uint8Array(700)], { type: 'image/webp' });
const caption = { fromMs: 1000, toMs: 2000, text: '猫がいます。' };
const list = { say: 'lines', captions: [caption], by: 'maker', lang: 'ja', at: 5 };

test('no helper: every question is answered quietly, keep at once, the others after one short wait', async () => {
  const s = stage();
  s.helper.want();
  const none = { sound: null, still: null, why: 'not here' };
  assert.deepEqual(await s.helper.keep({ fromMs: 1000, toMs: 2000 }), none);
  const asked = [
    s.helper.copy({ fromMs: 1000, toMs: 2000 }),
    s.helper.count(),
    s.helper.forget({ all: true }),
  ];
  await s.pass(400);
  const nothing = { copies: 0, bytes: 0, why: 'not here' };
  assert.deepEqual(await Promise.all(asked), [none, nothing, nothing]);
  assert.deepEqual(await s.helper.copy({ fromMs: 1, toMs: 2 }), none); // no second wait
  assert.deepEqual([s.heard.here, s.heard.lines, s.heard.now], [[], [], []]);
  assert.equal(s.timers.size, 0);
});

test('the words are asked for once, in whichever order player and room are ready', () => {
  const early = stage();
  early.helper.want();
  assert.ok(!early.heard.frame.some((m) => m.say === 'want'));
  early.player(here);
  early.player(here); // the same player says it twice
  const late = stage();
  late.player(here);
  late.helper.want({ keep: false });
  for (const [s, keep] of [
    [early, true],
    [late, false],
  ]) {
    const wants = s.heard.frame.filter((m) => m.say === 'want');
    assert.equal(wants.length, 1);
    assert.deepEqual(wants[0], {
      bunki: 'film',
      v: 1,
      film: FILM,
      say: 'want',
      words: true,
      keep,
      origin: PLAYER,
    });
    assert.deepEqual(s.heard.here, [{ can: ['lines', 'now', 'keep'] }]);
  }
});

test('the list comes once; a player that loads anew is asked only for what is missing', () => {
  const s = stage();
  s.helper.want();
  s.player(here);
  s.player(list);
  s.player(list);
  s.player({ say: 'now', atMs: 10, lines: ['猫'] });
  assert.deepEqual(s.heard.lines, [{ captions: [caption], by: 'maker', lang: 'ja', at: 5 }]);
  assert.deepEqual(s.heard.now, []);
  s.player({ ...here, born: 2 });
  assert.equal(s.heard.frame.filter((m) => m.say === 'want').at(-1).words, false);
});

test('words that are stored already are not asked for, and sentences can be kept all the same', () => {
  const s = stage();
  s.helper.want({ words: false });
  s.player(here);
  s.player(list);
  const sent = s.heard.frame.find((m) => m.say === 'want');
  assert.deepEqual([sent.words, sent.keep, s.heard.lines.length], [false, true, 0]);
});

test('nothing that came unasked is passed on', () => {
  const s = stage();
  s.player(here);
  s.player(list);
  s.player({ say: 'now', atMs: 10, lines: ['猫'] });
  assert.deepEqual([s.heard.lines, s.heard.now], [[], []]);
});

test('no list: the reason comes through, and the list may still follow', () => {
  const s = stage();
  s.helper.want();
  s.player(here);
  s.player({ say: 'lines', captions: [], why: 'live' });
  s.player({ say: 'now', atMs: 1234.4, lines: [' 猫が ', '', 7] });
  s.player(list);
  const other = stage();
  other.helper.want();
  other.player(here);
  other.player({ say: 'lines', captions: [], why: 'other', have: ['English', 5, 'x'.repeat(900)] });
  other.player({ say: 'lines', captions: [], why: 'something new' });
  assert.deepEqual(
    s.heard.lines.map((l) => [l.captions.length, l.why]),
    [
      [0, 'live'],
      [1, undefined],
    ],
  );
  assert.deepEqual(s.heard.now, [{ atMs: 1234, lines: ['猫が'] }]);
  assert.equal(other.heard.lines.length, 1);
  assert.deepEqual(
    other.heard.lines[0].have.map((name) => name.length),
    [7, 60],
  );
});

test('another window, another address, another film, another version: as if nobody had spoken', () => {
  const s = stage();
  s.helper.want();
  const strange = { postMessage() {} };
  s.player(here, { source: strange });
  s.player(here, { origin: 'https://www.youtube.com.example' });
  s.player(here, { origin: APP });
  s.player({ ...here, film: 'zzzzzzzzzzz' });
  s.raw({ bunki: 'film', v: 2, film: FILM, ...here }, s.view, PLAYER);
  s.raw(JSON.stringify({ bunki: 'film', v: 1, film: FILM, ...here }), s.view, PLAYER);
  for (const broken of [null, 5, 'x', [], { bunki: 'film' }]) s.raw(broken, s.view, PLAYER);
  s.beside({ say: 'here' }, { source: strange });
  s.beside({ say: 'here' }, { origin: 'http://127.0.0.1:9999' });
  assert.deepEqual(s.heard.here, []);
  s.player(here);
  s.player(list, { source: strange });
  assert.deepEqual(s.heard.lines, []);
  assert.equal(s.heard.here.length, 1);
});

test('captions are checked one by one: numbers, lengths, order; text stays text', () => {
  const s = stage();
  s.helper.want();
  s.player(here);
  const long = 'あ'.repeat(5000);
  const html = '<img src=x onerror=alert(1)>';
  s.player({
    ...list,
    captions: [
      { fromMs: 5000, toMs: 4000, text: '後' },
      {
        fromMs: 3000,
        toMs: 3500,
        text: html,
        words: [{ at: 2, ms: 3100 }, { at: 999, ms: 1 }, null],
      },
      { fromMs: NaN, toMs: 1, text: 'x' },
      { fromMs: -1, toMs: 1, text: 'x' },
      { fromMs: Infinity, toMs: 1, text: 'x' },
      { fromMs: '1', toMs: 2, text: 'x' },
      { fromMs: 1, toMs: 2, text: 8 },
      { fromMs: 1, toMs: 2, text: '   ' },
      null,
      { fromMs: 1, toMs: 2, text: long },
    ],
  });
  assert.deepEqual(s.heard.lines[0].captions, [
    { fromMs: 1, toMs: 2, text: long.slice(0, 500) },
    { fromMs: 3000, toMs: 3500, text: html, words: [{ at: 2, ms: 3100 }] },
    { fromMs: 5000, toMs: null, text: '後' },
  ]);
  const many = stage();
  many.helper.want();
  many.player(here);
  many.player({ ...list, captions: Array(30_000).fill(caption) });
  assert.equal(many.heard.lines[0].captions.length, 20_000);
});

test('a kept sentence comes back to the one who asked, and only real sound and pictures count', async () => {
  const s = stage();
  s.player(here);
  const first = s.helper.keep({ fromMs: 1000.4, toMs: 2000 });
  const second = s.helper.keep({ fromMs: 3000, toMs: 4000 });
  const [one, two] = s.heard.frame.filter((m) => m.say === 'keep');
  assert.deepEqual([one.fromMs, one.toMs, two.fromMs], [1000, 2000, 3000]);
  s.player({ say: 'kept', n: two.n, sound: 'no blob', still: sound(), why: '<b>' });
  s.player({ say: 'kept', n: 77, sound: sound(), still: still(), why: '' });
  s.player({ say: 'kept', n: one.n, sound: sound(), still: still(), why: '' });
  const kept = await first;
  assert.deepEqual([kept.sound.size, kept.still.size, kept.why], [900, 700, '']);
  assert.deepEqual(await second, { sound: null, still: null, why: 'unknown' });
  assert.equal(s.timers.size, 1); // only the greeting
  assert.equal((await s.helper.keep({ fromMs: 0, toMs: 40_001 })).why, 'long');
  for (const wrong of [
    {},
    { fromMs: 5, toMs: 5 },
    { fromMs: '1', toMs: 2 },
    { fromMs: -1, toMs: 2 },
  ])
    assert.equal((await s.helper.keep(wrong)).why, 'wrong');
});

test('the helper goes away in the middle: whoever waits is told at once, and the app goes on', async () => {
  const s = stage();
  s.player(here);
  s.beside({ say: 'here' });
  const kept = s.helper.keep({ fromMs: 1000, toMs: 2000 });
  const copied = s.helper.copy({ fromMs: 1000, toMs: 2000 });
  await settle();
  s.player({ say: 'gone' });
  s.beside({ say: 'gone' });
  assert.equal((await kept).why, 'not here');
  assert.equal((await copied).why, 'not here');
  assert.deepEqual(s.heard.here.at(-1), { can: [] });
  assert.equal((await s.helper.keep({ fromMs: 1000, toMs: 2000 })).why, 'not here');
});

test('a frame that was closed or led elsewhere ends every open question within a second', async () => {
  const ways = {
    silent: (s) => (s.alive = false),
    'out of the page': (s) => (s.frame.contentWindow = null),
    'another page in it': (s) => (s.view.postMessage = () => {}),
    'sending to it fails': (s) =>
      (s.view.postMessage = () => {
        throw new Error('no such window');
      }),
  };
  for (const [name, happens] of Object.entries(ways)) {
    const s = stage();
    s.player(here);
    const open = [
      s.helper.keep({ fromMs: 0, toMs: 40_000 }),
      s.helper.keep({ fromMs: 50_000, toMs: 52_000 }),
    ];
    await s.pass(5000);
    let over = 0;
    for (const one of open) one.then(() => (over += 1));
    await settle();
    assert.equal(over, 0, `${name}: the sentence is still being said`);
    happens(s);
    await s.pass(1000);
    assert.equal(over, 2, `${name}: still open after a second`);
    assert.deepEqual(
      (await Promise.all(open)).map((kept) => kept.why),
      ['not here', 'not here'],
    );
    assert.deepEqual(s.heard.here.at(-1), { can: [] });
    assert.equal(s.timers.size, 0, `${name}: a timer is left`);
  }
});

test('a frame that was only very busy is taken back with its next word', async () => {
  const s = stage();
  s.helper.want();
  s.player(here);
  s.alive = false;
  const kept = s.helper.keep({ fromMs: 1000, toMs: 3000 });
  await s.pass(1000);
  assert.equal((await kept).why, 'not here');
  s.alive = true;
  s.player(here);
  assert.deepEqual(s.heard.here.at(-1), { can: ['lines', 'now', 'keep'] });
  const again = s.helper.keep({ fromMs: 1000, toMs: 3000 });
  s.player({ say: 'kept', n: s.heard.frame.at(-2).n, sound: sound(), still: null, why: '' });
  assert.equal((await again).sound.size, 900);
});

test('a helper that is there but never answers is given up after a while', async () => {
  const s = stage();
  s.player(here);
  s.beside({ say: 'here' });
  const kept = s.helper.keep({ fromMs: 1000, toMs: 3000 });
  const copied = s.helper.copy({ fromMs: 1000, toMs: 3000 });
  await s.pass(3000);
  assert.equal((await copied).why, 'not here');
  await s.pass(8950);
  let over = false;
  kept.then(() => (over = true));
  await settle();
  assert.equal(over, false); // the sentence may still be being said
  await s.pass(50);
  assert.equal((await kept).why, 'not here');
  assert.equal(s.timers.size, 0);
});

test('two helpers on one page: each gets the answer to its own question, in any order', async () => {
  // Two from this file, and two from fresh copies of it: a page that loads a file anew after an update has both.
  const file = '../../prototypes/corridor/modules/rooms/films/film-helper.mjs';
  const fresh = await Promise.all([import(`${file}?one`), import(`${file}?two`)]);
  const s = stage();
  const other = s.more();
  const more = fresh.map((copy) => copy.createHelper({ page: s.page, film: 'zzzzzzzzzzz' }));
  s.player(here);
  s.beside({ say: 'here' });
  const size = (n) => new Blob([new Uint8Array(n)], { type: 'audio/mp4' });
  const kept = [
    s.helper.keep({ fromMs: 1000, toMs: 2000 }),
    other.keep({ fromMs: 5000, toMs: 6000 }),
  ];
  const copied = [s.helper, other, ...more].map((one, i) =>
    one.copy({ film: FILM, fromMs: i, toMs: 9 }),
  );
  await settle();
  const keeps = s.heard.frame.filter((m) => m.say === 'keep');
  const copies = s.heard.page.filter((m) => m.say === 'copy');
  assert.equal(new Set([...keeps, ...copies].map((m) => m.n)).size, 6);
  for (const m of keeps.reverse())
    s.player({ say: 'kept', n: m.n, sound: size(m.fromMs), why: '' });
  for (const m of copies.reverse())
    s.beside({ say: 'copy', n: m.n, sound: size(m.fromMs + 1), why: '' });
  const sizes = async (all) => (await Promise.all(all)).map((one) => one.sound.size);
  assert.deepEqual(await sizes(kept), [1000, 5000]);
  assert.deepEqual(await sizes(copied), [1, 2, 3, 4]);
  for (const one of more) one.close();
});

test('whatever breaks around it, nothing is thrown, nothing rejected, and no timer is left', async () => {
  const s = stage();
  s.player(here);
  s.beside({ say: 'here' });
  const broken = () => {
    throw new Error('broken');
  };
  s.page.postMessage = broken;
  for (const ask of ['copy', 'forget', 'count'])
    assert.equal(
      (await s.helper[ask]({ film: FILM, fromMs: 1, toMs: 2 })).why,
      'not here',
      `${ask} on a page that is going away`,
    );
  for (const nothing of [null, undefined, 5, 'x']) {
    assert.equal((await s.helper.keep(nothing)).why, 'wrong');
    assert.equal((await s.helper.copy(nothing)).why, 'wrong');
    assert.equal((await s.helper.forget(nothing)).why, 'wrong');
    s.helper.want(nothing);
  }
  Object.defineProperty(s.frame, 'contentWindow', { get: broken });
  assert.equal((await s.helper.keep({ fromMs: 1, toMs: 2 })).why, 'not here');
  s.raw({ bunki: 'film', v: 1, film: FILM, say: 'here' }, s.view, PLAYER); // and while listening
  s.helper.want();
  s.helper.close();
  assert.deepEqual([s.listeners.size, s.timers.size], [0, 0]);
});

test("a fault in the room's own code is reported, and the helper goes on", () => {
  const { reportError } = globalThis;
  const faults = [];
  globalThis.reportError = (fault) => faults.push(fault.message);
  try {
    const s = stage();
    s.helper.close();
    const lines = [];
    const helper = createHelper({
      page: s.page,
      film: FILM,
      frame: s.frame,
      later: () => () => {},
      onHere: () => {
        throw new Error('the room is not ready');
      },
      onLines: (x) => lines.push(x),
    });
    helper.want();
    s.player(here);
    s.player(list);
    assert.deepEqual([faults, lines.length], [['the room is not ready'], 1]);
  } finally {
    globalThis.reportError = reportError;
  }
});

test('the second of a word: the first word too, each place once, none for a space or before its caption', () => {
  const s = stage();
  s.helper.want();
  s.player(here);
  const words = [
    { at: 0, ms: 1000 },
    { at: 1, ms: 1200 },
    { at: 2, ms: 1300 }, // the space
    { at: 3, ms: 900 }, // before its caption
    { at: 3, ms: 1400 },
    { at: 3, ms: 1500 }, // twice
    { at: 'x', ms: 1600 },
    { at: 0.5, ms: 1700 },
    { at: 9, ms: 1800 },
  ];
  s.player({ ...list, captions: [{ fromMs: 1000, toMs: 2000, text: '猫が いる', words }] });
  assert.deepEqual(s.heard.lines[0].captions[0].words, [
    { at: 0, ms: 1000 },
    { at: 1, ms: 1200 },
    { at: 3, ms: 1400 },
  ]);
});

test('a card without a film asks for its copy; counting and deleting say clearly what they mean', async () => {
  const s = stage({ film: null, withFrame: false });
  const copied = s.helper.copy({ film: { id: FILM }, fromMs: 1000, toMs: 2000 });
  s.beside({ say: 'here' });
  await settle();
  const ask = s.heard.page.find((m) => m.say === 'copy');
  assert.deepEqual(
    [ask.to, ask.film, ask.fromMs, ask.toMs, ask.origin],
    ['plug', FILM, 1000, 2000, APP],
  );
  s.beside({ say: 'copy', n: ask.n, sound: sound(), still: null, why: '' });
  assert.equal((await copied).sound.size, 900);

  assert.equal((await s.helper.forget()).why, 'wrong'); // nothing said, nothing deleted
  assert.equal((await s.helper.forget({ film: FILM, fromMs: 5 })).why, 'wrong');
  assert.equal(s.heard.page.filter((m) => m.say === 'forget').length, 0);
  const forgotten = s.helper.forget({ film: FILM, fromMs: 1000, toMs: 2000 });
  await settle();
  const sent = s.heard.page.at(-1);
  assert.equal(sent.all, undefined);
  s.beside({ say: 'forget', n: sent.n, copies: 3, bytes: -4, why: '' });
  assert.deepEqual(await forgotten, { copies: 3, bytes: 0, why: '' });
});

test('closed: the helper is told, and no listener or timer is left', async () => {
  const s = stage();
  s.player(here);
  const kept = s.helper.keep({ fromMs: 1000, toMs: 2000 });
  s.helper.close();
  s.helper.close();
  assert.equal((await kept).why, 'closed');
  assert.equal(s.heard.frame.filter((m) => m.say === 'close').length, 1);
  assert.deepEqual([s.listeners.size, s.timers.size], [0, 0]);
  assert.equal((await s.helper.copy({ fromMs: 1, toMs: 2 })).why, 'not here');
});
