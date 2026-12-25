import { beforeAll, describe, expect, it } from 'vitest';
import type { NoteId } from '../../src/core/types';
import {
  createStudy,
  sharedEngine,
  standInSeat,
  StudyRefusal,
  type Answer,
  type SharedEngine,
} from '../../src/study/index';

const jst = (iso: string): number => Date.parse(`${iso}+09:00`);
const ITEMS = ['item:read:taberu', 'item:read:nomu', 'item:read:miru'];

let engine: SharedEngine;
beforeAll(async () => {
  engine = await sharedEngine();
}, 60_000);

const answer = (n: number, card: string, at: number, more: Partial<Answer> = {}): Answer => ({
  note: `a:${n}` as NoteId,
  card,
  grade: 'good',
  at,
  zone: 'Asia/Tokyo',
  help: [],
  tryNo: 1,
  knew: null,
  ...more,
});

describe('study: the one door to the shared engine', () => {
  it('opens the engine that already lives in the repository', () => {
    expect(engine.api).toBe('nihongo-study-engine/v1');
    expect(engine.policy).toBeTruthy();
  });

  it('turns the day at four in the learner’s zone, by the engine’s own day function', () => {
    const study = createStudy({ engine, seat: standInSeat(ITEMS) });
    expect(study.day(jst('2026-12-24T03:59:00')).day).toBe('2026-12-23');
    expect(study.day(jst('2026-12-24T04:00:00')).day).toBe('2026-12-24');
    const day = study.day(jst('2026-12-24T12:00:00'));
    expect(day.startsAt).toBe(jst('2026-12-24T04:00:00'));
    expect(day.endsAt).toBe(jst('2026-12-25T04:00:00'));
  });

  it('hands out new cards up to the day’s allowance and no further', () => {
    const study = createStudy({ engine, seat: standInSeat(ITEMS) });
    const t = jst('2026-12-24T09:00:00');
    expect(study.allowance(t)).toEqual({ day: '2026-12-24', newCards: 2, used: 0, left: 2 });
    study.answer(answer(1, study.next(t)!.key, t));
    study.answer(answer(2, study.next(t + 1000)!.key, t + 1000));
    expect(study.allowance(t + 2000).left).toBe(0);
    expect(study.next(t + 2000)).toBeNull();
    expect(study.next(jst('2026-12-25T04:00:00'))?.state).toBe(1);
  });

  it('asks a due card before a new one, and an answer gives a Decision with its Due', () => {
    const study = createStudy({ engine, seat: standInSeat(ITEMS) });
    const t = jst('2026-12-24T09:00:00');
    const first = study.next(t)!;
    const said = study.answer(answer(1, first.key, t));
    expect(said.effect).toBe('counted');
    expect(said.due?.at).toBe(t + 600_000);
    expect(said.due?.because).toBe('a:1');
    expect(study.next(t + 600_000)?.key).toBe(first.key);
  });

  it('an answer with help, a second try and an answer before its time are practice and move nothing', () => {
    const study = createStudy({ engine, seat: standInSeat(ITEMS) });
    const t = jst('2026-12-24T09:00:00');
    const key = study.next(t)!.key;
    const helped = study.answer(
      answer(1, key, t, { help: [{ cue: 'reading', at: t - 500, before: 'answer' }] }),
    );
    expect(helped.effect).toBe('practice');
    expect(study.answer(answer(2, key, t, { tryNo: 2 })).effect).toBe('practice');
    expect(study.card(key)?.due).toBeNull();
    study.answer(answer(3, key, t));
    expect(study.answer(answer(4, key, t + 1000)).reason).toBe('not-due');
    expect(study.card(key)?.due?.because).toBe('a:3');
  });

  it('undo gives the card back as it was', () => {
    const study = createStudy({ engine, seat: standInSeat(ITEMS) });
    const t = jst('2026-12-24T09:00:00');
    const key = study.next(t)!.key;
    study.answer(answer(1, key, t));
    expect(study.undo('a:1', t + 1000).reason).toBe('undo');
    expect(study.card(key)).toMatchObject({ state: 0, due: null, head: null });
    expect(study.allowance(t + 1000).used).toBe(0);
    expect(study.undo('a:1', t + 2000).effect).toBe('held');
  });

  it('takes an answer only for the card it handed out: an allowance of one stays one', () => {
    const seat = standInSeat(ITEMS, { learnerTimezone: 'Asia/Tokyo', newPerDayTotal: 1 });
    const study = createStudy({ engine, seat });
    const t = jst('2026-12-24T09:00:00');
    const first = study.next(t)!.key;
    expect(study.answer(answer(1, first, t)).effect).toBe('counted');
    expect(study.next(t + 1000)).toBeNull();
    const others = ITEMS.map((item) => `card:${item}`).filter((key) => key !== first);
    for (const [i, key] of others.entries()) {
      expect(study.answer(answer(i + 2, key, t + 2000))).toMatchObject({
        effect: 'practice',
        reason: 'not-offered',
      });
      expect(study.card(key)).toMatchObject({ reps: 0, due: null });
    }
    expect(study.allowance(t + 3000)).toMatchObject({ used: 1, left: 0 });
  });

  it('broken on purpose: an engine that lets help move a date is caught, and the date has not moved', () => {
    const seat = standInSeat(ITEMS);
    const study = createStudy({ engine, seat });
    const t = jst('2026-12-24T09:00:00');
    const key = study.next(t)!.key;
    seat.breakIt('help-moves-the-date');
    const helped = answer(1, key, t, { help: [{ cue: 'meaning', at: t - 1, before: 'answer' }] });
    expect(() => study.answer(helped)).toThrow(StudyRefusal);
    expect(() => study.answer({ ...helped, note: 'a:2', at: t + 1 })).toThrow(
      /date-moved-outside-the-list/,
    );
    expect(study.card(key)).toMatchObject({ due: null, reps: 0 });
    expect(study.next(t + 2)?.key).toBe(key);
  });

  it('broken on purpose: a refused answer from another device stops none that come after it', () => {
    const seat = standInSeat(ITEMS);
    const study = createStudy({ engine, seat });
    const t = jst('2026-12-24T09:00:00');
    const [one, two] = ITEMS.map((item) => `card:${item}`) as [string, string];
    seat.breakIt('help-moves-the-date');
    const said = study.deliver([
      answer(1, one, t, { help: [{ cue: 'meaning', at: t - 1, before: 'answer' }] }),
      answer(2, two, t),
    ]);
    expect(said.map((d) => [d.note, d.effect, d.reason])).toEqual([
      ['a:1', 'left-out', 'not-allowed'],
      ['a:2', 'counted', 'first-answer-due'],
    ]);
    expect(study.card(one)?.due).toBeNull();
    expect(study.card(two)?.reps).toBe(1);
  });

  it('broken on purpose: a taking back that is not on the list moves nothing', () => {
    const seat = standInSeat(ITEMS);
    const t = jst('2026-12-24T09:00:00');
    let written = 0;
    const study = createStudy({
      engine,
      seat: {
        ...seat,
        undo(note, at) {
          const card = seat.cards()[0]!;
          const due = { at: at + 1, unit: 'days', because: note, policy: 'x@1' } as const;
          return {
            decision: { note, effect: 'practice', reason: 'noted' },
            card: { ...card, due: { ...due, provisional: true, reason: 'broken' } },
            write: () => void (written += 1),
          };
        },
      },
    });
    const key = study.next(t)!.key;
    study.answer(answer(1, key, t));
    const due = study.card(key)?.due;
    expect(() => study.undo('a:1', t + 1000)).toThrow(/date-moved-outside-the-list/);
    expect(written).toBe(0);
    expect(study.card(key)?.due).toEqual(due);
  });

  it.todo('step 2: the seat is the engine’s replica backend over the record, not the stand-in');
  it.todo(
    'step 2: early answers count when nothing else waits and half a step has passed, marked early',
  );
  it.todo('step 2: the day at four comes from the engine’s studyDayBounds, for new cards too');
  it.todo('step 2: an import moves a date only with its source and its days');
  it.todo('step 3: setting aside and I know this, and taking either back');
  it.todo('step 3: a withdrawn question freezes its date until the old answers were looked at');
  it.todo('step 3: a new rule counts from its set day on; old answers keep their old rule');
  it.todo(
    'step 3: corrections of three kinds: clearer keeps the date, invalid freezes it, another starts fresh',
  );
});
