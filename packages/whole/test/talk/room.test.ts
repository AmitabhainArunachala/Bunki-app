import { describe, expect, it } from 'vitest';
import { placeIn } from '../../src/core/place';
import type { Proposal } from '../../src/core/types';
import type { Sound } from '../../src/host/types';
import { OPENING, talkRoom } from '../../src/rooms/talk/room';
import type { TalkParts, TalkReads } from '../../src/rooms/talk/sockets';
import { LINES, UNCHECKED, standIns } from '../../src/rooms/talk/stand-ins';
import { CLOCKS } from '../../src/rooms/talk/turn';
import { standInHost } from '../checks/host';
import { data, sheet, type StandInElement } from '../checks/page';

/** what an invented learner's talk reads, with a stopwatch of its own */
const reads = (
  device: 'mac' | 'phone',
  parts: TalkParts = standIns(),
  mics: boolean[] = [],
): TalkReads => {
  let t = 0;
  return {
    ...parts,
    device,
    usual: 900,
    who: 'aki',
    talk: 'talk:invented-1@1',
    ours: (line) => placeIn(`${line.id}@1`, line.ja),
    passed: () => (t += 10),
    mic: (open) => mics.push(open),
  };
};

function page() {
  const { at, root } = sheet();
  const one = (part: string): StandInElement => root.one(data('part', part));
  return { at, one, all: (part: string) => root.all(data('part', part)) };
}

async function* sounds(...letters: string[]): AsyncIterable<Sound> {
  for (const l of letters) yield { ref: `${l}@1`, cue: [0, 1000] };
}

describe('the talk as a room', () => {
  it('a written turn: the learner’s line, then ours in Japanese and English, and no sound was asked for', async () => {
    const { host, noted, played } = standInHost();
    const { at, one } = page();
    const room = talkRoom(reads('phone'));
    await room.enter(host, at);
    one('input').value = 'きのう映画を見ました';
    one('send').click();
    await room.settled();

    expect(one('mine').textContent).toBe('きのう映画を見ました');
    expect(one('mine').getAttribute('data-mark')).toBe('written 書いた');
    expect(one('ja').textContent).toBe(LINES[0]!.ja);
    expect(one('en').textContent).toBe(LINES[0]!.en);
    expect(noted.map((n) => [n.outcome, n.gave, n.by])).toEqual([['answer', 'keys', 'eye']]);
    // the learner's own words travel with the note and beside it, never as the letters of its place
    expect(noted[0]).toMatchObject({
      said: 'きのう映画を見ました',
      place: { surface: OPENING.ja },
    });
    expect(noted[0]).not.toHaveProperty('response');
    expect(played).toEqual([]);
    expect(room.state()).toMatchObject({ phase: 'listening', turns: 1 });
  });

  it('a spoken turn on the Mac, cut into: the player stops and the mind hears up to which word', async () => {
    const watched = standInHost();
    const { at, one } = page();
    const parts = standIns();
    const room = talkRoom(reads('mac', parts));
    await room.enter(watched.host, at);
    one('speak').click();
    await room.hear(sounds('きのう', '映画を見ました'));
    expect(one('mine').getAttribute('data-mark')).toBe('heard 聞こえた');
    room.send({ is: 'tick', at: room.state().lastSound! + 900 });
    await new Promise((r) => setTimeout(r, 0));
    expect(room.state().phase).toBe('speaking');
    expect(watched.played.map((p) => p.voice)).toEqual(['aki']);

    room.send({ is: 'sound', at: room.state().lastSound! + 1500 });
    await room.settled();
    expect(watched.stopped).toBe(1);
    expect(parts.cuts).toEqual([{ line: 'line:1', words: 1 }]);
    expect(room.state().phase).toBe('listening');
  });

  it('a dead microphone: said in both languages, noted as dead, and writing goes on', async () => {
    const { host, noted } = standInHost();
    const { at, one } = page();
    const mics: boolean[] = [];
    const room = talkRoom(reads('mac', standIns(), mics));
    await room.enter(host, at);
    one('speak').click();
    room.send({ is: 'tick', at: room.state().micAlive! + CLOCKS.micDeadAfter });
    await room.settled();
    expect(one('notice').textContent).toContain('You can go on in writing.');
    expect(one('notice').textContent).toContain('文字で続けられます。');
    expect(noted.map((n) => n.outcome)).toEqual(['mic-dead']);
    expect(mics).toEqual([true, false]);
    expect(room.state().mode).toBe('written');
  });

  it('a line the check does not pass is never shown', async () => {
    const { host } = standInHost();
    const { at, one, all } = page();
    const room = talkRoom(reads('phone', standIns([[UNCHECKED, LINES[1]!]])));
    await room.enter(host, at);
    one('input').value = 'こんにちは';
    one('send').click();
    await room.settled();
    expect(all('ours').length).toBe(1);
    expect(one('ja').textContent).toBe(LINES[1]!.ja);
    expect(room.struck()).toBe(1);
  });

  it('at the end one line to mend; a slip that quotes what the learner never wrote is struck out', async () => {
    const signed = (sure: number) => ({ who: 'judge:stand-in', version: '0', sure });
    const slips: Proposal[] = [
      {
        kind: 'slip',
        line: 't:1',
        quotes: ['映画に見ました'],
        better: '映画を見ました',
        signed: signed(0.8),
      },
      {
        kind: 'slip',
        line: 't:1',
        quotes: ['食べったです'],
        better: '食べました',
        signed: signed(0.99),
      },
    ];
    const { host } = standInHost();
    const { at, one } = page();
    const room = talkRoom(reads('phone', standIns(undefined, slips)));
    await room.enter(host, at);
    one('input').value = 'きのう映画に見ました';
    one('send').click();
    await room.settled();
    one('end').click();
    await room.settled();
    expect(one('mend-line').textContent).toBe('きのう映画に見ました');
    expect(room.struck()).toBe(1);
    expect(room.state().phase).toBe('mending');
    one('mended').click();
    expect(room.state().phase).toBe('ended');
    expect(room.exit()).toMatchObject({ room: 'talk' });
  });

  it.todo('step 4: a mended line becomes a note beside the engine and moves no date');
  it.todo('step 4: a door the mind calls is opened only when it stands on the list');
  it.todo('step 4: a talk left halfway opens again where it stood');
  it.todo('step 4: a line of the learner whose note was not kept is handed over again');
  it.todo('step 4: the nod clip on the Mac comes from the shelf, through the one player');
  it.todo('step 4: the tray of three things, and what lay on it shown afterwards');
});
