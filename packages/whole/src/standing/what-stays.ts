import type { Ms } from '../core/types';
import type { Asked, WhatStays } from './types';

const DAY: Ms = 86_400_000;
/** Under this many answers there is no share. */
export const ENOUGH = 50;

/** Of every target whose first right answer without help is at least `days` old: the first question that came that late or later. */
export function whatStaysOf(asked: Asked[], days: number, now: Ms): WhatStays {
  const byTarget = new Map<string, Asked[]>();
  for (const a of asked) {
    const list = byTarget.get(a.on.id);
    if (list) list.push(a);
    else byTarget.set(a.on.id, [a]);
  }
  let of = 0;
  let right = 0;
  let tooYoung = 0;
  let notAskedSince = 0;
  for (const list of byTarget.values()) {
    list.sort((a, b) => a.at - b.at);
    const first = list.find((a) => a.right && !a.helped);
    if (!first) continue;
    if (now - first.at < days * DAY) {
      tooYoung += 1;
      continue;
    }
    const later = list.find((a) => a.at >= first.at + days * DAY);
    if (!later) {
      notAskedSince += 1;
      continue;
    }
    of += 1;
    if (later.right && !later.helped) right += 1;
  }
  return {
    days,
    of,
    right,
    share: of < ENOUGH ? 'not enough yet' : right / of,
    tooYoung,
    notAskedSince,
  };
}
