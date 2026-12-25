import { beforeAll, describe, expect, it } from 'vitest';
import type { NoteId } from '../../src/core/types';
import {
  createStudy,
  sharedEngine,
  standInSeat,
  type Answer,
  type Grade,
  type SharedEngine,
} from '../../src/study/index';

/** Section 7. The aim: the date a single device would have given. */
const jst = (iso: string): number => Date.parse(`${iso}+09:00`);
const CARD = 'card:item:read:taberu';

let engine: SharedEngine;
beforeAll(async () => {
  engine = await sharedEngine();
}, 60_000);

const said = (note: string, grade: Grade, at: string, knew: string | null): Answer => ({
  note: note as NoteId,
  card: CARD,
  grade,
  at: jst(at),
  zone: 'Asia/Tokyo',
  help: [],
  tryNo: 1,
  knew: knew as NoteId | null,
});

// 24 December: Good at 03:59, then Again on the phone at 04:10 and Good on the Mac at 04:11
const first = said('mac:1', 'good', '2026-12-24T03:59:00', null);
const phone = said('phone:1', 'again', '2026-12-24T04:10:00', 'mac:1');
const mac = said('mac:2', 'good', '2026-12-24T04:11:00', 'mac:1');
const ONE_DEVICE = jst('2026-12-24T04:21:00');

const dueAfter = (answers: Answer[]): number | undefined => {
  const study = createStudy({ engine, seat: standInSeat(['item:read:taberu']) });
  study.deliver(answers);
  return study.card(CARD)?.due?.at;
};

describe('study: two devices', () => {
  it('one device alone says 24 December, 04:21: at 04:11 the card was due again and both answers count', () => {
    expect(dueAfter([first, phone, mac])).toBe(ONE_DEVICE);
  });

  it.fails('red until the rule is right: both orders of delivery give 24 December, 04:21', () => {
    expect(dueAfter([first, mac, phone])).toBe(ONE_DEVICE);
    expect(dueAfter([first, phone, mac])).toBe(ONE_DEVICE);
  });

  it('agreement alone is not enough: today the two orders differ, and the wrong one says 31 December', () => {
    expect(dueAfter([first, mac, phone])).toBe(jst('2026-12-31T04:11:00'));
  });

  it('an answer delivered twice moves the date once', () => {
    expect(dueAfter([first, first, phone, phone, mac, mac])).toBe(ONE_DEVICE);
  });

  it.todo('section 7: a revision first, and the answer given offline is refused as stale-content');
  it.todo('section 7: the answer first, then the revision, and the answer counts for a week');
  it.todo('section 7: every case that broke the five earlier rules');
  it.todo('section 7: the 16 histories with one answer too many');
  it.todo('section 7: the four histories with a wrong clock');
  it.todo('section 7: the 16 left-out answers leave a trace, each with its reason');
  it.todo('section 7: three devices');
  it.todo('section 7: a clock three days fast');
  it.todo('section 7: undo, setting aside, help and withdrawal in between');
  it.todo('section 7: every delivery twice and backwards');
  it.todo('section 7: of two answers the lower grade counts, and both stay to be seen');
  it.todo(
    'section 7: the new rule runs silently beside the old one until no date differs without a reason',
  );
});
