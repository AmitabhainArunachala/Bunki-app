import { describe, expect, it, vi } from 'vitest';

import { standIns } from '../../src/index';
import type { Encounter, Host, Room } from '../../src/index';
import { inventedLearner } from '../../src/parts/index';
import { savedWords, startShell } from '../../src/shell/shell';
import { standInDocument, type StandInElement } from '../checks/page';
import { smallParts, smallRoom } from './small-room';

/** waits for the thing itself and not for a time: the Mac that runs this may be busy */
const seen = (check: () => void) => vi.waitFor(check, { interval: 2, timeout: 3000 });
const kept = async (ports: ReturnType<typeof standIns>) =>
  (await ports.rows.page({ limit: 10 })).rows.map(
    (row) => JSON.parse(row.bytes) as { learner: string; body: Encounter },
  );

describe('a touch, from the finger to "saved"', () => {
  it('goes finger → room → host → the one writer → the word "saved", for the invented learner', async () => {
    const page = standInDocument();
    const ports = standIns();
    const parts = smallParts(ports);
    const shell = startShell({ document: page.document, rooms: [smallRoom()], parts });
    await shell.settled();
    expect(page.body.find('data-shell', 'learner')?.textContent).toContain(inventedLearner.name.ja);

    page.body.find('data-word')?.fire('click');
    await seen(() => expect(shell.saved()).toBe('saved'));

    const notes = await kept(ports);
    expect(notes).toHaveLength(1);
    expect(notes[0]?.learner).toBe(inventedLearner.id);
    expect(notes[0]?.body.place.surface).toBe('門');
    const line = page.body.find('data-shell', 'saved')?.textContent ?? '';
    expect(line).toBe(savedWords.saved);
    expect(line).toContain('Saved');
    expect(line).toContain('保存しました');
  });

  it('broken on purpose: a device that keeps nothing never reads "saved"', async () => {
    const page = standInDocument();
    const ports = standIns();
    ports.rows = { ...ports.rows, add: () => Promise.reject(new Error('the disk is full')) };
    const parts = smallParts(ports);
    const shell = startShell({ document: page.document, rooms: [smallRoom()], parts });
    await shell.settled();

    page.body.find('data-word')?.fire('click');
    await seen(() => expect(shell.saved()).toBe('failed'));
    expect(page.body.find('data-shell', 'saved')?.textContent).toBe(savedWords.failed);
    expect(page.body.find('data-shell', 'saved')?.textContent).not.toContain('Saved ·');
  });

  it('two touches at once: one that was lost is not covered up by one that was kept', async () => {
    const page = standInDocument();
    const ports = standIns();
    const { add } = ports.rows;
    let rows = 0;
    ports.rows = {
      ...ports.rows,
      add: (row) => (++rows === 1 ? Promise.reject(new Error('the disk was full')) : add(row)),
    };
    const parts = smallParts(ports);
    const shell = startShell({ document: page.document, rooms: [smallRoom()], parts });
    await shell.settled();
    const read: (string | null)[] = [];
    const line = page.body.find('data-shell', 'saved') as StandInElement;
    const set = line.setAttribute.bind(line);
    line.setAttribute = (name, value) => void (read.push(value), set(name, value));

    page.body.find('data-word')?.fire('click');
    page.body.find('data-word')?.fire('click');
    await seen(() => expect(read).toHaveLength(4));
    expect(await kept(ports)).toHaveLength(1);
    expect(read).not.toContain('saved');
    expect(shell.saved()).toBe('failed');

    page.body.find('data-word')?.fire('click');
    await seen(() => expect(shell.saved()).toBe('saved'));
  });

  it('without a network the note is on the device and the line says so', async () => {
    const page = standInDocument();
    const ports = standIns({ online: () => false });
    const parts = smallParts(ports);
    const shell = startShell({ document: page.document, rooms: [smallRoom()], parts });
    await shell.settled();
    page.body.find('data-word')?.fire('click');
    await seen(() => expect(shell.saved()).toBe('waiting'));
    expect(await kept(ports)).toHaveLength(1);
  });

  it('the one player outlives the room, and only a touch makes a sound', async () => {
    const page = standInDocument();
    const ports = standIns();
    let host: Host | undefined;
    const loud: Room = {
      ...smallRoom('room:loud'),
      async enter(given) {
        host = given;
      },
    };
    const parts = smallParts(ports);
    const rooms = [loud, smallRoom('room:quiet')];
    const shell = startShell({ document: page.document, rooms, parts });
    await shell.settled();
    await expect(host?.play({ ref: 'clip:stand-in@1' }).done).resolves.toBe('failed');
    expect(ports.speakers.recording.started).toHaveLength(0);

    page.body.fire('pointerdown');
    const playing = host?.play({ ref: 'clip:stand-in@1' });
    let how = 'running';
    void playing?.done.then((end) => (how = end));
    await shell.go('room:quiet');
    expect(shell.here()).toBe('room:quiet');
    expect(shell.playing()?.id).toBe(playing?.id);
    expect(how).toBe('running');
  });

  it.todo('step 2: "waiting" turns to "saved" when the server has answered, on two devices');
});
