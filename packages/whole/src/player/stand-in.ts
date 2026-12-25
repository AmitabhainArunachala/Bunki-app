import type { Ms } from '../core/types';
import type { Sound, VoiceId } from '../host/types';
import type { Run, Speaker, Speakers } from './player';

/** Makes no sound. It counts what it was asked and lets a test move its clock. */
export interface SilentSpeaker extends Speaker {
  started: Sound[];
  stopped: number;
  /** the sound that runs now moves on by this much */
  tick(by: Ms): void;
  end(): void;
  fail(): void;
}

export function silentSpeaker(): SilentSpeaker {
  let now: { at: Ms; paused: boolean; settle(how: 'ended' | 'failed'): void } | null = null;
  const speaker: SilentSpeaker = {
    started: [],
    stopped: 0,
    start(sound): Run {
      speaker.started.push(sound);
      let settle: (how: 'ended' | 'failed') => void = () => {};
      const ended = new Promise<'ended' | 'failed'>((resolve) => {
        settle = resolve;
      });
      const mine = { at: sound.cue?.[0] ?? 0, paused: false, settle };
      now = mine;
      return {
        pause: () => void (mine.paused = true),
        resume: () => void (mine.paused = false),
        stop() {
          speaker.stopped += 1;
          if (now === mine) now = null;
        },
        at: () => mine.at,
        ended,
      };
    },
    tick(by) {
      if (now && !now.paused) now.at += by;
    },
    end() {
      now?.settle('ended');
      now = null;
    },
    fail() {
      now?.settle('failed');
      now = null;
    },
  };
  return speaker;
}

export function silentSpeakers(): Speakers & Record<VoiceId | 'recording', SilentSpeaker> {
  return {
    recording: silentSpeaker(),
    sakura: silentSpeaker(),
    asahi: silentSpeaker(),
    aki: silentSpeaker(),
    takumi: silentSpeaker(),
  };
}
