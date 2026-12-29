/* global process */
/**
 * Simulated learners for the learning loop (prototypes/corridor/modules/learning-loop.mjs).
 *
 * Each learner is made with gaps only this file knows. The loop sees their answers and nothing else. Three ways of
 * spending the same time budget are compared. The final score reads the latent state directly:
 *   loop     the algorithm
 *   again    what the app does today: whatever was missed is shown and asked again
 *   guess    the loop's steps with the cause picked at random, so a gain must come from the diagnosis
 *
 * Five worlds: `fits` is built the way the loop assumes. The others are not: in `half` a word fails without its kanji
 * only half as often as the map says, in `flat` nothing below a card rests on anything, in `wrongmap` three links in ten
 * are wrong, in `noisy` answers are unreliable. A simulation shows that the algorithm does what it claims. It cannot
 * show that a person learns more.
 *
 *   node tools/learning-loop-sim.mjs [learners] [world] [first seed]     prints the table
 */
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createLearningLoop } from '../prototypes/corridor/modules/learning-loop.mjs';

export const WORLDS = Object.freeze({
  fits: { needs: 1, wrong: 0, slip: 0.1, guess: 0.05 },
  half: { needs: 0.5, wrong: 0, slip: 0.1, guess: 0.05 },
  flat: { needs: 0, wrong: 0, slip: 0.1, guess: 0.05 },
  wrongmap: { needs: 1, wrong: 0.3, slip: 0.1, guess: 0.05 },
  noisy: { needs: 1, wrong: 0, slip: 0.25, guess: 0.25 },
});
/** how much of each layer is already there: a beginner lacks the ground, an advanced learner single words */
export const LEVELS = Object.freeze({
  beginner: { part: 0.45, kanji: 0.3, word: 0.3 },
  middle: { part: 0.85, kanji: 0.65, word: 0.5 },
  advanced: { part: 0.98, kanji: 0.92, word: 0.7 },
});
const DAY = 86400000;
// one price per thing taught, whoever teaches it: a whole card shown again teaches its two halves for two
const COST = { answer: 8, teach: 20 };
/** telling looks better the same day; recalling holds better: the trap a teacher falls into who looks at once */
export const METHODS = Object.freeze({
  tell: { now: 0.95, later: 0.35 },
  recall: { now: 0.7, later: 0.75 },
});

export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A small Japanese-shaped map: words rest on kanji, kanji on parts, a card on reading and meaning. */
export function makeMap(roll) {
  const pick = (n) => Math.floor(roll() * n);
  const some = (n, of) => [...new Set(Array.from({ length: n }, () => pick(of)))];
  const edges = new Map();
  for (let k = 0; k < 90; k += 1)
    edges.set(
      `kanji:${k}@meaning`,
      some(1 + pick(2), 30).map((p) => ({ node: `part:${p}@shape`, need: 0.4 })),
    );
  for (let w = 0; w < 260; w += 1) {
    const ks = some(1 + pick(2), 90);
    edges.set(
      `word:${w}@reading`,
      ks.map((k) => ({ node: `kanji:${k}@reading`, need: 0.8 })),
    );
    edges.set(
      `word:${w}@meaning`,
      ks.map((k) => ({ node: `kanji:${k}@meaning`, need: 0.6 })),
    );
    edges.set(`word:${w}@card`, [
      { node: `word:${w}@reading`, need: 1 },
      { node: `word:${w}@meaning`, need: 1 },
    ]);
  }
  return edges;
}

export function runLearner({
  world,
  level,
  policy,
  seed,
  days = 24,
  minutes = 6,
  methods = METHODS,
  rules = {},
}) {
  const W = WORLDS[world];
  const roll = rng(seed);
  const map = makeMap(roll);
  // what is true of this learner: links they hold, and which of the map's needs are real for them
  const holds = new Set();
  const real = new Map();
  const nodes = new Set([...map.keys(), ...[...map.values()].flat().map((e) => e.node)]);
  for (const id of nodes)
    if (id.endsWith('@card') || roll() < LEVELS[level][id.slice(0, id.indexOf(':'))]) holds.add(id);
  for (const [id, list] of map)
    real.set(
      id,
      list.filter((e) => roll() < (id.endsWith('@card') ? 1 : e.need * W.needs)).map((e) => e.node),
    );
  const can = (id) => holds.has(id) && (real.get(id) || []).every(can);
  // what the loop is told: the map, with some of it wrong where the world says so
  const practiceSize = 160;
  // A wrong edge can name a different part, never a word reserved for transfer.
  const all = [...nodes].filter(
    (id) => !id.startsWith('word:') || Number(id.slice(5, id.indexOf('@'))) < practiceSize,
  );
  const told = new Map(
    [...map].map(([id, list]) => [
      id,
      id.endsWith('@card')
        ? list
        : list.map((e) =>
            roll() < W.wrong ? { ...e, node: all[Math.floor(roll() * all.length)] } : e,
          ),
    ]),
  );
  const live = rng(seed * 7919 + 13);
  // A policy consumes a variable number of draws. Give the common daily
  // cards and their response noise their own stream, paired across policies.
  const daily = rng(seed * 3571 + 29);
  const loop = createLearningLoop({
    graph: {
      parts: (id) => told.get(id) || [],
      start: (id) => (id.endsWith('@card') ? 0.95 : 0.6),
    },
    activities: (id) => [
      {
        id: 'ask',
        guess: W.guess,
        seconds: COST.answer,
        places: Array.from({ length: 40 }, (_, i) => `${id}#${i}`),
      },
    ],
    methods: (id) => (id.endsWith('@card') ? [] : Object.keys(methods).map((m) => ({ id: m }))),
    dayOf: (at) => Math.floor(at / DAY),
    rules,
  });
  const state = loop.empty();
  let clock = DAY * 100;
  let n = 0;
  const log = (event) => {
    clock += 1000;
    const full = { id: `e${(n += 1)}`, at: clock, ...event };
    loop.apply(state, full);
    return full;
  };
  const fresh = new Map(); // learned today: held until tonight
  const holdsNow = (id) =>
    (holds.has(id) || fresh.get(id) === true) && (real.get(id) || []).every(holdsNow);
  const answer = (id, place, random = live) => {
    const ok = random() < (holdsNow(id) ? 1 - W.slip : W.guess);
    log({ type: 'answer', node: id, ok, help: 'none', place, guess: W.guess });
    return ok;
  };
  const teach = (id, method) => {
    log({ type: 'taught', node: id, method });
    // a whole can be learned by rote although a part is missing, only less well
    const ground = (real.get(id) || []).every(holdsNow) ? 1 : 0.5;
    if (live() < methods[method].now * ground) fresh.set(id, true);
    if (live() < methods[method].later * ground) fresh.set(`${id}|keeps`, true);
  };
  const night = () => {
    for (const key of fresh.keys()) if (key.endsWith('|keeps')) holds.add(key.slice(0, -6));
    fresh.clear();
    clock = (Math.floor(clock / DAY) + 1) * DAY;
  };
  const found = { right: 0, wrong: 0 };
  const missed = [];
  const window = Array.from({ length: practiceSize }, (_, i) => `word:${i}@card`);
  for (let day = 0; day < days; day += 1) {
    for (let i = 0; i < 12; i += 1) {
      const id = window[Math.floor(daily() * window.length)];
      if (!answer(id, `${id}#d${day}`, daily)) missed.unshift(id);
    }
    let left = minutes * 60;
    while (left > 0) {
      if (policy === 'again') {
        const id = missed.shift();
        if (!id) break;
        // shown again as a whole: both halves of the card at once, then asked
        const halves = map.get(id).map((e) => e.node);
        if (left < halves.length * COST.teach + COST.answer) {
          missed.unshift(id);
          break;
        }
        for (const half of halves) teach(half, live() < 0.5 ? 'tell' : 'recall');
        left -= halves.length * COST.teach + COST.answer;
        if (!answer(id, `${id}#again`)) missed.push(id);
        continue;
      }
      let s = loop.next(state, clock, { salt: `s${seed}` });
      if (!s) break;
      if (left < (s.do === 'teach' ? COST.teach : COST.answer)) break;
      if (policy === 'guess' && s.do !== 'prove') {
        // the same steps, spent on a part chosen by chance
        const under = [
          s.root,
          ...(told.get(s.root) || []).flatMap((e) => [
            e.node,
            ...(told.get(e.node) || []).map((x) => x.node),
          ]),
        ];
        if (s.do === 'teach' || s.do === 'ask') {
          // Cards are always held in this model. Teaching a card directly
          // would spend time on a no-op unavailable to the other policies.
          const eligible = [...new Set([...under, s.node])].filter(
            (id) => s.do !== 'teach' || !id.endsWith('@card'),
          );
          s = { ...s, node: eligible[Math.floor(live() * eligible.length)] };
        }
        if (s.do === 'ask') s = { ...s, place: `${s.node}#g${n}` };
      }
      if (s.do === 'teach') {
        if (policy === 'loop') found[can(s.node) ? 'wrong' : 'right'] += 1;
        teach(s.node, s.method);
        left -= COST.teach;
      } else {
        answer(s.node, s.place || `${s.node}#p${n}`);
        left -= COST.answer;
      }
    }
    night();
  }
  const score = (from, to) => {
    let ok = 0;
    for (let i = from; i < to; i += 1) ok += can(`word:${i}@card`) ? 1 : 0;
    return ok / (to - from);
  };
  return {
    practised: score(0, practiceSize),
    unseen: score(practiceSize, 260),
    found,
    state,
    loop,
  };
}

export function compare({
  world,
  level,
  learners = 20,
  policies = ['loop', 'guess', 'again'],
  from = 1,
  rules = {},
}) {
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const out = {};
  for (const policy of policies) {
    const runs = Array.from({ length: learners }, (_, i) =>
      runLearner({ world, level, policy, seed: from + i, rules }),
    );
    const right = runs.reduce((a, r) => a + r.found.right, 0);
    const wrong = runs.reduce((a, r) => a + r.found.wrong, 0);
    out[policy] = {
      practised: mean(runs.map((r) => r.practised)),
      unseen: mean(runs.map((r) => r.unseen)),
      aimed: right / Math.max(1, right + wrong),
    };
  }
  return out;
}

const pct = (x) => `${(100 * x).toFixed(0)}%`.padStart(5);
const line = (world, level, learners, from) => {
  const r = compare({ world, level, learners, from });
  const cell = (name) => `${name} ${pct(r[name].practised)} /${pct(r[name].unseen)}`;
  return `${world.padEnd(9)}${level.padEnd(9)} ${cell('loop')}   ${cell('guess')}   ${cell('again')}   taught a real gap ${pct(r.loop.aimed)}\n`;
};
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const learners = Number(process.argv[2]) || 20;
  // learners no value in RULES was chosen on
  const from = Number(process.argv[4]) || 150001;
  if (process.argv[3])
    for (const level of Object.keys(LEVELS))
      process.stdout.write(line(process.argv[3], level, learners, from));
  else {
    process.stdout.write(
      `${learners} learners each. Cards answered at the end: practised words / words never practised\n`,
    );
    // one process per world, at the same time
    const runs = Object.keys(WORLDS).map((world) =>
      promisify(execFile)(process.execPath, [
        fileURLToPath(import.meta.url),
        String(learners),
        world,
        String(from),
      ]),
    );
    for (const run of runs) process.stdout.write((await run).stdout);
  }
}
