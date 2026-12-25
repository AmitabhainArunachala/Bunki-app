import { describe, expect, it } from 'vitest';

import type { Return, Room } from '../../src/index';
import { startShell } from '../../src/shell/shell';
import { addressOf, moveForKey, roomOfAddress } from '../../src/shell/way';
import { standInDocument } from '../checks/page';
import { smallParts, smallRoom } from './small-room';

const ids = ['room:a', 'room:b', 'room:c'];

function threeRooms(seen: (Return | undefined)[] = []): Room[] {
  return ids.map((id) => {
    const room = smallRoom(id);
    return {
      ...room,
      async enter(host, at, back) {
        if (id === 'room:a') seen.push(back);
        await room.enter(host, at, back);
      },
      exit: () => ({ room: id, scroll: id === 'room:a' ? 240 : 0, phase: 'reading' }),
    };
  });
}

describe('the way between rooms', () => {
  it('keys: Alt and a number goes to a room, Escape goes back, a field keeps its keys', () => {
    expect(moveForKey({ key: '2', code: 'Digit2', altKey: true }, ids)).toEqual({ to: 'room:b' });
    expect(moveForKey({ key: 'Escape' }, ids)).toEqual({ back: true });
    expect(moveForKey({ key: '9', code: 'Digit9', altKey: true }, ids)).toBeNull();
    expect(moveForKey({ key: '2', code: 'Digit2' }, ids)).toBeNull();
    expect(moveForKey({ key: 'Escape', typing: true }, ids)).toBeNull();
  });

  it('an address names a room and nothing else', () => {
    expect(roomOfAddress(addressOf('room:b'), ids)).toBe('room:b');
    expect(roomOfAddress('#/room:nowhere', ids)).toBeNull();
    expect(roomOfAddress('#/%E0%A4%A', ids)).toBeNull();
  });

  it('keyboard and phone walk the same way, and a room gets its own seat back', async () => {
    const page = standInDocument();
    const seen: (Return | undefined)[] = [];
    const parts = smallParts();
    const shell = startShell({ document: page.document, rooms: threeRooms(seen), parts });
    await shell.settled();
    expect(shell.here()).toBe('room:a');

    page.body.find('data-room', 'room:b')?.fire('click'); // phone: the bar
    await shell.settled();
    expect(shell.here()).toBe('room:b');
    expect(page.body.find('data-room', 'room:b')?.getAttribute('aria-current')).toBe('page');

    page.body.fire('keydown', { key: '3', code: 'Digit3', altKey: true }); // keyboard
    await shell.settled();
    expect(shell.here()).toBe('room:c');

    page.body.fire('keydown', { key: 'Escape' });
    await shell.settled();
    page.body.find('data-shell', 'back')?.fire('click');
    await shell.settled();
    expect(shell.here()).toBe('room:a');
    expect(seen.at(-1)?.scroll).toBe(240);
  });

  it('only one room stands on the stage', async () => {
    const page = standInDocument();
    const parts = smallParts();
    const shell = startShell({ document: page.document, rooms: threeRooms(), parts });
    void shell.go('room:b');
    void shell.go('room:c');
    await shell.settled();
    expect(shell.here()).toBe('room:c');
    expect(
      page.body.find('data-shell', 'stage')?.children.filter((kid) => kid.tagName === 'P'),
    ).toHaveLength(2);
  });

  it('broken on purpose: a room that does not open leaves the learner where they stood', async () => {
    const page = standInDocument();
    const parts = smallParts();
    const broken: Room = {
      ...smallRoom('room:broken'),
      enter: () => Promise.reject(new Error('broken on purpose')),
    };
    const rooms = [smallRoom('room:a'), broken];
    const shell = startShell({ document: page.document, rooms, parts });
    await shell.settled();
    await shell.go('room:broken');
    expect(page.body.find('data-shell', 'stage')?.textContent).toContain('門');
    expect(shell.here()).toBe('room:a');
  });

  it.todo('step 0.3: every place has an address of its own, not only every room');
  it.todo('step 3: nine screens at most: a tenth room stops the build');
});
