import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RULES, judge, tell, type Rule } from './rings';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', '..', 'src');
const fixture = join(here, 'fixture', 'src');

const inSrc = judge(src);
const inFixture = judge(fixture);

const found = (rule: Rule): string[] => inSrc.filter((offence) => offence.rule === rule).map(tell);

describe('the rings of the whole app', () => {
  it('every part has a ring: a new folder under src is named in rings.ts before it is built on', () => {
    expect(found('no-ring')).toEqual([]);
  });

  it('an arrow only points inward: core, then host, then the rooms, the mind and the server', () => {
    expect(found('outward')).toEqual([]);
  });

  it('no room imports another room', () => {
    expect(found('room-to-room')).toEqual([]);
  });

  it('a room gets the core and the host’s words, and nothing else: no part, no package', () => {
    expect(found('past-the-host')).toEqual([]);
  });

  it('a room and the mind never import the record or the study engine', () => {
    expect(found('storage')).toEqual([]);
  });

  it('a room looks at no clock, and at no date somebody hands it', () => {
    expect(found('clock')).toEqual([]);
  });

  it('only the parts and the shell wire things together: everybody else takes types alone', () => {
    expect(found('wiring')).toEqual([]);
  });

  it('what lies behind the host knows no room and no screen, so that a second shell can take it whole', () => {
    expect([...found('names-a-room'), ...found('screen')]).toEqual([]);
  });

  it('no import leaves src by a path, but for the packages this one is built on', () => {
    expect(found('leaves-src')).toEqual([]);
  });
});

describe('the ring check catches what is planted for it', () => {
  it('finds each planted offender, under its own rule', () => {
    expect(inFixture.map(tell)).toEqual([
      "core/outward.ts:2 outward: core -> host ('../host/host')",
      'core/screen.ts:2 screen: core -> document',
      'core/screen.ts:3 screen: core -> HTMLElement',
      "host/host.ts:2 wiring: host -> player ('../player/player')",
      "mind/peek.ts:2 storage: mind -> record ('../record/rows')",
      "parts/wired.ts:4 names-a-room: parts -> rooms/b ('../rooms/b/room')",
      "rooms/a/room.ts:3 room-to-room: rooms/a -> rooms/b ('../b/room')",
      "rooms/a/room.ts:4 storage: rooms/a -> study ('../../study/engine')",
      'rooms/c/room.ts:14 clock: rooms/c -> Date',
      'rooms/c/room.ts:15 clock: rooms/c -> savedAt',
      "rooms/c/room.ts:3 past-the-host: rooms/c -> node:path ('node:path')",
      "rooms/c/room.ts:5 leaves-src: rooms/c -> ../../domain/src/index ('../../../../domain/src/index')",
      "rooms/c/room.ts:6 past-the-host: rooms/c -> host ('../../host/host')",
      "rooms/c/room.ts:7 past-the-host: rooms/c -> player ('../../player/player')",
      'stray/thing.ts:1 no-ring: stray -> stray',
      "study/borrowed.ts:3 leaves-src: study -> ../../persistence/src/hash ('../../../persistence/src/hash')",
    ]);
  });

  it('has something planted for every rule', () => {
    const planted = new Set(inFixture.map((offence) => offence.rule));
    expect(RULES.filter((rule) => !planted.has(rule))).toEqual([]);
  });

  it('lets the shell wire every part, the core have its fingerprint, and a part take a neighbour’s types', () => {
    const told = inFixture.map((offence) => offence.file);
    for (const file of ['shell/wire.ts', 'core/print.ts', 'rooms/b/room.ts', 'host/types.ts'])
      expect(told).not.toContain(file);
  });
});
