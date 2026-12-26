import type { Ask } from '../ask';
import type { Book } from '../types';
import { parse } from '../store';

/** The line to the helper on this computer. Every call may fail, and the page goes on without it. */
async function post(path: string, body: string, ms: number): Promise<string | null> {
  try {
    const r = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-journal': '1' },
      body,
      signal: AbortSignal.timeout(ms),
    });
    return r.ok ? await r.text() : null;
  } catch {
    return null;
  }
}

export const say = (ask: Ask): Promise<string | null> => post('ask', JSON.stringify(ask), 60_000);

/**
 * An answer that is read while it's still being written. `hear` gets all there is so far; the
 * promise says whether the end was reached.
 */
export async function follow(
  ask: Ask,
  signal: AbortSignal,
  hear: (soFar: string) => void,
): Promise<boolean> {
  try {
    const r = await fetch('ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-journal': '1' },
      body: JSON.stringify(ask),
      signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
    });
    const reader = r.ok ? r.body?.getReader() : undefined;
    if (!reader) return false;
    const letters = new TextDecoder();
    let all = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return all !== '';
      all += letters.decode(value, { stream: true });
      hear(all);
    }
  } catch {
    return false;
  }
}

export const send = async (book: Book): Promise<boolean> =>
  (await post('book', JSON.stringify(book), 10_000)) !== null;

export async function fetchCopy(): Promise<Book | null> {
  try {
    const r = await fetch('book', { signal: AbortSignal.timeout(3000) });
    return r.ok ? parse(await r.text()) : null;
  } catch {
    return null;
  }
}
