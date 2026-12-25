import type { Id, Ms } from '../core/types';
import type { Keep } from '../host/index';
import { silentSpeakers } from '../player/index';
import type { Speakers } from '../player/index';
import { memoryOwnTexts, memoryRows } from '../record/index';
import type { OwnTexts, RowStore } from '../record/index';

/** What differs from device to device, and what a test takes into its own hand. All else is wired the same way everywhere. */
export interface Ports {
  /** the letter of this device; it stands in the number of every note */
  device: Id;
  zone: string;
  now(): Ms;
  /** a new name for an attempt */
  newId(): Id;
  online(): boolean;
  /** where the notes lie */
  rows: RowStore;
  /** the learner's own words, apart from the notes */
  own: OwnTexts;
  speakers: Speakers;
  /** the way back, kept while the app is closed */
  keep?: Keep;
  /** hands a finished file to the learner */
  save(name: string, text: string): Promise<void>;
}

export interface StandIns extends Ports {
  speakers: ReturnType<typeof silentSpeakers>;
  saved: { name: string; text: string }[];
}

/** Stand-ins: they keep in memory, make no sound and call nobody. */
export function standIns(own: Partial<Omit<StandIns, 'saved'>> = {}): StandIns {
  const saved: StandIns['saved'] = [];
  return {
    device: 'a',
    zone: 'Asia/Tokyo',
    now: () => Date.now(),
    newId: () => globalThis.crypto.randomUUID(),
    online: () => true,
    rows: memoryRows(),
    own: memoryOwnTexts(),
    speakers: silentSpeakers(),
    save(name, text) {
      saved.push({ name, text });
      return Promise.resolve();
    },
    ...own,
    saved,
  };
}
