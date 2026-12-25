import type { Id, Ms } from '../core/types';
import type { Playing, Sound, VoiceId } from '../host/types';

export const VOICES = ['sakura', 'asahi', 'aki', 'takumi'] as const satisfies readonly VoiceId[];

/** One sound as a voice gives it. */
export interface Run {
  pause(): void;
  resume(): void;
  stop(): void;
  /** where it is in the sound */
  at(): Ms;
  ended: Promise<'ended' | 'failed'>;
}

/** The seam. Behind it stands today's player; in tests something that makes no sound. */
export interface Speaker {
  start(sound: Sound): Run;
}
/** One for each voice, and one for recordings nobody of ours speaks: a talk, a film, a file. */
export type Speakers = Record<VoiceId | 'recording', Speaker>;

export interface Player {
  /** the learner pressed a speaker; the next play may sound */
  press(): void;
  play(sound: Sound): Playing;
  /** the second of the running sound, for the way back */
  at(): Ms | undefined;
  playing(): { id: Id; sound: Sound; paused: boolean } | null;
  /** the button in the corner; only this stops a voice that reads */
  pause(): void;
  resume(): void;
}

export interface PlayerSeams {
  speakers: Speakers;
  clock?: () => Ms;
  /** how long a press stays good */
  pressFor?: Ms;
}

const known = (id: string): id is VoiceId => (VOICES as readonly string[]).includes(id);

interface Current {
  id: Id;
  sound: Sound;
  run: Run;
  paused: boolean;
  finish(how: 'ended' | 'stopped' | 'failed'): void;
}

export function createPlayer(seams: PlayerSeams): Player {
  const clock = seams.clock ?? Date.now;
  const pressFor = seams.pressFor ?? 1000;
  let pressedAt: Ms | null = null;
  let current: Current | null = null;
  let count = 0;

  const mute = (id: Id): Playing => ({
    id,
    pause() {},
    resume() {},
    stop() {},
    done: Promise.resolve('failed'),
  });

  return {
    press() {
      pressedAt = clock();
    },
    play(sound) {
      count += 1;
      const id = `play:${count}`;
      const pressed = pressedAt !== null && clock() - pressedAt <= pressFor;
      pressedAt = null;
      const speaker =
        sound.voice === undefined
          ? seams.speakers.recording
          : known(sound.voice)
            ? seams.speakers[sound.voice]
            : undefined;
      if (!pressed || !speaker) return mute(id);

      if (current) {
        const earlier = current;
        earlier.run.stop();
        earlier.finish('stopped');
      }
      let run: Run;
      try {
        run = speaker.start(sound);
      } catch {
        return mute(id);
      }
      let settle: (how: 'ended' | 'stopped' | 'failed') => void = () => {};
      const done = new Promise<'ended' | 'stopped' | 'failed'>((resolve) => {
        settle = resolve;
      });
      const mine: Current = {
        id,
        sound,
        run,
        paused: false,
        finish(how) {
          if (current === mine) current = null;
          settle(how);
        },
      };
      current = mine;
      run.ended.then(mine.finish, () => mine.finish('failed'));
      return {
        id,
        pause() {
          if (current === mine) pauseNow();
        },
        resume() {
          if (current === mine) resumeNow();
        },
        stop() {
          if (current !== mine) return;
          run.stop();
          mine.finish('stopped');
        },
        done,
      };
    },
    at: () => current?.run.at(),
    playing: () =>
      current ? { id: current.id, sound: current.sound, paused: current.paused } : null,
    pause: () => pauseNow(),
    resume: () => resumeNow(),
  };

  function pauseNow(): void {
    if (!current || current.paused) return;
    current.run.pause();
    current.paused = true;
  }
  function resumeNow(): void {
    if (!current || !current.paused) return;
    current.run.resume();
    current.paused = false;
  }
}
