/** What may be kept of other people's work, and what only as a pointer. The source decides, never the press. */
import type { Words } from '../core/types';
import type { Catch, WayIn, May } from './types';

export interface Facts {
  door: WayIn;
  /** the learner's own file or recording */
  own?: boolean;
  /** the maker's server lets a page read the file, so the clip is cut on the device */
  readable?: boolean;
  /** a locked film: title, minute and your own line, nothing else */
  locked?: boolean;
}

export function mayOf(f: Facts): May {
  if (f.locked) return 'name it only';
  if (f.own || f.door === 'file') return 'keep the sound';
  if (f.door === 'podcast') return f.readable ? 'keep the sound' : 'play it there';
  if (f.door === 'youtube') return 'play it there';
  if (f.door === 'chrome') return f.readable ? 'keep the sound' : 'play it there';
  return 'name it only';
}

/** Takes away what the source doesn't allow, also when a program could have taken it. */
export function keepOnly(c: Catch): Catch {
  const out: Catch = { ...c, source: { ...c.source } };
  if (out.source.may !== 'keep the sound') delete out.sound;
  if (out.source.may === 'name it only') delete out.picture;
  return out;
}

export const KEPT: Record<May, Words> = {
  'keep the sound': {
    en: 'The sound is kept on this device.',
    ja: '音声はこの端末に保存されます。',
  },
  'play it there': {
    en: 'Plays in its own player, from this second.',
    ja: '元のプレーヤーで、この秒から再生します。',
  },
  'name it only': {
    en: 'Only title, minute and your line are kept.',
    ja: '題名・時間・あなたの書いた行だけを残します。',
  },
};
