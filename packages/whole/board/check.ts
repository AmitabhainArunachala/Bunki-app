/** What the board has to hold: an order without a circle, and nothing done without a named test. */

export const STATES = ['not started', 'scaffold stands', 'done with proof'] as const;

export interface BoardRow {
  id: string;
  kind: 'step' | 'ticket';
  name: string;
  step: string;
  waitsFor: string[];
  /** left out only where the work lies in another place */
  state?: string;
  elsewhere?: string;
  /** under src */
  parts?: string[];
  /** what it needs and has no folder yet */
  open?: string[];
  tests?: number[];
  proof?: { file?: string; test?: string };
}

/** The ids a row waits for that no row carries, as `row -> missing`. */
export function waitsForNobody(rows: readonly BoardRow[]): string[] {
  const ids = new Set(rows.map((r) => r.id));
  return rows.flatMap((r) => r.waitsFor.filter((w) => !ids.has(w)).map((w) => `${r.id} -> ${w}`));
}

/** The rows that can never start because they wait for each other. Empty when the order has no circle. */
export function rowsOnACircle(rows: readonly BoardRow[]): string[] {
  const ids = new Set(rows.map((r) => r.id));
  const open = new Map(rows.map((r) => [r.id, new Set(r.waitsFor.filter((w) => ids.has(w)))]));
  let free = [...open].filter(([, waits]) => waits.size === 0).map(([id]) => id);
  while (free.length > 0) {
    for (const id of free) open.delete(id);
    const next: string[] = [];
    for (const [id, waits] of open) {
      for (const done of free) waits.delete(done);
      if (waits.size === 0) next.push(id);
    }
    free = next;
  }
  return [...open.keys()];
}

/** The rows with no known state that don't say where their work lies, and those that say both. */
export function withoutState(rows: readonly BoardRow[]): string[] {
  const states: readonly (string | undefined)[] = STATES;
  return rows.filter((r) => (r.elsewhere ? r.state : !states.includes(r.state))).map((r) => r.id);
}

/** Where the board and the code disagree. `src` gives every file under src with its text. */
export function besideTheCode(
  rows: readonly BoardRow[],
  src: ReadonlyMap<string, string>,
): string[] {
  const faults: string[] = [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const files = [...src.keys()];
  for (const r of rows)
    for (const part of r.parts ?? [])
      if (!files.some((file) => file === part || file.startsWith(`${part}/`)))
        faults.push(`${r.id}: ${part} isn't there`);
  for (const [file, text] of src) {
    if (file.endsWith('.ts'))
      for (const [, id] of text.matchAll(/\bticket (\d+(?:\.\d+)?-\d+)\b/g)) {
        const row = byId.get(id ?? '');
        if (!row) faults.push(`${file} names ${id}, and the board has no such row`);
        else if (row.state === 'not started') faults.push(`${file} names ${id}: not started`);
      }
    const room = /^rooms\/[^/]+/.exec(file)?.[0];
    const step = room && /^ {2}step: '([\d.]+)',$/m.exec(text)?.[1];
    if (step && !byId.get(step)?.parts?.includes(room))
      faults.push(`${room} belongs to step ${step}, and the board doesn't say so`);
  }
  return faults;
}

/** The rows called done without a test that can be found. `read` gives a test file's text, or null when it isn't there. */
export function doneWithoutProof(
  rows: readonly BoardRow[],
  read: (file: string) => string | null,
): string[] {
  const faults: string[] = [];
  for (const r of rows) {
    if (r.state !== 'done with proof') continue;
    const file = r.proof?.file;
    const test = r.proof?.test;
    if (!file || !test) {
      faults.push(`${r.id}: no test named`);
      continue;
    }
    if (!file.startsWith('packages/whole/test/') || file.includes('..')) {
      faults.push(`${r.id}: ${file} isn't a test of the whole app`);
      continue;
    }
    const text = read(file);
    if (text === null) faults.push(`${r.id}: ${file} isn't there`);
    else if (!text.includes(test)) faults.push(`${r.id}: ${file} holds no test called "${test}"`);
  }
  return faults;
}
