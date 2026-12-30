/** The learning loop: one algorithm for every learner, every level and every part of Bunki.
 *
 * It knows no learner, no topic and no level. It is given a log of what one learner did, a graph that says what rests
 * on what, the exercises that exist, and the ways of teaching that exist. From these alone it answers two questions:
 * what does this learner's evidence say, and what is worth doing next.
 *
 *   1  something fails                      an answer in the log
 *   2  why could that be?                   blame(): each thing it rests on, the thing itself, or a slip
 *   3  ask what tells the causes apart      ask: the exercise with the most information for its time
 *   4  the cause has causes of its own      the same step again, one level down
 *   5  mend it and come back                teach → return, to the task that failed first, unless more is likely missing
 *   6  prove it                             later, without help: once somewhere new, or in review on three days in a row
 *   7  did the teaching work?               only step 6 counts for or against a way of teaching
 *   8  decide better next time              the next decision reads the same log
 *
 * The log is the only memory. Everything here is worked out from it, so an answer taken back leaves no trace, entries
 * may arrive in any order, and two learners share nothing but this file.
 *
 * What it never does: write a grade or a review date, call a model, read a clock, store anything, or let a belief fall
 * because time has passed. Forgetting belongs to the scheduler; this file is about causes. Its numbers (RULES) are
 * starting values, not findings. */

/** where every ordinary review takes place (learning-map.mjs) */
const REVIEW = 'review';
export const RULES = Object.freeze({
  slip: 0.1, // something known is still missed this often
  start: 0.5, // belief in something never tried, unless the graph says otherwise
  recent: 0.75, // each newer answer makes the ones before it weigh this much
  keep: 12, // answers looked back on, per thing
  sameDay: 0.15, // right on the day it was taught or looked up says little about tomorrow
  sure: 0.7, // above this, mend without asking: a question costs about a third of a lesson
  taught: 0.7, // how far one teaching that did not hold moves suspicion off the thing itself
  back: 0.5, // once a cause is mended, back to the task when the rest is at least this likely to be in place
  doubt: 0.12, // below this, a cause is not worth a question
  own: 8, // answers after which a learner's own record outweighs the general starting belief
  map: 5, // answers after which what was seen of a kind of link outweighs what the graph says of it
  rest: 3, // failures of one thing in a day before it is left until another day
  steady: 3, // later days right in review without help, one after the other, that make a failure good
  matter: 0.3, // a shared cause counts when at least this much of the task hangs on it
  holds: 0.5, // a whole hangs this much on a part: it vouches for the part, and showing the one shows the other
  consider: 15, // how many difficulties that something can be done about are weighed at once, the newest first
  poolCap: 10, // other learners' results never weigh more than this many of one's own
  trials: 8, // results a way of teaching needs before anything is said about it
  better: 0.95, // and how sure it must be
});

export const HELP = Object.freeze(['none', 'hint', 'shown']);
const TYPES = new Set(['answer', 'taught', 'seen', 'withdrawn']);

const clamp = (p) => Math.min(0.98, Math.max(0.02, p));
const logit = (p) => Math.log(clamp(p) / (1 - clamp(p)));
const chance = (l) => 1 / (1 + Math.exp(-l));
const given = (v) => typeof v === 'string' && v !== '';
/** At the same moment the row of the log decides: o9 stands before o10. */
const byRow = (a, b) => {
  const [, kind, row] = /^(\D*)(\d*)/u.exec(a);
  const [, other, next] = /^(\D*)(\d*)/u.exec(b);
  return (kind === other && row - next) || (a < b ? -1 : a > b ? 1 : 0);
};
const byTime = (a, b) => a.at - b.at || byRow(a.id, b.id);
/** A sorted copy, made in parts of about `most`: runs of that length are sorted, then merged two by two. */
export function* sortedInParts(list, compare, most = Infinity) {
  if (list.length <= most) return [...list].sort(compare);
  let runs = [];
  for (let i = 0; i < list.length; i += most) {
    if (i > 0) yield;
    const run = list.slice(i, i + most).sort(compare);
    // what is in order already stays one run
    if (runs.length && compare(runs.at(-1).at(-1), run[0]) <= 0) for (const item of run) runs.at(-1).push(item);
    else runs.push(run);
  }
  let done = 0;
  while (runs.length > 1) {
    const merged = [];
    for (let r = 0; r < runs.length; r += 2) {
      const a = runs[r], b = runs[r + 1] || [], out = [];
      for (let i = 0, j = 0; i < a.length || j < b.length;) {
        if (done++ % most === 0) yield;
        out.push(j >= b.length || (i < a.length && compare(a[i], b[j]) <= 0) ? a[i++] : b[j++]);
      }
      merged.push(out);
    }
    runs = merged;
  }
  return runs[0];
}
const thingOf = (node) => node.slice(0, node.lastIndexOf('@'));
export const classOf = (node) => `${node.slice(0, node.indexOf(':'))}@${node.slice(node.lastIndexOf('@') + 1)}`;

/** One entry of the log, or a refusal that names what is wrong with it. */
export function parseEvent(raw) {
  const bad = (why) => {
    throw new TypeError(`learning event: ${why}`);
  };
  if (!raw || typeof raw !== 'object') bad('not an object');
  if (!given(raw.id) || !Number.isFinite(raw.at) || !TYPES.has(raw.type)) bad('id, at and type are required');
  if (raw.type === 'withdrawn') return given(raw.of) ? raw : bad('names what it withdraws');
  if (!/^[a-z]+:.+@[a-z]+$/u.test(raw.node || '')) bad(`a node is kind:item@ability, got ${raw.node}`);
  if (raw.type === 'answer') {
    if (typeof raw.ok !== 'boolean') bad('an answer is right or wrong');
    if (!HELP.includes(raw.help)) bad('an answer says what help there was');
    if (!given(raw.place)) bad('an answer says where it was given');
  }
  if (raw.type === 'taught' && !given(raw.method)) bad('teaching names its method');
  return raw;
}

/** A small seeded generator: the same evidence always leads to the same choice, so a decision can be replayed. */
function dice(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gamma(shape, roll) {
  if (shape < 1) return gamma(shape + 1, roll) * roll() ** (1 / shape);
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(2 * Math.PI * roll());
    const v = (1 + c * x) ** 3;
    if (v > 0 && Math.log(1 - roll()) < (x * x) / 2 + d - d * v + d * Math.log(v)) return d * v;
  }
}
const draw = ({ a, b }, roll) => {
  const x = gamma(a, roll);
  return x / (x + gamma(b, roll));
};

/** The algorithm, for one graph and one set of rooms. It holds no learner.
 *   graph.parts(node)      [{ node, need }]: what it rests on; need 0–1 is how badly it fails without it
 *   graph.start?(node)     belief before any evidence
 *   graph.alone?(node)     chance that it is missing by itself with everything under it in place; 1 - start when not said
 *   activities(node)       [{ id, guess, seconds, places }]: exercises that ask for exactly this node
 *   methods(node)          [{ id }]: ways it can be taught here; one of them may be { id: 'none' }, leaving it alone
 *   dayOf(at)              the study day of an instant
 *   pool                   { class: { method: { ok, n } } }: anonymous results of other learners, if there are any */
export function createLearningLoop({ graph, activities, methods, dayOf, pool = {}, rules = {} }) {
  const R = { ...RULES, ...rules };
  const partsOf = new Map();
  const parts = (node) => {
    if (!partsOf.has(node)) partsOf.set(node, graph.parts(node).filter((p) => p.node !== node && p.need > 0));
    return partsOf.get(node);
  };

  const empty = () => ({ entries: new Map(), conflicts: new Set(), nodes: new Map(), open: new Set(), withdrawn: new Set(), tally: {}, base: {}, links: {}, rate: {} });
  const nodeOf = (state, id) => {
    let n = state.nodes.get(id);
    if (!n) state.nodes.set(id, (n = { own: [], hints: [], taught: [], seen: [], over: [], wholes: [], same: [], judged: [], first: null, linked: [] }));
    return n;
  };
  const insert = (list, item) => {
    let i = list.length;
    while (i > 0 && byTime(list[i - 1], item) > 0) i -= 1;
    if (i === list.length) list.push(item);
    else list.splice(i, 0, item);
  };
  const remove = (list, id) => {
    const i = list.findIndex((x) => x.id === id);
    if (i >= 0) list.splice(i, 1);
  };

  /** Everything a task rests on, down to three layers: `need` is how much of the task hangs on it. The graph never
   * changes, so this is worked out once for each task and not again for each answer. */
  const beneathOf = new Map();
  function beneath(node) {
    if (beneathOf.has(node)) return beneathOf.get(node);
    const found = [];
    const seen = new Set([node]);
    const down = (whole, strength, depth) => {
      for (const p of parts(whole)) {
        if (seen.has(p.node)) continue;
        seen.add(p.node);
        const need = strength * p.need;
        found.push({ part: p.node, need, by: classOf(whole) });
        if (depth < 2) down(p.node, need, depth + 1);
      }
    };
    down(node, 1, 0);
    beneathOf.set(node, found);
    return found;
  }
  /** Files an answer with everything the task rests on. */
  function spread(event, change) {
    for (const { part, need, by } of beneath(event.node)) change(part, { id: event.id, at: event.at, ok: event.ok, place: event.place, need, by, of: event.node });
  }
  const counts = (event) => event.type === 'answer' && event.help !== 'shown' && !(event.help === 'hint' && event.ok);

  /** Adds one entry. The state is this learner's alone; it is changed in place and returned. */
  function apply(state, raw) {
    const parsed = parseEvent(raw);
    const event = parsed.type === 'answer' && parsed.help === 'none' && Number.isFinite(parsed.readingShownAt) &&
      dayOf(parsed.readingShownAt) === dayOf(parsed.at) ? { ...parsed, help: 'hint' } : parsed;
    if (state.conflicts.has(event.id)) return state;
    const prior = state.entries.get(event.id);
    if (prior) {
      // Identical retransmissions are harmless. No arrival order can decide which conflicting payload to trust.
      const keys = Object.keys(prior);
      if (keys.length === Object.keys(event).length && keys.every((k) => Object.hasOwn(event, k) && prior[k] === event[k])) return state;
      state.entries.delete(event.id);
      state.conflicts.add(event.id);
      return waiting ? state : replayUncontested(state);
    }
    if (event.type === 'withdrawn') {
      state.entries.set(event.id, event);
      if (state.withdrawn.has(event.of)) return state;
      state.withdrawn.add(event.of);
      const gone = state.entries.get(event.of);
      if (gone && gone.type !== 'withdrawn') unfile(state, gone);
      return state;
    }
    state.entries.set(event.id, event);
    if (!state.withdrawn.has(event.id)) file(state, event);
    return state;
  }
  /** How often this learner gets things of this kind right at all: one more miss says little to someone who misses much. */
  function pace(state, event, sign) {
    const r = (state.rate[classOf(event.node)] ??= { ok: 0, n: 0 });
    r.n += sign;
    r.ok += event.ok ? sign : 0;
    if (r.n === 0) delete state.rate[classOf(event.node)];
  }
  const missRate = (state, node) => {
    const r = state.rate[classOf(node)] || { ok: 0, n: 0 };
    return Math.min(0.9, Math.max(0.05, (r.n - r.ok + 1.2) / (r.n + 4)));
  };
  let waiting = null;
  function touch(state, id) {
    if (waiting) return void waiting.add(id);
    const n = nodeOf(state, id);
    if (n.own.length && opened(state, id, n)) state.open.add(id);
    else state.open.delete(id);
    // the first answer on each thing, before any teaching: what this learner tends to bring to things of this kind
    const first = n.own.length && lastHelp(n, n.own[0].at) === -Infinity ? n.own[0].ok : null;
    if (first !== n.first) {
      const base = (state.base[classOf(id)] ??= { ok: 0, n: 0 });
      if (n.first !== null) { base.n -= 1; base.ok -= n.first ? 1 : 0; }
      if (first !== null) { base.n += 1; base.ok += first ? 1 : 0; }
      if (base.n === 0) delete state.base[classOf(id)];
      n.first = first;
    }
    link(state, id, n);
    if (!n.taught.length && !n.judged.length) return;
    // the tally of what teaching led to follows this one thing; the others stand as they are
    const kind = classOf(id);
    const methodsHere = state.tally[kind] ??= {};
    for (const [list, sign] of [[n.judged, -1], [(n.judged = trials(state, id, n)), 1]]) {
      for (const { method, ok } of list) {
        const row = methodsHere[method] ??= { ok: 0, n: 0 };
        row.n += sign;
        row.ok += ok ? sign : 0;
        if (row.n === 0) delete methodsHere[method];
      }
    }
    if (!Object.keys(methodsHere).length) delete state.tally[kind];
  }
  /** Does the whole really fail without this part? Asked by itself, a part turned out missing or fine; how had the
   * wholes it stands in gone until then? The word whose failure led to the question is left out, all of it: it is why we asked. */
  function link(state, id, n) {
    const adjust = (l, sign) => {
      const key = `${l.by}>${classOf(id)}`;
      const row = state.links[key] ??= { missing: { ok: 0, n: 0 }, fine: { ok: 0, n: 0 } };
      row[l.was].n += sign;
      row[l.was].ok += l.ok ? sign : 0;
      if (row.missing.n === 0 && row.fine.n === 0) delete state.links[key];
    };
    for (const l of n.linked) adjust(l, -1);
    n.linked = [];
    if (n.first === null || !n.hints.length) return;
    const asked = n.own[0];
    const why = n.hints.findLast((h) => !h.ok && byTime(h, asked) < 0);
    // One witness per distinct word, strictly before the first check.
    // Its later outcomes cannot establish what the learner lacked then.
    const heard = new Set(why ? [thingOf(why.of)] : []);
    for (let i = n.hints.length - 1; i >= 0; i -= 1) {
      const h = n.hints[i];
      if (!h.by || byTime(h, asked) >= 0 || heard.has(thingOf(h.of)) || state.entries.get(h.id)?.observedOnly) continue;
      heard.add(thingOf(h.of));
      n.linked.push({ by: h.by, was: n.first ? 'fine' : 'missing', ok: h.ok });
    }
    for (const l of n.linked) adjust(l, 1);
  }
  /** How badly the whole fails without the part: the graph's word for it, moved by what this learner's answers show. */
  function need(state, whole, p) {
    const l = state.links[`${classOf(whole)}>${classOf(p.node)}`];
    if (!l?.missing.n) return p.need;
    const fine = (l.fine.ok + 1) / (l.fine.n + 2);
    const without = (l.missing.ok + 0.5) / (l.missing.n + 2);
    const shown = Math.max(0, Math.min(1, 1 - without / fine));
    return (p.need * R.map + shown * l.missing.n) / (R.map + l.missing.n);
  }
  /** Showing a thing shows the parts it hangs on. Help with any of them is help with every whole that rests on it, and
   * with every part a whole was to vouch for. */
  function helped(state, event, change) {
    const shown = [event.node];
    spread({ ...event, ok: true }, (part, hint) => {
      if (hint.need < R.holds) return;
      change(nodeOf(state, part).over);
      shown.push(part);
    });
    // in a replay every whole that was answered, and all it rests on, is waiting already
    if (waiting) return shown.forEach((id) => waiting.add(id));
    // each thing once, however many wholes lead to it: a common kanji stands under hundreds that share their parts
    const near = new Set();
    const wholes = new Set();
    const vouched = (id) => { for (const { part } of beneath(id)) if (state.nodes.get(part)?.wholes.length) near.add(part); };
    for (const id of shown) {
      near.add(id);
      for (const { of: whole } of state.nodes.get(id).hints) {
        if (wholes.has(whole)) continue;
        wholes.add(whole);
        near.add(whole);
        // Help can disqualify this whole as a witness for a different part.
        vouched(whole);
      }
      vouched(id);
    }
    for (const id of near) touch(state, id);
  }
  function file(state, event) {
    const n = nodeOf(state, event.node);
    if (event.type === 'taught' || event.type === 'seen' || !counts(event)) {
      insert(event.type === 'taught' ? n.taught : n.seen, event);
      helped(state, event, (over) => insert(over, event));
    } else {
      insert(n.own, event);
      pace(state, event, 1);
      spread(event, (part, hint) => {
        const m = nodeOf(state, part);
        insert(m.hints, hint);
        if (event.ok) insert(m.wholes, hint);
        if (thingOf(part) === thingOf(event.node)) insert(m.same, hint);
        touch(state, part);
      });
    }
    touch(state, event.node);
  }
  function unfile(state, event) {
    const n = nodeOf(state, event.node);
    for (const list of [n.own, n.taught, n.seen]) remove(list, event.id);
    if (counts(event)) {
      pace(state, event, -1);
      spread(event, (part) => {
        const m = nodeOf(state, part);
        remove(m.hints, event.id);
        remove(m.wholes, event.id);
        remove(m.same, event.id);
        touch(state, part);
      });
    } else helped(state, event, (over) => remove(over, event.id));
    touch(state, event.node);
  }
  // Rebuild only on a collision, including when the disputed event had withdrawn another answer.
  // The surviving entries are unique by construction. Keep the disputed ids to ignore later retries.
  function* uncontested(state, most) {
    const { conflicts } = state;
    return Object.assign(state, yield* replaying(state.entries.values(), most), { conflicts });
  }
  const replayUncontested = (state) => uncontested(state).next().value;
  /** A whole log at once: the same state as adding its entries one by one, worked out once per thing at the end. It comes
   * in parts of about `most` entries, so that a page can answer whoever is using it before it asks for the next one. */
  function* replaying(events, most = Infinity) {
    const state = empty();
    const ids = new Set();
    const list = yield* sortedInParts([...events], byTime, most);
    for (let i = 0; i < list.length;) {
      if (i > 0) yield;
      waiting = ids;
      try { for (const end = Math.min(list.length, i + most); i < end; i += 1) apply(state, list[i]); }
      finally { waiting = null; }
    }
    if (state.conflicts.size) return yield* uncontested(state, most);
    let part = 0;
    for (const id of ids) {
      // what thousands of answers speak about takes as long as many things few speak about
      part += 1 + (state.nodes.get(id)?.hints.length || 0) / 50;
      if (part > most) { yield; part = 0; }
      touch(state, id);
    }
    return state;
  }
  const replay = (events) => replaying(events).next().value;

  // ---- what the evidence says
  const lastHelp = (n, at) => {
    let last = -Infinity;
    for (const list of [n.taught, n.seen, n.over]) for (let i = list.length - 1; i >= 0; i -= 1) if (list[i].at <= at) { last = Math.max(last, list[i].at); break; }
    return last;
  };
  const helpedOnAnswerDay = (n, at) => {
    const help = lastHelp(n, at);
    return help > -Infinity && dayOf(help) === dayOf(at);
  };
  function weigh(state, n, except) {
    let l = 0;
    let rank = 0;
    for (let i = n.own.length - 1; i >= 0 && rank < R.keep; i -= 1) {
      const e = n.own[i];
      const guess = clamp(e.guess ?? 0.05);
      const slip = clamp(e.slip ?? R.slip);
      const fresh = helpedOnAnswerDay(n, e.at) ? R.sameDay : 1;
      const says = e.ok ? fresh * Math.log((1 - slip) / guess) : Math.log(slip / (1 - guess));
      l += R.recent ** rank * says;
      rank += 1;
    }
    return l + around(state, n, except);
  }
  /** What the tasks around it say: is their pattern of right and wrong likelier if this were missing? Each task speaks
   * once, by its latest answer, so one hard word asked ten times is not ten witnesses. */
  function around(state, n, except) {
    let l = 0;
    const heard = new Set();
    for (let i = n.hints.length - 1; i >= 0 && heard.size < R.keep; i -= 1) {
      const h = n.hints[i];
      if (h.id === except) continue;
      const item = thingOf(h.of);
      if (heard.has(item)) continue;
      heard.add(item);
      const usual = missRate(state, h.of);
      const without = h.need + (1 - h.need) * usual;
      l -= h.ok ? Math.log((1 - Math.min(0.97, without)) / (1 - usual)) : Math.log(without / usual);
    }
    return l;
  }
  /** Belief before this thing was ever tried: the general one, moved by how this learner does with things of its kind. */
  function startOf(state, id) {
    const general = graph.start?.(id) ?? R.start;
    const base = state.base[classOf(id)];
    return base?.n ? (general * R.own + base.ok) / (R.own + base.n) : general;
  }
  /** How likely it is that the learner has this, by their own answers and by the wholes it stands in. */
  function belief(state, id, except) {
    const n = state.nodes.get(id);
    if (!n) return startOf(state, id);
    return chance(weigh(state, n, except) + logit(startOf(state, id)));
  }

  /** The last time any of the answer was shown: this thing itself, or a part it cannot do without. A word is no more
   * unaided when one of its kanji has just been taught than when the word has. */
  function helpWith(state, id, at) {
    let last = -Infinity;
    const down = (node, strength, depth) => {
      const n = state.nodes.get(node);
      if (n) last = Math.max(last, lastHelp(n, at));
      if (depth < 3) for (const p of parts(node)) if (strength * p.need >= R.matter) down(p.node, strength * p.need, depth + 1);
    };
    down(id, 1, 0);
    return last;
  }
  // An earlier prompt consumes its place even when help kept it out of the answer history.
  const freshPlace = (n, e) => ![n.own, n.seen].some((list) =>
    list.some((x) => x.place === e.place && byTime(x, e) < 0));
  /** Unaided, on a later day than any help, and somewhere this had not been met. */
  function proves(state, n, e) {
    if (!e.ok || e.observedOnly || e.help !== 'none') return false;
    const help = helpWith(state, e.node, e.at);
    const lastMiss = n.own.findLast((x) => !x.ok && byTime(x, e) < 0);
    const day = dayOf(e.at);
    if (help > -Infinity && dayOf(help) >= day) return false;
    if (lastMiss && dayOf(lastMiss.at) >= day) return false;
    return freshPlace(n, e);
  }
  /** Or it has simply held: right in review without help on several later days, one after the other. A review card asks for
   * the reading and the meaning of its word, so it counts for both. It does not count for a kanji in the word: a word can
   * be right by heart. Nor does a question with answers to choose from, asked again where it was asked before. */
  function steadyAt(state, n, miss) {
    let last = dayOf(miss.at);
    let days = 0;
    const later = [...n.own, ...n.same].filter((e) => byTime(e, miss) > 0).sort(byTime);
    for (const { id, at, ok } of later) {
      const e = state.entries.get(id);
      const day = dayOf(at);
      if (!ok) { days = 0; last = day; }
      if (!ok || day <= last || e.place !== REVIEW || e.observedOnly || e.help !== 'none') continue;
      const help = helpWith(state, e.node, at);
      if (help > -Infinity && dayOf(help) >= day) continue;
      last = day;
      days += 1;
      if (days >= R.steady) return at;
    }
    return Infinity;
  }
  /** When its last failure was made good, by its own answers or by a whole that cannot do without it: Infinity while it is
   * open, null when it never failed. */
  function settledAt(state, id, n = state.nodes.get(id)) {
    const miss = n?.own.findLast((e) => !e.ok);
    if (!miss) return null;
    const own = n.own.find((e) => byTime(e, miss) > 0 && proves(state, n, e));
    const whole = n.wholes.find((e) => {
      if (e.need < R.holds) return false;
      const day = dayOf(e.at);
      if (day <= dayOf(miss.at)) return false;
      // the learner's own word on a review card says the word was right, not that this part of it was
      if (state.entries.get(e.id).place === REVIEW && thingOf(e.of) !== thingOf(id)) return false;
      const help = helpWith(state, id, e.at);
      return (help === -Infinity || day > dayOf(help)) && proves(state, state.nodes.get(e.of), state.entries.get(e.id));
    });
    return Math.min(own?.at ?? Infinity, whole?.at ?? Infinity, steadyAt(state, n, miss));
  }
  const opened = (state, id, n) => settledAt(state, id, n) === Infinity;

  /** The competing explanations of the last failure, likeliest first. Several can be true at once, so they need not add
   * up to one: each is the chance that this is missing, given that the whole failed. `slip`: nothing is missing. */
  function blame(state, id) {
    const n = state.nodes.get(id);
    const miss = n?.own.findLast((e) => !e.ok);
    if (!miss) return [];
    // the thing itself is judged by what it has managed before. Its failures are not held against it while its parts
    // could explain them: the parts clear or incriminate themselves when they are asked
    const before = n.own.slice(-R.keep).filter((e) => e.ok && byTime(e, miss) < 0 && !helpedOnAnswerDay(n, e.at));
    // taught already and failing still: then it is less likely to be the thing itself, and what lies under it comes up
    const already = n.taught.filter((t) => byTime(t, miss) < 0).length;
    const general = 1 - (graph.alone?.(id) ?? 1 - (graph.start?.(id) ?? R.start));
    // The likelihood below already conditions on this miss. Do not also
    // include the very same event in the part's prior via spread().
    const rows = parts(id).map((p) => ({ cause: 'part', node: p.node, u: need(state, id, p) * (1 - (mended(state, p.node, miss) ? 0.95 : belief(state, p.node, miss.id))) }));
    rows.push({ cause: 'itself', node: id, u: 1 - chance(logit(general) + before.length * 0.7 + Math.min(4, already) * R.taught) });
    const lastOk = n.own.findLast((e) => e.ok);
    const misses = n.own.filter((e) => !e.ok && (!lastOk || byTime(e, lastOk) > 0)).length || 1;
    const slip = (miss.slip ?? R.slip) ** misses;
    const caught = 1 - (miss.guess ?? 0.05);
    const none = rows.reduce((p, r) => p * (1 - r.u), 1);
    // a part that was found missing explains the failure: the rest are as likely as they were on their own, no more
    if (found(state, id, miss)) return rows.map(({ u, ...r }) => ({ ...r, p: u })).sort((x, y) => y.p - x.p || (x.node < y.node ? -1 : 1));
    const failed = slip * none + caught * (1 - none);
    return [...rows.map(({ u, ...r }) => ({ ...r, p: Math.min(1, (u * caught) / failed) })), { cause: 'slip', node: id, p: (slip * none) / failed }]
      .sort((x, y) => y.p - x.p || (x.node < y.node ? -1 : 1));
  }
  /** A part that failed by itself when it was asked after the whole had failed, and has been mended since. */
  const found = (state, id, miss) => parts(id).some((p) => {
    const m = state.nodes.get(p.node);
    return m && mended(state, p.node, miss) && m.own.some((e) => !e.ok && byTime(e, miss) > 0);
  });
  /** Taught, or answered right by itself, since that failure. */
  function mended(state, id, miss) {
    const n = state.nodes.get(id);
    if (!n) return false;
    const last = n.own.at(-1);
    if (last && byTime(last, miss) > 0) return last.ok || n.taught.some((t) => byTime(t, last) > 0);
    return n.taught.some((t) => byTime(t, miss) > 0);
  }

  // ---- what to do next
  const bits = (p) => (p <= 0 || p >= 1 ? 0 : -p * Math.log2(p) - (1 - p) * Math.log2(1 - p));
  /** How many open difficulties a thing stands under: a question about it is worth asking once for each of them. */
  function reachOf(state, roots) {
    const reach = new Map();
    for (const id of roots) {
      const seen = new Set([id]);
      const down = (whole, depth) => {
        for (const p of parts(whole)) {
          if (seen.has(p.node)) continue;
          seen.add(p.node);
          reach.set(p.node, (reach.get(p.node) || new Set()).add(thingOf(id)));
          if (depth < 2) down(p.node, depth + 1);
        }
      };
      down(id, 0);
    }
    return (node) => reach.get(node)?.size || 1;
  }
  /** Everything open, by its last miss, the newest first, and what the first of them rest on. A room may ask for the next
   * step many times over before the next answer, so it is kept until then. (A new entry adds one to the count, a disputed
   * one is taken away and adds two.) */
  const inOrder = new WeakMap();
  function difficulties(state) {
    const answers = state.entries.size + 2 * state.conflicts.size;
    let kept = inOrder.get(state);
    if (kept?.answers !== answers) {
      const roots = [...state.open].map((id) => { const n = state.nodes.get(id); return { id, n, miss: n.own.findLast((e) => !e.ok) }; })
        .sort((a, b) => byTime(b.miss, a.miss));
      const failing = roots.filter(({ n }) => !n.own.at(-1).ok).slice(0, R.consider).map(({ id }) => id);
      inOrder.set(state, (kept = { answers, roots, reach: reachOf(state, failing) }));
    }
    return kept;
  }
  /** The exercise that settles most, over all open difficulties, for the time it takes: is this missing, yes or no? */
  function bestQuestion(causes, reach) {
    let best = null;
    for (const c of causes) {
      for (const a of activities(c.node)) {
        const guess = a.guess ?? 0.05;
        const right = c.p * guess + (1 - c.p) * (1 - R.slip);
        const gain = (bits(right) - c.p * bits(guess) - (1 - c.p) * bits(R.slip)) / Math.max(1, a.seconds ?? 10) * reach(c.node);
        if (!best || gain > best.gain + 1e-12) best = { node: c.node, activity: a, gain };
      }
    }
    return best;
  }
  const step = (kind, id, path, causes, more = {}) => ({ do: kind, node: id, path, causes, ...more });
  const teachable = (id) => methods(id).length > 0;

  /** One difficulty, followed down to its causes. It ends by itself: nothing is visited twice on the way down. */
  function follow(state, id, reach, rests, path = []) {
    const n = state.nodes.get(id);
    const here = [...path, id];
    const miss = n.own.findLast((e) => !e.ok);
    const causes = blame(state, id);
    const below = causes.filter((c) => c.cause === 'part' && !here.includes(c.node) && !rests(c.node) && !mended(state, c.node, miss));
    // a part that failed when it was asked by itself is a difficulty of its own: the same step, one level down
    const failing = below.find((c) => { const m = state.nodes.get(c.node); return m?.own.length && !m.own.at(-1).ok; });
    if (failing) return follow(state, failing.node, reach, rests, here);
    const deeper = (node) => parts(node).some((p) => need(state, node, p) * (1 - belief(state, p.node)) >= R.doubt);
    // the reason has been found and mended: back to the task, unless something else is more likely missing than not
    if (found(state, id, miss) && causes.filter((c) => c.node === id || !mended(state, c.node, miss)).reduce((p, c) => p * (1 - c.p), 1) >= R.back) return step('return', here[0], [here[0]], causes);
    // as good as certain, and nothing lies under it: mend that before asking about anything less likely
    const sure = below.find((c) => c.p >= R.sure && teachable(c.node) && !deeper(c.node));
    if (sure) return step('teach', sure.node, [...here, sure.node], causes);
    // not sure enough to teach it, too likely to leave: ask. What rests on more is asked first, so its cause can be found
    const open = below.filter((c) => c.p >= R.doubt && (c.p < R.sure || deeper(c.node) || !teachable(c.node)));
    const ask = bestQuestion(open, reach);
    if (ask) return step('ask', ask.node, [...here, ask.node], causes, { activity: ask.activity });
    const mend = causes.find((c) => (c.cause === 'itself' ? !mended(state, id, miss) : below.includes(c)) && c.p >= R.sure && teachable(c.node));
    if (mend) return step('teach', mend.node, mend.node === id ? here : [...here, mend.node], causes);
    // the causes found are mended, or it looks like a slip: back to the task that failed first
    if (path.length && !mended(state, id, miss) && teachable(id) && !parts(id).some((p) => mended(state, p.node, miss))) return step('teach', id, here, causes);
    // a likely cause that only rests until tomorrow is still missing: the whole would fail on it again
    if (causes.some((c) => c.cause === 'part' && c.p >= R.doubt && rests(c.node) && !mended(state, c.node, miss))) return null;
    return step('return', here[0], [here[0]], causes);
  }

  /** The next worthwhile step for this learner, or null when nothing is open. Nothing here is owed. A room that asks again
   * because it can make no question of the answer hands in one `dead` set each time: while exercises only get fewer, a
   * difficulty that led nowhere still does, and is not looked into again. */
  function next(state, now, { salt = '', dead = new Set() } = {}) {
    const today = dayOf(now);
    const { roots, reach } = difficulties(state);
    // enough for one day: whatever has failed this often today, the task itself or a part being mended, is left alone
    const resting = (id) => (state.nodes.get(id)?.own || []).filter((e) => !e.ok && dayOf(e.at) === today).length >= R.rest;
    /** Right with help proves nothing, and asking again today would prove no more: it waits for another day, unless missed since. */
    const waits = (id) => {
      const asked = state.nodes.get(id);
      const missed = asked?.own.findLast((e) => !e.ok);
      return !!asked?.seen.some((e) => e.type === 'answer' && e.ok && dayOf(e.at) === today && !(missed && byTime(e, missed) < 0));
    };
    /** The step with its exercise and place, or null: nowhere new to prove it is said by silence, never by asking the same again. */
    const placed = (s) => {
      if (!s) return null;
      const asked = state.nodes.get(s.node);
      if (waits(s.node)) return null;
      if (s.do === 'teach') {
        const method = choose(state, s.node, salt);
        return method ? { ...s, method } : null;
      }
      const met = new Set(asked ? [...asked.own, ...asked.seen].map((e) => e.place) : []);
      const fresh = (a) => (a.places || []).find((place) => !met.has(place));
      const options = s.activity ? [s.activity] : activities(s.node);
      const activity = options.find(fresh) || (s.do === 'prove' ? null : options[0]);
      return activity ? { ...s, activity, place: fresh(activity) || activity.places?.[0] || null } : null;
    };
    const steps = [];
    for (const { id, n } of roots) {
      // what nothing can be done about here takes nobody's place
      if (steps.length >= R.consider) break;
      if (dead.has(id) || resting(id)) continue;
      let s = null;
      if (!n.own.at(-1).ok) s = placed(follow(state, id, reach, (part) => waits(part) || resting(part)));
      // mended for now: it is proved on a later day, somewhere new
      else if (dayOf(n.own.at(-1).at) < today && (s = placed(step('prove', id, [id], [])))) {
        const help = helpWith(state, id, now);
        if (help > -Infinity && dayOf(help) >= today) s = null;
      }
      if (!s) dead.add(id);
      else if (!resting(s.node)) steps.push(s);
    }
    // one cause under several difficulties comes first; then what has been begun; then the newest
    const under = new Map();
    for (const s of steps) under.set(s.node, (under.get(s.node) || new Set()).add(thingOf(s.path[0])));
    const rank = { return: 0, teach: 1, ask: 2, prove: 3 };
    const ready = steps.map((s, i) => ({ ...s, root: s.path[0], under: under.get(s.node).size, i }))
      .sort((a, b) => b.under - a.under || rank[a.do] - rank[b.do] || a.i - b.i);
    if (!ready.length) return null;
    const { i: _i, ...first } = ready[0];
    if (first.do !== 'prove') return first;
    // a whole that can be proved now proves its parts with it: a part is not asked by itself first
    const holds = (whole) => { let has = false; spread({ node: whole.node }, (part, { need: n }) => { if (part === first.node && n >= R.holds) has = true; }); return has; };
    const whole = ready.find((w) => w.do === 'prove' && holds(w));
    if (!whole) return first;
    const { i: _w, ...proof } = whole;
    return proof;
  }

  /** One thing under several open difficulties, and probably missing: what mends most when it is mended. */
  function shared(state, { least = 2, since = -Infinity } = {}) {
    const rows = new Map();
    for (const { id, n, miss } of difficulties(state).roots) {
      if (miss.at < since || n.own.at(-1).ok) continue;
      const seen = new Set([id]);
      const down = (whole, strength, depth) => {
        for (const p of parts(whole)) {
          const hangs = strength * need(state, whole, p);
          if (seen.has(p.node) || hangs < R.matter) continue;
          seen.add(p.node);
          if (thingOf(p.node) !== thingOf(id) && !mended(state, p.node, miss)) {
            if (!rows.has(p.node)) rows.set(p.node, []);
            rows.get(p.node).push(id);
          }
          if (depth < 2) down(p.node, hangs, depth + 1);
        }
      };
      down(id, 1, 0);
    }
    return [...rows].filter(([, under]) => new Set(under.map(thingOf)).size >= least)
      .map(([node, under]) => ({ node, under, missing: 1 - belief(state, node) }))
      .filter((r) => r.missing >= R.sure)
      .sort((a, b) => b.under.length - a.under.length || b.missing - a.missing || (a.node < b.node ? -1 : 1));
  }

  // ---- learning to teach
  /** What became of each teaching of this thing: decided by the first unaided answer on a later day in a new place. */
  function trials(state, id, n) {
    const rows = [];
    n.taught.forEach((t, i) => {
      const until = n.taught[i + 1]?.at ?? Infinity;
      const later = n.own.find((e) => byTime(e, t) > 0 && e.at < until && !e.observedOnly && e.help === 'none' && dayOf(e.at) > dayOf(helpWith(state, id, e.at)) &&
        freshPlace(n, e));
      // taught again before it was tried: neither teaching can be judged
      if (later) rows.push({ method: t.method, ok: later.ok });
    });
    return rows;
  }
  /** This learner's results, by kind of difficulty and way of teaching. */
  const results = (state) => Object.fromEntries(Object.entries(state.tally)
    .map(([kind, rows]) => [kind, Object.fromEntries(Object.entries(rows).filter(([, r]) => r.n > 0).map(([m, r]) => [m, { ...r }]))])
    .filter(([, rows]) => Object.keys(rows).length));
  function standing(mine, kind, method) {
    const own = mine[kind]?.[method] || { ok: 0, n: 0 };
    const others = pool[kind]?.[method] || { ok: 0, n: 0 };
    const share = others.n > R.poolCap ? R.poolCap / others.n : 1;
    return { a: 1 + own.ok + others.ok * share, b: 1 + (own.n - own.ok) + (others.n - others.ok) * share, n: own.n + others.n };
  }
  /** A way to teach this, chosen as often as it is likely to be the best one: unsure means trying, sure means using. */
  function choose(state, id, salt = '') {
    const options = methods(id);
    if (options.length < 2) return options[0]?.id ?? null;
    const mine = state.tally;
    const roll = dice(`${salt}|${id}|${state.nodes.get(id)?.taught.length || 0}|${state.nodes.get(id)?.own.length || 0}`);
    return options.map((m) => ({ id: m.id, s: draw(standing(mine, classOf(id), m.id), roll) })).sort((a, b) => b.s - a.s)[0].id;
  }
  /** What can be said about ways of teaching one kind of difficulty. Too little evidence is said as such. */
  function verdict(state, kind, ids) {
    const mine = state.tally;
    const rows = ids.map((id) => ({ id, ...standing(mine, kind, id) }));
    const roll = dice(`verdict|${kind}`);
    const wins = new Map(ids.map((id) => [id, 0]));
    const rounds = 4000;
    for (let i = 0; i < rounds; i += 1) {
      let best = null;
      for (const r of rows) {
        const s = draw(r, roll);
        if (!best || s > best.s) best = { id: r.id, s };
      }
      wins.set(best.id, wins.get(best.id) + 1);
    }
    const [id, won] = [...wins].sort((a, b) => b[1] - a[1])[0];
    const enough = rows.every((r) => r.n >= R.trials);
    return { best: enough && won / rounds >= R.better ? id : null, sure: won / rounds, results: rows.map((r) => ({ id: r.id, n: r.n })) };
  }

  return Object.freeze({ empty, apply, replay, replaying, belief, blame, need, next, shared, results, choose, verdict, isOpen: (state, id) => state.open.has(id), settledAt });
}
