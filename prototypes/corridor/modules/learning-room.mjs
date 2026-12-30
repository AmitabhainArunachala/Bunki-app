/** What lies behind the misses: the learning loop (learning-loop.mjs) at work for this learner, and the one screen where
 * it asks and teaches. It stands in the lessons room and is written like a lesson: practice rows only, never a review
 * grade, never a date. The app hands in everything it needs (modules/study-host.mjs learningRoom), so this file imports only the
 * loop and its map. */
import { createLearningLoop } from './learning-loop.mjs';
import { closeSenses } from './word-guide.mjs';
import { abilityOf, createLearner, createLearningMap, itemOf, kindOf, loopRow } from './learning-map.mjs';

const SITTING = 8; // steps before the room stops by itself; going on is a choice
const asHiragana = (s) => String(s || '').replace(/[ァ-ヶ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
const plainGloss = (s) => String(s || '').normalize('NFKC').trim().toLowerCase();
const SMALL = new Set(['the', 'and', 'for', 'with', 'from', 'etc', 'one', 'someone', 'something', 'not', 'being']);
function wordsOf(s) {
  const gloss = plainGloss(s);
  const text = gloss.replace(/\([^)]*\)/gu, ' ').replace(/\s+/gu, ' ').trim();
  // Whole senses such as "I", "he" or "one" are answers even when they are too short or common for word overlap.
  return new Set([gloss, text, ...text.split(/[;,]/u).map((part) => part.trim()), ...text.split(/[^a-z]+/u).filter((w) => w.length > 2 && !SMALL.has(w))].filter(Boolean));
}
// If two labels occur together in a common entry, do not ask the learner to choose between them.
// One hop only. A shared gloss can rule out a distractor, never establish that two meanings are equal.
const glossIndexes = new WeakMap();
function besideGloss(data, near, labels) {
  let index = glossIndexes.get(data);
  if (!index) {
    index = new Map();
    for (const w of near) {
      const rec = data.word(w);
      const meanings = rec?.also || rec?.m;
      if (!meanings || meanings.length < 2) continue;
      const group = meanings.map(plainGloss);
      for (const label of group) {
        if (!index.has(label)) index.set(label, []);
        index.get(label).push(group);
      }
    }
    glossIndexes.set(data, index);
  }
  const related = new Set();
  for (const label of labels) for (const group of index.get(plainGloss(label)) || []) for (const gloss of group) related.add(gloss);
  return related;
}
/** a reading as it stands in a dictionary (い.きる, -ノン) as the sound itself */
const lessonReadingStem = (r) => asHiragana(String(r || '').split('.')[0]).replace(/[^ぁ-ゖー]/gu, '');
/** the same sound however it is softened or shortened inside a word: ほん ぼん ぽん, がく がっ */
const loose = (r) => asHiragana(r).normalize('NFD').replace(/[\u3099\u309a]/gu, '').replace(/っ/gu, 'つ');
/** what is heard: じゅう and ぢゅう are one answer, こう and こお too */
const heard = (r) => asHiragana(r).replace(/ぢ/gu, 'じ').replace(/づ/gu, 'ず').replace(/([おこそとのほもよろをごぞどぼぽょ])お/gu, '$1う');
const VOICED = 'かきくけこさしすせそたちつてとはひふへほ';
/** A reading heard almost right: one sound voiced or not, a long vowel or a small っ gained or lost. */
function misheard(reading, roll) {
  const chars = [...reading];
  const at = Math.floor(roll() * chars.length);
  const c = chars[at];
  const [base, mark] = c.normalize('NFD');
  if (c === 'っ' || (c === 'う' && at > 0) || c === 'ー') chars.splice(at, 1);
  else if (mark === '\u3099' && VOICED.includes(base)) chars[at] = base;
  else if (at > 0 && VOICED.includes(c)) chars[at] = roll() < 0.6 ? `${c}\u3099`.normalize('NFC') : `っ${c}`;
  else if ('ょょゅこそとのもろよごぞどぼ'.includes(c) && chars[at + 1] !== 'う') chars.splice(at + 1, 0, 'う');
  else return '';
  return chars.join('');
}

/** One question with four answers, exactly one of them right, or null when four different ones cannot be made.
 *   data: word(id) { r, m, readings, also }: `also` is every meaning known, `m` what may be asked; kanji, words (the commonest first), soundsIn(id),
 *         others(id) → every other reading the full dictionary has for this word, or null while that is not known
 *         alsoMeans(id, 'kanji'?) → what else the full dictionary says it means, once that is known
 *   roll() gives 0 up to 1. `asks` is what the answers are: reading, meaning, or both */
export function makeQuestion(node, place, data, roll) {
  const ability = abilityOf(node);
  const id = itemOf(node);
  const pick = (list) => list[Math.floor(roll() * list.length)];
  const near = data.words.slice(0, 4000);
  const options = new Map();
  let right = '';
  let face = id;
  let mark = '';
  let asks = ability === 'reading' ? 'reading' : 'meaning';
  const offer = (text, key = plainGloss(text)) => { if (text && key && !options.has(key)) options.set(key, text); };
  const offerSound = (text) => offer(text, heard(text));
  const knownFor = (w) => { const rec = data.word(w); return rec ? [...new Set([...(rec.m || []), ...(rec.also || []), ...(data.alsoMeans?.(w) || [])])] : []; };
  const fill = (make) => { for (let i = 0; i < 300 && options.size < 4; i += 1) make(i); };
  const own = (c) => [...(data.kanji[c]?.on || []), ...(data.kanji[c]?.kun || [])].map(lessonReadingStem).filter(Boolean);
  /** 良い can be said よい and いい: before a kana ending any native reading of the kanji may be a word of its own */
  const before = (w, c) => (/[ぁ-ゖ]$/u.test(w) ? (data.kanji[c]?.kun || []).map(lessonReadingStem).filter(Boolean) : []);
  /** the other readings of a word as far as anything here knows them, and whether that is all of them */
  const rest = (w) => {
    const all = data.others?.(w);
    return { all: !!all, list: [...(data.word(w)?.readings || []), ...(all || [])].map(asHiragana).filter((r) => r && r !== asHiragana(data.word(w)?.r)) };
  };

  if (kindOf(node) === 'kanji') {
    const [c, reading] = id.split('=');
    const rec = data.kanji[c];
    if (!rec) return null;
    mark = c;
    face = place === 'plain' ? c : place;
    if (ability === 'reading') {
      right = data.soundsIn(place)?.find((s) => s.char === c && s.as === reading)?.said || '';
      if (!right) return null;
      offerSound(right);
      // A partial list cannot rule out a second right answer. The app always supplies this resolver.
      const alone = [...place].length === 1;
      const { all, list } = rest(place);
      if (data.others && !all) return null;
      // 国 in 国歌 is said こっ, and こく is what it says there: neither is the other's wrong answer
      const whole = own(c).filter((o) => right.endsWith('っ') && o.length === right.length && o.startsWith(right.slice(0, -1))).map(loose);
      const mayBe = new Set(before(place, c).map(loose));
      const wrong = (s) => loose(s) !== loose(right) && !whole.includes(loose(s)) && !mayBe.has(loose(s)) && !(alone || !all ? own(c) : []).some((o) => loose(o) === loose(s)) && !list.some((r) => loose(r).includes(loose(s)));
      // this kanji's own other readings first, where they are wrong: that is the mistake people make
      for (const other of own(c)) if (options.size < 3 && other !== asHiragana(reading) && wrong(other)) offerSound(other);
      // then the same kind of reading, as long, from other kanji: a wrong answer nobody would give tells nothing
      const kun = asHiragana(reading) === reading;
      fill((i) => {
        const other = pick(data.soundsIn(pick(near)) || []);
        if (other && wrong(other.said) && (i > 200 || ((asHiragana(other.as) === other.as) === kun && [...other.said].length === [...right].length))) offerSound(other.said);
      });
    } else {
      if (!rec.m) return null;
      right = rec.m;
      offer(right);
      const labels = [right, ...knownFor(c), ...(data.alsoMeans?.(c, 'kanji') || [])];
      const mine = new Set([...labels.flatMap((m) => [...wordsOf(m)]), ...besideGloss(data, near, labels)]);
      fill(() => {
        const other = pick([...pick(near)].filter((x) => data.kanji[x]?.m && x !== c));
        const label = other && data.kanji[other].m;
        if (label && ![...wordsOf(label)].some((w) => mine.has(w)) && !labels.some((m) => closeSenses(m, label))) offer(label);
      });
    }
  } else {
    const rec = data.word(id);
    if (!rec?.m?.[0]) return null;
    const meanings = knownFor(id);
    const senses = new Set(meanings.flatMap((m) => [...wordsOf(m)]));
    // a wrong answer comes from a word written the same way (two kanji for two kanji), so it is not given away by its shape
    const shape = (w) => w.replace(/[^ぁ-ゖァ-ヾー]/gu, '字');
    // and its meaning is put the same way: a verb among verbs, a remark in brackets among others, about as long
    const verb = (m) => /^to /u.test(m);
    const marks = (m) => `${/~/u.test(m)}${/\((?:humble|polite|honorific)/u.test(m)}`;
    const form = (m) => (verb(m) !== verb(rec.m[0]) || marks(m) !== marks(rec.m[0]) ? 0 : 2 + (/\(/u.test(m) === /\(/u.test(rec.m[0])) + (Math.abs(m.length - rec.m[0].length) <= 12));
    const alike = (sameForm = false) => {
      let best = null;
      for (let i = 0; i < 80 && !(best?.score === 5); i += 1) {
        const w = pick(near);
        const like = shape(w) === shape(id);
        const score = (like ? 1 : 0) + (sameForm ? form(data.word(w)?.m?.[0] || '') : 4);
        if (!best || score > best.score) best = { w, score };
      }
      return data.word(best.w);
    };
    let related;
    const wrongMeaning = () => {
      related ??= besideGloss(data, near, meanings);
      const other = alike(true);
      return other?.m?.[0] && !related.has(plainGloss(other.m[0])) && ![...other.m, ...(other.also || [])].some((m) => [...wordsOf(m)].some((w) => senses.has(w))) &&
        !rec.m.some((m) => closeSenses(m, other.m[0])) ? other.m[0] : '';
    };
    const said = asHiragana(rec.r);
    const { all, list } = rest(id);
    if (data.others && !all && (ability === 'reading' || (ability === 'card' && rec.r && rec.r !== id))) return null;
    const sounds = data.soundsIn(id);
    const tail = asHiragana(id.match(/[ぁ-ゖァ-ヶー]*$/u)[0]);
    const native = [...(sounds || []).flatMap((at) => before(id, at.char).map((sound) => said.replace(at.said, sound))),
      ...([...id].length === [...tail].length + 1 ? before(id, id[0]).map((sound) => sound + tail) : [])];
    const valid = new Set([said, ...list, ...native, ...([...id].length === 1 ? own(id) : [])].map(heard));
    const wrongReading = (i) => {
      // the same word with one kanji read the way it is read elsewhere, once it is known that nobody says that; or with
      // the sound of another kanji; or another word of the same length; for a long word that has none, almost right
      const at = sounds && pick(sounds);
      const other = at && (all ? pick(own(at.char)) : pick(data.soundsIn(pick(near)) || [])?.said);
      // few words end in ぬ or りる: then the beginning of another word stands before this ending
      const strange = tail && i > 60 && i % 2 ? asHiragana(alike()?.r).slice(0, Math.max(1, said.length - tail.length)) + tail : '';
      const made = strange || (all && i > 120 && i <= 220) ? strange || misheard(said, roll) : other && roll() < 0.7 ? said.replace(at.said, other) : asHiragana(alike()?.r);
      return made && /^[ぁ-ゖー～]+$/u.test(made) && made.includes('～') === said.includes('～') && (made.endsWith(tail) || i > 220) && !valid.has(heard(made)) && Math.abs([...made].length - [...said].length) <= 1 ? made : '';
    };
    if (ability === 'reading') {
      right = said;
      offerSound(right);
      fill((i) => offerSound(wrongReading(i)));
    } else if (ability === 'meaning' || !rec.r || rec.r === id) {
      right = rec.m[0];
      offer(right);
      fill(() => offer(wrongMeaning()));
    } else {
      // reading and meaning together, each wrong once and both wrong once, so neither half alone gives the answer
      asks = 'both';
      right = `${said} · ${rec.m[0]}`;
      offer(right);
      fill((i) => {
        const r = wrongReading(i);
        const m = wrongMeaning();
        if (!r || !m) return;
        offer(`${r} · ${rec.m[0]}`);
        offer(`${said} · ${m}`);
        offer(`${r} · ${m}`);
      });
    }
  }
  if (options.size < 4) return null;
  const list = [...options.values()].slice(0, 4);
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(roll() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return { face, mark, right, asks, options: list };
}

const FETCH = 4; // words whose example sentences are fetched at a time, and
const FETCH_DAY = 12; // at most this many in a day: each may be a file of its own

/** host: tx, el, button(ja, en, onPress), record(), notYet(), save(rows) → true once kept, redraw(), leave(), epoch(), word(id),
 * kanji(), words(), sentences(id) → [{ ja, en, at }] with UTF-16 target offset, fetch(id) → a promise that they are, online(),
 * prepare() → a promise that others(id) knows the other readings, dayOf(at), now(), roll(), whenIdle(fn) */
export function createLearningRoom(host) {
  const { tx, el } = host;
  let engine = null;
  let state = null;
  let run = null;
  let owner = host.epoch();
  const askers = new Set();
  const fetched = new Set();
  let fetching = false;
  let fetchDay = null;

  // A switch may take place without a render, including while an old button or an idle job is queued.
  function checkOwner() {
    const epoch = host.epoch();
    if (owner === epoch) return;
    owner = epoch;
    engine = state = run = null;
    askers.clear();
    fetched.clear();
    fetching = false;
    fetchDay = null;
  }
  function active() {
    checkOwner();
    return !!run;
  }
  function onPage(action) {
    const page = run.page;
    return () => { if (active() && run.page === page) action(); };
  }

  function ready() {
    const kanji = host.kanji();
    if (engine?.kanji === kanji) return engine;
    if (!kanji || !Object.keys(kanji).length) return null;
    const words = host.words();
    if (!words.length) return null;
    const lines = new Map();
    const sentences = (id) => {
      if (!lines.has(id)) {
        const found = [];
        for (const s of host.sentences(id) || []) {
          if (typeof s?.ja !== 'string') continue;
          // Keep the host's verified token. An older source with no anchor is usable only for a unique occurrence.
          const at = s.at === undefined ? s.ja.indexOf(id) : s.at;
          if (!Number.isSafeInteger(at) || at < 0 || !s.ja.startsWith(id, at)) continue;
          if (s.at === undefined && at !== s.ja.lastIndexOf(id)) continue;
          found.push({ ...s, at });
          if (found.length === 3) break;
        }
        lines.set(id, found);
      }
      return lines.get(id);
    };
    const map = createLearningMap({ word: host.word, kanji, words, lines: (id) => sentences(id).length });
    // things no fair question can be made about: the loop is told there is no exercise for them, and goes on without
    const barred = new Set();
    const loop = createLearningLoop({ graph: map.graph, activities: (n) => (barred.has(n) ? [] : map.activities(n)), methods: (n) => (barred.has(n) ? [] : map.methods(n)), dayOf: host.dayOf });
    engine = { kanji, map, loop, barred, sentences, forget: (id) => lines.delete(id), read: createLearner(loop), data: { word: host.word, alsoMeans: host.alsoMeans, kanji, words, soundsIn: map.soundsIn, others: host.others || (() => null) } };
    prepareReadings(engine);
    return engine;
  }
  // The first render may have found only unverified readings. Invite one fresh decision once the list is ready.
  async function prepareReadings(mine) {
    if (!host.prepare || mine.started) return;
    mine.started = true;
    try { await host.prepare(); }
    catch { mine.started = false; return; } // retry on a later visit, never redraw on failure
    if (engine !== mine || owner !== host.epoch() || !mine.barred.size) return;
    mine.barred.clear();
    if (!run) host.redraw();
  }
  /** This learner's state, kept up with the record. */
  function current() {
    const e = ready();
    if (!e) return null;
    state = e.read(host.record(), { notYet: host.notYet() });
    return state;
  }
  /** The state if it takes no time to work out; otherwise it waits for a quiet moment, and whoever asked draws again. */
  function soon(then) {
    checkOwner();
    if (state && engine?.kanji === host.kanji() && engine.read.quick(host.record(), { notYet: host.notYet() })) return current();
    state = null;
    const first = !askers.size;
    askers.add(then);
    if (first) {
      const epoch = owner;
      host.whenIdle(() => {
        if (epoch !== host.epoch()) return;
        const all = [...askers];
        askers.clear();
        if (current()) for (const redraw of all) redraw?.();
      });
    }
    return null;
  }

  const said = (id) => host.word(id)?.r || '';
  /** What a learner calls it: the word, or the kanji itself, whichever of its readings is meant. */
  const nameOf = (node) => itemOf(node).split('=')[0].replace('|', '・');
  const named = (nodes) => [...new Set(nodes.map(nameOf))];
  const isWord = (node) => kindOf(node) === 'word' || kindOf(node) === 'idiom';
  /** One kanji under several words missed lately, and probably the reason: [{ kanji, reading, words }], at most `most`. */
  function causes({ since = -Infinity, most = 2, then } = {}) {
    const s = soon(then);
    if (!s) return [];
    const rows = [];
    for (const { node, under } of engine.loop.shared(s, { since })) {
      const [kanji, reading = ''] = itemOf(node).split('=');
      const words = named(under.filter(isWord));
      if (kindOf(node) !== 'kanji' || words.length < 2 || rows.some((r) => r.kanji === kanji)) continue;
      rows.push({ kanji, reading: asHiragana(reading), words });
      if (rows.length >= most) break;
    }
    return rows;
  }
  /** What became of a miss of this word or kanji made at that moment: 'proved' (since then unaided, on a later day, somewhere
   * new), 'back' (right since), or ''. */
  function standing(key, at) {
    checkOwner();
    if (!state) return '';
    const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    const rec = kind === 'kanji' ? engine.kanji[id] : null;
    const missed = ['card', 'reading', 'meaning'].map((a) => `${key}@${a}`)
      .concat([...new Set([...(rec?.on || []), ...(rec?.kun || [])].flatMap((r) => [r, r.split('.')[0]]))].map((r) => `${key}=${r}@reading`))
      .map((n) => ({ n, own: state.nodes.get(n)?.own || [] })).filter(({ own }) => own.some((e) => !e.ok));
    // this very miss, when the loop has read it; a miss it does not read (a study deck) is judged by all it knows of the word
    const exact = missed.filter(({ own }) => own.some((e) => !e.ok && e.at === at));
    const nodes = exact.length ? exact : missed;
    if (!nodes.length) return '';
    if (nodes.every(({ n }) => { const when = engine.loop.settledAt(state, n); return when !== Infinity && when > at; })) return 'proved';
    return nodes.every(({ own }) => own.at(-1).ok && own.at(-1).at > at) ? 'back' : '';
  }
  /** The next step for which a fair question can be made, with its place and its question; null when there is none. */
  function decide() {
    const s = current();
    for (let i = 0; s && i < 60; i += 1) {
      const step = engine.loop.next(s, host.now());
      if (!step) return null;
      let place = step.place || 'plain';
      if (step.do === 'teach') {
        // taught where it went wrong: in the missed word itself, when this reading is in it
        const root = itemOf(step.path[0]);
        const places = engine.map.activities(step.node)[0]?.places || ['plain'];
        const [c, reading] = itemOf(step.node).split('=');
        place = places.includes(root) || (reading && engine.map.readsIn(root, c, reading)) ? root : places[0];
      }
      const question = makeQuestion(step.node, place, engine.data, host.roll) || makeQuestion(step.node, place, engine.data, host.roll);
      if (question) return { step, place, question };
      engine.barred.add(step.node);
    }
    return null;
  }

  /** A word that was got back is proved somewhere new, and for a word that is a sentence. The app keeps no sentences until
   * they are asked for: when nothing else is left to do, a few of the words waiting are fetched, the newest first. */
  async function gather(then) {
    if (fetching || !state || !engine) return;
    const today = host.dayOf(host.now());
    // A temporary failure holds this word back for one study day, never for the whole session.
    if (fetchDay !== today) { fetchDay = today; fetched.clear(); }
    const limit = Math.min(FETCH, FETCH_DAY - fetched.size);
    if (!limit) return;
    const lastOf = (id) => state.nodes.get(id).own.at(-1);
    const waiting = [...state.open].filter((id) => kindOf(id) === 'word' && lastOf(id).ok && host.dayOf(lastOf(id).at) < today)
      .sort((a, b) => lastOf(b).at - lastOf(a).at).map(itemOf);
    const wanted = [...new Set(waiting)].filter((id) => !fetched.has(id) && host.word(id) && !engine.sentences(id).length).slice(0, limit);
    if (!wanted.length) return;
    const epoch = host.epoch();
    fetching = true;
    for (const id of wanted) fetched.add(id);
    await Promise.all(wanted.map((id) => Promise.resolve(host.fetch(id)).catch(() => {})));
    if (host.epoch() !== epoch) return;
    fetching = false;
    for (const id of wanted) {
      engine.forget(id);
      // without a connection a word is simply not asked yet, and may be fetched another time
      if (!host.online() && !engine.sentences(id).length) fetched.delete(id);
    }
    if (run) return;
    if (decide()) then?.();
    else if (host.online()) gather(then);
  }

  // ---- the door: one row at the head of the lessons, there only when there is something to look into
  function door() {
    const s = soon(host.redraw);
    if (!s) return null;
    if (host.online()) prepareReadings(engine);
    const found = decide();
    if (!found) { gather(host.redraw); return null; }
    const [cause] = causes({ most: 1 });
    if (cause) return { words: cause.words.slice(0, 4), cause: cause.kanji };
    const roots = [...s.open].map((id) => ({ id, at: s.nodes.get(id).own.findLast((e) => !e.ok).at }))
      .sort((a, b) => b.at - a.at).filter(({ id }) => kindOf(id) !== 'pair' && engine.map.activities(id).length);
    return { words: named(roots.length ? roots.map((r) => r.id) : [found.step.path[0]]).slice(0, 4), cause: '' };
  }

  // ---- a sitting
  function begin() {
    checkOwner();
    run = { steps: 0, step: null, phase: '', question: null, picked: '', results: [], at: 0, saving: false };
    advance();
  }
  function advance() {
    const found = run.steps < SITTING ? decide() : null;
    run.picked = '';
    run.question = null;
    run.step = found?.step || null;
    if (!found) { run.phase = 'end'; return draw(); }
    run.steps += 1;
    run.kept = false;
    run.place = found.place;
    run.question = found.question;
    run.phase = found.step.do === 'teach' ? 'teach' : 'ask';
    run.shown = found.step.method !== 'try';
    return draw();
  }
  /** Draws the room and puts the keyboard where the learner goes on from. */
  const draw = () => {
    host.redraw();
    if (!active()) return;
    const here = run.phase === 'end' ? 'cause-title' : run.phase === 'teach' ? (run.shown ? 'cause-ask' : 'cause-show') : run.picked && !run.saving ? 'cause-next' : 'cause-prompt';
    document.getElementById(here)?.focus({ preventScroll: true });
  };
  function answer(option) {
    if (run.picked || run.saving) return;
    run.picked = option;
    const ok = option === run.question.right;
    const { step, place } = run;
    run.at = Math.max(host.now(), run.at + 2);
    run.row = loopRow(run.at, step.node, ok, { method: step.do === 'teach' ? step.method : '', place });
    run.results = run.results.filter((r) => r.node !== step.node).concat({ node: step.node, ok, place, taught: step.do === 'teach' });
    keep();
  }
  /** The answer is kept as soon as it is given; the next question is chosen from the kept record. */
  async function keep() {
    const mine = run;
    run.saving = true;
    draw();
    if (!active() || run !== mine) return;
    let kept;
    try { kept = await host.save([mine.row]); }
    catch { kept = false; }
    if (!active() || run !== mine) return;
    run.saving = false;
    run.kept = kept;
    draw();
  }
  function goOn() {
    if (run.saving) return;
    if (!run.kept) return void keep();
    advance();
  }

  // ---- the screen
  const line = (cls, text) => el('p', cls, text);
  /** The studied kanji stands in the one red, inside the word it is met in. */
  function front(text, mark, reading = '') {
    const box = el('div', 'review-front cause-front');
    for (const c of text) {
      const span = document.createElement('span');
      span.textContent = c;
      if (mark && c === mark && text !== mark) span.className = 'cause-mark';
      box.append(span);
    }
    if (reading) box.dataset.lessonSay = reading;
    return box;
  }
  function purpose(step) {
    const root = nameOf(step.path[0]);
    if (step.do === 'ask') return step.node === step.path[0] ? tx(`「${root}」をもう一度`, `${root} once more`) : tx(`「${root}」のどこでつまずいたか`, `Finding what made you miss ${root}`);
    if (step.do === 'teach') return step.node === step.path[0] ? tx(`「${root}」を覚える`, `Learning ${root}`) : tx(`「${root}」に足りなかったもの`, `What was missing in ${root}`);
    if (step.do === 'return') return tx(`「${root}」に戻る`, `Back to ${root}`);
    return tx('前につまずいたものを、ちがう場面で', 'You missed this before. Now somewhere new');
  }
  function prompt(node, q) {
    const ability = abilityOf(node);
    if (kindOf(node) === 'kanji') {
      if (ability === 'reading') return q.face === q.mark ? tx('どう読む？', 'How is it read?') : tx(`「${q.mark}」は、ここでどう読む？`, `How is ${q.mark} read here?`);
      return tx(`「${q.mark}」の意味は？`, `What does ${q.mark} mean?`);
    }
    if (q.asks === 'reading') return tx('どう読む？', 'How is it read?');
    if (q.asks === 'meaning') return tx('意味は？', 'What does it mean?');
    return tx('読みと意味は？', 'Which reading and meaning?');
  }
  /** Everything a thing has to say for itself, shown whole. */
  function facts(node, place) {
    const out = [];
    const id = itemOf(node);
    if (kindOf(node) === 'kanji') {
      const [c, reading] = id.split('=');
      const rec = engine.data.kanji[c];
      if (reading) {
        out.push(front(place, c, said(place)), el('div', 'review-reading', said(place)));
        const here = engine.map.soundsIn(place)?.find((s) => s.char === c && s.as === reading)?.said || asHiragana(reading);
        out.push(line('review-sense', tx(`${c} は「${here}」`, `${c} is read ${here}`)));
        if (host.word(place)?.m?.[0]) out.push(line('review-sense', host.word(place).m[0]));
      } else {
        out.push(front(c, ''), line('review-sense', rec.m));
        for (const w of engine.map.places(node).slice(0, 2)) out.push(line('gloss', `${w}（${said(w)}） ${host.word(w)?.m?.[0] || ''}`));
      }
      return out;
    }
    const rec = host.word(id);
    out.push(front(id, '', rec.r));
    if (rec.r && rec.r !== id) out.push(el('div', 'review-reading', rec.r));
    const sounds = engine.map.soundsIn(id);
    if (sounds?.length > 1) out.push(line('gloss', sounds.map((s) => `${s.char} ${s.said}`).join('　')));
    for (const m of rec.m.slice(0, 3)) out.push(line('review-sense', m));
    if (rec.note) out.push(line('gloss', { hon: tx('尊敬語', 'honorific: about what others do'), hum: tx('謙譲語', 'humble: about oneself, before others'), pol: tx('丁寧語', 'polite') }[rec.note]));
    return out;
  }
  function sentenceOf(node, place) {
    if (!/^line\d$/u.test(place) || kindOf(node) === 'kanji') return null;
    return engine.sentences(itemOf(node))[Number(place.slice(4)) - 1] || null;
  }

  function render(main) {
    if (!active()) return;
    run.page = {};
    const box = el('section', 'cause-room');
    box.dataset.japaneseLookup = 'off';
    box.dataset.phase = run.phase;
    main.append(box);
    if (run.phase === 'end') return renderEnd(box);
    const { step } = run;
    box.append(line('card-kind', purpose(step)));
    const face = el('div', 'review-face');
    box.append(face);
    if (run.phase === 'teach') {
      if (!run.shown) {
        const q = kindOf(step.node) === 'kanji' && itemOf(step.node).includes('=') ? { face: run.place, mark: itemOf(step.node).split('=')[0] } : { face: itemOf(step.node).split('=')[0], mark: kindOf(step.node) === 'kanji' ? itemOf(step.node) : '' };
        face.append(front(q.face, q.mark), line('gloss', tx('まず自分で言ってみて。それから答えを見る。', 'Say it to yourself first. Then look.')));
        box.append(host.button('答えを見る', 'Show me', onPage(() => { run.shown = true; draw(); }), 'cause-show'));
        return;
      }
      if (step.method === 'words') {
        const [c, reading] = itemOf(step.node).split('=');
        face.append(line('review-sense', tx(`${c} を「${asHiragana(reading)}」と読むことば`, `Words where ${c} is read ${asHiragana(reading)}`)));
        for (const w of [...new Set([run.place, ...engine.map.places(step.node)])].slice(0, 3)) {
          face.append(front(w, c, said(w)), el('div', 'review-reading', said(w)), line('gloss', host.word(w)?.m?.[0] || ''));
        }
      } else face.append(...facts(step.node, run.place));
      box.append(host.button('聞いてみて', 'Now ask me', onPage(() => { run.phase = 'ask'; draw(); }), 'cause-ask'));
      return;
    }
    const q = run.question;
    const sentence = sentenceOf(step.node, run.place);
    if (sentence) {
      const { at } = sentence;
      const text = el('p', 'cause-sentence');
      const word = document.createElement('b');
      word.className = 'cause-mark';
      word.textContent = q.face;
      text.append(sentence.ja.slice(0, at), word, sentence.ja.slice(at + q.face.length));
      face.append(text);
      if (run.picked && sentence.en) face.append(line('gloss', sentence.en));
    } else face.append(front(q.face, q.mark, run.picked && kindOf(step.node) !== 'kanji' ? said(q.face) : ''));
    const what = el('h2', 'cause-prompt', prompt(step.node, q));
    what.id = 'cause-prompt';
    what.tabIndex = -1;
    box.append(what);
    const list = el('div', 'lesson-options');
    for (const option of q.options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lesson-option';
      b.textContent = option;
      if (run.picked) {
        b.disabled = true;
        if (option === q.right) b.classList.add('right');
        else if (option === run.picked) b.classList.add('wrong');
      } else b.addEventListener('click', onPage(() => answer(option)));
      list.append(b);
    }
    box.append(list);
    if (run.picked) {
      const retry = !run.saving && !run.kept;
      const next = host.button(retry ? '保存をやり直す' : 'つぎへ', retry ? 'Retry save' : 'Next', onPage(goOn), 'cause-next');
      next.disabled = run.saving;
      box.append(next);
    }
  }
  function renderEnd(box) {
    const title = el('h1', 'view-title', tx('ここまで', 'That’s it for now'));
    title.id = 'cause-title';
    title.tabIndex = -1;
    box.append(title);
    const taught = run.results.filter((r) => r.taught);
    if (taught.length) box.append(line('gloss', tx('覚えたものは、別の日に、ちがう場面でもう一度出ます。', 'What you learned comes back on another day, somewhere new.')));
    const list = el('div', 'lesson-enroll');
    // one line for each thing met, however many ways it was asked: right when every last answer about it was right
    const met = new Map();
    for (const r of run.results) {
      const [id] = itemOf(r.node).split('=');
      const seen = met.get(id);
      met.set(id, { ...(abilityOf(r.node) === 'reading' ? r : seen || r), ok: r.ok && seen?.ok !== false });
    }
    for (const { node, ok, place } of met.values()) {
      const [id, reading] = itemOf(node).split('=');
      const row = el('div', 'lesson-enroll-row');
      row.append(el('span', `lesson-enroll-mark${ok ? ' right' : ' wrong'}`, ok ? '○' : '×'), el('span', 'lesson-enroll-word', id));
      const more = reading ? `${asHiragana(reading)} · ${place}` : kindOf(node) === 'kanji' ? engine.data.kanji[id]?.m : [said(id), host.word(id)?.m?.[0]].filter((x) => x && x !== id).join(' · ');
      row.append(el('span', 'cause-fact', more || ''));
      list.append(row);
    }
    if (run.results.length) box.append(list);
    if (run.steps >= SITTING && decide()) box.append(host.button('もう少し', 'A few more', onPage(begin), 'cause-more'));
    box.append(host.button('レッスン一覧へ', 'Back to lessons', onPage(() => { run = null; host.leave(); }), 'cause-done'));
  }

  return Object.freeze({ causes, standing, door, begin, render, active, stop: () => { run = null; } });
}
