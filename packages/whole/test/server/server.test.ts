import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createDoor } from '../../src/server/door';
import { createHouse, type HouseOptions } from '../../src/server/house';
import { fileShelves, httpSend, listenLocal } from '../../src/server/node';
import { memoryShelf } from '../../src/server/store';
import type { Handed, Kept, Send, Shelf } from '../../src/server/types';
import { contract, eachOnce, ENGINE, START, type Bench, type Make } from './contract';

const inMemory: Make = async (options = {}) => {
  const shelves = new Map<string, Shelf>();
  const clock = { now: START };
  const shelfFor = (learner: string): Shelf => {
    const shelf = shelves.get(learner) ?? memoryShelf();
    shelves.set(learner, shelf);
    return shelf;
  };
  const build = (): Bench => {
    const settings: HouseOptions = { engine: ENGINE, now: () => clock.now, shelfFor, ...options };
    const house = createHouse(settings);
    return {
      send: createDoor(house),
      house,
      clock,
      restart: () => Promise.resolve(build()),
      close: () => Promise.resolve(),
    };
  };
  return build();
};

const onLocalhost: Make = async (options = {}) => {
  const folder = mkdtempSync(join(tmpdir(), 'whole-server-'));
  const clock = { now: START };
  const build = async (last: boolean): Promise<Bench> => {
    const shelfFor = await fileShelves(folder);
    const settings: HouseOptions = { engine: ENGINE, now: () => clock.now, shelfFor, ...options };
    const house = createHouse(settings);
    const server = await listenLocal(createDoor(house));
    return {
      send: httpSend(server.url),
      house,
      clock,
      restart: () => build(true),
      close: async () => {
        await server.close();
        if (last) rmSync(folder, { recursive: true, force: true });
      },
    };
  };
  const first = await build(false);
  const close = first.close;
  let restarted = false;
  return {
    ...first,
    restart: () => {
      restarted = true;
      return first.restart();
    },
    close: async () => {
      await close();
      if (!restarted) rmSync(folder, { recursive: true, force: true });
    },
  };
};

contract('behind a function, in memory', inMemory);
contract('behind 127.0.0.1, on a file', onLocalhost);

/** A wrong server, built on purpose: it files whatever it is handed, every time. */
const takesTwice = (): Send => {
  const kept: Kept[] = [];
  return ({ path, body }) => {
    const verb = path.split('/')[2];
    const items = ((body as { items?: Handed[] }).items ?? []).map((item) => {
      const row: Kept = { ...item, server: kept.length + 1, print: '', door: 'front' };
      kept.push(row);
      return {
        device: item.device,
        n: item.n,
        ok: true,
        server: row.server,
        print: '',
        again: false,
      };
    });
    if (verb === 'in') return Promise.resolve({ status: 200, body: { taken: items } });
    if (verb === 'out') {
      const page = { items: kept, last: kept.length, epoch: 0, more: false };
      return Promise.resolve({ status: 200, body: page });
    }
    return Promise.resolve({ status: 200, body: { epoch: 0, last: 0 } });
  };
};

describe('the test itself', () => {
  it('catches a server that files a repeat twice', async () => {
    const faults = await eachOnce(takesTwice());
    expect(faults).toContain('three were handed in, 6 lie there');
    expect(faults).toContain('a repeat was not answered as a repeat');
  });

  it('is served on 127.0.0.1 only: the client refuses every other address', () => {
    expect(() => httpSend('http://192.0.2.1:8080')).toThrow('only 127.0.0.1 is served');
    expect(() => httpSend('https://example.invalid')).toThrow();
  });
});

describe('what is open', () => {
  it.todo(
    'step 0.2: the nightly copy is made by itself and lies away from the machine it is made on; today night() has to be called and the copy stays in memory',
  );
  it.todo(
    'step 1: the door for an answer that was never sent checks more than the epoch the device claims (ticket 1-05)',
  );
  it.todo(
    'step 1: notes of a kind the server does not know are handed on untouched, with their `must` list',
  );
  it.todo(
    'step 2: the body is the engine’s own event or the Note of core/types.ts, checked at the door; today it is an unread string',
  );
  it.todo(
    'step 2: a device put back from a backup is told in both languages what to do; today it only sees `changed`',
  );
  it.todo('step 2: a copy in pages has the fingerprint of the export of the same record');
  it.todo('step 2: entry 20001 and ten years at sixty a day are not refused');
  it.todo(
    'step 2: the day of the allowance is the core’s day rule (modules/study-day.mjs), not four o’clock in UTC',
  );
  it.todo('step 2: the key is compared in constant time and a wrong one is slowed down');
  it.todo(
    'step 2: every refusal has a sentence for the learner in English and Japanese; today it is a code for the shell',
  );
  it.todo(
    'before any stranger: ten thousand learners, each on a store of their own, and allowances for voice and model calls per learner',
  );
});
