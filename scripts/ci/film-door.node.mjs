// The door of the film room, without a browser and without a network: the real module, the real sources and contexts of
// the record, a made-up room and helper. The second half asks the app itself (corridor.js and its modules): its own
// functions, lifted by name. It waits, and says so, until corridor.js or sw.js names the door; with
// BUNKI_FILM_DOOR=joined it never waits. BUNKI_CORRIDOR=<folder> asks the same of another prototypes/corridor.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { setImmediate } from 'node:timers';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'acorn';
import * as teacher from '../../prototypes/corridor/teacher-context.mjs';
import { readAuthoredCorridor } from '../../prototypes/corridor/tools/authored-corridor-source.mjs';
import {
  createFilmEntry,
  createListeningForms,
} from '../../prototypes/corridor/modules/listening-source.mjs';
import { sceneOf } from '../../prototypes/corridor/modules/rooms/films/film-keep.mjs';
import * as lineTools from '../../prototypes/corridor/modules/rooms/films/film-lines.mjs';
import * as playerTools from '../../prototypes/corridor/modules/rooms/films/film-player.mjs';
import { fakeDocument } from '../../tools/support/fake-dom.mjs';
import { buildCorridorModules } from '../build-reading-module.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const CORRIDOR = resolve(process.env.BUNKI_CORRIDOR ?? join(ROOT, 'prototypes/corridor'));
const DOOR = 'modules/rooms/films/index.mjs';
// An app from before the door is asked with today's door beside it.
const home = existsSync(join(CORRIDOR, DOOR)) ? CORRIDOR : join(ROOT, 'prototypes/corridor');
const films = await import(pathToFileURL(join(home, DOOR)));

// The sources of the record lean on two built files: built here, beside a copy.
const built = mkdtempSync(join(tmpdir(), 'film-door-'));
after(() => rmSync(built, { recursive: true, force: true }));
mkdirSync(join(built, 'modules'));
for (const { path, bytes } of buildCorridorModules(ROOT))
  if (/(?:reading|record)-core/u.test(path)) writeFileSync(join(built, path), bytes);
writeFileSync(
  join(built, 'source-inbox.mjs'),
  readFileSync(join(ROOT, 'prototypes/corridor/source-inbox.mjs')),
);
const sources = await import(pathToFileURL(join(built, 'source-inbox.mjs')));

const CAT = 'kkkkkkkkkkk';
const DOG = 'ddddddddddd';
const START = Date.parse('2027-01-01T09:00:00.000Z');
const turn = () => new Promise((done) => setImmediate(done));
async function until(seen, what = 'it') {
  for (let i = 0; i < 400; i += 1) {
    const found = await seen();
    if (found) return found;
    await turn();
  }
  return assert.fail(`${what} never came`);
}
const quiet = async () => {
  for (let i = 0; i < 40; i += 1) await turn();
};

/** What a room was told, in order. It draws nothing. */
function makeRooms(el) {
  const rooms = [];
  const create = (host, given) => {
    const heard = [];
    const note =
      (name) =>
      (...given) =>
        void heard.push([name, ...given]);
    const room = { host, given, heard, el: el('section', 'made-up-room'), frame: () => null };
    for (const name of ['open', 'hide', 'show', 'lines', 'words', 'slip', 'tools', 'close'])
      room[name] = note(name);
    room.said = (name) => heard.filter(([one]) => one === name).map(([, ...given]) => given);
    rooms.push(room);
    return room;
  };
  return { rooms, create };
}

/** A page with the app's own way of drawing: #app is emptied at every redraw, and who watches it hears of it. */
function makePage() {
  const { doc, el } = fakeDocument();
  const root = el('div');
  root.id = 'app';
  doc.body.append(root);
  const watching = [];
  const listeners = [];
  const timers = new Set();
  const kept = new Map();
  let now = START;
  const page = {
    innerWidth: 1280,
    innerHeight: 800,
    opened: [],
    scrollTo() {},
    open: (...given) => page.opened.push(given),
    localStorage: {
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => kept.set(key, value),
    },
    addEventListener: (type, run) => listeners.push({ type, run }),
    removeEventListener: (type, run) => {
      const at = listeners.findIndex((one) => one.type === type && one.run === run);
      if (at >= 0) listeners.splice(at, 1);
    },
    MutationObserver: class {
      constructor(then) {
        this.then = then;
      }
      observe(target, options) {
        watching.push({ target, options, observer: this, then: this.then });
      }
      disconnect() {
        for (const one of watching.filter(({ observer }) => observer === this))
          watching.splice(watching.indexOf(one), 1);
      }
    },
  };
  return {
    doc,
    el,
    root,
    page,
    kept,
    watching,
    listeners,
    timers,
    clock: () => now,
    later: (then, ms) => {
      const timer = { at: now + ms, then };
      timers.add(timer);
      return () => timers.delete(timer);
    },
    async pass(ms) {
      now += ms;
      for (const timer of [...timers])
        if (timer.at <= now) {
          timers.delete(timer);
          timer.then();
        }
      await quiet();
    },
    changed(target, rows = []) {
      for (const one of [...watching]) if (one.target === target) one.then(rows);
    },
    event(type, extra = {}) {
      for (const one of [...listeners]) if (one.type === type) one.run({ type, ...extra });
    },
  };
}

/** The door with an app round it that does what corridor.js does for it, and nothing else. */
function house({
  inbox = null,
  english = false,
  writable = true,
  parts = {},
  slow = {},
  marks: set = null,
  oneFile = false,
} = {}) {
  const stage = makePage();
  if (oneFile) stage.page.__CORRIDOR_STANDALONE__ = true;
  const { doc, el, root } = stage;
  const { rooms, create } = makeRooms(el);
  const helpers = [];
  const S = {
    view: 'films',
    stack: [],
    taken: [],
    teacherContexts: null,
    sourceInbox: inbox,
    sourceCaptureId: null,
    sourceContextReturn: null,
    storeExtras: set ? { films: set } : {},
  };
  const state = {
    english,
    epoch: 1,
    sources,
    writable,
    writes: 0,
    quiet: 0,
    last: null,
    looked: [],
  };
  const app = {
    S,
    el,
    document: doc,
    window: stage.page,
    clock: stage.clock,
    later: stage.later,
    tx: (ja, en) => (state.english ? en : ja),
    bi: () => state.english,
    newId: randomUUID,
    get sources() {
      return state.sources;
    },
    get recordEpoch() {
      return state.epoch;
    },
    get lastView() {
      return state.last;
    },
    recordWritable: () => state.writable,
    declineWrite: (code) => Object.assign(new Error(code), { code }),
    async commitStorePatch(patch) {
      await slow.write?.();
      try {
        if (state.full) return false;
        const { films: marks, ...change } = patch({ ...S, ...S.storeExtras });
        if (marks || Object.keys(change).length) state.writes += 1;
        Object.assign(S, change);
        if (marks) S.storeExtras = { films: marks }; // a root corridor.js doesn't know by name
        return true;
      } catch {
        return false;
      }
    },
    // wordPref and setWordPref of corridor.js
    wordPref(key, field, allowed) {
      const stored = stage.page.localStorage.getItem(key);
      return allowed.includes(stored) ? stored : allowed[0];
    },
    setWordPref(key, field, allowed, value) {
      if (allowed.includes(value)) stage.page.localStorage.setItem(key, value);
    },
    ensureSourceInboxModule: async () => (state.sources = sources),
    ensureTeacherContextModule: async () => teacher,
    quiet: () => (state.quiet += 1),
    keepDoorReturn() {},
    resumeLearningSource: () => state.resume?.() ?? false,
    appendJapaneseLookup(container, text, context) {
      const word = el('span', 'made-up-words', text);
      word.context = context;
      container.append(word);
      return word;
    },
    render,
    openSourceReading(id, context = null) {
      if (!door.film(id)) return false;
      Object.assign(S, {
        view: 'source-reader',
        sourceCaptureId: id,
        sourceContextReturn: context,
      });
      render();
      return true;
    },
    back: () => (S.stack.length ? (S.stack.pop(), stage.changed(doc.body)) : door.leave()),
  };
  const door = films.createFilmDoor(app, {
    tools: async () => ({
      ...lineTools,
      ...playerTools,
      createFilmPlayer: (given) => state.makePlayer(given),
    }),
    room: async () => create,
    helper(given) {
      const helper = { given, asked: [], closed: 0 };
      helper.want = (what) => helper.asked.push(what);
      helper.close = () => (helper.closed += 1);
      helpers.push(helper);
      return helper;
    },
    ...parts,
  });
  function render() {
    root.replaceChildren();
    const main = el('main');
    root.append(main);
    if (S.view === 'films') door.shelf(main);
    else if (S.view === 'source-reader') door.view(main);
    else main.append(el('p', '', S.view));
    state.last = S.view;
    stage.changed(root);
  }
  const at = {
    ...stage,
    S,
    app,
    state,
    door,
    render,
    rooms,
    helpers,
    text: () => root.textContent,
    room: () => rooms.at(-1),
    helper: () => helpers.at(-1),
    async paste(text) {
      const before = rooms.length;
      await until(() => doc.getElementById('films-link'), 'the field');
      doc.getElementById('films-link').value = text;
      root.querySelector('.films-form').dispatch('submit');
      await until(() => rooms.length > before && at.room().said('open').length, 'the room');
      await quiet();
      return at.room();
    },
    rows: () => sources.parseSourceInbox(S.sourceInbox),
  };
  return at;
}

const captions = (texts, from = 1000) =>
  texts.map((text, i) => ({ fromMs: from + i * 3000, toMs: from + i * 3000 + 2500, text }));
const SAID = ['猫が窓から外を見ています。', '雨が降りそうですね。', '傘を持って行きましょう。'];

/** The record with one film in it, as the door itself writes it. */
function storedFilm({
  id = CAT,
  title = '窓の猫',
  words = [['YouTube・作者の字幕 · 2026-12-30', SAID]],
  inbox = null,
  seconds = null,
  at = START - 86_400_000,
  url = `https://www.youtube.com/watch?v=${id}`,
} = {}) {
  const sourceId = randomUUID();
  const capturedAt = new Date(at).toISOString();
  let shelf = sources.acceptSourceCapture(
    inbox,
    sources.createSourceCapture({ id: sourceId, capturedAt, title, url, text: '' }),
  );
  shelf = sources.registerListeningSource(shelf, { sourceId, kind: 'video', creator: 'ねこ部' });
  const captures = [];
  words.forEach(([name, said], i) => {
    const capture = randomUUID();
    captures.push(capture);
    const lines = captions(said).map((one) => ({ kind: 'speech', ...one }));
    const [text] = lineTools.storedText(lines, { name });
    shelf = sources.addListeningTranscript(shelf, sourceId, {
      id: capture,
      capturedAt: new Date(at + i * 1000).toISOString(),
      input: { origin: 'file', ...text },
    });
  });
  if (seconds !== null)
    shelf = sources.confirmListeningPosition(shelf, {
      sourceId,
      seconds,
      revision: randomUUID(),
      confirmedAt: capturedAt,
      expectedRevision: null,
    });
  return { inbox: shelf, sourceId, captures };
}

/** A sentence of a stored film on a card, as the app keeps it. */
async function card(S, captureId, quote) {
  const { candidate } = sources.selectSourceCapture(S.sourceInbox, captureId);
  const start = candidate.article.body.text.indexOf(quote);
  const context = await teacher.createTeacherContext({
    sourceKind: 'personal-reading',
    sourceId: captureId,
    sourceDigest: candidate.article.body.contentSha256,
    unit: 'utf16-code-unit',
    start,
    end: start + quote.length,
    index: start,
    quote,
    title: candidate.article.title,
    attribution: candidate.article.source.attribution,
    url: sources.selectSourceCapture(S.sourceInbox, captureId).encounterUrl,
    target: null,
  });
  S.teacherContexts = {
    version: 1,
    activeRef: null,
    entries: [...(S.teacherContexts?.entries ?? []), context],
  };
  S.taken = [...S.taken, { t: 'sentence', id: randomUUID(), sourceContextRef: context.id }];
  return context;
}

// ------------------------------------------------------------------ the module

test('a link is found in any form, alone or in the middle of a text, and nothing else is taken for a film', () => {
  const found = (text) => films.filmIn(text, playerTools.filmOf);
  for (const text of [
    `https://www.youtube.com/watch?v=${CAT}`,
    `youtu.be/${CAT}`,
    `https://m.youtube.com/watch?v=${CAT}&list=PL1`,
    `https://www.youtube.com/shorts/${CAT}`,
    `見て！ https://youtu.be/${CAT}?si=abc. おもしろいよ`,
    `「https://www.youtube.com/live/${CAT}」だって`,
  ])
    assert.equal(found(text)?.id, CAT, text);
  assert.equal(found(`この動画 https://youtu.be/${CAT}?t=83 の所`).startMs, 83_000);
  for (const text of [
    '',
    '猫の動画',
    'https://example.com/watch?v=kkkkkkkkkkk',
    `https://notyoutube.com/watch?v=${CAT}`,
    'https://www.youtube.com/@nekobu',
    null,
  ])
    assert.equal(found(text), null, String(text));
});

test('both the app and the one-file copy wait for Films before fetching any film tools', async () => {
  for (const oneFile of [true, false]) {
    let fetched = 0;
    const tools = async () => ((fetched += 1), { ...lineTools, ...playerTools });
    const { door } = house({ oneFile, parts: { tools } });
    await quiet();
    assert.equal(fetched, 0);
    await door.ready();
    assert.equal(fetched, 1, 'and asked for, they come');
  }
});

test('drawing either button and opening unrelated sources do not ask for the room', async () => {
  for (const oneFile of [true, false]) {
    const at = house({ oneFile });
    let requests = 0;
    const entry = createFilmEntry(at.app, async () => {
      requests += 1;
      return { createFilmDoor: () => at.door };
    });
    entry.door('learn');
    entry.door('read');
    assert.equal(entry.view(at.root, { encounterUrl: 'https://example.com/' }), false);
    const unrelated = 'https://example.org/youtube';
    assert.equal(entry.view(at.root, { encounterUrl: unrelated }), false);
    assert.deepEqual(entry.source({ sourceKind: 'personal-reading', url: unrelated }), []);
    assert.deepEqual(entry.source({ sourceKind: 'bundled-passage' }), []);
    await quiet();
    assert.equal(requests, 0);
    entry.shelf(at.root);
    await Promise.all([entry.ready(), entry.ready()]);
    assert.equal(requests, 1);
  }
});

test('a saved sentence gets its film only while that card and learner are still here', async () => {
  for (const change of ['none', 'card', 'learner']) {
    const at = house();
    const shown = [];
    const slot = { isConnected: true, replaceWith: (...nodes) => shown.push(...nodes) };
    at.doc.createTextNode = () => slot;
    const entry = createFilmEntry(at.app, async () => ({
      createFilmDoor: () => at.door,
      filmSource: (context) => [context],
    }));
    const context = { sourceKind: 'personal-reading', url: `https://youtu.be/${CAT}` };
    assert.deepEqual(entry.source(context), [slot]);
    if (change === 'card') slot.isConnected = false;
    if (change === 'learner') at.state.epoch++;
    await entry.ready();
    assert.deepEqual(shown, change === 'none' ? [context] : []);
  }
});

test('what lies over the film moves the shortest way off it, and under it where nothing else has room', () => {
  const film = { left: 200, top: 50, right: 1000, bottom: 500 };
  const view = { width: 1280, height: 800 };
  const box = (left, top, width, height) => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
  });
  assert.equal(
    films.clearOf(box(300, 520, 300, 200), film, view),
    null,
    'beside the film it stays',
  );
  assert.deepEqual(films.clearOf(box(300, 440, 300, 200), film, view), { left: 300, top: 508 });
  assert.deepEqual(films.clearOf(box(950, 100, 200, 300), film, view), { left: 1008, top: 100 });
  const phone = { left: 0, top: 0, right: 390, bottom: 220 };
  assert.deepEqual(films.clearOf(box(10, 100, 370, 800), phone, { width: 390, height: 844 }), {
    left: 10,
    top: 228,
  });
});

test('a quick look takes the place the room keeps free for it, and stays where it is if it stands there or is too wide', () => {
  const list = { left: 1000, top: 0, right: 1400, bottom: 800 };
  const look = (left, top, width, height) => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
  });
  assert.deepEqual(films.seatIn(look(300, 440, 340, 200), list), { left: 1008, top: 440 });
  assert.deepEqual(films.seatIn(look(300, 700, 340, 200), list), { left: 1008, top: 592 });
  assert.deepEqual(films.seatIn(look(300, 200, 390, 900), list), { left: 1005, top: 0 });
  assert.equal(films.seatIn(look(1030, 440, 340, 200), list), null);
  assert.equal(films.seatIn(look(300, 440, 500, 200), list), null);
  assert.equal(films.seatIn(look(300, 440, 340, 200), null), null);
});

test('words that come one by one: each once, in their place, also when the film runs back', () => {
  const ear = films.createEar();
  assert.equal(ear.hear({ atMs: 1000, lines: ['猫が'] }), true);
  assert.equal(ear.hear({ atMs: 3000, lines: ['いる。'] }), true);
  assert.equal(ear.hear({ atMs: 5000, lines: [] }), false);
  assert.equal(ear.hear({ atMs: 1100, lines: ['猫が'] }), false, 'run back: the same words');
  assert.deepEqual(ear.captions, [
    { fromMs: 1000, toMs: 3000, text: '猫が' },
    { fromMs: 3000, toMs: 5000, text: 'いる。' },
  ]);
});

test('a pasted link stands there as a film: in the room at its second, and once in the record', async () => {
  const at = house();
  at.render();
  const room = await at.paste(`ここから見て https://youtu.be/${CAT}?t=83`);
  const [[opened]] = room.said('open');
  assert.equal(opened.film.id, CAT);
  assert.equal(opened.startMs, 83_000);
  assert.deepEqual([opened.lines, opened.at], [[], null]);
  assert.equal(room.el.closest('#app'), null, 'the room stands beside the page');
  assert.equal(room.el.isConnected, true);
  const [entry] = at.rows().entries;
  assert.equal(at.rows().entries.length, 1);
  assert.equal(entry.encounterUrl, `https://www.youtube.com/watch?v=${CAT}`);
  assert.equal(at.rows().listening[0].kind, 'video');

  // The room makes its player with what the door hands it, and so the door hears the film's name.
  const player = { ready: Promise.resolve({ title: '窓の猫', maker: 'ねこ部', lengthMs: 60_000 }) };
  at.state.makePlayer = () => player;
  assert.equal(room.given.makePlayer({ film: CAT }), player);
  await until(() => at.rows().entries[0].candidate.article.title === '窓の猫', 'the title');
  assert.equal(at.rows().listening[0].creator, 'ねこ部');
  assert.equal(at.rows().entries[0].id, entry.id, 'named, not entered a second time');
});

test('the film never notices a redraw of the app', async () => {
  const at = house({ inbox: storedFilm().inbox });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  const before = room.heard.length;
  const parent = room.el.parentNode;
  for (let i = 0; i < 20; i += 1) at.render();
  await quiet();
  assert.equal(at.rooms.length, 1);
  assert.equal(room.el.parentNode, parent);
  assert.equal(room.heard.length, before, JSON.stringify(room.heard.slice(before)));
  assert.equal(at.doc.activeElement, room.el, 'the keys are the room’s');
  at.state.english = true;
  at.render();
  assert.deepEqual(room.heard.slice(before), [['hide'], ['show']], 'another language: said again');
  assert.equal(at.rooms.length, 1);
});

test('a page over the film and another room hide it, the way back shows it, and leaving ends it', async () => {
  const at = house({ inbox: storedFilm().inbox });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  const order = () =>
    room.heard.map(([name]) => name).filter((name) => /^(?:hide|show|close)$/u.test(name));
  at.S.stack.push({ t: 'word', id: '猫' });
  at.changed(at.root);
  at.S.stack.pop();
  at.changed(at.root);
  at.S.view = 'learn';
  at.render();
  at.S.view = 'source-reader';
  at.render();
  assert.deepEqual(order(), ['hide', 'show', 'hide', 'show']);
  assert.equal(at.rooms.length, 1);
  room.host.leave();
  await quiet();
  assert.deepEqual(order().slice(4), ['close']);
  assert.equal(room.el.isConnected, false);
  assert.equal(at.S.view, 'films');
  assert.equal(at.helper().closed, 1);
  assert.deepEqual(
    [at.watching.length, at.listeners.map(({ type }) => type)],
    [0, ['paste']],
    'nobody listens any more but the shelf, for a link',
  );
});

test('a record that changed hands closes the film and writes nothing into the other one', async () => {
  const at = house({ inbox: storedFilm().inbox });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  room.host.place(60_000, { leaving: false });
  at.state.epoch = 2;
  at.S.sourceInbox = null;
  at.S.view = 'learn';
  const { writes } = at.state;
  at.render();
  await quiet();
  assert.equal(room.said('close').length, 1);
  assert.equal(at.state.writes, writes);
  assert.equal(at.S.sourceInbox, null);
});

test('opened, left and opened again by another link: one film in the record, and the same second', async () => {
  const at = house();
  at.render();
  const first = await at.paste(`https://www.youtube.com/watch?v=${CAT}`);
  first.host.place(252_400, { leaving: true });
  first.host.leave();
  await quiet();
  assert.match(at.root.querySelector('.films-last').getAttribute('aria-label'), /4:12 から続ける/u);
  assert.match(at.root.querySelector('.films-second').textContent, /^4:12$/u);
  const second = await at.paste(`https://youtu.be/${CAT}?si=other`);
  assert.equal(second.said('open')[0][0].startMs, 252_000);
  assert.equal(at.rows().entries.length, 1);
  assert.equal(at.rows().listening.length, 1);
});

test('a read-only window never offers to continue at an unkept second', async () => {
  const at = house({ writable: false, english: true });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  room.host.about({ title: '窓の猫' });
  room.host.place(252_000, { leaving: true });
  room.host.leave();
  await quiet();
  assert.doesNotMatch(at.text(), /4:12/u);
  assert.equal(at.root.querySelector('.films-last').getAttribute('aria-label'), 'Open “窓の猫”');
  assert.match(at.text(), /This window can’t write to your learning record/u);
  const again = await at.paste(`https://youtu.be/${CAT}`);
  assert.equal(again.said('open')[0][0].startMs, 0);
  assert.equal(at.state.writes, 0);
});

test('a failed place leaves the last saved second and can be tried again', async () => {
  const at = house({ inbox: storedFilm({ seconds: 63 }).inbox });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  at.state.full = true;
  room.host.place(252_000, { leaving: true });
  room.host.leave();
  await quiet();
  assert.match(at.text(), /書けません/u);
  assert.match(at.root.querySelector('.films-second').textContent, /^1:03$/u);
  const again = await at.paste(`https://youtu.be/${CAT}`);
  assert.equal(again.said('open')[0][0].startMs, 63_000);
  at.state.full = false;
  again.host.place(252_000, { leaving: true });
  again.host.leave();
  await quiet();
  assert.doesNotMatch(at.text(), /書けません/u);
  assert.match(at.root.querySelector('.films-second').textContent, /^4:12$/u);
});

test('the shelf waits for a confirmed place and keeps a link being typed', async () => {
  const slow = {};
  const at = house({ inbox: storedFilm().inbox, slow });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  let release;
  slow.write = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  room.host.place(252_000, { leaving: true });
  room.host.leave();
  await until(() => release, 'the place write');
  assert.doesNotMatch(at.text(), /4:12/u);
  at.doc.getElementById('films-link').value = 'https://youtu.be/';
  release();
  await quiet();
  assert.match(at.root.querySelector('.films-second').textContent, /^4:12$/u);
  assert.equal(at.doc.getElementById('films-link').value, 'https://youtu.be/');
});

test('a delayed place cannot write or warn on a different learner’s shelf', async () => {
  const slow = {};
  const at = house({ inbox: storedFilm().inbox, slow });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  let release;
  slow.write = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  room.host.place(252_000, { leaving: true });
  room.host.leave();
  await until(() => release, 'the place write');
  at.state.epoch += 1;
  at.S.sourceInbox = null;
  at.render();
  release();
  await quiet();
  assert.equal(at.S.sourceInbox, null);
  assert.doesNotMatch(at.text(), /4:12|書けません/u);
});

test('the place is written while the film runs, but never more than every fifteen seconds', async () => {
  const at = house({ inbox: storedFilm().inbox });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  const { writes } = at.state;
  for (let second = 1; second <= 60; second += 1) {
    await at.pass(1000);
    room.host.place(second * 1000, { leaving: false });
    await quiet();
  }
  await quiet();
  assert.equal(at.state.writes - writes, 4);
  assert.equal(at.rows().listening[0].position.seconds, 60);
});

test('words are asked for once: they are stored with their times, and the next opening asks nobody', async () => {
  const at = house();
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  assert.deepEqual(at.helper().asked, [{ words: true }]);
  assert.deepEqual(room.said('words'), [['coming']]);
  room.host.about({ title: '窓の猫' });
  at.helper().given.onLines({ captions: captions(SAID), by: 'maker', lang: 'ja', at: 5, why: '' });
  const [[lines, how]] = room.said('lines');
  assert.deepEqual(
    lines.map(({ text }) => text),
    SAID,
  );
  assert.deepEqual(how, { by: 'maker', whole: true });
  const [transcript] = await until(
    () => at.rows().transcripts?.length && at.rows().transcripts,
    'the words',
  );
  assert.match(transcript.document.input.name, /^YouTube・作者の字幕 · 2027-01-01\.vtt$/u);
  assert.deepEqual(
    [transcript.document.cues[1].startMs, transcript.document.cues[1].endMs],
    [4000, 6500],
  );
  room.host.leave();
  await quiet();
  const again = await at.paste(`https://youtu.be/${CAT}`);
  assert.deepEqual(at.helper().asked, [{ words: false }]);
  const [[opened]] = again.said('open');
  assert.deepEqual(
    opened.lines.map(({ text }) => text),
    SAID,
  );
  assert.deepEqual(again.said('words'), []);
  assert.equal(at.rows().transcripts.length, 1);
});

test('without a helper, or with one that goes away in the middle, the film and what was heard stay', async () => {
  const at = house();
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  await at.pass(6000);
  assert.deepEqual(room.said('words'), [['coming'], ['none']]);
  const { given } = at.helper();
  given.onHere({ can: ['now'] });
  given.onNow({ atMs: 1000, lines: [SAID[0]] });
  given.onNow({ atMs: 4000, lines: [SAID[1]] });
  given.onNow({ atMs: 7000, lines: [] });
  assert.deepEqual(
    room
      .said('lines')
      .at(-1)[0]
      .map(({ text }) => text),
    SAID.slice(0, 2),
  );
  assert.deepEqual(room.said('lines').at(-1)[1], { by: 'youtube', whole: false });
  given.onHere({ can: [] });
  room.host.place(8000, { leaving: true });
  room.host.leave();
  await quiet();
  const [partial, ...more] = at.rows().transcripts;
  assert.equal(more.length, 0);
  assert.match(partial.document.input.name, /^YouTube・途中まで/u);
  const again = await at.paste(`https://youtu.be/${CAT}`);
  assert.equal(again.said('open')[0][0].lines.length, 2);
  assert.deepEqual(
    at.helper().asked,
    [{ words: true }],
    'only a part was heard: the rest is asked for',
  );
  assert.equal(await again.host.share([]), null, 'nothing is said of a part');
});

test('words that come one by one are written at most once a minute, and the new part takes the old one’s place', async () => {
  const at = house();
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  room.host.about({ title: '窓の猫', maker: 'ねこ部' });
  await quiet();
  const { writes } = at.state;
  for (let i = 0; i < 120; i += 1) {
    at.helper().given.onNow({ atMs: i * 1000, lines: [`これは${i}番目の文です。`] });
    room.host.place(i * 1000, { leaving: false });
    await at.pass(1000);
  }
  const places = 8;
  assert.ok(
    at.state.writes - writes <= places + 3,
    `${at.state.writes - writes} writes in two minutes`,
  );
  assert.equal(at.rows().transcripts.length, 1);
});

test('better words later are a new version, and a kept sentence stays with its own', async () => {
  const film = storedFilm({
    words: [['YouTube・自動字幕 · 2026-12-30', ['ねこがいる', 'あめだ']]],
  });
  const at = house({ inbox: film.inbox });
  const context = await card(at.S, film.captures[0], 'ねこがいる');
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  at.helper().given.onLines({ captions: captions(SAID), by: 'maker', lang: 'ja', at: 5, why: '' });
  await until(() => at.rows().transcripts.length === 2, 'the second version');
  assert.deepEqual(
    room
      .said('lines')
      .at(-1)[0]
      .map(({ text }) => text),
    SAID,
  );
  const range = sources.selectListeningTranscriptRange(at.S.sourceInbox, context.sourceId, context);
  assert.deepEqual([range.startMs, range.endMs], [1000, 3500]);
  room.host.leave();
  await quiet();
  const again = await at.paste(`https://youtu.be/${CAT}`);
  assert.deepEqual(
    again.said('open')[0][0].lines.map(({ text }) => text),
    SAID,
    'the maker’s words lead',
  );
  at.helper().given.onLines({
    captions: captions(['x']),
    by: 'youtube',
    lang: 'ja',
    at: 5,
    why: '',
  });
  assert.equal(again.said('lines').length, 0, 'worse words never take their place');
});

test('a word opened in a film knows the whole line, its own place in it and its second', async () => {
  const film = storedFilm();
  const at = house({ inbox: film.inbox });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  const line = room.said('open')[0][0].lines[1];
  const box = at.el('p');
  const words = room.host.words(box, line);
  const context = await words.context.source(3);
  assert.equal(context.quote, SAID[1]);
  assert.equal(context.index - context.start, 3);
  assert.equal(context.sourceId, film.captures[0]);
  const range = sources.selectListeningTranscriptRange(at.S.sourceInbox, context.sourceId, context);
  assert.deepEqual([range.startMs, range.endMs], [4000, 6500]);
  await teacher.verifyTeacherContext(context);
});

test('a word touched while the words still come one by one is stored at once, with its line', async () => {
  const at = house();
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  room.host.about({ title: '窓の猫' });
  at.helper().given.onNow({ atMs: 1000, lines: [SAID[0]] });
  const line = room.said('lines').at(-1)[0][0];
  const context = await room.host.words(at.el('p'), line).context.source(0);
  assert.equal(context.quote, SAID[0]);
  assert.ok(sources.selectListeningTranscript(at.S.sourceInbox, context.sourceId));
});

test('a word still open when newer words are stored can be saved all the same', async () => {
  const at = house();
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  room.host.about({ title: '窓の猫' });
  const say = (i) => at.helper().given.onNow({ atMs: 1000 + i * 3000, lines: [SAID[i]] });
  say(0);
  const line = room.said('lines').at(-1)[0][0];
  const context = await room.host.words(at.el('p'), line).context.source(0);
  say(1);
  await at.pass(61_000);
  room.host.place(5000, { leaving: false });
  await until(() => at.rows().transcripts.length === 2, 'the newer part');
  assert.ok(
    sources.selectListeningTranscript(at.S.sourceInbox, context.sourceId),
    'its words are still there',
  );
  say(2);
  await at.pass(61_000);
  room.host.place(8000, { leaving: false });
  await quiet();
  assert.equal(
    at.rows().transcripts.length,
    2,
    'of the parts nobody asked about only the newest stays',
  );
  at.helper().given.onLines({ captions: captions(SAID), by: 'maker', lang: 'ja', at: 5, why: '' });
  await quiet();
  const names = at.rows().transcripts.map(({ document }) => document.input.name.split(' · ')[0]);
  assert.deepEqual(names, ['YouTube・途中まで', 'YouTube・作者の字幕']);
});

test('a quick look or a message that would stand on the film is set beside it', async () => {
  const at = house({ inbox: storedFilm().inbox });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  room.frame = () => ({
    getBoundingClientRect: () => ({
      left: 200,
      top: 50,
      right: 1000,
      bottom: 500,
      width: 800,
      height: 450,
    }),
  });
  const set = (id, name, box) => {
    const node = at.el('div', name);
    node.id = id;
    const [left, top, width, height] = box;
    node.placed = {};
    node.style = {
      setProperty: (key, value) => (node.placed[key] = value),
      removeProperty: (key) => delete node.placed[key],
    };
    node.getBoundingClientRect = () => ({ left, top, right: left + width, bottom: top + height });
    at.doc.body.append(node);
    return node;
  };
  const look = set('mini', '', [300, 440, 300, 200]);
  const clear = set('', 'reader-toast', [20, 700, 200, 40]);
  const alert = set('', 'store-warning-live', [400, 60, 300, 60]);
  at.changed(at.doc.body);
  assert.deepEqual([look.placed.left, look.placed.top], ['300px', '508px']);
  assert.deepEqual(clear.placed, {});
  assert.notEqual(alert.placed.top, undefined);
  room.host.leave();
  assert.deepEqual(alert.placed, {}, 'away from the film the app places it itself again');

  const again = await at.paste(`https://youtu.be/${CAT}`);
  again.frame = room.frame;
  again.free = () => ({ left: 1000, top: 0, right: 1400, bottom: 800 });
  look.remove();
  const beside = set('mini', '', [300, 520, 300, 200]);
  at.changed(at.doc.body);
  assert.deepEqual([beside.placed.left, beside.placed.top], ['1008px', '520px']);
});

test('a card leads back to its line, also when better words stand there now', async () => {
  const film = storedFilm({
    words: [
      ['YouTube・自動字幕 · 2026-12-30', ['ねこがいる', 'あめだ', 'かさ']],
      ['YouTube・作者の字幕 · 2026-12-31', SAID],
    ],
  });
  const at = house({ inbox: film.inbox });
  const context = await card(at.S, film.captures[0], 'あめだ');
  await at.door.ready();
  assert.equal(at.app.openSourceReading(film.captures[0], context), true);
  const [[opened]] = (await until(() => at.room(), 'the room')).said('open');
  assert.deepEqual(opened.at, { fromMs: 4000, toMs: 6500 });
  assert.equal(opened.startMs, 4000);
  assert.deepEqual(
    opened.lines.map(({ text }) => text),
    SAID,
  );
  at.state.resume = () => ((at.S.view = 'review'), at.render(), true);
  at.room().host.leave();
  assert.equal(at.S.view, 'review', 'and back to the card');
});

test('where nothing can be written the film and its words open, and 今の says why it can’t keep', async () => {
  const film = storedFilm();
  const at = house({ inbox: film.inbox, writable: false });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  const [line] = room.said('open')[0][0].lines;
  assert.ok(await room.host.words(at.el('p'), line).context.source(0));
  const answer = await room.host.keep(line, { word: null, lines: [line] });
  assert.equal(answer.ok, false);
  assert.match(answer.why, /書けません/u);
  room.host.place(90_000, { leaving: true });
  room.host.leave();
  await quiet();
  const other = await at.paste(`https://youtu.be/${DOG}`);
  assert.equal(other.said('open')[0][0].film.id, DOG);
  assert.equal(at.state.writes, 0);
});

test('今の goes to the keeper with the line, the word and the way back; without a keeper it says so', async () => {
  const film = storedFilm();
  const asked = [];
  const keeper = async () => (around) => ({
    keep: async (line, given) => (
      asked.push({ around, line, given }),
      { ok: true, undo() {}, why: '' }
    ),
    scene: (seconds) => asked.push(seconds),
  });
  for (const parts of [{ keeper }, { keeper: async () => null }]) {
    const at = house({ inbox: film.inbox, parts });
    at.render();
    const room = await at.paste(`https://youtu.be/${CAT}`);
    const { lines } = room.said('open')[0][0];
    const answer = await room.host.keep(lines[2], { word: { text: '傘' }, lines });
    assert.equal(answer.ok, parts.keeper === keeper);
    if (parts.keeper !== keeper) assert.match(answer.why, /残せません/u);
    if (parts.keeper === keeper) room.host.setScene(30);
  }
  const [{ around, line, given }, changed] = asked;
  assert.deepEqual([changed, around.scene()], [30, 30]);
  assert.equal(line.text, SAID[2]);
  assert.equal(given.word.text, '傘');
  assert.equal((await around.source(line)).quote, SAID[2]);
  assert.equal(around.shift(), 0);
});

test('kept: the room can ask which sentences go onto the card, by the rule of the card itself', async () => {
  const keeper = async () => () => ({ keep: async () => ({ ok: true, undo() {}, why: '' }) });
  const at = house({ inbox: storedFilm().inbox, parts: { keeper } });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  const { lines } = room.said('open')[0][0];
  assert.deepEqual(room.host.around(lines[2]), [], 'not before one is kept');
  await room.host.keep(lines[2], { lines });
  for (const seconds of [15, 0, 30]) {
    room.host.setScene(seconds);
    assert.deepEqual(room.host.around(lines[2], lines), sceneOf(lines, lines[2], seconds).lines);
  }
});

test('the words he doesn’t know yet are marked in the sentence that stands there, unless he wants none', async () => {
  const marked = [];
  const moment = () => new Promise((done) => setImmediate(done));
  const marks = async () => async (container, text) => marked.push([container, text]);
  const at = house({ inbox: storedFilm().inbox, parts: { marks } });
  at.render();
  const { host } = await at.paste(`https://youtu.be/${CAT}`);
  const box = at.doc.createElement('p');
  const line = { text: SAID[0], kind: 'speech', fromMs: 0, toMs: 900 };
  const draw = async (one = line) => {
    marked.length = 0;
    host.words(box, one, [one]);
    await moment();
    return marked.map(([container, text]) => [container === box, text]);
  };
  assert.equal(host.marks(), true);
  assert.deepEqual(await draw(), [[true, SAID[0]]]);
  assert.deepEqual(await draw({ ...line, kind: 'sound' }), [], 'a clap has no words');
  host.setMarks(false);
  assert.deepEqual(await draw(), []);
  host.setMarks(true);
  await moment();
  assert.deepEqual(
    marked.map(([, text]) => text),
    [SAID[0]],
    'turned on: the one that stands there has them at once',
  );
  host.setMarks(false);
  const next = house({ inbox: storedFilm().inbox });
  next.page.localStorage = at.page.localStorage;
  next.render();
  assert.equal((await next.paste(`https://youtu.be/${CAT}`)).host.marks(), false, 'kept here');
});

test('a sentence drawn word by word is marked like one the app cuts, and not when he wants none', async () => {
  const ways = [];
  const marked = [];
  const readingsOver = (container, line, lines, { draw, source, late = false }) => {
    ways.push(late ? 'late' : 'at once');
    return late ? null : draw(container, line.text, { source });
  };
  const readings = async () => ({ readingsOver, readingsSoon() {} });
  const marks = async () => async (container, text) => marked.push(text);
  const at = house({ inbox: storedFilm().inbox, parts: { marks, readings } });
  at.render();
  const { host } = await at.paste(`https://youtu.be/${CAT}`);
  const box = at.doc.createElement('p');
  const lines = SAID.slice(0, 3).map((text) => ({ text, kind: 'speech', fromMs: 0, toMs: 900 }));
  for (const [k, line] of lines.entries()) {
    if (k === 2) host.setMarks(false);
    marked.length = 0;
    box.replaceChildren();
    const drawn = host.words(box, line, lines);
    assert.equal(drawn.textContent, line.text);
    await new Promise((done) => setImmediate(done));
    assert.deepEqual(marked, k < 2 ? [line.text] : []);
  }
  assert.deepEqual(ways, ['late', 'at once', 'at once']);
});

test('a kept sentence is known as kept in its film, and only there', async () => {
  const film = storedFilm({ words: [['YouTube・作者の字幕 · 2026-12-30', [...SAID, SAID[0]]]] });
  const at = house({ inbox: film.inbox });
  await card(at.S, film.captures[0], SAID[0]);
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  const { lines } = room.said('open')[0][0];
  assert.deepEqual(
    lines.map((line) => room.host.kept(line)),
    [true, false, false, false],
  );
  await card(at.S, film.captures[0], SAID[2]);
  assert.equal(room.host.kept(lines[2]), true);
});

test('the learner’s own subtitles: read, stored under their name, before all others; a text without times says so', async () => {
  const at = house({ inbox: storedFilm().inbox });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  const bad = await room.host.take({ origin: 'paste', name: '', text: 'ただの文章です。' });
  assert.equal(bad.ok, false);
  assert.match(bad.why, /読めませんでした/u);
  const srt = '1\n00:00:01,000 --> 00:00:03,000\n自分の字幕です。\n';
  const good = await room.host.take({ origin: 'file', name: '猫.srt', text: srt });
  assert.deepEqual([good.ok, good.why, good.lines[0].text], [true, '', '自分の字幕です。']);
  const own = at.rows().transcripts.at(-1);
  assert.match(own.document.input.name, /^自分の字幕 · 猫\.srt · 2027-01-01/u);
  room.host.leave();
  await quiet();
  const again = await at.paste(`https://youtu.be/${CAT}`);
  assert.equal(again.said('open')[0][0].lines[0].text, '自分の字幕です。');
});

test('own subtitles taken back: their text leaves the record, and the words from before stand for the film again', async () => {
  const at = house({ inbox: storedFilm().inbox });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  const srt = '1\n00:00:01,000 --> 00:00:03,000\n自分の字幕です。\n';
  const first = await room.host.take({ origin: 'paste', name: '', text: srt });
  assert.equal(at.rows().transcripts.length, 2);
  assert.notEqual(await first.undo(), false);
  assert.equal(at.rows().transcripts.length, 1);
  assert.doesNotMatch(JSON.stringify(at.S.sourceInbox), /自分の字幕/u);
  assert.equal(await first.undo(), false, 'a second press takes nothing more');

  const second = await room.host.take({ origin: 'paste', name: '', text: srt });
  void second.undo();
  room.host.leave();
  await quiet();
  const again = await at.paste(`https://youtu.be/${CAT}`);
  assert.equal(again.said('open')[0][0].lines[0].text, SAID[0]);
});

test('own subtitles with a saved word stay in the record when they are taken back', async () => {
  const at = house({ inbox: storedFilm().inbox });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  const srt = '1\n00:00:01,000 --> 00:00:03,000\n自分の字幕です。\n';
  const own = await room.host.take({ origin: 'paste', name: '', text: srt });
  await card(at.S, at.rows().transcripts.at(-1).captureId, own.lines[0].text);
  await own.undo();
  assert.equal(at.rows().transcripts.length, 2);
});

test('no room left for words: the film and its words stand, and one sentence says what to do', async () => {
  const full = { ...sources };
  full.addListeningTranscript = () => {
    throw Object.assign(new Error('full'), { code: 'inbox-capacity' });
  };
  const at = house();
  at.app.ensureSourceInboxModule = async () => (at.state.sources = full);
  at.state.sources = full;
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  const srt = '1\n00:00:01,000 --> 00:00:03,000\n自分の字幕です。\n';
  const answer = await room.host.take({ origin: 'paste', name: '', text: srt });
  assert.deepEqual([answer.ok, answer.code, answer.lines.length], [true, 'inbox-capacity', 1]);
  assert.match(answer.why, /いっぱいです/u);
  const keep = await room.host.keep(answer.lines[0], { lines: answer.lines });
  assert.equal(keep.ok, false);
});

const PHONE = (question) => ({ matches: question === '(hover: none) and (pointer: coarse)' });
const pictureOf = (size) =>
  new RegExp(`^https://i\\.ytimg\\.com/vi/[\\w-]{11}/${size}\\.jpg$`, 'u');

test('the shelf before the first film is one screen with the place for a link in it, and nothing else', async () => {
  for (const phone of [false, true]) {
    const at = house({ english: true });
    if (phone) at.page.matchMedia = PHONE;
    at.render();
    await at.door.ready();
    await at.pass(1);
    const shelf = at.root.querySelector('.films');
    assert.equal(shelf.dataset.state, 'none');
    const field = shelf.querySelector('.films-screen .films-field');
    assert.ok(field, 'the link stands in the screen');
    assert.equal(field.getAttribute('placeholder'), 'Paste a YouTube link');
    assert.equal(
      at.doc.activeElement === field,
      !phone,
      phone ? 'no keys come up on a phone' : 'the cursor stands in it on a Mac',
    );
    const go = shelf.querySelector('.films-go');
    assert.equal(go.hidden, true, 'nothing to press as long as nothing is written');
    assert.equal(at.root.querySelectorAll('img').length, 0);
    const shown = shelf
      .querySelectorAll('h1, h2, p, li, button, .films-note')
      .filter(
        (node) => !node.hidden && node.textContent && !node.classList.contains('visually-hidden'),
      );
    assert.deepEqual(shown, [], 'not a word beside it');
  }
});

test('a pasted link opens at once, wherever on the shelf he is; any other text is pasted as usual', async () => {
  const at = house({ inbox: storedFilm().inbox });
  at.render();
  await at.door.ready();
  await until(() => at.root.querySelector('.films-last'), 'the last film');
  let stopped = 0;
  const pasted = (text, target = at.doc.body) =>
    at.event('paste', {
      target,
      clipboardData: { getData: () => text },
      preventDefault: () => (stopped += 1),
    });
  pasted('猫の動画');
  pasted(`https://youtu.be/${DOG}`, at.el('textarea'));
  await quiet();
  assert.deepEqual([stopped, at.rooms.length], [0, 0]);
  pasted(`https://youtu.be/${DOG}?t=12`, at.doc.getElementById('films-link'));
  await until(() => at.rooms.length && at.room().said('open').length, 'the room');
  assert.equal(stopped, 1);
  const [[opened]] = at.room().said('open');
  assert.deepEqual([opened.film.id, opened.startMs], [DOG, 12_000]);
  at.room().host.leave();
  at.S.view = 'learn';
  at.render();
  pasted(`https://youtu.be/${CAT}`);
  await quiet();
  assert.equal(at.rooms.length, 1, 'away from the shelf a pasted link is only a text');
  assert.equal(at.listeners.length, 0);
});

test('the film he was last in fills the screen: its picture, and at its foot the sentence where he stopped', async () => {
  const film = storedFilm({ seconds: 5 });
  const at = house({ inbox: film.inbox, english: true });
  at.render();
  const last = await until(() => at.root.querySelector('.films-last'), 'the last film');
  const shelf = at.root.querySelector('.films');
  assert.equal(shelf.dataset.state, 'one');
  const said = last.querySelector('.films-said');
  assert.deepEqual([said.textContent, said.lang], [SAID[1], 'ja'], 'heard at 0:05');
  assert.equal(last.querySelector('.films-about').textContent, '0:05窓の猫ねこ部');
  assert.equal(last.getAttribute('aria-label'), 'Go on with “窓の猫” at 0:05');
  const pictures = at.root.querySelectorAll('img');
  assert.equal(pictures.length, 1);
  const [picture] = pictures;
  assert.match(picture.getAttribute('src'), pictureOf('hqdefault'));
  assert.deepEqual(
    ['referrerpolicy', 'loading', 'alt'].map((name) => picture.getAttribute(name)),
    ['no-referrer', 'lazy', ''],
  );
  assert.ok(shelf.querySelector('.films-form'), 'the place for another link stays in sight');
  assert.equal(shelf.querySelector('.films-screen .films-form'), null);
  assert.equal(shelf.querySelector('.films-list'), null);

  // No picture: the screen stays night, and the sentence carries it.
  picture.dispatch('error');
  assert.equal(at.root.querySelectorAll('img').length, 0);
  assert.equal(last.querySelector('.films-said').textContent, SAID[1]);

  last.click();
  await until(() => at.rooms.length && at.room().said('open').length, 'the room');
  assert.equal(at.room().said('open')[0][0].startMs, 5000, 'he goes on there');
});

test('a grey stand-in is no picture, and a sharper one takes the place of the soft one', async () => {
  const at = house({ inbox: storedFilm({ seconds: 5 }).inbox });
  at.render();
  const last = await until(() => at.root.querySelector('.films-last'), 'the last film');
  const made = [];
  const make = at.doc.createElement;
  at.doc.createElement = (tag) => {
    const node = make(tag);
    if (tag === 'img') made.push(node);
    return node;
  };
  const soft = last.querySelector('img');
  soft.naturalWidth = 480;
  soft.dispatch('load');
  const [sharp] = made;
  assert.match(sharp.getAttribute('src'), pictureOf('maxresdefault'));
  assert.equal(last.querySelector('img'), soft, 'the soft one stands until the sharp one is there');
  sharp.naturalWidth = 120;
  sharp.dispatch('load');
  assert.equal(last.querySelector('img'), soft);
  sharp.naturalWidth = 1280;
  sharp.dispatch('load');
  assert.equal(last.querySelector('img'), sharp);
  sharp.naturalWidth = 120;
  sharp.dispatch('load');
  assert.equal(last.querySelector('img'), null);
});

test('a film without words or without a second still has its name on the screen', async () => {
  const at = house({ inbox: storedFilm({ words: [], seconds: 40 }).inbox });
  at.render();
  const last = await until(() => at.root.querySelector('.films-last'), 'the last film');
  assert.equal(last.querySelector('.films-said').textContent, '窓の猫');
  assert.equal(last.querySelector('.films-about').textContent, '0:40ねこ部');
  const fresh = house({ inbox: storedFilm().inbox });
  fresh.render();
  const open = await until(() => fresh.root.querySelector('.films-last'), 'the last film');
  assert.equal(open.querySelector('.films-said').textContent, '窓の猫');
  assert.equal(open.getAttribute('aria-label'), '「窓の猫」をひらく');
});

test('earlier films are rows: picture, title, maker, how far he got, what he kept; out of the list, and back', async () => {
  let film = storedFilm({ id: DOG, title: '犬の散歩', at: START - 9e8, seconds: 5 });
  const [dogs] = film.captures;
  film = storedFilm({ inbox: film.inbox, seconds: 252 });
  const at = house({ inbox: film.inbox });
  await card(at.S, dogs, SAID[0]);
  await card(at.S, dogs, SAID[2]);
  at.render();
  const list = await until(() => at.root.querySelector('.films-list'), 'the list');
  assert.equal(at.root.querySelector('.films').dataset.state, 'several');
  assert.equal(at.root.querySelector('.films-last .films-title').textContent, '窓の猫');
  assert.equal(list.children.length, 1, 'the film on the screen doesn’t stand there twice');
  const [row] = list.children;
  const said = (name) => row.querySelector(name)?.textContent;
  assert.deepEqual(['.films-title', '.films-maker', '.films-kept'].map(said), [
    '犬の散歩',
    'ねこ部',
    '2残した文',
  ]);
  assert.match(row.querySelector('img').getAttribute('src'), pictureOf('mqdefault'));
  assert.equal(row.querySelector('img').getAttribute('loading'), 'lazy');
  assert.equal(row.querySelector('.films-far span').style.width, '50%', '5 of 10 seconds');
  const rows = JSON.stringify(at.rows());
  row.querySelector('.films-out').click();
  assert.match(list.children[0].textContent, /「犬の散歩」を外しました。元に戻す/u);
  at.render();
  assert.equal(at.root.querySelectorAll('.films-open').length, 1);
  assert.equal(
    JSON.stringify(at.rows()),
    rows,
    'the record keeps the film, its words and its cards',
  );
  await at.paste(`https://youtu.be/${DOG}`);
  at.room().host.leave();
  assert.equal(
    at.root.querySelectorAll('.films-open').length,
    2,
    'opened again, it is in the list again',
  );
  at.root.querySelectorAll('.films-out')[0].click();
  at.root.querySelector('.films-gone button').click();
  assert.equal(at.root.querySelectorAll('.films-open').length, 2);
});

test('the shelf and the quick look stand in the light of the room, and the look in the app’s own when the room is gone', async () => {
  const at = house({ inbox: storedFilm().inbox });
  at.render();
  const html = at.doc.documentElement;
  assert.deepEqual(
    [at.root.querySelector('.films').dataset.filmLight, html.dataset.filmsLight],
    ['off', 'off'],
  );
  const room = await at.paste(`https://youtu.be/${CAT}`);
  const look = at.el('div');
  look.id = 'mini';
  look.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0 });
  at.doc.body.append(look);
  at.changed(at.doc.body);
  assert.equal(look.dataset.filmLight, 'off');
  room.host.setLight(true);
  assert.equal(look.dataset.filmLight, 'on');
  room.host.leave();
  assert.equal(look.dataset.filmLight, undefined, 'in the app’s own light again');
  assert.deepEqual(
    [at.root.querySelector('.films').dataset.filmLight, html.dataset.filmsLight],
    ['on', 'on'],
  );
  assert.equal(at.root.querySelector('.films-screen').dataset.filmLight, 'off', 'a screen is dark');
});

test('the app’s notes and its bug sign are handed to the room while it stands there, and only the real ones', async () => {
  const at = house({ inbox: storedFilm().inbox, english: true });
  const html = at.doc.documentElement;
  const pressed = [];
  const put = (root, id) => {
    const rail = at.el('div');
    rail.id = root;
    const button = at.el('button');
    button.id = id;
    button.addEventListener('click', () => pressed.push(id));
    rail.append(button);
    at.doc.body.append(rail);
  };
  put('bunki-reports-root', 'bunki-report-bug');
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  assert.equal(html.dataset.filmOpen, 'report');
  assert.deepEqual(
    room.said('tools').map(([list]) => list.map(({ id, en }) => [id, en])),
    [[['report', 'Report a problem']]],
  );
  put('bunki-prototype-root', 'prototype-open');
  at.changed(at.doc.body);
  at.changed(at.doc.body);
  assert.equal(html.dataset.filmOpen, 'notes report');
  assert.equal(room.said('tools').length, 2, 'told once for each change');
  for (const tool of room.said('tools')[1][0]) tool.press();
  assert.deepEqual(pressed, ['prototype-open', 'bunki-report-bug']);
  at.S.view = 'learn';
  at.render();
  assert.equal(html.dataset.filmOpen, undefined, 'on every other page they stand where they stood');
  at.S.view = 'source-reader';
  at.render();
  assert.equal(html.dataset.filmOpen, 'notes report');
  room.host.leave();
  assert.equal(html.dataset.filmOpen, undefined);
});

test('the last sentences again only for a film he had left, never for a second from a link', async () => {
  const at = house({
    inbox: storedFilm({ inbox: storedFilm({ id: DOG, at: START - 9e8 }).inbox, seconds: 5 }).inbox,
  });
  at.render();
  const left = (room) => room.said('open')[0][0].left;
  assert.equal(left(await at.paste(`https://youtu.be/${CAT}`)), true, 'he had stopped at 0:05');
  at.room().host.leave();
  assert.equal(left(await at.paste(`https://youtu.be/${CAT}?t=9`)), false, 'he pasted a second');
  at.room().host.leave();
  const linked = await at.paste(`https://youtu.be/${DOG}?t=3`);
  assert.deepEqual([linked.said('open')[0][0].startMs, left(linked)], [3000, false]);
  linked.host.leave();
  await quiet();
  const again = await at.paste(`https://youtu.be/${DOG}`);
  assert.equal(left(again), false, 'the film never ran: nobody stopped anywhere');
});

test('a sentence kept on an earlier visit goes back through the keeper, and its refusal says why', async () => {
  const asked = [];
  const keeper = async () => () => ({
    keep: async () => ({ ok: true, undo() {}, why: '' }),
    takeBack: async (line) => (asked.push(line.text), { ok: false, undo: null, why: '理由' }),
  });
  const at = house({ inbox: storedFilm().inbox, parts: { keeper } });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  const [line] = room.said('open')[0][0].lines;
  assert.equal((await room.host.takeBack(line)).why, '理由');
  assert.deepEqual(asked, [SAID[0]]);
  const bare = house({ inbox: storedFilm().inbox, parts: { keeper: async () => null } });
  bare.render();
  const other = await bare.paste(`https://youtu.be/${CAT}`);
  assert.equal((await other.host.takeBack(other.said('open')[0][0].lines[0])).ok, false);
});

test('all words that came from YouTube go with one press; his own, his cards and the films stay', async () => {
  const film = storedFilm({
    words: [
      ['YouTube・作者の字幕 · 2026-12-30', SAID],
      ['YouTube・途中まで · 2026-12-30', SAID.slice(0, 1)],
      ['自分の字幕 · 2026-12-31', ['自分で書いた文です。']],
    ],
  });
  const at = house({ inbox: film.inbox, english: true });
  const context = await card(at.S, film.captures[0], SAID[1]);
  at.render();
  const clear = await until(() => at.doc.getElementById('films-clear'), 'the way out');
  clear.click();
  await until(() => at.rows().transcripts.length === 1, 'the words gone');
  await quiet();
  assert.match(at.text(), /The subtitles are gone\. The sentence on your cards stay/u);
  assert.match(at.rows().transcripts[0].document.input.name, /^自分の字幕/u);
  assert.equal(at.rows().entries.length, 2);
  assert.equal(at.S.taken.length, 1);
  assert.equal(at.S.teacherContexts.entries[0].quote, context.quote);
});

test('what is no film says so, and what does work; a broken record or a missing part never leaves an empty page', async () => {
  const at = house({ inbox: { version: 9, broken: true } });
  at.render();
  await until(() => /一覧が読めません/u.test(at.text()), 'the sentence');
  at.doc.getElementById('films-link').value = 'https://example.com/a';
  at.root.querySelector('.films-form').dispatch('submit');
  await quiet();
  assert.match(at.doc.getElementById('films-say').textContent, /YouTube の動画、ショート、ライブ/u);

  const alone = house({ parts: { room: async () => Promise.reject(new Error('offline')) } });
  alone.render();
  await until(() => alone.doc.getElementById('films-link'), 'the field');
  await alone.door.ready();
  alone.doc.getElementById('films-link').value = `https://youtu.be/${CAT}`;
  alone.root.querySelector('.films-form').dispatch('submit');
  await until(() => alone.doc.getElementById('film-again'), 'a way on');
  assert.ok(alone.doc.getElementById('source-reader-back'));
  alone.doc.getElementById('film-outside').click();
  assert.match(alone.page.opened[0][0], new RegExp(`watch\\?v=${CAT}`, 'u'));

  let there = false;
  const late = house({
    inbox: storedFilm().inbox,
    parts: {
      tools: async () => {
        if (!there) throw new Error('offline');
        return { ...lineTools, ...playerTools };
      },
    },
  });
  late.render();
  await until(() => /一覧は今は出せません/u.test(late.text()), 'the sentence');
  assert.equal(
    late.door.film(late.rows().entries[0].id),
    null,
    'without its parts a link is a link',
  );
  there = true;
  late.render();
  await until(() => late.root.querySelector('.films-last'), 'the film');
});

test('how far a film’s words are moved goes into the learner’s record, for this film, and comes back with it', async () => {
  const at = house({ inbox: storedFilm().inbox });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  const rows = JSON.stringify(at.rows());
  room.host.setShift(-350);
  assert.equal(room.host.shift(), -350, 'at once');
  assert.deepEqual([at.door.shift(CAT), at.door.shift(DOG)], [-350, 0]);
  await quiet();
  const { films } = at.S.storeExtras;
  assert.deepEqual(films, { version: 1, of: { [CAT]: { shift: -350 } } });
  assert.equal(JSON.stringify(at.rows()), rows, 'the source itself stays as it was');
  const next = house({ inbox: storedFilm().inbox, marks: JSON.parse(JSON.stringify(films)) });
  next.render();
  assert.equal((await next.paste(`https://youtu.be/${CAT}`)).host.shift(), -350);
  next.room().host.setShift(0);
  await quiet();
  assert.deepEqual(next.S.storeExtras.films.of, {}, 'a film with nothing to say has no row');
  const nothing = [...at.kept.keys()].filter(
    (key) => !/^kairo-films-(?:light|marks|scene)-v1$/u.test(key),
  );
  assert.deepEqual(nothing, [], 'and none of it stays on the device alone');
});

test('ten moves in a row are two writes, and the last one counts', async () => {
  let open = null;
  const slow = { write: () => open };
  const at = house({ inbox: storedFilm().inbox, slow });
  at.render();
  const { host } = await at.paste(`https://youtu.be/${CAT}`);
  await quiet();
  const before = at.state.writes;
  let go;
  open = new Promise((done) => (go = done));
  for (let k = 1; k <= 10; k += 1) host.setShift(k * 100);
  assert.equal(host.shift(), 1000);
  open = null;
  go();
  await quiet();
  assert.equal(at.state.writes - before, 2);
  assert.equal(at.S.storeExtras.films.of[CAT].shift, 1000);
});

test('a record that can’t be written keeps the move for this visit, and takes it with the next one', async () => {
  const at = house({ inbox: storedFilm().inbox });
  at.render();
  const { host } = await at.paste(`https://youtu.be/${CAT}`);
  await quiet();
  at.state.full = true;
  host.setShift(200);
  await quiet();
  assert.equal(host.shift(), 200);
  assert.equal(at.S.storeExtras.films, undefined);
  at.state.full = false;
  host.setShift(300);
  await quiet();
  assert.equal(at.S.storeExtras.films.of[CAT].shift, 300);
  at.state.full = true;
  host.setShift(900);
  await quiet();
  at.state.epoch += 1;
  assert.equal(host.shift(), 300, 'another record never gets what the last one refused');
});

test('marks nobody can read move nothing, and those of a later version are left alone', async () => {
  const row = (one) => ({ version: 1, of: { [CAT]: one } });
  for (const films of [
    row({ shift: '<b>' }),
    row({ shift: 1e9 }),
    row(7),
    { version: 1, of: 3 },
    [],
    'x',
  ])
    assert.equal(house({ marks: films }).door.shift(CAT), 0);
  assert.equal(house({ marks: { version: 1, of: {} } }).door.shift('constructor'), 0);
  const later = { version: 2, of: { [CAT]: { shift: 5 } } };
  const at = house({ inbox: storedFilm().inbox, marks: later });
  at.render();
  const { host } = await at.paste(`https://youtu.be/${CAT}`);
  host.setShift(100);
  await quiet();
  assert.equal(host.shift(), 100, 'for this visit');
  assert.deepEqual(at.S.storeExtras.films, later);
});

test('light, dots and the length of a scene are this device’s, kept the way the app keeps its own choices', async () => {
  const at = house({ inbox: storedFilm().inbox });
  at.render();
  const { host } = await at.paste(`https://youtu.be/${CAT}`);
  assert.deepEqual([host.light(), host.marks(), host.scene()], [false, true, 15]);
  const { writes } = at.state;
  host.setLight(true);
  host.setMarks(false);
  host.setScene(40);
  host.setScene(7);
  assert.deepEqual([host.light(), host.marks(), host.scene()], [true, false, 40]);
  host.setScene(0);
  const next = house({ inbox: storedFilm().inbox });
  next.page.localStorage = at.page.localStorage;
  next.render();
  const again = (await next.paste(`https://youtu.be/${CAT}`)).host;
  assert.deepEqual([again.light(), again.marks(), again.scene()], [true, false, 0]);
  assert.equal(at.state.writes, writes, 'never in the record');
});

test('the room hears when a quick look opens and when it has closed, whichever way, but never inside the press', async () => {
  const at = house({ inbox: storedFilm().inbox });
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  const look = at.el('div');
  look.id = 'mini';
  look.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, height: 240 });
  at.doc.body.append(look);
  at.changed(at.doc.body);
  at.event('pointerdown');
  look.remove();
  at.changed(at.doc.body);
  assert.deepEqual(room.said('slip'), [[true, 240]], 'the press that closes it acts first');
  at.event('pointerup');
  await at.pass(1);
  assert.deepEqual(room.said('slip'), [
    [true, 240],
    [false, 0],
  ]);
  at.S.stack.push({ t: 'word', id: '猫' });
  at.changed(at.root);
  at.S.stack.pop();
  at.changed(at.root);
  assert.deepEqual(room.said('slip').slice(2), [
    [true, 0],
    [false, 0],
  ]);

  // The word's reading and its meaning stand in the sentence: the room holds still, and no box asks for room.
  const rung = at.el('span');
  rung.dataset.ladderRung = 'gloss';
  room.el.append(rung);
  at.changed(at.doc.body);
  at.changed(at.doc.body);
  assert.deepEqual(room.said('slip').slice(4), [[true, 0]]);
});

test('the app’s voice falls silent before the film sounds', async () => {
  const at = house();
  at.render();
  const room = await at.paste(`https://youtu.be/${CAT}`);
  room.host.beforeSound();
  assert.equal(at.state.quiet, 1);
});

test('two hundred films in the record: opening one takes under 200 ms', async () => {
  let shelf = { version: 3, entries: [], listening: [], excerpts: [], transcripts: [] };
  const said = Array.from({ length: 60 }, (_, i) => `これは${i}番目の文です。`);
  for (let i = 0; i < 200; i += 1) {
    const { inbox } = storedFilm({
      id: String(i).padStart(11, 'a'),
      title: `動画 ${i}`,
      at: START - i * 1000,
      words: [['YouTube・作者の字幕 · 2026-12-30', said]],
    });
    for (const part of ['entries', 'listening', 'transcripts']) shelf[part].push(...inbox[part]);
  }
  const at = house({ inbox: sources.parseSourceInbox(shelf) });
  at.render();
  await until(() => at.root.querySelectorAll('.films-open').length === 200, 'the list');
  const pictures = at.root.querySelectorAll('img');
  assert.equal(pictures.length, 200);
  assert.ok(
    pictures.every((one) => one.getAttribute('loading') === 'lazy'),
    'a picture is fetched when the page comes to it, not two hundred at once',
  );
  const times = [];
  for (const i of [3, 60, 120, 199, 0]) {
    const before = at.rooms.length;
    // The processor's own time: another program's load is not ours.
    const from = process.cpuUsage();
    at.doc.getElementById(`film-${String(i).padStart(11, 'a')}`).click();
    await until(() => at.rooms.length > before && at.room().said('open').length, 'the room');
    const { user, system } = process.cpuUsage(from);
    times.push((user + system) / 1000);
    assert.equal(at.room().said('open')[0][0].lines.length, 60);
    at.room().host.leave();
    await quiet();
  }
  times.sort((a, b) => a - b);
  assert.ok(times[2] < 200, `${times.map(Math.round).join(', ')} ms`);
});

test('the door’s texts stand in the language of the app, Japanese first', async () => {
  for (const english of [false, true]) {
    const at = house({ inbox: storedFilm({ seconds: 70 }).inbox, english });
    at.render();
    await until(() => at.root.querySelector('.films-last'), 'the film');
    const doors = ['learn', 'read'].map((from) => at.door.door(from).textContent);
    for (const one of doors) assert.match(one, /YouTube/u, 'a door says what is behind it');
    const text =
      at.text() +
      doors.join('') +
      at.root
        .querySelectorAll('button, input')
        .map((node) =>
          ['aria-label', 'title', 'placeholder']
            .map((name) => node.getAttribute(name) ?? node[name] ?? '')
            .join(''),
        )
        .join('');
    const foreign = english
      ? /[ぁ-ん]/u.test(
          ['窓の猫', 'ねこ部', ...SAID].reduce((rest, own) => rest.replaceAll(own, ''), text),
        )
      : /Open|Films|Go on|Take out|Paste/u.test(text);
    assert.equal(foreign, false, text);
  }
});

// ------------------------------------------------------------------ the app itself

const app = readFileSync(join(CORRIDOR, 'corridor.js'), 'utf8');
const names = (text) => text.includes(DOOR);
const joined =
  names(app) ||
  names(readFileSync(join(CORRIDOR, 'sw.js'), 'utf8')) ||
  process.env.BUNKI_FILM_DOOR === 'joined';
const skip = joined ? false : 'corridor.js doesn’t name the door yet; it comes with corridor.patch';

/** The app's own declarations by name, each lifted when it is first asked for. What is handed in stands in its place. */
let authored = null;
function shell(given) {
  authored ??= declarations(readAuthoredCorridor(CORRIDOR).source);
  const made = new Map(Object.entries(given));
  const value = (name) => {
    if (!made.has(name)) {
      assert.ok(authored.has(name), `the app declares no ${String(name)}`);
      made.set(
        name,
        new Function('app', `with (app) { return (${authored.get(name)}\n); }`)(scope),
      );
    }
    return made.get(name);
  };
  const scope = new Proxy(
    {},
    {
      has: (_, name) => made.has(name) || authored.has(name),
      get: (_, name) => (typeof name === 'symbol' ? undefined : value(name)),
      set: (_, name, next) => (made.set(name, next), true),
    },
  );
  return scope;
}
function declarations(source) {
  const found = new Map();
  for (const node of parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body) {
    if (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration')
      found.set(node.id.name, source.slice(node.start, node.end));
    if (node.type === 'VariableDeclaration')
      for (const { id, init } of node.declarations)
        if (id.type === 'Identifier')
          found.set(id.name, init ? source.slice(init.start, init.end) : 'undefined');
  }
  return found;
}

/** The app round one source: its own way from a touched word to the stored card, and its own source page. */
function realApp({ inbox = null, english = false } = {}) {
  const stage = makePage();
  const { doc, el, root } = stage;
  const { rooms, create } = makeRooms(el);
  const S = {
    lang: english ? 'bi' : 'ja',
    view: 'source-reader',
    stack: [],
    taken: [],
    lists: [],
    deepWords: {},
    srs: {},
    revlog: [],
    suspended: {},
    readerPos: {},
    readDone: {},
    teacherContexts: null,
    sourceInbox: inbox,
    sourceCaptureId: null,
    sourceContextReturn: null,
  };
  const cat = { head: '猫', r: 'ねこ', m: ['cat'] };
  const D = {
    dict: { 猫: cat },
    words: {},
    kanji: { 猫: { m: 'cat' } },
    passages: [],
    dictionaryMode: 'quick',
  };
  const saves = [];
  const nothing = () => {};
  const frame = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  const real = shell({
    S,
    D,
    document: doc,
    window: stage.page,
    localStorage: stage.page.localStorage,
    addEventListener: nothing,
    requestAnimationFrame: nothing,
    setTimeout: () => 0,
    clearTimeout: nothing,
    el,
    recordEpoch: 1,
    lastRenderedView: null,
    sourceInboxModule: sources,
    teacherContextModule: teacher,
    ensureSourceInboxModule: async () => sources,
    ensureTeacherContextModule: async () => teacher,
    recordWritable: () => true,
    recordReady: () => true,
    recordFailure: (why) => assert.fail(why),
    recordInstallation: null,
    recordApp: null,
    currentRecordNoteView: () => null,
    commitStorePatch: async (patch) => (Object.assign(S, patch(S)), true),
    // The dictionary's answer is given: this is about the sentence, not about the word.
    ensureJapaneseLookupRows: async () => {},
    japaneseLookupRecord: () => cat,
    phoneticAnnotationRanges: () => [],
    phoneticAnnotationCandidates: () => [],
    installProseWordRoving: nothing,
    proseWordRovers: { get: () => ({ retire: nothing }) },
    setLookupStop: nothing,
    wireReaderWordMenu: (word, menu) => (word.menu = menu),
    // The quick look stands at once, and its Save is handed to the test.
    activateWordLadder: (_, { openStage }) => openStage(),
    slipAllowed: () => true,
    standingSlip: () => null,
    removeMini: nothing,
    calendarMember: () => true,
    saveOne: (save) => (saves.push(save), el('button')),
    paintMiniPath: nothing,
    keepFloatingBeside: nothing,
    sampleTransition: nothing,
    schedulePagePrebuild: nothing,
    syncChromeKeep: nothing,
    miniKanjiWeb: () => null,
    wordKanjiContext: () => null,
    SENSE_LATER: new Map(),
    diveFromMini: () => false,
    japaneseLookupHelpId: () => 'help',
    feedDate: (at) => at,
    bindSourceLine: nothing,
    renderTextSourceContextSelection: nothing,
    focusReturnMarkOnce: nothing,
    keepScroll: nothing,
    learningSourceVisit: null,
    sourceLineView: null,
    createFilmEntry: (host) =>
      createFilmEntry(
        Object.create(host, {
          document: { value: doc },
          window: { value: stage.page },
          clock: { value: stage.clock },
          later: { value: stage.later },
        }),
        async () => ({
          ...films,
          createFilmDoor: (app) =>
            films.createFilmDoor(app, {
              room: async () => create,
              helper: () => ({ want: nothing, close: nothing }),
            }),
        }),
      ),
    createListeningForms,
    render() {
      root.replaceChildren();
      const main = el('main');
      root.append(main);
      if (S.view === 'films') real.filmDoor.shelf(main);
      else if (S.view === 'source-reader') real.renderSourceReading(main);
      stage.changed(root);
    },
  });
  doc.addEventListener = nothing;
  const proto = Object.getPrototypeOf(root);
  proto.getBoundingClientRect ??= () => frame;
  proto.insertBefore ??= function (node, next) {
    this.insertAt(this.childNodes.indexOf(next), node);
    return node;
  };
  return { ...stage, S, D, real, rooms, saves, root };
}

/** Touches a word of the line as he does, and presses Save in the quick look that opens. */
async function saveWord(at, box, text) {
  const word = box
    .querySelectorAll('.japanese-lookup-word')
    .find((one) => one.textContent === text);
  const before = at.saves.length;
  word.click();
  const save = await until(() => at.saves[before], 'the quick look');
  assert.equal(await at.real.commitCapture(save.node, save.label, START), true);
  return at.S.taken.at(-1);
}

test(
  'a saved film or its transcript opens directly before a visit to Films',
  { skip },
  async () => {
    const film = storedFilm();
    for (const id of [film.sourceId, film.captures[0]]) {
      const at = realApp({ inbox: film.inbox });
      assert.equal(at.real.openSourceReading(id), true);
      await until(() => at.rooms[0]?.said('open').length, 'the saved film');
      assert.equal(at.rooms.length, 1);
    }
  },
);

test(
  'a word saved from a film carries the whole sentence, and its card opens the film at that second',
  { skip },
  async () => {
    const film = storedFilm({
      words: [['YouTube・作者の字幕 · 2026-12-30', ['雨だ。', '白い猫が窓から外を見ています']]],
    });
    const at = realApp({ inbox: film.inbox });
    await at.real.filmDoor.ready();
    assert.equal(at.real.openSourceReading(film.sourceId), true);
    const room = await until(() => at.rooms[0]?.said('open').length && at.rooms[0], 'the room');
    const box = at.el('p');
    room.el.append(box);
    const [line] = room.said('open')[0][0].lines.slice(1);
    room.host.words(box, line);
    const row = await saveWord(at, box, '猫');
    const context = at.S.teacherContexts.entries.find(({ id }) => id === row.sourceContextRef);
    assert.equal(context.quote, '白い猫が窓から外を見ています');
    assert.equal(context.quote.slice(context.index - context.start)[0], '猫');
    assert.deepEqual(context.target, { type: 'word', id: '猫' });
    const range = sources.selectListeningTranscriptRange(
      at.S.sourceInbox,
      context.sourceId,
      context,
    );
    assert.deepEqual([range.startMs, range.endMs], [4000, 6500]);
    await at.real.leaveSourceReading();
    assert.equal(at.S.view, 'films');
    assert.equal(at.real.openSourceReading(context.sourceId, context), true);
    const again = await until(
      () => at.rooms[1]?.said('open').length && at.rooms[1],
      'the room again',
    );
    assert.deepEqual(again.said('open')[0][0].at, { fromMs: 4000, toMs: 6500 });
  },
);

test(
  'a film word saved before the dictionary answers keeps its film, line and second',
  { skip },
  async () => {
    const film = storedFilm();
    const at = realApp({ inbox: film.inbox });
    await at.real.filmDoor.ready();
    at.real.openSourceReading(film.sourceId);
    const room = await until(() => at.rooms[0]?.said('open').length && at.rooms[0], 'the room');
    const box = at.el('p');
    room.el.append(box);
    room.host.words(box, room.said('open')[0][0].lines[0]);
    // Supply the reader's pending token at the quick look. The press supplies its own source.
    const readerPending = { s: '猫', b: '猫', r: 'ねこ' };
    const { showMini } = at.real;
    at.real.japaneseLookupRecord = () => null;
    at.real.showMini = (anchor, _, open, options) =>
      showMini(anchor, { ...readerPending, readerPending }, open, {
        ...options,
        from: { passage: film.captures[0], index: 0 },
      });
    const row = await saveWord(at, box, '猫');
    assert.deepEqual(row.readerPending, readerPending);
    const context = at.real.learningItemNode(row).sourceContext;
    assert.equal(context?.sourceId, film.captures[0]);
    assert.equal(context.quote, SAID[0]);
    const range = sources.selectListeningTranscriptRange(
      at.S.sourceInbox,
      context.sourceId,
      context,
    );
    assert.deepEqual([range.startMs, range.endMs], [1000, 3500]);
  },
);

test('the long press on a word of a film keeps the same sentence', { skip }, async () => {
  const film = storedFilm();
  const at = realApp({ inbox: film.inbox });
  await at.real.filmDoor.ready();
  at.real.openSourceReading(film.sourceId);
  const room = await until(() => at.rooms[0]?.said('open').length && at.rooms[0], 'the room');
  const box = at.el('p');
  room.host.words(box, room.said('open')[0][0].lines[0]);
  const { menu } = box.querySelectorAll('.japanese-lookup-word')[0];
  await menu.prepare();
  assert.equal(menu.save().node.sourceContext.quote, SAID[0]);
});

test('a word saved anywhere else is written exactly as before', { skip }, async () => {
  const at = realApp();
  const box = at.el('p');
  at.root.append(box);
  at.real.appendJapaneseLookup(box, '白い猫がいる');
  const row = await saveWord(at, box, '猫');
  assert.deepEqual(JSON.parse(JSON.stringify(row)), {
    t: 'word',
    id: '猫',
    label: '猫',
    kind: '語',
    kindEn: 'word',
    from: null,
    ts: START,
    started: START,
  });
  assert.equal(at.S.teacherContexts, null);
});

/** What stands on a page, letter by letter: every element with its name, its signs and its text. */
function outline(node) {
  if (node.nodeType === 3) return node.nodeValue;
  const signs = [
    ...node.attributes,
    ...Object.entries(node.dataset).map(([k, v]) => [`data-${k}`, v]),
  ];
  for (const name of [
    'type',
    'htmlFor',
    'value',
    'href',
    'disabled',
    'open',
    'maxLength',
    'placeholder',
    'readOnly',
  ])
    if (node[name] !== undefined) signs.push([name, String(node[name])]);
  const inside = node.childNodes.map(outline).join('');
  const sorted = signs
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join(' ');
  return `<${node.tagName} #${node.id} .${node.className} ${sorted}>${inside}</>`;
}

/** Six sources that are no film of the room: a saved link, one listened to, its transcript, its excerpt, a pasted text,
 * and a text that only names a film. */
function otherSources() {
  const id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
  const capturedAt = new Date(START).toISOString();
  const capture = (n, title, url, text) =>
    sources.createSourceCapture({ id: id(n), capturedAt, title, url, text });
  let shelf = sources.acceptSourceCapture(
    null,
    capture(1, 'ラジオ', 'https://example.com/radio', ''),
  );
  shelf = sources.acceptSourceCapture(
    shelf,
    capture(2, 'ポッドキャスト', 'https://example.com/cast', ''),
  );
  shelf = sources.registerListeningSource(shelf, {
    sourceId: id(2),
    kind: 'podcast',
    creator: '局',
  });
  const input = { origin: 'file', format: 'webvtt', name: 'cast.vtt' };
  input.text =
    'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n朝の番組です。\n\n00:00:04.000 --> 00:00:06.000\n雨です。\n';
  shelf = sources.addListeningTranscript(shelf, id(2), { id: id(3), capturedAt, input });
  const excerpt = { id: id(4), capturedAt, text: '雨です。', startSeconds: 4, endSeconds: 6 };
  shelf = sources.addListeningExcerpt(shelf, id(2), excerpt);
  shelf = sources.acceptSourceCapture(shelf, capture(5, '日記', '', '今日は雨でした。'));
  const text = capture(6, '動画の感想', `https://youtu.be/${CAT}`, '猫の動画を見ました。');
  return { inbox: sources.acceptSourceCapture(shelf, text), ids: [1, 2, 3, 4, 5, 6].map(id) };
}

test(
  'a source that is no film stands there letter by letter as on 039aa7a8b',
  { skip },
  async () => {
    const { inbox, ids } = otherSources();
    const drawn = {};
    for (const english of [false, true]) {
      const at = realApp({ inbox, english });
      if ('filmDoor' in at.real) await at.real.filmDoor.ready();
      for (const id of ids) {
        at.S.sourceCaptureId = id;
        at.real.render();
        const page = outline(at.root);
        assert.ok(page.length > 400, page);
        drawn[`${english ? 'en' : 'ja'} ${id.at(-1)}`] = createHash('sha256')
          .update(page)
          .digest('hex')
          .slice(0, 16);
      }
      assert.equal(at.rooms.length, 0);
    }
    if (process.env.BUNKI_FILM_DOOR_PRINT) console.log(JSON.stringify(drawn, null, 2));
    // Made by this very test over corridor.js and modules/ of 039aa7a8b (BUNKI_CORRIDOR), not by the changed app.
    assert.deepEqual(drawn, {
      'ja 1': '7fbbeb1d5fbb53ec',
      'ja 2': 'a8f2f26940970c09',
      'ja 3': '9b49ff6e28e35ef5',
      'ja 4': '2c729efd9cf28a8d',
      'ja 5': 'e5b57becf7dd62dc',
      'ja 6': '112474709becd42a',
      'en 1': '62abc5934e416b79',
      'en 2': '192e397bd28d57ac',
      'en 3': '7bfcb05fe9171a1f',
      'en 4': '94cacde7079279a5',
      'en 5': '073afeebf9616b30',
      'en 6': '3238c4960ed11b5f',
    });
  },
);

test(
  'the films have a door in Learn and on the bookshelf, a name, a place in the tabs and a way back',
  { skip },
  () => {
    const has = (piece, where) => assert.ok(app.includes(piece), where);
    has("readTools.append(inbox, filmDoor.door('read'))", 'the bookshelf, beside the own text');
    for (const hall of ['renderStudyHall', 'renderReviewHall']) {
      const from = app.indexOf(`function ${hall}(`);
      const text = app.slice(from, app.indexOf('\n}', from));
      assert.match(
        text,
        /hall\.append\(filmDoor\.door\('learn'\), decks,/u,
        `${hall}: first in Learn`,
      );
      assert.equal(text.split('filmDoor').length, 2, 'and once');
    }
    const at = realApp();
    const { rooms } = at.real.ROOM_NAMES;
    assert.deepEqual(rooms.films, ['映画', 'Films']);
    assert.ok([...at.real.LAYER_ROOMS].includes('films'));
  },
);
