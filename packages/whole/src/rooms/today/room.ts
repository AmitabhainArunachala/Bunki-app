import type { Id, Place, Return, Target, Words } from '../../core/types';
import type { Room } from '../../host/types';
import { todayManifest } from './manifest';

/** One thing to do. It has no number and no urgency, so the screen cannot show either. */
export interface Offer {
  id: Id;
  what: Place | Target;
  line: Words;
}

/** What the room reads: today's things, worked out from the record. */
export interface TodayReads {
  offers(): Promise<readonly Offer[]>;
}

export const THREE = 3;

/** Three things, never a list: the first three, each once. What is left over is not counted. */
export function threeOf(offers: readonly Offer[]): Offer[] {
  const seen = new Set<Id>();
  const three: Offer[] = [];
  for (const offer of offers) {
    if (seen.has(offer.id)) continue;
    seen.add(offer.id);
    three.push(offer);
    if (three.length === THREE) break;
  }
  return three;
}

const HEAD = { en: 'Today', ja: '今日' };
const EMPTY = {
  en: 'Nothing is waiting. Go where you like.',
  ja: '今日はここまで。好きなところへどうぞ。',
};
const QUIET = {
  en: 'Today could not be worked out just now. Nothing is lost.',
  ja: '今日の分をまだ用意できません。何も失われていません。',
};

export function createTodayRoom(reads: TodayReads): Room {
  let focus: Id | undefined;

  return {
    manifest: todayManifest,

    async enter(host, at, back) {
      const doc = at.ownerDocument;
      focus = back?.focus;
      at.replaceChildren();

      const two = (tag: string, line: Words): HTMLElement => {
        const el = doc.createElement(tag);
        const ja = doc.createElement('span');
        ja.lang = 'ja';
        ja.textContent = line.ja;
        const en = doc.createElement('span');
        en.lang = 'en';
        en.textContent = line.en;
        el.append(ja, en);
        return el;
      };

      at.append(two('h1', HEAD));

      let three: Offer[];
      try {
        three = threeOf(await reads.offers());
      } catch {
        at.append(two('p', QUIET));
        return;
      }
      if (three.length === 0) {
        at.append(two('p', EMPTY));
        return;
      }
      for (const offer of three) {
        const button = two('button', offer.line);
        button.addEventListener('click', () => {
          focus = offer.id;
          void host.open(offer.what);
        });
        at.append(button);
      }
    },

    exit() {
      const back: Return = { room: todayManifest.id, scroll: 0, phase: 'reading' };
      if (focus !== undefined) back.focus = focus;
      return back;
    },
  };
}
