/** What stays of a film: one sentence as one card, and the card that can play it again. What it needs of the app is handed in
 * once by corridor.js (filmApp) and, for an open film, by the room's door (host); it borrows nothing and judges nobody: the study
 * engine alone moves a date. */

/** S, D, the app's own dictionary and depth, and the modules the record is written with. */
export let filmApp = null;
export function handIn(given) {
  filmApp = given;
}

// ------------------------------------------------------------------ what the learner set for a film

/** How many seconds of a film go onto a card, this device's own choice (wordPref in corridor.js); 0 is the bare sentence. */
export const FILM_SCENE = Object.freeze([
  'kairo-films-scene-v1',
  'filmsScene',
  Object.freeze(['15', '30', '40', '0']),
]);

const FURTHEST = 600_000; // ms the words can be moved
const isOurs = (films) => films?.version === 1 && !!films.of && typeof films.of === 'object';
const markOf = (one) => ({
  shift: Number.isSafeInteger(one?.shift) && Math.abs(one.shift) <= FURTHEST ? one.shift : 0,
  out: one?.out === true,
});

/** What the record (films) says of one film: how far its words are moved, in ms, and whether he took it off the list. */
export const filmKept = (films, id) =>
  markOf(isOurs(films) ? films.of[id] : null);

/** The record's films with these changed (film → { shift, out }). A film with nothing to say has no row. */
export function filmsWith(films, changed) {
  if (films && !isOurs(films)) throw new Error('films-of-a-later-version');
  const of = { ...films?.of };
  for (const [id, one] of changed) {
    const { shift, out } = markOf(one);
    if (shift || out) of[id] = { ...(shift && { shift }), ...(out && { out }) };
    else delete of[id];
  }
  return { version: 1, of };
}

// ------------------------------------------------------------------ one sentence card

/** So many sentences the store holds (MAX_ENTRIES in sentence-practice.mjs). From here on it is asked itself. */
const FULL = 2000;

const phraseOf = ({ origin }) => origin.text.slice(origin.start, origin.end);

/** What of the store has a say in a new card: the first sentence that asks for the same words (its promise is carried on) and
 * the same card, if it is there. The others are checked where the whole record is, in the write itself. */
function storeFor(root, words, id = null) {
  if (!root || root.entries.length >= FULL) return root ?? null;
  const first = root.entries.find(({ plan }) => phraseOf(plan) === words);
  const same = root.entries.find(({ plan }) => plan.id === id);
  return {
    version: root.version,
    entries: [...new Set([first, same])].filter(Boolean),
    responses: [],
    grades: [],
  };
}

/** The record with this one source in its inbox: a record with two hundred films takes half a second to read, and the other
 * sources have no say in this sentence. A source read from a file leans on more than itself: there the inbox stays whole. */
function withItsSource(record, { sourceKind, sourceId }) {
  const inbox = record.sourceInbox;
  const entry =
    sourceKind === 'personal-reading' && inbox?.entries.find(({ id }) => id === sourceId);
  return !entry || inbox.files?.some(({ captureId }) => captureId === sourceId)
    ? record
    : { ...record, sourceInbox: { version: 1, entries: [entry] } };
}

/**
 * One sentence as a card, for the record as it stands in the write (`latest`): no screen, no redraw. The page of a sentence
 * and 今の in a film both write with it. Throws in the record's own words when the source or the store refuses.
 * → { id, patch: { sentencePractice, teacherContexts, taken? } }
 */
export function sentenceCard(
  latest,
  { context, start, end, modes, at, id, readingCue = null, listeningCue },
) {
  const { D, practice } = filmApp;
  filmApp.assertLearningSource(withItsSource(latest, context), context);
  const passage =
    context.sourceKind === 'bundled-passage' &&
    D.passages.find((one) => one.id === context.sourceId);
  const { tokenSpan } = passage
    ? practice.prepareBundledSentencePractice(
        context,
        passage.tokens.map((token) => token.s),
      )
    : { tokenSpan: null };
  if (
    listeningCue &&
    JSON.stringify(filmApp.currentSentenceListeningCue(context)) !== JSON.stringify(listeningCue)
  )
    throw new Error('listening-cue-changed');
  const root = latest.sentencePractice;
  const current = storeFor(root, context.quote.slice(start, end));
  let candidate;
  if (readingCue) {
    const prepared = practice.prepareBundledKanjiReading(context, passage, readingCue.focusKanji);
    if (
      JSON.stringify(prepared.readingCue) !== JSON.stringify(readingCue) ||
      modes.join() !== 'kanji-reading'
    )
      throw new Error('reading-cue-changed');
    candidate = practice.createKanjiReadingPractice({ ...prepared, at, id, current });
  } else
    candidate = practice.createSentencePractice({
      context,
      start,
      end,
      tokenSpan,
      modes,
      at,
      id,
      current,
      listeningCue,
    });
  const near = storeFor(root, phraseOf(candidate.plan), candidate.plan.id);
  const accepted = practice.acceptSentencePractice(near, candidate);
  const saved = accepted.entries.find(({ plan }) => plan.id === candidate.plan.id);
  const entries = [...(root?.entries ?? [])];
  const place = entries.findIndex(({ plan }) => plan.id === saved.plan.id);
  entries.splice(place < 0 ? entries.length : place, place < 0 ? 0 : 1, saved);
  const patch = {
    sentencePractice: { ...(root ?? accepted), entries },
    teacherContexts: {
      ...filmApp.contexts.selectTeacherContext(latest.teacherContexts, context),
      activeRef: latest.teacherContexts?.activeRef || null,
    },
  };
  const asks = modes.some((mode) => ['cloze', 'kanji-reading'].includes(mode));
  if (asks && !latest.taken.some((row) => row.t === 'sentence' && row.id === saved.plan.id))
    patch.taken = [
      ...latest.taken,
      {
        t: 'sentence',
        id: saved.plan.id,
        label: context.quote,
        kind: readingCue ? '文中の語の読み' : '文の穴埋め',
        kindEn: readingCue ? 'word reading in context' : 'sentence cloze',
        ts: Date.parse(at),
        started: Date.parse(at),
        sourceContextRef: context.id,
      },
    ];
  return { id: saved.plan.id, patch };
}

// ------------------------------------------------------------------ 今の

const isOf = (id) => (row) => row.t === 'sentence' && row.id === id;
const entryOf = (record, id) =>
  record.sentencePractice?.entries.find(({ plan }) => plan.id === id) ?? null;
const alike = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Every mention of a card or its sentence outside the three places a press writes to, and outside the stored texts. */
function elsewhere(record, id) {
  const { taken, sentencePractice, teacherContexts, sourceInbox, ...rest } = record;
  return JSON.stringify(rest).split(id).length;
}

/** What one press put into the record, and what stood there before. */
const pressed = (before, { id, patch }, contextId) => {
  const after = { ...before, ...patch };
  return {
    id,
    contextId,
    row: patch.taken?.at(-1) ?? null,
    entry: entryOf(after, id),
    was: entryOf(before, id),
    hadContext: !!before.teacherContexts?.entries.some((one) => one.id === contextId),
    none: { practice: before.sentencePractice == null, contexts: before.teacherContexts == null },
    mentions: [elsewhere(before, id), elsewhere(before, contextId)],
  };
};

/** The record without what that press added, or null when something has happened to the card since. */
function withoutPress(latest, press) {
  const row = latest.taken.find(isOf(press.id));
  const entry = entryOf(latest, press.id);
  const touched =
    !press.row ||
    !alike(row, press.row) ||
    !alike(entry, press.entry) ||
    elsewhere(latest, press.id) !== press.mentions[0] ||
    latest.sentencePractice.responses.some(({ entryId }) => !press.was && entryId === press.id);
  if (touched) return null;
  const taken = latest.taken.filter((one) => one !== row);
  const practice = {
    ...latest.sentencePractice,
    entries: latest.sentencePractice.entries.flatMap((one) =>
      one !== entry ? one : (press.was ?? []),
    ),
  };
  const contexts = latest.teacherContexts;
  const led =
    press.hadContext ||
    contexts.activeRef === press.contextId ||
    elsewhere(latest, press.contextId) !== press.mentions[1] ||
    JSON.stringify([taken, practice.entries]).includes(press.contextId);
  const left = led ? contexts.entries : contexts.entries.filter(({ id }) => id !== press.contextId);
  return {
    taken,
    sentencePractice: press.none.practice && !practice.entries.length ? null : practice,
    teacherContexts: press.none.contexts && !left.length ? null : { ...contexts, entries: left },
  };
}

const AS_WRITTEN = 't id label kind kindEn ts started sourceContextRef'.split(' ');

/** The record without a card of an earlier visit, or null when it is more than the press that wrote it: answered, given
 * another question, put in a list, paused, or changed. */
function withoutCard(latest, row) {
  const entry = entryOf(latest, row.id);
  const asWritten =
    entry?.plan.contracts.length === 1 && Object.keys(row).every((key) => AS_WRITTEN.includes(key));
  return asWritten
    ? withoutPress(latest, {
        id: row.id,
        contextId: row.sourceContextRef,
        row,
        entry,
        was: null,
        hadContext: false,
        none: { practice: false, contexts: false },
        mentions: [1, 1],
      })
    : null;
}

/**
 * Keeps sentences of one open film.
 * @param app    the door's host: S, tx, recordWritable, commitStorePatch, declineWrite, newId, sources
 * @param film   { id }, YouTube's eleven signs
 * @param helper what keeps sound and still (film-helper.mjs), if anybody does
 * @param shift  () → how far this film's words are moved against it, in ms
 * @param source (line) → the whole line as the context a card needs to lead back here
 * @param gapFor (text, { touched }) → the word its card asks for (film-known.mjs)
 */
export function createFilmKeeper({
  app: host,
  film,
  helper = null,
  shift = () => 0,
  source,
  gapFor,
}) {
  const { S, tx } = host;
  const refused = (why) => ({ ok: false, undo: null, why });
  const notHere = () =>
    refused(
      tx(
        'この画面からは学習記録に書けません。',
        'This window can’t write to your learning record.',
      ),
    );

  const range = (record, context) => {
    try {
      return host.sources.selectListeningTranscriptRange(
        record.sourceInbox,
        context.sourceId,
        context,
      );
    } catch {
      return null;
    }
  };

  /** The card this sentence has already: from these stored words, or from an earlier state of the same film's words. */
  function cardOf(record, context, filmOf) {
    const contexts = new Map(
      (record.teacherContexts?.entries ?? [])
        .filter(
          ({ quote, sourceKind }) => quote === context.quote && sourceKind === 'personal-reading',
        )
        .map((one) => [one.id, one]),
    );
    if (!contexts.size) return null;
    const here = range(S, context);
    const same = (one) => {
      if (one.sourceId === context.sourceId)
        return one.start === context.start && one.end === context.end;
      if (!here || filmOf(one.url ?? '')?.id !== film.id) return false;
      const there = range(S, one);
      return !!there && there.startMs < here.endMs && here.startMs < there.endMs;
    };
    return (
      record.taken.find(
        ({ t, sourceContextRef: ref }) =>
          t === 'sentence' && contexts.has(ref) && same(contexts.get(ref)),
      ) ?? null
    );
  }

  /** Sound and still of exactly this sentence, in the film's own seconds; whatever comes of it, the card stands. */
  function ofSound(what, context) {
    try {
      const at = range(S, context);
      if (!at || !helper) return;
      const span = { fromMs: Math.max(0, at.startMs + shift()), toMs: at.endMs + shift() };
      Promise.resolve(
        what === 'keep' ? helper.keep(span) : helper.forget({ film: film.id, ...span }),
      ).catch(() => {});
    } catch {
      // The sentence is kept without them.
    }
  }

  async function keep(line, { word = null } = {}) {
    if (!host.recordWritable() || !filmApp?.practice || !filmApp.contexts) return notHere();
    const [context, { filmOf }] = await Promise.all([source(line), import('./film-player.mjs')]);
    if (!context) return notHere();
    const { gap, all } = await gapFor(context.quote, { touched: word });
    let press = null;
    let why = '';
    const written = await host.commitStorePatch((latest) => {
      try {
        if (cardOf(latest, context, filmOf)) return {};
        if (!gap) throw new Error('no-gap');
        const card = sentenceCard(latest, {
          context,
          start: gap.start,
          end: gap.end,
          modes: ['cloze'],
          at: new Date().toISOString(),
          id: host.newId(),
        });
        press = pressed(latest, card, context.id);
        return card.patch;
      } catch (error) {
        why = error?.message || 'refused';
        throw host.declineWrite(why);
      }
    });
    if (!written) {
      if (why === 'no-gap')
        return refused(
          all
            ? tx(
                'この文の言葉は、もうみんな知っています。練習したい言葉に触れてから、もう一度どうぞ。',
                'You know every word of this sentence. Touch the one you want to practise, then press again.',
              )
            : tx(
                'この文では、どの言葉を隠せばいいか分かりませんでした。言葉に触れてから、もう一度どうぞ。',
                'No word of this sentence can be left out by itself. Touch one, then press again.',
              ),
        );
      if (why === 'sentence-practice-capacity')
        return refused(
          tx('文のカードがいっぱいです。', 'There is no room for another sentence card.'),
        );
      return host.recordWritable()
        ? refused(
            tx('残せませんでした。もう一度どうぞ。', 'It couldn’t be kept. Please try again.'),
          )
        : notHere();
    }
    if (press) ofSound('keep', context);
    return {
      ok: true,
      why: '',
      /** Takes out what this press added, and only as long as nothing has happened to it since. */
      async undo() {
        if (!press) return false; // it was there before
        const gone = await host.commitStorePatch((latest) => {
          const patch = withoutPress(latest, press);
          if (!patch) throw host.declineWrite('changed');
          return patch;
        });
        if (gone) {
          press = null;
          ofSound('forget', context);
        }
        return gone;
      },
    };
  }

  /** Lets go of a sentence kept on an earlier visit, as long as nothing has happened to its card. */
  async function takeBack(line) {
    if (!host.recordWritable() || !filmApp?.practice) return notHere();
    const [context, { filmOf }] = await Promise.all([source(line), import('./film-player.mjs')]);
    if (!context) return notHere();
    let used = false;
    const gone = await host.commitStorePatch((latest) => {
      const row = cardOf(latest, context, filmOf);
      if (!row) return {};
      const patch = withoutCard(latest, row);
      if (patch) return patch;
      used = true;
      throw host.declineWrite('used');
    });
    if (gone) ofSound('forget', context);
    if (gone) return { ok: true };
    return used
      ? refused(
          tx(
            'このカードはもう使っています。そのまま残ります。',
            'You have already used this card. It stays.',
          ),
        )
      : notHere();
  }

  return { keep, takeBack };
}

// ------------------------------------------------------------------ the scene round a sentence

const SILENCE = 2_000; // a good place to begin or to end
const ANOTHER_SCENE = 5_000; // a silence this long parts two scenes
const SUNG = /[♪♫♬]/u; // what is stored of a film keeps the sign, not the kind
const ASKS = /(?:か。?|[？?])$/u; // a question and its answer stay together

/**
 * The scene round one sentence of a film: whole sentences, about so many seconds (15, 30, 40; 0 is the sentence alone). It
 * begins and ends best in a silence, rather stays short than goes on past one, never crosses a long one or a song, and has
 * what was said before the sentence rather than what came after it. A question isn't parted from its answer.
 * @param lines the film's sentences in order, { fromMs, toMs, … }
 * @param line  the kept one, by its seconds
 * @returns { fromMs, toMs, lines, at }: its sentences, and which of them is the kept one
 */
export function sceneOf(lines, line, seconds = 15) {
  // Two people speak at once: both lines have the same seconds.
  const there = ({ fromMs, toMs }) => fromMs === line.fromMs && toMs === line.toMs;
  const same = lines.findIndex((one) => there(one) && one.text === line.text);
  const k = same < 0 ? lines.findIndex(there) : same;
  const alone = { fromMs: line.fromMs, toMs: line.toMs, lines: [line], at: 0 };
  if (k < 0 || !(seconds > 0)) return alone;
  const want = seconds * 1000;
  const silence = (i) =>
    lines[i] && lines[i + 1] ? lines[i + 1].fromMs - lines[i].toMs : Infinity; // after line i
  const sung = (i) => lines[i]?.kind === 'song' || SUNG.test(lines[i]?.text ?? '');
  const parted = (i) => silence(i) >= ANOTHER_SCENE || sung(i) !== sung(i + 1);
  const lengthOf = (i, j) => lines[j].toMs - lines[i].fromMs;
  const past = (i) => Math.max(0, silence(i) - SILENCE) * 1.5; // what going on over a silence costs
  const border = (i) => (silence(i) >= SILENCE ? 0 : ASKS.test(lines[i].text || '') ? 0.5 : 0.2);
  const most = want * 1.4;
  let best = null;
  for (let i = k, before = 0; i >= 0 && lengthOf(i, k) <= most; i -= 1) {
    if (i < k) before += past(i);
    for (let j = k, after = 0; j < lines.length && lengthOf(i, j) <= most; j += 1) {
      if (j > k) after += past(j - 1);
      const off = Math.abs(lengthOf(i, j) - want);
      const late = Math.max(0, lines[j].toMs - line.toMs - (line.fromMs - lines[i].fromMs));
      const cost = (off + before + after + late * 0.3) / want + border(i - 1) + border(j);
      if (!best || cost < best.cost) best = { i, j, cost };
      if (parted(j)) break;
    }
    if (parted(i - 1)) break;
  }
  if (!best) return alone;
  const { i, j } = best;
  return { fromMs: lines[i].fromMs, toMs: lines[j].toMs, lines: lines.slice(i, j + 1), at: k - i };
}

// ------------------------------------------------------------------ the card plays its film

const FILM_SIGNS = {
  play: '<path d="M8 5.5 18.5 12 8 18.5z"/>',
  stop: '<path d="M9 6v12M15 6v12"/>',
};
const signOf = (name) =>
  `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${FILM_SIGNS[name]}</svg>`;
/** Keys that only move about on the page, or work the button he is on. */
const MOVING = /^(?:Arrow|Page|Home|End|Tab|Shift|Control|Alt|Meta|CapsLock)/u;
const NOT_OVER = new Set(['tap', 'other']); // the film is there and waits

/** The film's player and what answers for kept sounds: only for a card that leads to a film, never at the app's start. */
const filmParts = async () => ({
  ...(await import('./film-player.mjs')),
  ...(await import('./film-helper.mjs')),
});

let openMoment = null; // one frame and one sound on a page

/**
 * A kept sentence plays its film: first the scene round it, then the sentence alone. The film's frame comes only on a press.
 * A kept sound plays at once, also without a network; then the scene gives way to it too.
 * @param host    { tx, el, quiet }; quiet: the app's own voices fall silent
 * @param film    { address, title, shift? }; shift (id) → how far the words of the film are moved against it, in ms
 * @param fromMs, toMs, text  the kept sentence, by the seconds of its words
 * @param lines   the sentences of the film
 * @param seconds how long he likes a scene; 0: only the sentence
 * @returns an element that takes itself away when it turns out that there is no film
 */
export function filmMoment({
  host,
  film,
  fromMs,
  toMs,
  text,
  lines = [],
  seconds = 15,
  parts = filmParts,
}) {
  const { tx, el, quiet } = host;
  const root = el('div', 'film-moment');
  const page = root.ownerDocument;
  const view = page.defaultView;
  const row = el('div');
  const seat = el('div');
  const words = el('p', 'film-moment-words');
  const note = el('p', 'teacher-note');
  Object.assign(root.style, { margin: '0 0 12px' });
  Object.assign(row.style, { display: 'flex', flexWrap: 'wrap', gap: '8px' });
  Object.assign(seat.style, { width: '100%', maxWidth: '560px', marginTop: '12px' });
  Object.assign(seat.style, { aspectRatio: '16 / 9', minWidth: '200px', minHeight: '200px' });
  Object.assign(words.style, { margin: '12px 0 0', lineHeight: '1.9' });
  seat.hidden = words.hidden = true;
  words.lang = 'ja';
  note.setAttribute('role', 'status');
  root.append(row, seat, words, note);

  const sentence = {
    ...sceneOf([], { fromMs, toMs, text }, 0),
    name: tx('この文', 'This sentence'),
  };
  const around = {
    ...sceneOf(lines, sentence.lines[0], seconds),
    name: tx('この場面', 'This scene'),
  };
  const ways = around.lines.length > 1 ? [around, sentence] : [sentence];
  const buttons = ways.map((way) => {
    const long = Math.max(1, Math.round((way.toMs - way.fromMs) / 1000));
    const button = el('button', 'chip');
    const sign = el('span');
    button.type = 'button';
    Object.assign(button.style, { display: 'inline-flex', alignItems: 'center', gap: '6px' });
    Object.assign(sign.style, { display: 'inline-flex' });
    button.append(sign, el('span', '', tx(`${way.name}・${long} 秒`, `${way.name} · ${long} s`)));
    button.addEventListener('click', () => void press(way));
    row.append(button);
    return { way, button, sign };
  });
  for (const [i, one] of around.lines.entries())
    words.append(el(i === around.at ? 'strong' : 'span', '', one.text));

  let now = null; // the way that sounds or is about to
  let turn = 0;
  let tools = null;
  let copy = null; // { sound, still } once the helper has answered
  let player = null;
  let sound = null;
  let addresses = [];
  let watcher = null;

  const loaded = Promise.resolve()
    .then(parts)
    .then(({ filmOf, createFilmPlayer, createHelper }) => {
      const found = filmOf(film.address);
      if (!found) throw new Error('no film');
      const shift = film.shift?.(found.id) ?? 0;
      tools = { found, createFilmPlayer, shift };
      const helper = createHelper({ page: view });
      const span = { fromMs: Math.max(0, fromMs + shift), toMs: toMs + shift };
      const answer = helper.copy({ film: found.id, ...span }).then((given) => {
        copy = given;
        helper.close();
      });
      return { answer };
    });
  loaded.catch(() => root.remove());

  function show(next) {
    now = next;
    for (const { way, button, sign } of buttons) {
      button.setAttribute('aria-pressed', String(way === now));
      sign.innerHTML = signOf(way === now ? 'stop' : 'play');
    }
  }
  function say(line, address = null) {
    note.textContent = line;
    if (!address) return;
    const way = el('a', '', tx('YouTubeで見る', 'Watch on YouTube'));
    Object.assign(way, { href: address, target: '_blank', rel: 'noopener noreferrer' });
    note.append(' ', way);
  }

  /** Silence; the film stays where it is. */
  function stop() {
    turn += 1;
    sound?.pause();
    sound = null;
    player?.pause();
    show(null);
  }
  function emptySeat() {
    player?.close();
    player = null;
    seat.replaceChildren();
    seat.hidden = true;
    for (const address of addresses) URL.revokeObjectURL(address);
    addresses = [];
  }
  /** As it was before the first press. */
  function close() {
    stop();
    emptySeat();
    words.hidden = true;
    say('');
    watcher?.disconnect();
    page.removeEventListener('click', elsewherePressed, true);
    page.removeEventListener('keydown', elsewherePressed, true);
    page.removeEventListener('visibilitychange', left);
    if (openMoment === close) openMoment = null;
  }
  // Whatever else he presses may speak, or lead away: the film never sounds together with the app's own voice.
  function elsewherePressed({ type, target, key = '' }) {
    if (type === 'keydown' ? MOVING.test(key) : false) return;
    if (root.contains(target) && (type === 'click' || key === 'Enter' || key === ' ')) return;
    stop();
  }
  function left() {
    if (page.hidden) stop();
  }
  function begin() {
    if (openMoment === close) return;
    openMoment?.();
    openMoment = close;
    watcher = new view.MutationObserver(() => root.isConnected || close());
    watcher.observe(page.documentElement, { childList: true, subtree: true });
    page.addEventListener('click', elsewherePressed, true);
    page.addEventListener('keydown', elsewherePressed, true);
    page.addEventListener('visibilitychange', left);
  }

  async function press(way) {
    if (now === way) return stop();
    begin();
    stop();
    say('');
    show(way);
    const mine = turn;
    const offline = view.navigator?.onLine === false;
    try {
      // The browser lets a sound begin only right after a press: nothing is waited for that is there already.
      if (!tools) await loaded;
      if (!copy && (way === sentence || offline)) await (await loaded).answer;
    } catch {
      return close();
    }
    if (mine !== turn) return undefined;
    if (!copy?.sound || (way !== sentence && !offline)) return watch(way);
    if (way !== sentence) {
      say(
        tx('インターネットがないので、この文だけです。', 'No connection, so only this sentence.'),
      );
      show(sentence);
    }
    return listen();
  }

  async function listen() {
    const mine = turn;
    const addressOf = (blob) => {
      addresses.push(URL.createObjectURL(blob));
      return addresses.at(-1);
    };
    words.hidden = true;
    if (!player && copy.still && seat.hidden) {
      const still = el('img');
      Object.assign(still, { src: addressOf(copy.still), alt: '' });
      Object.assign(still.style, { width: '100%', height: '100%', objectFit: 'contain' });
      seat.replaceChildren(still);
      seat.hidden = false;
    }
    quiet();
    sound = new view.Audio(addressOf(copy.sound));
    sound.onended = () => mine === turn && stop();
    try {
      await sound.play();
    } catch {
      if (mine !== turn) return;
      sound = null;
      await watch(sentence);
    }
  }

  async function watch(way) {
    const { found, createFilmPlayer, shift } = tools;
    const mine = turn;
    if (!player?.el.isConnected) {
      emptySeat();
      seat.hidden = false;
      player = createFilmPlayer({
        seat,
        film: found,
        startMs: Math.max(0, way.fromMs + shift),
        title: film.title,
        lang: tx('ja', 'en'),
        beforeSound() {
          // also when he presses inside the frame, while the kept sound is running
          if (sound) show(null);
          sound?.pause();
          sound = null;
          quiet();
        },
        onState: (state) => (state === 'playing' || state === 'still') && say(''),
        onProblem({ code, ja, en, address }) {
          if (!NOT_OVER.has(code)) {
            stop();
            emptySeat();
            words.hidden = true;
          }
          say(tx(ja, en), NOT_OVER.has(code) ? null : address);
        },
      });
    }
    words.hidden = way.lines.length < 2;
    const first = lines.findIndex(
      (one) => one.fromMs === way.fromMs && one.toMs === way.lines[0].toMs,
    );
    const before = lines[first - 1];
    const after = first < 0 ? null : lines[first + way.lines.length];
    await player.line(way.fromMs + shift, way.toMs + shift, {
      floorMs: before ? before.toMs + shift : 0,
      ceilMs: after ? after.fromMs + shift : Infinity,
    });
    if (mine === turn) show(null);
  }

  show(null);
  return root;
}

/** For the place where a card, a word or a sentence shows where it was met: [the film's moment], or [] if it was no film. */
export function filmSource(context, parts = filmParts) {
  const { S, sources, el } = filmApp;
  if (context.sourceKind !== 'personal-reading' || !sources) return [];
  if (!/\byoutu(?:\.be|be)\b/u.test(context.url ?? '')) return [];
  let script = null;
  let at = null;
  try {
    script = sources.selectListeningTranscript(S.sourceInbox, context.sourceId)?.document;
    at = sources.selectListeningTranscriptRange(S.sourceInbox, context.sourceId, context);
  } catch {
    // The words have changed since: the sentence stands by itself.
  }
  if (!at) return [];
  const { body, cues } = script;
  const [first, last] = [at.cueIndexes[0], at.cueIndexes.at(-1)];
  const text = body.slice(cues[first].start, cues[last].end);
  const kept = { fromMs: at.startMs, toMs: at.endMs, text };
  const lines = cues.map((cue) => ({
    fromMs: cue.startMs,
    toMs: cue.endMs,
    text: body.slice(cue.start, cue.end),
  }));
  lines.splice(first, last - first + 1, kept);
  return [
    filmMoment({
      host: filmApp,
      film: {
        address: context.url,
        title: context.title,
        shift: (id) => filmKept(S.storeExtras?.films, id).shift,
      },
      ...kept,
      lines,
      seconds: Number(filmApp.wordPref(...FILM_SCENE)),
      parts,
    }),
  ];
}
