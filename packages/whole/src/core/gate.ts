/** How a check answers: the record, or every reason it was refused. */
export interface Fault {
  at: string;
  code: string;
  why: string;
}
export type Checked<T> = { ok: true; value: T } | { ok: false; faults: Fault[] };

export interface Gate {
  faults: Fault[];
  no(at: string, code: string, why: string): false;
  end<T>(value: unknown): Checked<T>;
}

export function gate(): Gate {
  const faults: Fault[] = [];
  return {
    faults,
    no(at, code, why) {
      faults.push({ at, code, why });
      return false;
    },
    end<T>(value: unknown): Checked<T> {
      return faults.length === 0 ? { ok: true, value: value as T } : { ok: false, faults };
    },
  };
}

export function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
/** a whole number, zero or more */
export function isCount(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
}
export function isText(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0;
}
