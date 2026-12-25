import type { Id, Ms } from '../core/types';
import {
  LARGEST_BODY,
  bytesOf,
  type Answered,
  type Copy,
  type Handed,
  type Kept,
  type Kind,
  type Page,
  type Pocket,
  type Refusal,
  type Rights,
  type Send,
  type Spent,
  type Taken,
} from './types';

export interface Who {
  learner: Id;
  key: string;
  engine: string;
  device: Id;
}

export type Reply<T> = { ok: true; value: T } | { ok: false; status: number; why: Refusal };

/** What goes in at once. A long time without a network is handed in as several deliveries. */
const AT_ONCE = { items: 200, bytes: 256 * 1024 };

/** What the device keeps while the app is closed. */
interface Held {
  epoch: number;
  n: number;
  waiting: Handed[];
  /** taken in by nobody and tried no more, each with its reason: it stays on the device */
  refused: { item: Handed; why: Refusal }[];
}

/** The device's side of the door. It numbers what the device writes and keeps it until the server's receipt is here. */
export function createClient(send: Send, who: Who, pocket?: Pocket) {
  const kept = pocket?.read();
  const held: Held = kept
    ? (JSON.parse(kept) as Held)
    : { epoch: 0, n: 0, waiting: [], refused: [] };
  /** false until the device knows its last number, from its pocket or from the server */
  let knows = Boolean(kept);
  let seen = 0;
  const have: Kept[] = [];
  const save = (): void => pocket?.write(JSON.stringify(held));

  const ask = async <T>(verb: string, body: Record<string, unknown> = {}): Promise<Reply<T>> => {
    const answered: Answered = await send({
      path: `/${who.learner}/${verb}`,
      key: who.key,
      engine: who.engine,
      body: { device: who.device, ...body },
    });
    if (answered.status === 200) return { ok: true, value: answered.body as T };
    return { ok: false, status: answered.status, why: (answered.body as { why: Refusal }).why };
  };

  /** The device kept nothing: what it wrote since goes behind the last number the server has of it. */
  const countOn = (last: number): void => {
    if (knows) return;
    held.waiting = held.waiting.map((item, i) => ({ ...item, n: last + 1 + i }));
    held.n = last + held.waiting.length;
    knows = true;
    save();
  };

  const load = (after: number): Handed[] => {
    const items: Handed[] = [];
    let bytes = 0;
    for (const item of held.waiting) {
      if (item.n <= after) continue;
      bytes += bytesOf(item.body);
      if (items.length > 0 && (items.length === AT_ONCE.items || bytes > AT_ONCE.bytes)) break;
      items.push(item);
    }
    return items;
  };

  const hand = async (verb: 'in' | 'return'): Promise<Reply<{ taken: Taken[] }>> => {
    if (!knows) {
      const stands = await ask<Rights>('rights');
      if (!stands.ok) return stands;
      countOn(stands.value.last);
    }
    const all: Taken[] = [];
    for (let items = load(0); items.length > 0; items = load(items.at(-1)?.n ?? 0)) {
      const reply = await ask<{ taken: Taken[] }>(verb, { items });
      if (!reply.ok) return reply;
      const { taken } = reply.value;
      all.push(...taken);
      for (const one of taken) {
        const item = held.waiting.find((w) => w.n === one.n);
        // a number without its note stands there now; the note stays here, and the ones behind it go on
        const never = !one.ok && one.why === 'too-large';
        if (!item || !(one.ok || never)) continue;
        held.waiting = held.waiting.filter((w) => w !== item);
        if (!one.ok) held.refused.push({ item, why: one.why });
      }
      save();
      if (taken.some((one) => !one.ok && one.why !== 'too-large')) break;
    }
    return { ok: true, value: { taken: all } };
  };

  return {
    found: () => ask<{ learner: Id }>('found'),
    async pair(): Promise<Reply<{ epoch: number; last: number }>> {
      const reply = await ask<{ epoch: number; last: number }>('pair');
      if (reply.ok) {
        held.epoch = reply.value.epoch;
        countOn(reply.value.last);
        save();
      }
      return reply;
    },
    retire: (device: Id) => ask<{ epoch: number }>('retire', { device }),
    rights: () => ask<Rights>('rights'),
    spent: () => ask<Spent>('spent'),
    copy: () => ask<Copy>('copy'),
    putBack: (copy: Copy) => ask<{ learner: Id; last: number }>('back', { copy }),
    forget: () => ask<{ gone: true }>('forget'),

    /** Written on the device first; when the device can't keep it, this throws and nothing has a number. It leaves the
     *  waiting list only when its receipt has come. */
    write(kind: Kind, body: string, at: Ms): Handed {
      if (bytesOf(body) > LARGEST_BODY)
        throw new RangeError(`a ${kind} of more than ${LARGEST_BODY} bytes is not taken`);
      const item: Handed = {
        device: who.device,
        n: held.n + 1,
        epoch: held.epoch,
        kind,
        at,
        body,
      };
      const before = { n: held.n, waiting: held.waiting };
      held.n = item.n;
      held.waiting = [...held.waiting, item];
      try {
        save();
      } catch (error) {
        Object.assign(held, before);
        throw error;
      }
      return item;
    },
    waiting: (): Handed[] => [...held.waiting],
    refused: () => [...held.refused],
    handIn: () => hand('in'),
    /** For a device whose right to write is gone: what it wrote before goes in under its own letter and number. */
    bringBack: () => hand('return'),

    /** Everything not yet seen, in the server's order, page by page. */
    async pull(): Promise<Reply<Kept[]>> {
      for (;;) {
        const reply = await ask<Page>('out', { since: seen });
        if (!reply.ok) return reply;
        have.push(...reply.value.items);
        seen += reply.value.items.length;
        held.epoch = reply.value.epoch;
        save();
        if (!reply.value.more) return { ok: true, value: [...have] };
      }
    },
  };
}
