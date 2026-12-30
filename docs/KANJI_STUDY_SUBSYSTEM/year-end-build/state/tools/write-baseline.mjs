// Turns runs of the scoreboard into the baseline of the climb and the state of every row.
//   node write-baseline.mjs --out <baseline.json> --state <scoreboard.json> --seed <scoreboard.seed.json> <run.json> [<run.json> ...]
// Each run is the --json file of `kanji-scoreboard.mjs`. All runs have to give each row the same answer; a row whose answer
// changes, or that is broken or has no check, is named and nothing is written. The words of the last run are kept.
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  options: { out: { type: 'string' }, state: { type: 'string' }, seed: { type: 'string' }, date: { type: 'string' } },
  allowPositionals: true,
});
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const runs = positionals.map(read);
const seed = read(values.seed).rows;
const open = seed.filter(({ window }) => window === 'run');
const answers = new Map();
for (const { results } of runs)
  for (const { id, state, saw } of results) {
    const one = answers.get(id) ?? { states: [], saw };
    one.states.push(state);
    one.saw = saw;
    answers.set(id, one);
  }
const faults = [];
const commits = new Set(runs.map(({ commit }) => commit));
if (commits.size !== 1) faults.push(`the runs judge ${commits.size} commits`);
for (const { id } of open) {
  const { states = [] } = answers.get(id) ?? {};
  if (!states.length) faults.push(`${id} was not run`);
  else if (new Set(states).size > 1) faults.push(`${id} changes its answer: ${states.join(', ')}`);
  else if (!['true', 'false'].includes(states[0])) faults.push(`${id} is ${states[0]}: ${answers.get(id).saw}`);
}
for (const [id, { saw }] of answers) if (/\/(?:root|home|tmp)\//u.test(saw)) faults.push(`${id} names a path of this machine`);
if (faults.length) {
  console.error(faults.join('\n'));
  process.exit(1);
}
const [commit] = commits;
const rows = open.map(({ id, name }) => ({ id, name, state: answers.get(id).states[0], saw: answers.get(id).saw }));
const held = rows.filter(({ state }) => state === 'true').length;
const date = values.date;
writeFileSync(
  values.out,
  `${JSON.stringify({ about: 'What the 55 open rows of the kanji scoreboard said on `next` before the first change of the climb. It is a record of that day and is not kept up to date.', date, commit, score: `${held} of ${rows.length} in this run, ${held} of ${seed.length} in all`, rows }, null, 2)}\n`,
);
if (values.state)
  writeFileSync(
    values.state,
    `${JSON.stringify({ about: 'One entry for each row of the seed: its state on `next`, the proof, and the commit it was measured on.', rows: seed.map(({ id, name, window }) => { const row = rows.find((one) => one.id === id); return row ? { id, name, state: row.state, proof: row.saw, commit: commit.slice(0, 9) } : { id, name, state: 'waits', proof: window === 'owner' ? 'needs the word of the owner' : 'waits for January', commit: null }; }) }, null, 2)}\n`,
  );
console.log(`${held} of ${rows.length} rows are true on ${commit.slice(0, 9)}, in ${runs.length} runs with the same answers: ${rows.filter(({ state }) => state === 'true').map(({ id }) => id).join(', ') || 'none'}`);
