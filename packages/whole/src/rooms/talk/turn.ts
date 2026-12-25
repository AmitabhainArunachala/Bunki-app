/** The turn of a talk as a pure machine: a state, an event with its moment, a new state and what to do. No clock, no screen, no sound. */
import type { Encounter, Id, Ms } from '../../core/types';
import type { Heard } from '../../host/talk';

/** The clocks of contracts section 20. Aims until they are measured from Japan. */
export const CLOCKS = {
  nodAfter: 300,
  silentWithin: 300,
  firstWordsAim: 1200,
  firstWordsLimit: 2000,
  micDeadAfter: 2000,
  noAnswerAfter: 30000,
} as const;

export type Mode = 'spoken' | 'written';
export type Device = 'mac' | 'phone';
export type Phase =
  'idle' | 'listening' | 'pausing' | 'thinking' | 'speaking' | 'mending' | 'ended';

export interface TurnState {
  phase: Phase;
  mode: Mode;
  device: Device;
  /** the learner's own usual pause */
  usual: Ms;
  mic: 'shut' | 'open' | 'dead';
  /** the last sign of life from the microphone */
  micAlive: Ms | null;
  lastSound: Ms | null;
  openedAt: Ms | null;
  nodded: boolean;
  /** the sentence can end where the learner stopped */
  canEnd: boolean;
  /** the learner's own words, letter for letter */
  heard: Heard[];
  decidedAt: Ms | null;
  lateTold: boolean;
  line: { id: Id; words: number } | null;
  turns: number;
}

export type TalkEvent =
  | { is: 'open'; at: Ms }
  | { is: 'mic'; at: Ms }
  | { is: 'sound'; at: Ms }
  | { is: 'heard'; at: Ms; words: Heard[]; canEnd: boolean }
  | { is: 'tick'; at: Ms }
  | { is: 'typed'; at: Ms; text: string }
  | { is: 'pass'; at: Ms }
  | { is: 'mic-lost'; at: Ms }
  | { is: 'mode'; at: Ms; to: Mode }
  | { is: 'first-words'; at: Ms; line: Id }
  | { is: 'word'; at: Ms; line: Id; n: number }
  | { is: 'line-ended'; at: Ms; line: Id }
  | { is: 'end'; at: Ms }
  | { is: 'mended'; at: Ms };

export type Effect =
  | { do: 'mic'; open: boolean }
  | { do: 'show'; words: Heard[]; mark: 'heard' | 'written' }
  | { do: 'nod'; clip: boolean }
  | { do: 'your-turn' }
  | { do: 'take-back' }
  | { do: 'hush'; within: Ms }
  | { do: 'cut'; line: Id; words: number }
  | { do: 'note'; outcome: Encounter['outcome']; gave: Encounter['gave'] }
  | { do: 'write-instead'; why: 'mic-dead' }
  | { do: 'late'; by: Ms }
  | { do: 'mend' };

export interface Stepped {
  state: TurnState;
  effects: Effect[];
}

export function begin(device: Device, mode: Mode, usual: Ms): TurnState {
  return {
    phase: 'idle',
    mode,
    device,
    usual,
    mic: 'shut',
    micAlive: null,
    lastSound: null,
    openedAt: null,
    nodded: false,
    canEnd: true,
    heard: [],
    decidedAt: null,
    lateTold: false,
    line: null,
    turns: 0,
  };
}

/** How long the pause has to be before the turn is the other's: longer when the sentence cannot end there. */
export function turnAfter(s: TurnState): Ms {
  return s.canEnd ? s.usual : s.usual * 2;
}

const waiting = (s: TurnState) => s.phase === 'listening' || s.phase === 'pausing';

function decide(s: TurnState, at: Ms, effects: Effect[]): Stepped {
  const shut = s.device === 'phone' && s.mic === 'open';
  if (shut) effects.push({ do: 'mic', open: false });
  effects.push({ do: 'your-turn' });
  return {
    state: {
      ...s,
      phase: 'thinking',
      decidedAt: at,
      lateTold: false,
      mic: shut ? 'shut' : s.mic,
    },
    effects,
  };
}

function micDied(s: TurnState): Stepped {
  return {
    state: { ...s, mic: 'dead', mode: 'written', micAlive: null, nodded: false },
    effects: [
      { do: 'mic', open: false },
      { do: 'note', outcome: 'mic-dead', gave: 'nothing' },
      { do: 'write-instead', why: 'mic-dead' },
    ],
  };
}

function interrupted(s: TurnState, effects: Effect[]): TurnState {
  if (s.phase === 'speaking' && s.line) {
    effects.push({ do: 'hush', within: CLOCKS.silentWithin });
    effects.push({ do: 'cut', line: s.line.id, words: s.line.words });
  } else if (s.phase === 'thinking') {
    effects.push({ do: 'take-back' });
  }
  return { ...s, line: null, decidedAt: null };
}

export function step(s: TurnState, e: TalkEvent): Stepped {
  const same: Stepped = { state: s, effects: [] };
  if (s.phase === 'ended') return same;

  switch (e.is) {
    case 'open': {
      if (s.phase !== 'idle') return same;
      const spoken = s.mode === 'spoken';
      return {
        state: {
          ...s,
          phase: 'listening',
          openedAt: e.at,
          mic: spoken ? 'open' : 'shut',
          micAlive: spoken ? e.at : null,
        },
        effects: spoken ? [{ do: 'mic', open: true }] : [],
      };
    }

    case 'mode': {
      if (e.to === s.mode && s.mic !== 'dead') return same;
      if (e.to === 'written') {
        const was = s.mic === 'open';
        return {
          state: { ...s, mode: 'written', mic: s.mic === 'dead' ? 'dead' : 'shut', micAlive: null },
          effects: was ? [{ do: 'mic', open: false }] : [],
        };
      }
      // back to speaking: the microphone gets another try, unless a line of ours plays on the phone
      const open = waiting(s) || s.device === 'mac';
      return {
        state: {
          ...s,
          mode: 'spoken',
          mic: open ? 'open' : 'shut',
          micAlive: open ? e.at : null,
        },
        effects: open ? [{ do: 'mic', open: true }] : [],
      };
    }

    case 'mic':
      return s.mic === 'open' ? { state: { ...s, micAlive: e.at }, effects: [] } : same;

    case 'mic-lost':
      return s.mic === 'open' ? micDied(s) : same;

    case 'sound': {
      if (s.mode !== 'spoken' || s.mic !== 'open') return same;
      if (s.phase === 'idle' || s.phase === 'mending') return same;
      const effects: Effect[] = [];
      const cut = s.phase === 'speaking' || s.phase === 'thinking';
      const next = cut ? interrupted(s, effects) : s;
      return {
        state: {
          ...next,
          phase: 'listening',
          lastSound: e.at,
          micAlive: e.at,
          nodded: false,
          heard: cut ? [] : s.heard,
          openedAt: cut ? e.at : s.openedAt,
        },
        effects,
      };
    }

    case 'heard': {
      if (s.mode !== 'spoken' || !waiting(s)) return same;
      return {
        state: { ...s, heard: e.words, canEnd: e.canEnd },
        effects: [{ do: 'show', words: e.words, mark: 'heard' }],
      };
    }

    case 'typed': {
      const text = e.text.trim();
      if (!text || s.phase === 'idle' || s.phase === 'mending') return same;
      const effects: Effect[] = [];
      const next = interrupted(s, effects);
      const words: Heard[] = [{ letters: text, from: e.at, to: e.at, sure: 1 }];
      effects.push({ do: 'show', words, mark: 'written' });
      effects.push({ do: 'note', outcome: 'answer', gave: 'keys' });
      return decide({ ...next, heard: words, canEnd: true }, e.at, effects);
    }

    case 'pass': {
      if (!waiting(s)) return same;
      // silence that is meant: the learner chose it, and it is noted as that
      return decide({ ...s, heard: [] }, e.at, [
        { do: 'note', outcome: 'silence-meant', gave: 'nothing' },
      ]);
    }

    case 'tick': {
      if (s.mic === 'open' && s.micAlive !== null && e.at - s.micAlive >= CLOCKS.micDeadAfter) {
        return micDied(s);
      }
      if (s.phase === 'thinking' && s.decidedAt !== null && !s.lateTold) {
        const by = e.at - s.decidedAt - CLOCKS.firstWordsLimit;
        if (by > 0) return { state: { ...s, lateTold: true }, effects: [{ do: 'late', by }] };
        return same;
      }
      if (!waiting(s)) return same;
      if (s.lastSound === null) {
        const since = s.openedAt === null ? 0 : e.at - s.openedAt;
        if (since < CLOCKS.noAnswerAfter) return same;
        return decide(s, e.at, [{ do: 'note', outcome: 'no-answer', gave: 'nothing' }]);
      }
      if (s.mode !== 'spoken') return same;
      const quiet = e.at - s.lastSound;
      if (quiet >= turnAfter(s)) {
        return decide(s, e.at, [{ do: 'note', outcome: 'answer', gave: 'mouth' }]);
      }
      if (quiet >= CLOCKS.nodAfter && !s.nodded) {
        return {
          state: { ...s, phase: 'pausing', nodded: true },
          effects: [{ do: 'nod', clip: s.device === 'mac' }],
        };
      }
      return same;
    }

    case 'first-words': {
      if (s.phase !== 'thinking' && s.phase !== 'speaking') return same;
      return { state: { ...s, phase: 'speaking', line: { id: e.line, words: 0 } }, effects: [] };
    }

    case 'word': {
      if (s.phase !== 'speaking' || s.line?.id !== e.line) return same;
      const words = Math.max(s.line.words, e.n);
      return { state: { ...s, line: { id: e.line, words } }, effects: [] };
    }

    case 'line-ended': {
      if (s.phase !== 'speaking' || s.line?.id !== e.line) return same;
      const reopen = s.mode === 'spoken' && s.mic === 'shut';
      return {
        state: {
          ...s,
          phase: 'listening',
          line: null,
          decidedAt: null,
          lastSound: null,
          openedAt: e.at,
          nodded: false,
          canEnd: true,
          heard: [],
          turns: s.turns + 1,
          mic: reopen ? 'open' : s.mic,
          micAlive: reopen || s.mic === 'open' ? e.at : s.micAlive,
        },
        effects: reopen ? [{ do: 'mic', open: true }] : [],
      };
    }

    case 'end': {
      if (s.phase === 'idle' || s.phase === 'mending') return same;
      const effects: Effect[] = [];
      if (s.phase === 'speaking') effects.push({ do: 'hush', within: CLOCKS.silentWithin });
      if (s.mic === 'open') effects.push({ do: 'mic', open: false });
      effects.push({ do: 'mend' });
      return {
        state: {
          ...s,
          phase: 'mending',
          line: null,
          mic: s.mic === 'dead' ? 'dead' : 'shut',
          micAlive: null,
        },
        effects,
      };
    }

    case 'mended':
      return s.phase === 'mending' ? { state: { ...s, phase: 'ended' }, effects: [] } : same;
  }
}

/** Runs a list of events and keeps every step, for tests and for the faults below. */
export function run(
  start: TurnState,
  events: TalkEvent[],
  by: (s: TurnState, e: TalkEvent) => Stepped = step,
): { event: TalkEvent; state: TurnState; effects: Effect[] }[] {
  const log: { event: TalkEvent; state: TurnState; effects: Effect[] }[] = [];
  let state = start;
  for (const event of events) {
    const out = by(state, event);
    state = out.state;
    log.push({ event, state, effects: out.effects });
  }
  return log;
}

/** What a run may never show, whatever machine made it. An empty list means it kept the rules. */
export function faults(log: { state: TurnState; effects: Effect[] }[]): string[] {
  const found: string[] = [];
  for (const { state, effects } of log) {
    if (state.device === 'phone' && state.phase === 'speaking' && state.mic === 'open') {
      found.push('the phone has its microphone open while a line of ours plays');
    }
    for (const effect of effects) {
      if (effect.do === 'nod' && effect.clip && state.device === 'phone') {
        found.push('the phone made a sound while nodding');
      }
      if (effect.do === 'hush' && effect.within > CLOCKS.silentWithin) {
        found.push('an interruption was not silent within 0.3 seconds');
      }
      if (effect.do === 'note' && effect.outcome === 'answer' && state.mic === 'dead') {
        if (effect.gave === 'mouth') found.push('a dead microphone was noted as a spoken answer');
      }
    }
  }
  return found;
}
