// Makes board.json from the plan's steps.json and the names of its tickets.
// node packages/whole/board/make.mjs <plan folder>     (or BUNKI_PLAN_DIR)
// Only the order is copied: id, name, what a step waits for, the numbers of its tests. The states come from src.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';

const here = import.meta.dirname;
const src = join(here, '..', 'src');
const plan = process.argv[2] ?? process.env.BUNKI_PLAN_DIR;
if (!plan) {
  process.stderr.write(
    'name the plan folder: node make.mjs <plan folder>, or set BUNKI_PLAN_DIR\n',
  );
  process.exit(2);
}

/** The steps whose tickets belong to this project. */
const TICKET_STEPS = ['0.3', '1'];
const TICKETS =
  'the tickets of steps 0.3 and 1; those of steps 0.2 and 2 are kept outside this repository';

/** Steps whose work lies in another place. The board says where and calls no state. */
const ELSEWHERE = {
  0.1: 'the study app, a project of its own; its state stands there',
  0.2: 'the copies, work outside this project',
};

/** A row's scaffold stands when every part named here exists under src. No parts named: not started.
 *  Rooms aren't named here: each says its step in its own manifest. */
const PARTS = {
  0.3: ['shell', 'parts', 'host'],
  1: ['core/place.ts', 'words', 'mind/doors'],
  2: ['record', 'study', 'standing', 'server'],
  3: ['player', 'desk'],
  4: ['mind'],
  5: ['outside'],
  '0.3-05': ['rooms/sky'],
  '0.3-08': ['desk/slips.ts'],
  '0.3-12': ['rooms/tea'],
  '0.3-13': ['mind'],
  '0.3-14': ['outside'],
  '0.3-15': ['rooms/stream'],
  '1-01': ['words/lookup.ts'],
  '1-02': ['core/place.ts'],
  '1-03': ['host/return.ts'],
  '1-04': ['record/drawer.ts'],
  '1-06': ['mind/doors'],
  '1-08': ['words/target.ts'],
};

/** What a step needs and has no folder yet. Each stands as an open test in test/proof/proof.test.ts too. */
const OPEN = {
  7: ['the scenes', 'both poles'],
  9: ['the library'],
};
for (const room of readdirSync(join(src, 'rooms'))) {
  const folder = join(src, 'rooms', room);
  const text = readdirSync(folder)
    .filter((file) => file.endsWith('.ts'))
    .map((file) => readFileSync(join(folder, file), 'utf8'))
    .join('\n');
  const step = /^ {2}step: '([\d.]+)',$/m.exec(text)?.[1];
  if (!step) throw new Error(`rooms/${room} names no step in its manifest`);
  PARTS[step] = [...(PARTS[step] ?? []), `rooms/${room}`];
}

/** Done with proof: only a row named here, with the test file under packages/whole/test and the test's name. */
const PROOFS = {};

function stateOf(id) {
  if (PROOFS[id]) return 'done with proof';
  const parts = PARTS[id] ?? [];
  if (parts.length > 0 && parts.every((part) => existsSync(join(src, part))))
    return 'scaffold stands';
  return 'not started';
}

function row(id, kind, name, step, waitsFor) {
  const made = { id, kind, name, step, waitsFor };
  if (ELSEWHERE[id]) return { ...made, elsewhere: ELSEWHERE[id] };
  made.state = stateOf(id);
  if (PARTS[id]) made.parts = PARTS[id];
  if (OPEN[id]) made.open = OPEN[id];
  if (PROOFS[id]) made.proof = PROOFS[id];
  return made;
}

const steps = JSON.parse(readFileSync(join(plan, 'steps.json'), 'utf8')).steps;
const tickets = readdirSync(join(plan, 'tickets'))
  .map((file) => /^(\d+(?:\.\d+)?)-(\d+)-([a-z0-9-]+)\.md$/.exec(file))
  .filter((match) => match && TICKET_STEPS.includes(match[1]))
  .map(([, step, n, name]) => ({ step, n, name: name.replaceAll('-', ' ') }))
  .sort((a, b) => a.n.localeCompare(b.n));

const rows = [];
for (const step of steps) {
  const needs = step.needs.map(String);
  const stepRow = row(String(step.id), 'step', step.name, String(step.id), needs);
  stepRow.tests = step.tests;
  rows.push(stepRow);
  for (const ticket of tickets.filter((t) => t.step === String(step.id))) {
    rows.push(row(`${ticket.step}-${ticket.n}`, 'ticket', ticket.name, ticket.step, needs));
  }
}

const board = {
  made: { from: 'steps.json and the ticket names', rows: rows.length, tickets: TICKETS },
  states: ['not started', 'scaffold stands', 'done with proof'],
  rows,
};
// short lists on one line, the way the project's formatter writes them
const text = JSON.stringify(board, null, 2).replace(/\[\n\s+([^[\]{}]*?)\n\s+\]/g, (_, inner) => {
  return `[${inner.split(/,\n\s+/).join(', ')}]`;
});
writeFileSync(join(here, 'board.json'), text + '\n');
const count = (state) => rows.filter((r) => r.state === state).length;
process.stdout.write(
  `${rows.length} rows: ${count('not started')} not started, ${count('scaffold stands')} scaffold stands, ${count('done with proof')} done with proof, ${count(undefined)} elsewhere\n`,
);
