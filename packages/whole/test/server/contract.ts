import { describe, expect, it } from 'vitest';
import { createClient, type Who } from '../../src/server/client';
import type { House, HouseOptions } from '../../src/server/house';
import {
  LARGEST_BODY,
  type Copy,
  type Handed,
  type Page,
  type Pocket,
  type Send,
  type Taken,
} from '../../src/server/types';

export const ENGINE = 'engine-a';
export const DAY = 24 * 3_600_000;
export const START = Date.UTC(2031, 0, 10, 12);

export interface Bench {
  send: Send;
  house: House;
  clock: { now: number };
  /** the same shelves under a new house, as after the server was stopped and started */
  restart(): Promise<Bench>;
  close(): Promise<void>;
}
export type Make = (options?: Partial<HouseOptions>) => Promise<Bench>;

export const who = (device: string, learner = 'learner-one-0001'): Who => ({
  learner,
  key: `key-of-${learner}-0123456789`,
  engine: ENGINE,
  device,
});

/** a device's own memory, for an app that is closed and opened again */
const pocketOf = (): Pocket => {
  let text: string | null = null;
  return { read: () => text, write: (next) => void (text = next) };
};

/** Hands the same three things in twice and reads them back. Returns what went wrong, in plain words. */
export async function eachOnce(send: Send): Promise<string[]> {
  const faults: string[] = [];
  const me = who('mac');
  const client = createClient(send, me);
  await client.found();
  await client.pair();
  const items = [1, 2, 3].map((i) => client.write('answer', `answer ${i}`, START + i));
  const first = await client.handIn();
  const again = await send({
    path: `/${me.learner}/in`,
    key: me.key,
    engine: ENGINE,
    body: { device: 'mac', items },
  });
  const pulled = await client.pull();
  if (!first.ok || !pulled.ok) return ['the door refused a plain delivery'];
  const twice = (again.body as { taken: Taken[] }).taken;
  if (pulled.value.length !== 3)
    faults.push(`three were handed in, ${pulled.value.length} lie there`);
  if (pulled.value.some((kept, i) => kept.server !== i + 1)) faults.push('the order has holes');
  if (twice.some((t) => !t.ok || !t.again)) faults.push('a repeat was not answered as a repeat');
  first.value.taken.forEach((t, i) => {
    const second = twice[i];
    if (t.ok && second?.ok && t.server !== second.server) faults.push('a repeat got a new number');
  });
  return faults;
}

/** The same questions for the store behind a function and for the server behind 127.0.0.1. */
export function contract(name: string, make: Make): void {
  describe(`the learner's own store: ${name}`, () => {
    it('opens only with the right key, the right engine, and for a learner it knows', async () => {
      const bench = await make();
      const me = createClient(bench.send, who('mac'));
      expect((await me.found()).ok).toBe(true);
      expect(await me.found()).toMatchObject({ ok: false, status: 409, why: 'taken' });
      const thief = createClient(bench.send, { ...who('mac'), key: 'another-key-0123456789' });
      expect(await thief.pair()).toMatchObject({ ok: false, status: 401, why: 'locked' });
      const stranger = createClient(bench.send, who('mac', 'learner-two-0002'));
      expect(await stranger.pair()).toMatchObject({ ok: false, status: 404 });
      const old = createClient(bench.send, { ...who('mac'), engine: 'engine-before' });
      expect(await old.pair()).toMatchObject({ ok: false, status: 426, why: 'old-engine' });
      await bench.close();
    });

    it('takes in order and each once', async () => {
      const bench = await make();
      expect(await eachOnce(bench.send)).toEqual([]);
      await bench.close();
    });

    it('refuses a hole in a device’s numbers, a changed repeat, and a device it has not met', async () => {
      const bench = await make();
      const me = who('mac');
      const mac = createClient(bench.send, me);
      await mac.found();
      const raw = async (device: string, items: Handed[]): Promise<Taken[]> => {
        const path = `/${me.learner}/in`;
        const answered = await bench.send({
          path,
          key: me.key,
          engine: ENGINE,
          body: { device, items },
        });
        return (answered.body as { taken: Taken[] }).taken;
      };
      const item = (n: number, body: string): Handed => ({
        device: 'mac',
        n,
        epoch: 0,
        kind: 'note',
        at: START,
        body,
      });
      expect(await raw('mac', [item(1, 'a')])).toMatchObject([
        { ok: false, why: 'unknown-device' },
      ]);
      await mac.pair();
      expect(await raw('mac', [item(1, 'a'), item(3, 'c')])).toMatchObject([
        { ok: true, server: 1 },
        { ok: false, why: 'gap', expected: 2 },
      ]);
      expect(await raw('mac', [item(1, 'not a')])).toMatchObject([{ ok: false, why: 'changed' }]);
      expect(await raw('phone', [item(2, 'b')])).toMatchObject([
        { ok: false, why: 'unknown-device' },
      ]);
      await bench.close();
    });

    it('gives two devices one order, the order of arrival', async () => {
      const bench = await make();
      const mac = createClient(bench.send, who('mac'));
      const phone = createClient(bench.send, who('phone'));
      await mac.found();
      await mac.pair();
      await phone.pair();
      phone.write('answer', 'phone 04:10', START + 10);
      mac.write('answer', 'mac 04:11', START + 11);
      await mac.handIn();
      await phone.handIn();
      const a = await mac.pull();
      const b = await phone.pull();
      expect(a.ok && a.value.map((k) => k.body)).toEqual(['mac 04:11', 'phone 04:10']);
      expect(b).toEqual(a);
      await bench.close();
    });

    it('lets an old device read and bring back what it wrote before, and nothing new', async () => {
      const bench = await make();
      const mac = createClient(bench.send, who('mac'));
      const phone = createClient(bench.send, who('phone'));
      await mac.found();
      await mac.pair();
      await phone.pair();
      phone.write('answer', 'never sent', START);
      expect(await mac.retire('phone')).toMatchObject({ ok: true, value: { epoch: 1 } });
      expect(await phone.rights()).toMatchObject({
        value: { read: true, write: false, bringBack: true, epoch: 1 },
      });
      expect(await phone.handIn()).toMatchObject({
        value: { taken: [{ ok: false, why: 'retired' }] },
      });
      expect(phone.waiting()).toHaveLength(1);
      expect(await phone.bringBack()).toMatchObject({ value: { taken: [{ ok: true, n: 1 }] } });
      expect(phone.waiting()).toHaveLength(0);
      expect((await phone.pull()).ok).toBe(true);
      await phone.pull();
      phone.write('answer', 'written after the right was gone', START + 5);
      expect(await phone.bringBack()).toMatchObject({
        value: { taken: [{ ok: false, why: 'retired' }] },
      });
      expect(await phone.pair()).toMatchObject({ ok: false, why: 'retired' });
      const all = await mac.pull();
      expect(all.ok && all.value).toMatchObject([{ device: 'phone', n: 1, door: 'return' }]);
      await bench.close();
    });

    it('keeps a day’s allowance, and the next day has a new one', async () => {
      const bench = await make({ allowance: { notesPerDay: 2, bodyBytes: 20 } });
      const mac = createClient(bench.send, who('mac'));
      await mac.found();
      await mac.pair();
      for (const i of [1, 2, 3]) mac.write('note', `note ${i}`, bench.clock.now + i);
      expect(await mac.handIn()).toMatchObject({
        value: { taken: [{ ok: true }, { ok: true }, { ok: false, why: 'over-allowance' }] },
      });
      expect(await mac.spent()).toMatchObject({ value: { notes: 2, left: 0 } });
      bench.clock.now += DAY;
      expect(await mac.handIn()).toMatchObject({ value: { taken: [{ ok: true, server: 3 }] } });
      mac.write('note', 'a note far longer than twenty letters', bench.clock.now);
      expect(await mac.handIn()).toMatchObject({
        value: { taken: [{ ok: false, why: 'too-large' }] },
      });
      await bench.close();
    });

    it('counts on after the app was opened again, also on a device that kept nothing', async () => {
      const bench = await make();
      const first = createClient(bench.send, who('mac'));
      await first.found();
      await first.pair();
      for (const body of ['one', 'two']) first.write('note', body, START);
      await first.handIn();

      const second = createClient(bench.send, who('mac'));
      for (const body of ['three', 'four', 'five']) second.write('note', body, START);
      expect(await second.handIn()).toMatchObject({
        value: { taken: [3, 4, 5].map((n) => ({ n, ok: true, again: false })) },
      });
      expect(second.waiting()).toEqual([]);
      const third = createClient(bench.send, who('mac'));
      await third.pair();
      expect(third.write('note', 'six', START).n).toBe(6);
      await third.handIn();
      const all = await third.pull();
      expect(all.ok && all.value.map((one) => one.body)).toEqual(
        ['one', 'two', 'three', 'four', 'five', 'six'], // prettier-ignore
      );
      await bench.close();
    });

    it('what was written without a network waits on the device while the app is closed, and goes in once', async () => {
      const bench = await make();
      const pocket = pocketOf();
      let network = true;
      const send: Send = (asked) =>
        network ? bench.send(asked) : Promise.reject(new Error('no network'));
      const before = createClient(send, who('phone'), pocket);
      await before.found();
      await before.pair();
      before.write('answer', 'on the train', START);
      await before.handIn();
      network = false;
      before.write('answer', 'in the tunnel', START + 1);
      await expect(before.handIn()).rejects.toThrow('no network');

      const after = createClient(send, who('phone'), pocket);
      after.write('answer', 'still in the tunnel', START + 2);
      expect(after.waiting().map((one) => [one.n, one.body])).toEqual([
        [2, 'in the tunnel'],
        [3, 'still in the tunnel'],
      ]);
      network = true;
      expect((await after.handIn()).ok).toBe(true);
      expect(after.waiting()).toEqual([]);
      const all = await after.pull();
      expect(all.ok && all.value.map((one) => one.server)).toEqual([1, 2, 3]);
      await bench.close();
    });

    it('broken on purpose: a note that is too large stops none of the notes behind it', async () => {
      const bench = await make({ allowance: { notesPerDay: 100, bodyBytes: 30 } });
      const pocket = pocketOf();
      const mac = createClient(bench.send, who('mac'), pocket);
      await mac.found();
      await mac.pair();
      // eleven letters, and thirty-three bytes
      for (const body of ['あいうえおかきくけこさ', 'small one', 'small two'])
        mac.write('note', body, START);
      expect(await mac.handIn()).toMatchObject({
        value: { taken: [{ n: 1, ok: false, why: 'too-large' }, { ok: true }, { ok: true }] },
      });
      expect(mac.waiting()).toEqual([]);
      // it isn't lost: the device has it, with the reason
      const again = createClient(bench.send, who('mac'), pocket);
      expect(again.refused()).toMatchObject([
        { why: 'too-large', item: { body: 'あいうえおかきくけこさ' } },
      ]);
      const later = await bench.restart();
      const there = createClient(later.send, who('mac'), pocket);
      there.write('note', 'small three', START);
      expect(await there.handIn()).toMatchObject({ value: { taken: [{ n: 4, ok: true }] } });
      await bench.close();
      await later.close();
    });

    it('a note larger than any server takes gets no number at all, and a device that is full says so', () => {
      const pocket = pocketOf();
      const mac = createClient(() => Promise.reject(new Error('no network')), who('mac'), pocket);
      expect(() => mac.write('note', 'x'.repeat(LARGEST_BODY + 1), START)).toThrow(/not taken/u);
      pocket.write = () => {
        throw new Error('the disk is full');
      };
      expect(() => mac.write('note', 'one', START)).toThrow('the disk is full');
      expect(mac.waiting()).toEqual([]);
    });

    it('a long time without a network goes in as several deliveries, in order', async () => {
      const bench = await make();
      let deliveries = 0;
      const mac = createClient((asked) => {
        if (asked.path.endsWith('/in')) deliveries += 1;
        return bench.send(asked);
      }, who('mac'));
      await mac.found();
      await mac.pair();
      for (let i = 0; i < 450; i += 1) mac.write('answer', `answer ${i}`, START + i);
      expect((await mac.handIn()).ok).toBe(true);
      expect([deliveries, mac.waiting().length]).toEqual([3, 0]);
      const all = await mac.pull();
      expect(all.ok && all.value.map((one) => one.body)).toEqual(
        Array.from({ length: 450 }, (_, i) => `answer ${i}`),
      );
      await bench.close();
    });

    it('copies itself at night, and a copy counts only once it was opened', async () => {
      const bench = await make();
      const me = who('mac');
      const mac = createClient(bench.send, me);
      await mac.found();
      await mac.pair();
      mac.write('answer', 'one', START);
      await mac.handIn();
      const { house, clock } = bench;
      expect(house.night()).toEqual([{ learner: me.learner, last: 1 }]);
      expect(house.safeCopy(me.learner)).toBeNull();
      expect(house.openCopy(me.learner)).toMatchObject({ last: 1 });
      expect(house.safeCopy(me.learner)).toEqual({ last: 1, at: clock.now });

      // the next night's copy isn't the safe one before it was opened too
      const tonight = clock.now;
      clock.now += DAY;
      mac.write('answer', 'two', clock.now);
      await mac.handIn();
      expect(house.night()).toEqual([{ learner: me.learner, last: 2 }]);
      expect(house.safeCopy(me.learner)).toEqual({ last: 1, at: tonight });
      await bench.close();
    });

    it('goes back from a copy only into an empty place, whole, and with the key', async () => {
      const bench = await make();
      const mac = createClient(bench.send, who('mac'));
      await mac.found();
      await mac.pair();
      for (const i of [1, 2, 3]) mac.write('answer', `answer ${i}`, START + i);
      await mac.handIn();
      const made = await mac.copy();
      if (!made.ok) throw new Error('no copy');
      const copy: Copy = made.value;
      expect(await mac.putBack(copy)).toMatchObject({ ok: false, why: 'not-empty' });

      const empty = await make();
      const there = createClient(empty.send, who('mac'));
      const torn: Copy = { ...copy, pages: [copy.pages.flat().slice(0, -1)] };
      expect(await there.putBack(torn)).toMatchObject({
        ok: false,
        status: 422,
        why: 'broken-copy',
      });
      const thief = createClient(empty.send, { ...who('mac'), key: 'another-key-0123456789' });
      expect(await thief.putBack(copy)).toMatchObject({ ok: false, why: 'locked' });
      expect(await there.putBack(copy)).toMatchObject({ ok: true, value: { last: 3 } });
      expect(await there.copy()).toMatchObject({ value: { print: copy.print, last: 3 } });

      // the device that comes back after the way back hands in what it still holds: nothing lies there twice
      const pocket = pocketOf();
      const unsent = { device: 'mac', epoch: 0, kind: 'answer', at: START + 3, body: 'answer 3' };
      pocket.write(JSON.stringify({ epoch: 0, n: 3, waiting: [{ ...unsent, n: 3 }], refused: [] }));
      const holds = createClient(empty.send, who('mac'), pocket);
      holds.write('answer', 'answer 4', START + 4);
      expect(await holds.handIn()).toMatchObject({
        value: {
          taken: [
            { ok: true, again: true },
            { ok: true, again: false, server: 4 },
          ],
        },
      });
      const page = await empty.send({
        path: `/${who('mac').learner}/out`,
        key: who('mac').key,
        engine: ENGINE,
        body: { device: 'mac', since: 0 },
      });
      expect((page.body as Page).items).toHaveLength(4);
      await bench.close();
      await empty.close();
    });

    it('knows everything again after a restart', async () => {
      const bench = await make();
      const mac = createClient(bench.send, who('mac'));
      await mac.found();
      await mac.pair();
      mac.write('answer', 'before the restart', START);
      await mac.handIn();
      await mac.retire('mac');
      const later = await bench.restart();
      const again = createClient(later.send, who('mac'));
      expect(await again.rights()).toMatchObject({ value: { write: false, epoch: 1 } });
      expect(await again.pull()).toMatchObject({
        value: [{ body: 'before the restart', server: 1 }],
      });
      await bench.close();
      await later.close();
    });

    it('forgets one learner, and nobody else notices', async () => {
      const bench = await make();
      const one = createClient(bench.send, who('mac', 'learner-one-0001'));
      const two = createClient(bench.send, who('mac', 'learner-two-0002'));
      for (const client of [one, two]) {
        await client.found();
        await client.pair();
        client.write('answer', 'mine', START);
        await client.handIn();
      }
      expect(await one.forget()).toMatchObject({ ok: true });
      expect(await one.pair()).toMatchObject({ ok: false, status: 404 });
      expect(await two.pull()).toMatchObject({ value: [{ body: 'mine' }] });
      await bench.close();
    });
  });
}
