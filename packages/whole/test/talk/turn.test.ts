import { describe, expect, it } from 'vitest';
import {
  CLOCKS,
  begin,
  faults,
  run,
  step,
  turnAfter,
  type Effect,
  type TalkEvent,
  type TurnState,
} from '../../src/rooms/talk/turn';

const did = (log: { effects: Effect[] }[]) => log.flatMap((l) => l.effects.map((e) => e.do));
const last = (log: { state: TurnState }[]) => log[log.length - 1]!.state;
const said = [{ letters: 'きのう', from: 0, to: 400, sure: 0.9 }];

/** An invented learner on a Mac whose usual pause is 0.9 s says something and stops. */
const spoke: TalkEvent[] = [
  { is: 'open', at: 0 },
  { is: 'sound', at: 100 },
  { is: 'heard', at: 500, words: said, canEnd: true },
  { is: 'mic', at: 600 },
];

describe('the turn of a talk', () => {
  it('nods 0.3 s after the last sound and waits on', () => {
    const log = run(begin('mac', 'spoken', 900), [...spoke, { is: 'tick', at: 400 }]);
    expect(last(log).phase).toBe('pausing');
    expect(log[log.length - 1]!.effects).toEqual([{ do: 'nod', clip: true }]);
    expect(did(log)).not.toContain('your-turn');
  });

  it('decides the turn after the usual pause, and notes a spoken answer', () => {
    const log = run(begin('mac', 'spoken', 900), [
      ...spoke,
      { is: 'tick', at: 400 },
      { is: 'mic', at: 900 },
      { is: 'tick', at: 1000 },
    ]);
    expect(last(log).phase).toBe('thinking');
    expect(log[log.length - 1]!.effects).toEqual([
      { do: 'note', outcome: 'answer', gave: 'mouth' },
      { do: 'your-turn' },
    ]);
  });

  it('waits twice as long when the sentence cannot end there', () => {
    const s = { ...begin('mac', 'spoken', 900), canEnd: false };
    expect(turnAfter(s)).toBe(1800);
  });

  it('keeps silence that is meant apart from no answer', () => {
    const meant = run(begin('mac', 'spoken', 900), [
      { is: 'open', at: 0 },
      { is: 'pass', at: 3000 },
    ]);
    expect(meant[1]!.effects[0]).toEqual({ do: 'note', outcome: 'silence-meant', gave: 'nothing' });

    const thinking = run(begin('mac', 'spoken', 900), [
      { is: 'open', at: 0 },
      { is: 'mic', at: 7000 },
      { is: 'tick', at: 8000 },
    ]);
    expect(did(thinking)).toEqual(['mic']);

    const none = run(begin('mac', 'written', 900), [
      { is: 'open', at: 0 },
      { is: 'tick', at: CLOCKS.noAnswerAfter },
    ]);
    expect(none[1]!.effects[0]).toEqual({ do: 'note', outcome: 'no-answer', gave: 'nothing' });
  });

  it('a dead microphone is not the learner’s silence: it is noted as dead and the talk goes on in writing', () => {
    const log = run(begin('mac', 'spoken', 900), [
      { is: 'open', at: 0 },
      { is: 'tick', at: CLOCKS.micDeadAfter },
    ]);
    expect(log[1]!.effects).toEqual([
      { do: 'mic', open: false },
      { do: 'note', outcome: 'mic-dead', gave: 'nothing' },
      { do: 'write-instead', why: 'mic-dead' },
    ]);
    expect(last(log)).toMatchObject({ mic: 'dead', mode: 'written', phase: 'listening' });
    const on = step(last(log), { is: 'typed', at: 5000, text: 'きのう映画を見ました' });
    expect(on.state.phase).toBe('thinking');
    expect(on.effects.map((e) => e.do)).toEqual(['show', 'note', 'your-turn']);
  });

  it('being interrupted on the Mac: silence within 0.3 s, and the mind is told up to which word', () => {
    const log = run(begin('mac', 'spoken', 900), [
      ...spoke,
      { is: 'tick', at: 1000 },
      { is: 'first-words', at: 2100, line: 'line:1' },
      { is: 'word', at: 2300, line: 'line:1', n: 1 },
      { is: 'word', at: 2600, line: 'line:1', n: 2 },
      { is: 'sound', at: 2700 },
    ]);
    expect(log[log.length - 1]!.effects).toEqual([
      { do: 'hush', within: 300 },
      { do: 'cut', line: 'line:1', words: 2 },
    ]);
    expect(last(log)).toMatchObject({ phase: 'listening', line: null, heard: [] });
  });

  it('on the phone you take turns: the microphone is shut while a line of ours plays', () => {
    const log = run(begin('phone', 'spoken', 900), [
      ...spoke,
      { is: 'tick', at: 400 },
      { is: 'mic', at: 900 },
      { is: 'tick', at: 1000 },
      { is: 'first-words', at: 2100, line: 'line:1' },
      { is: 'sound', at: 2500 },
      { is: 'line-ended', at: 4000, line: 'line:1' },
    ]);
    expect(log[4]!.effects).toEqual([{ do: 'nod', clip: false }]);
    expect(log[log.length - 2]!.state.phase).toBe('speaking');
    expect(log[log.length - 2]!.effects).toEqual([]);
    expect(last(log)).toMatchObject({ phase: 'listening', mic: 'open', turns: 1 });
    expect(faults(log)).toEqual([]);
  });

  it('takes the turn back when the learner speaks on after it was decided', () => {
    const log = run(begin('mac', 'spoken', 900), [
      ...spoke,
      { is: 'tick', at: 1000 },
      { is: 'sound', at: 1300 },
    ]);
    expect(log[log.length - 1]!.effects).toEqual([{ do: 'take-back' }]);
    expect(last(log).phase).toBe('listening');
  });

  it('says so when the first words are later than two seconds', () => {
    const log = run(begin('mac', 'spoken', 900), [
      ...spoke,
      { is: 'tick', at: 1000 },
      { is: 'mic', at: 2900 },
      { is: 'tick', at: 3100 },
    ]);
    expect(log[log.length - 1]!.effects).toEqual([{ do: 'late', by: 100 }]);
  });

  it('written and spoken in one room: a typed line is a turn, with no nod and no microphone', () => {
    const log = run(begin('phone', 'written', 900), [
      { is: 'open', at: 0 },
      { is: 'typed', at: 4000, text: ' 元気です ' },
      { is: 'first-words', at: 4500, line: 'line:1' },
      { is: 'line-ended', at: 6000, line: 'line:1' },
      { is: 'mode', at: 6100, to: 'spoken' },
    ]);
    expect(did(log)).toEqual(['show', 'note', 'your-turn', 'mic']);
    expect(log[1]!.effects[1]).toEqual({ do: 'note', outcome: 'answer', gave: 'keys' });
    expect(last(log)).toMatchObject({ mode: 'spoken', mic: 'open' });
  });

  it('ends with one line to mend, and then nothing moves it', () => {
    const log = run(begin('mac', 'spoken', 900), [
      ...spoke,
      { is: 'end', at: 900 },
      { is: 'mended', at: 5000 },
      { is: 'sound', at: 6000 },
    ]);
    expect(did(log)).toEqual(['mic', 'show', 'mic', 'mend']);
    expect(last(log).phase).toBe('ended');
  });

  it('broken on purpose: a machine that leaves the phone’s microphone open is caught', () => {
    const broken = (s: TurnState, e: TalkEvent) => {
      const out = step(s, e);
      const mic = out.state.phase === 'speaking' ? ('open' as const) : out.state.mic;
      return { state: { ...out.state, mic }, effects: out.effects };
    };
    const events: TalkEvent[] = [
      ...spoke,
      { is: 'tick', at: 1000 },
      { is: 'first-words', at: 2100, line: 'line:1' },
    ];
    expect(faults(run(begin('phone', 'spoken', 900), events, broken))).toEqual([
      'the phone has its microphone open while a line of ours plays',
    ]);
    expect(faults(run(begin('phone', 'spoken', 900), events))).toEqual([]);
  });

  it.todo('step 4: the clocks are measured from Japan, a hundred turns, ninety within two seconds');
  it.todo('step 4: twenty interruptions on a real Mac, every one silent within 0.3 s');
  it.todo('step 4: the usual pause is learnt from the learner’s own turns, per device');
  it.todo('step 4: a bad line steps down: live, taking turns, a voice message, writing');
});
