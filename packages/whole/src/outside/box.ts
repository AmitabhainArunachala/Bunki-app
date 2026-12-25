/** The box: twenty unsure catches at most, the same line never twice. It belongs to the host and is no room. */
import { keepOnly } from './keep';
import type { Box, CardDoor, Catch, Put, Shelf } from './types';

export const BOX_HOLDS = 20;

const tidy = (s: string | undefined): string => (s ?? '').replace(/[\s、。！？!?「」]/gu, '');
const where = (c: Catch): string => c.source.address ?? `title:${c.source.title}`;

/** Same source and overlapping seconds, or no seconds and the same words. */
export function sameLine(a: Catch, b: Catch): boolean {
  if (where(a) !== where(b)) return false;
  if (a.from !== undefined && b.from !== undefined) {
    return a.from <= (b.to ?? b.from) && b.from <= (a.to ?? a.from);
  }
  const la = tidy(a.line);
  return la !== '' && la === tidy(b.line);
}

/** A stand-in until the desk's reading check exists (step 5): Japanese letters, nothing unreadable. */
export function readsWell(line: string | undefined): boolean {
  return !!line && /[\u3040-\u30ff\u4e00-\u9fff]/u.test(line) && !line.includes('\ufffd');
}

const isSure = (c: Catch): boolean =>
  c.sure === 'checked' || (c.sure === 'heard' && readsWell(c.line));

export interface BoxOptions {
  cards: CardDoor;
  holds?: number;
  same?: (a: Catch, b: Catch) => boolean;
}

export function createBox(opt: BoxOptions): Box {
  const holds = opt.holds ?? BOX_HOLDS;
  const same = opt.same ?? sameLine;
  const kept = new Map<string, { c: Catch; shelf: Shelf }>();
  const alias = new Map<string, string>();

  const place = (c: Catch): Shelf => {
    if (!isSure(c)) return 'waiting';
    if (!c.word || !opt.cards.hasEntry(c.word)) return 'no entry yet';
    if (opt.cards.room() < 1) return 'over';
    opt.cards.make(c);
    return 'card';
  };

  const sleepOldest = (): void => {
    const unsure = [...kept.values()]
      .filter((k) => k.shelf === 'waiting')
      .sort((a, b) => a.c.at - b.c.at);
    for (const k of unsure.slice(0, Math.max(0, unsure.length - holds))) k.shelf = 'asleep';
  };

  const list = (s: Shelf): Catch[] =>
    [...kept.values()].filter((k) => k.shelf === s).map((k) => k.c);

  return {
    put(raw: Catch): Put {
      const id = alias.get(raw.id) ?? raw.id;
      const seen = kept.get(id);
      if (seen) return { kept: seen.c, as: 'same', shelf: seen.shelf };

      const c = keepOnly(raw);
      // a word is never made up
      if (!c.line && !c.word) c.sure = 'nothing yet';

      for (const k of kept.values()) {
        if (!same(k.c, c)) continue;
        k.c.also = [...(k.c.also ?? []), { door: c.door, at: c.at }];
        alias.set(c.id, k.c.id);
        return { kept: k.c, as: 'joined', shelf: k.shelf };
      }

      const shelf = place(c);
      kept.set(c.id, { c, shelf });
      sleepOldest();
      return { kept: c, as: 'new', shelf: kept.get(c.id)!.shelf };
    },
    shelf: (id) => kept.get(alias.get(id) ?? id)?.shelf,
    find: (id) => kept.get(alias.get(id) ?? id)?.c,
    waiting: () => list('waiting'),
    asleep: () => list('asleep'),
    all: () => [...kept.values()].map((k) => k.c),
  };
}
