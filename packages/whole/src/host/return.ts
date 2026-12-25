import { checkReturn } from '../core/checks';
import type { Place, Return } from '../core/types';

/** Where the way back is kept on the device, whole. The shell gives the real one. */
export interface Keep {
  read(): string | null;
  write(text: string): void;
}

export interface WayBack {
  push(record: Return): void;
  /** a record is gone once it's used */
  pop(): Return | undefined;
  depth(): number;
  /** Home: one press from any depth */
  empty(): void;
}

/** The core looks at the record; here it's said in one sentence. */
export function refusal(record: Return): TypeError | null {
  const checked = checkReturn(record);
  if (checked.ok) return null;
  const wrong = checked.faults.map((fault) => `${fault.at}: ${fault.why}`).join('; ');
  return new TypeError(`a way back was refused: ${wrong}`);
}

const letters = (place: Place | undefined): string =>
  place
    ? [
        place.source,
        place.sha256,
        place.range[0],
        place.range[1],
        place.surface,
        place.seat ?? '',
      ].join('|')
    : '';

/** The same letter, scroll, second and half-written answer. */
export function sameSpot(a: Return, b: Return): boolean {
  return (
    a.room === b.room &&
    letters(a.place) === letters(b.place) &&
    a.scroll === b.scroll &&
    a.cue === b.cue &&
    a.draft === b.draft &&
    a.seat === b.seat &&
    a.focus === b.focus &&
    a.phase === b.phase &&
    a.attempt?.id === b.attempt?.id &&
    a.attempt?.cursor === b.attempt?.cursor
  );
}

function kept(keep: Keep | undefined): Return[] {
  try {
    const text = keep?.read();
    if (!text) return [];
    const list: unknown = JSON.parse(text);
    if (!Array.isArray(list)) return [];
    return (list as Return[]).filter((record) => checkReturn(record).ok);
  } catch {
    return [];
  }
}

/** One stack for every way back. With a keep it survives the app being closed. */
export function createWayBack(keep?: Keep): WayBack {
  const stack = kept(keep);
  // a device that refuses to keep it doesn't stand in the way: it holds as long as the app is open
  const save = (): void => {
    try {
      keep?.write(JSON.stringify(stack));
    } catch {
      return;
    }
  };
  return {
    push(record) {
      const wrong = refusal(record);
      if (wrong) throw wrong;
      stack.push(structuredClone(record));
      save();
    },
    pop() {
      const record = stack.pop();
      if (record) save();
      return record;
    },
    depth: () => stack.length,
    empty() {
      stack.length = 0;
      save();
    },
  };
}
