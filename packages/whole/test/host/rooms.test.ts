import { describe, expect, it } from 'vitest';
import { RoomError, createRooms } from '../../src/host/index';
import { bench, standInRoom } from './stand-ins';

describe('the rooms and their life', () => {
  it('out, in, out again', async () => {
    const reader = standInRoom('reader');
    const { standing, rooms } = bench([reader]);
    expect(rooms.life('reader')).toBe('out');
    await standing.go('reader');
    expect(rooms.life('reader')).toBe('in');
    expect(rooms.current()).toBe('reader');
    await standing.back();
    expect(rooms.life('reader')).toBe('out');
    expect(rooms.current()).toBeNull();
  });

  it('one room at a time: a second is refused until the first is left', async () => {
    const { standing, rooms } = bench([standInRoom('reader'), standInRoom('search')]);
    await standing.go('reader');
    await expect(rooms.enter('search', standing.host, {} as HTMLElement)).rejects.toThrow(
      RangeError,
    );
  });

  it('broken on purpose: a room that throws on the way in is caught, and the learner comes home', async () => {
    const reader = standInRoom('reader');
    const { standing, rooms, way } = bench([reader, standInRoom('broken', 'enter')]);
    await standing.go('reader');
    reader.spot = { room: 'reader', scroll: 90, phase: 'reading' };
    await expect(standing.go('broken')).rejects.toBeInstanceOf(RoomError);
    expect(rooms.life('broken')).toBe('failed');
    expect(rooms.trouble()?.during).toBe('enter');
    expect(rooms.current()).toBe('reader');
    expect(reader.cameWith.at(-1)?.scroll).toBe(90);
    expect(way.depth()).toBe(0);
  });

  it('a room that throws on the way out still leaves, with a plain record', async () => {
    const { standing, rooms, way } = bench([standInRoom('stuck', 'exit'), standInRoom('search')]);
    await standing.go('stuck');
    await standing.go('search');
    expect(rooms.current()).toBe('search');
    expect(rooms.trouble()?.during).toBe('exit');
    expect(way.depth()).toBe(1);
    expect((await standing.back())?.room).toBe('stuck');
  });

  it('a room speaks only for itself', async () => {
    const liar = standInRoom('liar');
    const { standing, way } = bench([liar, standInRoom('search')]);
    await standing.go('liar');
    liar.spot = { room: 'search', scroll: 7, phase: 'reading' };
    await standing.go('search');
    expect(way.pop()).toMatchObject({ room: 'liar', scroll: 7 });
  });

  it('refuses a room twice, an unknown room, and a room without its Japanese name', async () => {
    const rooms = createRooms();
    rooms.add(standInRoom('reader'));
    expect(() => rooms.add(standInRoom('reader'))).toThrow(RangeError);
    const nameless = standInRoom('nameless');
    nameless.manifest.name.ja = ' ';
    expect(() => rooms.add(nameless)).toThrow(TypeError);
    await expect(rooms.enter('nowhere', {} as never, {} as HTMLElement)).rejects.toThrow(
      RangeError,
    );
  });

  it.todo(
    'step 0.3: a room is loaded only when it is entered, and its plate (first line, memory) is measured',
  );
  it.todo('step 0.3: what a room needs (network, microphone, pen, sound) is asked for at the door');
  it.todo('step 1: a failed room shows its trouble in English and Japanese, with one way back');
});
