/** The door of the film room: the list of films, the room beside the page, a film's words, and the word that knows its
 * sentence. What it needs of the app is handed in by corridor.js; nothing is borrowed from there. */
import { FILM_SCENE, filmKept, filmsWith } from './film-keep.mjs';
import { filmButton, shelfSign } from '../../listening-source.mjs';
export { filmSource } from './film-keep.mjs';

/** createFilmKeeper with the word its card asks for: film-known.mjs reads film-keep.mjs, so the other way would be a circle. */
export async function filmKeeper() {
  const { createFilmKeeper } = await import('./film-keep.mjs');
  const gapFor = async (...given) => (await import('./film-known.mjs')).gapFor(...given);
  return (around) => createFilmKeeper({ gapFor, ...around });
}

/** The parts, fetched beside the app. One that isn't there answers null, and the door says so quietly.
 *   tools   filmOf · joinCaptions, readSubtitles, storedText · createHelper: without them a film's link stays a link
 *   room    createFilmRoom(host)
 *   strokes strokesOf(lines, lengthMs, width): where each sentence stands on the fine line
 *   keeper  createFilmKeeper(around) → { keep(line, { word, lines }), takeBack?(line), kept?(line), scene?(seconds) }
 *   known   shareOf(lines) → { known, all } | null */
const FILM_PARTS = Object.freeze({
  tools: async () =>
    Object.assign(
      {},
      ...(await Promise.all([
        import('./film-player.mjs'),
        import('./film-lines.mjs'),
        import('./film-helper.mjs'),
      ])),
    ),
  room: async () => {
    const [module] = await Promise.all([import('./film-room.mjs'), filmRoomLook()]);
    return module.createFilmRoom;
  },
  strokes: async () => (await import('./film-room.mjs')).strokesOf,
  keeper: filmKeeper,
  scene: async () => (await import('./film-keep.mjs')).sceneOf,
  known: async () => (await import('./film-known.mjs')).shareOf,
  // readingsOver(container, line, lines, { draw, source, late }) draws a sentence word by word; readingsSoon(lines, ms) before
  readings: async () => await import('./film-readings.mjs'),
  // the words of a sentence he doesn't know yet, marked on its doors
  marks: async () => {
    const [{ newIn }, { markDoors }] = await Promise.all([import('./film-known.mjs'), import('./film-readings.mjs')]);
    return async (container, text) => {
      const its = await newIn(text);
      if (its) markDoors(container, text, its);
    };
  },
});

const PLACE_EVERY = 15_000;
const LONGEST_CAPTION = 15_000;
const PARTIAL_EVERY = 60_000;
const HELPER_WAIT = 6_000;
const PASTED_LINK =
  /(?<![\w.-])(?:https?:\/\/)?(?:[\w-]+\.)*(?:youtube(?:-nocookie)?\.com|youtu\.be)\/[\w\-./?=&%#:~+]+/giu;
const WORDS_FROM = Object.freeze({
  maker: 'YouTube・作者の字幕',
  youtube: 'YouTube・自動字幕',
  live: 'YouTube・途中まで',
  own: '自分の字幕',
});
const WORDS_WORTH = Object.freeze({ live: 0, youtube: 1, maker: 2, own: 3 });

/** The room's own style sheet, asked for with the room: nothing of it is drawn before it is there. */
const filmRoomLook = () =>
  new Promise((done, fail) => {
    if (document.getElementById('film-room-look')) return void done();
    const link = document.createElement('link');
    link.id = 'film-room-look';
    link.rel = 'stylesheet';
    link.href = new URL('./films.css', import.meta.url).href;
    link.addEventListener('load', () => done());
    link.addEventListener('error', () => {
      link.remove();
      fail(new Error('films.css'));
    });
    document.head.append(link);
  });

/** The film in whatever was pasted: a link in any form, alone or in the middle of a text. */
export function filmIn(text, filmOf) {
  if (typeof text !== 'string' || text.length > 20_000) return null;
  const alone = filmOf(text);
  if (alone) return alone;
  for (const [found] of text.matchAll(PASTED_LINK)) {
    const film = filmOf(found.replace(/[.:?&#%~+/]+$/u, ''));
    if (film) return film;
  }
  return null;
}

const filmAddress = ({ id, short }) =>
  short ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`;

/** Where something that lies over the film may stand instead: beside it, by the shortest way, else under it. */
export function clearOf(box, film, view) {
  if (
    box.left >= film.right ||
    box.right <= film.left ||
    box.top >= film.bottom ||
    box.bottom <= film.top
  )
    return null;
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const ways = [
    { left: box.left, top: film.bottom + 8 },
    { left: film.right + 8, top: box.top },
    { left: film.left - 8 - width, top: box.top },
    { left: box.left, top: film.top - 8 - height },
  ].filter(
    ({ left, top }) =>
      left >= 0 && top >= 0 && left + width <= view.width && top + height <= view.height,
  );
  const far = ({ left, top }) => Math.abs(left - box.left) + Math.abs(top - box.top);
  return (
    ways.sort((a, b) => far(a) - far(b))[0] ?? { left: box.left, top: Math.ceil(film.bottom + 8) }
  );
}

/** Where a quick look stands in the place the room keeps free for it. Null: it stands there, or is too wide for it. */
export function seatIn(box, free) {
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  if (!free || width > free.right - free.left) return null;
  const fit = (at, size, from, to) => {
    const gap = Math.max(0, Math.min(8, (to - from - size) / 2));
    return Math.max(from + gap, Math.min(at, to - gap - size));
  };
  const left = fit(box.left, width, free.left, free.right);
  const top = fit(box.top, height, free.top, free.bottom);
  const inside = box.left >= free.left && box.right <= free.right && box.top >= free.top;
  return inside && (box.bottom <= free.bottom || top === box.top) ? null : { left, top };
}

/** What a helper shows one by one while the film runs, as captions. A film run back says the same ones again. */
export function createEar(before = []) {
  const heard = before.map((one) => ({ ...one }));
  let open = null;
  return {
    get captions() {
      return heard;
    },
    /** → true when something new was said */
    hear({ atMs, lines }) {
      const since = open ? atMs - open.fromMs : 0;
      if (open && open.toMs === null && since > 0 && since <= LONGEST_CAPTION) open.toMs = atMs;
      open = null;
      const text = lines.join('\n').trim();
      if (!text) return false;
      open = heard.find((one) => one.text === text && Math.abs(one.fromMs - atMs) < 1500) ?? null;
      if (open) return false;
      open = { fromMs: atMs, toMs: null, text };
      heard.push(open);
      heard.sort((a, b) => a.fromMs - b.fromMs);
      return true;
    },
  };
}

/** What is this device's alone, kept the app's own way (wordPref in corridor.js): the room's light and the dots under new words. */
const LIGHT = Object.freeze(['kairo-films-light-v1', 'filmsLight', Object.freeze(['off', 'on'])]);
const MARKS = Object.freeze(['kairo-films-marks-v1', 'filmsMarks', Object.freeze(['on', 'off'])]);

/** How far a film's words are moved and whether it left the list stand in the learner's record (films) and go where it goes.
 * A change holds at once; while the record can't take it, it holds for this visit and is tried again with the next one. */
function filmMarks(app) {
  const wishes = new Map(); // film → what the record doesn't have yet
  let epoch = app.recordEpoch;
  let keeping = null;
  const waiting = () => {
    if (epoch !== app.recordEpoch) wishes.clear(); // another learner's record
    epoch = app.recordEpoch;
    return wishes;
  };
  const of = (id) => waiting().get(id) ?? filmKept(app.S.storeExtras?.films, id);
  async function keep() {
    while (waiting().size) {
      const sent = new Map(wishes);
      const done = await app.commitStorePatch(({ films }) => ({ films: filmsWith(films, sent) }));
      if (!done) return;
      for (const [id, one] of sent) if (wishes.get(id) === one) wishes.delete(id);
    }
  }
  return {
    of,
    set(id, change) {
      const now = of(id);
      const next = { ...now, ...change };
      if (next.shift === now.shift && next.out === now.out) return;
      wishes.set(id, next);
      keeping ??= keep()
        .catch(() => {})
        .finally(() => (keeping = null));
    },
  };
}

/** One stored sentence as the room takes it. The stored text stands as it is, letter by letter. */
function storedLine({ fromMs, toMs, text }, joinCaptions) {
  const joined = joinCaptions([{ fromMs, toMs, text }]);
  if (joined.length === 1 && joined[0].text === text) return { ...joined[0], fromMs, toMs };
  const none = { from: false, to: false };
  return {
    kind: 'speech',
    fromMs,
    toMs,
    text: text.replace(/\n/gu, ' '),
    speaker: '',
    estimated: none,
    parts: [{ at: 0, fromMs, toMs }],
  };
}

const lineKey = ({ fromMs, text }) => `${fromMs}|${text}`;

/** The app's own notes and its bug sign. They stand over every page at the top right, where the film's room has signs of its
 * own: while it is open it carries them, and each presses the real one. */
const APP_TOOLS = Object.freeze([
  { id: 'notes', real: '#bunki-prototype-root #prototype-open', ja: '試作メモ', en: 'Preview notes' },
  {
    id: 'report',
    real: '#bunki-reports-root #bunki-report-bug',
    ja: '不具合を知らせる',
    en: 'Report a problem',
  },
]);

/**
 * @param app   S, tx, bi, el, render, back and the record's own functions, as corridor.js hands them in (filmHost there)
 * @param parts the pieces of the room, for a test or for the builder of a new one
 */
export function createFilmDoor(app, parts = {}) {
  const { S, tx, el } = app;
  const has = { ...FILM_PARTS, ...parts };
  const doc = app.document ?? globalThis.document;
  const page = app.window ?? globalThis.window;
  const clock = app.clock ?? (() => Date.now());
  const later =
    app.later ??
    ((then, ms) => {
      const timer = setTimeout(then, ms);
      return () => clearTimeout(timer);
    });
  const marks = filmMarks(app);
  const lengths = new Map(); // film → its seconds, as the player said them in this visit
  const chosen = (one) => app.wordPref(...one);
  const choose = (one, value) => app.setWordPref(...one, value);
  const isLight = () => chosen(LIGHT) === 'on';
  const isMarked = () => chosen(MARKS) === 'on';
  const sceneLong = () => Number(chosen(FILM_SCENE));
  const read = new WeakMap(); // one state of the sources → its films
  const spoken = new WeakMap(); // one stored text → its sentences
  const places = new WeakMap(); // a sentence in the room → where it is stored
  const asking = new Set(); // stored texts a word was opened from in this visit: its page may still be saved from
  const guests = new Map(); // films that aren't in the record, or not yet
  let stand = null; // the one film that is open
  let asked = null; // { id, ms }: the second a link asked for
  let typed = null; // { text, here }: what stood in the link's field when the list came
  let pasting = null; // ends the shelf's hearing of a pasted link
  let writing = Promise.resolve();
  let placeFailure = null;
  let tools = null;
  let fetching = null;

  /** Fetches the tools, and again after a failure. A film's page that was drawn without them is drawn anew. */
  function ready() {
    fetching ??= has.tools().then(
      (all) => {
        tools = all;
      },
      () => {
        fetching = null;
      },
    );
    return fetching;
  }

  // ------------------------------------------------------------------ the films in the record

  function inbox(raw = S.sourceInbox) {
    try {
      return app.sources?.parseSourceInbox(raw) ?? null;
    } catch {
      return null;
    }
  }

  /** Every film once, whichever links lead to it. A source with a text of its own stays a text. */
  function library(raw = S.sourceInbox) {
    const shelf = tools && inbox(raw);
    if (!shelf) return { films: [], byCapture: new Map() };
    if (read.has(shelf)) return read.get(shelf);
    const children = new Set(
      [...(shelf.excerpts ?? []), ...(shelf.transcripts ?? []), ...(shelf.files ?? [])].map(
        ({ captureId }) => captureId,
      ),
    );
    const listening = new Map((shelf.listening ?? []).map((one) => [one.sourceId, one]));
    const films = new Map();
    const byCapture = new Map();
    for (const entry of shelf.entries) {
      if (!entry.encounterUrl || entry.candidate.article.body || children.has(entry.id)) continue;
      const found = tools.filmOf(entry.encounterUrl);
      if (!found) continue;
      const heard = listening.get(entry.id);
      const title = entry.candidate.article.title;
      const named = title !== new URL(entry.encounterUrl).hostname;
      const film = films.get(found.id) ?? {
        id: found.id,
        sourceId: entry.id,
        address: entry.encounterUrl,
        short: found.short,
        linkMs: found.startMs,
        title: '',
        maker: '',
        seconds: null,
        revision: null,
        opened: '',
        transcripts: [],
        excerpts: [],
      };
      if (heard && !film.registered) Object.assign(film, { sourceId: entry.id, registered: true });
      if (named && !film.title) film.title = title;
      film.maker ||= heard?.creator ?? '';
      const opened = heard?.position?.confirmedAt ?? entry.capturedAt;
      if (heard?.position && (film.seconds === null || opened > film.opened))
        film.seconds = heard.position.seconds;
      if (opened > film.opened) film.opened = opened;
      films.set(found.id, film);
      byCapture.set(entry.id, film);
    }
    for (const transcript of shelf.transcripts ?? []) {
      const film = byCapture.get(transcript.sourceId);
      if (!film) continue;
      film.transcripts.push(transcript);
      byCapture.set(transcript.captureId, film);
    }
    for (const excerpt of shelf.excerpts ?? [])
      byCapture.get(excerpt.sourceId)?.excerpts.push(excerpt);
    const result = {
      films: [...films.values()].sort((a, b) => b.opened.localeCompare(a.opened)),
      byCapture,
    };
    read.set(shelf, result);
    return result;
  }

  const filmById = (id) =>
    library().films.find((film) => film.id === id) ??
    [...guests.values()].find((film) => film.id === id) ??
    null;
  const filmFor = (captureId) =>
    library().byCapture.get(captureId) ??
    (guests.has(captureId) ? filmById(guests.get(captureId).id) : null);

  const byOf = (transcript) =>
    Object.keys(WORDS_FROM).find((by) => transcript.document.input.name.startsWith(WORDS_FROM[by])) ?? null;

  /** The words in force: the learner's own before the maker's before YouTube's, and of these the newest. */
  function wordsOf(film) {
    const sets = new Map();
    for (const transcript of film.transcripts) {
      const stem = transcript.document.input.name.replace(/(?: \d+)?\.[^.]+$/u, '');
      const key = `${transcript.sourceId}|${transcript.provenance.suppliedAt}|${stem}`;
      if (!sets.has(key)) {
        const by = byOf(transcript);
        sets.set(key, {
          by: by === 'live' ? 'youtube' : (by ?? 'own'),
          whole: by !== 'live',
          made: by !== null,
          worth: WORDS_WORTH[by ?? 'own'],
          at: transcript.provenance.suppliedAt,
          transcripts: [],
        });
      }
      sets.get(key).transcripts.push(transcript);
    }
    return (
      [...sets.values()].sort((a, b) => b.worth - a.worth || b.at.localeCompare(a.at))[0] ?? null
    );
  }

  function sentencesOf(words) {
    const first = words.transcripts[0];
    if (spoken.has(first)) return spoken.get(first);
    const lines = words.transcripts.flatMap(({ captureId, document }) =>
      document.cues.map((cue) => {
        const text = document.body.slice(cue.start, cue.end);
        const line = storedLine({ fromMs: cue.startMs, toMs: cue.endMs, text }, tools.joinCaptions);
        places.set(line, { captureId, start: cue.start, end: cue.end });
        return line;
      }),
    );
    spoken.set(first, lines);
    return lines;
  }

  let counted = null;
  /** The sentences on cards that came from this film. Counted once for one state of the record. */
  function keptIn(film) {
    const state = [S.taken, S.taken.length, S.teacherContexts, read.get(inbox())];
    if (!counted || state.some((one, i) => one !== counted.state[i]))
      counted = { state, films: new Map() };
    if (!counted.films.has(film.id)) counted.films.set(film.id, keptOf(film));
    return counted.films.get(film.id);
  }
  function keptOf(film) {
    const captures = new Set(film.transcripts.map(({ captureId }) => captureId));
    const contexts = new Map(
      (S.teacherContexts?.entries ?? [])
        .filter((context) => captures.has(context.sourceId))
        .map((context) => [context.id, context]),
    );
    if (!contexts.size) return [];
    return S.taken
      .filter((row) => row.t === 'sentence' && contexts.has(row.sourceContextRef))
      .map((row) => contexts.get(row.sourceContextRef))
      .map((context) => ({ quote: context.quote, at: secondsOf(context) }));
  }

  const secondsOf = (context) => {
    try {
      const range = app.sources.selectListeningTranscriptRange(
        S.sourceInbox,
        context.sourceId,
        context,
      );
      return range ? { fromMs: range.startMs, toMs: range.endMs } : null;
    } catch {
      return null;
    }
  };

  // ------------------------------------------------------------------ writing

  const whyNot = (why) =>
    why === 'inbox-capacity'
      ? tx(
          '字幕の置き場所がいっぱいです。映画の一覧で、いらない字幕を消してください。',
          'There is no room for more subtitles. Take some out in the list of films.',
        )
      : tx(
          'この画面からは学習記録に書けません。',
          'This window can’t write to your learning record.',
        );

  /** One write at a time. Answers '' when it is in the record, else the reason in the store's own word. */
  function write(change) {
    const job = async () => {
      if (!app.recordWritable()) return 'read-only';
      await app.ensureSourceInboxModule();
      let why = '';
      const kept = await app.commitStorePatch((latest) => {
        try {
          const next = change(latest.sourceInbox, latest);
          return next === latest.sourceInbox ? {} : { sourceInbox: next };
        } catch (error) {
          why = error?.code || 'refused';
          throw app.declineWrite(why);
        }
      });
      return kept ? '' : why || 'not-written';
    };
    writing = writing.then(job, job).catch((error) => error?.code || 'not-written');
    return writing;
  }

  /** The film as a source of the record, entered once, with its name as soon as the player has said it. */
  function enter(raw, film) {
    const module = app.sources;
    let shelf = module.parseSourceInbox(raw);
    const there = library(shelf).films.find((one) => one.id === film.id);
    const sourceId = there?.sourceId ?? film.sourceId;
    if (!there)
      shelf = module.acceptSourceCapture(
        shelf,
        module.createSourceCapture({
          id: sourceId,
          capturedAt: new Date(clock()).toISOString(),
          title: film.title,
          url: film.address,
          text: '',
        }),
      );
    else if (film.title && !there.title && !app.sourceViewed?.(sourceId)) {
      const old = shelf.entries.find(({ id }) => id === sourceId);
      const named = module.createSourceCapture({
        id: old.id,
        capturedAt: old.capturedAt,
        title: film.title,
        url: old.encounterUrl,
        text: '',
      });
      shelf = module.parseSourceInbox({
        ...shelf,
        entries: shelf.entries.map((entry) => (entry === old ? named : entry)),
      });
    }
    const heard = module.selectListeningSource(shelf, sourceId);
    if (!heard || (film.maker && !heard.creator))
      shelf = module.registerListeningSource(shelf, {
        sourceId,
        kind: heard?.kind ?? 'video',
        creator: (film.maker || heard?.creator || '').slice(0, 500),
      });
    return { shelf, sourceId };
  }

  /** The same sources without these texts. */
  function without(raw, captureIds) {
    const shelf = app.sources.parseSourceInbox(raw);
    const gone = new Set(captureIds);
    if (!gone.size) return shelf;
    const next = { ...shelf };
    const stays = (row) => !gone.has(row.captureId);
    next.entries = shelf.entries.filter(({ id }) => !gone.has(id));
    next.transcripts = shelf.transcripts.filter(stays);
    if (shelf.intake) next.intake = shelf.intake.filter(stays);
    if (shelf.anchors) next.anchors = shelf.anchors.filter(({ sourceId }) => !gone.has(sourceId));
    return app.sources.parseSourceInbox(next);
  }

  /** The texts a card or an open word leads to. */
  const ledTo = (latest) =>
    new Set([...asking, ...(latest.teacherContexts?.entries ?? []).map(({ sourceId }) => sourceId)]);

  /** Puts a film's words into the record, as a new version beside the others. What was heard only in part goes when more of
   * it comes, unless a card or an open word leads there. */
  async function store(film, lines, name) {
    const at = new Date(clock()).toISOString();
    const texts = tools.storedText(lines, { name: `${name} · ${at.slice(0, 10)}` });
    const ids = texts.map(() => app.newId());
    const why = await write((raw, latest) => {
      const entered = enter(raw, film);
      let { shelf } = entered;
      film.sourceId = entered.sourceId;
      if (!name.startsWith(WORDS_FROM.own)) {
        const led = ledTo(latest);
        const before = library(shelf).byCapture.get(entered.sourceId)?.transcripts ?? [];
        shelf = without(
          shelf,
          before
            .filter((one) => byOf(one) === 'live' && !led.has(one.captureId))
            .map(({ captureId }) => captureId),
        );
      }
      texts.forEach((text, i) => {
        shelf = app.sources.addListeningTranscript(shelf, entered.sourceId, {
          id: ids[i],
          capturedAt: at,
          input: { origin: 'file', ...text },
        });
      });
      return shelf;
    });
    if (why) return why;
    const cues = ids.flatMap((captureId) => {
      const { document } = app.sources.selectListeningTranscript(S.sourceInbox, captureId);
      return document.cues.map((cue) => ({ captureId, start: cue.start, end: cue.end, document }));
    });
    if (cues.length === lines.length)
      cues.forEach(({ document, ...place }, i) => {
        if (document.body.slice(place.start, place.end) === lines[i].text)
          places.set(lines[i], place);
      });
    return '';
  }

  // ------------------------------------------------------------------ a word and its sentence

  const placeOf = (line) => places.get(line) ?? stand?.laid.get(lineKey(line)) ?? null;

  /** A word touched or a sentence kept before its text is stored: stored now, for this press. */
  async function laid(line) {
    if (placeOf(line)) return placeOf(line);
    if (!stand || !app.recordWritable()) return null;
    stand.nameCame(); // a press never waits for the film's name
    await stand.storing;
    if (!placeOf(line)) await storeWords(stand);
    return placeOf(line);
  }

  /** The whole line as the sentence, the word's own place as its index: what a card needs to lead back here. */
  async function sourceOf(line, index = 0) {
    const place = await laid(line);
    const capture = place && app.sources.selectSourceCapture(S.sourceInbox, place.captureId);
    const article = capture?.candidate.article;
    if (!article?.body) return null;
    asking.add(place.captureId);
    const teacher = await app.ensureTeacherContextModule();
    return teacher.createTeacherContext({
      sourceKind: 'personal-reading',
      sourceId: capture.id,
      sourceDigest: article.body.contentSha256,
      unit: 'utf16-code-unit',
      start: place.start,
      end: place.end,
      index: Math.min(place.start + index, place.end - 1),
      quote: article.body.text.slice(place.start, place.end),
      title: article.title,
      attribution: article.source.attribution,
      url: capture.encounterUrl,
      target: null,
    });
  }

  // ------------------------------------------------------------------ the words come

  const nameFor = (own) => (own.whole ? WORDS_FROM[own.by] : WORDS_FROM.live);

  /** Stores what stands in the room and isn't stored yet. */
  function storeWords(own) {
    if (!own.lines.length || own.stored === own.lines) return own.storing;
    const lines = own.lines;
    own.storing = (async () => {
      if (!own.film.title) await Promise.race([own.named, new Promise((go) => later(go, 4000))]);
      const why = await store(own.film, lines, own.name ?? nameFor(own));
      own.why = why;
      if (why) return why;
      own.stored = lines;
      own.storedAt = clock();
      own.laid = new Map(lines.map((line) => [lineKey(line), places.get(line)]));
      return '';
    })();
    return own.storing;
  }

  /** Words that came one by one: at most once a minute, whoever asks. */
  function storeLive(own) {
    if (own.whole || own.ear === null || own.stored === own.lines || !own.lines.length) return;
    const wait = own.storedAt + PARTIAL_EVERY - clock();
    if (wait <= 0) void storeWords(own);
    else own.liveLater ??= later(() => {
      own.liveLater = null;
      if (own.epoch === app.recordEpoch) void storeWords(own);
    }, wait);
  }

  function show(own, lines, by, whole) {
    Object.assign(own, { lines, by, whole, worth: whole ? WORDS_WORTH[by] : WORDS_WORTH.live });
    own.room.lines(lines, { by, whole });
    // The sentence the film opens with has its readings before it is drawn.
    if (whole)
      has.readings().then(
        ({ readingsOver, readingsSoon }) => {
          own.over = readingsOver;
          readingsSoon(lines, own.ms);
        },
        () => {},
      );
  }

  function listen(own) {
    const mine = () => stand === own;
    own.helper = (has.helper ?? tools.createHelper)({
      film: own.film.id,
      frame: () => own.room.frame(),
      onHere: ({ can }) => {
        if (!mine()) return;
        own.can = can;
        if (own.lines.length) return;
        if (can.includes('lines') || can.includes('now')) own.room.words('coming');
        else own.room.words('none');
      },
      onLines: ({ captions, by, why }) => {
        if (!mine() || (own.whole && own.worth >= WORDS_WORTH[by === 'maker' ? 'maker' : 'youtube'])) return;
        const lines = captions.length ? tools.joinCaptions(captions) : [];
        if (lines.length) {
          own.ear = null;
          own.name = null;
          show(own, lines, by === 'maker' ? 'maker' : 'youtube', true);
          void storeWords(own);
        } else if (!own.lines.length) {
          own.room.words(why === 'live' || why === 'calm' ? 'live' : 'none');
        }
      },
      onNow: (now) => {
        if (!mine() || own.whole) return;
        own.ear ??= createEar(own.lines);
        if (!own.ear.hear(now)) return;
        const lines = tools.joinCaptions(own.ear.captions);
        if (lines.length) show(own, lines, 'youtube', false);
      },
    });
    own.helper.want({ words: !own.whole });
    if (own.lines.length) return;
    own.room.words('coming');
    own.quiet = later(() => {
      if (mine() && !own.can.length && !own.lines.length) own.room.words('none');
    }, HELPER_WAIT);
  }

  /** The words that stood there before the learner's own, which leave the record again. */
  async function takeBack(own, before) {
    const ids = own.lines.map((line) => places.get(line)?.captureId).filter(Boolean);
    for (const part of ['lines', 'by', 'whole', 'worth', 'ear', 'name', 'stored', 'storedAt', 'laid'])
      own[part] = before[part];
    if (!own.whole) own.helper?.want({ words: true });
    const why = await write((raw, latest) => {
      const led = ledTo(latest);
      return without(
        raw,
        ids.filter((id) => !led.has(id)),
      );
    });
    return !why;
  }

  // ------------------------------------------------------------------ the room

  const refused = (why) => ({ ok: false, undo: null, why });
  const onPhone = () => page.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches === true;

  const keeperOf = (own, create) =>
    (own.keeper ??= create({
      app,
      film: own.film,
      helper: own.helper,
      shift: () => marks.of(own.film.id).shift,
      scene: sceneLong,
      source: sourceOf,
    }));

  function hostFor(own) {
    const mine = () => stand === own;
    return Object.freeze({
      say: tx,
      english: app.bi,
      words(container, line) {
        const draw = app.appendJapaneseLookup;
        const source = (index) => sourceOf(line, index);
        const drawn = own.over
          ? own.over(container, line, own.lines, { draw, source })
          : draw(container, line.text, { source });
        if (!own.over)
          has.readings().then(
            ({ readingsOver }) => {
              own.over = readingsOver;
              readingsOver(container, line, own.lines, { draw, source, late: true });
            },
            () => {}, // without them the sentence stands as the app cuts it
          );
        own.stands = { container, text: line.kind === 'sound' ? '' : line.text };
        markNew(own);
        return drawn;
      },
      async keep(line, { word = null, lines = own.lines } = {}) {
        if (!app.recordWritable()) return refused(whyNot('read-only'));
        const create = await has.keeper();
        if (!create)
          return refused(
            tx('この版ではまだ文を残せません。', 'Sentences can’t be kept yet in this version.'),
          );
        const source = await sourceOf(line);
        if (!source) return refused(whyNot(own.why));
        own.sceneOf ??= await has.scene();
        return keeperOf(own, create).keep(line, { word, lines });
      },
      /** the sentences that go onto its card, as the card itself takes them */
      around: (line, lines = own.lines) => own.sceneOf?.(lines, line, sceneLong()).lines ?? [],
      /** a sentence kept on an earlier visit */
      async takeBack(line) {
        const create = await has.keeper();
        return (create && (await keeperOf(own, create).takeBack?.(line))) || refused('');
      },
      kept(line) {
        if (own.keeper?.kept) return own.keeper.kept(line);
        return keptIn(filmById(own.film.id) ?? own.film).some(
          ({ quote, at }) =>
            quote === line.text && at && at.fromMs < line.toMs && line.fromMs < at.toMs,
        );
      },
      async share(lines) {
        if (!own.whole) return null;
        const count = await has.known();
        return count ? count(lines) : null;
      },
      phone: onPhone,
      async take({ name = '', text = '' } = {}) {
        const { lines, why } = tools.readSubtitles(String(text));
        if (!lines.length)
          return {
            ok: false,
            lines: [],
            code: why,
            why: tx(
              '時刻のついた字幕として読めませんでした。.srt か .vtt の中身を使ってください。',
              'This couldn’t be read as subtitles with times. Use the text of an .srt or .vtt file.',
            ),
          };
        if (!mine()) return { ok: false, lines: [], code: 'closed', why: '' };
        const before = { ...own };
        own.ear = null;
        own.nameCame();
        own.name = `${WORDS_FROM.own}${name ? ` · ${String(name).slice(0, 80)}` : ''}`;
        show(own, lines, 'own', true);
        const code = await storeWords(own);
        const undo = async () => own.lines === lines && takeBack(own, before);
        return { ok: true, lines, code, why: code ? whyNot(code) : '', undo };
      },
      place(ms, { leaving = false } = {}) {
        if (!Number.isFinite(ms) || ms < 0) return;
        own.ms = ms;
        own.ran = true;
        void keepPlace(own, leaving);
        storeLive(own);
      },
      shift: () => marks.of(own.film.id).shift,
      setShift: (ms) => marks.set(own.film.id, { shift: Math.round(ms) }),
      light: isLight,
      setLight(on) {
        choose(LIGHT, on ? 'on' : 'off');
        alight(own);
      },
      marks: isMarked,
      setMarks(on) {
        choose(MARKS, on ? 'on' : 'off');
        markNew(own);
      },
      scene: sceneLong,
      setScene(seconds) {
        choose(FILM_SCENE, String(seconds));
        own.keeper?.scene?.(sceneLong()); // the card just made takes it too
      },
      beforeSound: () => app.quiet(),
      outside: (ms) => outside(own.film, ms),
      leave: () => app.back(),
      about({ title = '', maker = '', lengthMs = 0 } = {}) {
        if (lengthMs > 0) lengths.set(own.film.id, Math.round(lengthMs / 1000));
        own.film.title ||= String(title).replace(/\s+/gu, ' ').trim().slice(0, 300);
        own.film.maker ||= String(maker).trim().slice(0, 300);
        // A guest can show the name from the player without claiming a saved place.
        const guest = guests.get(own.film.sourceId);
        if (guest && own.epoch === app.recordEpoch) {
          guest.title = own.film.title;
          guest.maker = own.film.maker;
        }
        own.nameCame();
        void enterNow(own);
      },
    });
  }

  /** The words he doesn't know yet, in the sentence that stands there. They are found a moment later, and never in its way. */
  function markNew(own) {
    const { container, text } = own.stands ?? {};
    if (!text || !isMarked()) return;
    has.marks().then((mark) => mark?.(container, text)).catch(() => {}); // without them it stands as it is
  }

  function outside(film, ms = 0) {
    page.open(
      `https://www.youtube.com/watch?v=${film.id}&t=${Math.floor(ms / 1000)}s`,
      '_blank',
      'noopener,noreferrer',
    );
  }

  /** The film and its name into the record, if something of it isn't there. */
  async function enterNow(own) {
    const there = library().films.find(({ id }) => id === own.film.id);
    if (
      there?.registered &&
      (there.title || !own.film.title || app.sourceViewed?.(there.sourceId)) &&
      (there.maker || !own.film.maker)
    )
      return;
    await write((raw) => {
      const { shelf, sourceId } = enter(raw, own.film);
      own.film.sourceId = sourceId;
      return shelf;
    });
  }

  /** The second where he stopped. With very many films one write costs more, so they come further apart. */
  async function keepPlace(own, leaving) {
    // Opened and not played, the film stands where it stood before: a second in a link is no place he stopped at.
    const seconds = own.ran ? Math.floor(own.ms / 1000) : own.film.seconds;
    if (seconds === null) return;
    const now = clock();
    if (!leaving && now - own.placedAt < Math.max(PLACE_EVERY, 200 * own.cost)) return;
    if (own.epoch !== app.recordEpoch || own.pendingPlace?.seconds === seconds) return;
    const newest = library().films[0];
    if (!own.pendingPlace && newest?.id === own.film.id && newest.seconds === seconds) return;
    own.placedAt = now;
    // Repeated reports on the way out share one write. Only the record can
    // supply a resume time, including while this write is still pending.
    const request = { seconds };
    own.pendingPlace = request;
    const why = await write((raw) => {
      if (own.epoch !== app.recordEpoch) return raw;
      const from = clock();
      const { shelf, sourceId } = enter(raw, own.film);
      own.film.sourceId = sourceId;
      const before = app.sources.selectListeningSource(shelf, sourceId).position;
      const next = app.sources.confirmListeningPosition(shelf, {
        sourceId,
        seconds: Math.min(seconds, 604_800),
        revision: app.newId(),
        confirmedAt: new Date(from).toISOString(),
        expectedRevision: before?.revision ?? null,
      });
      own.cost = clock() - from;
      return next;
    });
    if (own.pendingPlace !== request || own.epoch !== app.recordEpoch) return;
    own.pendingPlace = null;
    placeFailure = why ? { epoch: own.epoch, why } : null;
    if (S.view !== 'films') return;
    const field = doc.getElementById('films-link');
    if (!field?.isConnected) return;
    typed = { text: field.value, here: doc.activeElement === field };
    app.render();
  }

  /** The line a card or a word leads back to, in the words that stand here now. */
  function lineFor(context, lines) {
    const at = context && secondsOf(context);
    if (!at) return null;
    const shared = (line) => Math.min(line.toMs, at.toMs) - Math.max(line.fromMs, at.fromMs);
    const best = lines.reduce((a, b) => (shared(b) > (a ? shared(a) : 0) ? b : a), null);
    return best ? { fromMs: best.fromMs, toMs: best.toMs } : at;
  }

  /** What the record holds of this film now, and its words. */
  function layWords(own) {
    Object.assign(own.film, filmById(own.film.id));
    own.words = wordsOf(own.film);
    if (!own.words) return [];
    const lines = sentencesOf(own.words);
    const { by, whole, worth } = own.words;
    Object.assign(own, { lines, stored: lines, by, whole, worth });
    return lines;
  }

  async function open(film, context) {
    const own = {
      film: { ...film },
      epoch: app.recordEpoch,
      context,
      english: app.bi(),
      home: app.lastView === 'source-inbox' ? 'source-inbox' : 'films',
      lines: [],
      stored: null,
      by: null,
      whole: false,
      worth: -1,
      why: '',
      name: null,
      ear: null,
      can: [],
      laid: new Map(),
      storing: Promise.resolve(''),
      storedAt: -PARTIAL_EVERY,
      placedAt: clock(),
      pendingPlace: null,
      cost: 0,
      ms: (film.seconds ?? 0) * 1000,
      ran: false,
      shown: true,
      slip: false,
      high: 0,
      room: null,
    };
    own.named = new Promise((done) => (own.nameCame = done));
    stand = own;
    marks.set(film.id, { out: false });
    watch(own);
    const [create] = await Promise.all([
      Promise.resolve()
        .then(has.room)
        .catch(() => null),
      app.ensureSourceInboxModule().catch(() => null),
    ]);
    if (stand !== own) return;
    if (!create) {
      own.trouble = true;
      app.render();
      return;
    }
    const stored = layWords(own);
    const words = own.words;
    // His own captions of before are captions, not sentences: joined once, and laid beside them.
    if (words && !words.made && own.whole) {
      const captions = stored.map(({ fromMs, toMs, text }) => ({ fromMs, toMs, text }));
      const joined = tools.joinCaptions(captions);
      if (joined.length && joined.length !== stored.length) {
        own.lines = joined;
        own.name = `${WORDS_FROM.own} · ${words.transcripts[0].document.input.name}`.slice(0, 120);
      }
    }
    const at = lineFor(context, own.lines);
    const wanted = asked?.id === film.id ? asked.ms : null;
    asked = null;
    const before = own.film.seconds ? own.film.seconds * 1000 : own.film.linkMs;
    own.ms = at?.fromMs ?? wanted ?? before ?? 0;
    const host = hostFor(own);
    own.room = create(host, {
      makePlayer(given) {
        const player = tools.createFilmPlayer(given);
        void player.ready.then((about) => about && host.about(about));
        return player;
      },
    });
    own.stage = el('div');
    own.stage.id = 'film-stage';
    own.stage.filmFoot = () => own.room.frame?.()?.getBoundingClientRect?.().bottom ?? 0;
    style();
    own.stage.append(own.room.el);
    doc.body.append(own.stage);
    own.seeStage();
    own.room.open({
      film: {
        id: own.film.id,
        sourceId: own.film.sourceId,
        captureId: words?.transcripts[0].captureId ?? null,
        title: own.film.title,
        creator: own.film.maker,
        address: own.film.address,
      },
      lines: own.lines,
      startMs: own.ms,
      at,
      left: !at && wanted === null && own.film.seconds > 0,
    });
    listen(own);
    settle();
    void enterNow(own);
    if (own.lines !== stored) void storeWords(own);
  }

  /** Nothing of the film is left but its second and what was heard of it. */
  function close() {
    const own = stand;
    if (!own) return;
    if (own.room) {
      own.nameCame();
      if (own.epoch === app.recordEpoch) {
        void keepPlace(own, true);
        storeLive(own);
      }
      own.room.close();
      own.helper?.close();
    }
    own.quiet?.();
    stand = null;
    own.shown = false;
    for (const stop of own.watching) stop();
    uncover(own);
    alight(own);
    carry(own);
    own.stage?.remove();
  }

  // ------------------------------------------------------------------ beside the page

  const covered = () => !!(S.stack?.length || S.strokes);
  const OVER = ['mini', 'seal-strip', 'vocabulary-list-popover', 'save-place-panel'];

  /** The quick look over the film stands in the room's light, and in the app's own again when the room goes. */
  function alight(own) {
    const look = doc.getElementById('mini');
    if (!look) return;
    if (own.shown) look.dataset.filmLight = isLight() ? 'on' : 'off';
    else delete look.dataset.filmLight;
  }

  /** The app's own two tools: in the room while it is here, back in their corner when it goes. */
  function carry(own) {
    const html = doc.documentElement;
    const here = own.shown ? APP_TOOLS.filter(({ real }) => doc.querySelector(real)) : [];
    const names = here.map(({ id }) => id).join(' ');
    if (names === (html.dataset.filmOpen ?? '')) return;
    if (!names) {
      delete html.dataset.filmOpen;
      return;
    }
    own.room.tools?.(
      here.map(({ real, ...tool }) => ({ ...tool, press: () => doc.querySelector(real)?.click() })),
    );
    html.dataset.filmOpen = names;
  }

  /** What of the app lies over the room is told to it, and is kept off the film. */
  function around(own) {
    if (stand !== own || !own.room) return;
    alight(own);
    carry(own);
    const over = OVER.map((id) => doc.getElementById(id)).filter(Boolean);
    const open = covered() || over.length > 0 || !!own.stage.querySelector('[data-ladder-rung]');
    // A word's reading and its meaning stand under it in the sentence; only the box asks for room.
    const look = own.shown && over.find(({ id }) => id === 'mini');
    const high = (look && look.getBoundingClientRect().height) || 0;
    // A press that closes a quick look acts first; then the room hears that it is closed.
    if ((open !== own.slip && (open || !own.pressed)) || (open && high !== own.high)) {
      Object.assign(own, { slip: open, high });
      own.room.slip(open, high);
    }
    const frame = own.shown && own.room.frame?.();
    const film = frame?.getBoundingClientRect?.();
    if (!film?.width) return;
    const view = { width: page.innerWidth, height: page.innerHeight };
    for (const node of [...over, ...doc.querySelectorAll('.store-warning-live, .reader-toast')]) {
      const box = node.getBoundingClientRect();
      const to = (node.id === 'mini' && seatIn(box, own.room.free?.())) || clearOf(box, film, view);
      if (!to) continue;
      // What the app places itself it may place again; what its style sheet places needs the stronger word.
      const placed = OVER.includes(node.id);
      for (const [name, value] of [
        ['left', `${to.left}px`],
        ['top', `${to.top}px`],
        ['right', 'auto'],
        ['bottom', 'auto'],
        ['transform', 'none'],
      ])
        node.style.setProperty(name, value, placed ? '' : 'important');
      if (!placed) own.moved.add(node);
    }
  }

  /** The page under the room is out of reach while the room stands over it. */
  function cover(own) {
    for (const child of doc.getElementById('app')?.children ?? []) {
      if (child.inert) continue;
      child.inert = true;
      own.under.add(child);
    }
  }
  function uncover(own) {
    for (const child of own.under) child.inert = false;
    own.under.clear();
    for (const node of own.moved)
      for (const name of ['left', 'top', 'right', 'bottom', 'transform'])
        node.style.removeProperty(name);
    own.moved.clear();
  }

  function watch(own) {
    Object.assign(own, { watching: [], under: new Set(), moved: new Set(), pressed: false });
    const look = () => around(own);
    const see = (target, options, then) => {
      if (!target || typeof page.MutationObserver !== 'function') return;
      const observer = new page.MutationObserver(then);
      observer.observe(target, options);
      own.watching.push(() => observer.disconnect());
    };
    const hear = (target, type, then) => {
      target.addEventListener?.(type, then, true);
      own.watching.push(() => target.removeEventListener?.(type, then, true));
    };
    see(doc.getElementById('app'), { childList: true }, settle);
    see(doc.body, { childList: true }, look);
    own.seeStage = () =>
      see(own.stage, { childList: true, subtree: true }, (rows) => {
        const ours = ({ addedNodes, removedNodes }) =>
          [...addedNodes, ...removedNodes].some(({ id }) => OVER.includes(id));
        if (rows.some(ours)) look();
      });
    see(
      doc.body,
      { subtree: true, attributes: true, attributeFilter: ['data-ladder-rung', 'style'] },
      (rows) => {
        const ours = ({ target, attributeName }) =>
          attributeName !== 'style' || OVER.includes(target.id) || own.moved.has(target);
        if (rows.some(ours)) look();
      },
    );
    hear(page, 'resize', look);
    hear(page, 'pointerdown', () => (own.pressed = true));
    for (const type of ['pointerup', 'pointercancel'])
      hear(page, type, () =>
        later(() => {
          own.pressed = false;
          look();
        }, 0),
      );
    hear(page, 'pagehide', () => {
      if (!own.room) return;
      own.nameCame();
      void keepPlace(own, true);
      storeLive(own);
    });
  }

  /** One decision, after every change of the page: is the film's room here, covered, or gone? */
  function settle() {
    if (stand && stand.epoch !== app.recordEpoch) close();
    const film = S.view === 'source-reader' ? filmFor(S.sourceCaptureId) : null;
    if (!film) {
      hide();
      return;
    }
    const context = S.sourceContextReturn ?? null;
    if (stand && (stand.film.id !== film.id || (context && stand.context !== context))) close();
    if (!stand) {
      void open(film, context);
      return;
    }
    if (!stand.room) return;
    if (covered()) {
      hide();
      return;
    }
    if (stand.english !== app.bi()) {
      // The room says its own names again each time it is shown.
      stand.english = app.bi();
      hide();
    }
    if (!stand.shown) {
      stand.shown = true;
      stand.room.show();
    }
    cover(stand);
    around(stand);
    // The keys belong to the room, unless they already stand somewhere outside the covered page.
    const keys = doc.activeElement;
    if (!keys || keys === doc.body || doc.getElementById('app')?.contains(keys))
      stand.room.el.focus?.({ preventScroll: true });
  }

  function hide() {
    const own = stand;
    if (!own?.shown) return;
    own.shown = false;
    own.room.hide();
    uncover(own);
    around(own);
    void keepPlace(own, true);
    storeLive(own);
  }

  /** The view under the room holds the film's name for the ear, and a way on if the room isn't there. */
  function view(main) {
    const film = filmFor(S.sourceCaptureId);
    if (!film) return false;
    const failed = stand?.trouble && stand.film.id === film.id;
    const look = failed ? 'view-title' : 'visually-hidden';
    const name = el('h1', look, film.title || tx('映画', 'Film'));
    name.id = 'source-reader-title';
    main.append(name);
    if (!failed) {
      if (stand?.film.id !== film.id || !stand.room) {
        // From the night of the shelf into the night of the room, with no white page between them.
        style();
        const soon = el('p', 'loading films-coming', tx('読み込み中…', 'loading…'));
        soon.dataset.filmLight = isLight() ? 'on' : 'off';
        main.append(soon);
      }
      settle();
      return true;
    }
    main.append(
      el(
        'p',
        'intro',
        tx('映画の画面を開けませんでした。', 'The film’s screen could not be opened.'),
      ),
    );
    const act = (id, text, run) => {
      const button = el('button', 'chip', text);
      button.type = 'button';
      button.id = id;
      button.addEventListener('click', run);
      main.append(button);
    };
    act('film-again', tx('もう一度開く', 'Try again'), () => {
      close();
      app.render();
    });
    act('film-outside', tx('YouTube で見る', 'Watch on YouTube'), () =>
      outside(film, (film.seconds ?? 0) * 1000),
    );
    act('source-reader-back', tx('← 映画の一覧へ', '← All films'), () => app.back());
    return true;
  }

  /** The way out of a film: to the card or page that led here, else to the list it was opened from. */
  function leave() {
    const home = stand?.home ?? 'films';
    close();
    if (app.resumeLearningSource()) return true;
    S.view = home;
    app.render();
    page.scrollTo(0, 0);
    return true;
  }

  // ------------------------------------------------------------------ the list of films

  /** Opens what he pasted or chose. The film stands there at once; the record hears of it meanwhile. */
  function start(found) {
    let film = filmById(found.id);
    if (!film) {
      film = {
        id: found.id,
        sourceId: app.newId(),
        address: filmAddress(found),
        short: found.short,
        linkMs: found.startMs,
        title: '',
        maker: '',
        seconds: null,
        opened: new Date(clock()).toISOString(),
        transcripts: [],
        excerpts: [],
      };
      guests.set(film.sourceId, film);
    }
    asked = found.startMs ? { id: film.id, ms: found.startMs } : null;
    if (asked) close();
    return app.openSourceReading(film.sourceId);
  }

  const clockTime = (seconds) => {
    const two = (n) => String(n).padStart(2, '0');
    const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
    return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
  };
  const nameOf = (film) => film.title || film.address.replace(/^https?:\/\/(?:www\.)?/u, '');
  const isSpeech = ({ kind }) => kind === 'speech';
  /** How long the film is: as the player said it, else as far as its words go; 0 when nobody knows. */
  const secondsLong = (film) =>
    lengths.get(film.id) ||
    Math.ceil((film.transcripts.at(-1)?.document.cues.at(-1)?.endMs ?? 0) / 1000);

  /** The sentence he heard last in a film. */
  function stoppedAt(film, lines) {
    if (!film.seconds) return null;
    const ms = film.seconds * 1000 - marks.of(film.id).shift;
    return lines.findLast((line) => isSpeech(line) && line.fromMs <= ms) ?? lines.find(isSpeech) ?? null;
  }

  /** YouTube's own picture of a film, loaded as the page shows it and never kept. Without one the screen stays night. */
  function picture(film, size, { loading = 'lazy', then = () => {} } = {}) {
    const image = el('img', 'films-picture');
    image.addEventListener('error', () => image.remove());
    image.addEventListener('load', () => {
      // For a size it doesn't have, YouTube sends a small grey one.
      if (image.naturalWidth === 120) image.remove();
      else then(image);
    });
    for (const [name, value] of Object.entries({
      alt: '',
      loading,
      decoding: 'async',
      draggable: 'false',
      referrerpolicy: 'no-referrer',
      src: `https://i.ytimg.com/vi/${film.id}/${size}.jpg`,
    }))
      image.setAttribute(name, value);
    return image;
  }
  /** Over the whole screen the usual picture is soft: where there is a sharp one, it comes after it. */
  function largePicture(film) {
    const then = (soft) =>
      void picture(film, 'maxresdefault', {
        loading: 'eager',
        then: (sharp) => soft.isConnected && soft.replaceWith(sharp),
      });
    return picture(film, 'hqdefault', { then });
  }

  const heard = (text) => el('span', 'visually-hidden', text);

  function opener(film, look) {
    const open = el('button', look);
    open.type = 'button';
    open.id = `film-${film.id}`;
    open.addEventListener('click', () => start({ id: film.id, startMs: 0 }));
    return open;
  }

  /** The way out of the list, and back into it: the record keeps the film, its words and its cards. */
  function wayOut(film, item) {
    const title = nameOf(film);
    const out = el('button', 'films-out');
    out.type = 'button';
    out.innerHTML = shelfSign('out');
    out.title = tx('一覧から外す', 'Take out of the list');
    out.setAttribute('aria-label', tx(`「${title}」を一覧から外す`, `Take “${title}” out of the list`));
    out.addEventListener('click', () => {
      marks.set(film.id, { out: true });
      const gone = el(item.tagName.toLowerCase(), `${item.className} films-gone`);
      Object.assign(gone.dataset, item.dataset);
      gone.append(el('span', '', tx(`「${title}」を外しました。`, `“${title}” is out of the list.`)));
      const back = el('button', 'films-text', tx('元に戻す', 'Take back'));
      back.type = 'button';
      back.addEventListener('click', () => {
        marks.set(film.id, { out: false });
        gone.parentNode?.replaceChild(item, gone);
        out.focus();
      });
      gone.append(back);
      item.parentNode?.replaceChild(gone, item);
      back.focus();
    });
    return out;
  }

  /** The film he was last in, on the screen: its picture, and at its foot the sentence where he stopped. */
  function lastFilm(film) {
    const words = wordsOf(film);
    const lines = words ? sentencesOf(words) : [];
    const screen = el('div', 'films-screen');
    screen.dataset.filmLight = 'off';
    const open = opener(film, 'films-open films-last');
    const text = el('span', 'films-words');
    const stopped = stoppedAt(film, lines);
    const title = nameOf(film);
    if (stopped) {
      const said = el('span', 'films-said', stopped.text);
      said.lang = 'ja';
      text.append(said);
    } else text.append(el('span', 'films-said', title));
    const about = el('span', 'films-about');
    const second = el('span', 'films-second');
    second.innerHTML = shelfSign('play');
    if (film.seconds) second.append(clockTime(film.seconds));
    about.append(second);
    if (stopped) about.append(el('span', 'films-title', title));
    if (film.maker) about.append(el('span', 'films-maker', film.maker));
    text.append(about);
    open.setAttribute(
      'aria-label',
      film.seconds
        ? tx(
            `「${title}」を ${clockTime(film.seconds)} から続ける`,
            `Go on with “${title}” at ${clockTime(film.seconds)}`,
          )
        : tx(`「${title}」をひらく`, `Open “${title}”`),
    );
    open.append(largePicture(film), text);
    screen.append(open, wayOut(film, screen));
    return { screen, line: fineLine(film, lines) };
  }

  /** Under the screen the fine line of the room: each sentence a stroke on it, each kept one red. */
  function fineLine(film, lines) {
    const line = el('div', 'films-line');
    line.setAttribute('aria-hidden', 'true');
    void has.strokes().then((strokesOf) => {
      if (!line.isConnected) return;
      const width = Math.round(line.getBoundingClientRect?.().width || 1280);
      const long = Math.max(1, secondsLong(film) * 1000);
      const { shift } = marks.of(film.id);
      const strokes = strokesOf(lines, long, width, { shift });
      const at = Math.round(Math.min(1, ((film.seconds ?? 0) * 1000) / long) * width);
      const kept = keptIn(film);
      const isKept = (one) =>
        kept.some(
          ({ quote, at: there }) =>
            quote === one.text && there && there.fromMs < one.toMs && one.fromMs < there.toMs,
        );
      const box = ([from, to], half) => `M${from} ${14 - half}H${to}V${14 + half}H${from}z`;
      const drawn = (those, half, least = 1) =>
        lines
          .map((one, k) =>
            strokes[k] && those(one, strokes[k])
              ? box([strokes[k][0], Math.max(strokes[k][1], strokes[k][0] + least)], half)
              : '',
          )
          .join('');
      const all = lines.length ? drawn(() => true, 1.5) : box([0, width], 1.5);
      const gone = lines.length ? drawn((_, [from]) => from < at, 1.5) : box([0, at], 1.5);
      const now = film.seconds ? box([at - 1, at + 1], 6.5) : '';
      line.innerHTML = `<svg viewBox="0 0 ${width} 28" preserveAspectRatio="none"><path class="films-all" d="${all}"/><path class="films-gone-by" d="${gone}${now}"/><path class="films-red" d="${drawn(isKept, 4.5, 3)}"/></svg>`;
    }, () => {});
    return line;
  }

  function row(film) {
    const item = el('li', 'films-row');
    const open = opener(film, 'films-open');
    const still = el('span', 'films-still');
    const plate = el('span', 'films-plate');
    plate.append(picture(film, 'mqdefault'));
    still.append(plate);
    const long = secondsLong(film);
    if (film.seconds && long) {
      const far = el('span', 'films-far');
      const gone = el('span');
      gone.style.width = `${Math.min(100, Math.round((film.seconds / long) * 100))}%`;
      far.append(gone);
      still.append(far);
    }
    const about = el('span', 'films-about');
    about.append(el('span', 'films-title', nameOf(film)));
    if (film.maker) about.append(el('span', 'films-maker', film.maker));
    if (film.seconds) about.append(heard(clockTime(film.seconds)));
    const kept = keptIn(film).length;
    if (kept) {
      const red = el('span', 'films-kept');
      red.innerHTML = shelfSign('keep');
      red.append(String(kept), heard(tx('残した文', kept === 1 ? 'sentence kept' : 'sentences kept')));
      about.append(red);
    }
    open.append(still, about);
    item.append(open, wayOut(film, item));
    for (const excerpt of film.excerpts) {
      const old = el(
        'button',
        'films-text',
        tx(
          `自分の抜粋 ${clockTime(excerpt.startSeconds)}`,
          `Your excerpt at ${clockTime(excerpt.startSeconds)}`,
        ),
      );
      old.type = 'button';
      old.addEventListener('click', () => app.openSourceReading(excerpt.captureId));
      item.append(old);
    }
    return item;
  }

  function takeOutWords(main) {
    const texts = library().films.flatMap((film) =>
      film.transcripts.filter((one) => ['maker', 'youtube', 'live'].includes(byOf(one))),
    );
    if (!texts.length) return;
    const foot = el('p', 'films-foot');
    const clear = el(
      'button',
      'films-text',
      tx('YouTube から来た字幕をすべて消す', 'Take out all subtitles that came from YouTube'),
    );
    clear.type = 'button';
    clear.id = 'films-clear';
    clear.disabled = !app.recordWritable();
    clear.addEventListener('click', async () => {
      clear.disabled = true;
      const kept = library().films.reduce((sum, film) => sum + keptIn(film).length, 0);
      const why = await write((raw) =>
        without(
          raw,
          library(raw)
            .films.flatMap((film) => film.transcripts)
            .filter((one) => ['maker', 'youtube', 'live'].includes(byOf(one)))
            .map(({ captureId }) => captureId),
        ),
      );
      if (!why) close();
      if (!foot.isConnected) return;
      foot.replaceChildren(
        why
          ? whyNot(why)
          : kept
            ? tx(
                `字幕を消しました。カードに残した ${kept} 文は、そのままあります。`,
                `The subtitles are gone. The ${kept === 1 ? 'sentence' : `${kept} sentences`} on your cards stay.`,
              )
            : tx('字幕を消しました。映画はそのままあります。', 'The subtitles are gone. The films stay.'),
      );
    });
    foot.append(clear);
    foot.setAttribute('role', 'status');
    main.append(foot);
  }

  /** The one thing to do on a first visit: paste a link. */
  function linkForm() {
    const form = el('form', 'films-form');
    const label = el('label', 'visually-hidden', tx('YouTube のリンク', 'YouTube link'));
    const field = el('input', 'films-field');
    field.id = 'films-link';
    label.htmlFor = field.id;
    label.setAttribute('for', field.id);
    field.type = 'text';
    for (const [name, value] of Object.entries({
      inputmode: 'url',
      enterkeyhint: 'go',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
      placeholder: tx('YouTube のリンクを貼る', 'Paste a YouTube link'),
    }))
      field.setAttribute(name, value);
    const go = el('button', 'films-go', tx('開く', 'Open'));
    go.type = 'submit';
    go.hidden = true;
    const status = el('p', 'films-say');
    status.id = 'films-say';
    status.setAttribute('role', 'status');
    const take = async (text) => {
      await ready();
      if (!tools) {
        status.textContent = tx(
          '映画の部品を読み込めませんでした。もう一度「開く」を押してください。',
          'The film screen couldn’t be loaded. Press Open again.',
        );
        return false;
      }
      const found = filmIn(text, tools.filmOf);
      if (found) return start(found);
      status.textContent = text.trim()
        ? tx(
            'これは動画のリンクではないようです。ここで開けるのは YouTube の動画、ショート、ライブです。',
            'This isn’t a link to a film. YouTube videos, Shorts and live films open here.',
          )
        : '';
      return false;
    };
    // A link opens as it is pasted, wherever on the shelf he is; anything else is pasted as usual.
    const paste = (event) => {
      if (!field.isConnected) return pasting();
      const here = event.target === field;
      if (!here && /^(?:INPUT|TEXTAREA)$/u.test(event.target?.tagName ?? '')) return;
      const text = event.clipboardData?.getData('text/plain') ?? '';
      if (!tools || !filmIn(text, tools.filmOf)) return;
      event.preventDefault();
      void take(text);
    };
    pasting?.();
    page.addEventListener?.('paste', paste);
    pasting = () => page.removeEventListener?.('paste', paste);
    field.addEventListener('input', () => (go.hidden = !field.value.trim()));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void take(field.value);
    });
    form.append(label, field, go, status);
    return { form, field, go };
  }

  /** The shelf is the screen before a film starts: the film he was last in, or the place for the first link. */
  function shelf(main) {
    style();
    if (!S.sourceInbox) void ready();
    const light = isLight() ? 'on' : 'off';
    doc.documentElement.dataset.filmsLight = light; // the bars above and below go with it
    const room = el('div', 'films');
    room.dataset.filmLight = light;
    main.append(room);
    room.append(el('h1', 'visually-hidden', tx('映画', 'Films')));
    const { form, field, go } = linkForm();
    if (typed?.text) {
      field.value = typed.text;
      go.hidden = !typed.text.trim();
    }
    const hereBefore = typed?.here;
    typed = null;

    const coming = !!S.sourceInbox && (!app.sources || !tools);
    const stored = library().films;
    const films = [
      ...[...guests.values()].filter(({ id }) => !stored.some((film) => film.id === id)),
      ...stored,
    ]
      .filter(({ id }) => !marks.of(id).out)
      .sort((a, b) => b.opened.localeCompare(a.opened));
    const note = el('p', 'films-note');
    const state = coming ? 'coming' : ['none', 'one'][films.length] ?? 'several';
    room.dataset.state = state;

    if (state === 'none' || state === 'coming') {
      const screen = el('div', 'films-screen');
      screen.dataset.filmLight = 'off';
      room.append(screen);
      if (state === 'none') screen.append(form);
      else room.append(el('div', 'films-line'), form);
    } else {
      const { screen, line } = lastFilm(films[0]);
      room.append(screen, line, form);
    }
    const side = el('div', 'films-side');
    room.append(side);
    const unread = () => {
      note.textContent = tx(
        '前に開いた映画の一覧は今は出せません。リンクからは開けます。',
        'The films you opened before can’t be listed now. A link still opens one.',
      );
    };
    if (coming) {
      side.append(note);
      Promise.all([app.ensureSourceInboxModule(), ready()]).then(() => {
        if (!tools) unread();
        else if (note.isConnected) {
          typed = { text: field.value, here: doc.activeElement === field };
          app.render();
        }
      }, unread);
    } else if (S.sourceInbox && !inbox()) {
      note.textContent = tx(
        'この端末の映画の一覧が読めません。リンクからは開けます。',
        'The list of your films can’t be read here. A link still opens one.',
      );
      side.append(note);
    }
    if (placeFailure && placeFailure.epoch === app.recordEpoch) {
      const warning = el('p', 'films-note', whyNot(placeFailure.why));
      warning.setAttribute('role', 'status');
      side.append(warning);
    }
    if (films.length > 1) {
      const list = el('ol', 'films-list');
      list.append(...films.slice(1).map(row));
      side.append(list);
    }
    takeOutWords(side);
    // On a Mac the first link can be pasted at once; on a phone the keys would come up over the screen.
    if (hereBefore || (state === 'none' && !onPhone()))
      later(() => field.isConnected && field.focus({ preventScroll: true }), 0);
  }

  function style() {
    if (doc.getElementById('film-door-look')) return;
    const look = el('style');
    look.id = 'film-door-look';
    look.textContent = FILMS_LOOK;
    (doc.head ?? doc.body).append(look);
  }

  return Object.freeze({
    ready,
    /** the film behind a source or one of its texts, or null */
    film: filmFor,
    view,
    shelf,
    door: (from) => filmButton(app, from),
    leave,
    settle,
    close,
    /** how far the film's words are moved; a card asks the same */
    shift: (id) => marks.of(id).shift,
  });
}

/** The room stands over the bars (70) and under everything opened later; the list has no boxes, only type and lines. */
const FILMS_LOOK = `
#film-stage { position: fixed; inset: 0; z-index: 70; overflow: hidden; pointer-events: none; }
#film-stage > * { pointer-events: auto; }
#film-stage ~ .seal-strip { z-index: 86; }

/* ---- the light of the films: down, unless the learner has turned it on. One for the shelf, the room and the quick look ---- */

:is(.film-room, #mini, .films, .films-screen, .films-coming)[data-film-light='off'] {
  --fr-around: black;
  --fr-paper: color-mix(in oklab, var(--zen-stage) 60%, var(--zen-stage-deep));
  --fr-ground: color-mix(in oklab, var(--zen-stage-crown) 95%, var(--zen-text));
  --fr-raised: color-mix(in oklab, var(--zen-stage-crown) 82%, var(--zen-text));
  --fr-lift: 0 3px 8px -3px color-mix(in oklab, black 50%, transparent), 0 28px 40px -24px color-mix(in oklab, black 85%, transparent);
  --fr-lift-up: 0 -14px 44px -4px color-mix(in oklab, black 75%, transparent);
  --color-ink: color-mix(in oklab, var(--zen-text) 45%, white);
  --color-ink-2: color-mix(in oklab, var(--zen-text) 82%, var(--zen-stage));
  --color-muted: color-mix(in oklab, var(--zen-text) 70%, var(--zen-stage));
  --color-accent: var(--zen-accent);
  --color-signal: color-mix(in oklab, var(--zen-red) 45%, red);
}
/* The sentence stands on the white of the app's own paper, the list on that paper with its indigo in it: neither cold nor
   cream. Both are the card's, the same in every look: a look's key colour may be a red or a gold, its paper black. */
:is(.film-room, #mini, .films, .films-coming)[data-film-light='on'] {
  --fr-around: var(--fr-paper);
  --fr-paper: color-mix(in oklab, var(--world-card-surface) 35%, white);
  --fr-ground: color-mix(in oklab, var(--world-card-accent) 14%, color-mix(in oklab, var(--world-card-surface) 50%, white));
  --fr-raised: color-mix(in oklab, var(--world-card-surface) 15%, white);
  --fr-deep: color-mix(in oklab, var(--world-card-accent) 50%, var(--zen-stage-deep));
  --fr-lift: 0 3px 8px -3px color-mix(in oklab, var(--fr-deep) 24%, transparent), 0 28px 40px -24px color-mix(in oklab, var(--fr-deep) 60%, transparent);
  --fr-lift-up: 0 -12px 40px -4px color-mix(in oklab, var(--fr-deep) 42%, transparent);
  --color-ink: var(--zen-stage-deep);
  --color-ink-2: color-mix(in oklab, var(--zen-stage-deep) 84%, white);
  --color-muted: color-mix(in oklab, var(--zen-stage-deep) 68%, white);
  --color-accent: color-mix(in oklab, var(--world-card-accent) 80%, var(--zen-stage-deep));
  --color-signal: color-mix(in oklab, var(--zen-stage-deep) 14%, red);
}
:is(.film-room, #mini, .films, .films-screen, .films-coming)[data-film-light] {
  --color-surface: var(--fr-paper);
  --color-paper: var(--fr-raised);
  --color-ground: var(--fr-ground);
  --color-reading: var(--color-ink-2);
  --color-rule: color-mix(in oklab, var(--color-ink) 30%, transparent);
  --color-rule-soft: color-mix(in oklab, var(--color-ink) 12%, transparent);
}

/* ---- the shelf: one night from the upper bar to the lower one, and the bars go with it ---- */

html[data-films-light='off'] body[data-view='films'] {
  --bars-ground: color-mix(in oklab, var(--zen-stage) 60%, var(--zen-stage-deep));
  --bars-ink: color-mix(in oklab, var(--zen-text) 45%, white);
}
html[data-films-light='on'] body[data-view='films'] {
  --bars-ground: color-mix(in oklab, var(--world-card-surface) 35%, white);
  --bars-ink: var(--zen-stage-deep);
}
html[data-films-light] body[data-view='films'] {
  --bars-line: color-mix(in oklab, var(--bars-ink) 18%, var(--bars-ground));
  --bars-dim: color-mix(in oklab, var(--bars-ink) 76%, var(--bars-ground));
  --bars-seal: var(--bars-ink);
  --bars-seal-ink: var(--bars-ground);
  background: var(--bars-ground);
}
:root:not(#\\#):not(#\\#):not(#\\#) body[data-view='films'] #app > main {
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
  box-shadow: none;
}
.films {
  --films-high: calc(100dvh - 45px - env(safe-area-inset-top, 0px) - var(--nav-clearance, 0px));
  --films-under: 108px;
  --films-wide: calc((var(--films-high) - var(--films-under)) * 16 / 9);
  --films-in: clamp(16px, 3vw, 44px);
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  min-height: var(--films-high);
  background: var(--fr-paper);
  color: var(--color-ink);
  font-family: var(--bars-font);
  font-size: var(--type-body);
  line-height: 1.45;
}
.films.films [hidden] { display: none; }
.films button {
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
  box-shadow: none;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-align: left;
  cursor: pointer;
  touch-action: manipulation;
}
.films :is(button, input):focus-visible { outline: 2px solid var(--color-accent); outline-offset: -3px; }
.films button svg { display: block; flex: none; width: 28px; height: 28px; }

/* the screen: dyed paper as long as no picture stands on it */
.films-screen {
  position: relative;
  justify-self: center;
  width: min(100%, var(--films-wide));
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: url('print/konshi.webp') 50% 0 / cover no-repeat, var(--zen-stage-crown);
  color: var(--color-ink);
}
.films .films-last {
  position: absolute;
  inset: 0;
  display: grid;
  align-content: end;
  width: 100%;
  padding: 0 72px 30px var(--films-in);
}
.films-picture { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.films-last .films-picture { animation: films-come .5s var(--ease-enter, ease-out); }
/* the foot of the picture goes into the dark: a letter never stands on a light part of it */
.films-last::after {
  content: '';
  position: absolute;
  inset: 34% 0 0;
  background: linear-gradient(transparent, color-mix(in oklab, var(--zen-stage-deep) 78%, transparent) 46%, var(--zen-stage-deep));
}
.films-words { position: relative; z-index: 1; display: grid; gap: 14px; }
.films-said {
  display: -webkit-box;
  max-width: 26em;
  overflow: hidden;
  font: 800 calc(var(--type-hero) * 1.2)/1.42 var(--bars-ja);
  letter-spacing: .01em;
  line-break: strict;
  text-wrap: balance;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}
.films-last .films-about { display: flex; align-items: center; gap: 18px; min-width: 0; color: var(--color-ink-2); }
.films-last .films-about > * { flex: none; }
.films-last .films-title { flex: 0 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.films-second { display: inline-flex; align-items: center; gap: 8px; margin-left: -6px; color: var(--color-ink); font-size: var(--type-lead); font-weight: 700; font-variant-numeric: tabular-nums; }
.films-title { font-weight: 600; }
.films-maker { color: var(--color-muted); }

/* the way out of the list: there for who looks for it */
.films .films-out { position: absolute; top: 4px; right: 4px; z-index: 2; display: grid; place-items: center; width: 44px; height: 44px; color: var(--color-muted); }
.films .films-out svg { width: 20px; height: 20px; }
.films-screen > .films-out { filter: drop-shadow(0 0 3px var(--zen-stage-deep)) drop-shadow(0 0 1px var(--zen-stage-deep)); color: var(--color-ink); }

/* the fine line of the room: every sentence a stroke, every kept one red */
.films-line { justify-self: center; width: min(100%, var(--films-wide)); height: 28px; }
.films-line svg { display: block; width: 100%; height: 100%; }
.films-all { fill: color-mix(in oklab, var(--color-ink) 34%, transparent); }
.films-gone-by { fill: var(--color-ink); }
.films-red { fill: var(--color-signal); }

/* the place for a link: a line to write on, no box */
.films-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 16px;
  justify-self: center;
  box-sizing: border-box;
  width: min(100%, var(--films-wide));
  padding: 4px var(--films-in) 16px;
}
.films .films-field {
  box-sizing: border-box;
  flex: 1 1 200px;
  min-width: 0;
  max-width: 30em;
  height: 52px;
  margin: 0;
  padding: 0;
  border: 0;
  border-bottom: 2px solid var(--color-rule);
  border-radius: 0;
  outline: 0;
  background: none;
  box-shadow: none;
  color: var(--color-ink);
  font: 600 var(--type-lead)/1.4 var(--bars-font);
  caret-color: var(--color-signal);
}
.films .films-field::placeholder { color: var(--color-ink-2); opacity: 1; }
.films .films-field:focus { border-bottom-color: var(--color-ink); }
.films .films-go { min-width: 44px; height: 52px; font-weight: 700; font-size: var(--type-lead); }
.films-say, .films-note, .films-foot { margin: 0; color: var(--color-ink-2); line-height: 1.6; }
.films-say { flex: 1 1 100%; }
.films-say:empty, .films-note:empty { display: none; }

/* nothing opened yet: the link is what stands on the screen */
.films[data-state='none'] { --films-under: 40px; align-content: center; }
.films[data-state='none'] .films-screen { display: grid; place-items: center; }
.films[data-state='none'] .films-screen::after { content: ''; position: absolute; inset: 0; background: linear-gradient(transparent 40%, color-mix(in oklab, var(--zen-stage-deep) 72%, transparent)); pointer-events: none; }
.films[data-state='none'] .films-form { position: relative; z-index: 1; width: min(100%, 47rem); padding: 0 var(--films-in); }
.films[data-state='none'] .films-field { flex-basis: 100%; max-width: none; height: 84px; border-bottom-width: 3px; font: 800 calc(var(--type-hero) * 1.1)/1.4 var(--bars-ja); text-align: center; }
.films[data-state='none'] .films-go { height: 60px; margin: 0 auto; padding: 0 20px; font-size: var(--type-section); }
.films[data-state='none'] .films-say { padding-top: 12px; text-align: center; }
/* the list is a moment away: nothing jumps into it */
.films[data-state='coming'] .films-form { animation: films-come .2s .4s both; }
@keyframes films-come { from { opacity: 0; } }

/* earlier films: a picture, what it is, how far he got, what he kept */
.films-side { min-width: 0; padding: 0 0 24px; }
.films-side:empty { display: none; }
.films-list { margin: 0; padding: 0 0 12px; list-style: none; }
.films-row { position: relative; content-visibility: auto; contain-intrinsic-size: auto 118px; }
.films-row .films-open { display: grid; grid-template-columns: 152px minmax(0, 1fr); gap: 0 16px; align-items: start; box-sizing: border-box; width: 100%; padding: 11px 48px 11px var(--films-in); }
.films-still { display: block; }
.films-plate { position: relative; display: block; aspect-ratio: 16 / 9; overflow: hidden; background: url('print/konshi.webp') 50% 30% / 480px auto, var(--zen-stage-crown); }
.films-far { display: block; height: 3px; margin-top: 4px; background: color-mix(in oklab, var(--color-ink) 22%, transparent); }
.films-far > span { display: block; height: 100%; background: var(--color-ink); }
.films-row .films-about { display: grid; gap: 2px; }
.films-row .films-title { display: -webkit-box; overflow: hidden; line-height: 1.4; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.films-row .films-maker { overflow: hidden; font-size: var(--type-control); text-overflow: ellipsis; white-space: nowrap; }
.films-kept { display: inline-flex; align-items: center; gap: 3px; margin-left: -4px; color: var(--color-signal); font-weight: 700; font-variant-numeric: tabular-nums; }
.films .films-kept svg { width: 22px; height: 22px; }
.films-gone { display: flex; flex-wrap: wrap; align-items: center; gap: 0 16px; padding: 10px 16px 10px var(--films-in); color: var(--color-ink-2); }
.films-screen.films-gone { box-sizing: border-box; justify-content: center; }
.films .films-text { min-height: 44px; color: var(--color-ink); font-weight: 600; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 5px; }
.films-row > .films-text { padding-left: var(--films-in); }
.films-foot, .films-note { padding: 4px var(--films-in); }
.films .films-foot .films-text { color: var(--color-muted); font-weight: 400; font-size: var(--type-control); text-decoration-color: var(--color-rule); }

/* a wide window: the screen stands still on the left, the earlier films beside it, as the sentences do in the room */
@media (min-width: 1000px) and (min-height: 521px) and (orientation: landscape) {
  .films[data-state='several'] { --films-side: clamp(376px, 24vw, 420px); --films-in: clamp(20px, 2.4vw, 44px); grid-template: auto 28px minmax(0, 1fr) / minmax(0, 1fr) var(--films-side); }
  .films[data-state='several'] .films-side { --films-in: 20px; grid-area: 1 / 2 / 4 / 3; box-sizing: border-box; height: var(--films-high); padding-top: 9px; overflow: hidden auto; overscroll-behavior: contain; background: var(--fr-ground); }
  .films[data-state='one'] .films-form { grid-area: 4 / 1; }
  .films[data-state='one'] .films-side { grid-area: 4 / 1; justify-self: center; box-sizing: border-box; width: min(100%, var(--films-wide)); padding: 8px var(--films-in) 0; text-align: right; pointer-events: none; }
  .films[data-state='one'] .films-side > * { display: inline-block; max-width: 50%; padding: 0; pointer-events: auto; }
}
/* a window held upright: the picture goes into the dark, and the sentence stands at its foot */
@media (max-width: 720px) and (orientation: portrait), (max-width: 480px) {
  .films { --films-wide: 100vw; }
  .films-screen { aspect-ratio: auto; background: none; }
  .films .films-last { position: relative; min-height: calc(56.25vw + 84px); padding: calc(56.25vw - 30px) 16px 8px; }
  .films-last::after { display: none; }
  .films-screen:not(.films-gone)::before, .films-last .films-picture { inset: 0 0 auto; height: 56.25vw; -webkit-mask-image: linear-gradient(black 58%, transparent); mask-image: linear-gradient(black 58%, transparent); }
  .films-screen:not(.films-gone)::before { content: ''; position: absolute; background: url('print/konshi.webp') 50% 0 / cover no-repeat; }
  .films-words { gap: 8px; }
  .films-said { font-size: calc(var(--type-title) * 1.04); line-height: 1.45; }
  .films-last .films-about { gap: 12px; }
  .films[data-state='coming'] .films-screen { height: calc(56.25vw + 84px); }
  .films[data-state='none'] .films-screen { width: 100%; height: var(--films-high); background: url('print/konshi.webp') 50% 0 / cover no-repeat, var(--zen-stage-crown); }
  .films[data-state='none'] .films-screen::before { display: none; }
  .films[data-state='none'] .films-field { height: 64px; font-size: var(--type-section); }
  .films-form { padding-bottom: 14px; }
  .films-row .films-open { grid-template-columns: 136px minmax(0, 1fr); gap: 0 14px; }
}
/* a phone on its side: the screen left, everything else right */
@media (max-height: 520px) and (orientation: landscape) {
  .films:not([data-state='none']) { --films-wide: 100vw; grid-template: auto 28px auto minmax(0, 1fr) / 54vw minmax(0, 1fr); }
  .films:not([data-state='none']) .films-form { grid-area: 1 / 2; align-self: start; }
  .films:not([data-state='none']) .films-side { grid-area: 2 / 2 / 5 / 3; }
  .films-said { font-size: var(--type-section); }
  .films .films-last { padding-bottom: 14px; }
  .films[data-state='none'] .films-screen { width: 100%; height: var(--films-high); aspect-ratio: auto; }
}
@media (hover: hover) {
  .films .films-out { opacity: 0; transition: opacity var(--motion-press, .1s) linear; }
  .films :is(.films-screen, .films-row):is(:hover, :focus-within) > .films-out { opacity: 1; }
  .films .films-out:hover { color: var(--color-signal); }
  .films-row .films-open:hover { background: var(--color-rule-soft); }
  .films .films-go:hover, .films .films-foot .films-text:hover { color: var(--color-signal); }
  .films-last .films-second svg { transition: transform var(--motion-press, .1s) ease-out; }
  .films-last:hover .films-second svg { transform: scale(1.25); }
}

/* ---- between the shelf and the room, as long as the room is being fetched ---- */

.films-coming[data-film-light] {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  margin: 0;
  background: var(--fr-paper);
  color: var(--color-muted);
}

@media (prefers-reduced-motion: reduce) {
  .films * { animation: none; transition: none; }
}
`;
