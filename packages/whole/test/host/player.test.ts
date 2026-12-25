import { describe, expect, it } from 'vitest';
import type { Sound } from '../../src/host/types';
import { VOICES, createPlayer, silentSpeakers } from '../../src/player/index';
import { bench, standInRoom } from './stand-ins';

const sound = { ref: 'sound:stand-in@1' } as const;

function player(pressFor = 1000) {
  const speakers = silentSpeakers();
  const clock = { now: 0 };
  return { speakers, clock, player: createPlayer({ speakers, clock: () => clock.now, pressFor }) };
}

describe('the one player', () => {
  it('broken on purpose: a play without a press makes no sound and is caught as failed', async () => {
    const { player: p, speakers } = player();
    const playing = p.play(sound);
    await expect(playing.done).resolves.toBe('failed');
    expect(speakers.recording.started).toHaveLength(0);
    expect(p.playing()).toBeNull();
  });

  it('one press is one sound, and an old press is no press', async () => {
    const { player: p, speakers, clock } = player();
    const first = speakers.recording;
    p.press();
    p.play(sound);
    expect(first.started).toHaveLength(1);
    await expect(p.play(sound).done).resolves.toBe('failed');
    p.press();
    clock.now = 5000;
    await expect(p.play(sound).done).resolves.toBe('failed');
    expect(first.started).toHaveLength(1);
  });

  it('one at a time: the next sound stops the one before', async () => {
    const { player: p, speakers } = player();
    const first = speakers.recording;
    p.press();
    const a = p.play(sound);
    p.press();
    const b = p.play({ ref: 'sound:other@1' });
    await expect(a.done).resolves.toBe('stopped');
    expect(first.stopped).toBe(1);
    expect(p.playing()?.id).toBe(b.id);
    first.end();
    await expect(b.done).resolves.toBe('ended');
    expect(p.playing()).toBeNull();
  });

  it('pause holds the second, resume goes on from it', () => {
    const { player: p, speakers } = player();
    const first = speakers.recording;
    p.press();
    p.play({ ...sound, cue: [2000, 9000] });
    first.tick(500);
    p.pause();
    first.tick(500);
    expect(p.at()).toBe(2500);
    expect(p.playing()?.paused).toBe(true);
    p.resume();
    first.tick(500);
    expect(p.at()).toBe(3000);
  });

  it('the four agreed voices behind the seam, and no fifth', async () => {
    const { player: p, speakers } = player();
    expect(VOICES).toEqual(['sakura', 'asahi', 'aki', 'takumi']);
    for (const voice of VOICES) {
      p.press();
      p.play({ ...sound, voice });
      expect(speakers[voice].started).toHaveLength(1);
    }
    p.press();
    const fifth = { ...sound, voice: 'fifth' } as unknown as Sound;
    await expect(p.play(fifth).done).resolves.toBe('failed');
  });

  it('goes on when a room closes', async () => {
    const { standing, player: p, voice } = bench([standInRoom('reader'), standInRoom('search')]);
    await standing.go('reader');
    p.press();
    const playing = standing.host.play(sound);
    voice.tick(1000);
    await standing.go('search');
    await standing.back();
    standing.home();
    voice.tick(1000);
    expect(p.playing()?.id).toBe(playing.id);
    expect(p.at()).toBe(2000);
    expect(voice.stopped).toBe(0);
  });

  it.todo(
    'step 0.3: the seam is filled by modules/nihongo-speech/audio/speech-player.mjs (ticket 0.3-09)',
  );
  it.todo(
    'step 0.3: the press comes from a real pointer or key event on a speaker, never from a script',
  );
  it.todo('step 1: the pause button stands in the corner of every room while a voice reads');
  it.todo('step 1: the second is put back into the sound when the way back carries one');
  it.todo('step 1: the player survives a change of pole, not only of room');
});
