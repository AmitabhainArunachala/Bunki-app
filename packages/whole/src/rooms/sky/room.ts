import type { Return, Words } from '../../core/types';
import type { Host, Room } from '../../host/types';
import { skyManifest } from './manifest';
import { seatOf, seatRef } from './socket';
import type { SkyDoor, SkyId, SkyTable, SkyVolume } from './socket';

export interface SkyReads {
  door: SkyDoor;
  table: SkyTable;
  /** the switch; off, nothing of the sky is loaded */
  on(): boolean;
}

const SAYS = {
  off: {
    en: 'The sky is switched off. Its words are here.',
    ja: '空はオフです。言葉はここにあります。',
  },
  failed: {
    en: 'The sky could not finish loading. Its words are here.',
    ja: '空を読み込めませんでした。言葉はここにあります。',
  },
  noPage: { en: 'This light has no page yet.', ja: 'この光にはまだページがありません。' },
};

export function createSkyRoom(reads: SkyReads): Room {
  let volume: SkyVolume | undefined;
  let focus: string | undefined;
  let seat: string | undefined;

  function say(at: HTMLElement, line: Words): void {
    const p = at.ownerDocument.createElement('p');
    p.setAttribute('role', 'status');
    const ja = at.ownerDocument.createElement('span');
    ja.lang = 'ja';
    ja.textContent = line.ja;
    const en = at.ownerDocument.createElement('span');
    en.lang = 'en';
    en.textContent = line.en;
    p.append(ja, en);
    at.append(p);
  }

  /** Where a machine cannot draw the sky: the same words, each a door. */
  function list(host: Host, at: HTMLElement): void {
    const nav = at.ownerDocument.createElement('nav');
    for (const word of reads.table.words) {
      const button = at.ownerDocument.createElement('button');
      button.lang = 'ja';
      button.textContent = word.label.ja;
      button.setAttribute('aria-label', `${word.label.ja} · ${word.label.en}`);
      button.addEventListener('click', () => {
        focus = word.on.id;
        void host.open(word.on);
      });
      nav.append(button);
    }
    at.append(nav);
  }

  return {
    manifest: skyManifest,

    async enter(host, at, back) {
      at.replaceChildren();
      volume = undefined;
      focus = back?.focus;
      seat = seatOf(back?.seat);

      if (!reads.on()) {
        say(at, SAYS.off);
        list(host, at);
        return;
      }

      const stage = at.ownerDocument.createElement('div');
      at.append(stage);
      try {
        volume = await reads.door(stage, {
          onOpen(id: SkyId) {
            const target = reads.table.toTarget(id);
            if (!target) {
              say(at, SAYS.noPage);
              return;
            }
            seat = volume?.save() ?? seat;
            focus = target.id;
            void host.open(target);
          },
        });
      } catch {
        at.replaceChildren();
        say(at, SAYS.failed);
        list(host, at);
        return;
      }

      if (seat !== undefined) {
        volume.restore(seat);
        return;
      }
      const star = focus === undefined ? undefined : reads.table.toSky(focus);
      if (star) volume.fly(star);
    },

    exit() {
      const back: Return = { room: skyManifest.id, scroll: 0, phase: 'reading' };
      if (focus !== undefined) back.focus = focus;
      const now = volume?.save() ?? seat;
      if (now !== undefined) back.seat = seatRef(now);
      volume?.close();
      volume = undefined;
      return back;
    },
  };
}
