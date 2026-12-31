import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createLearningLoop } from '../../prototypes/corridor/modules/learning-loop.mjs';
import { corpus } from './corpus.mjs';

const file = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const plan = JSON.parse(file('plan.json'));
const root = process.env.LOOP_EXAM_SEED_FILE ? readFileSync(process.env.LOOP_EXAM_SEED_FILE) : null;
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
if (root) assert.equal(digest(root), file('heldout.sha256').trim());
const trial = root ? 'held-out' : 'development';
const source = root || 'development-only-v1';
const seed = (...keys) =>
  createHash('sha256').update(source).update(JSON.stringify(keys)).digest('hex');
const draw = (key) => {
  // Named draws do not move when one policy takes a different action.
  let n = 0;
  for (let i = 0; i < key.length; i++) n = (Math.imul(n, 31) + key.charCodeAt(i)) | 0;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const { map, targets, extra, held, train } = await corpus();
const deck = [...targets, ...extra];
const dayMs = 86400000,
  card = (w) => 'word:' + w + '@card';
const loop = createLearningLoop({ ...map, dayOf: (t) => Math.floor((t - 14400000) / dayMs) });
const partList = new Map();
function components(w) {
  // Actual kanji overlaps, but no production beliefs, needs, rewards or ranking enter memory.
  if (!partList.has(w)) {
    const sounds = map.soundsIn(w) || [];
    partList.set(w, [
      ...new Set(
        [...w]
          .filter((c) => /\p{Unified_Ideograph}/u.test(c))
          .map((c) => 'kanji:' + c + '@meaning')
          .concat(sounds.map((s) => 'kanji:' + s.char + '=' + s.as + '@reading')),
      ),
    ]);
  }
  return partList.get(w);
}
assert(new Set(deck.flatMap(components)).size < deck.flatMap(components).length);
const wordsByNode = new Map(deck.map((w) => [card(w), w]));
const wordOf = (node) => (node.startsWith('word:') ? node.slice(5, node.lastIndexOf('@')) : null);
const slotSeconds = 12;
function simulate(profile, dependence, id, pair, policy) {
  const key = seed(profile, id, pair);
  const random = (...keys) => draw(key + '|' + keys.join('|'));
  const initial = profile === 'beginner' ? 0.29 : 0.57;
  const speed = 0.65 + random('speed') * 0.7;
  const state = loop.empty(),
    memory = new Map(),
    errors = new Map(),
    seen = new Map(),
    results = [];
  let d = 0,
    slot = 0,
    lapse = false,
    cost = 0;
  const at = () => (20000 + d) * dayMs + 43200000 + slot * slotSeconds * 1000;
  function skill(k) {
    if (!memory.has(k))
      memory.set(k, {
        p: initial + 0.36 * (random('prior', k) - 0.5),
        time: 0,
        life: 8 + 22 * random('life', k),
      });
    return memory.get(k);
  }
  const recall = (k) => {
    const x = skill(k);
    return x.p * Math.pow(0.5, (d - x.time) / x.life);
  };
  function learn(k, rate) {
    const x = skill(k),
      p = recall(k),
      gain = Math.min(0.86, speed * rate);
    x.p = p + (1 - p) * gain;
    x.life = Math.min(160, x.life + gain * (2 + Math.min(20, d - x.time) * 1.5));
    x.time = d;
  }
  function chance(node) {
    const w = wordOf(node);
    if (!w) return recall(node);
    const parts = components(w).filter(
      (p) => node.endsWith('@card') || p.split('@')[1] === node.split('@')[1],
    );
    const p = recall(card(w));
    if (!parts.length) return p;
    const partStrength = 0.55 * Math.min(...parts.map(recall)) + 0.45 * mean(parts.map(recall));
    return (1 - dependence) * p + dependence * (0.2 * p + 0.8 * partStrength);
  }
  const add = (e) =>
    loop.apply(state, { ...e, id: String(state.entries.size).padStart(6, '0'), at: at() });
  function practice(node, place, method, ordinary = false) {
    const w = wordOf(node),
      slotKey = d + ':' + slot;
    if (!ordinary) assert(map.activities(node).some((a) => a.places.includes(place)));
    if (method) {
      assert(map.methods(node).some((m) => m.id === method));
      add({ type: 'taught', node, method });
    }
    const slip = random('slip', slotKey) < (lapse ? 0.39 : 0.035);
    const knew = random('retrieve', slotKey) < chance(node);
    const guess = ordinary ? 0 : 0.25;
    const ok =
      !slip &&
      (knew ||
        random('guess', slotKey) < guess ||
        (!!method && random('after-help', slotKey) < 0.83));
    add({ type: 'answer', node, ok, place, help: 'none', guess });
    const gain = method ? { show: 0.44, try: 0.54, words: 0.5 }[method] : knew ? 0.18 : 0.12;
    if (w) {
      learn(card(w), gain);
      for (const part of components(w)) learn(part, gain * 0.19);
      const old = errors.get(w);
      if (!ok) errors.set(w, { day: d, slot, attempts: 0 });
      else if (old && d > old.day && !method) errors.delete(w);
      if (place.startsWith('line')) {
        const sentence = train.get(w)[Number(place.slice(4)) - 1];
        assert(sentence);
        seen.set(sentence, true);
      }
    } else learn(node, gain);
    cost += slotSeconds;
    slot++;
  }
  // Same overdue queue, spaced schedule and fallback in each arm. A whole word is retested
  // without a hint after its first repair. Random has exactly the same queue and method picker.
  const schedule = deck.map((w, i) => ({ w, due: Math.floor(i / 3), round: 0 }));
  const order = (a, b) => a.due - b.due || deck.indexOf(a.w) - deck.indexOf(b.w);
  function repair() {
    const salt = key + '|' + d + '|' + slot;
    if (policy === 'loop') {
      const s = loop.next(state, at(), { salt });
      if (s) {
        const places = map.activities(s.node)[0].places;
        const rootWord = wordsByNode.get(s.root);
        const place = s.place ?? (places.includes(rootWord) ? rootWord : places[0]);
        return practice(s.node, place, s.method);
      }
    }
    const due = [...errors]
      .filter(([, x]) => !x.attempts || x.day < d)
      .sort(
        (a, b) => a[1].attempts - b[1].attempts || a[1].day - b[1].day || a[1].slot - b[1].slot,
      );
    const w = due[0]?.[0] ?? [...schedule].sort(order)[0].w;
    const err = errors.get(w);
    let node = card(w);
    const teach = !!err && !err.attempts;
    if (policy === 'random' && teach) {
      const pool = [node, ...components(w).filter((k) => map.methods(k).length)];
      node = pool[Math.floor(random('cause', d, slot) * pool.length)];
    }
    if (err) err.attempts++;
    const places = map.activities(node)[0].places;
    const fresh = places.find(
      (p) => p.startsWith('line') && !seen.has(train.get(w)[Number(p.slice(4)) - 1]),
    );
    practice(
      node,
      teach ? places[0] : fresh || places[0],
      teach ? loop.choose(state, node, salt) : null,
    );
  }
  for (d = 0; d <= 90; d++) {
    if (plan.days.includes(d)) {
      const index = plan.days.indexOf(d);
      const marks = targets.map((w) => {
        const line = held.get(w)[index];
        assert(line && line.includes(w) && !seen.has(line));
        seen.set(line, true);
        // An unaided transfer probe leaves no practice trace and offers no chance credit.
        return Number(
          random('exam', d, line) < chance(card(w)) && random('exam-slip', d, w) > 0.04,
        );
      });
      results.push({ day: d, correct: marks.reduce((a, b) => a + b, 0), minutes: cost / 60 });
    }
    if (d === 90) break;
    if (d && random('absent', d) < 0.19) continue;
    lapse = random('burst', d) < (lapse ? 0.62 : 0.12);
    slot = 0;
    for (const x of schedule
      .sort(order)
      .filter((x) => x.due <= d)
      .slice(0, 3)) {
      practice(card(x.w), 'review', null, true);
      x.due = d + ([1, 3, 7, 14, 28][x.round++] ?? 28);
    }
    for (let i = 0; i < 2; i++) repair();
  }
  return results;
}
function estimate(pairs, tag) {
  // Resample independent learner IDs, retaining each learner's matched worlds and days.
  const samples = [];
  let n = parseInt(seed('bootstrap', tag).slice(0, 8), 16) || 1;
  for (let b = 0; b < plan.bootstrap; b++) {
    let total = 0;
    for (let i = 0; i < pairs.length; i++) {
      n = (Math.imul(1664525, n) + 1013904223) >>> 0;
      total += pairs[Math.floor((n / 4294967296) * pairs.length)];
    }
    samples.push(total / pairs.length);
  }
  samples.sort((a, b) => a - b);
  return {
    mean: mean(pairs),
    low: samples[Math.floor(0.025 * samples.length)],
    high: samples[Math.floor(0.975 * samples.length)],
  };
}
const reports = [];
for (const profile of plan.profiles)
  for (const dependence of plan.dependence) {
    const learners = [];
    for (let id = 0; id < plan.learnersPerProfile; id++) {
      const pairs = [];
      for (let pair = 0; pair < plan.pairsPerLearner; pair++) {
        const arms = Object.fromEntries(
          plan.policies.map((p) => [p, simulate(profile, dependence, id, pair, p)]),
        );
        for (const [i, day] of plan.days.entries()) {
          const minutes = arms.loop[i].minutes;
          assert(minutes > 0 && Object.values(arms).every((a) => a[i].minutes === minutes));
          const scores = Object.fromEntries(plan.policies.map((p) => [p, arms[p][i].correct]));
          pairs.push({ day, minutes, scores });
        }
      }
      learners.push(pairs);
    }
    for (const day of plan.days)
      for (const control of plan.policies.slice(1)) {
        const perLearner = learners.map((pairs, id) => {
          const rows = pairs.filter((r) => r.day === day);
          const differences = rows.map((r) => r.scores.loop - r.scores[control]);
          const perMinute = rows.map((r, i) => differences[i] / r.minutes);
          const average = mean(perMinute);
          const se = Math.sqrt(mean(perMinute.map((x) => (x - average) ** 2)) / (rows.length - 1));
          const rates = Object.fromEntries(
            plan.policies.map((p) => [p, mean(rows.map((r) => r.scores[p] / r.minutes))]),
          );
          return {
            id,
            points: (100 * mean(differences)) / targets.length,
            perMinute: average,
            se,
            rates,
          };
        });
        const tag = [profile, dependence, day, control];
        const points = estimate(
          perLearner.map((x) => x.points),
          tag,
        );
        const rate = estimate(
          perLearner.map((x) => x.perMinute),
          tag,
        );
        const pass =
          dependence === 1
            ? points.mean >= plan.superiorityPoints && points.low > 0 && rate.low > 0
            : points.low > plan.noninferiorityPoints;
        const summary = { profile, dependence, day, control, points, rate, pass };
        reports.push(summary);
        console.log(JSON.stringify({ trial, ...summary, perLearner }));
      }
  }
assert.equal(reports.length, 24);
assert(
  reports.every((r) => r.pass),
  'Transfer criteria not met. Inspect the paired differences by learner and condition.',
);
