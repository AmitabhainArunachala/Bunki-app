import { fingerprint } from '../core/fingerprint';
import type { Id, Ms } from '../core/types';
import {
  bytesOf,
  type Allowance,
  type Copy,
  type Handed,
  type Kept,
  type Page,
  type Refusal,
  type Rights,
  type Shelf,
  type Spent,
  type Taken,
} from './types';

type ShelfLine =
  | { t: 'open'; learner: Id; lock: string }
  | { t: 'pair'; device: Id; epoch: number; at: Ms }
  | { t: 'retire'; device: Id; epoch: number; at: Ms }
  | { t: 'keep'; item: Kept }
  /** a number that is taken, with nothing under it: what was too large was left out, and the next ones go on */
  | { t: 'stone'; device: Id; n: number; print: string; why: Refusal; at: Ms };

interface Device {
  epoch: number;
  last: number;
  retired: boolean;
}

export interface StoreOptions {
  learner: Id;
  /** fingerprint of the learner's key; the key itself is never kept */
  lock: string;
  shelf: Shelf;
  now: () => Ms;
  allowance: Allowance;
  /** the study day a moment belongs to; the day rule comes in from outside */
  dayOf: (at: Ms) => number;
}

export function memoryShelf(start: string[] = []): Shelf {
  const kept = [...start];
  return {
    lines: () => [...kept],
    add: (line) => void kept.push(line),
    clear: () => void kept.splice(0),
  };
}

export type LearnerStore = ReturnType<typeof openStore>;

/** One learner's own store. Everything it knows can be worked out again from its shelf. */
export function openStore(options: StoreOptions) {
  const { learner, shelf, now, allowance, dayOf } = options;
  const devices = new Map<Id, Device>();
  const kept: Kept[] = [];
  const byId = new Map<string, Kept>();
  const stones = new Map<string, { print: string; why: Refusal }>();
  const perDay = new Map<number, number>();
  let epoch = 0;
  let lock = options.lock;

  const count = (at: Ms): void => {
    const day = dayOf(at);
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
  };
  const taken = (id: Id, n: number): void => {
    const device = devices.get(id);
    if (device) device.last = Math.max(device.last, n);
  };
  const apply = (line: ShelfLine): void => {
    if (line.t === 'open') lock = line.lock;
    if (line.t === 'pair') devices.set(line.device, { epoch: line.epoch, last: 0, retired: false });
    if (line.t === 'retire') {
      const device = devices.get(line.device);
      if (device) device.retired = true;
      epoch = line.epoch;
    }
    if (line.t === 'keep') {
      const { item } = line;
      kept.push(item);
      byId.set(`${item.device}:${item.n}`, item);
      taken(item.device, item.n);
      if (item.door === 'front') count(item.at);
    }
    if (line.t === 'stone') {
      stones.set(`${line.device}:${line.n}`, line);
      taken(line.device, line.n);
      count(line.at);
    }
  };
  const write = (line: ShelfLine): void => {
    shelf.add(JSON.stringify(line));
    apply(line);
  };

  const old = shelf.lines();
  if (old.length === 0) write({ t: 'open', learner, lock });
  else for (const text of old) apply(JSON.parse(text) as ShelfLine);

  const spent = (): Spent => {
    const day = dayOf(now());
    const notes = perDay.get(day) ?? 0;
    return { day, notes, left: Math.max(0, allowance.notesPerDay - notes) };
  };

  const rights = (id: Id): Rights => {
    const device = devices.get(id);
    if (!device)
      return { known: false, read: false, write: false, bringBack: false, epoch, last: 0 };
    const { retired, last } = device;
    return { known: true, read: true, write: !retired, bringBack: retired, epoch, last };
  };

  const takeOne = (from: Id, item: Handed, door: Kept['door']): Taken => {
    const { device: id, n } = item;
    const no = (why: Refusal, expected?: number): Taken =>
      expected === undefined
        ? { device: id, n, ok: false, why }
        : { device: id, n, ok: false, why, expected };
    const device = devices.get(from);
    if (!device || id !== from) return no('unknown-device');
    const print = fingerprint(`${item.kind}\n${item.at}\n${item.body}`);
    const have = byId.get(`${id}:${n}`);
    if (have) {
      if (have.print !== print) return no('changed');
      return { device: id, n, ok: true, server: have.server, print, again: true };
    }
    const stone = stones.get(`${id}:${n}`);
    if (stone) return no(stone.print === print ? stone.why : 'changed');
    if (device.retired && (door === 'front' || item.epoch !== device.epoch)) return no('retired');
    if (!device.retired && door === 'return') return no('unknown-device');
    if (n !== device.last + 1) return no('gap', device.last + 1);
    if (door === 'front' && spent().left === 0) return no('over-allowance');
    if (bytesOf(item.body) > allowance.bodyBytes) {
      write({ t: 'stone', device: id, n, print, why: 'too-large', at: now() });
      return no('too-large');
    }
    const row: Kept = { ...item, server: kept.length + 1, print, door };
    write({ t: 'keep', item: row });
    return { device: id, n, ok: true, server: row.server, print, again: false };
  };

  return {
    learner,
    opens: (keyPrint: string): boolean => keyPrint === lock,
    rights,
    spent,
    last: (): number => kept.length,

    pair(id: Id): { ok: true; epoch: number; last: number } | { ok: false; why: Refusal } {
      const device = devices.get(id);
      if (device?.retired) return { ok: false, why: 'retired' };
      if (!device) write({ t: 'pair', device: id, epoch, at: now() });
      return { ok: true, epoch, last: device?.last ?? 0 };
    },

    /** The device loses its right to write, and the epoch goes up for everybody. */
    retire(id: Id): { ok: true; epoch: number; last: number } | { ok: false; why: Refusal } {
      const device = devices.get(id);
      if (!device) return { ok: false, why: 'unknown-device' };
      if (!device.retired) write({ t: 'retire', device: id, epoch: epoch + 1, at: now() });
      return { ok: true, epoch, last: device.last };
    },

    /** In the order given, each once: the same thing twice gets its first receipt again. */
    takeIn: (from: Id, items: Handed[], door: Kept['door'] = 'front'): Taken[] =>
      items.map((item) => takeOne(from, item, door)),

    handOut(to: Id, since: number, limit = 200): Page | Refusal {
      if (!rights(to).read) return 'unknown-device';
      const items = kept.slice(since, since + limit);
      return { items, last: kept.length, epoch, more: since + items.length < kept.length };
    },

    copy(engine: string, pageSize = 500): Copy {
      const lines = shelf.lines();
      const pages: string[][] = [];
      for (let i = 0; i < lines.length; i += pageSize) pages.push(lines.slice(i, i + pageSize));
      const print = fingerprint(lines.join('\n'));
      return { form: 1, learner, engine, last: kept.length, epoch, at: now(), pages, print };
    },
  };
}
