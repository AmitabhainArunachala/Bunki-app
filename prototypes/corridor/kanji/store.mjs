/** The data files, each fetched once and only when it is needed. */
import { LEVELS } from './contract.mjs';

const fileNo = (level) => String(LEVELS.indexOf(level) + 1).padStart(2, '0');

export function createStore(base = new URL('./data/', import.meta.url)) {
  const kept = new Map();
  const get = (name) => {
    if (!kept.has(name)) {
      const wanted = fetch(new URL(name, base)).then((r) => {
        if (!r.ok) throw new Error(`${name}: ${r.status}`);
        return r.json();
      });
      // a failed fetch is not kept, so that the next try can succeed
      wanted.catch(() => kept.delete(name));
      kept.set(name, wanted);
    }
    return kept.get(name);
  };
  const path = () => get('path.json').then((p) => p.levels);
  return {
    path,
    rows: (level) => get(`r-${fileNo(level)}.json`),
    strokes: (level) => get(`s-${fileNo(level)}.json`),
    async levelOf(char) {
      return (await path()).find((level) => level.chars.includes(char))?.id ?? null;
    },
  };
}
