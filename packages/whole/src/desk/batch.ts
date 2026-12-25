/** A batch through the desk: planted faults in, rules, two checkers, a person or nobody, and what went in. */
import { askBoth } from './checkers';
import { judge } from './rules';
import { QUEUES } from './types';
import type {
  Batch,
  BatchResult,
  Checker,
  DeskLine,
  Mark,
  Outcome,
  Person,
  Rule,
  Slip,
  Views,
} from './types';

/** The order of work: tonight's lines, N2, the first 1,500 for beginners, everything else. Ties keep their order. */
export function orderOfWork(lines: readonly DeskLine[]): DeskLine[] {
  return lines
    .map((line, i) => ({ line, i }))
    .sort((a, b) => QUEUES.indexOf(a.line.queue) - QUEUES.indexOf(b.line.queue) || a.i - b.i)
    .map((x) => x.line);
}

export interface Planted {
  batch: Batch;
  /** ids of the planted lines; kept beside the batch, never inside a line */
  faults: ReadonlySet<string>;
}

/** Put known slips among the good lines, one after every `every` lines. They look like any other line. */
export function plant(batch: Batch, slips: readonly Slip[], every = 5): Planted {
  const lines: DeskLine[] = [];
  const faults = new Set<string>();
  let next = 0;
  batch.lines.forEach((line, i) => {
    lines.push(line);
    const slip = slips[next];
    if ((i + 1) % every === 0 && slip) {
      const id = `${batch.id}:p${next}`;
      lines.push({ id, written: slip.written, shown: slip.shown, queue: line.queue });
      faults.add(id);
      next += 1;
    }
  });
  return { batch: { id: batch.id, lines }, faults };
}

const agreedRight = (v: Views): boolean =>
  (v.rules.says === 'right' || v.rules.says === 'silent') &&
  v.first.says === 'right' &&
  v.second.says === 'right';

/** All three say wrong and name the same right answer (a silent rule counts with the two checkers). */
function agreedWrong(v: Views): string | null {
  if (
    v.first.says !== 'wrong' ||
    v.second.says !== 'wrong' ||
    !v.first.right ||
    v.first.right !== v.second.right
  )
    return null;
  if (v.rules.says === 'silent') return v.first.right;
  return v.rules.says === 'wrong' && v.rules.right === v.first.right ? v.first.right : null;
}

export interface Run {
  rules: readonly Rule[];
  checkers: readonly [Checker, Checker];
  /** nobody: only what all three agree on goes in, marked checked by machine */
  person?: Person;
  /** the day of the signature, handed in: the desk has no clock */
  date: string;
}

export async function runBatch(planted: Planted, run: Run): Promise<BatchResult> {
  const { person } = run;
  const mark: Mark = person
    ? { by: 'person', name: person.name, date: run.date }
    : { by: 'machine' };
  const all: Outcome[] = [];
  const sampled: string[] = [];
  let agreed = 0;
  for (const line of orderOfWork(planted.batch.lines)) {
    const [first, second] = await askBoth(run.checkers, line);
    const views: Views = { rules: judge(run.rules, line), first, second };
    const right = agreedWrong(views);
    if (agreedRight(views)) {
      agreed += 1;
      if (person && (agreed * person.sample) % 100 < person.sample) sampled.push(line.id);
      all.push({ line: line.id, state: 'in', mark });
    } else if (right) {
      all.push({ line: line.id, state: 'mended', was: line.shown, right, mark });
    } else if (person) {
      const settled = await person.settle(line, views);
      if ('right' in settled && settled.right === line.shown)
        all.push({ line: line.id, state: 'in', mark });
      else if ('right' in settled)
        all.push({ line: line.id, state: 'mended', was: line.shown, right: settled.right, mark });
      else all.push({ line: line.id, state: 'held', why: 'person-holds', views });
    } else {
      all.push({
        line: line.id,
        state: 'held',
        why: views.rules.says === 'unsure' ? 'rule-unsure' : 'checkers-differ',
        views,
      });
    }
  }
  const fault = all.filter((o) => planted.faults.has(o.line));
  const outcomes = all.filter((o) => !planted.faults.has(o.line));
  const through = fault.filter((o) => o.state === 'in').length;
  const written = new Map(planted.batch.lines.map((l) => [l.id, l.written]));
  const learned: Slip[] = outcomes.flatMap((o) =>
    o.state === 'mended'
      ? [
          {
            id: `learned:${o.line}`,
            written: written.get(o.line) ?? '',
            shown: o.was,
            right: o.right,
            rule: 'by-example',
            source: 'reading-overrides' as const,
            note: `mended in ${planted.batch.id}`,
          },
        ]
      : [],
  );
  const count = (state: Outcome['state']): number =>
    outcomes.filter((o) => o.state === state).length;
  return {
    batch: planted.batch.id,
    outcomes,
    counts: { in: count('in'), mended: count('mended'), held: count('held') },
    planted: {
      total: fault.length,
      found: fault.length - through,
      through,
      share: fault.length ? through / fault.length : 0,
    },
    signature: mark,
    sampled: sampled.filter((id) => !planted.faults.has(id)),
    learned,
  };
}
